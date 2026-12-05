/**
 * ==========================================================
 * VĂN ĐẠO AI - COMPARISON AGENT (js/ai/agents/comparison.js)
 * Vị trí: js/ai/agents/comparison.js
 * Version: 1.2.0 (Validated Comparisons & Accurate Common Threads)
 * ==========================================================
 * TRIẾT LÝ:
 * - So sánh khách quan giữa 2 tác giả hoặc 2 tác phẩm.
 * - So sánh tác giả với tác phẩm chỉ để kiểm tra quan hệ quy thuộc.
 * - Không khẳng định quan hệ khi dữ liệu chưa được xác minh.
 * - Điểm chung trong danh sách phải phản ánh đúng số bản ghi thực tế.
 * ==========================================================
 */

import { DataHub } from '../../network/data-hub.js';
import { resolveAndFetch } from '../core.js';
import { escapeHTML, normalizeRouteText } from '../../utils.js';

const INVALID_INPUT_ANSWER = 'Vui lòng nhập rõ 2 đối tượng cách nhau bằng chữ "và" hoặc "với". (VD: So sánh Nguyễn Du và Nam Cao)';

function displayValue(value) {
    if (Array.isArray(value)) {
        const values = value
            .filter(item => item !== null && item !== undefined && String(item).trim())
            .map(item => escapeHTML(item));
        return values.length ? values.join(', ') : 'Chưa rõ';
    }

    if (typeof value === 'string' && value.trim()) return escapeHTML(value.trim());
    return 'Chưa rõ';
}

function getAuthorName(record, fallback = '') {
    return String(record?.title || record?.name || fallback)
        .replace(/^Chân Dung Tác Giả:\s*/i, '')
        .trim();
}

function getAuthorNames(value) {
    return String(value || '')
        .split(/\s*,\s*|\s*;\s*|\s*&\s*|\s+(?:và|va|and)\s+/i)
        .map(normalizeRouteText)
        .filter(Boolean);
}

function addFrequency(map, value) {
    if (typeof value !== 'string' || !value.trim()) return;

    const label = value.trim();
    const key = normalizeRouteText(label);
    if (!key) return;

    const current = map.get(key);
    if (current) current.count += 1;
    else map.set(key, { label, count: 1 });
}

