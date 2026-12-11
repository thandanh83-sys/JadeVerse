/**
 * ==========================================================
 * VĂN ĐẠO AI - CAPABILITY SEMANTICS & CONTEXT HELPERS
 * Vị trí: js/ai/capabilities/semantics.js
 * Version: 0.0.0
 * ==========================================================
 * Cung cấp hạ tầng dùng chung cho 11 năng lực:
 * - Chuyển đổi đầu vào tiếng Việt tự nhiên / thiếu dấu / viết tắt / tiếng lóng
 *   thông qua LanguageAdaptation và ngữ cảnh do Mộc điều phối.
 * - Nhận diện trọng tâm câu hỏi hội thoại (từng khổ, đoạn cuối, nhan đề,
 *   tâm lý nhân vật, biện pháp tu từ, bối cảnh...).
 * - Chuẩn hóa tên tác giả/tác phẩm và bảo toàn cảnh báo quy thuộc chưa xác minh.
 * - Diễn đạt tiếng Việt mạch lạc, không phán xét, không khen sáo rỗng.
 * ==========================================================
 */

import { LanguageAdaptation } from '../language-adaptation.js';
import { normalizeRouteText, stripHtml } from '../../utils.js';
import { formatWorkAttribution } from '../work-policy.js';

const FOCUS_RULES = Object.freeze([
    { key: 'title', phrases: ['y nghia nhan de', 'nhan de', 'tua de', 'ten tac pham', 'ten bai tho'] },
    { key: 'ending', phrases: ['doan cuoi', 'kho cuoi', 'cau ket', 'phan ket', 'cuoi bai', 'cuoi truyen', 'ket thuc'] },
    { key: 'opening', phrases: ['mo dau', 'kho dau', 'cau mo', 'hai cau de', 'phan mo'] },
    { key: 'stanza', phrases: ['tung kho', 'tung doan', 'moi kho', 'moi doan', 'bo cuc', 'cau truc'] },
    { key: 'psychology', phrases: ['tam ly', 'noi tam', 'tam trang', 'so phan', 'bi kich', 'noi niem', 'tinh cach', 'kho du vay', 'kho qua', 'thuong cam'] },
    { key: 'rhetoric', phrases: ['tu tu', 'bien phap tu tu', 'nghe thuat', 'but phap', 'thu phap', 'hinh anh', 'bieu tuong', 'nhip dieu', 'van dieu', 'thanh dieu', 'gieo van', 'niem luat'] },
    { key: 'context', phrases: ['hoan canh', 'boi canh', 'thoi dai', 'thoi ky', 'ra doi', 'xuat xu', 'lich su'] },
    { key: 'theme', phrases: ['chu de', 'tu tuong', 'thong diep', 'gia tri nhan dao', 'gia tri hien thuc', 'y nghia', 'noi dung chinh'] }
]);

