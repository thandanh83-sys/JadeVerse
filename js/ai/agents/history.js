/**
 * ==========================================================
 * VĂN ĐẠO AI - HISTORY AGENT (js/ai/agents/history.js)
 * Vị trí: js/ai/agents/history.js
 * Version: 1.2.0 (Canonical Author IDs & Era Context)
 * ==========================================================
 * CHỨC NĂNG:
 * - Truy vấn bối cảnh lịch sử, thời đại văn học.
 * - Tìm tác phẩm, tác giả theo thời kỳ (Era).
 * - Liên kết tác phẩm với bối cảnh lịch sử của nó.
 * 
 * TRIẾT LÝ:
 * - Không tự ý fetch JSON. Mọi dữ liệu lấy từ DataHub.
 * - ID là ngôn ngữ chung. Dùng ID để liên kết Tác phẩm - Tác giả - Thời đại.
 * ==========================================================
 */

import { APP_DATA } from '../../config.js';
import { normalizeRouteText } from '../../utils.js';
import { DataHub } from '../../network/data-hub.js';
import { resolveAndFetch } from '../core.js';

export const HistoryAgent = {
    // =================================================================
    // 1. TÌM TÁC PHẨM THEO THỜI KỲ (Era)
    // =================================================================
    /**
     * Tìm các tác phẩm thuộc một thời kỳ cụ thể.
     * Câu hỏi: "Tác phẩm nào viết thời nhà Lê?", "Văn học thế kỷ 19 có gì?"
     * 
     * @param {string} eraQuery - Tên thời kỳ (VD: "Nhà Lê sơ", "TK 19", "Nhà Trần")
     * @returns {Promise<Object>} Kết quả chuẩn (answer, detail, source, meta)
     */
    async findWorksByEra(eraQuery) {
        if (typeof eraQuery !== 'string' || !eraQuery.trim()) {
            return {
                answer: 'Bạn muốn tìm tác phẩm thuộc thời kỳ nào?',
                source: 'history',
                meta: []
            };
        }

        const normalizedQuery = normalizeRouteText(eraQuery);
        if (!normalizedQuery) {
            return {
                answer: 'Vui lòng nhập tên thời kỳ gồm chữ hoặc số để tra cứu.',
                source: 'history',
                meta: []
            };
        }
        
        // Lọc tác phẩm dựa trên trường 'era' (Thời kỳ)
        const worksData = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
        const matchedWorks = worksData.filter(w => {
            if (!w?.era) return false;
            const wEra = normalizeRouteText(w.era);
            if (!wEra) return false;
            // Khớp chính xác hoặc chứa từ khóa (VD: "Lê" khớp với "Nhà Lê sơ")
            return wEra.includes(normalizedQuery) || normalizedQuery.includes(wEra);
        });
        const works = matchedWorks.filter(work => work.authorshipStatus !== 'unverified');
        const unverifiedWorks = matchedWorks.filter(work => work.authorshipStatus === 'unverified');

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
        const caution = unverifiedWorks.length
            ? ` Có ${unverifiedWorks.length} bản ghi khớp thời kỳ nhưng chưa xác minh nhan đề/quy thuộc; cần đối chiếu trước khi dùng như dữ kiện.`
            : '';

        if (works.length === 0) {
            return {
                answer: `Có ${unverifiedWorks.length} bản ghi khớp thời kỳ "${eraQuery}", nhưng chưa đủ căn cứ xác nhận.`,
                detail: unverifiedWorks.map(work => work.attributionNote || work.title).join(' '),
                source: 'history',
                meta: unverifiedWorks.slice(0, 10)
            };
        }

        return {
            answer: `Thời kỳ "${eraQuery}" có ${works.length} tác phẩm có thông tin quy thuộc không bị đánh dấu chưa xác minh. Có thể kể đến: ${titles}.`,
            detail: `Dựa trên trường niên đại trong danh mục.${caution}`,
            source: 'history',
            meta: topWorks
        };
    },

    // =================================================================
    // 2. TÌM TÁC GIẢ THEO THỜI KỲ (Era)
    // =================================================================
    /**
     * Tìm các tác giả thuộc một thời kỳ cụ thể.
     * Câu hỏi: "Tác giả thời nhà Trần là ai?", "Nhà thơ thế kỷ 20?"
     * 
     * @param {string} eraQuery - Tên thời kỳ
     * @returns {Promise<Object>} 
     */
    async findAuthorsByEra(eraQuery) {
        if (!eraQuery || typeof eraQuery !== 'string' || !eraQuery.trim()) {
            return { answer: 'Bạn muốn tìm tác giả thuộc thời kỳ nào?', source: 'history', meta: [] };
        }

        const normalizedQuery = normalizeRouteText(eraQuery);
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

        // Ưu tiên thời đại được ghi trực tiếp trong hồ sơ tác giả.
        (Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : []).forEach(author => {
            if (author?.era && normalizeRouteText(author.era).includes(normalizedQuery)) {
                addAuthor(author);
            }
        });

        // Bổ sung tác giả có tác phẩm thuộc thời kỳ này, nhưng luôn resolve ID
        // từ danh mục thật; tuyệt đối không tự dựng slug/ID từ tên tác giả.
        (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : []).forEach(work => {
            if (!work?.era || work.authorshipStatus === 'unverified'
                || !normalizeRouteText(work.era).includes(normalizedQuery) || !work.author) return;
            const target = DataHub.resolveIdFromQuery(work.author);
            if (!target || target.group !== 'ky-tai') return;
            const authorMeta = DataHub.getMetadata(target.id);
            if (authorMeta?.data) addAuthor(authorMeta.data);
        });

        const authors = Array.from(authorMap.values())
            .sort((a, b) => String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''), 'vi'));

        if (authors.length === 0) {
            return {
                answer: `Không tìm thấy tác giả nào thuộc thời kỳ "${eraQuery}".`,
                source: 'history',
                meta: []
            };
        }

        const names = authors.map(author =>
            String(author.title || author.name || '').replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
        );

        return {
            answer: `Thời kỳ "${eraQuery}" có ${authors.length} tác giả được ghi nhận: ${names.join(', ')}.`,
            detail: 'Danh sách lấy từ hồ sơ tác giả và các tác phẩm có liên kết ID hợp lệ.',
            source: 'history',
            meta: authors
        };
    },

    // =================================================================
    // 3. LẤY BỐI CẢNH LỊCH SỬ CỦA MỘT TÁC PHẨM/TÁC GIẢ
    // =================================================================
    /**
     * Lấy bối cảnh lịch sử (Era) của một tác phẩm hoặc tác giả.
     * Câu hỏi: "Truyện Kiều viết thời nào?", "Nam Cao hoạt động thời kỳ nào?"
     * 
     * @param {string} idOrName - ID hoặc tên tác phẩm/tác giả
     * @returns {Promise<Object>}
     */
    async getHistoricalContext(idOrName) {
        if (!idOrName || typeof idOrName !== 'string' || !idOrName.trim()) {
            return { answer: 'Vui lòng cung cấp tên tác phẩm hoặc tác giả.', source: 'history', meta: [] };
        }

        const target = DataHub.resolveIdFromQuery(idOrName.trim());
        const resolved = await resolveAndFetch(target?.id || idOrName.trim());

        if (!resolved) {
            return {
                answer: `Không tìm thấy tư liệu về "${idOrName}" để tra cứu lịch sử.`,
                source: 'history',
                meta: []
            };
        }

        const { group, record } = resolved;
        const isAuthor = group === 'ky-tai';
        if (!isAuthor && record.authorshipStatus === 'unverified') {
            return {
                answer: `Bản ghi "${record.title || idOrName}" có thông tin thời kỳ "${record.era || 'chưa rõ'}", nhưng nhan đề và quy thuộc tác giả chưa được xác minh.`,
                detail: record.attributionNote || 'Không đủ căn cứ để dùng mốc thời gian này như dữ kiện đã xác nhận.',
                source: 'history',
                meta: [record]
            };
        }
        const authorName = isAuthor
            ? String(record.title || record.name || '').replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
            : '';
        const linkedWorks = isAuthor ? DataHub.getWorksByAuthor(record.id) : [];
        const eras = new Set();

        if (record.era) eras.add(String(record.era).trim());
        if (isAuthor && eras.size === 0) {
            linkedWorks.forEach(work => {
                if (work?.era) eras.add(String(work.era).trim());
            });
        }

        const era = Array.from(eras).filter(Boolean).join(' / ');
        const normalizedEras = Array.from(eras).map(normalizeRouteText).filter(Boolean);
        const contemporaryWorks = normalizedEras.length
            ? (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : []).filter(work => {
                if (!work?.era || work.id === record.id) return false;
                if (isAuthor && normalizeRouteText(work.author || '') === normalizeRouteText(authorName)) return false;
                const workEra = normalizeRouteText(work.era);
                return normalizedEras.some(value => workEra === value || workEra.includes(value) || value.includes(workEra));
            }).slice(0, 5)
            : [];

        const eraText = era ? `được ghi nhận trong thời kỳ ${era}` : 'chưa xác định được thời kỳ chính xác';
        const title = isAuthor ? authorName : (record.title || record.name || 'Tác phẩm');

        return {
            answer: isAuthor
                ? `Tác giả "${title}" ${eraText}.`
                : `Tác phẩm "${title}" ${eraText}.`,
            detail: contemporaryWorks.length > 0
                ? `Một số tác phẩm khác cùng thời kỳ: ${contemporaryWorks.map(work => work.title).join(' · ')}`
                : 'Chưa tìm thấy tác phẩm cùng thời khác trong danh mục hiện tại.',
            source: 'history',
            meta: contemporaryWorks
        };
    }
};

