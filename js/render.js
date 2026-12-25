/**
 * ==========================================================
 * NGỌC THANH — RENDER MODULE
 * Vị trí: js/render.js
 * Version: 0.0.0 (Structured Record Metadata & Sources)
 * ==========================================================
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. KHÔNG CHẤM ĐIỂM (No Scoring):
 *    - Không có hàm nào render điểm số.
 *    - Chỉ có câu hỏi chiêm nghiệm và lời gợi mở.
 *
 * 2. TÁCH BIỆT RENDER LOGIC:
 *    - renderHeritage:               Văn Hiến (danh sách tác phẩm)
 *    - renderEncyclopedia:           Bách Khoa (accordion)
 *    - renderPagination:             Phân trang
 *    - renderContemplativeQuestions: Câu hỏi chiêm nghiệm
 *    - renderCopyButton:             Nút copy từng tầng
 *    - showToast:                    Thông báo Bạch Ngọc
 *    - renderSkeleton:               Skeleton loading
 *
 * 3. UI BẠCH NGỌC:
 *    - Không gradient neon, không emoji.
 *    - Chỉ dùng CSS variables.
 *
 * 4. TƯƠNG THÍCH NGƯỢC:
 *    - Tất cả export cũ vẫn giữ nguyên.
 *    - Chỉ THÊM hàm mới, không XÓA hàm cũ.
 *
 * LỊCH SỬ PHIÊN BẢN:
 * - v2.3.0: Clean UI & Intent Router UX.
 * - v3.0.0: Contemplative UI (không chấm điểm), Toast, Skeleton, Copy.
 * - v3.1.0: [FIX] Work Card click — thêm data-route-* vào OUTER div
 *           để click bất kỳ chỗ nào cũng điều hướng được, không chỉ
 *           phải nhắm trúng chữ tiêu đề như trước.
 * ==========================================================
 */

import { APP_DATA, STATE, ICONS, ITEMS_PER_PAGE, ENCY_ITEMS_PER_PAGE } from './config.js';
import { escapeHTML, normalizeRouteId, normalizeRouteText, highlightText, formatContent, removeAccents } from './utils.js';
import { sanitizeHTML } from './ai/html-sanitizer.js';
import { MocAI } from './ai.js';
import { formatWorkAttribution, isRecommendationWork, isSingleAuthorAttributionEligible, isVerifiedSingleAuthorAttribution } from './ai/work-policy.js';

const encodeInlineArg = value => encodeURIComponent(String(value ?? '')).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

let encyclopediaSearchSequence = 0;

const WORK_FORM_LABELS = Object.freeze({"individual_poem":"Tác phẩm thơ độc lập (bài thơ)","poetry_collection":"Tập thơ","poetry_anthology":"Tuyển tập thơ","author_poetry_selection":"Tuyển chọn thơ theo tác giả","thematic_poetry_selection":"Tuyển chọn thơ theo chủ đề","long_poem_ngam_khuc":"Tác phẩm ngâm khúc dài","narrative_poem":"Truyện thơ","epic_poem":"Trường ca","poem_excerpt":"Đoạn trích từ tác phẩm thơ dài"});
function getWorkFormLabel(record) {
    return record && typeof record.workForm === 'string' ? (WORK_FORM_LABELS[record.workForm] || '') : '';
}

// =====================================================================
// MODULE 1: LAZY LOAD (TỐI ƯU HIỆU NĂNG CUỘN)
// =====================================================================
export const PerformanceEngine = (() => {
    const observer = typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: "0px 0px 400px 0px", threshold: 0.01 })
        : null;

    return {
        observe: (sel) => {
            if (!observer || typeof document === 'undefined') return;
            document.querySelectorAll(sel).forEach(el => observer.observe(el));
        }
    };
})();

// =====================================================================
// MODULE 2: BẠCH NGỌC UI HELPERS
// =====================================================================

/**
 * Hiển thị Toast thông báo (style Bạch Ngọc — không emoji, không neon).
 *
 * @param {string} message - Nội dung thông báo
 * @param {string} type    - 'success' | 'error' | 'info'
 * @param {number} duration - Thời gian hiển thị (ms), mặc định 2500
 */
