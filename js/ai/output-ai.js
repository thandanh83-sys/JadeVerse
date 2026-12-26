/**
 * ==========================================================
 * MỘC — OUTPUT AI (Bộ hiển thị kết quả AI)
 * Vị trí: js/ai/output-ai.js
 * Version: 0.0.0 (Contemplative Renderer — No Scoring)
 * ==========================================================
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. BIỂU ĐẠT, KHÔNG PHÁN XÉT (Express, Not Judge):
 *    - OutputAI không hiển thị điểm số, không xếp hạng.
 *    - Chỉ hiển thị câu trả lời, cơ duyên gặp gỡ,
 *      câu hỏi gợi mở (Socratic), lời kết.
 *    - "Điểm" duy nhất được phép xuất hiện là trong các câu
 *      trích dẫn văn bản (không phải điểm đánh giá).
 *
 * 2. TỰ CHỨA (Self-Contained):
 *    - Copy button & Toast được implement NỘI BỘ, không import
 *      từ render.js — tránh circular dependency & đảm bảo
 *      hoạt động ngay cả khi render.js chưa load.
 *    - Fallback đầy đủ: nếu DialogueEngine/Identity lỗi,
 *      vẫn render được nội dung chính.
 *
 * 3. BẠCH NGỌC (Jade Palette):
 *    - Không neon, không emoji, không gradient rực rỡ.
 *    - Chỉ dùng CSS variables: --accent, --accent-gold,
 *      --text-main, --text-muted, --border-color.
 *    - Font: var(--font-body) — Times New Roman.
 *
 * 4. XỬ LÝ KẾT QUẢ ĐA DẠNG (Robust Result Handling):
 *    - result.answer (chuẩn)
 *    - result.commentary (từ thematic results — legacy)
 *    - result.answer rỗng → hiển thị empty state
 *    - result null/undefined → hiển thị error state
 *
 * 5. TƯƠNG THÍCH NGƯỢC (Backward Compatible):
 *    - Giữ nguyên signature: render(container, result, query).
 *    - Giữ nguyên renderLoading(container).
 *    - Giữ nguyên renderError(container, message).
 *    - Meta list xử lý đúng mọi loại group (ky-tai, tinh-hoa,
 *      triet-thuyet, the-loai).
 *
 * LỊCH SỬ PHIÊN BẢN:
 * - v6.0.1: Living Intelligence Expression.
 * - v7.0.0: Contemplative Renderer.
 *   - [NEW] Toast nội bộ (Bạch Ngọc style).
 *   - [NEW] Copy button cho meta list ("Chép tất cả").
 *   - [NEW] Source label mapping (Việt hóa tên nguồn).
 *   - [NEW] Fallback khi DialogueEngine lỗi.
 *   - [NEW] Guard chống trùng lặp meta (cùng id).
 *   - [BỎ] Không còn bất kỳ hiển thị điểm nào.
 *
 * ==========================================================
 */

import { escapeHTML, removeAccents } from '../utils.js';
import { DialogueEngine } from './dialogue-engine.js';
import { Identity } from './identity.js';
import { sanitizeHTML } from './html-sanitizer.js';
import { formatAnswerHtml, normalizeAnswerText } from './answer-format.js';
import { InsightValidator } from './validators/insight-validator.js';
import { filterStyledOutput } from './moc-style.js';
import { formatWorkAttribution, isVerifiedSingleAuthorAttribution } from './work-policy.js';
import { renderVisualization } from '../runtime/chart-renderer.js';

export function formatPostProcess(value) {
    return normalizeAnswerText(value);
}

const INSIGHT_REJECTION_MESSAGE = 'Mộc chưa thể hiển thị nội dung vừa tạo vì cách diễn đạt chưa đáp ứng nguyên tắc tôn trọng và không phán xét.';

// =====================================================================
// PHẦN 1: HẰNG SỐ & HELPER NỘI BỘ
// =====================================================================

/**
 * Bảng ánh xạ source key → nhãn hiển thị tiếng Việt.
 * Dùng để thay thế các key kỹ thuật (VD: 'master-pipeline')
 * bằng nhãn thân thiện (VD: 'Hội đồng chuyên gia').
 */
