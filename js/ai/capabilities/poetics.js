/**
 * ==========================================================
 * VĂN ĐẠO AI - POETICS CAPABILITY (js/ai/capabilities/poetics.js)
 * Vị trí: js/ai/capabilities/poetics.js
 * Version: 0.0.0 (Hybrid Dictionary + Semantic Symbol Extraction)
 * ==========================================================
 */

import { getDictionaryIndex } from '../core.js';
import { DictionaryDB } from '../../network/dictionary-db.js';
import { normalizeRouteText } from '../../utils.js';
import { adaptCapabilityQuery, formatVietnameseList } from './semantics.js';

function cleanPoeticsKeyword(text) {
    const cleaned = String(text || '')
        .replace(/\b(y nghia|bieu tuong|hinh tuong|hinh anh|tuong trung|dien tich|dien co|nguon goc dien|tich xua|dinh nghia|giai thich|khai niem|thuat ngu|bien phap tu tu|tu tu|cho toi biet|cho biet|noi ve|la gi|la sao|nhu the nao|trong tho|trong van hoc|nghia la gi|la chi|la j|cua)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return cleaned;
}

export const PoeticsCapability = {
    /**
     * Giải nghĩa Biểu tượng / Điển tích / Từ Hán Việt / Thuật ngữ thi pháp.
     * Hỗ trợ cả từ khóa đơn lẻ lẫn câu hỏi tự nhiên tiếng Việt.
     *
     * @param {string} keyword - Từ khóa hoặc câu hỏi
     * @param {Object} context - Ngữ cảnh hội thoại tùy chọn
     * @returns {Promise<Object>} Kết quả chuẩn { answer, detail, source, meta }
     */
    async explainSymbol(keyword, context = {}, expectedType = null) {
        if (!keyword || typeof keyword !== 'string' || keyword.trim().length < 2) {
            return {
                answer: 'Từ khóa quá ngắn để tra cứu. Vui lòng nhập rõ hơn (VD: "ý nghĩa của trăng").',
                source: 'dictionary',
                meta: []
            };
        }

        const adapted = adaptCapabilityQuery(keyword, context);
        const rawNorm = normalizeRouteText(adapted.adaptedText || keyword);
        if (!rawNorm) {
            return {
                answer: 'Vui lòng nhập từ khóa có chữ hoặc số để tra cứu.',
                source: 'dictionary',
                meta: []
            };
        }

        const stripped = cleanPoeticsKeyword(rawNorm);
        const candidateQueries = Array.from(new Set([
            stripped,
            rawNorm,
            normalizeRouteText(keyword)
        ].filter(q => q && q.length >= 2)));

        // Bước 1: Tra chính xác trong IndexedDB (Hán Việt)
        for (const q of candidateQueries) {
            try {
                const exactDbMatch = (!expectedType || expectedType === 'term') ? await DictionaryDB.getExact(q) : null;
                if (exactDbMatch) {
                    return {
                        answer: this._formatPoeticsAnswer(exactDbMatch.keyword, 'Hán Việt', exactDbMatch.mean, context),
                        detail: `[Hán Việt] ${exactDbMatch.keyword}`,
                        source: 'dictionary',
                        meta: []
                    };
                }
            } catch (err) {
                console.warn('[POETICS] Lỗi tra cứu IndexedDB (có thể chưa nạp data):', err);
            }
        }

        // Bước 2: Tra trong RAM (Biểu tượng & Điển tích) theo thứ tự ưu tiên:
        // khớp chính xác -> khớp cụm dài nhất nằm trong câu -> khớp một phần
        const allEntries = await getDictionaryIndex();
        const eligibleEntries = expectedType ? allEntries.filter(item => {
            const type = normalizeRouteText(item?.type || '');
            if (expectedType === 'symbol') return /bieu tuong|symbol|hinh tuong/.test(type);
            if (expectedType === 'allusion') return /dien tich|allusion|dien co/.test(type);
            if (expectedType === 'term') return /han viet|thuat ngu|term|khai niem/.test(type);
            return false;
        }) : allEntries;
        let found = null;

        for (const q of candidateQueries) {
            found = eligibleEntries.find(item => item.normalizedKeyword === q);
            if (found) break;
        }

        if (!found) {
            const containedMatches = eligibleEntries.filter(item =>
                item.normalizedKeyword &&
                candidateQueries.some(q =>
                    ` ${q} `.includes(` ${item.normalizedKeyword} `)
                    || (item.normalizedKeyword.length >= 3 && q.includes(item.normalizedKeyword))
                )
            );
            if (containedMatches.length > 0) {
                containedMatches.sort((a, b) => b.normalizedKeyword.length - a.normalizedKeyword.length);
                found = containedMatches[0];
            }
        }

        if (!found) {
            const primaryQ = candidateQueries[0];
            const partialMatches = eligibleEntries.filter(item =>
                item.normalizedKeyword.includes(primaryQ) || primaryQ.includes(item.normalizedKeyword)
            );
            if (partialMatches.length > 0) {
                partialMatches.sort((a, b) =>
                    Math.abs(a.normalizedKeyword.length - primaryQ.length) - Math.abs(b.normalizedKeyword.length - primaryQ.length)
                );
                found = partialMatches[0];
            }
        }

        // Bước 3: Fallback tìm gần đúng trong IndexedDB
        if (!found) {
            for (const q of candidateQueries) {
                try {
                    const dbMatches = expectedType && expectedType !== 'term' ? [] : await DictionaryDB.searchPartial(q, 1);
                    if (dbMatches.length > 0) {
                        const match = dbMatches[0];
                        return {
                            answer: this._formatPoeticsAnswer(match.keyword, 'Hán Việt', match.mean, context),
                            detail: `[Hán Việt - Gợi ý] ${match.keyword}`,
                            source: 'dictionary',
                            meta: []
                        };
                    }
                } catch (err) {
                    console.warn('[POETICS] Lỗi tìm kiếm gần đúng IndexedDB:', err);
                }
            }
        }

        if (found) {
            return {
                answer: this._formatPoeticsAnswer(found.keyword, found.type, found.mean, context),
                detail: `[${found.type}] ${found.keyword}`,
                source: 'dictionary',
                meta: []
            };
        }

        return {
            answer: `Hiện chưa tìm thấy mục từ điển khớp trực tiếp với "${keyword.trim()}" trong kho biểu tượng, điển tích và Hán Việt.`,
            detail: 'Bạn có thể thử tra cứu trực tiếp tên biểu tượng hoặc điển tích (ví dụ: trăng, liễu, sen, tái ông thất mã).',
            source: 'dictionary',
            meta: []
        };
    },

    /**
     * Rút trích các biểu tượng / điển tích thật sự xuất hiện trong văn bản tác phẩm.
     * Phục vụ InputUnderstanding và pipeline do Mộc điều phối.
     *
     * @param {string} text
     * @param {number} limit
     * @returns {Promise<Array<{ keyword: string, type: string, mean: string }>>}
     */
    async explainAllusion(keyword, context = {}) {
        return this.explainSymbol(keyword, context, 'allusion');
    },

    async defineTerm(keyword, context = {}) {
        return this.explainSymbol(keyword, context, 'term');
    },

    async extractSymbols(text, limit = 5) {
        if (typeof text !== 'string' || !text.trim()) return [];
        const normalizedText = ` ${normalizeRouteText(text)} `;
        if (!normalizedText.trim()) return [];

        const allEntries = await getDictionaryIndex();
        const matches = [];
        const seen = new Set();

        for (const item of allEntries) {
            const kw = item?.normalizedKeyword;
            if (!kw || kw.length < 2 || seen.has(kw)) continue;
            if (normalizedText.includes(` ${kw} `)) {
                seen.add(kw);
                matches.push({
                    keyword: item.keyword,
                    type: item.type,
                    mean: item.mean
                });
            }
        }

        matches.sort((a, b) => b.keyword.length - a.keyword.length);
        return matches.slice(0, limit);
    },

    _formatPoeticsAnswer(term, type, meaning, context = {}) {
        const cleanMean = typeof meaning === 'string' && meaning.trim()
            ? meaning.trim()
            : 'Chưa có thông tin giải nghĩa chi tiết.';
        const activeName = context?.activeEntity?.name;
        if (activeName) {
            return `Trong thi pháp (${type}), "${term}" được hiểu là: ${cleanMean} Khi đặt cạnh mạch đọc về "${activeName}", hình ảnh hoặc khái niệm này giúp soi rõ thêm tầng gợi của văn bản.`;
        }
        return cleanMean;
    },

    /**
     * Tra cứu nâng cao: Trả về danh sách nhiều kết quả thay vì chỉ 1.
     *
     * @param {string} query - Từ khóa tìm kiếm
     * @returns {Promise<Object>}
     */
    async searchDictionary(query) {
        if (typeof query !== 'string' || !query.trim()) {
            return { answer: 'Vui lòng nhập từ khóa cần tìm.', source: 'dictionary', meta: [] };
        }

        const adapted = adaptCapabilityQuery(query);
        const q = normalizeRouteText(cleanPoeticsKeyword(adapted.adaptedText) || adapted.adaptedText);
        if (!q) {
            return { answer: 'Vui lòng nhập từ khóa có chữ hoặc số để tra cứu.', source: 'dictionary', meta: [] };
        }
        const results = [];

        const allEntries = await getDictionaryIndex();
        const ramMatches = allEntries
            .filter(item => item.normalizedKeyword.includes(q))
            .slice(0, 5)
            .map(item => ({ keyword: item.keyword, type: item.type, mean: item.mean }));

        results.push(...ramMatches);

        if (results.length < 5) {
            try {
                const dbResults = await DictionaryDB.searchPartial(q, 5 - results.length);
                dbResults.forEach(item => {
                    results.push({ keyword: item.keyword, type: 'Hán Việt', mean: item.mean });
                });
            } catch (err) {
                console.warn('[POETICS] Lỗi searchPartial IndexedDB:', err);
            }
        }

        if (results.length > 0) {
            const labels = formatVietnameseList(results.map(r => `"${r.keyword}"`));
            return {
                answer: `Tìm thấy ${results.length} mục từ liên quan đến "${query.trim()}": ${labels}.`,
                detail: 'Chi tiết bên dưới:',
                source: 'dictionary',
                meta: results
            };
        }

        return {
            answer: `Không có kết quả nào cho "${query.trim()}".`,
            source: 'dictionary',
            meta: []
        };
    }
};

PoeticsCapability.capabilityInfo = {
    key: 'poetics',
    name: 'Thi Pháp AI',
    description: 'Chuyên trách Từ điển, Biểu tượng, Điển tích, Thuật ngữ.',

    capabilities: {
        'explain-symbol': 'explainSymbol',
        'explain-allusion': 'explainAllusion',
        'define-term': 'defineTerm',
        'extract-symbols': 'extractSymbols'
    },

    canRead: ['work', 'symbol', 'term', 'genre', 'allusion'],
    canDelegate: ['literature', 'knowledge'],

    intentPatterns: {
        'explain-symbol': ['y nghia', 'bieu tuong', 'hinh tuong', 'hinh anh', 'tuong trung'],
        'explain-allusion': ['dien tich', 'dien co', 'nguon goc dien'],
        'define-term': ['dinh nghia', 'giai thich', 'khai niem', 'thuat ngu']
    },

    specialDetector: (text) => {
        if (typeof text !== 'string' || !text.trim()) return null;

        const normalized = text.toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
        const hasPhrase = phrases => phrases.some(phrase => normalized.includes(phrase));

        if (hasPhrase(['dien tich', 'dien co', 'nguon goc dien', 'tich xua'])) {
            return 'explain-allusion';
        }
        if (hasPhrase(['bieu tuong', 'hinh tuong', 'y nghia', 'tuong trung', 'hinh anh'])) {
            return 'explain-symbol';
        }
        if (hasPhrase(['dinh nghia', 'khai niem', 'thuat ngu'])) {
            return 'define-term';
        }

        return null;
    }
};