export function showToast(message, type = 'success', duration = 2500) {
    let container = document.getElementById('vd-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'vd-toast-container';
        container.style.cssText = `
            position: fixed;
            bottom: 30px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 10000;
            display: flex;
            flex-direction: column;
            gap: 10px;
            pointer-events: none;
            align-items: center;
        `;
        document.body.appendChild(container);
    }

    const icons = {
        success: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
        error:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
        info:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`
    };

    const accentColor = type === 'error' ? 'var(--color-error, #c0392b)' : 'var(--accent, #2e8b57)';

    const toast = document.createElement('div');
    toast.style.cssText = `
        background: #ffffff;
        color: var(--text-main, #112a20);
        font-family: var(--font-body, 'Times New Roman', serif);
        font-size: 0.95rem;
        font-style: italic;
        padding: 12px 22px;
        border-radius: 999px;
        border: 1px solid var(--border-color, rgba(46, 139, 87, 0.25));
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
        <span style="color:${accentColor};flex-shrink:0;">${icons[type] || icons.info}</span>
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

/**
 * Render câu hỏi chiêm nghiệm (thay thế hoàn toàn điểm số).
 */
export function renderContemplativeQuestions(questions) {
    const safeQuestions = Array.isArray(questions)
        ? questions.filter(question =>
            question && typeof question === 'object' && !Array.isArray(question)
            && typeof question.question === 'string' && question.question.trim()
        )
        : [];
    if (safeQuestions.length === 0) {
        return `<p style="font-style: italic; color: var(--text-muted); text-align: center; padding: 20px 0;">
            Chưa có gợi mở nào. Mời Bạn đọc chậm lại và tự cảm nhận.
        </p>`;
    }

    const fleuronSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--accent-gold); flex-shrink: 0; margin-top: 4px;" aria-hidden="true"><path d="M12 2C9 5 6 8 6 12s3 7 6 10c3-3 6-6 6-10s-3-7-6-10z"></path><path d="M12 2v20"></path></svg>`;

    return safeQuestions.map(q => `
        <div class="contemplative-question" style="display: flex; gap: 12px; padding: 12px 0; border-bottom: 1px dashed rgba(46, 139, 87, 0.15); line-height: 1.7;">
            ${fleuronSvg}
            <div style="flex: 1;">
                ${q.quote ? `<div style="font-style: italic; color: var(--accent-text); margin-bottom: 6px;">“${escapeHTML(q.quote)}”</div>` : ''}
                <div>${sanitizeHTML(q.question || '')}</div>
            </div>
        </div>
    `).join('');
}

/**
 * Render nút copy từng tầng (chỉ hiện khi hover).
 */
export function renderCopyButton(textToCopy, label = 'Chép') {
    const penSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`;
    const encoded = encodeURIComponent(textToCopy || '');

    return `
        <button type="button"
                class="btn-copy-section"
                data-copy-content="${encoded}"
                onclick="window.__vandao_copySection(this)"
                title="Chép nội dung này"
                style="
                    background: rgba(255, 255, 255, 0.9);
                    border: 1px solid var(--border-color);
                    border-radius: var(--radius-sm);
                    padding: 4px 10px;
                    font-family: var(--font-body);
                    font-size: 0.75rem;
                    font-style: italic;
                    color: var(--text-muted);
                    cursor: pointer;
                    opacity: 0;
                    transition: all 0.3s var(--ease-silk);
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    float: right;
                ">
            ${penSvg} ${escapeHTML(label)}
        </button>
    `;
}

/**
 * Render Skeleton loading (style Bạch Ngọc).
 */
export function renderSkeleton(count = 3) {
    const safeCount = Number.isFinite(count) ? Math.max(0, Math.min(12, Math.floor(count))) : 3;
    const items = Array.from({ length: safeCount }, () => `
        <div class="skeleton-bach-ngoc" style="height: 180px; border-radius: var(--radius-card); margin-bottom: 12px;"></div>
    `).join('');

    return `<div class="skeleton-wrapper">${items}</div>`;
}

// =====================================================================
// MODULE 3: VĂN HIẾN (DANH SÁCH TÁC PHẨM)
// =====================================================================

export function initMainFilters() {
    const mainBar = document.getElementById('main-filter-bar');
    if (!mainBar || !Array.isArray(APP_DATA.WORKS_DATA) || !APP_DATA.WORKS_DATA.length) return;

    let html = `<button class="filter-btn active" onclick="window.filterMainCategory('all', this)">Tất cả</button>`;
    Object.keys(APP_DATA.CATEGORY_NAMES || {}).forEach(cat => {
        const encodedCategory = encodeInlineArg(cat);
        html += `<button class="filter-btn" onclick="window.filterMainCategory(decodeURIComponent('${encodedCategory}'), this)">${escapeHTML(APP_DATA.CATEGORY_NAMES[cat])}</button>`;
    });
    mainBar.innerHTML = html;
}

export function filterMainCategory(category, btnElement) {
    STATE.currentMainCat = category;
    STATE.currentGenre = 'all';
    STATE.currentPage = 1;

    document.querySelectorAll('#main-filter-bar .filter-btn').forEach(b => b.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');

    const subBar = document.getElementById('sub-filter-bar');
    if (!subBar) return;

    if (category === 'all') {
        subBar.style.display = 'none';
        renderHeritage();
        return;
    }

    const itemsInCat = (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : []).filter(i => i && i.loai_hinh === category);
    const uniqueGenres = new Set();
    itemsInCat.forEach(i => {
        if (Array.isArray(i.the_loai)) i.the_loai.forEach(g => uniqueGenres.add(g));
    });

    if (!uniqueGenres.size) {
        subBar.style.display = 'none';
    } else {
        subBar.style.display = 'flex';
        let html = `<button class="filter-btn active" onclick="window.filterSubGenre('all', this)" style="padding:6px 16px;font-size:0.8rem;">Tất cả thể loại</button>`;
        Array.from(uniqueGenres).sort().forEach(g => {
            const encodedGenre = encodeInlineArg(g);
            html += `<button class="filter-btn" onclick="window.filterSubGenre(decodeURIComponent('${encodedGenre}'), this)" style="padding:6px 16px;font-size:0.8rem;">${escapeHTML(g)}</button>`;
        });
        subBar.innerHTML = html;
    }
    renderHeritage();
}

export function filterSubGenre(genre, btnElement) {
    STATE.currentGenre = genre;
    STATE.currentPage = 1;
    document.querySelectorAll('#sub-filter-bar .filter-btn').forEach(b => b.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');
    renderHeritage();
}

export function renderHeritage() {
    const grid = document.getElementById('heritage-grid');
    const searchInput = document.getElementById('search-input');
    const keyword = searchInput ? searchInput.value.toLowerCase().trim() : '';
    if (!grid) return;

    let data = Array.isArray(APP_DATA.WORKS_DATA)
        ? APP_DATA.WORKS_DATA.filter(item => item && typeof item === 'object')
        : [];
    if (STATE.currentMainCat !== 'all') data = data.filter(i => i.loai_hinh === STATE.currentMainCat);
    if (STATE.currentGenre !== 'all') data = data.filter(i =>
        Array.isArray(i.the_loai) ? i.the_loai.includes(STATE.currentGenre) : i.the_loai === STATE.currentGenre
    );
    if (keyword) {
        const stopwords = new Set([
            'cua', 'va', 'la', 'co', 'trong', 'cho', 'nhung', 'cac', 'mot',
            'duoc', 'voi', 'da', 'de', 'khi', 'ra', 've', 'tu', 'nhu',
            'nguoi', 'tai', 'thi', 'ma', 'nay', 'do', 'se', 'dang',
            'tac', 'gia', 'pham', 'nha', 'tho', 'van', 'hoc'
        ]);
        const query = normalizeRouteText(keyword);
        const terms = query.split(/\s+/).filter(term => term.length > 1 && !stopwords.has(term));
        if (!query) {
            // Punctuation-only or symbol-only input must not become an empty
            // substring search, because every record includes the empty string.
            data = [];
        } else {
            data = data.filter(item => {
                const asSearchText = value => Array.isArray(value)
                    ? value.filter(entry => typeof entry === 'string').join(' ')
                    : (typeof value === 'string' ? value : '');
                const searchable = normalizeRouteText([
                    item.title, item.name, item.author, item.desc, item.description,
                    item.content, item.era, item.script, item.loai_hinh, item.genre,
                    item.category, item.nationality, item.recordType, item.workForm,
                    item.authorshipStatus, item.attributionNote, item.verificationStatus,
                    item.verificationNote, asSearchText(item.the_loai), asSearchText(item.tags),
                    asSearchText(item.cam_xuc), asSearchText(item.style), asSearchText(item.aliases)
                ].filter(value => typeof value === 'string' && value.trim()).join(' '));
                return terms.length
                    ? terms.every(term => searchable.includes(term))
                    : searchable.includes(query);
            });
        }
    }

    if (!data.length) {
        const isQuestion = /[?]|\b(la ai|la gi|the nao|tai sao|nhu the nao|ai viet)\b/i.test(keyword);

        if (isQuestion) {
            grid.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:40px;">
                    <p style="font-size:1.1rem; color:var(--text-main); margin-bottom:15px; font-family:var(--font-body);">
                        Có vẻ Bạn đang đặt một câu hỏi?
                    </p>
                    <p style="color:var(--text-muted);font-style:italic;margin-bottom:20px;">
                        Nhấn <strong>Enter</strong> hoặc click nút bên dưới để Hỏi Đạo AI.
                    </p>
                    <button class="btn-ask-ai" onclick="window.triggerSmartSearch('search-input', 'heritage-grid', 'main-filter-bar', 'pagination-container')">
                        Hỏi Đạo AI ngay
                    </button>
                </div>
            `;
        } else {
            grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-muted);font-style:italic;">Không tìm thấy mục từ nào phù hợp.</p>`;
        }
        const pagContainer = document.getElementById('pagination-container');
        if (pagContainer) pagContainer.innerHTML = '';
        return;
    }

    const totalPages = Math.ceil(data.length / ITEMS_PER_PAGE);
    if (STATE.currentPage > totalPages) STATE.currentPage = totalPages;
    if (STATE.currentPage < 1) STATE.currentPage = 1;
    const paged = data.slice((STATE.currentPage - 1) * ITEMS_PER_PAGE, STATE.currentPage * ITEMS_PER_PAGE);

    grid.innerHTML = paged.map(item => {
        const tags = Array.isArray(item.the_loai) ? item.the_loai.map(g => `<span class="h-tag">${escapeHTML(g)}</span>`).join(' ') : '';
        const safeId = escapeHTML(item.id || '');
        const safeTitle = escapeHTML(item.title || '');
        const safeAuthor = escapeHTML(item.author || '');
        const btn = item.id ? `<button type="button" class="detail-btn" data-route-encyclopedia="true" data-route-id="${safeId}" data-route-group="tinh-hoa" data-route-title="${safeTitle}" data-route-author="${safeAuthor}">Chi tiết ${ICONS.arrowRight}</button>` : '';
        return `
        <div class="heritage-card" id="heritage-${escapeHTML(normalizeRouteId(item.id || ''))}" data-item-id="${safeId}" data-group="tinh-hoa">
            <div style="display:flex;flex-wrap:wrap;margin-bottom:10px;">${tags}</div>
            <h3>${safeTitle}</h3>
            <div class="h-author">${ICONS.pen} ${safeAuthor}</div>
            <p>${escapeHTML(item.desc || '')}</p>
            <div class="h-meta">
                <div style="display:flex;gap:10px;flex-wrap:wrap;">
                    <span>${ICONS.clock} ${escapeHTML(item.era || 'Mọi thời đại')}</span>
                    <span>${ICONS.scroll} ${escapeHTML(item.script || 'Đa dạng')}</span>
                </div>
                ${btn}
            </div>
        </div>`;
    }).join('');

    renderPagination(totalPages, 'pagination-container', 'heritage');
    PerformanceEngine.observe('.heritage-card');
}

// =====================================================================
// MODULE 4: CONTENT MANAGER (QUẢN LÝ NỘI DUNG QUA DATAHUB)
// =====================================================================

export const ContentManager = (() => {
    async function load(item, group, signal) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
            || typeof item.id !== 'string' || !item.id.trim()) {
            return { content: '' };
        }

        try {
            const detail = await MocAI.getRecordDetail(item.id, { signal });
            if (signal?.aborted) {
                const error = new Error('The content request was aborted.');
                error.name = 'AbortError';
                throw error;
            }

            const record = detail && typeof detail === 'object' && !Array.isArray(detail)
                ? detail
                : {};
            const content = [record.content, record.description]
                .find(value => typeof value === 'string' && value.trim()) || '';
            return { ...record, content };
        } catch (err) {
            if (err?.name === 'AbortError' || signal?.aborted) {
                console.log(`[CONTENT] Huỷ tải: ${item.id}`);
                throw err;
            }
            throw err;
        }
    }
    return { load, clearCache: () => MocAI.clearDataCache() };
})();

const accordionAbortControllers = new Map();
let encyclopediaCardHydrationController = null;
let encyclopediaCardHydrationSequence = 0;