// =====================================================================
// [THÊM MỚI v7.0.0] AGENT INFO - Tự mô tả metadata cho Auto-Registry
// =====================================================================
/**
 * Metadata tự mô tả của HistoryAgent.
 * Chuyên trách bối cảnh lịch sử, thời đại văn học.
 *
 * ĐIỂM MẠNH:
 * - 3 method độc lập, mỗi method trả lời một dạng câu hỏi riêng:
 *   1. findWorksByEra      → "Tác phẩm thời Lê?"
 *   2. findAuthorsByEra    → "Tác giả thời Trần?"
 *   3. getHistoricalContext → "Truyện Kiều viết thời nào?"
 * - Đều dùng DataHub để tra cứu (Offline-First), không tự fetch JSON.
 */
HistoryAgent.agentInfo = {
    // ---- Định danh ----
    key: 'history',
    name: 'Lịch Sử AI',
    description: 'Chuyên trách Bối cảnh lịch sử, Thời đại văn học.',

    // ---- Năng lực (task -> method) ----
    capabilities: {
        'find-works-by-era': 'findWorksByEra',        // "Tác phẩm thời Lê?"
        'find-authors-by-era': 'findAuthorsByEra',    // "Tác giả thời Trần?"
        'get-historical-context': 'getHistoricalContext' // "Truyện Kiều viết thời nào?"
    },

    // ---- Loại dữ liệu có thể đọc ----
    canRead: ['work', 'author', 'genre'],

    // ---- Agent được phép ủy thác ----
    canDelegate: ['literature', 'knowledge'],

    // ---- Từ khóa nhận diện Intent ----
    intentPatterns: {
        'find-works-by-era': ['tac pham thoi', 'van hoc thoi', 'tac pham trieu dai', 'tac pham the ky', 'van hoc the ky'],
        'find-authors-by-era': ['tac gia thoi', 'nha tho thoi', 'nha van thoi', 'tac gia the ky', 'nha tho the ky', 'nha van the ky'],
        'get-historical-context': ['viet thoi nao', 'viet vao thoi nao', 'sang tac vao thoi nao', 'duoc sang tac vao thoi nao', 'thuoc thoi nao', 'thuoc thoi ky nao', 'boi canh lich su', 'hoat dong thoi nao']
    }
};
