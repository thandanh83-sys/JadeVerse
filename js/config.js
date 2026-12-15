/**
 * ==========================================================
 * NGỌC THANH — CONFIG MODULE
 * Vị trí: js/config.js
 * Version: 0.0.0 (Hybrid Dictionary & Contemplative Config)
 * ==========================================================
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. MỘT NGUỒN CHÂN LÝ (Single Source of Truth):
 *    Toàn bộ hằng số, dữ liệu tĩnh, trạng thái động đều ở đây.
 *    Không nơi nào khác được phép tự khai báo biến toàn cục.
 *
 * 2. KIẾN TRÚC TỪ ĐIỂN LAI (Hybrid Dictionary Strategy v0.0.0):
 *    - RAM (Đồng bộ): Chỉ chứa Symbols & Điển tích (nhẹ, cần cho render).
 *    - IndexedDB (Bất đồng bộ): Chứa Hán Việt (nặng, giải phóng RAM).
 *    => Tuyệt đối KHÔNG fetch han-viet.json trong lazyLoadDictionary().
 *
 * 3. KHÔNG CHẤM ĐIỂM VĂN CHƯƠNG (v0.0.0):
 *    - KHÔNG có trường `scores`, `rubric`, `weights` trong APP_DATA.
 *    - CHỈ có `CONTEMPLATIVE_PROMPTS` — bộ câu hỏi chiêm nghiệm.
 *
 * 4. HELPERS CHO CONTEMPLATIVE:
 *    - `getRandomContemplativeQuestion(dimension)`: lấy câu hỏi ngẫu nhiên.
 *    - `isContemplativeReady()`: kiểm tra bộ câu hỏi đã sẵn sàng.
 *    - `listContemplativeDimensions()`: liệt kê các chiều kích.
 *
 * ==========================================================
 */

// =====================================================================
// 1. KHO ICON SVG (Dùng chung toàn app — không emoji)
// =====================================================================

export const SVG_ATTR = `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"`;