/**
 * Tạo dòng nhận diện đầu mục Bách Khoa theo đúng vai trò của bản ghi.
 * Nội dung chính vẫn lấy nguyên từ hồ sơ; ghi chú quy thuộc/kiểm chứng
 * được đặt cùng mạch nội dung, không tạo một thẻ thông tin riêng.
 */
export function formatEncyclopediaDisplayTitle(item, group = item?._group || '') {
    const rawTitle = String(item?.title || item?.name || 'Không có tiêu đề').trim();
    if (group !== 'ky-tai') return rawTitle;

    const authorName = rawTitle.replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
    return authorName ? 'Tác giả: ' + authorName : rawTitle;
}

export function buildEncyclopediaEntryLead(item, group, detail = null) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return '';

    const record = {
        ...item,
        ...(detail && typeof detail === 'object' && !Array.isArray(detail) ? detail : {})
    };

    // Mộc Kí và hồ sơ tác giả đã có nhận diện ở đầu cửa sổ; không lặp nhãn/tên trong nội dung.
    if (group === 'triet-thuyet' || group === 'ky-tai') return '';

    let label = '';
    let value = '';
    const notes = [];
    const workFormLabel = getWorkFormLabel(record);
    if (workFormLabel && record.recordType !== 'collection') notes.push({ label: 'Dạng văn bản', value: workFormLabel });

    if (group === 'tinh-hoa') {
        const status = typeof record.authorshipStatus === 'string'
            ? record.authorshipStatus.trim().toLowerCase()
            : '';
        const hasAuthor = (typeof record.author === 'string' && record.author.trim())
            || (Array.isArray(record.author) && record.author.some(name => typeof name === 'string' && name.trim()))
            || (Array.isArray(record.authors) && record.authors.some(name => typeof name === 'string' && name.trim()));

        value = formatWorkAttribution(record);
        if (record.recordType === 'collection') {
            label = 'Dạng bản ghi';
            value = workFormLabel || 'Tập hợp nhiều bài thơ';
        } else if (status === 'disputed' || status === 'unverified') {
            label = 'Thông tin quy thuộc';
        } else if (status === 'co-authored') {
            label = 'Đồng tác giả';
        } else if (status === 'anonymous') {
            label = 'Tác giả';
        } else if (isVerifiedSingleAuthorAttribution(record)) {
            label = 'Tác giả';
        } else if (hasAuthor) {
            label = 'Tác giả ghi trong danh mục';
        } else {
            label = 'Tác giả';
            value = 'Chưa có dữ liệu tác giả.';
        }
        if (typeof record.attributionNote === 'string' && record.attributionNote.trim()) {
            notes.push({ label: 'Ghi chú quy thuộc', value: record.attributionNote.trim() });
        }
    } else if (group === 'the-loai') {
        label = 'Thể loại';
        value = String(record.name || record.title || '').trim();
    }

    if (typeof record.verificationNote === 'string' && record.verificationNote.trim()) {
        notes.push({ label: 'Lưu ý kiểm chứng', value: record.verificationNote.trim() });
    }

    if (!label || !value) return '';

    const notesHtml = notes.map(note =>
        '<p class="encyclopedia-entry-note"><strong>'
        + escapeHTML(note.label) + ':</strong> '
        + escapeHTML(note.value) + '</p>'
    ).join('');

    return '<div class="encyclopedia-entry-lead">'
        + '<p class="encyclopedia-entry-role"><strong>' + escapeHTML(label)
        + ':</strong> ' + escapeHTML(value) + '</p>'
        + notesHtml
        + '</div>';
}

export function findEncyclopediaItem(id, group) {
    if (typeof id !== 'string' || !id.trim()) return null;
    const meta = MocAI.getRecordMetadata(id);
    if (!meta || (group && meta.group !== group)) return null;
    return meta.data && typeof meta.data === 'object' && !Array.isArray(meta.data)
        ? meta.data
        : null;
}


function encyclopediaPlainText(value) {
    return String(value ?? '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/(?:p|h[1-6]|li)>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
}

function shortenEncyclopediaText(value, limit = 210) {
    const text = encyclopediaPlainText(value);
    if (text.length <= limit) return text;
    const boundary = text.lastIndexOf(' ', limit - 1);
    return text.slice(0, boundary > limit * 0.65 ? boundary : limit).trimEnd() + '…';
}

/**
 * Build a compact, source-grounded card model. Missing metadata stays absent;
 * the renderer never substitutes guessed dates, languages or authors.
 */
function normalizeAuthorTag(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .toLocaleLowerCase('vi')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function formatAuthorLiteraryGenres(record) {
    const explicit = [
        record.literaryGenres,
        record.genres,
        record.genre,
        record.the_loai,
        record.workGenres
    ];
    const supplied = explicit.flatMap(value =>
        Array.isArray(value) ? value : (typeof value === 'string' ? [value] : [])
    ).filter(value => typeof value === 'string' && value.trim());

    const source = supplied.length
        ? supplied
        : (Array.isArray(record.tags) ? record.tags : []);

    const labels = [];
    const rules = [
        [/^(?:ngu ngon|truyen ngu ngon)$/, 'Truyện ngụ ngôn'],
        [/^(?:truyen dan gian|dan gian)$/, 'Truyện dân gian'],
        [/^(?:truyen co tich|co tich)$/, 'Truyện cổ tích'],
        [/^truyen tho nom$/, 'Truyện thơ Nôm'],
        [/^tho nom$/, 'Thơ Nôm'],
        [/^tho chu han$/, 'Thơ chữ Hán'],
        [/^(?:tho moi|tho tru tinh)$/, 'Thơ trữ tình'],
        [/^(?:tho duong luat|tho duong)$/, 'Thơ Đường luật'],
        [/^truyen ngan$/, 'Truyện ngắn'],
        [/^(?:tieu thuyet|truyen dai)$/, 'Tiểu thuyết'],
        [/^but ky$/, 'Bút ký'],
        [/^(?:tuy but|tuy ki)$/, 'Tùy bút'],
        [/^kich$/, 'Kịch'],
        [/^(?:truong ca|su thi)$/, 'Trường ca / Sử thi'],
        [/^(?:van chinh luan|chinh luan)$/, 'Văn chính luận'],
        [/^(?:phe binh van hoc|phe binh)$/, 'Phê bình văn học']
    ];

    for (const value of source) {
        const normalized = normalizeAuthorTag(value);
        const match = rules.find(([pattern]) => pattern.test(normalized));
        if (match && !labels.includes(match[1])) labels.push(match[1]);
    }

    // If tags do not carry a literary genre, read only the author's documented
    // career/works section. This keeps the byline grounded in the profile.
    if (!labels.length && typeof record.content === 'string') {
        const sections = [...record.content.matchAll(
            /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>\s*([\s\S]*?)(?=<h[1-6]\b|$)/gi
        )];
        const careerSection = sections.find(match =>
            /sự nghiệp|sang tac|tác phẩm/i.test(
                encyclopediaPlainText(String(match[1] || ''))
            )
        );
        const workText = normalizeAuthorTag(
            encyclopediaPlainText(String(careerSection?.[2] || ''))
        );
        const workRules = [
            [/\bngu ngon\b/, 'Truyện ngụ ngôn'],
            [/\btruyen dan gian\b/, 'Truyện dân gian'],
            [/\btruyen co tich\b/, 'Truyện cổ tích'],
            [/\btruyen ngan\b/, 'Truyện ngắn'],
            [/\btieu thuyet\b/, 'Tiểu thuyết'],
            [/\btieu luan\b/, 'Tiểu luận'],
            [/\bkich\b/, 'Kịch'],
            [/\bbut ky\b/, 'Bút ký'],
            [/\btuy but\b/, 'Tùy bút'],
            [/\btho\b/, 'Thơ']
        ];
        for (const [pattern, label] of workRules) {
            if (pattern.test(workText) && !labels.includes(label)) labels.push(label);
        }
    }

    return labels.slice(0, 3).join(' · ');
}

function extractAuthorEpithet(record) {
    const explicit = [
        record.epithet,
        record.honorific,
        record.sobriquet,
        record.authorDesignation,
        record.designation
    ].find(value => typeof value === 'string' && value.trim());
    if (explicit) return shortenEncyclopediaText(explicit, 100);

    const content = typeof record.content === 'string' ? record.content : '';
    const plain = encyclopediaPlainText(content);

    const patterns = [
        /(?:được\s+mệnh\s+danh\s+là|mệnh\s+danh\s+là|danh\s+xưng\s+(?:là\s+)?|được\s+tôn\s+xưng\s+là|biệt\s+danh\s+(?:là\s+)?)[\s:]*[“"']([^”"']{2,90})[”"']/i,
        /(?:được\s+mệnh\s+danh\s+là|mệnh\s+danh\s+là)[^“"']{0,35}[“"']([^”"']{2,90})[”"']/i
    ];
    for (const pattern of patterns) {
        const match = plain.match(pattern);
        if (match?.[1]) return shortenEncyclopediaText(match[1], 100);
    }
    return '';
}

function formatAuthorEra(value) {
    return String(value ?? '')
        .replace(/\s*\((?=[^)]*(?:NIÊN ĐẠI|TIỂU SỬ|CHƯA XÁC ĐỊNH|KHOẢNG TRỐNG|ƯỚC ĐOÁN))[^)]*\)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}


export function buildEncyclopediaCardModel(item, group = item?._group || '', detail = {}) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { title: '', category: '', byline: '', description: '', meta: [] };
    }

    const record = {
        ...item,
        ...(detail && typeof detail === 'object' && !Array.isArray(detail) ? detail : {})
    };
    const rawTitle = String(record.title || record.name || 'Không có tiêu đề').trim();
    const mokiTitleMatch = group === 'triet-thuyet'
        ? rawTitle.match(/^(Quyển\s+(?:\d+|[IVXLCDM]+))\s*[.．:：–—-]\s*(.+)$/i)
        : null;
    const title = group === 'ky-tai'
        ? rawTitle.replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
        : (mokiTitleMatch ? mokiTitleMatch[1].trim() : rawTitle);
    const mokiSubtitle = mokiTitleMatch ? mokiTitleMatch[2].trim() : '';

    const genres = Array.isArray(record.the_loai)
        ? record.the_loai
        : (Array.isArray(record.genres) ? record.genres : []);
    let category = '';
    if (group === 'tinh-hoa') {
        category = genres.find(value => typeof value === 'string' && value.trim()) || 'Tác phẩm';
    } else if (group === 'ky-tai') {
        category = 'Tác giả';
    } else if (group === 'triet-thuyet') {
        category = 'Mộc Kí';
    } else if (group === 'the-loai') {
        category = 'Thể loại';
    } else {
        category = 'Tri thức';
    }

    let byline = '';
    if (group === 'tinh-hoa') {
        const hasAuthor = (typeof record.author === 'string' && record.author.trim())
            || (Array.isArray(record.author) && record.author.some(value => typeof value === 'string' && value.trim()))
            || (Array.isArray(record.authors) && record.authors.some(value => typeof value === 'string' && value.trim()));
        byline = hasAuthor ? formatWorkAttribution(record) : '';
    } else if (group === 'ky-tai') {
        byline = formatAuthorLiteraryGenres(record);
    } else if (group === 'triet-thuyet' && record.contentType === 'project-authored-methodology') {
        byline = 'Tư liệu phương pháp';
    }

    const content = typeof record.content === 'string' ? record.content : '';
    const firstParagraph = content.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '';
    const descriptionSource = group === 'triet-thuyet'
        ? (mokiSubtitle || record.desc || record.summary || record.description || firstParagraph || '')
        : (group === 'ky-tai'
            ? extractAuthorEpithet(record)
            : (record.desc || record.summary || record.description || firstParagraph || ''));
    const description = shortenEncyclopediaText(descriptionSource);

    const meta = [];
    const addMeta = (value, icon = '') => {
        if (typeof value !== 'string' || !value.trim()) return;
        if (!meta.some(entry => entry.value === value.trim())) {
            meta.push({ value: value.trim(), icon });
        }
    };

    if (group === 'tinh-hoa') {
        addMeta(typeof record.era === 'string' ? record.era : '', 'clock');
        addMeta(typeof record.script === 'string' ? record.script : '', 'scroll');
    } else if (group === 'ky-tai') {
        addMeta(formatAuthorEra(record.era), 'clock');
    } else if (group === 'triet-thuyet') {
        const sectionCount = (content.match(/<h[1-6]\b/gi) || []).length;
        if (sectionCount) addMeta(sectionCount + ' mục nội dung', 'scroll');
    } else if (group === 'the-loai') {
        addMeta(Array.isArray(record.related) && record.related.length
            ? record.related.length + ' liên kết liên quan'
            : '');
    }

    return { title, category, byline, description, meta };
}