const SOURCE_LABELS = Object.freeze({
    // ---- Data & Core ----
    'local-data':           'Mộc',
    'dictionary':           'Mộc',
    'search-engine':        'Mộc',
    'agent-guided-search':  'Mộc',
    'factoid':              'Mộc',
    'smart-recommendation': 'Mộc',
    'moc-rag':              'Mộc',
    'moc-rag-empty':        'Mộc',
    'moc-rag-error':        'Mộc',
    'moc-answer-unavailable': 'Mộc',

    // ---- Mộc-owned capabilities ----
    'analysis':        'Mộc',
    'master-pipeline': 'Mộc',
    'character':       'Mộc',
    'comparison':      'Mộc',
    'history':         'Mộc',
    'knowledge':       'Mộc',
    'literature':      'Mộc',
    'poetics':         'Mộc',
    'translation':     'Mộc',
    'fortune':         'Mộc',
    'khuc-tan-thuong': 'Mộc',
    'goi-mo':          'Mộc',

    // ---- Fallback ----
    'error':   'Mộc',
    'unknown': 'Mộc'
});

/**
 * SVG icon cho dot trạng thái (không emoji).
 */
const DOT_SVG = `<span class="ask-source-dot" aria-hidden="true"></span>`;

/**
 * SVG icon cho copy button (bút lông).
 */
const COPY_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`;

/**
 * Chuẩn hóa câu trả lời tra cứu tác giả khi capability cũ chỉ trả về tên riêng.
 * Chỉ thêm nhãn khi câu hỏi thực sự hỏi về tác giả và metadata có đúng một
 * tên tác giả khớp chính xác với câu trả lời; giữ nguyên trạng thái tranh luận
 * hoặc chưa xác minh.
 */
function normalizeAuthorMatchText(value) {
    return removeAccents(String(value ?? ''))
        .toLocaleLowerCase('vi')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

function appendVerificationCaveat(answer, result) {
    const detail = typeof result?.detail === 'string' ? result.detail.trim() : '';
    if (!detail || !/(?:chưa|không đủ|cần|đang|còn|tranh luận|không thể)[\s\S]{0,120}(?:kiểm chứng|xác minh|nguồn|tác quyền|quy thuộc|rà soát)|(?:kiểm chứng|xác minh|nguồn|tác quyền|quy thuộc|rà soát)[\s\S]{0,120}(?:chưa|không đủ|cần|đang|còn|tranh luận|không thể)/i.test(detail)) {
        return answer;
    }

    const answerText = String(answer ?? '').trim();
    const alreadyQualified = /(?:chưa|không đủ|cần|đang|còn|tranh luận|không thể)[\s\S]{0,120}(?:kiểm chứng|xác minh|nguồn|tác quyền|quy thuộc|rà soát)|(?:kiểm chứng|xác minh|nguồn|tác quyền|quy thuộc|rà soát)[\s\S]{0,120}(?:chưa|không đủ|cần|đang|còn|tranh luận|không thể)/i.test(answerText);
    if (alreadyQualified || answerText.toLocaleLowerCase('vi').includes(detail.toLocaleLowerCase('vi'))) return answer;
    return answerText + '\n\nLưu ý kiểm chứng: ' + detail;
}

function normalizeAuthorLookupAnswer(answer, result, query) {
    const normalizedQuery = normalizeAuthorMatchText(query);
    const asksForAuthor = /(?:^|\s)(?:ai viet|ai sang tac|ai la tac gia|tac gia|nguoi viet|do ai sang tac|cua ai)(?=\s|$)/.test(normalizedQuery);
    if (!asksForAuthor || !Array.isArray(result?.meta)) return answer;

    const records = result.meta.filter(record => record && typeof record === 'object' && !Array.isArray(record));
    const candidates = [];
    for (const record of records) {
        const data = record.data && typeof record.data === 'object' && !Array.isArray(record.data)
            ? record.data
            : record;
        const values = [
            ...(typeof data.author === 'string' ? [data.author] : []),
            ...(Array.isArray(data.authors) ? data.authors : [])
        ];
        for (const value of values) {
            if (typeof value !== 'string' || !value.trim()) continue;
            const name = value.trim();
            if (!candidates.some(item => normalizeAuthorMatchText(item.name) === normalizeAuthorMatchText(name))) {
                candidates.push({ name, record, data });
            }
        }
    }

    if (candidates.length !== 1) return answer;
    const candidate = candidates[0];
    if (normalizeAuthorMatchText(answer).replace(/\s+(?:la|la tac gia)$/, '') !== normalizeAuthorMatchText(candidate.name)) {
        return answer;
    }

    const statusPresent = Object.prototype.hasOwnProperty.call(candidate.data, 'authorshipStatus')
        || candidate.data.authorshipStatusPresent === true;
    const status = String(candidate.data.authorshipStatus || '').trim().toLowerCase();
    if (statusPresent && status !== 'verified') return answer;

    return `Tác giả ${candidate.name.replace(/[.!?。]+$/, '')}.`;
}

/**
 * SVG icon cho toast success / error.
 */
const TOAST_ICONS = Object.freeze({
    success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    error:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
    info:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`
});

