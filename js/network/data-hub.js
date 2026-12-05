/**
 * ==========================================================
 * VĂN ĐẠO - DATA HUB (js/network/data-hub.js)
 * Vị trí: js/network/data-hub.js
 * Version: 4.1.0 (Detail Field Retrieval & Metadata Queries)
 * ==========================================================
 * CHỨC NĂNG:
 * - Cửa ngõ duy nhất (Facade) cho toàn bộ AI truy xuất dữ liệu.
 * - Bên trong được module hóa thành 4 khối chuyên trách:
 *   1. ID Router (Định tuyến ID, tìm đường dẫn)
 *   2. Source Manager (Quản lý nguồn, Cache, Fallback)
 *   3. Graph Engine (Xử lý đồ thị tri thức)
 *   4. Validator (Kiểm tra dữ liệu)
 * - [MỚI v4.0.0] Bổ sung các hàm truy vấn ngữ nghĩa (Semantic Queries)
 *   dựa trên trường dữ liệu mới: cam_xuc, tags, style, nationality.
 * ==========================================================
 */

import { APP_DATA, STATE } from '../config.js';
import { normalizeRouteText } from '../utils.js';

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

        const record = index.get(id);
        if (!record || typeof record !== 'object' || Array.isArray(record)
            || typeof record.id !== 'string' || !record.id.trim()
            || !['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai'].includes(record.group)
            || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
            return null;
        }
        return { id: record.id, group: record.group, data: record.data };
    },

    resolveIdFromQuery(query) {
        if (typeof query !== 'string' || !query.trim()) return null;
        const cleanQuery = query.trim();
        const index = STATE.GLOBAL_INDEX instanceof Map ? STATE.GLOBAL_INDEX : null;

        // Thử ID trực tiếp, nhưng chỉ nhận bản ghi có cấu trúc hợp lệ.
        if (index?.has(cleanQuery)) {
            const record = this.getMetadata(cleanQuery);
            return record ? { id: record.id, group: record.group } : null;
        }

        // Thử tìm theo tên trong các bản ghi hợp lệ.
        const normalizedQuery = normalizeRouteText(cleanQuery);
        if (!normalizedQuery || !Array.isArray(STATE.GLOBAL_RECORDS)) return null;

        for (const entry of STATE.GLOBAL_RECORDS) {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)
                || typeof entry.id !== 'string' || !entry.id.trim()
                || !['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai'].includes(entry.group)
                || !entry.data || typeof entry.data !== 'object' || Array.isArray(entry.data)) {
                continue;
            }

            const item = entry.data;
            const primaryName = typeof item.title === 'string' && item.title.trim()
                ? item.title
                : (typeof item.name === 'string' ? item.name : '');
            const title = normalizeRouteText(primaryName);
            const alias = normalizeRouteText(primaryName.replace(/^Chân Dung Tác Giả:\s*/i, ''));
            const alternateNames = Array.isArray(item.aliases)
                ? item.aliases
                    .filter(value => typeof value === 'string' && value.trim())
                    .map(value => normalizeRouteText(value))
                : [];

            if (title === normalizedQuery || alias === normalizedQuery || alternateNames.includes(normalizedQuery)) {
                return { id: entry.id, group: entry.group };
            }
        }
        return null;
    },

    getDetailUrl(id, group) {
        if (group === 'tinh-hoa') return `./data/tac-pham/${encodeURIComponent(id)}.json`;
        if (group === 'ky-tai') return `./data/tac-gia/${encodeURIComponent(id)}.json`;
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

        if (meta.group === 'triet-thuyet' || meta.group === 'the-loai') {
            this.detailCache.set(id, meta.data);
            return meta.data;
        }

        const url = IDRouter.getDetailUrl(id, meta.group);
        if (!url) return meta.data;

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
            this.detailCache.set(id, detail);
            return detail;
        } catch (err) {
            // Caller-initiated cancellation is not an offline failure and must
            // propagate so the renderer can stop its stale accordion request.
            if (signal?.aborted) {
                if (err && err.name === 'AbortError') throw err;
                const abortError = new Error('The detail request was aborted.');
                abortError.name = 'AbortError';
                throw abortError;
            }
            console.warn(`[SOURCE] Không tải được "${id}". Dùng metadata tạm thời; lần sau sẽ thử lại.`, err?.message || err);
            return {
                ...meta.data,
                content: meta.data.desc || meta.data.description || 'Nội dung đang được cập nhật (Offline).'
            };
        } finally {
            if (timer !== null) clearTimeout(timer);
            if (signal && abortFromCaller) signal.removeEventListener('abort', abortFromCaller);
        }
    },

    async getEntity(id, fields = []) {
        const meta = this.getMetadata(id);
        if (!meta) return null;
        if (!Array.isArray(fields)) fields = [];
        if (fields.length === 0) return meta.data;

        const result = {};
        const missingFields = [];

        fields.forEach(field => {
            if (typeof field !== 'string' || !field) return;
            if (meta.data[field] !== undefined) {
                result[field] = meta.data[field];
            } else {
                missingFields.push(field);
            }
        });

        // Chi tiết tác giả/tác phẩm chứa nhiều trường không nằm trong index
        // (content, works, bibliography...). Nạp detail một lần và trả mọi
        // trường được yêu cầu thay vì chỉ hỗ trợ riêng content.
        if (missingFields.length > 0) {
            const detail = await this.getDetail(id);
            if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
                missingFields.forEach(field => {
                    if (detail[field] !== undefined) result[field] = detail[field];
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
        const item = meta.data;
        const authors = Array.isArray(APP_DATA.AUTHOR_DATA)
            ? APP_DATA.AUTHOR_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];
        const works = Array.isArray(APP_DATA.WORKS_DATA)
            ? APP_DATA.WORKS_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];

        if (meta.group === 'tinh-hoa') {
            const authorName = typeof item.author === 'string' ? item.author.trim() : '';
            // Không tạo cạnh tác giả cho bản ghi có quy thuộc chưa xác minh.
            if (authorName && item.authorshipStatus !== 'unverified') {
                const authorRecord = authors.find(record => {
                    const title = typeof record.title === 'string' ? record.title : '';
                    const cleanTitle = title.replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
                    return cleanTitle && normalizeRouteText(cleanTitle) === normalizeRouteText(authorName);
                });
                if (authorRecord && typeof authorRecord.id === 'string' && authorRecord.id.trim()) {
                    edges.push({ from: `work:${id}`, relation: 'written_by', to: `author:${authorRecord.id}`, source: 'local-data', confidence: 1.0 });
                }
            }

            const genres = Array.isArray(item.the_loai)
                ? item.the_loai.filter(value => typeof value === 'string' && value.trim())
                : (typeof item.the_loai === 'string' && item.the_loai.trim() ? [item.the_loai.trim()] : []);
            genres.forEach(genre => {
                const normalized = normalizeRouteText(genre);
                if (normalized) edges.push({ from: `work:${id}`, relation: 'has_genre', to: `genre:${normalized}`, source: 'local-data', confidence: 1.0 });
            });

            const moods = Array.isArray(item.cam_xuc) ? item.cam_xuc : [];
            moods.filter(value => typeof value === 'string' && value.trim()).forEach(mood => {
                const normalized = normalizeRouteText(mood);
                if (normalized) edges.push({ from: `work:${id}`, relation: 'has_mood', to: `mood:${normalized}`, source: 'local-data', confidence: 1.0 });
            });
            const tags = Array.isArray(item.tags) ? item.tags : [];
            tags.filter(value => typeof value === 'string' && value.trim()).forEach(tag => {
                const normalized = normalizeRouteText(tag);
                if (normalized) edges.push({ from: `work:${id}`, relation: 'has_tag', to: `tag:${normalized}`, source: 'local-data', confidence: 1.0 });
            });
        } else if (meta.group === 'ky-tai') {
            const title = typeof item.title === 'string' ? item.title : '';
            const authorName = title.replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
            if (authorName) {
                const worksByAuthor = works.filter(work =>
                    work.authorshipStatus !== 'unverified'
                    && typeof work.author === 'string'
                    && normalizeRouteText(work.author) === normalizeRouteText(authorName)
                    && typeof work.id === 'string' && work.id.trim()
                );
                worksByAuthor.forEach(work => {
                    edges.push({ from: `author:${id}`, relation: 'wrote', to: `work:${work.id}`, source: 'local-data', confidence: 1.0 });
                });
            }
        }

        this.graphCache.set(id, edges);
        return edges;
    },

    getGraph(id) {
        const edges = this.getStructuredGraph(id);
        const meta = SourceManager.getMetadata(id);
        if (!meta) return null;

        const authors = Array.isArray(APP_DATA.AUTHOR_DATA)
            ? APP_DATA.AUTHOR_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];
        const works = Array.isArray(APP_DATA.WORKS_DATA)
            ? APP_DATA.WORKS_DATA.filter(record => record && typeof record === 'object' && !Array.isArray(record))
            : [];

        // Keep a stable graph shape even when optional catalogues are absent.
        const graph = { author: null, works: [], genres: [], relatedWorks: [] };

        if (meta.group === 'tinh-hoa') {
            edges.forEach(edge => {
                if (edge.relation === 'written_by') {
                    const authorId = edge.to.replace('author:', '');
                    const author = authors.find(record => record.id === authorId);
                    if (author) graph.author = author;
                }
                if (edge.relation === 'has_genre') graph.genres.push(edge.to.replace('genre:', ''));
            });

            if (graph.genres.length > 0) {
                graph.relatedWorks = works.filter(work => {
                    if (work.id === id || work.authorshipStatus === 'unverified') return false;
                    const genres = Array.isArray(work.the_loai)
                        ? work.the_loai.filter(value => typeof value === 'string')
                        : (typeof work.the_loai === 'string' && work.the_loai.trim() ? [work.the_loai] : []);
                    return genres.some(genre => graph.genres.includes(normalizeRouteText(genre)));
                }).slice(0, 5);
            }
        } else if (meta.group === 'ky-tai') {
            graph.works = edges
                .filter(edge => edge.relation === 'wrote')
                .map(edge => {
                    const workId = edge.to.replace('work:', '');
                    return works.find(work => work.id === workId);
                })
                .filter(Boolean);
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
        return ['tinh-hoa', 'ky-tai', 'triet-thuyet', 'the-loai'].includes(group);
    }
};