function renderEncyclopediaCardMeta(meta = []) {
    return meta.map(item => {
        const icon = item.icon && ICONS[item.icon] ? ICONS[item.icon] : '';
        return '<span>' + icon + escapeHTML(item.value) + '</span>';
    }).join('');
}

function applyEncyclopediaCardModel(details, item, group, data) {
    if (!details || !details.isConnected) return;
    const model = buildEncyclopediaCardModel(item, group, data);
    const category = details.querySelector('[data-card-category]');
    const byline = details.querySelector('[data-card-byline]');
    const bylineText = details.querySelector('[data-card-byline-text]');
    const description = details.querySelector('[data-card-description]');
    const meta = details.querySelector('[data-card-meta]');

    if (category) category.textContent = model.category.toLocaleUpperCase('vi');
    if (bylineText) bylineText.textContent = model.byline;
    if (byline) byline.hidden = !model.byline;
    if (description) {
        description.textContent = model.description;
        description.hidden = !model.description;
    }
    if (meta) meta.innerHTML = renderEncyclopediaCardMeta(model.meta);
}

function hydrateEncyclopediaCards(records, container) {
    if (encyclopediaCardHydrationController) {
        encyclopediaCardHydrationController.abort();
    }
    const controller = new AbortController();
    encyclopediaCardHydrationController = controller;
    const sequence = ++encyclopediaCardHydrationSequence;

    for (const item of records) {
        const group = item._group || STATE.currentEncyGroup;
        const details = Array.from(container.querySelectorAll('details[data-id][data-group]'))
            .find(element => element.dataset.id === item.id && element.dataset.group === group);
        if (!details) continue;

        const pending = ContentManager.load(item, group, controller.signal);
        details.__encyclopediaDetailPromise = pending;
        pending.then(data => {
            if (controller.signal.aborted || sequence !== encyclopediaCardHydrationSequence
                || !details.isConnected || details.dataset.id !== item.id) return;
            details.__encyclopediaDetail = data;
            applyEncyclopediaCardModel(details, item, group, data);
        }).catch(error => {
            if (details.__encyclopediaDetailPromise === pending) {
                delete details.__encyclopediaDetailPromise;
            }
            if (error?.name !== 'AbortError' && sequence === encyclopediaCardHydrationSequence) {
                console.warn('[ENCYCLOPEDIA] Không thể nạp phần tóm lược cho thẻ:', item.id, error);
            }
        });
    }
}

export async function ensureAccordionContent(details) {
    if (!details || !details.open) return;
    const itemId = details.dataset.id;
    const group = details.dataset.group;
    const cacheKey = `${group}:${itemId}`;
    const contentDiv = details.querySelector('.accordion-content');

    if (!itemId || !group || !contentDiv || contentDiv.dataset.contentLoaded === 'true' || contentDiv.dataset.loading === 'true') return;

    const controller = new AbortController();
    accordionAbortControllers.set(cacheKey, controller);
    const item = findEncyclopediaItem(itemId, group);

    if (!item) {
        if (accordionAbortControllers.get(cacheKey) === controller) accordionAbortControllers.delete(cacheKey);
        return;
    }

    contentDiv.dataset.loading = 'true';
    contentDiv.innerHTML = `<p style="opacity:.5;font-style:italic;padding:10px;">${ICONS.clock} Đang tải nội dung...</p>`;

    try {
        const data = details.__encyclopediaDetail
            || await (details.__encyclopediaDetailPromise || ContentManager.load(item, group, controller.signal));
        details.__encyclopediaDetail = data;

        if (accordionAbortControllers.get(cacheKey) !== controller || controller.signal.aborted
            || !details.isConnected || !details.open || details.dataset.id !== itemId) return;

        const entryLead = buildEncyclopediaEntryLead(item, group, data);
        if (data.content && data.content.trim()) {
            contentDiv.innerHTML = entryLead + sanitizeHTML(formatContent(String(data.content)));
            highlightSymbolsInContent(contentDiv);
        } else {
            contentDiv.innerHTML = entryLead + `<p style="text-align:center;padding:30px;font-style:italic;">Nội dung đang được Mộc hiệu đính.</p>`;
        }
        // Keep navigable author/work relationships; profile metadata and
        // source-reference panels are intentionally omitted from the reader.
        appendRelatedSection(contentDiv, item, group, data);
        contentDiv.dataset.contentLoaded = 'true';
    } catch (err) {
        if (err.name === 'AbortError') return;
        if (!details.isConnected || !details.open) return;
        contentDiv.innerHTML = `<p style="padding:10px;color:var(--text-muted);">Không thể tải nội dung. Hãy thử lại.</p>`;
    } finally {
        if (accordionAbortControllers.get(cacheKey) === controller) {
            delete contentDiv.dataset.loading;
            accordionAbortControllers.delete(cacheKey);
        }
    }
}