export const ICONS = {
    // ---- Icon cơ bản ----
    pen:        `<svg ${SVG_ATTR} width="16" height="16"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
    clock:      `<svg ${SVG_ATTR} width="14" height="14"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
    scroll:     `<svg ${SVG_ATTR} width="14" height="14"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`,
    check:      `<svg ${SVG_ATTR} width="16" height="16" stroke="#10b981"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    question:   `<svg ${SVG_ATTR} width="18" height="18" style="color:var(--accent-gold); flex-shrink:0;"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
    arrowRight: `<svg ${SVG_ATTR} width="14" height="14"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>`,
    chevron:    `<svg ${SVG_ATTR} width="20" height="20" class="chevron-icon"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
    sparkle:    `<svg ${SVG_ATTR} width="18" height="18"><path d="M12 2v6M12 16v6M4.93 4.93l4.24 4.24M14.83 14.83l4.24 4.24M2 12h6M16 12h6M4.93 19.07l4.24-4.24M14.83 9.17l4.24-4.24"/></svg>`,
    
    // ---- Icon cho chiêm nghiệm ----
    leaf:       `<svg ${SVG_ATTR} width="16" height="16"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>`,
    fleuron:    `<svg ${SVG_ATTR} width="14" height="14" style="color:var(--accent-gold);"><path d="M12 2C9 5 6 8 6 12s3 7 6 10c3-3 6-6 6-10s-3-7-6-10z"></path><path d="M12 2v20"></path></svg>`,
    copy:       `<svg ${SVG_ATTR} width="12" height="12"><path d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>`
};

// =====================================================================
// 2. CẤU HÌNH PHÂN TRANG
// =====================================================================

// Văn Hiến và Bách Khoa: thống nhất hiển thị 5 mục trên mỗi trang.
export const ITEMS_PER_PAGE = 5;
export const ENCY_ITEMS_PER_PAGE = 5;

// =====================================================================
// 3. DỮ LIỆU TOÀN CỤC (APP_DATA) — Tĩnh, nạp 1 lần từ JSON
// =====================================================================

/**
 * APP_DATA — Toàn bộ dữ liệu tĩnh nạp từ JSON.
 *
 * Được gán lại trong loadAllData() của main.js.
 * KHÔNG chứa trường điểm số (no scores, no rubric, no weights).
 */
export const APP_DATA = {
    // ---- Nhóm Lý thuyết & Tác giả ----
    THEORY_DATA: [],       // 18 quyển lý thuyết (Quyển 0 → XVII)
    AUTHOR_DATA: [],       // Chỉ gồm hồ sơ tác giả đã xác minh đường dẫn/ID
    BLOCKED_AUTHORS_DATA: [], // Hồ sơ tác giả bị cách ly do xung đột ID/đường dẫn

    // ---- Nhóm Tác phẩm ----
    WORKS_DATA: [],        // Chỉ gồm hồ sơ có liên kết ID/đường dẫn đã xác minh
    BLOCKED_WORKS_DATA: [], // Hồ sơ bị cách ly do xung đột ID hoặc đường dẫn

    // ---- Nhóm Danh ngôn & Lời bình ----
    QUOTES_DATA: [],       // 75 danh ngôn văn học (có trạng thái xác minh)
    COMMENTARY_DATA: {},   // Lời bình theo 6 mức vận khí (data-loi-binh.json)

    // ---- Nhóm Từ điển (RAM) ----
    // Các nhóm trong symbols.json và dien-tich.json được nạp lazy vào RAM.
    // Hán Việt được xử lý riêng qua IndexedDB (dictionary-db.js).
    DICTIONARY_DATA: {
        symbols: {},       // Biểu tượng, tu từ, từ gợi hình/âm
        dienTich: {}       // Điển tích (Sân Lai, Ngưu Lang...)
    },

    // ---- Nhóm Thể loại ----
    CATEGORY_NAMES: {},    // Danh mục tên nhóm thể loại
    GENRE_CATEGORIES: [],  // Hồ sơ chi tiết 17 nhóm thể loại từ các module .js
    THE_LOAI_DATA: [],     // Hồ sơ chi tiết thể loại con từ các module .js

    // ---- Nhóm Vận khí ----
    FORTUNE_CONFIG: {},    // Cấu hình 6 mức vận khí
    FORTUNE_ADVICE: {},    // Lời khuyên Nên/Tránh

    // ---- Bộ câu hỏi chiêm nghiệm ----
    CONTEMPLATIVE_PROMPTS: {}
};

// =====================================================================
// 4. TRẠNG THÁI TOÀN CỤC (STATE) — Động, thay đổi khi tương tác
// =====================================================================

/**
 * STATE — Trạng thái động của UI và Chỉ mục toàn cục.
 */
export const STATE = {
    // ---- Trạng thái Giao diện Văn Hiến (Tác phẩm) ----
    currentMainCat: 'all',
    currentGenre: 'all',
    currentPage: 1,

    // ---- Trạng thái Giao diện Bách Khoa ----
    currentEncyGroup: 'triet-thuyet',
    currentEncyPage: 1,
    currentEncyDataForRender: [],

    // ---- Trạng thái Tìm kiếm / Hỏi Đạo ----
    searchMode: 'lookup', // 'lookup' (Tra cứu UI) | 'ask' (Hỏi Đạo AI)

    // ---- Trạng thái Danh ngôn ----
    currentQuoteIndex: -1,
    quoteIntervalId: null,

    // =================================================================
    // CHỈ MỤC TOÀN CỤC (GLOBAL INDEX)
    // Được xây dựng trong main.js → buildGlobalIndex()
    // =================================================================

    /**
     * Map: { "id": { key, id, group, type, data } }
     */
    GLOBAL_INDEX: new Map(),

    /**
     * Map: { "group:id": { key, id, group, type, data } }
     */
    GLOBAL_INDEX_BY_KEY: new Map(),

    /**
     * Mảng chứa tất cả các record (dùng để build Inverted Index)
     */
    GLOBAL_RECORDS: []
};

// =====================================================================
// 5. LAZY-LOAD TỪ ĐIỂN (TỐI ƯU HÓA BỘ NHỚ - HYBRID STRATEGY)
// =====================================================================

/**
 * Nạp symbols.json và dien-tich.json vào RAM theo từng nhóm đã sẵn sàng.
 * Hán Việt được nạp riêng vào IndexedDB để tránh giữ toàn bộ từ điển lớn trong RAM.
 * Nếu một file lỗi, nhóm còn lại vẫn được giữ; lần gọi sau chỉ thử lại nhóm thiếu.
 *
 * @returns {Promise<Object>} APP_DATA.DICTIONARY_DATA
 */
let dictionaryLoadPromise = null;

function hasDictionaryGroup(data, key) {
    const value = data?.[key];
    return Boolean(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0);
}

export async function lazyLoadDictionary() {
    const current = APP_DATA.DICTIONARY_DATA || {};
    const needsSymbols = !hasDictionaryGroup(current, 'symbols');
    const needsDienTich = !hasDictionaryGroup(current, 'dienTich');

    if (!needsSymbols && !needsDienTich) return current;
    if (dictionaryLoadPromise) return dictionaryLoadPromise;

    dictionaryLoadPromise = (async () => {
        const [symbolsResult, dienTichResult] = await Promise.allSettled([
            needsSymbols
                ? fetch('./data/van/tu-dien/symbols.json').then(response => {
                    if (!response.ok) throw new Error(`HTTP ${response.status} khi tải symbols.json`);
                    return response.json();
                })
                : Promise.resolve(null),
            needsDienTich
                ? fetch('./data/van/tu-dien/dien-tich.json').then(response => {
                    if (!response.ok) throw new Error(`HTTP ${response.status} khi tải dien-tich.json`);
                    return response.json();
                })
                : Promise.resolve(null)
        ]);

        const next = { ...(APP_DATA.DICTIONARY_DATA || {}) };
        if (symbolsResult.status === 'fulfilled' && symbolsResult.value && typeof symbolsResult.value === 'object' && !Array.isArray(symbolsResult.value)) {
            Object.assign(next, symbolsResult.value);
        } else if (symbolsResult.status === 'rejected') {
            console.warn('[DICT] Không tải được symbols.json; sẽ thử lại ở lần gọi sau:', symbolsResult.reason);
        }

        if (dienTichResult.status === 'fulfilled' && dienTichResult.value && typeof dienTichResult.value === 'object' && !Array.isArray(dienTichResult.value)) {
            Object.assign(next, dienTichResult.value);
        } else if (dienTichResult.status === 'rejected') {
            console.warn('[DICT] Không tải được dien-tich.json; sẽ thử lại ở lần gọi sau:', dienTichResult.reason);
        }

        APP_DATA.DICTIONARY_DATA = next;
        return next;
    })();

    try {
        return await dictionaryLoadPromise;
    } finally {
        dictionaryLoadPromise = null;
    }
}

// =====================================================================
// 6. HELPERS CHO CONTEMPLATIVE PROMPTS
// =====================================================================

/**
 * Lấy câu hỏi chiêm nghiệm ngẫu nhiên cho một chiều kích.
 *
 * @param {string} dimension - Key chiều kích (VD: 'hinh_tuong')
 * @returns {string|null} Câu hỏi hoặc null nếu không có
 *
 * @example
 * getRandomContemplativeQuestion('hinh_tuong')
 * // → "Hình ảnh nào trong bài khiến Bạn dừng lại lâu nhất?"
 */
export function getRandomContemplativeQuestion(dimension) {
    if (typeof dimension !== 'string' || !dimension.trim()) return null;
    const prompts = APP_DATA.CONTEMPLATIVE_PROMPTS;
    if (!prompts || typeof prompts !== 'object' || Array.isArray(prompts)) return null;

    const dim = prompts[dimension.trim()];
    if (!dim || typeof dim !== 'object' || Array.isArray(dim) || !Array.isArray(dim.questions)) {
        return null;
    }

    const questions = dim.questions.filter(question =>
        typeof question === 'string' && question.trim()
    );
    if (questions.length === 0) return null;
    return questions[Math.floor(Math.random() * questions.length)];
}

/**
 * Kiểm tra xem Contemplative Prompts đã sẵn sàng chưa.
 *
 * @returns {boolean} True nếu đã nạp được ít nhất 1 chiều kích
 *
 * @example
 * if (isContemplativeReady()) {
 *     // tính năng gợi mở đã sẵn sàng
 * }
 */
export function isContemplativeReady() {
    const prompts = APP_DATA.CONTEMPLATIVE_PROMPTS;
    if (!prompts || typeof prompts !== 'object' || Array.isArray(prompts)) return false;

    return Object.keys(prompts).some(key => {
        if (key.startsWith('_')) return false;
        const dim = prompts[key];
        return dim && typeof dim === 'object' && !Array.isArray(dim)
            && Array.isArray(dim.questions)
            && dim.questions.some(question => typeof question === 'string' && question.trim());
    });
}

/**
 * Liệt kê danh sách các chiều kích chiêm nghiệm có sẵn.
 *
 * @returns {Array<{ key: string, name: string, count: number }>}
 *
 * @example
 * listContemplativeDimensions()
 * // → [{ key: 'hinh_tuong', name: 'Hình tượng', count: 3 }, ...]
 */
export function listContemplativeDimensions() {
    const prompts = APP_DATA.CONTEMPLATIVE_PROMPTS;
    if (!prompts || typeof prompts !== 'object' || Array.isArray(prompts)) return [];

    return Object.keys(prompts)
        .filter(key => !key.startsWith('_'))
        .map(key => {
            const dimension = prompts[key];
            if (!dimension || typeof dimension !== 'object' || Array.isArray(dimension)
                || !Array.isArray(dimension.questions)) return null;

            const questions = dimension.questions.filter(question =>
                typeof question === 'string' && question.trim()
            );
            if (questions.length === 0) return null;

            const name = typeof dimension.name === 'string' && dimension.name.trim()
                ? dimension.name.trim()
                : key;
            return { key, name, count: questions.length };
        })
        .filter(Boolean);
}

// =====================================================================
// GHI CHÚ CHO NGƯỜI BẢO TRÌ
// =====================================================================
/**
 * SAU KHI DÙNG config.js v0.0.0:
 *
 * 1. Kiến trúc Từ điển Lai (Hybrid Dictionary):
 *    - Symbols & DienTich → RAM (Tải qua lazyLoadDictionary).
 *    - HanViet → IndexedDB (Tải qua js/offline.js → dictionary-db.js).
 *    - Tuyệt đối không thêm han-viet.json vào lazyLoadDictionary.
 *
 * 2. Contemplative:
 *    - APP_DATA.CONTEMPLATIVE_PROMPTS được nạp trong main.js (Tầng 2).
 *    - 3 helper functions đã sẵn sàng để dùng.
 *
 * 3. KHÔNG thêm trường score/rubric/weight vào APP_DATA.
 *    Đó là tư duy của Prompt Evaluator, không phải Mộc.
 */
