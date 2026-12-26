/**
 * ==========================================================
 * NGỌC THANH - DATA HUB (js/network/data-hub.js)
 * Vị trí: js/network/data-hub.js
 * Version: 0.0.0 (RAG Search Integration)
 * ==========================================================
 * CHỨC NĂNG:
 * - Cửa ngõ duy nhất (Facade) cho toàn bộ AI truy xuất dữ liệu.
 * - Bên trong được module hóa thành 4 khối chuyên trách:
 *   1. ID Router (Định tuyến ID, tìm đường dẫn)
 *   2. Source Manager (Quản lý nguồn, Cache, Fallback)
 *   3. Graph Engine (Xử lý đồ thị tri thức)
 *   4. Validator (Kiểm tra dữ liệu)
 * - [MỚI v4.2.0] Bổ sung hàm `search()` phục vụ RAG, giúp Mộc 
 *   tìm kiếm dữ liệu ngữ nghĩa từ câu hỏi tự nhiên của người dùng.
 * ==========================================================
 */

import { APP_DATA, STATE } from '../config.js';
import { normalizeRouteText } from '../utils.js';
import { isRecommendationWork, isSingleAuthorAttributionEligible } from '../ai/work-policy.js';
import { VDSearchEngine } from '../search.js';

// =====================================================================
// I. CÁC MODULE NỘI BỘ (PRIVATE MODULES)
// =====================================================================

/**
 * 1. ID ROUTER: Chịu trách nhiệm tìm kiếm và định tuyến ID.
 */