let activeEncyclopediaDetailController = null;

function getEncyclopediaDetailElements() {
    const dialog = document.getElementById('encyclopedia-detail-dialog');
    if (!dialog) return null;
    return {
        dialog,
        title: dialog.querySelector('#encyclopedia-detail-title'),
        category: dialog.querySelector('#encyclopedia-detail-category'),
        content: dialog.querySelector('#encyclopedia-detail-content'),
        closeButton: dialog.querySelector('#encyclopedia-detail-close')
    };
}

function bindEncyclopediaDetailDialog() {
    const elements = getEncyclopediaDetailElements();
    if (!elements || elements.dialog.dataset.eventsBound === 'true') return;
    const { dialog, closeButton } = elements;
    dialog.dataset.eventsBound = 'true';

    closeButton?.addEventListener('click', () => {
        if (dialog.open) dialog.close();
    });

    dialog.addEventListener('click', event => {
        const target = event.target;
        if (target === dialog) {
            dialog.close();
            return;
        }
        if (target instanceof Element && target.closest('[data-route-encyclopedia="true"]')) {
            dialog.close();
        }
    });

    dialog.addEventListener('close', () => {
        activeEncyclopediaDetailController?.abort();
        activeEncyclopediaDetailController = null;
    });
}

export async function openEncyclopediaDetail(details) {
    if (!details || typeof details.dataset?.id !== 'string' || typeof details.dataset?.group !== 'string') {
        return { ok: false, reason: 'invalid-record-target' };
    }

    const elements = getEncyclopediaDetailElements();
    if (!elements) return { ok: false, reason: 'detail-dialog-not-found' };

    const { dialog, title, category, content } = elements;
    const itemId = details.dataset.id;
    const group = details.dataset.group;
    const item = findEncyclopediaItem(itemId, group)
        || (Array.isArray(STATE.currentEncyDataForRender)
            ? STATE.currentEncyDataForRender.find(record =>
                record?.id === itemId && (record._group || STATE.currentEncyGroup) === group
            )
            : null);

    if (!item) return { ok: false, reason: 'record-not-found' };

    activeEncyclopediaDetailController?.abort();
    const controller = new AbortController();
    activeEncyclopediaDetailController = controller;

    const model = buildEncyclopediaCardModel(item, group, item);
    if (title) title.textContent = model.title || 'Chi tiết nội dung';
    if (category) category.textContent = model.category.toLocaleUpperCase('vi');
    if (content) {
        content.innerHTML = '<p class="encyclopedia-detail-loading">Đang tải nội dung...</p>';
    }

    if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
    }

    try {
        const data = details.__encyclopediaDetail
            || await (details.__encyclopediaDetailPromise
                || ContentManager.load(item, group, controller.signal));

        if (controller.signal.aborted || !dialog.open || activeEncyclopediaDetailController !== controller) {
            return { ok: false, reason: 'superseded' };
        }
        details.__encyclopediaDetail = data;

        const entryLead = buildEncyclopediaEntryLead(item, group, data);
        const hasContent = typeof data?.content === 'string' && data.content.trim();
        if (content) {
            content.innerHTML = entryLead + (hasContent
                ? sanitizeHTML(formatContent(String(data.content)))
                : '<p class="encyclopedia-detail-empty">Nội dung chi tiết hiện chưa có trong hồ sơ dữ liệu.</p>');
            highlightSymbolsInContent(content);
            appendRelatedSection(content, item, group, data);
        }

        return { ok: true, id: itemId, group };
    } catch (error) {
        if (error?.name === 'AbortError' || controller.signal.aborted) {
            return { ok: false, reason: 'superseded' };
        }
        if (dialog.open && activeEncyclopediaDetailController === controller && content) {
            content.innerHTML = '<p class="encyclopedia-detail-error">Không thể tải nội dung lúc này. Hãy đóng cửa sổ và thử lại.</p>';
        }
        return { ok: false, reason: 'detail-load-failed' };
    }
}

export function clearAccordionContent(details) {
    const itemId = details.dataset.id;
    const group = details.dataset.group;
    const cacheKey = `${group}:${itemId}`;

    if (accordionAbortControllers.has(cacheKey)) {
        accordionAbortControllers.get(cacheKey).abort();
        accordionAbortControllers.delete(cacheKey);
    }

    const content = details.querySelector('.accordion-content');
    if (!content) return;

    content.replaceChildren();
    delete content.dataset.contentLoaded;
    delete content.dataset.loading;
}

export function bindEncyclopediaEvents() {
    const container = document.getElementById('encyclopedia-container');
    if (!container || container.dataset.eventBound === 'true') return;
    container.dataset.eventBound = 'true';
    bindEncyclopediaDetailDialog();

    // Open a dedicated reading dialog instead of expanding content inside the card.
    container.addEventListener('click', event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const summary = target.closest('summary.ency-card-summary');
        if (!summary || !container.contains(summary)) return;
        event.preventDefault();
        const details = summary.closest('details[data-id][data-group]');
        if (details) openEncyclopediaDetail(details);
    }, true);

    container.addEventListener('toggle', (e) => {
        const details = e.target;
        if (!(details instanceof HTMLDetailsElement)) return;
        if (!details.matches('details[data-id][data-group]')) return;

        if (details.open) {
            container.querySelectorAll('details[open]').forEach(other => {
                if (other !== details) {
                    other.open = false;
                    clearAccordionContent(other);
                }
            });
            ensureAccordionContent(details);
        } else {
            clearAccordionContent(details);
        }
    }, true);
}

// =====================================================================
// MODULE 5: BÁCH KHOA (SẮP XẾP & HIỂN THỊ)
// =====================================================================

export function romanToInt(roman) {
    if (roman === '0') return 0;
    if (typeof roman !== 'string') return 999;

    const s = roman.trim().toLowerCase();
    if (!/^[ivxlcdm]+$/.test(s)) return 999;

    const map = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
    let num = 0;
    for (let i = 0; i < s.length; i++) {
        const current = map[s[i]];
        const next = map[s[i + 1]] || 0;
        if (next > current) {
            num += next - current;
            i++;
        } else {
            num += current;
        }
    }
    return num;
}

export function sortEncyData(data, group) {
    if (!Array.isArray(data)) return [];
    const records = data.filter(item =>
        item && typeof item === 'object' && !Array.isArray(item)
    );
    return records.sort((a, b) => {
        if (group === 'triet-thuyet') {
            const getNum = id => {
                if (typeof id !== 'string') return 999;
                const match = id.match(/quyen-([ivxlcdm0-9]+)/i);
                return match ? romanToInt(match[1]) : 999;
            };
            return getNum(a.id) - getNum(b.id);
        }
        const clean = value => (typeof value === 'string' ? value : '')
            .replace(/^(Quyển [IVXLCDM]+\.|Chân Dung Tác Giả:)\s*/i, '')
            .toLocaleLowerCase('vi');
        const titleA = typeof a.title === 'string' ? a.title : a.name;
        const titleB = typeof b.title === 'string' ? b.title : b.name;
        return clean(titleA).localeCompare(clean(titleB), 'vi');
    });
}

export function filterEncyclopediaGroup(group, btnElement) {
    const supportedGroups = new Set(['all', 'triet-thuyet', 'ky-tai', 'tinh-hoa', 'the-loai']);
    STATE.currentEncyGroup = supportedGroups.has(group) ? group : 'triet-thuyet';
    STATE.currentEncyPage = 1;

    document.querySelectorAll('#encyclopedia-filter-bar .filter-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
    });
    if (btnElement) {
        btnElement.classList.add('active');
        btnElement.setAttribute('aria-pressed', 'true');
    }

    const si = document.getElementById('encyclopedia-search');
    if (si) si.value = '';
    document.getElementById('clear-search-btn')?.classList.remove('show');
    renderEncyclopedia();
}