function getMostFrequent(map) {
    return Array.from(map.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'))[0] || null;
}

function describeSharedValue(entry, total, description) {
    if (!entry || entry.count < 2) return '';

    const scope = entry.count === total
        ? 'Tất cả tác phẩm cùng'
        : `${entry.count}/${total} tác phẩm cùng`;

    return `${scope} ${description} <b>${escapeHTML(entry.label)}</b>. `;
}

export const ComparisonAgent = {
    async compare(input) {
        if (typeof input !== 'string' || !input.trim()) {
            return { answer: INVALID_INPUT_ANSWER, source: 'comparison', meta: [] };
        }

        const cleanInput = input
            .replace(/\b(so sánh|so sanh|compare|giữa|giua|sự khác nhau|su khac nhau|khac nhau)\b/gi, ' ')
            .trim();
        const parts = cleanInput.split(/\s+(và|với|va|voi)\s+/i);

        if (parts.length !== 3 || !parts[0].trim() || !parts[2].trim()) {
            return {
                answer: INVALID_INPUT_ANSWER,
                source: 'comparison',
                meta: []
            };
        }

        const entity1Name = parts[0].trim();
        const entity2Name = parts[2].trim();

        const target1 = DataHub.resolveIdFromQuery(entity1Name);
        const target2 = DataHub.resolveIdFromQuery(entity2Name);

        if (!target1 || !target2) {
            const missing = !target1 ? entity1Name : entity2Name;
            return {
                answer: `Không tìm thấy dữ liệu cho "${escapeHTML(missing)}" trong hệ thống để thực hiện so sánh.`,
                source: 'comparison',
                meta: []
            };
        }

        const [data1, data2] = await Promise.all([
            resolveAndFetch(target1.id),
            resolveAndFetch(target2.id)
        ]);

        if (!data1 || !data2) {
            return { answer: 'Lỗi khi tải dữ liệu để so sánh.', source: 'comparison', meta: [] };
        }

        return this._buildComparison(data1, data2, entity1Name, entity2Name);
    },

    _buildComparison(data1, data2, name1, name2) {
        const r1 = data1?.record;
        const r2 = data2?.record;
        const g1 = data1?.group;
        const g2 = data2?.group;

        if (!r1 || !r2 || typeof r1 !== 'object' || typeof r2 !== 'object') {
            return {
                answer: 'Không đủ dữ liệu hợp lệ để thực hiện so sánh.',
                detail: 'Cần có hai bản ghi đã được truy xuất từ danh mục.',
                source: 'comparison',
                meta: []
            };
        }

        const isAuthor1 = g1 === 'ky-tai';
        const isAuthor2 = g2 === 'ky-tai';
        const isWork1 = g1 === 'tinh-hoa';
        const isWork2 = g2 === 'tinh-hoa';
        const isAuthorPair = isAuthor1 && isAuthor2;
        const isWorkPair = isWork1 && isWork2;
        const isAuthorWorkPair = (isAuthor1 && isWork2) || (isWork1 && isAuthor2);

        if (!isAuthorPair && !isWorkPair && !isAuthorWorkPair) {
            return {
                answer: 'Hiện chỉ hỗ trợ so sánh hai tác giả, hai tác phẩm hoặc kiểm tra quan hệ giữa một tác giả và một tác phẩm.',
                detail: `Hai nhóm dữ liệu nhận được: ${escapeHTML(g1 || 'không rõ')} và ${escapeHTML(g2 || 'không rõ')}.`,
                source: 'comparison',
                meta: [r1, r2]
            };
        }

        const firstName = escapeHTML(name1 || r1.title || r1.name || 'Đối tượng thứ nhất');
        const secondName = escapeHTML(name2 || r2.title || r2.name || 'Đối tượng thứ hai');
        let answer = `Bản so sánh giữa "${firstName}" và "${secondName}":\n\n`;
        let detail = '';

        if (isAuthorPair) {
            answer += `• **Thời đại:** ${displayValue(r1.era)} | ${displayValue(r2.era)}\n`;
            answer += `• **Quốc tịch:** ${displayValue(r1.nationality)} | ${displayValue(r2.nationality)}\n`;
            answer += `• **Phong cách:** ${displayValue(r1.style)} | ${displayValue(r2.style)}\n`;
            detail = 'Thông tin được đối chiếu từ hai hồ sơ tác giả trong danh mục.';
        } else if (isWorkPair) {
            const authorLabel = work => work.authorshipStatus === 'unverified'
                ? `${displayValue(work.author)} (quy thuộc chưa xác minh)`
                : displayValue(work.author);

            answer += `• **Tác giả:** ${authorLabel(r1)} | ${authorLabel(r2)}\n`;
            answer += `• **Cảm xúc:** ${displayValue(r1.cam_xuc)} | ${displayValue(r2.cam_xuc)}\n`;
            answer += `• **Thể loại:** ${displayValue(r1.the_loai)} | ${displayValue(r2.the_loai)}\n`;
            detail = 'Thông tin được đối chiếu từ hai bản ghi tác phẩm; quy thuộc chưa xác minh được ghi chú riêng.';
        } else {
            const authorRecord = isAuthor1 ? r1 : r2;
            const workRecord = isWork1 ? r1 : r2;
            const authorFallback = isAuthor1 ? name1 : name2;
            const authorName = getAuthorName(authorRecord, authorFallback);
            const workName = String(workRecord.title || (isWork1 ? name1 : name2) || 'tác phẩm');
            const authorCandidates = getAuthorNames(workRecord.author);
            const isMatch = authorCandidates.includes(normalizeRouteText(authorName));
            const attributionStatus = workRecord.authorshipStatus;
            const attributionNote = typeof workRecord.attributionNote === 'string'
                ? workRecord.attributionNote.trim()
                : '';

            let relationText;
            if (attributionStatus === 'unverified') {
                relationText = `Chưa thể xác nhận "${escapeHTML(authorName)}" là tác giả của "${escapeHTML(workName)}" vì quy thuộc của bản ghi chưa được xác minh.`;
                detail = attributionNote || 'Quy thuộc tác giả chưa được xác minh.';
            } else if (attributionStatus === 'disputed') {
                relationText = isMatch
                    ? `Bản ghi hiện gắn "${escapeHTML(authorName)}" với tác phẩm "${escapeHTML(workName)}" theo truyền thống quy thuộc, nhưng tác quyền còn tranh luận; không thể xem đây là kết luận chắc chắn.`
                    : `Tác quyền của "${escapeHTML(workName)}" còn tranh luận và dữ liệu hiện có không xác nhận mối liên hệ trực tiếp với "${escapeHTML(authorName)}".`;
                detail = attributionNote || 'Tác quyền của bản ghi còn có ý kiến khác nhau; cần giữ nguyên trạng thái tranh luận.';
            } else {
                relationText = isMatch
                    ? `Có, "${escapeHTML(authorName)}" được ghi nhận là tác giả của tác phẩm "${escapeHTML(workName)}".`
                    : `Chưa tìm thấy liên kết tác giả trực tiếp giữa "${escapeHTML(authorName)}" và "${escapeHTML(workName)}" trong dữ liệu hiện có.`;
                detail = 'Kết luận dựa trên trường tác giả của bản ghi tác phẩm; không suy diễn từ tên gần giống.';
            }

            answer += `• **Mối quan hệ:** ${relationText}\\n`;
        }

        return {
            answer: answer.trim(),
            detail,
            source: 'comparison',
            meta: [r1, r2]
        };
    },

    /**
     * Tìm điểm chung giữa danh sách kết quả.
     * Mọi con số và cách diễn đạt đều dựa trên số bản ghi thực tế.
     *
     * @param {Array} results - Danh sách bản ghi từ DataHub.
     * @returns {string} Nhận xét về điểm chung có căn cứ.
     */
    findCommonThread(results) {
        const validResults = Array.isArray(results)
            ? results.filter(item => item && typeof item === 'object' && !Array.isArray(item))
            : [];
        if (validResults.length === 0) return '';

        const authorCount = new Map();
        const moodCount = new Map();
        const genreCount = new Map();

        validResults.forEach(work => {
            addFrequency(authorCount, work.author);

            if (Array.isArray(work.cam_xuc)) {
                work.cam_xuc.forEach(value => addFrequency(moodCount, value));
            }
            if (Array.isArray(work.the_loai)) {
                work.the_loai.forEach(value => addFrequency(genreCount, value));
            }
        });

        const total = validResults.length;
        const topMood = getMostFrequent(moodCount);
        const topGenre = getMostFrequent(genreCount);
        const topAuthor = getMostFrequent(authorCount);

        let thread = '';
        thread += describeSharedValue(topMood, total, 'mang cảm xúc');
        thread += describeSharedValue(topGenre, total, 'cùng thuộc thể loại');
        if (topAuthor && topAuthor.count > 1) {
            const scope = topAuthor.count === total
                ? 'Tất cả tác phẩm đều của cùng tác giả'
                : `${topAuthor.count}/${total} tác phẩm có cùng tác giả`;
            thread += `${scope} <b>${escapeHTML(topAuthor.label)}</b>. `;
        }

        if (!thread) {
            thread = 'Các kết quả hiện chưa có điểm chung nổi bật về tác giả, cảm xúc hoặc thể loại trong những trường dữ liệu đã đối chiếu.';
        }

        return thread.trim();
    }
};

// =====================================================================
// AGENT INFO
// =====================================================================
ComparisonAgent.agentInfo = {
    key: 'comparison',
    name: 'So Sánh AI',
    description: 'Chuyên trách so sánh 2 tác giả, 2 tác phẩm.',
    capabilities: {
        'compare-entities': 'compare'
    },
    canRead: ['work', 'author'],
    canDelegate: ['literature', 'knowledge'],
    intentPatterns: {
        'compare-entities': ['so sanh', 'compare', 'khac nhau', 'tuong dong', 'giong']
    }
};