// =====================================================================
// PHẦN 2: HELPER — COPY & TOAST (tự chứa)
// =====================================================================

/**
 * Copy text vào clipboard, có fallback cho trình duyệt cũ.
 *
 * @param {string} text
 * @returns {Promise<void>}
 */
function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        try {
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            ok ? resolve() : reject(new Error('execCommand copy thất bại'));
        } catch (err) {
            document.body.removeChild(ta);
            reject(err);
        }
    });
}

/**
 * Hiển thị toast thông báo — Bạch Ngọc style, không emoji.
 *
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 * @param {number} duration - ms (mặc định 2200)
 */
function showLocalToast(message, type = 'success', duration = 2200) {
    // Container dùng chung
    let container = document.getElementById('vd-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'vd-toast-container';
        container.style.cssText = `
            position: fixed;
            bottom: 30px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 10001;
            display: flex;
            flex-direction: column;
            gap: 10px;
            pointer-events: none;
            align-items: center;
        `;
        document.body.appendChild(container);
    }

    const accentColor = type === 'error'
        ? 'var(--color-error, #c0392b)'
        : (type === 'info' ? 'var(--accent-gold, #c9a96e)' : 'var(--accent, #2e8b57)');

    const toast = document.createElement('div');
    toast.style.cssText = `
        background: #ffffff;
        color: var(--text-main, #112a20);
        font-family: var(--font-body, 'Times New Roman', serif);
        font-size: 0.95rem;
        font-style: italic;
        padding: 12px 22px;
        border-radius: 999px;
        border: 1px solid var(--border-color, rgba(46,139,87,0.25));
        border-left: 3px solid ${accentColor};
        box-shadow: 0 8px 25px rgba(26, 82, 50, 0.12);
        opacity: 0;
        transform: translateY(20px);
        transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
        display: flex;
        align-items: center;
        gap: 10px;
        pointer-events: auto;
        max-width: 90vw;
    `;

    toast.innerHTML = `
        <span style="color:${accentColor};flex-shrink:0;">${TOAST_ICONS[type] || TOAST_ICONS.info}</span>
        <span>${escapeHTML(message)}</span>
    `;

    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// =====================================================================
// PHẦN 3: OUTPUT AI — BỘ RENDERER CHÍNH
// =====================================================================

export const OutputAI = {

    // =================================================================
    // 1. RENDER CHÍNH — Được gọi từ MasterAI.processQuery
    // =================================================================
    /**
     * Render kết quả AI vào container.
     *
     * @param {HTMLElement} container - Phần tử đích
     * @param {Object} result - Kết quả từ Agent
     *        { answer, detail, source, meta, ... }
     * @param {string} query - Câu hỏi gốc của người dùng
     */
    /**
     * Kiểm định câu trả lời trước khi bất kỳ nội dung AI nào được đưa lên giao diện.
     * Validator nhận object { content }, không nhận chuỗi trực tiếp.
     * Evidence được bỏ qua tường minh vì renderer không có văn bản nguồn gốc ổn định
     * để đối chiếu; các kiểm tra tone và specificity vẫn bắt buộc.
     *
     * @param {string} answer
     * @returns {{answer: string, valid: boolean, failures: Array, wasFiltered: boolean}}
     */
    validateAnswerForDisplay(answer, originalText = '') {
        const styled = filterStyledOutput(String(answer ?? ''));
        const content = styled.text;

        if (!content) {
            return { answer: '', valid: true, failures: [], wasFiltered: styled.wasFiltered };
        }

        try {
            const validation = InsightValidator.validate(
                { content },
                typeof originalText === 'string' ? originalText : '',
                { checkEvidence: typeof originalText === 'string' && originalText.length > 0 }
            );

            if (!validation.valid) {
                console.warn(
                    '[OUTPUT-AI] Đã chặn nội dung không đạt kiểm định insight:',
                    validation.failures
                );
                return {
                    answer: INSIGHT_REJECTION_MESSAGE,
                    valid: false,
                    failures: validation.failures,
                    wasFiltered: styled.wasFiltered
                };
            }

            return {
                answer: content,
                valid: true,
                failures: [],
                wasFiltered: styled.wasFiltered
            };
        } catch (error) {
            // Fail closed: không hiển thị nội dung AI nếu bộ kiểm định gặp lỗi.
            console.error('[OUTPUT-AI] InsightValidator lỗi; đã chặn nội dung chưa kiểm định.', error);
            return {
                answer: INSIGHT_REJECTION_MESSAGE,
                valid: false,
                failures: [],
                wasFiltered: styled.wasFiltered
            };
        }
    },

    render(container, result, query, options = {}) {
        if (!container) return;

        // -----------------------------------------------------------------
        // GUARD 1: result null/undefined
        // -----------------------------------------------------------------
        if (!result || typeof result !== 'object') {
            this.renderError(container, 'Mộc chưa tạo được kết quả.');
            return;
        }

        // -----------------------------------------------------------------
        // GUARD 2: result.answer rỗng — thử fallback sang commentary
        // -----------------------------------------------------------------
        let answerRaw = result.answer;
        if (!answerRaw || (typeof answerRaw === 'string' && !answerRaw.trim())) {
            answerRaw = result.commentary;
        }

        if (!answerRaw || (typeof answerRaw === 'string' && !answerRaw.trim())) {
            this._renderEmpty(container, query);
            return;
        }

        // Bổ sung nhãn vai trò cho câu hỏi tác giả nếu upstream chỉ trả về tên riêng.
        answerRaw = normalizeAuthorLookupAnswer(answerRaw, result, query);

        // Đưa cảnh báo kiểm chứng thiết yếu vào câu trả lời, không tạo thẻ Tiểu dẫn riêng.
        answerRaw = appendVerificationCaveat(answerRaw, result);

        // Kiểm định đúng nội dung cuối cùng sẽ hiển thị (kể cả commentary fallback).
        const displayResult = this.validateAnswerForDisplay(
            answerRaw,
            typeof result.evidenceText === 'string' ? result.evidenceText : ''
        );
        answerRaw = displayResult.answer;
        result.answer = answerRaw;

        if (!answerRaw.trim()) {
            this._renderEmpty(container, query);
            return;
        }

        // -----------------------------------------------------------------
        // BƯỚC 1: Xử lý hội thoại qua DialogueEngine (có guard)
        // -----------------------------------------------------------------
        let dialogue = { intro: '', followUp: '', outro: '' };
        if (result.source !== 'moc-answer-unavailable') {
            try {
                dialogue = DialogueEngine.processConversation(query, result, options);
            } catch (err) {
            console.warn('[OUTPUT-AI] DialogueEngine lỗi, dùng fallback:', err);
                dialogue = {
                    intro: this._fallbackIntro(result.source),
                    followUp: '',
                    outro: this._fallbackOutro()
                };
            }
        }

        if (!dialogue || typeof dialogue !== 'object') {
            dialogue = { intro: '', followUp: '', outro: '' };
        }

        // -----------------------------------------------------------------
        // BƯỚC 2: Nhãn nguồn (source label)
        // -----------------------------------------------------------------
        const sourceKey = String(result.source || 'unknown').toLowerCase().trim();
        const sourceLabel = SOURCE_LABELS[sourceKey] || result.source || 'Tri thức';

        // -----------------------------------------------------------------
        // BƯỚC 3: Format nội dung (HTML vs plain text)
        // -----------------------------------------------------------------
        const formattedAnswer = formatAnswerHtml(String(answerRaw));

        // Dialogue text may contain data derived from user input or retrieved records.
        const safeIntro = sanitizeHTML(dialogue.intro || '');
        const safeFollowUp = sanitizeHTML(dialogue.followUp || '');
        const safeOutro = sanitizeHTML(dialogue.outro || '');

        // -----------------------------------------------------------------
        // BƯỚC 4: Meta list (cơ duyên gặp gỡ)
        // -----------------------------------------------------------------
        const metaListHtml = this._renderMetaList(result.meta);

        // -----------------------------------------------------------------
        // BƯỚC 5: Ghép HTML cuối cùng
        // -----------------------------------------------------------------
        container.innerHTML = `
            <div class="ask-result">
                <div class="ask-source">
                    ${DOT_SVG}
                    ${escapeHTML(sourceLabel)}
                </div>

                <div class="ask-query">Hỏi: "${escapeHTML(query || '')}"</div>

                ${safeIntro ? `<div class="ask-intro">${safeIntro}</div>` : ''}

                <div class="ask-answer">
                    ${formattedAnswer}
                </div>

                ${metaListHtml}

                ${safeFollowUp}

                ${safeOutro ? `<div class="ask-outro">${safeOutro}</div>` : ''}
            </div>
        `;

        // -----------------------------------------------------------------
        // BƯỚC 6: Gắn sự kiện cho các nút copy meta item
        // -----------------------------------------------------------------
        this._bindCopyButtons(container);
        // Render only validated chart/dashboard models, using DOM text nodes and SVG attributes.
        try {
            renderVisualization(container.querySelector('.ask-result') || container, result);
        } catch (error) {
            console.warn('[OUTPUT-AI] Không thể hiển thị biểu đồ có cấu trúc:', error);
        }
    },

    // =================================================================
    // 2. RENDER META LIST — Cơ duyên gặp gỡ
    // =================================================================
    /**
     * Render danh sách meta items (nút bấm dẫn đến thực thể).
     *
     * @private
     * @param {Array} meta - Mảng các thực thể { id, title, author, era, ... }
     * @returns {string} HTML
     */
    _renderMetaList(meta) {
        if (!Array.isArray(meta) || meta.length === 0) return '';

        // Lọc & chống trùng lặp
        const seen = new Set();
        const validMetas = [];

        for (const m of meta) {
            if (!m || !m.id) continue;
            if (!m.title && !m.name) continue;
            const key = String(m.id);
            if (seen.has(key)) continue;
            seen.add(key);
            validMetas.push(m);
        }

        if (validMetas.length === 0) return '';

        // Render từng item
        const itemsHtml = validMetas.map(m => {
            const title = m.title || m.name || m.id;
            const group = this._resolveMetaGroup(m);
            const subText = this._resolveMetaSubText(m);
            const safeId = escapeHTML(m.id);
            const safeTitle = escapeHTML(title);
            const safeGroup = escapeHTML(group);
            const safeAuthor = escapeHTML(m.author || '');

            return `
                <button type="button"
                        class="ask-meta-item"
                        data-route-encyclopedia="true"
                        data-route-id="${safeId}"
                        data-route-group="${safeGroup}"
                        data-route-title="${safeTitle}"
                        data-route-author="${safeAuthor}">
                    <span class="meta-title">${safeTitle}</span>
                    ${subText ? `<span class="meta-sub">${escapeHTML(subText)}</span>` : ''}
                </button>
            `;
        }).join('');

        return `
            <div class="ask-meta-wrapper">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                    <div class="ask-meta-title">Cơ duyên gặp gỡ (chạm để xem chi tiết)</div>
                    <button type="button"
                            class="output-ai-copy-all"
                            data-copy-all="true"
                            title="Chép toàn bộ danh sách"
                            style="
                                background: rgba(255,255,255,0.9);
                                border: 1px solid var(--border-color);
                                border-radius: var(--radius-sm);
                                padding: 4px 10px;
                                font-family: var(--font-body);
                                font-size: 0.72rem;
                                font-style: italic;
                                color: var(--text-muted);
                                cursor: pointer;
                                display: inline-flex;
                                align-items: center;
                                gap: 4px;
                                opacity: 0;
                                transition: all 0.3s var(--ease-silk);
                            ">
                        ${COPY_SVG} Chép tất cả
                    </button>
                </div>
                <div class="ask-meta-list">
                    ${itemsHtml}
                </div>
            </div>
        `;
    },

    /**
     * Xác định group của meta item từ id.
     * @private
     */
    _resolveMetaGroup(m) {
        if (m._group) return String(m._group);

        const idStr = String(m.id || '');
        if (idStr.startsWith('tac-gia')) return 'ky-tai';
        if (idStr.startsWith('quyen')) return 'triet-thuyet';
        if (idStr.startsWith('the-loai')) return 'the-loai';
        return 'tinh-hoa';
    },

    /**
     * Xác định sub text (dòng phụ) cho meta item.
     * @private
     */
    _resolveMetaSubText(m) {
        if (m.recordType === 'collection') return 'Bản ghi nhóm chủ đề / tuyển tập';
        if (m.authorshipStatus === 'disputed') {
            const detail = typeof m.attributionNote === 'string' && m.attributionNote.trim()
                ? m.attributionNote.trim()
                : (typeof m.traditionalAttribution === 'string' ? m.traditionalAttribution.trim() : '');
            return `Tác quyền còn tranh luận. ${formatWorkAttribution(m)}${detail ? ` ${detail}` : ''}`;
        }
        if (this._resolveMetaGroup(m) === 'tinh-hoa' && !isVerifiedSingleAuthorAttribution(m)) {
            const note = typeof m.attributionNote === 'string' && m.attributionNote.trim()
                ? m.attributionNote.trim()
                : (typeof m.traditionalAttribution === 'string' ? m.traditionalAttribution.trim() : '');
            const context = note ? ` ${note.slice(0, 220)}${note.length > 220 ? '…' : ''}` : '';
            return `${formatWorkAttribution(m)}.${context}`;
        }
        if (m.verificationStatus === 'needs-source') return 'Thông tin đang chờ nguồn kiểm chứng';
        if (m.verificationStatus === 'source-listed-unreviewed') return 'Nguồn đã liệt kê, chưa rà soát';
        if (m.author) return `Tác giả: ${m.author}`;
        if (m.era) return `Thời kỳ: ${m.era}`;
        if (m.nationality) return `Quốc tịch: ${m.nationality}`;
        return '';
    },

    // =================================================================
    // 3. BIND COPY BUTTONS
    // =================================================================
    /**
     * Gắn sự kiện cho các nút copy trong container.
     *
     * @private
     * @param {HTMLElement} container
     */
    _bindCopyButtons(container) {
        if (!container) return;

        // 3.1. Nút "Chép tất cả" (cho meta list)
        const copyAllBtn = container.querySelector('.output-ai-copy-all');
        if (copyAllBtn) {
            // Hiện nút khi hover wrapper
            const wrapper = copyAllBtn.closest('.ask-meta-wrapper');
            if (wrapper) {
                wrapper.addEventListener('mouseenter', () => {
                    copyAllBtn.style.opacity = '1';
                });
                wrapper.addEventListener('mouseleave', () => {
                    copyAllBtn.style.opacity = '0';
                });
            }

            copyAllBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();

                // Thu thập toàn bộ meta items
                const items = container.querySelectorAll('.ask-meta-item');
                const lines = [];
                items.forEach(btn => {
                    const title = btn.querySelector('.meta-title')?.textContent || '';
                    const sub = btn.querySelector('.meta-sub')?.textContent || '';
                    if (title) {
                        lines.push(sub ? `- ${title} (${sub})` : `- ${title}`);
                    }
                });

                if (lines.length === 0) {
                    showLocalToast('Không có gì để chép.', 'info');
                    return;
                }

                const text = lines.join('\n');
                const originalHtml = copyAllBtn.innerHTML;

                copyToClipboard(text)
                    .then(() => {
                        copyAllBtn.innerHTML = `${COPY_SVG} Đã chép`;
                        copyAllBtn.style.color = 'var(--accent)';
                        copyAllBtn.style.borderColor = 'var(--accent)';
                        showLocalToast(`Đã chép ${lines.length} mục.`, 'success');

                        setTimeout(() => {
                            copyAllBtn.innerHTML = originalHtml;
                            copyAllBtn.style.color = '';
                            copyAllBtn.style.borderColor = '';
                        }, 1800);
                    })
                    .catch(() => {
                        showLocalToast('Trình duyệt từ chối sao chép.', 'error');
                    });
            });
        }
    },

    // =================================================================
    // 4. RENDER LOADING — Trạng thái đang xử lý
    // =================================================================
    /**
     * Hiển thị trạng thái đang tải — Bạch Ngọc style.
     *
     * @param {HTMLElement} container
     */
    renderLoading(container) {
        if (!container) return;

        const pronounsSelf = (Identity && Identity.pronouns && Identity.pronouns.self) || 'Ta';

        container.innerHTML = `
            <div class="ask-loading" style="padding: 40px 20px;">
                <div class="spinner"></div>
                <p style="
                    font-family: var(--font-body);
                    font-size: 1.05rem;
                    color: var(--text-muted);
                    font-style: italic;
                    margin-top: 20px;
                    text-align: center;
                    line-height: 1.7;
                ">
                    ${escapeHTML(pronounsSelf)} đang lắng nghe và chiêm nghiệm...
                </p>
            </div>
        `;
    },

    // =================================================================
    // 5. RENDER ERROR — Trạng thái lỗi
    // =================================================================
    /**
     * Hiển thị trạng thái lỗi — Bạch Ngọc style.
     *
     * @param {HTMLElement} container
     * @param {string} message - Thông điệp lỗi (kỹ thuật)
     */
    renderError(container, message) {
        if (!container) return;

        const humility = (Identity && Identity.philosophy && Identity.philosophy.humility)
            || 'Khiêm nhường trước văn chương làm nên phong thái.';

        container.innerHTML = `
            <div class="ask-result ask-error">
                <div class="ask-source" style="background: rgba(163, 107, 107, 0.1); color: #a36b6b;">
                    <span class="ask-source-dot" style="background: #a36b6b; box-shadow: 0 0 0 2px rgba(163, 107, 107, 0.2);" aria-hidden="true"></span>
                    Cảnh báo
                </div>
                <div class="ask-answer" style="color: #a36b6b; font-style: italic;">
                    ${escapeHTML(humility)}
                </div>
                <div class="ask-detail-box" style="border-left-color: #a36b6b; background: rgba(163, 107, 107, 0.04);">
                    <div class="ask-detail-label" style="color: #a36b6b;">Chi tiết kỹ thuật</div>
                    <div class="ask-detail-content">
                        ${escapeHTML(message || 'Đã xảy ra lỗi không xác định.')}
                    </div>
                </div>
            </div>
        `;
    },

    // =================================================================
    // 6. RENDER EMPTY — Trạng thái rỗng (không có câu trả lời)
    // =================================================================
    /**
     * Hiển thị trạng thái "hư không" — khi không có câu trả lời.
     *
     * @private
     * @param {HTMLElement} container
     * @param {string} query
     */
    _renderEmpty(container, query) {
        if (!container) return;

        const pronounsUser = (Identity && Identity.pronouns && Identity.pronouns.user) || 'Bạn';

        container.innerHTML = `
            <div class="ask-result ask-error" style="border-left-color: var(--text-muted);">
                <div class="ask-source" style="background: rgba(74, 107, 93, 0.08); color: var(--text-muted);">
                    <span class="ask-source-dot" style="background: var(--text-muted); box-shadow: 0 0 0 2px rgba(74, 107, 93, 0.15);" aria-hidden="true"></span>
                    Hư không
                </div>
                <div class="ask-query">Hỏi: "${escapeHTML(query || '')}"</div>
                <div class="ask-answer" style="color: var(--text-muted); font-style: italic;">
                    Đạo lý rộng sâu, vốn hiểu biết của ${escapeHTML(pronounsSelf)} hiện chưa chạm tới.
                    Mong ${escapeHTML(pronounsUser)} thứ lỗi.
                </div>
            </div>
        `;
    },

    // =================================================================
    // 7. FALLBACK INTRO / OUTRO (khi DialogueEngine lỗi)
    // =================================================================
    /**
     * Lời dẫn dự phòng (khi DialogueEngine không khả dụng).
     * @private
     */
    _fallbackIntro(source) {
        const pronounsSelf = (Identity && Identity.pronouns && Identity.pronouns.self) || 'Ta';
        const pronounsUser = (Identity && Identity.pronouns && Identity.pronouns.user) || 'Bạn';

        const intros = {
            'dictionary': `Ngôn từ là nhà của hiện hữu. Mời ${pronounsUser} cùng bóc tách:`,
            'analysis': `Đứng trước cái đẹp, ngôn từ đôi khi trở nên bất lực.`,
            'master-pipeline': `Đứng trước một tác phẩm văn học, cái nhìn đơn chiều không bao giờ đủ.`,
            'default': `Giữa muôn vàn điều cần khám phá, ${pronounsSelf} xin gửi đến ${pronounsUser} đôi lời:`
        };

        return intros[source] || intros['default'];
    },

    /**
     * Lời kết dự phòng (khi DialogueEngine không khả dụng).
     * @private
     */
    _fallbackOutro() {
        const philosophy = (Identity && Identity.philosophy) || {};
        const options = [
            philosophy.reasoning,
            philosophy.empathy,
            philosophy.humility,
            'Học để hiểu sâu hơn, không chỉ để biết nhiều hơn.',
            'Văn chương là tấm gương soi chiếu tâm hồn người đọc.'
        ].filter(Boolean);

        const picked = options[Math.floor(Math.random() * options.length)];
        return `— ${picked} —`;
    }
};