export function renderEncyclopediaList(dataToRender, isSearchMode = false, tokens = []) {
    const container = document.getElementById('encyclopedia-container');
    if (!container) return;
    const records = Array.isArray(dataToRender)
        ? dataToRender.filter(item =>
            item && typeof item === 'object' && !Array.isArray(item)
            && typeof item.id === 'string' && item.id.trim()
        )
        : [];
    STATE.currentEncyDataForRender = records;
    container.dataset.searchMode = isSearchMode ? 'true' : 'false';
    container.classList.toggle('encyclopedia-grid', records.length > 0);

    if (!records.length) {
        if (encyclopediaCardHydrationController) encyclopediaCardHydrationController.abort();
        container.innerHTML = '<p class="encyclopedia-empty">Không có dữ liệu.</p>';
        document.getElementById('encyclopedia-pagination')?.replaceChildren();
        container.dataset.renderedGroup = STATE.currentEncyGroup;
        bindEncyclopediaEvents();
        return;
    }

    const totalPages = Math.ceil(records.length / ENCY_ITEMS_PER_PAGE);
    if (STATE.currentEncyPage > totalPages) STATE.currentEncyPage = totalPages;
    if (STATE.currentEncyPage < 1) STATE.currentEncyPage = 1;
    const pagedData = records.slice((STATE.currentEncyPage - 1) * ENCY_ITEMS_PER_PAGE, STATE.currentEncyPage * ENCY_ITEMS_PER_PAGE);

    container.innerHTML = pagedData.map(item => {
        const group = item._group || STATE.currentEncyGroup;
        const model = buildEncyclopediaCardModel(item, group, item);
        const displayTitle = isSearchMode ? highlightText(model.title, tokens) : escapeHTML(model.title);
        const safeDomId = 'ency-' + group + '-' + normalizeRouteId(item.id).replace(/[^a-z0-9_-]/g, '-');
        const safeId = escapeHTML(item.id);
        const safeGroup = escapeHTML(group);

        return `
        <div class="accordion-item encyclopedia-card${group === 'ky-tai' ? ' encyclopedia-card-author' : ''}" id="${escapeHTML(safeDomId)}"
             data-id="${safeId}" data-item-id="${safeId}" data-group="${safeGroup}">
            <details data-id="${safeId}" data-item-id="${safeId}" data-group="${safeGroup}">
                <summary class="ency-card-summary">
                    <span class="ency-card-category" data-card-category>${escapeHTML(model.category.toLocaleUpperCase('vi'))}</span>
                    <h3 class="summary-title ency-card-title" data-card-title>${displayTitle}</h3>
                    <div class="ency-card-byline" data-card-byline${model.byline ? '' : ' hidden'}>
                        ${ICONS.pen} <span data-card-byline-text>${escapeHTML(model.byline)}</span>
                    </div>
                    <p class="ency-card-description" data-card-description${model.description ? '' : ' hidden'}>${escapeHTML(model.description)}</p>
                    <div class="ency-card-footer">
                        <div class="ency-card-meta" data-card-meta>${renderEncyclopediaCardMeta(model.meta)}</div>
                        <span class="ency-card-action">CHI TIẾT ${ICONS.arrowRight}</span>
                    </div>
                </summary>
                <div class="accordion-content"></div>
            </details>
        </div>`;
    }).join('');

    renderPagination(totalPages, 'encyclopedia-pagination', 'encyclopedia');
    container.dataset.renderedGroup = STATE.currentEncyGroup;
    container.dataset.rendered = 'true';
    bindEncyclopediaEvents();
    PerformanceEngine.observe('.accordion-item');
    hydrateEncyclopediaCards(pagedData, container);
}

export function renderEncyclopedia() {
    // Invalidate a pending async search before rendering a selected category.
    encyclopediaSearchSequence += 1;
    let data = [];
    if (STATE.currentEncyGroup === 'all') {
        const groupedSources = [
            ['triet-thuyet', APP_DATA.THEORY_DATA],
            ['ky-tai', APP_DATA.AUTHOR_DATA],
            ['tinh-hoa', APP_DATA.WORKS_DATA],
            ['the-loai', APP_DATA.THE_LOAI_DATA]
        ];
        data = groupedSources.flatMap(([group, records]) =>
            (Array.isArray(records) ? records : [])
                .filter(item => item && typeof item === 'object' && !Array.isArray(item))
                .map(item => ({
                    ...item,
                    ...(group === 'the-loai' ? {
                        title: typeof item.title === 'string' && item.title.trim()
                            ? item.title
                            : (typeof item.name === 'string' ? item.name : '')
                    } : {}),
                    _group: group
                }))
        );
    } else if (STATE.currentEncyGroup === 'triet-thuyet') {
        data = (Array.isArray(APP_DATA.THEORY_DATA) ? APP_DATA.THEORY_DATA : [])
            .filter(item => item && typeof item === 'object' && !Array.isArray(item))
            .map(item => ({ ...item, _group: 'triet-thuyet' }));
    } else if (STATE.currentEncyGroup === 'ky-tai') {
        data = (Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : [])
            .filter(item => item && typeof item === 'object' && !Array.isArray(item))
            .map(item => ({ ...item, _group: 'ky-tai' }));
    } else if (STATE.currentEncyGroup === 'tinh-hoa') {
        data = (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [])
            .filter(item => item && typeof item === 'object' && !Array.isArray(item))
            .map(item => ({ ...item, _group: 'tinh-hoa' }));
    } else if (STATE.currentEncyGroup === 'the-loai') {
        data = (Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : [])
            .filter(item => item && typeof item === 'object' && !Array.isArray(item))
            .map(item => ({
                ...item,
                title: typeof item.title === 'string' && item.title.trim()
                    ? item.title
                    : (typeof item.name === 'string' ? item.name : ''),
                _group: 'the-loai'
            }));
    }
    data = sortEncyData(data, STATE.currentEncyGroup);
    renderEncyclopediaList(data, false);
}

export async function searchEncyclopedia() {
    const requestSequence = ++encyclopediaSearchSequence;
    const input = document.getElementById('encyclopedia-search');
    if (!input) return;
    const kw = input.value.trim();
    const filterBar = document.getElementById('encyclopedia-filter-bar');

    if (!kw) {
        if (filterBar) filterBar.style.display = 'flex';
        STATE.currentEncyPage = 1;
        renderEncyclopedia();
        return;
    }
    if (filterBar) filterBar.style.display = 'none';

    try {
        if (!MocAI.isSearchReady()) {
            await MocAI.prepareSearchIndex();
        }
    } catch (error) {
        if (requestSequence !== encyclopediaSearchSequence) return;
        const errorContainer = document.getElementById('encyclopedia-container');
        if (errorContainer) {
            errorContainer.innerHTML = '<p style="text-align:center;padding:40px;color:var(--text-muted);">Chưa thể lập chỉ mục tìm kiếm. Hãy thử lại.</p>';
            errorContainer.dataset.searchMode = 'true';
        }
        const pagEl = document.getElementById('encyclopedia-pagination');
        if (pagEl) pagEl.replaceChildren();
        return;
    }

    // A newer query or category navigation may have superseded this request
    // while the index was being built.
    if (requestSequence !== encyclopediaSearchSequence) return;
    const currentInput = document.getElementById('encyclopedia-search');
    if (!currentInput || currentInput.value.trim() !== kw) return;

    const requestContext = MocAI.createRequestContext(kw);
    const results = await MocAI.invokeCapability('system:search', 'search', [kw], {
        requestContext, target: kw
    });
    if (!results.length) {
        const emptyContainer = document.getElementById('encyclopedia-container');
        if (!emptyContainer) return;
        emptyContainer.dataset.searchMode = 'true';

        const isQuestion = /[?]|\b(la ai|la gi|the nao|tai sao|nhu the nao|ai viet)\b/i.test(kw);

        if (isQuestion) {
            emptyContainer.innerHTML = `
                <div style="text-align:center;padding:40px;">
                    <p style="font-size:1.1rem; color:var(--text-main); margin-bottom:15px; font-family:var(--font-body);">
                        Có vẻ Bạn đang tìm kiếm câu trả lời cho câu hỏi này?
                    </p>
                    <p style="color:var(--text-muted);font-style:italic;margin-bottom:20px;">
                        Hãy nhấn <strong>Enter</strong> hoặc click nút bên dưới để Hỏi Đạo AI.
                    </p>
                    <button class="btn-ask-ai" onclick="window.triggerSmartSearch('encyclopedia-search', 'encyclopedia-container', 'encyclopedia-filter-bar', 'encyclopedia-pagination')">
                        Hỏi Đạo AI ngay
                    </button>
                </div>
            `;
        } else {
            emptyContainer.innerHTML = `<p style="text-align:center;padding:40px;color:var(--text-muted);font-style:italic;">Không tìm thấy kết quả nào cho "${escapeHTML(kw)}".</p>`;
        }

        const pagEl = document.getElementById('encyclopedia-pagination');
        if (pagEl) pagEl.innerHTML = '';
        return;
    }

    const tokens = removeAccents(kw.toLowerCase()).split(/\s+/).filter(t => t.length);
    const data = results.map(r => {
        const idx = STATE.GLOBAL_INDEX_BY_KEY.get(r.key);
        return idx ? { ...idx.data, _group: idx.group || idx.type } : null;
    }).filter(Boolean);

    STATE.currentEncyPage = 1;
    renderEncyclopediaList(data, true, tokens);
}

