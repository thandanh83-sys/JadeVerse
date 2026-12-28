/**
 * ==========================================================
 * NGỌC THANH — LANGUAGE ADAPTATION LAYER (Trục biểu đạt)
 * Vị trí: js/ai/language-adaptation.js
 * Version: 0.0.0
 * ==========================================================
 * Xử lý biến thể ngôn ngữ và lỗi đầu vào thực tế (25 nhóm):
 *   1. RawInputKeeper          — Giữ nguyên câu gốc + dấu vết bề mặt
 *   2. VietnameseNormalizer    — Chuẩn hóa HTML, URL, khoảng trắng, chữ hoa/thường, kéo dài
 *   3. AbbreviationDictionary  — Giải mã viết tắt phổ biến có xét ngữ cảnh
 *   4. SlangAndTeencodeDetector — Teencode, Gen Z/slang, emoji cảm xúc & mỉa mai
 *   5. TypoCorrection          — Sửa lỗi chính tả, lược nguyên âm, gõ nhầm bàn phím & đồng âm
 *   6. SpeechErrorHandler      — Khôi phục lỗi nhận dạng giọng nói (ASR)
 *   7. MixedLanguageParser     — Xử lý trộn ngôn ngữ Việt–Anh trong ngữ cảnh văn học
 *   8. DialectRecognition      — Nhận diện từ ngữ địa phương mà không tự ý đổi nghĩa gốc
 * ==========================================================
 */

import { normalizeRouteText } from '../utils.js';

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu;
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"]+/gi;
const HTML_SCRIPT_STYLE_REGEX = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_TAG_REGEX = /<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?>/gi;
const ERROR_CODE_REGEX = /\b(?:ERR_[A-Z0-9_]+|ERROR_CODE_[A-Z0-9_]+|HTTP\s*\d{3}|0x[0-9a-f]{4,}|TypeError:|ReferenceError:)\b/gi;

const EMOJI_POLARITY = Object.freeze({
    '😭': 'sad-moved',
    '😢': 'sad-moved',
    '😔': 'sad',
    '💔': 'heartbreak',
    '😞': 'disappointed',
    '🔥': 'enthusiastic',
    '❤️': 'appreciation',
    '❤': 'appreciation',
    '✨': 'appreciation',
    '👏': 'praise',
    '🤔': 'questioning',
    '🤨': 'skeptical',
    '😒': 'sarcastic-or-annoyed',
    '🙃': 'ironic',
    '😂': 'amused'
});

const UNCONDITIONAL_ABBREV = Object.freeze({
    ko: 'khong',
    kh: 'khong',
    hok: 'khong',
    hem: 'khong',
    ham: 'khong',
    hong: 'khong',
    dc: 'duoc',
    dk: 'duoc',
    mn: 'moi nguoi',
    ntn: 'nhu the nao',
    ptich: 'phan tich',
    pt: 'phan tich',
    nd: 'noi dung',
    nt: 'nghe thuat',
    tg: 'tac gia',
    tp: 'tac pham',
    bt: 'biet',
    ngta: 'nguoi ta',
    mng: 'moi nguoi',
    kbh: 'khong bao gio',
    ns: 'noi'
});

const LITERARY_WORK_ABBREV = Object.freeze({
    tk: 'truyen kieu',
    tt: 'tay tien',
    cp: 'chi pheo',
    lh: 'lao hac'
});

const TEENCODE_BASE = Object.freeze({
    mik: 'minh',
    mk: 'minh',
    bn: 'ban',
    thui: 'thoi',
    bik: 'biet',
    bit: 'biet',
    hum: 'khong',
    r: 'roi',
    roi: 'roi',
    wa: 'qua',
    wá: 'qua',
    lun: 'luon',
    zay: 'vay',
    zậy: 'vay',
    v: 'vay',
    dz: 'vay',
    ck: 'chong',
    vk: 'vo'
});

const GENZ_SLANG_LEXICON = Object.freeze({
    'dinh z': { meaning: 'rat hay', sentiment: 'positive' },
    'dinh noc': { meaning: 'rat xuat sac', sentiment: 'positive' },
    'cuon xiu': { meaning: 'rat loi cuon', sentiment: 'positive' },
    'cuon': { meaning: 'loi cuon', sentiment: 'positive' },
    'xiu': { meaning: 'an tuong manh', sentiment: 'positive' },
    'slay': { meaning: 'xuat sac', sentiment: 'positive' },
    'chill': { meaning: 'nhe nhang thu thai', sentiment: 'positive' },
    'flex': { meaning: 'the hien pho dien', sentiment: 'neutral' },
    'ao ma': { meaning: 'kho tin gay ngo ngang', sentiment: 'mixed' },
    'cang': { meaning: 'ap luc kho hieu nghiem trong', sentiment: 'negative-intense' },
    'chay': { meaning: 'an tuong manh', sentiment: 'positive' },
    'u la troi': { meaning: 'ngac nhien cam than', sentiment: 'mixed' },
    'tut mood': { meaning: 'mat hung buon', sentiment: 'negative' },
    'overthinking': { meaning: 'suy nghi nhieu', sentiment: 'mixed' }
});

