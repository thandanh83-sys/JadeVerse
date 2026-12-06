/**
 * ==========================================================
 * VĂN ĐẠO AI - LITERARY REASONING ENGINE
 * Vị trí: js/ai/literary-engine.js
 * Version: 2.2.0 (Poetic Meter & Tone Analysis)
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
        const poeticMeter = this.detectPoeticMeter(rawText);
        const toneRule = this.analyzeToneRule(coreLine);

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
            rhyme,
            poeticMeter,
            toneRule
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

    /**
     * Nhận diện sơ bộ thể thơ qua số tiếng mỗi dòng.
     * Không thay thế việc kiểm tra niêm, luật, vần và toàn văn bản.
     */
    detectPoeticMeter(rawText) {
        if (typeof rawText !== 'string' || !rawText.trim()) {
            return { meter: 'unknown', name: 'Chưa xác định', description: 'Chưa có đủ câu chữ để định hình thể thơ.' };
        }
        const counts = rawText.split('\\n').map(line => line.trim())
            .filter(Boolean).map(line => (line.match(/[\\p{L}\\p{N}]+/gu) || []).length)
            .filter(count => count > 0);
        if (counts.length < 2) {
            return { meter: 'unknown', name: 'Chưa xác định', description: 'Cần ít nhất hai dòng để khảo sát số tiếng.' };
        }
        if (counts.every((count, index) => count === (index % 2 === 0 ? 6 : 8))) {
            return { meter: 'luc-bat', name: 'Lục bát', description: 'Mẫu số tiếng 6–8 được nhận diện sơ bộ; cần kiểm tra thêm vần và luật bằng trắc.' };
        }
        if (counts.length >= 4 && counts.every((count, index) => {
            const position = index % 4;
            return (position === 0 || position === 1) ? count === 7 : (position === 2 ? count === 6 : count === 8);
        })) {
            return { meter: 'song-that-luc-bat', name: 'Song thất lục bát', description: 'Mẫu 7–7–6–8 được nhận diện sơ bộ; cần kiểm tra thêm niêm luật và vần liên kết.' };
        }
        if (counts.every(count => count === 7)) {
            const name = counts.length === 4 ? 'Thất ngôn tứ tuyệt (mẫu số tiếng)' : (counts.length === 8 ? 'Thất ngôn bát cú (mẫu số tiếng)' : 'Thất ngôn');
            return { meter: 'that-ngon', name, description: 'Các dòng có bảy tiếng; chưa đủ căn cứ để xác nhận niêm luật Đường thi.' };
        }
        if (counts.every(count => count === 5)) {
            return { meter: 'ngu-ngon', name: 'Ngũ ngôn', description: 'Các dòng có năm tiếng; đây là nhận diện hình thức sơ bộ.' };
        }
        return { meter: 'unclassified', name: 'Chưa phân loại theo mẫu định lượng', description: 'Số tiếng không khớp mẫu đã kiểm tra; cần xác định thêm đây là thơ tự do hay văn xuôi.' };
    },

    /**
     * Khảo sát sơ bộ thanh ở vị trí 2, 4, 6; không chứng nhận luật thơ toàn bài.
     */
    analyzeToneRule(line) {
        if (typeof line !== 'string' || !line.trim()) {
            return { pattern: '', compliesClassicRule: false, explanation: 'Chưa có câu chữ.' };
        }
        const words = line.match(/[\\p{L}\\p{N}]+/gu) || [];
        if (words.length < 6) return { pattern: '', compliesClassicRule: false, explanation: 'Câu có ít hơn sáu tiếng; không đủ vị trí để khảo sát.' };
        const getTone = word => {
            const nfd = word.normalize('NFD');
            return (nfd.includes('\\u0301') || nfd.includes('\\u0309') || nfd.includes('\\u0303') || nfd.includes('\\u0323')) ? 'T' : 'B';
        };
        const second = getTone(words[1]), fourth = getTone(words[3]), sixth = getTone(words[5]);
        const pattern = second + '-' + fourth + '-' + sixth;
        const complies = second !== fourth && fourth !== sixth;
        return {
            pattern,
            compliesClassicRule: complies,
            explanation: complies
                ? 'Mẫu thanh ở vị trí 2–4–6 có sự luân phiên; cần xét thêm thể thơ và toàn bài.'
                : 'Mẫu thanh ở vị trí 2–4–6 chưa luân phiên theo quy tắc sơ bộ; không thể chỉ từ một câu để kết luận toàn bài đúng hoặc sai luật.'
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
            rhyme: { hasRhyme: false, details: '' },
            poeticMeter: { meter: 'unknown', name: 'Chưa xác định', description: 'Chưa có đủ câu chữ.' },
            toneRule: { pattern: '', compliesClassicRule: false, explanation: 'Chưa có câu chữ.' }
        };
    }
};