// =====================================================================
// MODULE 6: LIÊN KẾT (DÙNG DATAHUB THAY VÌ TỰ TÍNH TOÁN)
// =====================================================================

export function findSymbols(text) {
    if (!text) return [];
    const source = String(text).toLocaleLowerCase('vi').normalize('NFC');
    const dictionary = APP_DATA.DICTIONARY_DATA || {};
    const groups = [
        ['Biểu tượng', dictionary.symbols || {}],
        ['Điển tích', dictionary.dienTich || {}],
        ['Hán Việt', dictionary.hanViet || {}]
    ];

    const candidates = [];
    for (const [type, entries] of groups) {
        for (const [keyword, info] of Object.entries(entries)) {
            const normalizedKeyword = String(keyword).toLocaleLowerCase('vi').normalize('NFC').trim();
            if (!normalizedKeyword) continue;
            const escaped = normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
            const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, 'u');
            const match = pattern.exec(source);
            if (!match) continue;
            const start = match.index + match[1].length;
            const end = start + match[2].length;
            candidates.push({ type, keyword, info: info && typeof info === 'object' ? info : { mean: String(info || '') }, start, end, length: end - start });
        }
    }
    candidates.sort((a, b) => b.length - a.length || a.start - b.start);
    const accepted = [];
    for (const item of candidates) {
        const overlaps = accepted.some(hit => item.start < hit.end && item.end > hit.start);
        if (!overlaps) accepted.push(item);
    }
    return accepted.sort((a, b) => a.start - b.start).map(({ type, keyword, info }) => ({ type, keyword, ...info }));
}

export function highlightSymbolsInContent(container) {
    if (!container?.firstChild) return;
    const dictionary = APP_DATA.DICTIONARY_DATA || {};
    const keywords = Object.keys(dictionary.symbols || {}).concat(Object.keys(dictionary.dienTich || {}));
    if (!keywords.length) return;
    keywords.sort((a, b) => b.length - a.length);
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const tag = node.parentElement?.tagName;
            if (['A', 'CODE', 'SCRIPT', 'STYLE', 'MARK', 'EM', 'STRONG', 'I', 'B'].includes(tag)) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) textNodes.push(n);
    textNodes.forEach(tn => {
        const text = tn.nodeValue;
        if (!pattern.test(text)) return;
        pattern.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let last = 0, m;
        while ((m = pattern.exec(text)) !== null) {
            if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
            const kw = m[1];
            const info = (APP_DATA.DICTIONARY_DATA.symbols && APP_DATA.DICTIONARY_DATA.symbols[kw.toLowerCase()]) || (APP_DATA.DICTIONARY_DATA.dienTich && APP_DATA.DICTIONARY_DATA.dienTich[kw.toLowerCase()]);
            const span = document.createElement('span');
            span.className = 'symbol-mark';
            span.dataset.symbol = kw;
            span.dataset.tooltip = info?.mean || '';
            span.textContent = kw;
            frag.appendChild(span);
            last = m.index + m[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        tn.parentNode.replaceChild(frag, tn);
    });
}

export function findRelatedWorks(current, limit = 5) {
    if (!current || typeof current !== 'object' || Array.isArray(current)
        || typeof current.id !== 'string' || !current.id.trim()) return [];
    const graph = MocAI.getRecordGraph(current.id);
    if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return [];

    const group = MocAI.getRecordMetadata(current.id)?.group || current._group;
    // Với hồ sơ tác giả, graph.works là danh sách tác phẩm của chính tác giả.
    // Với hồ sơ tác phẩm, graph.relatedWorks là các tác phẩm có quan hệ.
    const related = group === 'ky-tai'
        ? (Array.isArray(graph.works) ? graph.works : [])
        : (Array.isArray(graph.relatedWorks) ? graph.relatedWorks : []);
    const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.min(50, Math.floor(limit))) : 5;
    return related.filter(work =>
        isRecommendationWork(work)
        && typeof work.id === 'string' && work.id.trim()
        && ((typeof work.title === 'string' && work.title.trim())
            || (typeof work.name === 'string' && work.name.trim()))
    ).slice(0, safeLimit);
}

export function findRelatedAuthors(current, limit = 4) {
    if (!current || typeof current !== 'object' || Array.isArray(current)
        || typeof current.id !== 'string' || !current.id.trim()) return [];
    const graph = MocAI.getRecordGraph(current.id);
    if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return [];

    const author = graph.author;
    if (author && typeof author === 'object' && !Array.isArray(author)
        && typeof author.id === 'string' && author.id.trim()
        && ((typeof author.title === 'string' && author.title.trim())
            || (typeof author.name === 'string' && author.name.trim()))) {
        return [{ ...author, _reason: "Tác giả của tác phẩm" }];
    }
    // Related works are rendered by findRelatedWorks(); never label or route
    // those work records as author profiles.
    return [];
}

/**
 * [v3.1.0 — FIX] Append Related Section
 *
 * Sửa lỗi "Work Card nhấn nhiều lần không được":
 * - TRƯỚC: Chỉ thẻ inner (.work-related-title, .work-related-author) có
 *   data-route-encyclopedia. Click vào padding / meta / arrow → không có gì.
 * - SAU: Thêm data-route-encyclopedia="true" + data-route-id + data-route-group
 *   vào OUTER div (.work-related-card). Click bất kỳ chỗ nào cũng điều hướng.
 * - Riêng .work-related-author vẫn giữ data-route-group="ky-tai" để click
 *   vào tên tác giả thì điều hướng đến tác giả (không phải tác phẩm).
 */