function hasPhrase(normText, phrase) {
    if (!normText || !phrase) return false;
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`).test(normText);
}

/**
 * Nhận diện trọng tâm phân tích/hỏi tiếp từ câu hỏi hoặc ngữ cảnh hội thoại.
 * @param {string} text
 * @param {Object} context
 * @returns {string}
 */
export function detectAnalysisFocus(text, context = {}) {
    if (typeof context?.focus === 'string' && context.focus.trim()) {
        return context.focus.trim();
    }
    const sources = [
        text,
        context?.originalQuery,
        context?.understanding?.adaptedText,
        context?.understanding?.contextReconstruction?.reconstructedQuery,
        context?.parsed?.normalized
    ].filter(v => typeof v === 'string' && v.trim());

    for (const src of sources) {
        const norm = normalizeRouteText(LanguageAdaptation.adapt(src).adaptedText || src);
        for (const rule of FOCUS_RULES) {
            if (rule.phrases.some(p => hasPhrase(norm, p))) {
                return rule.key;
            }
        }
    }
    return 'general';
}

/**
 * Chuẩn hóa ngữ nghĩa & ngữ cảnh đầu vào cho các năng lực chuyên môn.
 * Giữ tương thích hoàn toàn với các caller chỉ truyền chuỗi `input`.
 *
 * @param {string} input
 * @param {Object} context
 * @returns {Object}
 */
export function adaptCapabilityQuery(input, context = {}) {
    const raw = typeof input === 'string' ? input.trim() : '';
    const adaptation = raw ? LanguageAdaptation.adapt(raw) : { adaptedText: '', slangAndTeencode: {}, dialects: {} };
    const adaptedText = adaptation.adaptedText || normalizeRouteText(raw);
    const understanding = context?.understanding || null;
    const focus = detectAnalysisFocus(raw, context);

    const activeEntity = context?.activeEntity
        || context?.parsed?.resolvedEntity
        || understanding?.reference?.primaryEntity
        || null;

    return {
        raw,
        adaptedText,
        normText: normalizeRouteText(adaptedText || raw),
        focus,
        understanding,
        activeEntity,
        expressionTraits: {
            hasTeencode: Boolean(adaptation.slangAndTeencode?.hasTeencode || understanding?.expressionAxis?.slangAndTeencode?.hasTeencode),
            hasSlang: Boolean(adaptation.slangAndTeencode?.hasSlang || understanding?.expressionAxis?.slangAndTeencode?.hasSlang),
            hasDialect: Boolean(adaptation.dialects?.hasDialect || understanding?.expressionAxis?.dialects?.hasDialect),
            isSarcastic: Boolean(adaptation.slangAndTeencode?.isSarcastic || understanding?.expressionAxis?.slangAndTeencode?.isSarcastic)
        }
    };
}

/**
 * Chuẩn hóa tên hiển thị của tác giả.
 */
export function safeAuthorName(record, fallback = '') {
    const rawName = [record?.title, record?.name]
        .find(value => typeof value === 'string' && value.trim());
    const name = rawName
        ? rawName.replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
        : '';
    return name || (typeof fallback === 'string' ? fallback.trim() : '');
}

/**
 * Chuẩn hóa tên hiển thị của tác phẩm/bản ghi.
 */
export function safeRecordTitle(record, fallback = '') {
    const raw = [record?.title, record?.name]
        .find(value => typeof value === 'string' && value.trim());
    return raw ? raw.trim() : (typeof fallback === 'string' ? fallback.trim() : '');
}

/**
 * Nối danh sách tiếng Việt tự nhiên (A; A và B; A, B và C).
 */
export function formatVietnameseList(items, conjunction = 'và') {
    const clean = (Array.isArray(items) ? items : [])
        .map(v => String(v ?? '').trim())
        .filter(Boolean);
    if (clean.length === 0) return '';
    if (clean.length === 1) return clean[0];
    if (clean.length === 2) return `${clean[0]} ${conjunction} ${clean[1]}`;
    return `${clean.slice(0, -1).join(', ')} ${conjunction} ${clean[clean.length - 1]}`;
}

/**
 * Chuyển HTML hoặc chuỗi dài thành văn bản sạch để tóm tắt / phân tích.
 */
export function cleanPlainText(value, maxLength = 0) {
    if (typeof value !== 'string') return '';
    const text = stripHtml(value).replace(/\s+/g, ' ').trim();
    if (!text) return '';
    if (maxLength > 0 && text.length > maxLength) {
        return text.slice(0, maxLength).trimEnd() + '…';
    }
    return text;
}

/**
 * Xây dựng ghi chú quy thuộc an toàn theo chuẩn Văn Hiến.
 */
export function buildWorkAttributionNote(work) {
    if (!work || typeof work !== 'object' || Array.isArray(work)) return '';
    const title = safeRecordTitle(work, 'bản ghi');
    if (work.recordType === 'collection') {
        return `"${title}" là bản ghi nhóm chủ đề / tuyển tập trong kho dữ liệu.`;
    }
    const author = typeof work.author === 'string' && work.author.trim() ? work.author.trim() : 'chưa rõ tác giả';
    if (work.authorshipStatus === 'unverified') {
        const note = typeof work.attributionNote === 'string' ? work.attributionNote.trim() : '';
        return `Bản ghi "${title}" nêu tên ${author}, nhưng quy thuộc tác giả chưa được xác minh.${note ? ` ${note}` : ''}`;
    }
    if (work.authorshipStatus === 'disputed') {
        const note = typeof work.attributionNote === 'string' ? work.attributionNote.trim() : '';
        const traditional = typeof work.traditionalAttribution === 'string' ? work.traditionalAttribution.trim() : '';
        const context = note || traditional || `Tên thường được quy thuộc: "${author}".`;
        return `Tác phẩm "${title}" có quy thuộc tác giả còn tranh luận. ${context}`;
    }
    if (work.authorshipStatus === 'verified') {
        return `Tác phẩm "${title}" do ${author} sáng tác theo hồ sơ đã xác minh.`;
    }
    const qualification = formatWorkAttribution(work);
    const note = typeof work.attributionNote === 'string' && work.attributionNote.trim()
        ? work.attributionNote.trim()
        : (typeof work.traditionalAttribution === 'string' ? work.traditionalAttribution.trim() : '');
    // An explicit authorId is a catalog relationship, not independent proof
    // of authorship. When no verified status is recorded, keep that distinction
    // visible rather than presenting the linked name as a confirmed author.
    const hasAuthorshipStatus = Object.prototype.hasOwnProperty.call(work, 'authorshipStatus')
        && typeof work.authorshipStatus === 'string'
        && work.authorshipStatus.trim().length > 0;
    if ((work.authorshipStatusPresent === false || !hasAuthorshipStatus)
        && typeof work.authorId === 'string' && work.authorId.trim()) {
        return `Danh mục liên kết "${title}" với ${author} qua trường authorId; hồ sơ chưa ghi authorshipStatus: "verified", nên đây là liên kết dữ liệu chứ chưa phải xác minh tác quyền độc lập.`;
    }
    if (work.authorshipStatusPresent === false || !Object.prototype.hasOwnProperty.call(work, 'authorshipStatus')) {
        return `Tác giả: ${qualification}.`;
    }
    return note
        ? `Bản ghi "${title}": ${qualification}. ${note}`
        : `Bản ghi "${title}": ${qualification}.`;
}

/**
 * Tách danh sách tác giả nếu trường author chứa nhiều tên.
 */
export function splitAuthorNames(value) {
    return String(value || '')
        .split(/\s*,\s*|\s*;\s*|\s*&\s*|\s+(?:và|va|and)\s+/i)
        .map(normalizeRouteText)
        .filter(Boolean);
}

/**
 * Trích xuất các thực thể xuất hiện trong chuỗi đầu vào bằng chiến lược n-gram dài nhất.
 * Dùng hàm resolveFn (thường là DataHub.resolveIdFromQuery) để bảo đảm không bịa ID.
 */
export function extractMatchedTargets(text, resolveFn, maxNgram = 12) {
    if (typeof text !== 'string' || !text.trim() || typeof resolveFn !== 'function') return [];
    const adapted = LanguageAdaptation.adapt(text);
    const norm = normalizeRouteText(adapted.adaptedText || text);
    if (!norm) return [];

    const words = norm.split(/\s+/).filter(Boolean);
    const matches = [];
    const seenIds = new Set();

    let i = 0;
    while (i < words.length) {
        let matchedSpan = 0;
        for (let len = Math.min(maxNgram, words.length - i); len >= 1; len--) {
            const phrase = words.slice(i, i + len).join(' ');
            if (phrase.length < 2) continue;
            const resolved = resolveFn(phrase);
            if (resolved && resolved.id && !seenIds.has(resolved.id)) {
                seenIds.add(resolved.id);
                matches.push({ ...resolved, matchedPhrase: phrase, startIndex: i, length: len });
                matchedSpan = len;
                break;
            }
        }
        i += matchedSpan > 0 ? matchedSpan : 1;
    }

    return matches;
}

/**
 * Rút gọn mảng giá trị string từ metadata.
 */
export function normalizeFieldArray(value) {
    if (Array.isArray(value)) {
        return value.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim());
    }
    if (typeof value === 'string' && value.trim()) {
        return [value.trim()];
    }
    return [];
}

/**
 * Chọn một phần tử từ danh sách; dùng chung cho các năng lực văn học.
 * Trả chuỗi rỗng khi đầu vào không phải mảng hoặc mảng rỗng.
 */
export function pickRandom(items) {
    if (!Array.isArray(items) || items.length === 0) return '';
    return items[Math.floor(Math.random() * items.length)];
}