// =====================================================================
// II. FACADE CÔNG KHAI (PUBLIC API)
// =====================================================================

export const DataHub = {
    // --- Nhóm hàm định tuyến cũ ---
    resolveIdFromQuery: (query) => IDRouter.resolveIdFromQuery(query),

    getMetadata: (id) => {
        if (!Validator.isValidId(id)) return null;
        return SourceManager.getMetadata(id);
    },
    
    getDetail: async (id, options = {}) => {
        if (!Validator.isValidId(id)) return { content: 'ID không hợp lệ.' };
        return await SourceManager.getDetail(id, options);
    },

    getEntity: async (id, fields = []) => {
        if (!Validator.isValidId(id)) return null;
        return await SourceManager.getEntity(id, fields);
    },

    getStructuredGraph: (id) => {
        if (!Validator.isValidId(id)) return [];
        return GraphEngine.getStructuredGraph(id);
    },

    getGraph: (id) => {
        if (!Validator.isValidId(id)) return null;
        return GraphEngine.getGraph(id);
    },

    /**
     * Truy vấn ngược tác giả -> tác phẩm từ danh mục cấu trúc.
     * Chấp nhận tên/ID tác giả hoặc một tác phẩm để lần ngược về tác giả.
     * Không dùng fuzzy search nên không ghép nhầm tác giả gần tên.
     */
    getWorksByAuthor: (query) => {
        if (!query || typeof query !== 'string') return [];
        const target = IDRouter.resolveIdFromQuery(query.trim());
        if (!target) return [];

        let authorName = '';
        if (target.group === 'ky-tai') {
            const authorMeta = SourceManager.getMetadata(target.id);
            const title = authorMeta?.data?.title;
            authorName = typeof title === 'string'
                ? title.replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
                : '';
        } else if (target.group === 'tinh-hoa') {
            const workMeta = SourceManager.getMetadata(target.id);
            if (workMeta?.data?.authorshipStatus === 'unverified') return [];
            authorName = typeof workMeta?.data?.author === 'string' ? workMeta.data.author.trim() : '';
        } else {
            return [];
        }

        if (!authorName) return [];
        const normalizedAuthor = normalizeRouteText(authorName);
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work =>
            work && typeof work === 'object' && !Array.isArray(work)
            && work.authorshipStatus !== 'unverified'
            && typeof work.author === 'string'
            && normalizeRouteText(work.author) === normalizedAuthor
        );
    },

    // =================================================================
    // [NHÓM HÀM MỚI v4.0.0] TRUY VẤN NGỮ NGHĨA (SEMANTIC QUERIES)
    // =================================================================

    /**
     * Lấy tác phẩm dựa trên Cảm xúc (Mood).
     * @param {string} mood - Cảm xúc cần tìm (VD: "bi tráng")
     * @returns {Array} Mảng các tác phẩm.
     */
    getWorksByMood: (mood) => {
        if (typeof mood !== 'string' || !mood.trim()) return [];
        const normalizedMood = normalizeRouteText(mood);
        if (!normalizedMood) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work => {
            if (!work || typeof work !== 'object' || Array.isArray(work) || work.authorshipStatus === 'unverified') return false;
            const moods = Array.isArray(work.cam_xuc) ? work.cam_xuc : [];
            return moods.some(moodValue =>
                typeof moodValue === 'string' && normalizeRouteText(moodValue).includes(normalizedMood)
            );
        });
    },

    /**
     * Lấy tác phẩm dựa trên Thẻ ngữ nghĩa (Tag).
     * @param {string} tag - Thẻ cần tìm (VD: "chiến tranh")
     * @returns {Array} Mảng các tác phẩm.
     */
    getWorksByTag: (tag) => {
        if (typeof tag !== 'string' || !tag.trim()) return [];
        const normalizedTag = normalizeRouteText(tag);
        if (!normalizedTag) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work => {
            if (!work || typeof work !== 'object' || Array.isArray(work) || work.authorshipStatus === 'unverified') return false;
            const tags = Array.isArray(work.tags) ? work.tags : [];
            return tags.some(tagValue =>
                typeof tagValue === 'string' && normalizeRouteText(tagValue).includes(normalizedTag)
            );
        });
    },

    /**
     * Lấy tác giả dựa trên Quốc tịch.
     * @param {string} nationality - Quốc gia (VD: "Việt Nam")
     * @returns {Array} Mảng các tác giả.
     */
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

    /**
     * Lấy tác giả dựa trên Phong cách.
     * @param {string} style - Phong cách (VD: "trào phúng")
     * @returns {Array} Mảng các tác giả.
     */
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

    // =================================================================
    // Các hàm tiện ích khác
    // =================================================================
    getWorksByGenre: (genreName) => {
        if (typeof genreName !== 'string' || !genreName.trim()) return [];
        const normalizedGenre = normalizeRouteText(genreName);
        if (!normalizedGenre) return [];
        const works = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        return works.filter(work => {
            if (!work || typeof work !== 'object' || Array.isArray(work) || work.authorshipStatus === 'unverified') return false;
            const genres = Array.isArray(work.the_loai)
                ? work.the_loai
                : (typeof work.the_loai === 'string' && work.the_loai.trim() ? [work.the_loai] : []);
            return genres.some(genre =>
                typeof genre === 'string' && normalizeRouteText(genre) === normalizedGenre
            );
        });
    },

    clearCache: () => {
        SourceManager.metadataCache.clear();
        SourceManager.detailCache.clear();
        GraphEngine.graphCache.clear();
    }
};