export function appendRelatedSection(container, item, group, detail = null) {
    if (container.querySelector('.related-section')) return;

    let relatedWorks = findRelatedWorks(item, 50);
    const relatedAuthors = group === 'ky-tai' ? [] : findRelatedAuthors(item, 4);
    const profileOnlyWorks = [];

    // Hồ sơ tác giả có thể ghi nhận tác phẩm chưa có bản ghi độc lập.
    // Chỉ những tác phẩm có ID trong danh mục mới được tạo liên kết điều hướng.
    if (group === 'ky-tai' && Array.isArray(detail?.works)) {
        const seen = new Set(relatedWorks.map(work => normalizeRouteText(work.title)));
        for (const rawEntry of detail.works) {
            const entry = typeof rawEntry === 'string' ? { title: rawEntry } : rawEntry;
            if (!entry || typeof entry.title !== 'string' || !entry.title.trim()) continue;

            const aliases = Array.isArray(entry.aliases) ? entry.aliases : [];
            const candidates = [entry.title, ...aliases].map(normalizeRouteText);
            let catalogued = null;

            if (typeof entry.id === 'string') {
                const byId = MocAI.getRecordMetadata(entry.id);
                if (byId?.group === 'tinh-hoa') catalogued = byId.data;
            }
            if (!catalogued) {
                catalogued = (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : []).find(work =>
                    work && candidates.some(name =>
                        name === normalizeRouteText(work.title)
                        || name === normalizeRouteText(work.id)
                    )
                ) || null;
            }

            const displayKey = normalizeRouteText(catalogued?.title || entry.title);
            if (seen.has(displayKey)) continue;
            seen.add(displayKey);

            if (catalogued
                && isRecommendationWork(catalogued)
                && isSingleAuthorAttributionEligible(catalogued)) {
                relatedWorks.push(catalogued);
            } else {
                const verificationStatus = typeof catalogued?.verificationStatus === 'string'
                    ? catalogued.verificationStatus.trim().toLowerCase()
                    : '';
                profileOnlyWorks.push({
                    title: entry.title.trim(),
                    type: typeof entry.type === 'string' ? entry.type : '',
                    status: catalogued?.authorshipStatus === 'unverified'
                        ? 'unverified-attribution'
                        : catalogued?.authorshipStatus === 'disputed'
                            ? 'disputed-attribution'
                            : catalogued?.authorshipStatus === 'anonymous'
                                ? 'anonymous-attribution'
                                : catalogued?.authorshipStatus === 'co-authored'
                                    ? 'co-authored-attribution'
                                    : verificationStatus === 'needs-source'
                                        ? 'needs-source'
                                        : verificationStatus === 'source-listed-unreviewed'
                                            ? 'source-listed-unreviewed'
                                            : catalogued && !isRecommendationWork(catalogued)
                                                ? 'verification-status-unknown'
                                                : 'profile-only'
                });
            }
        }
    }

    relatedWorks = relatedWorks.slice(0, 50);
    if (!relatedWorks.length && !profileOnlyWorks.length && !relatedAuthors.length) return;

    const section = document.createElement('div');
    section.className = 'related-section';
    let html = '';

    if (relatedAuthors.length > 0) {
        html += `
            <div class="related-block">
                <div class="related-title">Tác giả liên quan</div>
                <div class="related-grid author-grid">
                    ${relatedAuthors.map(author => {
                        const authorTitle = typeof author.title === 'string' ? author.title : '';
                        const authorName = (authorTitle || (typeof author.name === 'string' ? author.name : '')).replace(/^Chân Dung Tác Giả:/i, '').trim();
                        return `
                            <button type="button" class="related-card author-related-card"
                                data-route-encyclopedia="true"
                                data-route-id="${escapeHTML(author.id)}"
                                data-route-group="ky-tai"
                                data-route-title="${escapeHTML(authorName)}">
                                <div class="author-related-name">${escapeHTML(authorName)}</div>
                                ${author._reason ? `<div class="author-related-reason">${escapeHTML(author._reason)}</div>` : ''}
                            </button>`;
                    }).join('')}
                </div>
            </div>`;
    }

    if (relatedWorks.length > 0 || profileOnlyWorks.length > 0) {
        const isAuthorProfile = group === 'ky-tai';
        html += `
            <div class="related-block">
                <div class="related-title">${isAuthorProfile ? 'Tác phẩm của tác giả' : 'Tác phẩm liên quan'}</div>
                <div class="related-grid">
                    ${relatedWorks.map(work => `
                        <button type="button" class="related-card work-related-card"
                            data-route-encyclopedia="true"
                            data-route-id="${escapeHTML(work.id)}"
                            data-route-group="tinh-hoa"
                            data-route-title="${escapeHTML(work.title)}"
                            data-route-author="${escapeHTML(work.author || '')}">
                            <div class="work-related-title">${escapeHTML(work.title)}</div>
                            <div class="work-related-meta">
                                <span class="work-related-author">${escapeHTML(isVerifiedSingleAuthorAttribution(work) ? (work.author || 'Chưa rõ tác giả') : formatWorkAttribution(work))}</span>
                                <span class="work-related-reason">${isAuthorProfile ? 'Mở hồ sơ tác phẩm' : escapeHTML(work._reason || '')}</span>
                            </div>
                        </button>`).join('')}
                    ${profileOnlyWorks.map(work => `
                        <div class="related-card work-related-card is-profile-only" aria-disabled="true">
                            <div class="work-related-title">${escapeHTML(work.title)}</div>
                            <div class="work-related-meta">
                                <span class="work-related-author">${escapeHTML(work.type || 'Tác phẩm')}</span>
                                <span class="work-related-reason">${work.status === 'unverified-attribution'
                                    ? 'Quy thuộc tác giả chưa được xác minh; không liên kết như tác phẩm đã xác nhận'
                                    : work.status === 'disputed-attribution'
                                        ? 'Quy thuộc tác giả còn tranh luận; không liên kết như tác phẩm đã xác nhận'
                                        : work.status === 'anonymous-attribution'
                                            ? 'Bản ghi khuyết danh; không tạo quan hệ đơn tác giả'
                                            : work.status === 'co-authored-attribution'
                                                ? 'Bản ghi đồng tác giả; không tạo quan hệ đơn tác giả'
                                                : work.status === 'needs-source'
                                            ? 'Bản ghi đang cần nguồn kiểm chứng; không liên kết như tác phẩm đã xác nhận'
                                            : work.status === 'source-listed-unreviewed'
                                                ? 'Nguồn đã được liệt kê nhưng chưa rà soát; không liên kết như tác phẩm đã xác nhận'
                                                : work.status === 'verification-status-unknown'
                                                    ? 'Trạng thái quy thuộc hoặc nguồn thư mục chưa hợp lệ; không liên kết như tác phẩm đã xác nhận'
                                                    : 'Chỉ được ghi nhận trong hồ sơ tác giả; chưa có trang chi tiết'}</span>
                            </div>
                        </div>`).join('')}
                </div>
            </div>`;
    }

    section.innerHTML = html;
    container.appendChild(section);
}

// =====================================================================
// MODULE 7: PHÂN TRANG
// =====================================================================

export function renderPagination(totalPages, containerId = 'pagination-container', pageType = 'heritage') {
    const targets = {
        heritage: 'pagination-container',
        encyclopedia: 'encyclopedia-pagination'
    };
    const safePageType = Object.prototype.hasOwnProperty.call(targets, pageType)
        ? pageType
        : 'heritage';
    const safeContainerId = targets[safePageType];
    const pagContainer = document.getElementById(safeContainerId);
    if (!pagContainer) return;

    const pageCount = Number.isFinite(totalPages)
        ? Math.max(0, Math.min(5000, Math.floor(totalPages)))
        : 0;
    if (pageCount <= 1) {
        pagContainer.replaceChildren();
        return;
    }

    const requestedPage = safePageType === 'encyclopedia'
        ? STATE.currentEncyPage
        : STATE.currentPage;
    const page = Number.isSafeInteger(requestedPage)
        ? Math.max(1, Math.min(pageCount, requestedPage))
        : 1;
    if (safePageType === 'encyclopedia') STATE.currentEncyPage = page;
    else STATE.currentPage = page;

    let html = `<button class="page-btn arrow-btn" onclick="window.changePage(${page - 1}, '${safeContainerId}', '${safePageType}')" ${page === 1 ? 'disabled' : ''}>←</button>`;

    for (let i = 1; i <= pageCount; i++) {
        if (i === 1 || i === pageCount || (i >= page - 1 && i <= page + 1)) {
            html += `<button class="page-btn ${i === page ? 'active' : ''}" onclick="window.changePage(${i}, '${safeContainerId}', '${safePageType}')">${i}</button>`;
        } else if (i === page - 2 || i === page + 2) {
            html += `<span class="page-ellipsis">...</span>`;
        }
    }

    html += `<button class="page-btn arrow-btn" onclick="window.changePage(${page + 1}, '${safeContainerId}', '${safePageType}')" ${page === pageCount ? 'disabled' : ''}>→</button>`;
    pagContainer.innerHTML = html;
}

export function changePage(page, containerId = 'pagination-container', pageType = 'heritage') {
    const requestedPage = Number(page);
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) return;

    if (pageType === 'encyclopedia') {
        STATE.currentEncyPage = requestedPage;
        renderEncyclopediaList(STATE.currentEncyDataForRender, false);
        document.getElementById('encyclopedia-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (pageType === 'heritage') {
        STATE.currentPage = requestedPage;
        renderHeritage();
        document.getElementById('search-input')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}
// =====================================================================
// MODULE 8: COPY SECTION HANDLER
// =====================================================================

if (typeof window !== 'undefined') {
    window.__vandao_copySection = function(btn) {
        if (!btn) return;
        const content = decodeURIComponent(btn.getAttribute('data-copy-content') || '');
        if (!content) return;

        const onSuccess = () => {
            btn.classList.add('copied');
            const original = btn.innerHTML;
            const penSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`;
            btn.innerHTML = `${penSvg} Đã chép`;
            showToast('Đã chép vào bộ nhớ tạm.', 'success');
            setTimeout(() => {
                btn.classList.remove('copied');
                btn.innerHTML = original;
            }, 1800);
        };

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(content).then(onSuccess).catch(() => {
                showToast('Trình duyệt từ chối sao chép.', 'error');
            });
        } else {
            const ta = document.createElement('textarea');
            ta.value = content;
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            try {
                document.execCommand('copy');
                onSuccess();
            } catch (e) {
                showToast('Trình duyệt từ chối sao chép.', 'error');
            }
            document.body.removeChild(ta);
        }
    };
}

// =====================================================================
// GHI CHÚ CHO NGƯỜI BẢO TRÌ
// =====================================================================
/**
 * SAU KHI DÙNG render.js v3.1.0:
 *
 * 1. [FIX v3.1.0] Lỗi "Work Card nhấn nhiều lần không được":
 *    - Nguyên nhân: Chỉ có inner (title + author) có data-route-encyclopedia.
 *    - Cách sửa: Thêm data-route-* vào OUTER div (.work-related-card).
 *    - Kết quả: Click bất kỳ chỗ nào trên card đều điều hướng.
 *
 * 2. Logic closest() trong main.js:
 *    - e.target.closest('[data-route-encyclopedia="true"]')
 *    - Tìm thẻ gần nhất có attribute này (bao gồm chính nó).
 *    - Author span giữ data-route-group="ky-tai" → click vào tên tác giả
 *      vẫn điều hướng đến tác giả (không phải tác phẩm).
 *
 * 3. Các hàm mới:
 *    - showToast: Thông báo Bạch Ngọc
 *    - renderContemplativeQuestions: Câu hỏi chiêm nghiệm
 *    - renderCopyButton: Nút copy từng tầng
 *    - renderSkeleton: Skeleton loading
 *
 * 4. Triết lý cốt lõi:
 *    - "Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng."
 */