const TYPO_PHRASE_MAP = Object.freeze([
    [/\bngh\s+thuat\b/g, 'nghe thuat', 'vowel-drop:ngh thuat->nghe thuat'],
    [/\bnghe\s+thuat\b/g, 'nghe thuat', null],
    [/\bvan\s+hok\b/g, 'van hoc', 'spelling:van hok->van hoc'],
    [/\btac\s+gja\b/g, 'tac gia', 'typo:tac gja->tac gia'],
    [/\btac\s+gai\b/g, 'tac gia', 'transposition:tac gai->tac gia'],
    [/\bphan\s+tichh+\b/g, 'phan tich', 'typo:phan tichh->phan tich'],
    [/\bpahn\s+tich\b/g, 'phan tich', 'transposition:pahn tich->phan tich'],
    [/\bngueyn\s+du\b/g, 'nguyen du', 'keyboard-transposition:ngueyn du->nguyen du'],
    [/\bnguyne\s+du\b/g, 'nguyen du', 'keyboard-transposition:nguyne du->nguyen du'],
    [/\bnguyenn\s+du\b/g, 'nguyen du', 'double-key:nguyenn du->nguyen du'],
    [/\btruyen\s+kieuu+\b/g, 'truyen kieu', 'double-key:truyen kieuu->truyen kieu'],
    [/\btruyeen\s+kieu\b/g, 'truyen kieu', 'double-key:truyeen kieu->truyen kieu'],
    [/\btruyen\s+keiu\b/g, 'truyen kieu', 'transposition:truyen keiu->truyen kieu'],
    [/\bchi\s+phoe\b/g, 'chi pheo', 'transposition:chi phoe->chi pheo'],
    [/\bchi\s+pheoo+\b/g, 'chi pheo', 'double-key:chi pheoo->chi pheo'],
    [/\blao\s+hacc+\b/g, 'lao hac', 'double-key:lao hacc->lao hac'],
    [/\bbai\s+thoo+\b/g, 'bai tho', 'double-key:bai thoo->bai tho'],
    [/\bbai\s+thwo\b/g, 'bai tho', 'keyboard-typo:bai thwo->bai tho'],
    [/\btac\s+pahm\b/g, 'tac pham', 'transposition:tac pahm->tac pham']
]);

const SPEECH_ERROR_MAP = Object.freeze([
    [/\bnguyen\s+ru\b/g, 'nguyen du', 'asr:nguyen ru->nguyen du'],
    [/\bchi\s+phe\b/g, 'chi pheo', 'asr:chi phe->chi pheo'],
    [/\bchi\s+beo\b/g, 'chi pheo', 'asr:chi beo->chi pheo'],
    [/\bnao\s+hac\b/g, 'lao hac', 'asr:nao hac->lao hac'],
    [/\bday\s+thon\s+vi\s+d[aã]\b/g, 'day thon vi da', 'asr:vi da'],
    [/\btat\s+denn?\b/g, 'tat den', 'asr:tat den']
]);

const HOMOPHONE_CANDIDATES = Object.freeze([
    {
        wrongRegex: /\bxu\s+thi\b/g,
        wrongForm: 'xử thi',
        canonicalNorm: 'su thi',
        canonicalForm: 'sử thi',
        contextCues: ['the loai', 'van hoc', 'tac pham', 'phan tich', 'nhan de', 'bai', 'homer', 'dam san', 'la gi']
    },
    {
        wrongRegex: /\bnhan\s+de\b/g,
        originalWrongRegex: /(?:^|[\s\p{P}])nhân\s+đề(?=$|[\s\p{P}])/iu,
        wrongForm: 'nhân đề',
        canonicalNorm: 'nhan de',
        canonicalForm: 'nhan đề',
        contextCues: ['y nghia', 'tac pham', 'bai tho', 'dat ten', 'phan tich']
    }
]);

const ENGLISH_LITERARY_MAP = Object.freeze({
    poem: 'bai tho',
    poems: 'bai tho',
    poetry: 'tho',
    work: 'tac pham',
    works: 'tac pham',
    author: 'tac gia',
    writer: 'nha van',
    poet: 'nha tho',
    character: 'nhan vat',
    characters: 'nhan vat',
    explain: 'giai thich',
    analyze: 'phan tich',
    analyse: 'phan tich',
    analysis: 'phan tich',
    summarize: 'tom tat',
    summarise: 'tom tat',
    summary: 'tom tat',
    compare: 'so sanh',
    meaning: 'y nghia',
    theme: 'chu de',
    title: 'nhan de',
    stanza: 'kho tho',
    ending: 'doan ket',
    style: 'phong cach',
    metaphor: 'an du',
    what: 'gi',
    who: 'ai',
    why: 'tai sao'
});

const DIALECT_MAP = Object.freeze({
    'rang': 'sao',
    'mo': 'dau',
    'te': 'kia',
    'chi': 'gi',
    'bua ni': 'hom nay',
    'no': 'khong',
    'ri': 'the nay',
    'rua': 'the',
    'mi': 'ban',
    'tui': 'toi',
    'chu': 'bay gio',
    'hi': 'nhi',
    'ni': 'nay',
    'du vay': 'qua vay'
});

function hasIrregularInternalCasing(original) {
    const words = original.split(/\s+/).filter(Boolean);
    let weird = 0;
    let allCapsWords = 0;
    for (const w of words) {
        const letters = w.replace(/[^\p{L}]/gu, '');
        if (letters.length < 2) continue;
        // VD: tRuyện, kIỀu, pHaN, tAc
        const hasUpperAfterLower = /\p{Ll}\p{Lu}/u.test(letters);
        const hasMultiUpperMixed = /^\p{Lu}{2,}\p{Ll}/u.test(letters);
        if (hasUpperAfterLower || hasMultiUpperMixed) weird++;
        if (letters.length >= 3 && letters === letters.toUpperCase() && !/^HTML|URL|HTTP|ERR|AI|RAG$/i.test(letters)) {
            allCapsWords++;
        }
    }
    return weird > 0 || (allCapsWords >= 1 && allCapsWords < words.length);
}