// =====================================================================
// GHI CHÚ CHO NGƯỜI BẢO TRÌ
// =====================================================================
/**
 * SAU KHI DÙNG output-ai.js v7.0.0, BẠN CẦN:
 *
 * 1. CSS (trong css/components.css hoặc file tương đương):
 *    Thêm hover effect cho nút "Chép tất cả":
 *    .ask-meta-wrapper:hover .output-ai-copy-all {
 *        opacity: 1 !important;
 *    }
 *
 * 2. Không cần sửa gì ở các file khác:
 *    - master.js đã gọi OutputAI.render(container, result, query)
 *    - OutputAI tự xử lý mọi loại result.
 *
 * 3. Kiểm tra sau khi deploy:
 *    - Hỏi AI một câu → kiểm tra có hiển thị đúng không.
 *    - Nếu có meta list → hover vào wrapper → nút "Chép tất cả" hiện ra.
 *    - Bấm "Chép tất cả" → toast "Đã chép N mục." xuất hiện.
 *
 * 4. KHÔNG BAO GIỜ thêm hiển thị điểm số vào file này.
 *    Đó là tư duy của Prompt Evaluator, không phải Mộc.
 *
 * 5. Triết lý cốt lõi:
 *    - Ta — Bạn
 *    - Không phán xét
 *    - Không chấm điểm
 *    - Chỉ chiêm nghiệm, gợi mở, tôn vinh
 */