const IDRouter = {
    getMetadata(id) {
        if (typeof id !== 'string' || !id.trim()) return null;
        const index = STATE.GLOBAL_INDEX instanceof Map ? STATE.GLOBAL_INDEX : null;
        if (!index) return null;
        if (Array.isArray(STATE.GLOBAL_RECORDS) && STATE.GLOBAL_RECORDS.filter(item => item && item.id === id).length !== 1) return null;

        const record = index.get(id);
        if (!record || typeof record !== 'object' || Array.isArray(record)
            || typeof record.id !== 'string' || !record.id.trim()
            || !['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai', 'the-loai-danh-muc'].includes(record.group)
            || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
            return null;
        }
        return { id: record.id, group: record.group, data: record.data };
    },

    resolveIdFromQuery(query) {
        if (typeof query !== 'string' || !query.trim()) return null;
        const cleanQuery = query.trim();
        const index = STATE.GLOBAL_INDEX instanceof Map ? STATE.GLOBAL_INDEX : null;

        if (index?.has(cleanQuery)) {
            const record = this.getMetadata(cleanQuery);
            return record ? { id: record.id, group: record.group } : null;
        }

        const normalizedQuery = normalizeRouteText(cleanQuery);
        if (!normalizedQuery || !Array.isArray(STATE.GLOBAL_RECORDS)) return null;

        const validEntries = STATE.GLOBAL_RECORDS.filter(entry =>
            entry && typeof entry === 'object' && !Array.isArray(entry)
            && typeof entry.id === 'string' && entry.id.trim()
            && ['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai', 'the-loai-danh-muc'].includes(entry.group)
            && entry.data && typeof entry.data === 'object' && !Array.isArray(entry.data)
        );

        const getNames = entry => {
            const item = entry.data;
            const primaryName = typeof item.title === 'string' && item.title.trim()
                ? item.title
                : (typeof item.name === 'string' ? item.name : '');
            return [
                normalizeRouteText(primaryName),
                normalizeRouteText(primaryName.replace(/^Chân Dung Tác Giả:\s*/i, '')),
                ...(Array.isArray(item.aliases)
                    ? item.aliases.filter(value => typeof value === 'string' && value.trim()).map(normalizeRouteText)
                    : [])
            ].filter(Boolean);
        };

        // Exact title/alias matches always win over partial-name matches,
        // but duplicate exact names must remain unresolved rather than
        // selecting whichever record happens to appear first in the catalogue.
        const exactMatches = validEntries.filter(entry => getNames(entry).includes(normalizedQuery));
        const exactIds = new Set(exactMatches.map(entry => entry.id));
        if (exactIds.size === 1) {
            const entry = exactMatches[0];
            return { id: entry.id, group: entry.group };
        }
        if (exactIds.size > 1) return null;

        // Resolve a full natural-language question containing a complete
        // catalogue title/name, while retaining multi-word title-fragment lookup.
        // Single-word partial matches are intentionally rejected.
        const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);
        const matches = validEntries.flatMap(entry => {
            const names = getNames(entry);
            return names
                .filter(name => {
                    const nameTokens = name.split(/\s+/).filter(Boolean);
                    // A one-word title/author is accepted only when it is
                    // embedded in a full question and long enough to avoid
                    // matching common short words by accident.
                    if (nameTokens.length < 2 && (queryTokens.length < 3 || name.length < 4)) return false;
                    const paddedName = ` ${name} `;
                    const paddedQuery = ` ${normalizedQuery} `;
                    const fullNameInQuestion = paddedQuery.includes(paddedName);
                    const fragmentInFullTitle = queryTokens.length >= 2
                        && queryTokens.every(token => token.length >= 3)
                        && paddedName.includes(paddedQuery);
                    return fullNameInQuestion || fragmentInFullTitle;
                })
                .map(name => ({
                    entry,
                    name,
                    specificity: name.split(/\s+/).filter(Boolean).length,
                    length: name.length
                }));
        }).sort((a, b) => b.specificity - a.specificity || b.length - a.length);

        const best = matches[0];
        if (!best) return null;

        // Do not choose by catalogue order when equally specific names point
        // to different records; ask the user to disambiguate instead.
        const equallyGood = matches.filter(match =>
            match.specificity === best.specificity && match.length === best.length
        );
        if (equallyGood.some(match => match.entry.id !== best.entry.id)) return null;

        return { id: best.entry.id, group: best.entry.group };
    },

    resolveIdFromPath(query) {
        if (typeof query !== 'string' || !query.trim()) return null;
        let queryText;
        try {
            queryText = decodeURIComponent(query.trim()).replace(/\\/g, '/');
        } catch {
            return null;
        }
        const normalizeCandidate = value => {
            if (typeof value !== 'string' || !value.trim()) return '';
            let path = value.trim().replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
            if (!path || path.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(path) || /[?#]/.test(path)) return '';
            const parts = path.split('/');
            if (parts.some(part => !part || part === '.' || part === '..')) return '';
            return path.startsWith('data/') ? path.slice(5) : path;
        };
        const containsExactPath = candidate => {
            const variants = [candidate, `data/${candidate}`, `./data/${candidate}`];
            for (const variant of variants) {
                let offset = queryText.indexOf(variant);
                while (offset >= 0) {
                    const before = offset > 0 ? queryText[offset - 1] : '';
                    const afterIndex = offset + variant.length;
                    const after = afterIndex < queryText.length ? queryText[afterIndex] : '';
                    const isPathCharacter = value => Boolean(value && /[A-Za-z0-9._/-]/.test(value));
                    if (!isPathCharacter(before) && !isPathCharacter(after)) return true;
                    offset = queryText.indexOf(variant, offset + 1);
                }
            }
            return false;
        };
        const pathFields = [
            ['file', 'source'], ['sourcePath', 'source'], ['source_path', 'source'],
            ['filePath', 'source'], ['contentFile', 'content'], ['contentPath', 'content'],
            ['content_path', 'content'], ['textFile', 'content'], ['textRecordFile', 'content'],
            ['metadataFile', 'metadata'], ['metadataPath', 'metadata'], ['metadata_path', 'metadata']
        ];
        const matches = [];
        for (const entry of Array.isArray(STATE.GLOBAL_RECORDS) ? STATE.GLOBAL_RECORDS : []) {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)
                || typeof entry.id !== 'string' || !entry.id.trim()) continue;
            const metadata = this.getMetadata(entry.id);
            if (!metadata) continue;
            const data = metadata.data;
            for (const [field, kind] of pathFields) {
                const candidate = normalizeCandidate(data[field]);
                if (candidate && containsExactPath(candidate)) {
                    matches.push({ id: metadata.id, group: metadata.group, matchedPath: data[field], pathKind: kind });
                }
            }
        }
        const unique = new Map();
        for (const match of matches) {
            if (!unique.has(match.id)) unique.set(match.id, match);
        }
        return unique.size === 1 ? [...unique.values()][0] : null;
    },

    getDetailUrl(id, group) {
        const record = STATE.GLOBAL_INDEX instanceof Map ? STATE.GLOBAL_INDEX.get(id) : null;
        const file = record?.data?.file;
        if (typeof file === 'string' && file.trim()) {
            const raw = file.trim();
            if (raw.includes('\\') || raw.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
            const withoutPrefix = raw.replace(/^\.\//, '');
            const relative = withoutPrefix.startsWith('data/') ? withoutPrefix.slice(5) : withoutPrefix;
            let decoded;
            try {
                decoded = decodeURIComponent(relative);
            } catch {
                return null;
            }
            const segments = decoded.split('/');
            if (segments.some(segment => !segment || segment === '.' || segment === '..')
                || decoded.includes('\\')) return null;
            const validWorkCategories = new Set([
                'van-hoc-dan-gian', 'thi-ca', 'van-xuoi', 'ky-khao-cuu', 'kich-san-khau',
                'am-nhac-mua', 'my-thuat', 'van-hoc-ton-giao', 'van-hoc-triet-hoc',
                'van-hoc-tre-em', 'dien-anh-truyen-hinh', 'nghe-thuat-trinh-dien',
                'nghe-thuat-thi-giac', 'van-hoc-duong-dai', 'mo-rong',
                'van-chinh-luan', 'van-ban-chuc-nang'
            ]);
            const categoryId = record?.data?.categoryId || record?.data?.loai_hinh;
            const validWorkPath = group === 'tinh-hoa'
                && segments.length === 5 && segments[0] === 'van'
                && segments[1] === 'tac-pham' && segments[2] === 'danh-gia'
                && validWorkCategories.has(segments[3])
                && segments[3] === categoryId && segments[4] === id + '.json';
            const validAuthorPath = group === 'ky-tai'
                && segments.length === 3 && segments[0] === 'van' && segments[1] === 'tac-gia'
                && segments[2] === id + '.json';
            if ((!validWorkPath && !validAuthorPath) || !decoded.toLowerCase().endsWith('.json')) {
                return null;
            }
            return `./data/${relative}`;
        }
        return null;
    }
};

/**
 * 2. SOURCE MANAGER: Chịu trách nhiệm lấy dữ liệu (Cache, Fetch, Fallback).
 */
const SourceManager = {
    metadataCache: new Map(),
    detailCache: new Map(),

    getMetadata(id) {
        if (this.metadataCache.has(id)) return this.metadataCache.get(id);
        const meta = IDRouter.getMetadata(id);
        if (meta) this.metadataCache.set(id, meta);
        return meta;
    },

    async getDetail(id, options = {}) {
        const signal = options && typeof options === 'object' ? options.signal : undefined;
        if (signal?.aborted) {
            const error = new Error('The detail request was aborted.');
            error.name = 'AbortError';
            throw error;
        }

        const meta = this.getMetadata(id);
        if (!meta) return { content: 'Không tìm thấy dữ liệu.' };

        if (this.detailCache.has(id)) return this.detailCache.get(id);

        if (meta.group === 'triet-thuyet' || meta.group === 'the-loai' || meta.group === 'the-loai-danh-muc') {
            this.detailCache.set(id, meta.data);
            return meta.data;
        }

        const url = IDRouter.getDetailUrl(id, meta.group);
        if (!url) return null;

        let timer = null;
        let abortFromCaller = null;
        let controller = null;
        try {
            const requestOptions = {};
            if (typeof AbortController !== 'undefined') {
                controller = new AbortController();
                if (signal) {
                    if (signal.aborted) {
                        controller.abort(signal.reason);
                    } else {
                        abortFromCaller = () => controller.abort(signal.reason);
                        signal.addEventListener('abort', abortFromCaller, { once: true });
                    }
                }
                timer = setTimeout(() => controller.abort(), 10000);
                requestOptions.signal = controller.signal;
            } else if (signal) {
                requestOptions.signal = signal;
            }

            const res = await fetch(url, requestOptions);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const detail = await res.json();
            if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
                throw new Error('Dữ liệu chi tiết không hợp lệ');
            }
            if (detail.id !== id || typeof meta.data.title !== 'string'
                || !meta.data.title.trim() || detail.title !== meta.data.title) return null;
            this.detailCache.set(id, detail);
            return detail;
        } catch (err) {
            if (signal?.aborted) {
                if (err && err.name === 'AbortError') throw err;
                const abortError = new Error('The detail request was aborted.');
                abortError.name = 'AbortError';
                throw abortError;
            }
            console.warn(`[SOURCE] Không thể xác minh tệp chi tiết "${id}"; chặn dữ liệu chi tiết.`, err?.message || err);
            return null;
        } finally {
            if (timer !== null) clearTimeout(timer);
            if (signal && abortFromCaller) signal.removeEventListener('abort', abortFromCaller);
        }
    },

    async getEntity(id, fields = [], options = {}) {
        const signal = options && typeof options === 'object' ? options.signal : undefined;
        if (signal?.aborted) {
            const error = new Error('The entity request was aborted.');
            error.name = 'AbortError';
            throw error;
        }
        const meta = this.getMetadata(id);
        if (!meta) return null;
        if (!Array.isArray(fields)) fields = [];
        if (fields.length === 0) return meta.data;

        const result = {};
        const missingFields = [];
        // Never project prototype-sensitive keys into an ordinary result object.
        // Metadata is data, not an instruction to alter the result object's prototype.
        const blockedFieldNames = new Set(['__proto__', 'prototype', 'constructor']);

        fields.forEach(field => {
            if (typeof field !== 'string' || !field || blockedFieldNames.has(field)) return;
            if (Object.prototype.hasOwnProperty.call(meta.data, field) && meta.data[field] !== undefined) {
                result[field] = meta.data[field];
            } else {
                missingFields.push(field);
            }
        });

        if (missingFields.length > 0) {
            const detail = await this.getDetail(id, signal ? { signal } : {});
            if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
                missingFields.forEach(field => {
                    if (Object.prototype.hasOwnProperty.call(detail, field) && detail[field] !== undefined) {
                        result[field] = detail[field];
                    }
                });
            }
        }
        return result;
    }
};

