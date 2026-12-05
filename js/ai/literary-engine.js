/**
 * ==========================================================
 * VĂN ĐẠO AI - LITERARY REASONING ENGINE
 * Vị trí: js/ai/literary-engine.js
 * Version: 2.1.0 (Length Filtering & Context Isolation)
 * ==========================================================
 * TRIẾT LÝ THIẾT KẾ:
 * 1. Không cắt chuỗi vô hồn: Sử dụng bộ lọc Stopwords để loại bỏ
 *    các từ rác (ai, là, gì, thế nào). Chỉ chọn câu thơ thực sự.
 * 2. [MỚI v2.1.0] Lọc độ dài (Length Filter): Tuyệt đối không chọn 
 *    những câu quá dài (như đoạn văn xuôi) làm câu thơ trung tâm.
 * 3. Phân tích Thanh điệu (Prosody): Đếm số lượng Bằng (Ngang, Huyền)
 *    và Trắc (Sắc, Hỏi, Ngã, Nặng) để hiểu nhịp điệu cảm xúc.
 * ==========================================================
 */

import { isStopword } from './nlp-tools.js';

function normalizeVietnameseRime(syllable) {
    let normalized = String(syllable ?? '')
        .normalize('NFD')
        .toLowerCase()
        // Remove tone marks but preserve vowel-quality marks (circumflex, breve, horn).
        .replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '')
        .replace(/đ/g, 'd');

    const onsets = [
        'ngh', 'ng', 'gh', 'ch', 'kh', 'ph', 'th', 'tr', 'nh',
        'qu', 'gi',
        'b', 'c', 'd', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'x'
    ];
    const onset = onsets.find(prefix => normalized.startsWith(prefix));

    if (onset === 'qu') {
        const remainder = normalized.slice(2);
        // In quy/quyết, u belongs to the rhyme; in quạt/quê, qu is the onset.
        normalized = /^[iy]/.test(remainder) ? normalized.slice(1) : remainder;
    } else if (onset === 'gi') {
        const remainder = normalized.slice(2);
        // In giếng/gì, i belongs to the rhyme; in già/gió, gi is the onset.
        normalized = !remainder || /^[ei]/.test(remainder) ? normalized.slice(1) : remainder;
    } else if (onset) {
        normalized = normalized.slice(onset.length);
    }

    if (!/[aeiouy]/.test(normalized)) return '';
    return normalized.replace(/y$/g, 'i');
}

export const LiteraryEngine = {
    /**
     * Bóc tách gói ngữ cảnh từ văn bản thô.
     * 
     * @param {string} rawText - Văn bản người dùng nhập.
     * @param {string} workTitle - Tên tác phẩm (nếu có).
     * @returns {Object} Gói ngữ cảnh (Context Package).
     */
    analyzeContext(rawText, workTitle = '') {
        if (typeof rawText !== 'string' || !rawText.trim()) {
            return this._getEmptyPackage();
        }

        // 1. Tách dòng và làm sạch
        const rawLines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        
        // 2. Lọc bỏ các dòng rác (quá ngắn hoặc chứa toàn stopwords)
        const validLines = rawLines.filter(line => {
            if (line.length < 5) return false; // Quá ngắn (như "ai")
            const words = line.split(/\s+/);
            const meaningfulWords = words.filter(w => !isStopword(w) && w.length > 1);
            return meaningfulWords.length > 0; // Phải có ít nhất 1 từ có nghĩa
        });

        // Nếu không có dòng nào hợp lệ, lấy tạm dòng dài nhất bất chấp
        const linesToUse = validLines.length > 0 ? validLines : [rawLines.reduce((a, b) => a.length > b.length ? a : b, '')];

        // 3. Tìm "Câu thơ trung tâm" (Core Line)
        // [FIX v2.1.0] Ưu tiên câu có độ dài vừa phải (10 - 50 ký tự) 
        // để tránh lấy cả đoạn văn dài (như phần phân tích I, II, III).
        let coreIndex = 0;
        let bestLength = 0;
        
        linesToUse.forEach((line, idx) => {
            if (line.length >= 10 && line.length <= 50) {
                if (line.length > bestLength) {
                    bestLength = line.length;
                    coreIndex = idx;
                }
            }
        });

        let coreLine = linesToUse[coreIndex];
        
        // Nếu không tìm được câu phù hợp độ dài, lấy một đoạn liên tục
        // nhưng phải giữ nguyên văn bản nguồn để các validator đối chiếu được.
        if (bestLength === 0) {
            coreLine = linesToUse[0].substring(0, 45).trim();
        }

        // 4. Lấy ngữ cảnh (câu trước, câu sau)
        const prevLine = coreIndex > 0 ? linesToUse[coreIndex - 1] : null;
        const nextLine = coreIndex < linesToUse.length - 1 ? linesToUse[coreIndex + 1] : null;

        // 5. Phân tích Thanh điệu và Vần
        const prosody = this._analyzeProsody(coreLine);
        const rhyme = this._findRhyme(coreLine, nextLine);

        return {
            isValid: true,
            workTitle,
            coreLine,
            coreIndex,
            totalLines: linesToUse.length,
            context: {
                prevLine,
                nextLine,
                positionText: `câu ${coreIndex + 1}/${linesToUse.length}`
            },
            prosody,
            rhyme
        };
    },

    /**
     * Phân tích thanh điệu (Bằng/Trắc) của một câu thơ.
     */
    _analyzeProsody(line) {
        if (!line) return { bang: 0, trac: 0, rhythmType: 'unknown' };

        const words = line.match(/[\p{L}\p{N}]+/gu) || [];
        let bang = 0;
        let trac = 0;

        words.forEach(word => {
            const nfd = word.normalize('NFD');
            // Thanh Sắc (\u0301), Hỏi (\u0309), Ngã (\u0303), Nặng (\u0323) là Trắc
            if (nfd.includes('\u0301') || nfd.includes('\u0309') || nfd.includes('\u0303') || nfd.includes('\u0323')) {
                trac++;
            } else {
                bang++; // Ngang hoặc Huyền
            }
        });

        let rhythmType = 'balanced';
        if (bang > trac * 1.5) rhythmType = 'gentle';
        else if (trac > bang * 1.5) rhythmType = 'intense';

        return { bang, trac, total: words.length, rhythmType };
    },

    /**
     * Tìm vần điệu sơ bộ (chỉ kiểm tra âm cuối).
     */
    _findRhyme(line1, line2) {
        if (!line1 || !line2) return { hasRhyme: false, details: '' };

        const getLastSyllable = line => {
            const words = line.match(/[\p{L}\p{N}]+/gu) || [];
            return words[words.length - 1] || '';
        };

        const w1 = getLastSyllable(line1);
        const w2 = getLastSyllable(line2);
        if (!w1 || !w2) return { hasRhyme: false, details: '' };

        const rime1 = normalizeVietnameseRime(w1);
        const rime2 = normalizeVietnameseRime(w2);
        const hasRhyme = Boolean(rime1 && rime2 && rime1 === rime2);

        return {
            hasRhyme,
            details: hasRhyme ? 'Phần vần "' + w1 + '" tương ứng với "' + w2 + '"' : ''
        };
    },

    _getEmptyPackage() {
        return {
            isValid: false,
            workTitle: '',
            coreLine: '',
            coreIndex: -1,
            totalLines: 0,
            context: { prevLine: null, nextLine: null, positionText: '' },
            prosody: { bang: 0, trac: 0, rhythmType: 'unknown' },
            rhyme: { hasRhyme: false, details: '' }
        };
    }
};