function collapseWordElongation(rawWord) {
    const collapsed = rawWord
        .replace(/(\p{L})\1{2,}/gu, '$1')
        .replace(/(\p{L})\1+(?=$|[\p{P}…])/gu, (full, ch) => (/[aeiouyàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹp]/i.test(ch) ? ch : full));
    const elongated = collapsed !== rawWord;
    return { collapsed, elongated };
}

function createTokenBoundaryRegex(token, flags = 'u') {
    const escaped = Array.from(String(token), character =>
        '\\^$.*+?()[]{}|'.includes(character) ? '\\' + character : character
    ).join('');
    return new RegExp(
        '(^|[^\\p{L}\\p{M}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{M}\\p{N}_])',
        flags
    );
}

function replaceWithBoundaries(text, token, replacement) {
    return String(text ?? '').replace(
        createTokenBoundaryRegex(token, 'gu'),
        (_match, prefix) => prefix + replacement
    );
}

function hasAnyWord(text, list) {
    const value = String(text ?? '');
    return list.some(item => createTokenBoundaryRegex(item).test(value));
}
function hasEquationContext(text) {
    const value = String(text ?? '');
    return /(?:\b[A-Za-z]\s*=\s*[A-Za-z0-9(]|\b[A-Za-z]\s*[*/^]\s*[A-Za-z0-9])/u.test(value);
}

// =====================================================================
// 1. RAW INPUT KEEPER
// =====================================================================
export const RawInputKeeper = {
    capture(rawInput) {
        const raw = String(rawInput ?? '');
        const trimmed = raw.trim().slice(0, 5000);
        const emojis = trimmed.match(EMOJI_REGEX) || [];
        const urls = trimmed.match(URL_REGEX) || [];
        const errorCodes = trimmed.match(ERROR_CODE_REGEX) || [];
        const hasHtmlTags = HTML_TAG_REGEX.test(trimmed);
        HTML_TAG_REGEX.lastIndex = 0;
        const hasAbnormalUnderscore = /[\p{L}]_[\p{L}]/u.test(trimmed);
        const hasAbnormalPunctSpacing = /\s+[,.;:!?]|[,;][\p{L}]/u.test(trimmed);
        const hasIrregularCasing = hasIrregularInternalCasing(trimmed);
        const hasQuestionMark = /\?/.test(trimmed);
        const hasPunctuationNoise = /[?!.…]{2,}/.test(trimmed);

        return {
            raw,
            trimmed,
            originalLength: raw.length,
            emojis,
            emojiSentimentHints: [...new Set(emojis.map(e => EMOJI_POLARITY[e]).filter(Boolean))],
            urls,
            errorCodes,
            hasHtmlTags,
            hasPastedArtifacts: hasHtmlTags || urls.length > 0 || errorCodes.length > 0,
            hasAbnormalUnderscore,
            hasAbnormalPunctSpacing,
            hasIrregularCasing,
            hasQuestionMark,
            hasPunctuationNoise,
            hasEquationContext: hasEquationContext(trimmed)
        };
    }
};

// =====================================================================
// 2. VIETNAMESE NORMALIZER
// =====================================================================
export const InputIntegrityGuard = Object.freeze({
    create(rawInput, preservedText = '', analysisText = '') {
        const raw = String(rawInput ?? '');
        return Object.freeze({
            raw,
            preservedText: String(preservedText ?? ''),
            analysisText: String(analysisText ?? ''),
            rawLength: raw.length
        });
    },
    validate(envelope, candidateRaw) {
        const validEnvelope = Boolean(envelope && typeof envelope.raw === 'string');
        const matches = validEnvelope && (
            candidateRaw === undefined || String(candidateRaw) === envelope.raw
        );
        return {
            valid: matches,
            code: matches ? null : 'INPUT_MUTATION_DETECTED',
            recoverable: validEnvelope,
            originalLength: validEnvelope ? envelope.rawLength : 0
        };
    }
});

export const VietnameseNormalizer = {
    normalize(rawMeta) {
        const text = rawMeta.trimmed;
        if (!text) {
            return {
                cleanedText: '',
                preservedText: '',
                normalized: '',
                tokens: [],
                hadElongation: false,
                wasAccentless: false,
                missingPunctuationRunOn: false,
                repeatedWords: [],
                repeatedPhrases: false,
                repeatedWordCount: 0,
                collapsedRepeatsText: ''
            };
        }

        // Gỡ HTML an toàn, URL, mã lỗi dán kèm, emoji, thay "_" bằng khoảng trắng
        let cleaned = text
            .replace(HTML_SCRIPT_STYLE_REGEX, ' ')
            .replace(HTML_TAG_REGEX, ' ')
            .replace(/&nbsp;|&amp;|&lt;|&gt;/gi, ' ')
            .replace(URL_REGEX, ' ')
            .replace(ERROR_CODE_REGEX, ' ')
            .replace(EMOJI_REGEX, ' ')
            .replace(/_/g, ' ')
            .replace(/([,;:.!?])/g, ' $1 ')
            .replace(/\s+/g, ' ')
            .trim();

        const hasVietnameseDiacritics = /[^\x00-\x7F]/.test(cleaned);
        const wasAccentless = Boolean(cleaned && !hasVietnameseDiacritics && /[a-z]/i.test(cleaned));

        let hadElongation = false;
        const normWords = [];
        const rawLowerWords = [];
        for (const rawWord of cleaned.split(/\s+/).filter(Boolean)) {
            if (/^[,.;:!?…]+$/.test(rawWord)) continue;
            const { collapsed, elongated } = collapseWordElongation(rawWord);
            if (elongated) hadElongation = true;
            const normWord = normalizeRouteText(collapsed);
            if (!normWord) continue;
            const fixedPostCoda = elongated
                ? normWord.replace(/^([a-z]*[aeiouy]+[a-z]*?(?:ch|ng|nh|[cptmn]))([aeiouy])\2*$/i, '$1')
                : normWord;
            if (fixedPostCoda) {
                const splitNorm = fixedPostCoda.split(/\s+/).filter(Boolean);
                const lowerCollapsed = collapsed.toLowerCase();
                normWords.push(...splitNorm);
                for (let k = 0; k < splitNorm.length; k++) rawLowerWords.push(lowerCollapsed);
            }
        }

        const normalized = normWords.join(' ').trim();

        // Phát hiện lặp từ & lặp cụm dựa trên chữ viết gốc (tránh gộp nhầm "tu từ" hay "từ từ")
        const repeatedWords = [];
        const dedupedTokens = [];
        const dedupedRaw = [];
        let repeatedWordCount = 0;
        for (let i = 0; i < normWords.length; i++) {
            const w = normWords[i];
            const rw = rawLowerWords[i];
            // Preserve the second 'tat' in 'tom tat tat den': it belongs to the work title 'Tat Den'.
            const isCompoundOverlap = w === 'tat'
                && i >= 2
                && normWords[i - 2] === 'tom'
                && normWords[i - 1] === 'tat';
            if (i > 0 && rw === rawLowerWords[i - 1] && !isCompoundOverlap) {
                repeatedWordCount++;
                repeatedWords.push(w);
                continue;
            }
            dedupedTokens.push(w);
            dedupedRaw.push(rw);
        }

        // Kiểm tra lặp cụm 2 từ liên tiếp (VD: "phân tích phân tích")
        let repeatedPhrases = false;
        const finalTokens = [];
        for (let i = 0; i < dedupedTokens.length; i++) {
            if (
                i + 3 < dedupedTokens.length
                && dedupedRaw[i] === dedupedRaw[i + 2]
                && dedupedRaw[i + 1] === dedupedRaw[i + 3]
            ) {
                repeatedPhrases = true;
                repeatedWords.push(`${dedupedTokens[i]} ${dedupedTokens[i + 1]}`);
                finalTokens.push(dedupedTokens[i], dedupedTokens[i + 1]);
                i += 3;
                continue;
            }
            finalTokens.push(dedupedTokens[i]);
        }

        const missingPunctuationRunOn = normWords.length >= 8 && !/[,.!?;:]/.test(text);

        return {
            cleanedText: cleaned,
            preservedText: cleaned.replaceAll(' ,', ',').replaceAll(' ;', ';').replaceAll(' :', ':').replaceAll(' .', '.').replaceAll(' !', '!').replaceAll(' ?', '?').trim(),
            normalized,
            collapsedRepeatsText: finalTokens.join(' '),
            tokens: finalTokens,
            hadElongation,
            wasAccentless,
            missingPunctuationRunOn,
            repeatedWords,
            repeatedPhrases,
            repeatedWordCount
        };
    }
};

// =====================================================================
// 3. ABBREVIATION DICTIONARY (CONTEXT-AWARE)
// =====================================================================
export const AbbreviationDictionary = {
    expand(text, options = {}) {
        let out = text;
        const detected = [];
        const ambiguous = [];

        // "ngh thuat" -> "nghe thuat" (chỉ mở rộng "ngh" khi đứng trước "thuat")
        if (/\bngh\s+thuat\b/.test(out)) {
            out = out.replace(/\bngh\s+thuat\b/g, 'nghe thuat');
            detected.push({ abbr: 'ngh thuat', expanded: 'nghe thuat', mode: 'contextual' });
        }

        // Không mở rộng "hok" thành "khong" nếu đi sau "van" (lỗi chính tả "văn họk" -> "văn học")
        const rawLower = normalizeRouteText(options.rawText || '');
        const equationContext = hasEquationContext(options.rawText || out);
        for (const [abbr, expanded] of Object.entries(UNCONDITIONAL_ABBREV)) {
            if (equationContext && abbr.length <= 2) continue;
            if (abbr === 'hok' && (/\bvan\s+hok\b/.test(out) || /(?:^|[\s\p{P}])văn\s+họk(?=$|[\s\p{P}])/iu.test(options.rawText || '') || /\bvan\s+hok\b/.test(rawLower))) {
                continue;
            }
            const regex = createTokenBoundaryRegex(abbr);
            if (regex.test(out)) {
                out = replaceWithBoundaries(out, abbr, expanded);
                detected.push({ abbr, expanded, mode: 'standard' });
            }
        }

        // Viết tắt tên tác phẩm (chỉ mở rộng khi ngữ cảnh văn học, tránh hiểu nhầm "tk" = tài khoản...)
        const tokens = out.split(/\s+/).filter(Boolean);
        const hasNonLiteraryContext = hasAnyWord(out, ['tai khoan', 'ngan hang', 'mat khau', 'dang nhap', 'thong ke']);
        for (const [abbr, workName] of Object.entries(LITERARY_WORK_ABBREV)) {
            if (tokens.includes(abbr) && !hasNonLiteraryContext && !equationContext) {
                out = replaceWithBoundaries(out, abbr, workName);
                detected.push({ abbr, expanded: workName, mode: 'literary-context' });
            }
        }

        // "vs": "và" nếu đứng giữa 2 thực thể/tính chất so sánh, "với" nếu đứng cuối câu nhờ vả
        if (/\bvs\b/.test(out)) {
            const isTrailingAssist = /\bvs$/.test(out) || hasAnyWord(out, ['giup', 'voi', 'nhe', 'nha', 'di']);
            const expandedVs = isTrailingAssist ? 'voi' : 'va';
            out = replaceWithBoundaries(out, 'vs', expandedVs);
            detected.push({ abbr: 'vs', expanded: expandedVs, mode: 'contextual' });
        }

        // "k": KHÔNG thay thế máy móc!
        // - Nếu ở dạng "k + động/tính từ" ("k hieu", "k phai", "dc k", "duoc k", "hay k") -> "khong"
        // - Nếu ở dạng ký hiệu ("k la gi", "bai k", "phuong trinh k", "chu k") -> giữ nguyên & đánh dấu mơ hồ
        if (/(?:^|\s)k(?=\s|$)/.test(out)) {
            const kSymbolCue = /(?:^|\s)(?:k la gi|bai k|lop \w*k|phuong trinh.*k|chu k|ky hieu k)(?=\s|$)/.test(out);
            const kNegationCue = /(?:^|\s)k\s+(?:hieu|phai|biet|co|ro|thich|can|muon|duoc|thay|ton tai)(?=\s|$)/.test(out)
                || /(?:^|\s)(?:duoc|dc|hay|dung|biet|co|lam)\s+k$/.test(out)
                || /^k\s+/.test(out) && !kSymbolCue;

            if (kSymbolCue) {
                ambiguous.push({ token: 'k', candidates: ['khong', 'ky hieu K'], reason: 'ambiguous-abbreviation-k' });
            } else if (kNegationCue || options.hasLiteraryHistory) {
                out = replaceWithBoundaries(out, 'k', 'khong');
                detected.push({ abbr: 'k', expanded: 'khong', mode: 'contextual' });
            } else {
                ambiguous.push({ token: 'k', candidates: ['khong', 'ky hieu K'], reason: 'ambiguous-abbreviation-k' });
            }
        }

        return {
            text: out.replace(/\s+/g, ' ').trim(),
            detected,
            ambiguous
        };
    }
};

// =====================================================================
// 4. SLANG & TEENCODE DETECTOR
// =====================================================================
export const SlangAndTeencodeDetector = {
    detect(text, rawMeta) {
        let out = text;
        const teencodeHits = [];
        const slangHits = [];
        const ambiguous = [];
        const equationContext = hasEquationContext(rawMeta?.raw || out);

        for (const [tc, expanded] of Object.entries(TEENCODE_BASE)) {
            if (equationContext && tc.length <= 1) continue;
            if (new RegExp(`(?:^|\\s)${tc}(?=\\s|$)`).test(out)) {
                out = replaceWithBoundaries(out, tc, expanded);
                teencodeHits.push({ token: tc, expanded });
            }
        }

        // "z" xét ngữ cảnh: "đỉnh z", "sao z", "là sao z", "vậy z", "nhiều z", "lạ z" -> "vay"
        if (!equationContext && /(?:^|\s)z(?=\s|$)/.test(out)) {
            const zAsVay = /(?:^|\s)(?:dinh|sao|gi|j|hay|la|vay|dep|cang|kho|vui|buon|nhieu|it|the|ma)\s+z(?=\s|$)/.test(out)
                || /(?:^|\s)z$/.test(out) && !/(?:^|\s)(?:chu|bien|truc|phuong trinh)\s+z(?=\s|$)/.test(out);
            if (zAsVay) {
                out = replaceWithBoundaries(out, 'z', 'vay');
                teencodeHits.push({ token: 'z', expanded: 'vay', mode: 'contextual' });
            } else {
                ambiguous.push({ token: 'z', candidates: ['vay', 'ky hieu z'], reason: 'ambiguous-teencode-z' });
            }
        }

        // "j" xét ngữ cảnh: "nói j", "làm j", "là j", "cái j", "về j" -> "gi"
        if (!equationContext && /(?:^|\s)j(?=\s|$)/.test(out)) {
            const jAsGi = /(?:^|\s)(?:noi|lam|la|cai|ve|co|duoc|nhung|dieu|chuyen|nguoi|bai|the)\s+j(?=\s|$)/.test(out)
                || /(?:^|\s)j(?:\s+(?:vay|day|the|nua|khong))?$/.test(out);
            if (jAsGi) {
                out = replaceWithBoundaries(out, 'j', 'gi');
                teencodeHits.push({ token: 'j', expanded: 'gi', mode: 'contextual' });
            } else {
                ambiguous.push({ token: 'j', candidates: ['gi', 'ky hieu j'], reason: 'ambiguous-teencode-j' });
            }
        }

        // Nhận diện Gen Z / tiếng lóng (chỉ ghi nhận ngữ nghĩa & cảm xúc, không xóa bỏ bừa bãi)
        for (const [slang, meta] of Object.entries(GENZ_SLANG_LEXICON)) {
            const regex = new RegExp(`(?:^|\\s)${slang}(?=\\s|$)`);
            if (regex.test(out)) {
                slangHits.push({ phrase: slang, ...meta });
            }
        }

        // Nhận diện mỉa mai / nói ngược (Sarcasm)
        const hasSarcasmPhrase = /(?:^|\s)(?:hay qua ha|dinh qua ha|gioi qua ha|tuyet voi qua ha|xuat sac qua ha)(?=\s|$)/.test(out);
        const hasConfusionAfterPraise = /(?:^|\s)(?:hay|dinh|tuyet|gioi|slay)(?:\s+\w+){0,3}\s+(?:nhung|ma|doc)\s+(?:chang|khong|deo|k)\s+hieu/.test(out)
            || (hasSarcasmPhrase && /(?:chang|khong)\s+hieu/.test(out))
            || rawMeta.emojiSentimentHints.includes('sarcastic-or-annoyed')
            || rawMeta.emojiSentimentHints.includes('ironic');

        const isSarcastic = hasSarcasmPhrase || hasConfusionAfterPraise;

        return {
            text: out.replace(/\s+/g, ' ').trim(),
            hasTeencode: teencodeHits.length > 0,
            hasSlang: slangHits.length > 0,
            teencodeHits,
            slangHits,
            ambiguous,
            isSarcastic,
            sarcasmReason: isSarcastic ? 'ironic-praise-with-confusion-or-tone' : null
        };
    }
};

// =====================================================================
// 5. TYPO CORRECTION & HOMOPHONE DETECTION
// =====================================================================
export const TypoCorrection = {
    correct(text, rawText = '') {
        let out = text;
        const corrections = [];
        const homophones = [];

        for (const [pattern, replacement, note] of TYPO_PHRASE_MAP) {
            if (pattern.test(out)) {
                out = out.replace(pattern, replacement);
                if (note) corrections.push(note);
            }
            pattern.lastIndex = 0;
        }
        // Nhận diện thêm lỗi dấu sai ở bản gốc (VD: "tác giã", "nghệ thuât") dù sau bỏ dấu đã trùng dạng chuẩn
        if (/(?:^|[\s\p{P}])tác\s+giã(?=$|[\s\p{P}])/iu.test(rawText)) corrections.push('diacritic:tác giã->tác giả');
        if (/(?:^|[\s\p{P}])nghệ\s+thuât(?=$|[\s\p{P}])/iu.test(rawText)) corrections.push('diacritic:nghệ thuât->nghệ thuật');

        // Phát hiện lỗi đồng âm / gần âm theo ngữ cảnh ("xử thi" -> "sử thi", "nhân đề" -> "nhan đề")
        for (const item of HOMOPHONE_CANDIDATES) {
            const matchesNorm = item.wrongRegex.test(out);
            item.wrongRegex.lastIndex = 0;
            const matchesOriginal = item.originalWrongRegex ? item.originalWrongRegex.test(rawText) : matchesNorm;
            if (matchesNorm && matchesOriginal) {
                const hasContext = hasAnyWord(out, item.contextCues);
                homophones.push({
                    observed: item.wrongForm,
                    suggested: item.canonicalForm,
                    canonicalNorm: item.canonicalNorm,
                    confidence: hasContext ? 'high' : 'low'
                });
                if (hasContext) {
                    out = out.replace(item.wrongRegex, item.canonicalNorm);
                    item.wrongRegex.lastIndex = 0;
                    corrections.push(`homophone:${item.wrongForm}->${item.canonicalForm}`);
                }
            }
        }

        return {
            text: out.replace(/\s+/g, ' ').trim(),
            hasTypos: corrections.length > 0,
            corrections,
            homophones
        };
    }
};

// =====================================================================
// 6. SPEECH ERROR HANDLER (ASR)
// =====================================================================
export const SpeechErrorHandler = {
    adapt(text) {
        let out = text;
        const speechFixes = [];
        for (const [pattern, replacement, note] of SPEECH_ERROR_MAP) {
            if (pattern.test(out)) {
                out = out.replace(pattern, replacement);
                speechFixes.push(note);
            }
            pattern.lastIndex = 0;
        }
        return {
            text: out.replace(/\s+/g, ' ').trim(),
            hasSpeechErrors: speechFixes.length > 0,
            speechFixes
        };
    }
};

// =====================================================================
// 7. MIXED LANGUAGE PARSER (VIỆT – ANH)
// =====================================================================
export const MixedLanguageParser = {
    adapt(text) {
        // Không chuyển đổi câu yêu cầu dịch sang tiếng Anh thuần túy ("dịch câu này sang tiếng anh")
        if (/(?:^|\s)(?:dich|translate)\s+.*(?:sang|to)\s+tieng\s+anh/.test(text)) {
            return { text, isMixedLanguage: false, foreignTokens: [] };
        }

        const tokens = text.split(/\s+/).filter(Boolean);
        const foreignTokens = [];
        const adapted = tokens.map(t => {
            if (Object.prototype.hasOwnProperty.call(ENGLISH_LITERARY_MAP, t)) {
                foreignTokens.push({ token: t, mappedTo: ENGLISH_LITERARY_MAP[t] });
                return ENGLISH_LITERARY_MAP[t];
            }
            return t;
        });

        // Giữ nguyên đánh dấu song ngữ nếu có cả từ tiếng Việt & tiếng Anh hoặc nhiều từ tiếng Anh chuyên văn
        const hasVietnameseWords = tokens.some(t => !Object.prototype.hasOwnProperty.call(ENGLISH_LITERARY_MAP, t)
            && /^(?:phan|tich|bai|tho|nay|tac|pham|cua|la|ai|giai|thich|tom|tat|so|sanh|nhan|vat)$/.test(t));

        return {
            text: adapted.join(' ').replace(/\s+/g, ' ').trim(),
            isMixedLanguage: foreignTokens.length > 0 && hasVietnameseWords,
            foreignTokens
        };
    }
};

// =====================================================================
// 8. DIALECT RECOGNITION
// =====================================================================
export const DialectRecognition = {
    recognize(text, rawText = '') {
        let out = text;
        const detectedDialects = [];

        // Không tự động sửa các từ nằm trong dấu ngoặc kép (trích dẫn nguyên văn tác phẩm)
        const hasQuotes = /["“”«»'].*["“”«»']/.test(rawText);

        // Kiểm tra cụm 2 từ trước ("bữa ni" -> "bua ni")
        if (/\bbua\s+ni\b/.test(out)) {
            detectedDialects.push({ dialect: 'bữa ni', standard: 'hom nay' });
            if (!hasQuotes) out = out.replace(/\bbua\s+ni\b/g, 'hom nay');
        }

        const tokens = out.split(/\s+/).filter(Boolean);
        const mappedTokens = tokens.map((tok, idx) => {
            const prev = tokens[idx - 1] || '';
            const next = tokens[idx + 1] || '';
            // "chi" chỉ là đại từ hỏi miền Trung khi đi kèm ngữ cảnh hỏi ("noi chi", "lam chi", "chi rang", "co chi", "viet chi")
            if (tok === 'chi') {
                const prev = tokens[idx - 1] || '';
                const next = tokens[idx + 1] || '';
                const isDialectChi = ['noi', 'lam', 'co', 'viet', 'la', 'biet', 'hieu'].includes(prev) || next === 'rang';
                if (!isDialectChi) return tok;
            }
            // "mo" chỉ là từ địa phương ("ở mô", "mô tê", "hiểu mô tê")
            if (tok === 'mo') {
                const prev = tokens[idx - 1] || '';
                const next = tokens[idx + 1] || '';
                const isDialectMo = ['o', 'dau', 've', 'di', 'hieu'].includes(prev) || next === 'te';
                if (!isDialectMo) return tok;
            }
            // "no" chỉ là "không" miền Trung khi đứng trước động từ và không phải đại từ "nó"
            if (tok === 'no') {
                const isDialectNo = rawText.toLowerCase().includes('nỏ')
                    && ['biet', 'hieu', 'co', 'thay', 'lam', 'doc'].includes(tokens[idx + 1] || '');
                if (!isDialectNo) return tok;
            }
            // Các âm tiết đồng dạng sau bỏ dấu chỉ được đổi khi có ngữ cảnh địa phương đủ rõ.
            if (tok === 'rang') {
                const isDialectRang = ['lam', 'noi', 'chi', 'sao'].includes(prev)
                    || (idx === tokens.length - 1 && /[?？]/.test(rawText)
                        && tokens.some(token => ['chi', 'lam', 'sao'].includes(token)));
                if (!isDialectRang) return tok;
            }
            if (tok === 'te' && prev !== 'mo') return tok;
            if (tok === 'hi') {
                const isDialectHi = idx > 0 && idx === tokens.length - 1
                    && ['dep', 'hay', 'vui', 'buon', 'la', 'the', 'roi'].includes(prev);
                const explicitDialectHi = rawText.toLowerCase().includes('hỉ') && idx > 0;
                if (!isDialectHi && !explicitDialectHi) return tok;
            }
            if (tok === 'chu' && !rawText.toLowerCase().includes('chừ')) return tok;
            if (tok === 'rua') {
                const explicitDialectRua = rawText.toLowerCase().includes('rứa');
                if (!explicitDialectRua || !['rang', 'the', 'nhu'].includes(prev)) return tok;
            }
            if (tok === 'ni' && !['ngay', 'hom', 'bua', 'chieu', 'sang', 'toi'].includes(prev)) return tok;
            if (tok === 'ri' && !['the', 'nhu', 'sao', 'lam'].includes(prev)
                && !['ha', 'ne', 'vay'].includes(tokens[idx + 1] || '')) return tok;
            if (tok === 'mi' && !['noi', 'hoi', 'goi', 'cho'].includes(prev)
                && !['co', 'biet', 'lam', 'noi', 'thich', 'muon', 'di', 'o', 'rang'].includes(tokens[idx + 1] || '')) return tok;
            if (Object.prototype.hasOwnProperty.call(DIALECT_MAP, tok)) {
                detectedDialects.push({ dialect: tok, standard: DIALECT_MAP[tok] });
                return hasQuotes ? tok : DIALECT_MAP[tok];
            }
            return tok;
        });

        return {
            text: mappedTokens.join(' ').replace(/\s+/g, ' ').trim(),
            hasDialect: detectedDialects.length > 0,
            preservedOriginalIntent: true,
            detectedDialects
        };
    }
};

// =====================================================================
// FACADE: LanguageAdaptationPipeline
// =====================================================================
export const LanguageAdaptation = {
    adapt(rawInput, options = {}) {
        const rawMeta = RawInputKeeper.capture(rawInput);
        const normalized = VietnameseNormalizer.normalize(rawMeta);
        if (!normalized.normalized) {
            return {
                raw: rawMeta.trimmed,
                rawMeta,
                normalized,
                adaptedText: '',
                preservedText: '',
                inputEnvelope: InputIntegrityGuard.create(rawMeta.raw, '', ''),
                abbreviations: { detected: [], ambiguous: [] },
                slangAndTeencode: { hasTeencode: false, hasSlang: false, teencodeHits: [], slangHits: [], ambiguous: [], isSarcastic: false, sarcasmReason: null },
                typos: { hasTypos: false, corrections: [], homophones: [] },
                speechErrors: { hasSpeechErrors: false, speechFixes: [] },
                mixedLanguage: { isMixedLanguage: false, foreignTokens: [] },
                dialects: { hasDialect: false, detectedDialects: [], preservedOriginalIntent: true },
                surfaceTraits: []
            };
        }

        if (rawMeta.hasEquationContext) {
            return {
                raw: rawMeta.trimmed,
                rawMeta,
                normalized,
                adaptedText: rawMeta.trimmed,
                preservedText: rawMeta.trimmed,
                inputEnvelope: InputIntegrityGuard.create(rawMeta.raw, rawMeta.trimmed, rawMeta.trimmed),
                abbreviations: { detected: [], ambiguous: [] },
                slangAndTeencode: {
                    hasTeencode: false, hasSlang: false, teencodeHits: [],
                    slangHits: [], ambiguous: [], isSarcastic: false, sarcasmReason: null
                },
                typos: { hasTypos: false, corrections: [], homophones: [] },
                speechErrors: { hasSpeechErrors: false, speechFixes: [] },
                mixedLanguage: { isMixedLanguage: false, foreignTokens: [] },
                dialects: { hasDialect: false, detectedDialects: [], preservedOriginalIntent: true },
                surfaceTraits: ['technical-expression-preserved']
            };
        }

        // Thứ tự xử lý: MixedLanguage -> Typo -> SpeechError -> Abbreviation -> Slang/Teencode -> Dialect
        const mixed = MixedLanguageParser.adapt(normalized.collapsedRepeatsText);
        const typo = TypoCorrection.correct(mixed.text, rawMeta.trimmed);
        const speech = SpeechErrorHandler.adapt(typo.text);
        const abbrev = AbbreviationDictionary.expand(speech.text, { ...options, rawText: rawMeta.trimmed });
        const slang = SlangAndTeencodeDetector.detect(abbrev.text, rawMeta);
        const dialect = DialectRecognition.recognize(slang.text, rawMeta.trimmed);

        const surfaceTraits = [];
        if (abbrev.detected.length > 0) surfaceTraits.push('abbreviation');
        if (typo.corrections.some(c => c.startsWith('vowel-drop'))) surfaceTraits.push('vowel-omission');
        if (typo.hasTypos) surfaceTraits.push('spelling-or-typo');
        if (normalized.wasAccentless) surfaceTraits.push('accentless');
        if (slang.hasTeencode) surfaceTraits.push('teencode');
        if (slang.hasSlang) surfaceTraits.push('slang-genz');
        if (normalized.hadElongation) surfaceTraits.push('elongation');
        if (rawMeta.hasIrregularCasing) surfaceTraits.push('irregular-casing');
        if (normalized.missingPunctuationRunOn) surfaceTraits.push('missing-punctuation');
        if (normalized.repeatedWords.length > 0 || normalized.repeatedPhrases) surfaceTraits.push('word-or-phrase-repetition');
        if (mixed.isMixedLanguage) surfaceTraits.push('mixed-language');
        if (dialect.hasDialect) surfaceTraits.push('dialect');
        if (speech.hasSpeechErrors) surfaceTraits.push('speech-error');
        if (rawMeta.emojis.length > 0) surfaceTraits.push('emoji-or-symbol');
        if (slang.isSarcastic) surfaceTraits.push('sarcasm');
        if (typo.homophones.length > 0) surfaceTraits.push('homophone');
        if (rawMeta.hasPastedArtifacts) surfaceTraits.push('pasted-artifacts');
        if (rawMeta.hasAbnormalUnderscore || rawMeta.hasAbnormalPunctSpacing) surfaceTraits.push('spacing-or-underscore-noise');

        return {
            raw: rawMeta.trimmed,
            rawMeta,
            normalized,
            adaptedText: dialect.text,
            preservedText: normalized.preservedText,
            inputEnvelope: InputIntegrityGuard.create(rawMeta.raw, normalized.preservedText, dialect.text),
            abbreviations: { detected: abbrev.detected, ambiguous: abbrev.ambiguous },
            slangAndTeencode: {
                hasTeencode: slang.hasTeencode,
                hasSlang: slang.hasSlang,
                teencodeHits: slang.teencodeHits,
                slangHits: slang.slangHits,
                ambiguous: slang.ambiguous,
                isSarcastic: slang.isSarcastic,
                sarcasmReason: slang.sarcasmReason
            },
            typos: {
                hasTypos: typo.hasTypos,
                corrections: typo.corrections,
                homophones: typo.homophones
            },
            speechErrors: {
                hasSpeechErrors: speech.hasSpeechErrors,
                speechFixes: speech.speechFixes
            },
            mixedLanguage: {
                isMixedLanguage: mixed.isMixedLanguage,
                foreignTokens: mixed.foreignTokens
            },
            dialects: {
                hasDialect: dialect.hasDialect,
                detectedDialects: dialect.detectedDialects,
                preservedOriginalIntent: dialect.preservedOriginalIntent
            },
            surfaceTraits
        };
    }
};
