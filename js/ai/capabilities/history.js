/**
 * ==========================================================
 * VĂN ĐẠO AI - HISTORY CAPABILITY (js/ai/capabilities/history.js)
 * Vị trí: js/ai/capabilities/history.js
 * Version: 2.0.0 (Era Synthesis & Cross-Author Contextualization)
 * ==========================================================
 */

import { APP_DATA } from '../../config.js';
import { normalizeRouteText } from '../../utils.js';
import { DataHub } from '../../network/data-hub.js';
import { isRecommendationWork } from '../work-policy.js';

const getDataHub = context => context?.mocServices?.dataHub || DataHub;
const getSignal = context => context?.signal || context?.requestContext?.signal;
import { resolveAndFetch } from '../core.js';
import {
    adaptCapabilityQuery,
    extractMatchedTargets,
    formatVietnameseList,
    normalizeFieldArray,
    safeAuthorName,
    safeRecordTitle
} from './semantics.js';

function eraMatches(recordEra, normalizedQuery) {
    if (!recordEra || !normalizedQuery) return false;
    const wEra = normalizeRouteText(recordEra);
    if (!wEra) return false;
    if (wEra.includes(normalizedQuery) || normalizedQuery.includes(wEra)) return true;

    // Hỗ trợ một số cách viết tắt / số La Mã cho thế kỷ phổ biến
    const queryVariants = [
        normalizedQuery.replace(/\btk\b/g, 'the ky'),
        normalizedQuery.replace(/\b19\b/g, 'xix').replace(/\b20\b/g, 'xx').replace(/\b18\b/g, 'xviii')
    ];
    return queryVariants.some(q => wEra.includes(q) || q.includes(wEra));
}

function summarizeEraLandscape(works) {
    const genreCounts = new Map();
    const moodCounts = new Map();
    const authorNames = new Set();

    works.forEach(work => {
        normalizeFieldArray(work.the_loai).forEach(g => genreCounts.set(g, (genreCounts.get(g) || 0) + 1));
        normalizeFieldArray(work.cam_xuc).forEach(m => moodCounts.set(m, (moodCounts.get(m) || 0) + 1));
        if (work.author && work.authorshipStatus !== 'unverified' && work.authorshipStatus !== 'disputed') {
            authorNames.add(work.author.trim());
        }
    });

    const topGenres = Array.from(genreCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([g]) => g);
    const topMoods = Array.from(moodCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([m]) => m);

    const parts = [];
    if (topGenres.length) parts.push(`các thể loại nổi bật là ${formatVietnameseList(topGenres)}`);
    if (topMoods.length) parts.push(`âm hưởng thường gặp nghiêng về ${formatVietnameseList(topMoods)}`);
    if (authorNames.size > 0) parts.push(`với sự góp mặt của ${formatVietnameseList(Array.from(authorNames).slice(0, 4))}`);
    return parts.length ? ` Trong bức tranh chung ấy, ${parts.join(', ')}.` : '';
}