/**
 * 3. GRAPH ENGINE: Chịu trách nhiệm tính toán các mối quan hệ (Edges).
 */
const GraphEngine = {
    graphCache: new Map(),

    getStructuredGraph(id) {
        const meta = SourceManager.getMetadata(id);
        if (!meta) return [];
        if (this.graphCache.has(id)) return this.graphCache.get(id);

        const edges = [];
        const item = meta.data && typeof meta.data === 'object' && !Array.isArray(meta.data)
            ? { ...meta.data, id: meta.id }
            : { id: meta.id };
        const authors = Array.isArray(APP_DATA.AUTHOR_DATA)
            ? APP_DATA.AUTHOR_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];
        const works = Array.isArray(APP_DATA.WORKS_DATA)
            ? APP_DATA.WORKS_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];

        if (meta.group === 'tinh-hoa') {
            const linkedAuthorId = typeof item.authorId === 'string' ? item.authorId.trim() : '';
            const linkedAuthor = authors.find(record => record.id === linkedAuthorId);
            if (linkedAuthorId && linkedAuthor && isAuthorLinkEligibleWork(item)
                && hasExactAuthorReverseLink(linkedAuthor, item, 'authorId')) {
                edges.push({ from: 'work:' + id, relation: 'written_by', to: 'author:' + linkedAuthorId, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
            }
            const genreIds = Array.isArray(item.genreIds) ? item.genreIds.filter(value => typeof value === 'string' && value.trim()) : [];
            genreIds.forEach(genreId => {
                if (APP_DATA.THE_LOAI_DATA.some(genre => genre && genre.id === genreId)) {
                    edges.push({ from: 'work:' + id, relation: 'has_genre', to: 'genre:' + genreId, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
                }
            });
            const categoryId = typeof item.categoryId === 'string' ? item.categoryId.trim() : '';
            if (categoryId && APP_DATA.GENRE_CATEGORIES.some(category => category && category.id === categoryId)) {
                edges.push({ from: 'work:' + id, relation: 'has_category', to: 'genre-category:' + categoryId, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
            }

            const moods = Array.isArray(item.cam_xuc) ? item.cam_xuc : [];
            moods.filter(value => typeof value === 'string' && value.trim()).forEach(mood => {
                const normalized = normalizeRouteText(mood);
                if (normalized) edges.push({ from: `work:${id}`, relation: 'has_mood', to: `mood:${normalized}`, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
            });
            const tags = Array.isArray(item.tags) ? item.tags : [];
            tags.filter(value => typeof value === 'string' && value.trim()).forEach(tag => {
                const normalized = normalizeRouteText(tag);
                if (normalized) edges.push({ from: `work:${id}`, relation: 'has_tag', to: `tag:${normalized}`, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
            });
        } else if (meta.group === 'ky-tai') {
            const relationEdges = [
                ['authorId', 'wrote'],
                ['traditionalAttributionId', 'traditionally_attributed_to'],
                ['attributionCandidateId', 'possible_attribution_to'],
                ['authorSubjectId', 'has_author_work_collection'],
                ['collectiveAuthorId', 'associated_with_collective_authorship']
            ];
            const authorProfile = authors.find(record => record && record.id === id);
            relationEdges.forEach(([field, relation]) => {
                works.filter(work => work && work[field] === id
                    && typeof work.id === 'string' && work.id.trim()
                    && hasExactAuthorReverseLink(authorProfile, work, field)
                    && (field !== 'authorId' || isAuthorLinkEligibleWork(work)))
                    .forEach(work => {
                        edges.push({ from: `author:${id}`, relation, to: `work:${work.id}`, source: 'local-data', confidence: 1.0, verified: true, verificationBasis: 'explicit_source_metadata' });
                    });
            });
        }

        this.graphCache.set(id, edges);
        return edges;
    },

    getGraph(id) {
        const edges = this.getStructuredGraph(id);
        const meta = SourceManager.getMetadata(id);
        if (!meta) return null;
        const item = meta.data && typeof meta.data === 'object' && !Array.isArray(meta.data)
            ? { ...meta.data, id: meta.id }
            : { id: meta.id };

        const authors = Array.isArray(APP_DATA.AUTHOR_DATA)
            ? APP_DATA.AUTHOR_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];
        const works = Array.isArray(APP_DATA.WORKS_DATA)
            ? APP_DATA.WORKS_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];

        const graph = { author: null, works: [], attributedWorks: [], unverifiedAttributions: [], collections: [], collectiveWorks: [], attributedAuthors: [], candidateAuthors: [], collectiveAuthors: [], collectionSubjects: [], sourceWork: null, genres: [], relatedWorks: [] };

        if (meta.group === 'tinh-hoa') {
            edges.forEach(edge => {
                if (edge.relation === 'written_by') {
                    const authorId = edge.to.replace('author:', '');
                    const author = authors.find(record => record.id === authorId);
                    if (author) graph.author = author;
                }
                if (edge.relation === 'has_genre') {
                    const genreId = edge.to.replace('genre:', '');
                    const genre = APP_DATA.THE_LOAI_DATA.find(record => record && record.id === genreId);
                    if (genre && genre.name) graph.genres.push(genre.name);
                }
            });

            // Resolve non-exclusive attribution and collection links as their
            // own relationship types. They must never be collapsed into graph.author.
            const relatedAuthorLists = [
                ['traditionalAttributionId', graph.attributedAuthors],
                ['attributionCandidateId', graph.candidateAuthors],
                ['collectiveAuthorId', graph.collectiveAuthors],
                ['authorSubjectId', graph.collectionSubjects]
            ];
            relatedAuthorLists.forEach(([field, target]) => {
                const relatedId = typeof item[field] === 'string' ? item[field].trim() : '';
                if (!relatedId) return;
                const relatedAuthor = authors.find(record => record.id === relatedId);
                if (relatedAuthor) target.push(relatedAuthor);
            });
            const sourceWorkId = typeof item.sourceWorkId === 'string' ? item.sourceWorkId.trim() : '';
            if (sourceWorkId) graph.sourceWork = works.find(work => work.id === sourceWorkId) || null;

            if (graph.genres.length > 0) {
                graph.relatedWorks = works.filter(work => {
                    if (work.id === id || !isRecommendationWork(work)) return false;
                    const workGenreIds = Array.isArray(work.genreIds) ? work.genreIds : [];
                    const selectedGenreIds = edges.filter(edge => edge.relation === 'has_genre').map(edge => edge.to.replace('genre:', ''));
                    return workGenreIds.some(genreId => selectedGenreIds.includes(genreId));
                }).slice(0, 5);
            }
        } else if (meta.group === 'ky-tai') {
            const workListsByRelation = {
                wrote: graph.works,
                traditionally_attributed_to: graph.attributedWorks,
                possible_attribution_to: graph.unverifiedAttributions,
                has_author_work_collection: graph.collections,
                associated_with_collective_authorship: graph.collectiveWorks
            };
            edges.forEach(edge => {
                const target = workListsByRelation[edge.relation];
                if (!target) return;
                const workId = edge.to.replace('work:', '');
                const record = works.find(work => work.id === workId);
                if (record) target.push(record);
            });
        }
        return graph;
    }
};

/**
 * 4. VALIDATOR: Kiểm tra tính toàn vẹn cơ bản.
 */
const Validator = {
    isValidId(id) {
        return typeof id === 'string' && id.trim().length > 0;
    },
    isValidGroup(group) {
        return ['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai', 'the-loai-danh-muc'].includes(group);
    }
};

const AUTHOR_RELATION_SECTIONS = Object.freeze({
    authorId: 'works',
    traditionalAttributionId: 'attributedWorks',
    attributionCandidateId: 'unverifiedAttributions',
    authorSubjectId: 'collections',
    collectiveAuthorId: 'collectiveWorks'
});

function hasExactAuthorReverseLink(author, work, relationField) {
    if (!author || !work || work.referenceStatus === 'blocked'
        || typeof author.id !== 'string' || typeof work.id !== 'string'
        || !AUTHOR_RELATION_SECTIONS[relationField]
        || typeof work.file !== 'string' || !work.file.trim()) return false;
    const section = author[AUTHOR_RELATION_SECTIONS[relationField]];
    if (!Array.isArray(section)) return false;
    return section.filter(link => link && typeof link === 'object' && link.id === work.id).length === 1
        && section.some(link => link.id === work.id
            && link.file === work.file
            && link.relationField === relationField
            && link.catalogFile === 'data/van/tac-pham/danh-muc.json'
            && (link.categoryId ?? null) === (work.categoryId ?? work.loai_hinh ?? null)
            && JSON.stringify(link.genreIds || []) === JSON.stringify(work.genreIds || [])
            && (link.textRecordFile ?? null) === (work.textRecordFile ?? null)
            && (link.contentFile ?? null) === (work.contentFile ?? null));
}

function isAuthorLinkEligibleWork(work) {
    return work?.referenceStatus !== 'blocked'
        && isRecommendationWork(work) && isSingleAuthorAttributionEligible(work);
}

// =====================================================================
// II. FACADE CÔNG KHAI (PUBLIC API)
// =====================================================================


const EXTRACTION_DATASET_SOURCES = Object.freeze({
    works: () => APP_DATA.WORKS_DATA,
    authors: () => APP_DATA.AUTHOR_DATA,
    theory: () => APP_DATA.THEORY_DATA,
    quotes: () => APP_DATA.QUOTES_DATA,
    genres: () => APP_DATA.THE_LOAI_DATA,
    genreCategories: () => APP_DATA.GENRE_CATEGORIES,
    genreNames: () => APP_DATA.CATEGORY_NAMES,
    dictionarySymbols: () => APP_DATA.DICTIONARY_DATA?.symbols,
    dictionaryDienTich: () => APP_DATA.DICTIONARY_DATA?.dienTich,
    commentary: () => APP_DATA.COMMENTARY_DATA,
    fortuneConfig: () => APP_DATA.FORTUNE_CONFIG,
    fortuneAdvice: () => APP_DATA.FORTUNE_ADVICE,
    contemplativePrompts: () => APP_DATA.CONTEMPLATIVE_PROMPTS
});
const EXTRACTION_BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const isExtractionRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
function toExtractionRecords(source) {
    if (Array.isArray(source)) return source.filter(isExtractionRecord);
    if (!isExtractionRecord(source)) return [];
    return Object.entries(source).map(([key, value]) => {
        if (isExtractionRecord(value)) return typeof value.id === 'string' && value.id.trim() ? value : { ...value, id: key };
        return { id: key, value };
    });
}
function collectExtractionText(value, output = [], seen = new WeakSet(), depth = 0) {
    if (typeof value === 'string') { output.push(value); return output; }
    if (!value || typeof value !== 'object' || depth > 8 || seen.has(value)) return output;
    seen.add(value);
    const entries = Array.isArray(value) ? value.map(item => [null, item]) : Object.entries(value);
    for (const [key, child] of entries) {
        if (key !== null && EXTRACTION_BLOCKED_KEYS.has(key)) continue;
        collectExtractionText(child, output, seen, depth + 1);
    }
    return output;
}
function cloneExtractionValue(value, seen = new WeakMap()) {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    const copy = Array.isArray(value) ? [] : {};
    seen.set(value, copy);
    for (const [key, child] of Object.entries(value)) {
        if (EXTRACTION_BLOCKED_KEYS.has(key)) continue;
        copy[key] = cloneExtractionValue(child, seen);
    }
    return copy;
}
function extractionValueMatches(actual, expected) {
    if (Array.isArray(actual)) return actual.some(value => extractionValueMatches(value, expected));
    if (typeof actual === 'string' && typeof expected === 'string') return normalizeRouteText(actual) === normalizeRouteText(expected);
    return actual === expected;
}
export const DataHub = {
    getExtractionDatasetSummary: () => Object.entries(EXTRACTION_DATASET_SOURCES).map(([dataset, getSource]) => {
        const source = getSource(), records = toExtractionRecords(source), sample = records[0] || null;
        return { dataset, available: source !== undefined && source !== null, loaded: records.length > 0,
            count: records.length, fields: sample ? Object.keys(sample).filter(key => !EXTRACTION_BLOCKED_KEYS.has(key)) : [] };
    }),
    extractRecords: (dataset, options = {}) => {
        if (typeof dataset !== 'string' || !Object.hasOwn(EXTRACTION_DATASET_SOURCES, dataset)) return { ok: false, code: 'UNKNOWN_DATASET', dataset: null, total: 0, records: [] };
        if (!isExtractionRecord(options)) return { ok: false, code: 'INVALID_EXTRACTION_OPTIONS', dataset, total: 0, records: [] };
        const { fields, ids, query, filters } = options;
        if (fields !== undefined && (!Array.isArray(fields) || fields.some(field => typeof field !== 'string' || !field.trim() || EXTRACTION_BLOCKED_KEYS.has(field)))) return { ok: false, code: 'INVALID_FIELDS', dataset, total: 0, records: [] };
        if (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()))) return { ok: false, code: 'INVALID_IDS', dataset, total: 0, records: [] };
        if (query !== undefined && typeof query !== 'string') return { ok: false, code: 'INVALID_QUERY', dataset, total: 0, records: [] };
        if (filters !== undefined && !isExtractionRecord(filters)) return { ok: false, code: 'INVALID_FILTERS', dataset, total: 0, records: [] };
        const rawLimit = options.limit === undefined ? 100 : Number(options.limit), rawOffset = options.offset === undefined ? 0 : Number(options.offset);
        if (!Number.isInteger(rawLimit) || rawLimit < 1 || !Number.isInteger(rawOffset) || rawOffset < 0) return { ok: false, code: 'INVALID_PAGINATION', dataset, total: 0, records: [] };
        const limit = Math.min(rawLimit, 500), offset = rawOffset, selectedIds = ids ? new Set(ids) : null;
        const normalizedQuery = typeof query === 'string' ? normalizeRouteText(query.trim()) : '';
        const filterEntries = Object.entries(filters || {}).filter(([key]) => !EXTRACTION_BLOCKED_KEYS.has(key));
        const matched = toExtractionRecords(EXTRACTION_DATASET_SOURCES[dataset]()).filter(record => {
            if (selectedIds && !selectedIds.has(String(record.id || ''))) return false;
            if (normalizedQuery && !collectExtractionText(record).map(normalizeRouteText).join(' ').includes(normalizedQuery)) return false;
            return filterEntries.every(([key, expected]) => Object.hasOwn(record, key) && extractionValueMatches(record[key], expected));
        });
        const page = matched.slice(offset, offset + limit), projection = Array.isArray(fields) && fields.length ? [...new Set(fields)] : null;
        const records = page.map(record => cloneExtractionValue(projection
            ? Object.fromEntries(projection.filter(key => Object.hasOwn(record, key)).map(key => [key, record[key]]))
            : record));
        return { ok: true, dataset, total: matched.length, offset, limit, returned: records.length, truncated: offset + records.length < matched.length, records };
    },
    extractRecordById: (dataset, id, options = {}) => {
        if (typeof id !== 'string' || !id.trim()) return { ok: false, code: 'INVALID_RECORD_ID', dataset, record: null };
        const result = DataHub.extractRecords(dataset, { ...options, ids: [id], limit: 1, offset: 0 });
        if (!result.ok) return { ...result, record: null };
        return { ok: true, dataset, id, found: result.records.length === 1, record: result.records[0] || null };
    },
    extractDetailById: async (id, fields = [], options = {}) => {
        if (typeof id !== 'string' || !id.trim()) return { ok: false, code: 'INVALID_RECORD_ID', id, record: null };
        if (!Array.isArray(fields) || fields.some(field => typeof field !== 'string' || !field.trim() || EXTRACTION_BLOCKED_KEYS.has(field))) return { ok: false, code: 'INVALID_FIELDS', id, record: null };
        const metadata = DataHub.getMetadata(id);
        if (!metadata) return { ok: false, code: 'RECORD_NOT_FOUND', id, record: null };
        const detail = fields.length ? await DataHub.getEntity(id, fields, options) : await DataHub.getDetail(id, options);
        const record = isExtractionRecord(detail) ? cloneExtractionValue(detail) : null;
        return { ok: Boolean(record), code: record ? null : 'DETAIL_UNAVAILABLE', id, group: metadata.group,
            requestedFields: [...fields], missingFields: fields.filter(field => !record || !Object.hasOwn(record, field)), record };
    },
    validateExtractedRecords: records => {
        if (!Array.isArray(records)) return { ok: false, code: 'RECORDS_MUST_BE_ARRAY', total: 0, invalidIndexes: [], missingIdIndexes: [], duplicateIds: [] };
        const invalidIndexes = [], missingIdIndexes = [], duplicateIds = [], seenIds = new Set();
        records.forEach((record, index) => {
            if (!isExtractionRecord(record)) { invalidIndexes.push(index); return; }
            if (typeof record.id !== 'string' || !record.id.trim()) { missingIdIndexes.push(index); return; }
            if (seenIds.has(record.id)) duplicateIds.push(record.id);
            seenIds.add(record.id);
        });
        return { ok: !invalidIndexes.length && !missingIdIndexes.length && !duplicateIds.length, total: records.length,
            invalidIndexes, missingIdIndexes, duplicateIds: [...new Set(duplicateIds)] };
    },


    // --- Nhóm hàm định tuyến cũ ---
    resolveIdFromQuery: (query) => IDRouter.resolveIdFromQuery(query),
    resolveIdFromPath: (query) => IDRouter.resolveIdFromPath(query),

    getAllWorks: () => Array.isArray(APP_DATA.WORKS_DATA)
        ? APP_DATA.WORKS_DATA.filter(work => work && typeof work === 'object' && !Array.isArray(work))
        : [],

    getMetadata: (id) => {
        if (!Validator.isValidId(id)) return null;
        return SourceManager.getMetadata(id);
    },
    
    getDetail: async (id, options = {}) => {
        if (!Validator.isValidId(id)) return null;
        return await SourceManager.getDetail(id, options);
    },

    getWorkContent: async (id, options = {}) => {
        if (!Validator.isValidId(id)) return null;
        const meta = SourceManager.getMetadata(id);
        if (!meta || meta.group !== 'tinh-hoa'
            || meta.data?.referenceStatus !== 'verified'
            || meta.data?.contentReferenceStatus !== 'verified') return null;
        // textRecordFile is metadata only. Original text requires a dedicated verified contentFile.
        const relative = meta.data.contentFile;
        const categoryId = meta.data.categoryId || meta.data.loai_hinh;
        if (typeof relative !== 'string' || !relative.startsWith('van/tac-pham/van-ban/')) return null;
        const parts = relative.split('/');
        if (parts.length !== 5 || parts[0] !== 'van' || parts[1] !== 'tac-pham'
            || parts[2] !== 'van-ban' || parts[3] !== categoryId || parts[4] !== id + '.json') return null;
        try {
            const response = await fetch('./data/' + relative, options.signal ? { signal: options.signal } : {});
            if (!response.ok) return null;
            const record = await response.json();
            if (!record || typeof record !== 'object' || Array.isArray(record)
                || record.id !== id || record.title !== meta.data.title
                || typeof record.content !== 'string' || !record.content.trim()
                || !['verified', 'original-in-repository'].includes(record.verificationStatus)) return null;
            return { ...record, sourceFile: relative, sourceType: 'original-text' };
        } catch (error) {
            if (options.signal?.aborted || error?.name === 'AbortError') throw error;
            return null;
        }
    },

    getEntity: async (id, fields = [], options = {}) => {
        if (!Validator.isValidId(id)) return null;
        return await SourceManager.getEntity(id, fields, options);
    },

    getStructuredGraph: (id) => {
        if (!Validator.isValidId(id)) return [];
        return GraphEngine.getStructuredGraph(id);
    },

    getGraph: (id) => {
        if (!Validator.isValidId(id)) return null;
        return GraphEngine.getGraph(id);
    },

    getWorksByAuthor: (query) => {
        if (!query || typeof query !== 'string') return [];
        const target = IDRouter.resolveIdFromQuery(query.trim());
        if (!target) return [];

        let authorName = '';
        let authorId = '';
        if (target.group === 'ky-tai') {
            const authorMeta = SourceManager.getMetadata(target.id);
            const title = authorMeta?.data?.title;
            authorName = typeof title === 'string'
                ? title.replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
                : '';
            authorId = target.id;
        } else if (target.group === 'tinh-hoa') {
            const workMeta = SourceManager.getMetadata(target.id);
            const workData = workMeta?.data && typeof workMeta.data === 'object' && !Array.isArray(workMeta.data)
                ? { ...workMeta.data, id: workMeta.id }
                : null;
            // A work can seed a single-author lookup only when its attribution
            // is verified, or the record is genuinely legacy with no status.
            // Anonymous/co-authored works remain discoverable but are not
            // a valid source for a single-author relation.
            if (!isRecommendationWork(workData)
                || !isSingleAuthorAttributionEligible(workData)) return [];
            authorId = typeof workData.authorId === 'string' ? workData.authorId.trim() : '';
        } else {
            return [];
        }

        if (!authorId) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        const author = APP_DATA.AUTHOR_DATA.find(record => record && record.id === authorId);
        if (!author) return [];
        return works.filter(work => work && typeof work === 'object' && !Array.isArray(work)
            && isAuthorLinkEligibleWork(work)
            && typeof work.authorId === 'string' && work.authorId.trim() === authorId
            && hasExactAuthorReverseLink(author, work, 'authorId'));
    },

    getWorksByMood: (mood) => {
        if (typeof mood !== 'string' || !mood.trim()) return [];
        const normalizedMood = normalizeRouteText(mood);
        if (!normalizedMood) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work => {
            if (!isRecommendationWork(work)) return false;
            const moods = Array.isArray(work.cam_xuc) ? work.cam_xuc : [];
            return moods.some(moodValue =>
                typeof moodValue === 'string' && normalizeRouteText(moodValue).includes(normalizedMood)
            );
        });
    },

    getWorksByTag: (tag) => {
        if (typeof tag !== 'string' || !tag.trim()) return [];
        const normalizedTag = normalizeRouteText(tag);
        if (!normalizedTag) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work => {
            if (!isRecommendationWork(work)) return false;
            const tags = Array.isArray(work.tags) ? work.tags : [];
            return tags.some(tagValue =>
                typeof tagValue === 'string' && normalizeRouteText(tagValue).includes(normalizedTag)
            );
        });
    },

    getAuthorsByNationality: (nationality) => {
        if (typeof nationality !== 'string' || !nationality.trim()) return [];
        const normalizedNat = normalizeRouteText(nationality);
        if (!normalizedNat) return [];
        const authors = Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : [];
        return authors.filter(author =>
            author && typeof author === 'object' && !Array.isArray(author)
            && typeof author.nationality === 'string'
            && normalizeRouteText(author.nationality).includes(normalizedNat)
        );
    },

    getAuthorsByStyle: (style) => {
        if (typeof style !== 'string' || !style.trim()) return [];
        const normalizedStyle = normalizeRouteText(style);
        if (!normalizedStyle) return [];
        const authors = Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : [];
        return authors.filter(author => {
            if (!author || typeof author !== 'object' || Array.isArray(author)) return false;
            const styles = Array.isArray(author.style) ? author.style : [];
            return styles.some(styleValue =>
                typeof styleValue === 'string' && normalizeRouteText(styleValue).includes(normalizedStyle)
            );
        });
    },

    getWorksByGenre: (genreName) => {
        if (typeof genreName !== 'string' || !genreName.trim()) return [];
        const normalizedGenre = normalizeRouteText(genreName);
        if (!normalizedGenre) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        const genre = (Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : [])
            .find(item => item && (item.id === genreName.trim() || normalizeRouteText(item.name || '') === normalizedGenre || (Array.isArray(item.aliases) && item.aliases.some(alias => normalizeRouteText(alias) === normalizedGenre))));
        if (!genre) return [];
        return works.filter(work => isRecommendationWork(work)
            && Array.isArray(work.genreIds) && work.genreIds.includes(genre.id));
    },

    // =================================================================
    // MỘT NGUỒN TÌM KIẾM — xếp hạng tại VDSearchEngine, hydrate tại DataHub
    // =================================================================
    /**
     * DataHub không tạo thuật toán xếp hạng thứ hai.
     * VDSearchEngine là nguồn kết quả tìm kiếm duy nhất; DataHub chỉ bổ sung
     * metadata và trích đoạn nội dung cho RAG.
     * @param {string} query
     * @returns {Array<{id:string,title:string,author:string,type:string,content:string,score:number}>}
     */
    search: (query, options = {}) => {
        if (typeof query !== 'string' || !query.trim()) return [];
        // In production, Mộc injects its request-scoped Search adapter so this
        // retrieval is visible to the same capability ledger as every other search.
        // Keep the direct engine only for standalone legacy consumers.
        const searchEngine = options?.mocServices?.search || VDSearchEngine;
        let hits = searchEngine.search(query).slice(0, 3);
        const normalizedQuery = normalizeRouteText(query);
        // Era phrases must surface matching works as well as author profiles.
        // The work catalogue stores period labels such as "TK 19"; normalize
        // those aliases here instead of allowing author-only top results to hide works.
        if (/(?:van hoc trung dai|trung dai)/.test(normalizedQuery)) {
            const eraWorks = (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [])
                .filter(work => isRecommendationWork(work) && work.recordType !== 'collection')
                .filter(work => {
                    const record = IDRouter.getMetadata(work.id)?.data || work;
                    const era = normalizeRouteText(record?.era || '');
                    return era.includes('trung dai') || /\btk\s*19\b/.test(era);
                })
                .map(work => ({ id: work.id, group: 'tinh-hoa', score: 100 }));
            const eraIds = new Set(eraWorks.map(hit => hit.id));
            hits = [...eraWorks, ...hits.filter(hit => !eraIds.has(hit.id))].slice(0, 3);
        }
        return hits.map(hit => {
            const metadata = IDRouter.getMetadata(hit.id);
            if (!metadata || (hit.group && metadata.group !== hit.group)
                || (metadata.group === 'tinh-hoa' && metadata.data.referenceStatus === 'blocked')) return null;
            const data = metadata.data;
            const title = typeof data.title === 'string' && data.title.trim()
                ? data.title.trim()
                : (typeof data.name === 'string' && data.name.trim() ? data.name.trim() : '');
            const author = typeof data.author === 'string' && data.author.trim()
                ? data.author.trim()
                : 'Khuyết danh';
            const rawContent = [data.desc, data.description, data.bio, data.content]
                .find(value => typeof value === 'string' && value.trim()) || '';
            const content = rawContent
                .replace(/<[^>]*>?/gm, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (!title) return null;
            const aliases = Array.isArray(data.aliases)
                ? data.aliases.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim())
                : (typeof data.aliases === 'string' ? data.aliases.split('|').map(value => value.trim()).filter(Boolean) : []);
            const sourceReferences = Array.isArray(data.sourceReferences) ? data.sourceReferences : [];
            const sourceUrl = typeof data.sourceUrl === 'string' && data.sourceUrl.trim()
                ? data.sourceUrl.trim()
                : (sourceReferences.find(value => typeof value === 'string' && (value.startsWith('https://') || value.startsWith('http://'))) || '');
            return {
                id: metadata.id,
                title,
                author,
                type: metadata.group,
                content: content.substring(0, 800) + (content.length > 800 ? '...' : ''),
                score: Number.isFinite(hit.score) ? hit.score : 0,
                sourcePath: data.sourcePath || data.source_path || data.filePath || data.file || '',
                contentPath: data.contentPath || data.content_path || data.contentFile || data.textFile || '',
                metadataPath: data.metadataPath || data.metadata_path || data.metadataFile || data.file || '',
                sourceUrl,
                recordKind: data.recordKind || data.recordType || data.kind || '',
                aliases,
                sha256: data.sha256 || data.contentSha256 || ''
            };
        }).filter(record => record && record.id);
    },

    clearCache: () => {
        SourceManager.metadataCache.clear();
        SourceManager.detailCache.clear();
        GraphEngine.graphCache.clear();
    }
};
