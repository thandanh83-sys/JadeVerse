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

function classifyVietnameseTone(word) {
    const normalized = String(word ?? '').normalize('NFD');
    return /[\u0301\u0309\u0303\u0323]/u.test(normalized) ? 'T' : 'B';
}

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
     * Tạo báo cáo thi pháp theo một bộ quy tắc duy nhất của LiteraryEngine.
     * Dữ liệu trả về chỉ mô tả dấu hiệu cấu trúc; mức xác nhận thi luật lấy
     * từ validatePoeticForm và luôn giữ nguyên các caveat của bộ kiểm chứng.
     */
    analyzePoemReport(rawText, validatedForm = null) {
        if (typeof rawText !== 'string' || !rawText.trim()) return null;
        const lines = rawText.split('\n').map(line => line.trim()).filter(Boolean);
        const bangTrac = lines.map((line, index) => {
            const syllables = line.match(/[\p{L}\p{N}]+/gu) || [];
            return {
                lineNum: index + 1,
                text: line,
                count: syllables.length,
                pattern: syllables.map(classifyVietnameseTone).join(' - '),
                lastSyllable: syllables[syllables.length - 1] || ''
            };
        }).filter(line => line.count > 0);
        if (!bangTrac.length) return null;

        const lastSyllables = bangTrac.map(line => line.lastSyllable);
        const rhymeParts = lastSyllables.map(normalizeVietnameseRime);
        const details = { chan: [], lung: [], lien: [], cach: [] };

        for (let i = 0; i < bangTrac.length; i += 1) {
            for (let j = i + 1; j < bangTrac.length; j += 1) {
                const match = Boolean(rhymeParts[i] && rhymeParts[i] === rhymeParts[j]);
                details.chan.push({
                    text: \`Câu \${i + 1} & Câu \${j + 1} ("\${lastSyllables[i]}" - "\${lastSyllables[j]}")\`,
                    isMatch: match,
                    rhyme: rhymeParts[i]
                });
            }
        }

        for (let i = 0; i < bangTrac.length - 1; i += 1) {
            const ending = rhymeParts[i];
            if (!ending) continue;
            const nextWords = bangTrac[i + 1].text.match(/[\p{L}\p{N}]+/gu) || [];
            for (let wordIndex = 0; wordIndex < nextWords.length - 1; wordIndex += 1) {
                if (normalizeVietnameseRime(nextWords[wordIndex]) === ending) {
                    details.lung.push({
                        text: \`Cuối câu \${i + 1} vần với chữ \${wordIndex + 1} câu \${i + 2} ("\${nextWords[wordIndex]}")\`,
                        isMatch: true,
                        rhyme: ending
                    });
                }
            }
        }

        for (let i = 0; i < bangTrac.length - 1; i += 2) {
            details.lien.push({
                text: \`Câu \${i + 1} & Câu \${i + 2}\`,
                isMatch: Boolean(rhymeParts[i] && rhymeParts[i] === rhymeParts[i + 1]),
                rhyme: rhymeParts[i]
            });
        }
        for (let i = 0; i < bangTrac.length - 2; i += 2) {
            details.cach.push({
                text: \`Câu \${i + 1} & Câu \${i + 3}\`,
                isMatch: Boolean(rhymeParts[i] && rhymeParts[i] === rhymeParts[i + 2]),
                rhyme: rhymeParts[i]
            });
        }

        const formValidation = validatedForm && typeof validatedForm === 'object'
            ? validatedForm
            : this.validatePoeticForm(rawText);
        const detectedForm = this.detectPoeticMeter(rawText);
        const formNote = formValidation.isConfirmedCompliant
            ? \`Đã kiểm chứng các dấu hiệu thi luật trên toàn bộ \${formValidation.lineCount || bangTrac.length} dòng.\`
            : (Array.isArray(formValidation.caveats) && formValidation.caveats.length
                ? formValidation.caveats.join(' ')
                : detectedForm.description);

        return {
            bangTrac,
            form: {
                form: formValidation.name || detectedForm.name || 'Chưa xác định',
                confidence: formValidation.confidence || 'unconfirmed',
                note: formNote
            },
            rhymes: { lastSyllables, rhymeParts, details }
        };
    },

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

        // 5. Phân tích Thanh điệu, Vần, Niêm luật và Cấu trúc hình ảnh toàn bài
        const prosody = this._analyzeProsody(coreLine);
        const rhyme = this._findRhyme(coreLine, nextLine);
        const poeticForm = this.validatePoeticForm(rawText);
        const structure = this.analyzeImageryAndDevices(rawText);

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
            poeticForm,
            structure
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
            if (classifyVietnameseTone(word) === 'T') trac++;
            else bang++; // Ngang hoặc Huyền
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
            rhyme: { hasRhyme: false, details: '' },
            poeticMeter: 'unknown',
            poeticForm: {
                meter: 'unknown',
                name: 'Chưa xác định',
                lineCount: 0,
                isConfirmedCompliant: false,
                confidence: 'insufficient',
                checks: {},
                caveats: ['Chưa có đủ văn bản để phân tích thi luật.']
            }
        };
    },

    /**
     * Nhận diện thể thơ dựa trên cấu trúc số tiếng và dòng.
     * @param {string} rawText - Toàn bộ hoặc một trích đoạn bài thơ.
     * @returns {{ meter: string, name: string, description: string }}
     */
    detectPoeticMeter(rawText) {
        if (typeof rawText !== 'string' || !rawText.trim()) {
            return { meter: 'unknown', name: 'Chưa xác định', description: 'Chưa có đủ câu chữ để định hình thể thơ.' };
        }

        const lines = rawText.split('\n')
            .map(l => l.trim())
            .filter(l => l.length > 0)
            .map(l => (l.match(/[\p{L}\p{N}]+/gu) || []).length)
            .filter(count => count > 0);

        if (lines.length === 0) {
            return { meter: 'unknown', name: 'Chưa xác định', description: 'Văn bản không có câu từ hợp lệ.' };
        }

        // Kiểm tra Lục bát (6 - 8 hoặc lặp lại 6, 8, 6, 8)
        const isLucBat = lines.length >= 2 && lines.every((count, idx) => (idx % 2 === 0 ? count === 6 : count === 8));
        if (isLucBat) {
            return {
                meter: 'luc-bat',
                name: 'Lục bát',
                description: 'Thể thơ truyền thống của dân tộc, giàu nhạc tính, âm điệu êm ả như lời ru, biến hóa linh hoạt giữa thanh bằng và thanh trắc.'
            };
        }

        // Kiểm tra Song thất lục bát (7 - 7 - 6 - 8)
        const isSongThatLucBat = lines.length >= 4 && lines.every((count, idx) => {
            const pos = idx % 4;
            return (pos === 0 || pos === 1) ? count === 7 : (pos === 2 ? count === 6 : count === 8);
        });
        if (isSongThatLucBat) {
            return {
                meter: 'song-that-luc-bat',
                name: 'Song thất lục bát',
                description: 'Thể thơ giao thoa điêu luyện giữa văn hóa Hán và tâm hồn Việt, đặc trưng bởi âm hưởng bi ai, dồn nén của hai câu thất hòa vào nhịp điệu dàn trải của cặp lục bát.'
            };
        }

        // Kiểm tra Thất ngôn (tất cả các câu đều 7 chữ)
        const isThatNgon = lines.every(count => count === 7);
        if (isThatNgon) {
            const name = lines.length === 4 ? 'Thất ngôn tứ tuyệt' : (lines.length === 8 ? 'Thất ngôn bát cú Đường luật' : 'Thất ngôn trường thiên');
            return {
                meter: 'that-ngon',
                name,
                description: 'Thể thơ trang trọng, niêm luật chặt chẽ, chuộng sự cô đọng, hàm súc, "ý tại ngôn ngoại", lấy cảnh ngụ tình.'
            };
        }

        // Kiểm tra Ngũ ngôn (tất cả các câu đều 5 chữ)
        const isNguNgon = lines.every(count => count === 5);
        if (isNguNgon) {
            return {
                meter: 'ngu-ngon',
                name: 'Ngũ ngôn',
                description: 'Thể thơ năm chữ dứt khoát, thanh nhã, dễ biểu đạt những suy tư sâu lắng hoặc khắc họa hình tượng giàu sức gợi.'
            };
        }

        return {
            meter: 'tho-tu-do',
            name: 'Thơ tự do',
            description: 'Giải phóng niêm luật cổ điển, linh hoạt theo dòng cảm xúc nội tâm, câu chữ ngắt nhịp theo nhịp thở của tâm hồn thi nhân.'
        };
    },

    /**
     * Phân tích luật bằng trắc nhị - tứ - lục trong câu thơ 7 chữ hoặc lục bát.
     * @param {string} line
     * @returns {{ pattern: string, compliesClassicRule: boolean, explanation: string }}
     */
    analyzeToneRule(line) {
        if (!line) return { pattern: '', compliesClassicRule: false, explanation: 'Câu trống' };
        const words = line.match(/[\p{L}\p{N}]+/gu) || [];
        if (words.length < 6) return { pattern: '', compliesClassicRule: false, explanation: 'Câu quá ngắn' };

        const getTone = classifyVietnameseTone;;

        const t2 = getTone(words[1]);
        const t4 = getTone(words[3]);
        const t6 = getTone(words[5]);

        const pattern = `${t2}-${t4}-${t6}`;
        // Luật Nhất Tam Ngũ bất luận, Nhị Tứ Lục phân minh: T2 và T4 phải trái dấu; T4 và T6 phải trái dấu
        const complies = (t2 !== t4 && t4 !== t6);

        return {
            pattern,
            compliesClassicRule: complies,
            explanation: complies
                ? `Mẫu thanh ở vị trí 2–4–6 là ${pattern}; đây chỉ là dấu hiệu sơ bộ của một câu; cần xét thêm thể thơ, kết cấu và các câu còn lại trước khi kết luận.`
                : `Mẫu thanh ở vị trí 2–4–6 là ${pattern}; chưa đủ căn cứ từ một câu để kết luận tác phẩm phá cách hay sai luật. Cần xét thể thơ và toàn bài.`
        };
    },

    /**
     * Kiểm chứng thi luật toàn bài: khảo sát cấu trúc số câu/chữ, chuỗi vần liên hoàn,
     * thanh điệu Nhị-Tứ-Lục/Lục bát, phép Niêm và phép Đối (với Đường luật).
     * Tách bạch rạch ròi giữa nhận diện sơ bộ và xác nhận tuân thủ toàn bài.
     *
     * @param {string} rawText
     * @returns {{
     *   meter: string,
     *   name: string,
     *   lineCount: number,
     *   isConfirmedCompliant: boolean,
     *   confidence: 'verified'|'partial'|'unconfirmed'|'free-verse'|'insufficient',
     *   checks: Object,
     *   caveats: string[]
     * }}
     */
    validatePoeticForm(rawText) {
        const meterInfo = this.detectPoeticMeter(rawText);
        if (typeof rawText !== 'string' || !rawText.trim() || meterInfo.meter === 'unknown') {
            return {
                meter: 'unknown',
                name: meterInfo.name,
                lineCount: 0,
                isConfirmedCompliant: false,
                confidence: 'insufficient',
                checks: {},
                caveats: ['Chưa có đủ dữ liệu câu thơ để kiểm chứng niêm luật toàn bài.']
            };
        }

        const getWords = line => line.match(/[\p{L}\p{N}]+/gu) || [];
        const getTone = classifyVietnameseTone;;
        const rimesMatch = (w1, w2) => {
            const r1 = normalizeVietnameseRime(w1);
            const r2 = normalizeVietnameseRime(w2);
            return Boolean(r1 && r2 && r1 === r2);
        };

        const lineWords = rawText.split('\n')
            .map(l => getWords(l.trim()))
            .filter(words => words.length > 0);
        const lineCount = lineWords.length;
        const caveats = [];

        if (lineCount < 2) {
            caveats.push('Chỉ có 1 dòng văn bản nên mới nhận diện hình thức sơ bộ, chưa thể xác nhận vần và niêm luật toàn bài.');
            return {
                meter: meterInfo.meter,
                name: meterInfo.name,
                lineCount,
                isConfirmedCompliant: false,
                confidence: 'insufficient',
                checks: {
                    structure: { passed: false, detail: 'Chưa đủ số câu tối thiểu (>= 2 dòng).' }
                },
                caveats
            };
        }

        if (meterInfo.meter === 'tho-tu-do') {
            caveats.push('Độ dài câu biến thiên hoặc gồm cả văn xuôi/chú thích; nhận diện là thơ tự do (hoặc trích đoạn không đồng nhất) chứ chưa kết luận vi phạm niêm luật cổ điển.');
            return {
                meter: meterInfo.meter,
                name: meterInfo.name,
                lineCount,
                isConfirmedCompliant: false,
                confidence: 'free-verse',
                checks: {
                    structure: { passed: true, detail: `${lineCount} dòng có số tiếng linh hoạt.` }
                },
                caveats
            };
        }

        if (meterInfo.meter === 'luc-bat') {
            const completePairs = lineCount % 2 === 0;
            if (!completePairs) caveats.push('Số câu lẻ chưa trọn cặp lục bát để kết thúc bằng câu bát.');

            let compliantToneLines = 0;
            for (let i = 0; i < lineCount; i++) {
                const w = lineWords[i];
                if (i % 2 === 0) {
                    if (getTone(w[1]) === 'B' && getTone(w[3]) === 'T' && getTone(w[5]) === 'B') compliantToneLines++;
                } else {
                    if (getTone(w[1]) === 'B' && getTone(w[3]) === 'T' && getTone(w[5]) === 'B' && getTone(w[7]) === 'B') compliantToneLines++;
                }
            }

            let totalRhymeLinks = 0;
            let matchedRhymeLinks = 0;
            for (let i = 0; i + 1 < lineCount; i += 2) {
                totalRhymeLinks++;
                if (rimesMatch(lineWords[i][5], lineWords[i + 1][5])) matchedRhymeLinks++;
                if (i + 2 < lineCount) {
                    totalRhymeLinks++;
                    if (rimesMatch(lineWords[i + 1][7], lineWords[i + 2][5])) matchedRhymeLinks++;
                }
            }

            const tonePassed = compliantToneLines === lineCount;
            const rhymePassed = totalRhymeLinks > 0 && matchedRhymeLinks === totalRhymeLinks;
            const isConfirmedCompliant = completePairs && tonePassed && rhymePassed;

            if (!tonePassed) caveats.push(`Có ${lineCount - compliantToneLines}/${lineCount} câu biến thể thanh luật lục bát (không theo chuẩn B-T-B / B-T-B-B).`);
            if (!rhymePassed) caveats.push(`Chuỗi vần lưng/vần chân khớp ${matchedRhymeLinks}/${totalRhymeLinks} liên kết (có thể dùng thông vận hoặc biến thể).`);

            return {
                meter: 'luc-bat',
                name: meterInfo.name,
                lineCount,
                isConfirmedCompliant,
                confidence: isConfirmedCompliant ? 'verified' : ((tonePassed || rhymePassed) ? 'partial' : 'unconfirmed'),
                checks: {
                    structure: { passed: completePairs, detail: `${lineCount} câu nhịp 6-8.` },
                    toneRule: { passed: tonePassed, compliantLines: compliantToneLines, totalChecked: lineCount, detail: `${compliantToneLines}/${lineCount} câu đúng bằng-trắc lục bát.` },
                    rhyme: { passed: rhymePassed, matchedLinks: matchedRhymeLinks, totalLinks: totalRhymeLinks, detail: `${matchedRhymeLinks}/${totalRhymeLinks} liên kết vần lưng/chân.` },
                    niem: { applicable: false, passed: null, detail: 'Không áp dụng cho lục bát.' },
                    doi: { applicable: false, passed: null, detail: 'Không bắt buộc cho lục bát.' }
                },
                caveats
            };
        }

        if (meterInfo.meter === 'song-that-luc-bat') {
            const completeStanzas = lineCount >= 4 && lineCount % 4 === 0;
            if (!completeStanzas) caveats.push('Số câu chưa tròn khổ 4 câu (7-7-6-8) của song thất lục bát.');

            let compliantToneLines = 0;
            let totalRhymeLinks = 0;
            let matchedRhymeLinks = 0;

            for (let i = 0; i < lineCount; i++) {
                const pos = i % 4;
                const w = lineWords[i];
                if (pos === 0 || pos === 1) {
                    if (this.analyzeToneRule(w.join(' ')).compliesClassicRule) compliantToneLines++;
                } else if (pos === 2) {
                    if (getTone(w[1]) === 'B' && getTone(w[3]) === 'T' && getTone(w[5]) === 'B') compliantToneLines++;
                } else {
                    if (getTone(w[1]) === 'B' && getTone(w[3]) === 'T' && getTone(w[5]) === 'B' && getTone(w[7]) === 'B') compliantToneLines++;
                }
            }

            for (let i = 0; i + 3 < lineCount; i += 4) {
                totalRhymeLinks += 3;
                if (rimesMatch(lineWords[i][6], lineWords[i + 1][4])) matchedRhymeLinks++;
                if (rimesMatch(lineWords[i + 1][6], lineWords[i + 2][5])) matchedRhymeLinks++;
                if (rimesMatch(lineWords[i + 2][5], lineWords[i + 3][5])) matchedRhymeLinks++;
            }

            const tonePassed = compliantToneLines === lineCount;
            const rhymePassed = totalRhymeLinks > 0 && matchedRhymeLinks === totalRhymeLinks;
            const isConfirmedCompliant = completeStanzas && tonePassed && rhymePassed;

            if (!tonePassed) caveats.push(`Có ${lineCount - compliantToneLines}/${lineCount} câu biến thể thanh điệu so với chuẩn song thất lục bát.`);
            if (!rhymePassed) caveats.push(`Chuỗi vần song thất lục bát khớp ${matchedRhymeLinks}/${totalRhymeLinks} liên kết.`);

            return {
                meter: 'song-that-luc-bat',
                name: meterInfo.name,
                lineCount,
                isConfirmedCompliant,
                confidence: isConfirmedCompliant ? 'verified' : ((tonePassed || rhymePassed) ? 'partial' : 'unconfirmed'),
                checks: {
                    structure: { passed: completeStanzas, detail: `${lineCount} câu theo nhịp 7-7-6-8.` },
                    toneRule: { passed: tonePassed, compliantLines: compliantToneLines, totalChecked: lineCount, detail: `${compliantToneLines}/${lineCount} câu hợp lệ thanh điệu.` },
                    rhyme: { passed: rhymePassed, matchedLinks: matchedRhymeLinks, totalLinks: totalRhymeLinks, detail: `${matchedRhymeLinks}/${totalRhymeLinks} liên kết vần.` },
                    niem: { applicable: false, passed: null, detail: 'Không áp dụng niêm Đường luật.' },
                    doi: { applicable: false, passed: null, detail: 'Không bắt buộc đối.' }
                },
                caveats
            };
        }

        if (meterInfo.meter === 'that-ngon') {
            const isTuTuyet = lineCount === 4;
            const isBatCu = lineCount === 8;
            const structurePassed = isTuTuyet || isBatCu;
            if (!structurePassed) caveats.push(`Bài thơ có ${lineCount} câu 7 chữ (không phải bố cục 4 câu tứ tuyệt hay 8 câu bát cú chuẩn Đường luật).`);

            let compliantToneLines = 0;
            for (const w of lineWords) {
                if (this.analyzeToneRule(w.join(' ')).compliesClassicRule) compliantToneLines++;
            }
            const tonePassed = compliantToneLines === lineCount;
            if (!tonePassed) caveats.push(`Chỉ ${compliantToneLines}/${lineCount} câu giữ đúng đối thanh Nhị-Tứ-Lục.`);

            const evenIndices = [];
            for (let i = 1; i < lineCount; i += 2) evenIndices.push(i);
            const anchorWord = evenIndices.length ? lineWords[evenIndices[0]][6] : '';
            let matchedRhymeLinks = 0;
            const totalRhymeLinks = evenIndices.length;
            for (const idx of evenIndices) {
                const endWord = lineWords[idx][6];
                if (getTone(endWord) === 'B' && rimesMatch(anchorWord, endWord)) matchedRhymeLinks++;
            }
            const rhymePassed = totalRhymeLinks >= 2 && matchedRhymeLinks === totalRhymeLinks;
            if (!rhymePassed) caveats.push(`Vần bằng cuối các câu chẵn mới khớp ${matchedRhymeLinks}/${totalRhymeLinks} vị trí.`);

            const niemApplicable = isTuTuyet || isBatCu;
            let niemPassed = false;
            let niemDetail = 'Chỉ kiểm chứng Niêm cho bố cục 4 hoặc 8 câu Đường luật.';
            if (niemApplicable) {
                const pairs = isTuTuyet ? [[0, 3], [1, 2]] : [[0, 7], [1, 2], [3, 4], [5, 6]];
                const matchedNiem = pairs.filter(([a, b]) => getTone(lineWords[a][1]) === getTone(lineWords[b][1])).length;
                niemPassed = matchedNiem === pairs.length;
                niemDetail = `Khớp ${matchedNiem}/${pairs.length} cặp Niêm tại tiếng thứ 2.`;
                if (!niemPassed) caveats.push(`Phép Niêm Đường luật chưa trọn vẹn (${niemDetail}).`);
            }

            const doiApplicable = isBatCu;
            let doiPassed = false;
            let doiDetail = isTuTuyet ? 'Thơ tứ tuyệt không bắt buộc phép Đối.' : 'Không áp dụng.';
            if (isBatCu) {
                const pairs = [[2, 3], [4, 5]];
                const matchedDoi = pairs.filter(([a, b]) =>
                    [1, 3, 5].every(pos => getTone(lineWords[a][pos]) !== getTone(lineWords[b][pos]))
                ).length;
                doiPassed = matchedDoi === pairs.length;
                doiDetail = `Khớp ${matchedDoi}/${pairs.length} cặp Đối thanh (Thực, Luận).`;
                if (!doiPassed) caveats.push(`Phép Đối thanh ở cặp Thực/Luận chưa trọn vẹn (${doiDetail}).`);
            }

            const isConfirmedCompliant = structurePassed && tonePassed && rhymePassed && niemPassed && (!doiApplicable || doiPassed);
            return {
                meter: 'that-ngon',
                name: meterInfo.name,
                lineCount,
                isConfirmedCompliant,
                confidence: isConfirmedCompliant ? 'verified' : ((tonePassed || rhymePassed) ? 'partial' : 'unconfirmed'),
                checks: {
                    structure: { passed: structurePassed, detail: `${lineCount} câu 7 chữ.` },
                    toneRule: { passed: tonePassed, compliantLines: compliantToneLines, totalChecked: lineCount, detail: `${compliantToneLines}/${lineCount} câu đúng Nhị-Tứ-Lục.` },
                    rhyme: { passed: rhymePassed, matchedLinks: matchedRhymeLinks, totalLinks: totalRhymeLinks, detail: `${matchedRhymeLinks}/${totalRhymeLinks} câu chẵn hiệp vần bằng.` },
                    niem: { applicable: niemApplicable, passed: niemApplicable ? niemPassed : null, detail: niemDetail },
                    doi: { applicable: doiApplicable, passed: doiApplicable ? doiPassed : null, detail: doiDetail }
                },
                caveats
            };
        }

        const evenIndices = [];
        for (let i = 1; i < lineCount; i += 2) evenIndices.push(i);
        const anchor5 = evenIndices.length ? lineWords[evenIndices[0]][4] : '';
        const matched5 = evenIndices.filter(idx => rimesMatch(anchor5, lineWords[idx][4])).length;
        const rhyme5Passed = evenIndices.length >= 2 && matched5 === evenIndices.length;
        const structure5Passed = lineCount >= 4;
        if (!structure5Passed) caveats.push('Số câu ngũ ngôn còn ngắn (< 4 câu), chưa đủ kiểm chứng trọn khổ.');
        if (!rhyme5Passed) caveats.push(`Vần cuối các câu chẵn khớp ${matched5}/${evenIndices.length} vị trí.`);
        caveats.push('Thơ ngũ ngôn (đặc biệt ngũ ngôn hiện đại) có thể gieo vần linh hoạt ngoài vần chân cổ điển.');

        return {
            meter: 'ngu-ngon',
            name: meterInfo.name,
            lineCount,
            isConfirmedCompliant: structure5Passed && rhyme5Passed,
            confidence: (structure5Passed && rhyme5Passed) ? 'verified' : 'partial',
            checks: {
                structure: { passed: structure5Passed, detail: `${lineCount} câu 5 chữ.` },
                toneRule: { passed: null, compliantLines: 0, totalChecked: 0, detail: 'Ngũ ngôn kiểm vần chân làm chuẩn chính.' },
                rhyme: { passed: rhyme5Passed, matchedLinks: matched5, totalLinks: evenIndices.length, detail: `${matched5}/${evenIndices.length} câu chẵn hiệp vần.` },
                niem: { applicable: false, passed: null, detail: 'Không áp dụng mặc định cho mọi thể ngũ ngôn.' },
                doi: { applicable: false, passed: null, detail: 'Không bắt buộc mặc định.' }
            },
            caveats
        };
    },

    /**
     * Khảo sát bố cục khổ/đoạn, hệ thống hình ảnh và thủ pháp nghệ thuật
     * thực sự xuất hiện trong văn bản gốc (không suy diễn ngoài nguồn).
     *
     * @param {string} rawText
     * @returns {Object}
     */
    analyzeImageryAndDevices(rawText) {
        if (typeof rawText !== 'string' || !rawText.trim()) {
            return {
                lines: [],
                stanzas: [],
                openingLine: '',
                closingLine: '',
                imagery: [],
                repetitions: [],
                contrasts: [],
                rhetoricalQuestions: [],
                exclamations: []
            };
        }

        const blocks = rawText
            .split(/\n\s*\n+/)
            .map(block => block.split('\n').map(l => l.trim()).filter(Boolean))
            .filter(block => block.length > 0);

        const allLines = blocks.flat();
        let stanzas = blocks;
        if (blocks.length === 1 && allLines.length >= 6) {
            stanzas = [];
            for (let i = 0; i < allLines.length; i += 4) {
                stanzas.push(allLines.slice(i, i + 4));
            }
        }

        const openingLine = allLines[0] || '';
        const closingLine = allLines[allLines.length - 1] || '';

        const normalizeToken = value => String(value || '')
            .normalize('NFC')
            .toLowerCase();

        // 1. Điệp từ / lặp từ có nghĩa xuất hiện ở >= 2 dòng khác nhau
        const lineTokenSets = allLines.map(line => {
            const words = line.match(/[\p{L}\p{N}]+/gu) || [];
            return new Set(
                words
                    .map(normalizeToken)
                    .filter(w => w.length >= 2 && !isStopword(w))
            );
        });
        const wordLineFreq = new Map();
        lineTokenSets.forEach(tokenSet => {
            tokenSet.forEach(token => {
                wordLineFreq.set(token, (wordLineFreq.get(token) || 0) + 1);
            });
        });
        const repetitions = Array.from(wordLineFreq.entries())
            .filter(([, count]) => count >= 2)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
            .slice(0, 4)
            .map(([word, lineCount]) => ({ word, lineCount }));

        // 2. Câu hỏi tu từ & cảm thán có thật trong văn bản
        const rhetoricalQuestions = allLines.filter(line => line.includes('?')).slice(0, 3);
        const exclamations = allLines.filter(line => line.includes('!')).slice(0, 3);

        // 3. Hình ảnh thiên nhiên / đời sống xuất hiện trong văn bản
        const imageryLexicon = [
            'trăng', 'sông', 'nước', 'gió', 'mây', 'hoa', 'sen', 'bùn',
            'nắng', 'mưa', 'đêm', 'chiều', 'sương', 'núi', 'biển', 'thuyền',
            'bến', 'lá', 'cây', 'trời', 'đất', 'khói', 'lửa', 'tuyết',
            'sóng', 'cánh', 'chim', 'bóng', 'hương', 'xuân', 'thu', 'đông', 'hè'
        ];
        const allTokenSet = new Set();
        lineTokenSets.forEach(s => s.forEach(t => allTokenSet.add(t)));
        const imagery = imageryLexicon.filter(word => allTokenSet.has(word)).slice(0, 6);

        // 4. Cặp đối lập / tương phản xuất hiện đồng thời trong văn bản
        const contrastPairs = [
            ['sáng', 'tối'], ['vui', 'buồn'], ['cao', 'sâu'], ['xa', 'gần'],
            ['còn', 'mất'], ['trong', 'đục'], ['ngày', 'đêm'], ['xuân', 'thu'],
            ['khóc', 'cười'], ['sống', 'chết'], ['nóng', 'lạnh'], ['nhớ', 'quên'],
            ['sen', 'bùn'], ['trắng', 'đen'], ['tĩnh', 'động']
        ];
        const contrasts = contrastPairs
            .filter(([a, b]) => allTokenSet.has(a) && allTokenSet.has(b))
            .map(([a, b]) => `${a} – ${b}`);

        return {
            lines: allLines,
            stanzas: stanzas.map((lines, idx) => ({
                index: idx + 1,
                lines,
                firstLine: lines[0] || '',
                lastLine: lines[lines.length - 1] || '',
                prosody: this._analyzeProsody(lines.join(' '))
            })),
            openingLine,
            closingLine,
            imagery,
            repetitions,
            contrasts,
            rhetoricalQuestions,
            exclamations
        };
    }
};