export const HistoryCapability = {
    async analyze(query, context = {}) {
        const adapted = adaptCapabilityQuery(query, context);
        const norm = adapted.normText;
        if (/\b(tac gia|nha tho|nha van)\b/.test(norm) && /\b(thoi|trieu dai|the ky)\b/.test(norm)) {
            return this.findAuthorsByEra(query, context);
        }
        if (/\b(tac pham|van hoc)\b/.test(norm) && /\b(thoi|trieu dai|the ky)\b/.test(norm)) {
            return this.findWorksByEra(query, context);
        }
        return this.getHistoricalContext(query, context);
    },

    /**
     * Tìm các tác phẩm thuộc một thời kỳ cụ thể.
     */
    async findWorksByEra(eraQuery, context = {}) {
        if (typeof eraQuery !== 'string' || !eraQuery.trim()) {
            return {
                answer: 'Bạn muốn tìm tác phẩm thuộc thời kỳ nào?',
                source: 'history',
                meta: []
            };
        }

        const adapted = adaptCapabilityQuery(eraQuery, context);
        const normalizedQuery = normalizeRouteText(adapted.adaptedText || eraQuery);
        if (!normalizedQuery) {
            return {
                answer: 'Vui lòng nhập tên thời kỳ gồm chữ hoặc số để tra cứu.',
                source: 'history',
                meta: []
            };
        }

        const worksData = typeof getDataHub(context).getAllWorks === 'function' ? getDataHub(context).getAllWorks() : [];
        const matchedWorks = (Array.isArray(worksData) ? worksData : []).filter(work => eraMatches(work?.era, normalizedQuery));
        const works = matchedWorks.filter(work =>
            isRecommendationWork(work)
            && !['unverified', 'disputed'].includes(String(work.authorshipStatus || '').trim().toLowerCase())
        );
        const unverifiedWorks = matchedWorks.filter(work => work.authorshipStatus === 'unverified');
        const disputedWorks = matchedWorks.filter(work => work.authorshipStatus === 'disputed');
        const bibliographicFlaggedWorks = matchedWorks.filter(work =>
            !['unverified', 'disputed'].includes(String(work.authorshipStatus || '').trim().toLowerCase())
            && !isRecommendationWork(work)
        );

        if (matchedWorks.length === 0) {
            return {
                answer: `Không tìm thấy tác phẩm nào thuộc thời kỳ "${eraQuery}" trong kho tàng Văn Đạo.`,
                source: 'history',
                meta: []
            };
        }

        works.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'vi'));
        const topWorks = works.slice(0, 10);
        const titles = topWorks.map(w => w.title).join(' · ');
        const cautionParts = [];
        if (unverifiedWorks.length) cautionParts.push(`Có ${unverifiedWorks.length} bản ghi chưa xác minh nhan đề/quy thuộc`);
        if (disputedWorks.length) cautionParts.push(`có ${disputedWorks.length} bản ghi có quy thuộc còn tranh luận`);
        if (bibliographicFlaggedWorks.length) cautionParts.push(`có ${bibliographicFlaggedWorks.length} bản ghi thiếu nguồn hoặc chưa đạt kiểm chứng thư mục`);
        const caution = cautionParts.length
            ? ` ${cautionParts.join('; ')}; không dùng các bản ghi này như xác nhận tác quyền.`
            : '';

        if (works.length === 0) {
            const flaggedWorks = matchedWorks.filter(work =>
                !isRecommendationWork(work)
                || ['unverified', 'disputed'].includes(String(work.authorshipStatus || '').trim().toLowerCase())
            );
            return {
                answer: `Có ${flaggedWorks.length} bản ghi khớp thời kỳ "${eraQuery}", nhưng trạng thái quy thuộc hoặc nguồn thư mục chưa đủ căn cứ để trình bày như tác phẩm đã xác nhận.`,
                detail: flaggedWorks.map(work => work.verificationNote || work.attributionNote || work.title).join(' '),
                source: 'history',
                meta: flaggedWorks.slice(0, 10)
            };
        }

        const landscape = summarizeEraLandscape(works);

        return {
            answer: `Thời kỳ "${eraQuery}" có ${works.length} bản ghi tác phẩm không bị gắn cờ quy thuộc chưa xác minh hoặc tranh luận. Có thể kể đến: ${titles}.${landscape}`,
            detail: `Dựa trên trường niên đại trong danh mục.${caution}`,
            source: 'history',
            meta: topWorks
        };
    },

    /**
     * Tìm các tác giả thuộc một thời kỳ cụ thể.
     */
    async findAuthorsByEra(eraQuery, context = {}) {
        if (!eraQuery || typeof eraQuery !== 'string' || !eraQuery.trim()) {
            return { answer: 'Bạn muốn tìm tác giả thuộc thời kỳ nào?', source: 'history', meta: [] };
        }

        const adapted = adaptCapabilityQuery(eraQuery, context);
        const normalizedQuery = normalizeRouteText(adapted.adaptedText || eraQuery);
        if (!normalizedQuery) {
            return {
                answer: 'Vui lòng nhập tên thời kỳ gồm chữ hoặc số để tra cứu.',
                source: 'history',
                meta: []
            };
        }

        const authorMap = new Map();
        const addAuthor = author => {
            if (!author || typeof author.id !== 'string' || !author.id) return;
            authorMap.set(author.id, author);
        };

        (Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : []).forEach(author => {
            if (eraMatches(author?.era, normalizedQuery)) {
                addAuthor(author);
            }
        });

        const linkedWorks = typeof getDataHub(context).getAllWorks === 'function' ? getDataHub(context).getAllWorks() : [];
        (Array.isArray(linkedWorks) ? linkedWorks : []).forEach(work => {
            if (!isRecommendationWork(work)
                || !work?.era
                || ['unverified', 'disputed'].includes(String(work.authorshipStatus || '').trim().toLowerCase())
                || !eraMatches(work.era, normalizedQuery)
                || !work.author) return;
            const target = getDataHub(context).resolveIdFromQuery(work.author);
            if (!target || target.group !== 'ky-tai') return;
            const authorMeta = getDataHub(context).getMetadata(target.id);
            if (authorMeta?.data) addAuthor(authorMeta.data);
        });

        const authors = Array.from(authorMap.values())
            .sort((a, b) => safeAuthorName(a).localeCompare(safeAuthorName(b), 'vi'));

        if (authors.length === 0) {
            return {
                answer: `Không tìm thấy tác giả nào thuộc thời kỳ "${eraQuery}".`,
                source: 'history',
                meta: []
            };
        }

        const names = authors.map(author => safeAuthorName(author));
        const styles = Array.from(new Set(authors.flatMap(a => normalizeFieldArray(a.style)))).slice(0, 3);
        const styleNote = styles.length
            ? ` Các khuynh hướng sáng tác thường gặp ở giai đoạn này gồm ${formatVietnameseList(styles)}.`
            : '';

        return {
            answer: `Thời kỳ "${eraQuery}" có ${authors.length} tác giả được ghi nhận: ${names.join(', ')}.${styleNote}`,
            detail: 'Danh sách lấy từ hồ sơ tác giả và các tác phẩm có liên kết ID hợp lệ.',
            source: 'history',
            meta: authors
        };
    },

    /**
     * Lấy bối cảnh lịch sử (Era) và tác phẩm cùng thời của một tác phẩm/tác giả.
     */
    async getHistoricalContext(idOrName, context = {}) {
        if (!idOrName || typeof idOrName !== 'string' || !idOrName.trim()) {
            return { answer: 'Vui lòng cung cấp tên tác phẩm hoặc tác giả.', source: 'history', meta: [] };
        }

        const trimmed = idOrName.trim();
        let target = getDataHub(context).resolveIdFromQuery(trimmed);
        if (!target) {
            const matched = extractMatchedTargets(trimmed, q => getDataHub(context).resolveIdFromQuery(q));
            if (matched.length > 0) target = matched[0];
        }
        if (!target && context?.activeEntity?.id) {
            const activeMeta = getDataHub(context).getMetadata(context.activeEntity.id);
            if (activeMeta) target = { id: activeMeta.id, group: activeMeta.group };
        }

        const resolved = await resolveAndFetch(target?.id || trimmed, { dataHub: getDataHub(context), signal: getSignal(context) });

        if (!resolved) {
            return {
                answer: `Không tìm thấy tư liệu về "${idOrName}" để tra cứu lịch sử.`,
                source: 'history',
                meta: []
            };
        }

        const { group, record } = resolved;
        const isAuthor = group === 'ky-tai';
        if (!isAuthor && !isRecommendationWork(record)) {
            const isUnverifiedAttribution = record.authorshipStatus === 'unverified';
            return {
                answer: isUnverifiedAttribution
                    ? `Bản ghi "${record.title || idOrName}" có thông tin thời kỳ "${record.era || 'chưa rõ'}", nhưng nhan đề và quy thuộc tác giả chưa được xác minh.`
                    : `Bản ghi "${record.title || idOrName}" có trường thời kỳ "${record.era || 'chưa rõ'}", nhưng nguồn thư mục chưa đạt trạng thái kiểm chứng cần thiết.`,
                detail: record.verificationNote || record.attributionNote || 'Không đủ căn cứ để dùng các trường của bản ghi như dữ kiện đã xác nhận.',
                source: 'history',
                meta: [record]
            };
        }

        const authorName = isAuthor ? safeAuthorName(record) : '';
        const linkedWorks = isAuthor
            ? getDataHub(context).getWorksByAuthor(record.id).filter(work => work.authorshipStatus !== 'disputed' && work.authorshipStatus !== 'unverified')
            : [];
        const eras = new Set();

        if (record.era) eras.add(String(record.era).trim());
        if (isAuthor && eras.size === 0) {
            linkedWorks.forEach(work => {
                if (work?.era) eras.add(String(work.era).trim());
            });
        }

        const era = Array.from(eras).filter(Boolean).join(' / ');
        const normalizedEras = Array.from(eras).map(normalizeRouteText).filter(Boolean);
        const catalogueWorks = typeof getDataHub(context).getAllWorks === 'function' ? getDataHub(context).getAllWorks() : [];
        const contemporaryWorks = normalizedEras.length
            ? (Array.isArray(catalogueWorks) ? catalogueWorks : []).filter(work => {
                if (!isRecommendationWork(work)
                    || !work?.era
                    || work.id === record.id
                    || ['unverified', 'disputed'].includes(String(work.authorshipStatus || '').trim().toLowerCase())) return false;
                if (isAuthor && normalizeRouteText(work.author || '') === normalizeRouteText(authorName)) return false;
                const workEra = normalizeRouteText(work.era);
                return normalizedEras.some(value => workEra === value || workEra.includes(value) || value.includes(workEra));
            }).slice(0, 5)
            : [];

        const eraText = era ? `được ghi nhận trong thời kỳ ${era}` : 'chưa xác định được thời kỳ chính xác';
        const title = isAuthor ? authorName : safeRecordTitle(record, 'Tác phẩm');
        const contemporaryNote = contemporaryWorks.length > 0
            ? ` Đặt trong dòng chảy ấy, có thể đối chiếu cùng những sáng tác đồng thời như ${formatVietnameseList(contemporaryWorks.slice(0, 3).map(w => `"${w.title}"`))}.`
            : '';

        return {
            answer: (isAuthor
                ? `Tác giả "${title}" ${eraText}.`
                : `Tác phẩm "${title}" ${eraText}.`) + contemporaryNote,
            detail: contemporaryWorks.length > 0
                ? `Một số tác phẩm khác cùng thời kỳ: ${contemporaryWorks.map(work => work.title).join(' · ')}`
                : 'Chưa tìm thấy tác phẩm cùng thời khác trong danh mục hiện tại.',
            source: 'history',
            meta: contemporaryWorks
        };
    }
};

HistoryCapability.capabilityInfo = {
    key: 'history',
    name: 'Lịch Sử AI',
    description: 'Chuyên trách Bối cảnh lịch sử, Thời đại văn học.',

    capabilities: {
        'find-works-by-era': 'findWorksByEra',
        'find-authors-by-era': 'findAuthorsByEra',
        'get-historical-context': 'getHistoricalContext'
    },

    canRead: ['work', 'author', 'genre'],
    canDelegate: ['literature', 'knowledge'],

    intentPatterns: {
        'find-works-by-era': ['tac pham thoi', 'van hoc thoi', 'tac pham trieu dai', 'tac pham the ky', 'van hoc the ky'],
        'find-authors-by-era': ['tac gia thoi', 'nha tho thoi', 'nha van thoi', 'tac gia the ky', 'nha tho the ky', 'nha van the ky'],
        'get-historical-context': ['viet thoi nao', 'viet vao thoi nao', 'sang tac vao thoi nao', 'duoc sang tac vao thoi nao', 'thuoc thoi nao', 'thuoc thoi ky nao', 'boi canh lich su', 'hoat dong thoi nao']
    }
};
