/**
 * ==========================================================
 * NGỌC THANH — INPUT UNDERSTANDING & LANGUAGE ADAPTATION LAYER
 * Vị trí: js/ai/input-understanding.js
 * Version: 0.0.0
 * ==========================================================
 * Kiến trúc 2 trục (Trục biểu đạt + Trục ngữ nghĩa) với 15 thành phần:
 *   [Trục biểu đạt — LanguageAdaptation]
 *     1. RawInputKeeper
 *     2. VietnameseNormalizer
 *     3. AbbreviationDictionary
 *     4. SlangAndTeencodeDetector
 *     5. TypoCorrection
 *     6. SpeechErrorHandler
 *     7. MixedLanguageParser
 *     8. DialectRecognition
 *   [Trục ngữ nghĩa — InputUnderstanding]
 *     9. EntityAndReferenceResolver (gồm EntityExtractorStage & ReferenceResolver)
 *    10. ContextReconstruction (gồm DialogueStateTracker & tái tạo câu chia nhiều tin)
 *    11. CorrectionDetector (hỗ trợ đính chính toàn câu & tự sửa ngay trong câu)
 *    12. AmbiguityDetector
 *    13. IntentClassifier (đa tín hiệu)
 *    14. ConfidenceCalibrator
 *    15. InputAudit (+ RouteSelector)
 * ==========================================================
 */

import { normalizeRouteText } from '../utils.js';
import { EntityExtractor } from './nlp/entity-extractor.js';
import { MemoryEngine } from './memory-engine.js';
import {
    RawInputKeeper,
    VietnameseNormalizer,
    AbbreviationDictionary,
    SlangAndTeencodeDetector,
    TypoCorrection,
    SpeechErrorHandler,
    MixedLanguageParser,
    DialectRecognition,
    LanguageAdaptation
} from './language-adaptation.js';

export {
    RawInputKeeper,
    VietnameseNormalizer,
    AbbreviationDictionary,
    SlangAndTeencodeDetector,
    TypoCorrection,
    SpeechErrorHandler,
    MixedLanguageParser,
    DialectRecognition,
    LanguageAdaptation
};

// Lexicon dự phòng khi DataHub chưa nạp đầy đủ chỉ mục
const FALLBACK_LEXICON = Object.freeze({
    authors: [
        { id: 'tac-gia-nguyen-du', name: 'Nguyễn Du', norm: 'nguyen du', gender: 'male' },
        { id: 'tac-gia-nguyen-trai', name: 'Nguyễn Trãi', norm: 'nguyen trai', gender: 'male' },
        { id: 'tac-gia-nam-cao', name: 'Nam Cao', norm: 'nam cao', gender: 'male' },
        { id: 'tac-gia-xuan-dieu', name: 'Xuân Diệu', norm: 'xuan dieu', gender: 'male' },
        { id: 'tac-gia-huy-can', name: 'Huy Cận', norm: 'huy can', gender: 'male' },
        { id: 'tac-gia-ho-xuan-huong', name: 'Hồ Xuân Hương', norm: 'ho xuan huong', gender: 'female' },
        { id: 'tac-gia-ngo-tat-to', name: 'Ngô Tất Tố', norm: 'ngo tat to', gender: 'male' },
        { id: 'tac-gia-quang-dung', name: 'Quang Dũng', norm: 'quang dung', gender: 'male' },
        { id: 'tac-gia-chinh-huu', name: 'Chính Hữu', norm: 'chinh huu', gender: 'male' },
        { id: 'tac-gia-ho-chi-minh', name: 'Hồ Chí Minh', norm: 'ho chi minh', gender: 'male' },
        { id: 'tac-gia-han-mac-tu', name: 'Hàn Mặc Tử', norm: 'han mac tu', gender: 'male' },
        { id: 'tac-gia-ba-huyen-thanh-quan', name: 'Bà Huyện Thanh Quan', norm: 'ba huyen thanh quan', gender: 'female' },
        { id: 'tac-gia-xuan-quynh', name: 'Xuân Quỳnh', norm: 'xuan quynh', gender: 'female' },
        { id: 'tac-gia-to-huu', name: 'Tố Hữu', norm: 'to huu', gender: 'male' },
        { id: 'tac-gia-kim-lan', name: 'Kim Lân', norm: 'kim lan', gender: 'male' },
        { id: 'tac-gia-nguyen-khoa-diem', name: 'Nguyễn Khoa Điềm', norm: 'nguyen khoa diem', gender: 'male' },
        { id: 'tac-gia-nguyen-tuan', name: 'Nguyễn Tuân', norm: 'nguyen tuan', gender: 'male' },
        { id: 'tac-gia-thach-lam', name: 'Thạch Lam', norm: 'thach lam', gender: 'male' },
        { id: 'tac-gia-vu-trong-phung', name: 'Vũ Trọng Phụng', norm: 'vu trong phung', gender: 'male' }
    ],
    works: [
        { id: 'truyen-kieu', name: 'Truyện Kiều', norm: 'truyen kieu' },
        { id: 'chi-pheo', name: 'Chí Phèo', norm: 'chi pheo' },
        { id: 'tat-den', name: 'Tắt đèn', norm: 'tat den' },
        { id: 'binh-ngo-dai-cao', name: 'Bình Ngô đại cáo', norm: 'binh ngo dai cao' },
        { id: 'dong-chi', name: 'Đồng chí', norm: 'dong chi' },
        { id: 'tay-tien', name: 'Tây Tiến', norm: 'tay tien' },
        { id: 'lao-hac', name: 'Lão Hạc', norm: 'lao hac' },
        { id: 'canh-ngay-he', name: 'Cảnh ngày hè', norm: 'canh ngay he' },
        { id: 'banh-troi-nuoc', name: 'Bánh trôi nước', norm: 'banh troi nuoc' },
        { id: 'trang-giang', name: 'Tràng giang', norm: 'trang giang' },
        { id: 'day-thon-vi-da', name: 'Đây thôn Vĩ Dạ', norm: 'day thon vi da' },
        { id: 'viet-bac', name: 'Việt Bắc', norm: 'viet bac' },
        { id: 'song', name: 'Sóng', norm: 'song' },
        { id: 'vo-nhat', name: 'Vợ nhặt', norm: 'vo nhat' },
        { id: 'so-do', name: 'Số đỏ', norm: 'so do' },
        { id: 'hai-dua-tre', name: 'Hai đứa trẻ', norm: 'hai dua tre' },
        { id: 'trao-duyen', name: 'Trao duyên', norm: 'trao duyen' }
    ],
    characters: [
        { id: 'char-thuy-kieu', name: 'Thúy Kiều', norm: 'thuy kieu' },
        { id: 'char-chi-pheo', name: 'Chí Phèo', norm: 'chi pheo' },
        { id: 'char-thi-no', name: 'Thị Nở', norm: 'thi no' },
        { id: 'char-chi-dau', name: 'Chị Dậu', norm: 'chi dau' },
        { id: 'char-lao-hac', name: 'Lão Hạc', norm: 'lao hac' },
        { id: 'char-xuan-toc-do', name: 'Xuân Tóc Đỏ', norm: 'xuan toc do' }
    ],
    genres: [
        'luc bat', 'song that luc bat', 'that ngon bat cu', 'that ngon tu tuyet',
        'tho duong luat', 'duong luat', 'van hoc dan gian', 'van hoc viet',
        'van hoc trung dai', 'van hoc lang man', 'van hoc hien thuc',
        'truyen ngan', 'truyen tho', 'tho moi', 'tho tu do', 'su thi'
    ],
    eras: [
        'trung dai', 'can dai', 'hien dai', 'truoc cach mang thang tam',
        'nha le', 'nha tran', 'nha ly', 'nha nguyen', 'thoi khang chien'
    ]
});

function hasWord(text, phrase) {
    if (!text || !phrase) return false;
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`).test(text);
}

function hasAnyPhrase(text, phrases) {
    return phrases.some(p => hasWord(text, p));
}

function isAuthorId(id) {
    const val = String(id || '').toLowerCase();
    return val.startsWith('tac-gia') || val.startsWith('author-') || val === 'author';
}

function isCharacterId(id) {
    const val = String(id || '').toLowerCase();
    return val.startsWith('char-') || val.startsWith('nhan-vat');
}

// =====================================================================
// TƯƠNG THÍCH MODULE CŨ: Normalizer (bọc LanguageAdaptation)
// =====================================================================
export const Normalizer = {
    normalize(rawInput, options = {}) {
        const adapted = LanguageAdaptation.adapt(rawInput, options);
        return {
            original: adapted.raw,
            normalized: adapted.adaptedText,
            rawNormalized: adapted.normalized.normalized,
            tokens: adapted.adaptedText ? adapted.adaptedText.split(/\s+/).filter(Boolean) : [],
            hasQuestionMark: adapted.rawMeta.hasQuestionMark,
            hasPunctuationNoise: adapted.rawMeta.hasPunctuationNoise,
            hadElongation: adapted.normalized.hadElongation,
            wasAccentless: adapted.normalized.wasAccentless,
            repeatedWordCount: adapted.normalized.repeatedWordCount,
            adaptation: adapted
        };
    }
};

// =====================================================================
// 9A. ENTITY EXTRACTOR STAGE
// =====================================================================
export const EntityExtractorStage = {
    extract(normText, original = '', options = {}) {
        if (!normText) {
            return { authors: [], works: [], characters: [], genres: [], eras: [], all: [], competingEntities: [] };
        }

        const authors = [];
        const works = [];
        const characters = [];
        const genres = [];
        const eras = [];
        const seenIds = new Set();

        // 1. DataHub EntityExtractor
        const hasOriginalDiacritics = typeof original === 'string' && /[^\x00-\x7F]/u.test(original);
        const originalLower = typeof original === 'string' ? original.toLocaleLowerCase('vi') : '';
        try {
            const dhEntities = EntityExtractor.extract(normText, options);
            for (const ent of dhEntities) {
                if (!ent || !ent.id || seenIds.has(ent.id)) continue;
                const entNorm = normalizeRouteText(ent.name);
                if (hasOriginalDiacritics && entNorm && !entNorm.includes(' ')) {
                    const rawEntLower = String(ent.name || '').trim().toLocaleLowerCase('vi');
                    if (rawEntLower && !new RegExp(`(?:^|[\\s\\p{P}])${rawEntLower.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}(?=$|[\\s\\p{P}])`, 'u').test(originalLower)) {
                        continue;
                    }
                }
                seenIds.add(ent.id);
                if (ent.group === 'ky-tai' || isAuthorId(ent.id)) {
                    authors.push({ ...ent, type: 'author', source: 'datahub' });
                } else if (ent.group === 'nhan-vat' || isCharacterId(ent.id)) {
                    characters.push({ ...ent, type: 'character', source: 'datahub' });
                } else if (ent.group === 'the-loai') {
                    genres.push({ name: ent.name, norm: entNorm, id: ent.id });
                } else {
                    works.push({ ...ent, type: 'work', source: 'datahub' });
                }
            }
        } catch {
            // Fallback lexicon bên dưới
        }

        // 2. Fallback lexicon
        for (const a of FALLBACK_LEXICON.authors) {
            if (hasWord(normText, a.norm) && !authors.some(x => normalizeRouteText(x.name) === a.norm)) {
                authors.push({ id: a.id, group: 'ky-tai', name: a.name, type: 'author', gender: a.gender, source: 'lexicon' });
            }
        }
        for (const c of FALLBACK_LEXICON.characters) {
            if (hasWord(normText, c.norm)) {
                const isExplicitCharContext = hasAnyPhrase(normText, ['nhan vat', 'tam ly', 'thi no', 'hai nhan vat', 'dai dien cho']);
                const isDualWorkAndCharacter = c.norm === 'chi pheo' || c.norm === 'lao hac';
                if (isExplicitCharContext || !isDualWorkAndCharacter) {
                    if (!characters.some(x => normalizeRouteText(x.name) === c.norm)) {
                        characters.push({ id: c.id, group: 'nhan-vat', name: c.name, type: 'character', source: 'lexicon' });
                    }
                }
            }
        }
        for (const w of FALLBACK_LEXICON.works) {
            // Nếu chỉ là chữ "sóng" đơn lẻ trong từ ghép ("sóng gió") hoặc "số đỏ" không rõ thì vẫn tránh false positive
            const skipWaveFalsePositive = w.norm === 'song' && !hasAnyPhrase(normText, ['bai tho song', 'tac pham song', 'xuan quynh', 'tho song']);
            const skipChiPheoAsWork = w.norm === 'chi pheo' && hasAnyPhrase(normText, ['nhan vat chi pheo', 'tam ly nhan vat chi pheo', 'co nhan vat chi pheo']);
            if (!skipWaveFalsePositive && !skipChiPheoAsWork && hasWord(normText, w.norm) && !works.some(x => normalizeRouteText(x.name) === w.norm)) {
                works.push({ id: w.id, group: 'tinh-hoa', name: w.name, type: 'work', source: 'lexicon' });
            }
        }
        for (const g of FALLBACK_LEXICON.genres) {
            if (hasWord(normText, g) && !genres.some(x => x.norm === g)) {
                genres.push({ name: g, norm: g });
            }
        }
        for (const era of FALLBACK_LEXICON.eras) {
            if (hasWord(normText, era) && !eras.some(x => x.norm === era)) {
                eras.push({ name: era, norm: era });
            }
        }

        const all = [...authors, ...works, ...characters];
        const competingEntities = works.length > 1
            ? works
            : (authors.length > 1 ? authors : (characters.length > 1 ? characters : []));

        return {
            authors,
            works,
            characters,
            genres,
            eras,
            all,
            competingEntities,
            rawHasEntities: all.length > 0 || genres.length > 0 || eras.length > 0,
            originalSnippet: original.slice(0, 120)
        };
    }
};

// =====================================================================
// 10. CONTEXT RECONSTRUCTION & DIALOGUE STATE TRACKER
// =====================================================================
function getMocMemory(options = {}) {
    return options?.mocServices?.memory || MemoryEngine;
}

export const DialogueStateTracker = {
    getState(options = {}) {
        const memory = options.memoryData || getMocMemory(options).getData();
        const history = Array.isArray(memory?.history) ? memory.history : [];
        const lastTurn = history.length > 0 ? history[history.length - 1] : null;
        const entities = Array.isArray(lastTurn?.entities) ? lastTurn.entities : [];

        const authorIds = entities.filter(isAuthorId);
        const characterIds = entities.filter(isCharacterId);
        const workIds = entities.filter(id => !isAuthorId(id) && !isCharacterId(id));

        return {
            hasHistory: history.length > 0,
            turnCount: history.length,
            lastQuery: lastTurn?.query || '',
            lastAnswer: lastTurn?.answer || '',
            lastEntities: entities,
            activeAuthorIds: authorIds,
            activeWorkIds: workIds,
            activeCharacterIds: characterIds
        };
    },

    detectTopicShift(normText, entities, dialogueState) {
        if (!dialogueState.hasHistory) return { shifted: false, reason: '' };
        const explicitShiftCue = /(?:^|\s)(?:the con|con\s+[a-z0-9\s]{2,}|chuyen sang|noi ve|doi sang)(?=\s|$)/.test(normText);

        const newEntity = entities.all[0] || null;
        if (newEntity && !dialogueState.lastEntities.includes(newEntity.id)) {
            return {
                shifted: true,
                reason: explicitShiftCue ? 'explicit-topic-shift-cue' : 'new-entity-introduced',
                shiftedTo: newEntity
            };
        }
        return { shifted: false, reason: '' };
    }
};

export const ContextReconstruction = {
    reconstruct(normText, entities, dialogueState, options = {}) {
        const tokens = normText ? normText.split(/\s+/).filter(Boolean) : [];
        const isSplitDetailContinuation = tokens.length <= 6 && hasAnyPhrase(normText, [
            'tung kho nha', 'tung kho nhe', 'tung kho', 'tung doan', 'tung phan',
            'doan cuoi di', 'doan cuoi', 'kho cuoi', 'kho dau', 'doan dau',
            'phan ket', 'chi tiet hon di', 'ky hon di', 'ngan gon thoi'
        ]);

        if (!dialogueState.hasHistory) {
            return {
                wasReconstructed: false,
                mergedWithPreviousTurn: false,
                isSplitFragment: isSplitDetailContinuation,
                reconstructedQuery: normText,
                inheritedAction: null
            };
        }

        const lastNorm = normalizeRouteText(dialogueState.lastQuery || '');
        const lastAction = hasAnyPhrase(lastNorm, ['phan tich', 'cam nhan', 'binh giang'])
            ? 'phan tich'
            : (hasAnyPhrase(lastNorm, ['tom tat']) ? 'tom tat' : (hasAnyPhrase(lastNorm, ['so sanh']) ? 'so sanh' : null));

        const activeId = dialogueState.activeWorkIds[0] || dialogueState.lastEntities[0] || null;
        const activeMeta = activeId ? (EntityExtractor.resolveEntity(activeId, options) || FALLBACK_LEXICON.works.find(w => w.id === activeId) || FALLBACK_LEXICON.authors.find(a => a.id === activeId)) : null;

        if (isSplitDetailContinuation && !entities.all.length) {
            const parts = [];
            if (lastAction && !hasAnyPhrase(normText, ['phan tich', 'tom tat', 'so sanh'])) parts.push(lastAction);
            parts.push(normText);
            if (activeMeta?.name) parts.push(normalizeRouteText(activeMeta.name));
            return {
                wasReconstructed: true,
                mergedWithPreviousTurn: true,
                isSplitFragment: true,
                reconstructedQuery: parts.join(' ').trim(),
                inheritedAction: lastAction,
                targetEntityId: activeId
            };
        }

        return {
            wasReconstructed: false,
            mergedWithPreviousTurn: false,
            isSplitFragment: false,
            reconstructedQuery: normText,
            inheritedAction: null
        };
    }
};

// =====================================================================
// 11. CORRECTION DETECTOR (TURN-LEVEL + INLINE SELF-CORRECTION)
// =====================================================================
export const CorrectionDetector = {
    detect(normText, original = '') {
        // 1. Tự sửa lời ngay trong một câu ("phân tích Chí Phèo, à không, Lão Hạc")
        const inlineMatch = normText.match(/^(.*?)\s+(?:a khong|nham|a quen|khong y toi la|y toi la|thoi doi sang)\s+(.+)$/);
        if (inlineMatch && inlineMatch[1].trim() && inlineMatch[2].trim()) {
            const cancelledSegment = inlineMatch[1].trim();
            const correctedSegment = inlineMatch[2].trim();
            const leadingVerb = cancelledSegment.match(/^(phan tich|tim|cho toi xem|tom tat|so sanh|gioi thieu|dich)\b/);
            const correctedAlreadyHasVerb = /^(phan tich|tim|cho toi xem|tom tat|so sanh|gioi thieu|dich)\b/.test(correctedSegment);
            const effectiveText = (!correctedAlreadyHasVerb && leadingVerb)
                ? `${leadingVerb[1]} ${correctedSegment}`
                : correctedSegment;

            return {
                detected: true,
                type: 'inline-self-correction',
                isInlineSelfCorrection: true,
                cancelledSegment,
                correctedSegment,
                effectiveText,
                isDirectNegation: false,
                isSelfAborted: false,
                isRefinement: false,
                isRecheckRequest: false
            };
        }

        // 2. Phủ định / sửa câu trả lời trước / bỏ dở
        const isDirectNegation = /^(?:khong dung|khong phai|sai roi|sai|nham roi|nham|khong)$/.test(normText)
            || hasAnyPhrase(normText, [
                'khong dung', 'y toi khong phai vay', 'khong y toi la',
                'lam lai tu dau', 'lam lai', 'noi lai', 'sai roi',
                'khong phai tac pham do', 'khong phai bai do', 'khong phai ong ay',
                'sua lai doan tren', 'sua lai cau tra loi', 'sua lai di'
            ])
            || (hasWord(normText, 'tac pham khac') && hasAnyPhrase(normText, ['khong', 'y toi la', 'nham', 'sai']));

        const isSelfAborted = /(?:a ma thoi|thoi khong hoi nua|quen di|thoi bo di)/.test(normText)
            || (/\.{3}|…/.test(original) && /(?:a ma|thoi)/.test(normText));

        const isRefinement = hasAnyPhrase(normText, [
            'ky hon', 'chi tiet hon', 'noi ro hon', 'giai thich ro hon', 'tiep di', 'con gi nua'
        ]);

        const isRecheckRequest = hasAnyPhrase(normText, [
            'kiem tra lai cau tra loi truoc', 'kiem tra lai', 'xem lai cau tra loi'
        ]);

        return {
            detected: isDirectNegation || isSelfAborted || isRecheckRequest,
            type: isSelfAborted
                ? 'self-abort'
                : (isRecheckRequest ? 'recheck' : (isDirectNegation ? 'correction' : (isRefinement ? 'refinement' : null))),
            isInlineSelfCorrection: false,
            cancelledSegment: null,
            correctedSegment: null,
            effectiveText: normText,
            isDirectNegation,
            isSelfAborted,
            isRefinement,
            isRecheckRequest
        };
    }
};

// =====================================================================
// 9B. REFERENCE RESOLVER (HỢP NHẤT VỚI ENTITY EXTRACTOR -> EntityAndReferenceResolver)
// =====================================================================
export const ReferenceResolver = {
    resolve(normText, entities, dialogueState, contextRecon = null, options = {}) {
        const tokens = normText ? normText.split(/\s+/).filter(Boolean) : [];
        let textWithoutEntityNames = normText || '';
        for (const ent of (entities?.all || [])) {
            const entNorm = normalizeRouteText(ent?.name);
            if (!entNorm) continue;
            textWithoutEntityNames = textWithoutEntityNames.replace(
                new RegExp(`(?:^|\\s)${entNorm.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}(?=\\s|$)`, 'g'),
                ' '
            );
        }
        textWithoutEntityNames = textWithoutEntityNames.replace(/\s+/g, ' ').trim();
        const hasPronoun = /(?:^|\s)(?:ong ay|ba ay|co ay|anh ay|chi ay|ong|ba|cu|thi nhan|no|ho|hai nhan vat|hai tac pham|tac gia nay|tac gia do|tac gia ay|tac pham nay|tac pham do|tac pham ay|tac pham kia|bai tho nay|bai tho do|bai nay|nhan vat nay|nhan vat do|doan van nay|doan tho nay|cau nay|nhan dinh nay|quan diem tren|the tho ay)(?=\s|$)/.test(textWithoutEntityNames);

        const isBareElliptical = /^(?:the\s+|con\s+)?(?:tac gia(?:\s+la\s+ai|\s+cua\s+no|\s+nao)?|the loai(?:\s+gi|\s+nao)?|y nghia(?:\s+la\s+gi)?|the bai nay|bai nay|noi dung chinh)$/.test(normText);
        const isMissingSubjectFragment = tokens.length <= 6 && hasAnyPhrase(normText, [
            'doan cuoi', 'kho cuoi', 'doan dau', 'kho dau', 'tung kho', 'tung doan', 'tung phan'
        ]) && !entities.all.length;

        const isShortElliptical = isBareElliptical || isMissingSubjectFragment || Boolean(contextRecon?.isSplitFragment) || (tokens.length <= 5 && hasAnyPhrase(normText, [
            'con gi nua', 'vi sao', 'tai sao', 'tiep di', 'noi ro hon',
            'con tac pham khac', 'the con', 'nam nao', 'sinh nam nao',
            'bao nhieu cau', 'boi canh sang tac', 'nhan vat chinh', 'ket thuc',
            'y nghia nhan de', 'phan tich ky hon'
        ]));

        const isAuthorWorksFollowUp = /(?:^|\s)(?:(?:da\s+)?(?:viet|sang tac)\s+(?:(?:nhung|cac)\s+)?tac pham\s+(?:nao|gi)|(?:cac|nhung)\s+tac pham\s+(?:nao|gi)|liet ke\s+tac pham)(?=\s|$)/.test(normText);

        const isContextualFollowUpCue = hasAnyPhrase(normText, [
            'sinh nam nao', 'mat nam nao', 'que o dau', 'tac pham noi tieng nhat',
            'viet ve dieu gi', 'nhan vat chinh la ai', 'y nghia nhan de',
            'boi canh sang tac', 'bao nhieu cau tho', 'the tho cua no',
            'su dung the tho ay', 'moi quan he the nao', 'khong the den voi nhau',
            'ket thuc cau chuyen', 'con tac pham khac', 'cho minh biet them',
            'tai sao lai nhu vay', 'phan tich ky hon', 'hai nhan vat',
            'bai nay noi ve', 'y nghia nhan de la gi', 'noi dung chinh',
            'nhan vat nay kho du vay', 'kho du vay'
        ]);

        if (contextRecon?.wasReconstructed && contextRecon.targetEntityId) {
            const reconMeta = EntityExtractor.resolveEntity(contextRecon.targetEntityId, options)
                || { id: contextRecon.targetEntityId, name: contextRecon.targetEntityId };
            return {
                needsContext: true,
                resolved: true,
                referents: [contextRecon.targetEntityId],
                primaryId: contextRecon.targetEntityId,
                primaryEntity: reconMeta,
                referenceType: isAuthorId(contextRecon.targetEntityId) ? 'author' : 'work',
                ambiguous: false,
                missingReferent: false
            };
        }

        const needsContext = hasPronoun || isShortElliptical || isContextualFollowUpCue || isAuthorWorksFollowUp;
        const hasExplicitTopic = entities.all.length > 0 || entities.eras.length > 0 || entities.genres.length > 0;
        if (!needsContext || (hasExplicitTopic && !hasPronoun)) {
            return {
                needsContext: false,
                resolved: false,
                referents: [],
                primaryId: null,
                referenceType: null,
                ambiguous: false,
                missingReferent: false
            };
        }

        if (!dialogueState.hasHistory) {
            return {
                needsContext: true,
                resolved: false,
                referents: [],
                primaryId: null,
                referenceType: null,
                ambiguous: false,
                missingReferent: true
            };
        }

        const wantsSingleWork = hasAnyPhrase(normText, ['tac pham nay', 'tac pham do', 'tac pham kia', 'bai tho nay', 'bai nay']);
        const wantsSingleChar = hasAnyPhrase(normText, ['nhan vat nay', 'nhan vat do']);
        const wantsPlural = hasAnyPhrase(normText, ['ho', 'hai nhan vat', 'hai tac pham']);

        if (!wantsPlural && wantsSingleWork && dialogueState.activeWorkIds.length > 1) {
            return {
                needsContext: true,
                resolved: false,
                referents: dialogueState.activeWorkIds,
                primaryId: null,
                referenceType: 'work',
                ambiguous: true,
                ambiguousCandidates: dialogueState.activeWorkIds,
                missingReferent: false
            };
        }

        if (!wantsPlural && wantsSingleChar && (dialogueState.activeCharacterIds.length > 1 || dialogueState.activeWorkIds.length > 1)) {
            const candidates = dialogueState.activeCharacterIds.length > 1
                ? dialogueState.activeCharacterIds
                : dialogueState.activeWorkIds;
            return {
                needsContext: true,
                resolved: false,
                referents: candidates,
                primaryId: null,
                referenceType: 'character',
                ambiguous: true,
                ambiguousCandidates: candidates,
                missingReferent: false
            };
        }

        const memCtx = getMocMemory(options).resolveContext(normText);
        const authorRefCue = (isAuthorWorksFollowUp
            || /(?:^|\s)(?:ong ay|ba ay|co ay|ong|ba|cu|thi nhan|tac gia|nha tho|nha van|sinh nam|mat nam|que o dau)(?=\s|$)/.test(normText))
            && !hasAnyPhrase(normText, ['tac gia la ai', 'tac gia cua tac pham nay', 'tac pham nay', 'nhan vat', 'y nghia nhan de']);
        const workRefCue = /(?:^|\s)(?:tac pham nay|tac pham do|tac pham ay|bai tho nay|bai nay|the tho cua no|the tho ay|bao nhieu cau|boi canh sang tac|y nghia nhan de|nhan vat chinh|ket thuc cau chuyen|tac gia la ai|tac gia cua tac pham nay|doan cuoi|kho cuoi|tung kho|noi dung chinh)(?=\s|$)/.test(normText);

        // Resolve "còn tác giả?" through the verified authorship edge of the last named work.
        // Do not select an arbitrary author from broad search results.
        let linkedAuthorId = null;
        if (authorRefCue) {
            const dataHub = options?.mocServices?.dataHub;
            try {
                const previousTarget = typeof dataHub?.resolveIdFromQuery === 'function'
                    ? dataHub.resolveIdFromQuery(dialogueState.lastQuery)
                    : null;
                const previousWorkId = previousTarget?.group === 'tinh-hoa'
                    ? previousTarget.id
                    : (dialogueState.activeWorkIds.length === 1 ? dialogueState.activeWorkIds[0] : null);
                const graph = previousWorkId && typeof dataHub?.getGraph === 'function'
                    ? dataHub.getGraph(previousWorkId)
                    : null;
                const candidateAuthorId = graph?.author?.id;
                const authorMeta = typeof candidateAuthorId === 'string'
                    && isAuthorId(candidateAuthorId)
                    && typeof dataHub?.getMetadata === 'function'
                    ? dataHub.getMetadata(candidateAuthorId)
                    : null;
                if (authorMeta?.group === 'ky-tai') linkedAuthorId = candidateAuthorId;
            } catch {
                linkedAuthorId = null;
            }
        }
        let chosenId = linkedAuthorId || memCtx?.targetEntity || null;
        // Explicit entity-type language takes precedence over untyped history.
        // A work question must never inherit an author ID as its referent.
        if (authorRefCue && chosenId && !isAuthorId(chosenId)) chosenId = null;
        if (workRefCue && chosenId && isAuthorId(chosenId)) chosenId = null;
        if (!chosenId) {
            if (authorRefCue) {
                chosenId = dialogueState.activeAuthorIds.length === 1
                    ? dialogueState.activeAuthorIds[0]
                    : null;
            } else if (workRefCue) {
                chosenId = dialogueState.activeWorkIds[0] || null;
            } else if (dialogueState.lastEntities.length) {
                chosenId = dialogueState.lastEntities[0];
            }
        }

        const resolvedMeta = chosenId ? (EntityExtractor.resolveEntity(chosenId, options) || { id: chosenId, name: chosenId }) : null;

        return {
            needsContext: true,
            resolved: Boolean(chosenId),
            referents: wantsPlural ? dialogueState.lastEntities.slice(0, 2) : (chosenId ? [chosenId] : []),
            primaryId: chosenId,
            primaryEntity: resolvedMeta,
            referenceType: chosenId ? (isAuthorId(chosenId) ? 'author' : (isCharacterId(chosenId) ? 'character' : 'work')) : null,
            ambiguous: false,
            missingReferent: !chosenId
        };
    }
};

export const EntityAndReferenceResolver = {
    resolve(effectiveText, original, dialogueState, contextRecon, options = {}) {
        const entities = EntityExtractorStage.extract(effectiveText, original, options);
        const reference = ReferenceResolver.resolve(effectiveText, entities, dialogueState, contextRecon, options);
        return { entities, reference };
    }
};

// =====================================================================
// 12. AMBIGUITY DETECTOR
// =====================================================================
export const AmbiguityDetector = {
    detect(normText, entities, reference, correction, adaptation) {
        const reasons = [];

        // 1. Nhiều thực thể cạnh tranh mà không có hành động so sánh hay tự đính chính
        const distinctEntityNames = new Set(entities.all.map(e => normalizeRouteText(e.name)));
        const hasComparisonCue = hasAnyPhrase(normText, [
            'so sanh', 'giong nhau', 'khac nhau', 'khac gi', 'giong gi',
            'doi chieu', 'tuong dong', 'khac biet', 'dat canh', 'dat canh nhau',
            'hai nhan vat', 'hai tac pham', 'va'
        ]);
        const hasChoicePronoun = hasAnyPhrase(normText, ['hay']) && hasAnyPhrase(normText, ['tac pham do', 'bai do', 'nguoi do', 'tac pham nay']);
        const isAuthorAndOwnWorkPair = distinctEntityNames.size === 2
            && entities.works.length === 1
            && entities.authors.length === 1;
        if (!correction.isInlineSelfCorrection) {
            if (hasChoicePronoun && entities.competingEntities.length >= 2) {
                reasons.push('competing-entities-with-unresolved-pronoun');
            } else if (distinctEntityNames.size >= 2 && !isAuthorAndOwnWorkPair && !hasComparisonCue && !hasAnyPhrase(normText, ['cua', 'trong', 'gioi thieu', 'tim'])) {
                reasons.push('keyword-soup-multiple-entities');
            }
        }

        // 2. Đại từ mơ hồ từ ReferenceResolver
        if (reference.ambiguous) {
            reasons.push('ambiguous-dialogue-reference');
        }

        // 3. Tham chiếu thiếu ngữ cảnh trước đó (chú ý: câu hỏi phân tích rõ kiểu "Phân tích nghệ thuật bài thơ" nếu thiếu đối tượng cũng cần hỏi rõ hoặc gắn cảnh báo)
        if (reference.missingReferent) {
            reasons.push('dangling-reference-no-history');
        }

        // 4. Lặp từ nối vô nghĩa ("của của của") — còn lặp động từ ("phân tích phân tích bài thơ này") đã được VietnameseNormalizer gộp sạch
        if (/cua\s+cua/.test(adaptation.normalized.normalized) || /cua\s+[a-z\s]+\s+cua\s+/.test(normText)) {
            reasons.push('nested-or-repeated-possessive-noise');
        }

        // 5. Viết tắt / teencode mơ hồ chưa thể khẳng định ("k là gì", "chữ z")
        if (adaptation.abbreviations.ambiguous.length > 0 || adaptation.slangAndTeencode.ambiguous.length > 0) {
            reasons.push('ambiguous-shorthand-token');
        }

        // 6. Câu bỏ dở
        if (correction.isSelfAborted) {
            reasons.push('self-aborted-utterance');
        }

        return {
            detected: reasons.length > 0,
            reasons,
            competingEntities: reference.ambiguousCandidates || entities.competingEntities.map(e => e.name || e.id)
        };
    }
};

// =====================================================================
// 13. INTENT CLASSIFIER (MULTI-SIGNAL)
// =====================================================================
export const IntentClassifier = {
    classify(normText, original, entities, reference, correction, ambiguity, adaptation, contextRecon) {
        const signals = [];

        const isConditional = /(?:^|\s)neu\s+[\s\S]+\s+thi(?=\s|$)/.test(normText)
            || hasAnyPhrase(normText, ['neu dung o goc nhin', 'gia su nhu', 'gia su rang'])
            || /\bgiả sử\b/i.test(original);
        const subTasks = [];
        if (hasAnyPhrase(normText, ['tim tac gia', 'ai viet'])) subTasks.push('find-author');
        if (hasAnyPhrase(normText, ['xac dinh the loai', 'the loai'])) subTasks.push('detect-genre');
        if (hasAnyPhrase(normText, ['tom tat'])) subTasks.push('summarize');
        if (hasAnyPhrase(normText, ['phan tich', 'gia tri nghe thuat', 'goc do'])) subTasks.push('analyze');
        if (hasAnyPhrase(normText, ['so sanh'])) subTasks.push('compare');
        if (hasAnyPhrase(normText, ['rut ra nhan xet', 'nhan xet chung', 'ket luan'])) subTasks.push('synthesize');
        if (hasAnyPhrase(normText, ['hai cach giai thich', 'doi lap'])) subTasks.push('multi-perspective');
        const multiTask = subTasks.length >= 2 || hasAnyPhrase(normText, ['goc do lich su xa hoi va tam ly', 'sau do rut ra']);

        // Nhóm 12: Ngoài phạm vi văn học (kiểm tra trên văn bản đã chuẩn hóa dấu để không bỏ sót biểu thức có biến toán học)
        const oodText = normalizeRouteText(normText);
        let outOfDomainSubType = null;
        if (hasAnyPhrase(oodText, ['phuong trinh', 'toan hoc', 'dao ham', 'tich phan', 'hinh hoc'])) outOfDomainSubType = 'MATH';
        else if (hasAnyPhrase(oodText, ['newton', 'vat ly', 'khuc xa anh sang', 'nuoc soi', 'ap suat', 'nguyen tu', 'phan tu', 'hoa hoc'])) outOfDomainSubType = 'SCIENCE';
        else if (hasAnyPhrase(oodText, ['thoi tiet', 'nhiet do hom nay', 'mua hay nang'])) outOfDomainSubType = 'WEATHER';
        else if (hasAnyPhrase(oodText, ['ke hoach hoc tap', 'lich hoc'])) outOfDomainSubType = 'STUDY_PLAN';
        else if (hasAnyPhrase(oodText, ['quicksort', 'python', 'javascript', 'lap trinh', 'code thuat toan'])) outOfDomainSubType = 'PROGRAMMING';
        else if (hasAnyPhrase(oodText, ['gia vang', 'chung khoan', 'bitcoin', 'ty gia ngoai te'])) outOfDomainSubType = 'FINANCE';
        else if (hasAnyPhrase(oodText, ['dich cau nay sang tieng anh']) && !entities.all.length) outOfDomainSubType = 'GENERAL_TRANSLATION';

        if (outOfDomainSubType) {
            signals.push(`out-of-domain:${outOfDomainSubType}`);
            return {
                intent: 'OUT_OF_DOMAIN',
                subType: outOfDomainSubType,
                legacyIntent: 'search',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 13 / 18: Sửa lời toàn câu hoặc bỏ dở (Lưu ý: inline self-correction đi tiếp với vế đã sửa!)
        if (correction.detected && !correction.isInlineSelfCorrection && correction.type !== 'recheck') {
            signals.push(`correction:${correction.type}`);
            return {
                intent: 'CORRECTION',
                subType: correction.type,
                legacyIntent: 'search',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Chữ viết tắt/ký hiệu mơ hồ không rõ ("k hiểu k là gì") -> yêu cầu làm rõ thay vì đoán
        if (ambiguity.reasons.includes('ambiguous-shorthand-token') && !entities.all.length) {
            signals.push('ambiguous-shorthand-clarification');
            return {
                intent: 'AMBIGUOUS_QUERY',
                subType: 'shorthand-ambiguity',
                legacyIntent: 'search',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 15: Kiểm chứng nguồn & giới hạn tri thức
        const isVerification = correction.isRecheckRequest || hasAnyPhrase(normText, [
            'co that khong', 'nguon nao xac nhan', 'ban co chac khong', 'co chac khong',
            'neu khong co du lieu', 'su kien', 'suy luan', 'bang chung truc tiep',
            'tu suy doan', 'hai nguon mau thuan', 'khong ton tai khong',
            'kiem tra lai cau tra loi truoc'
        ]);
        if (isVerification) {
            signals.push('source-verification-signal');
            return {
                intent: 'SOURCE_VERIFICATION',
                subType: 'epistemic-check',
                legacyIntent: 'factoid',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 1: Chào hỏi & giao tiếp xã hội
        const isGreeting = /^(?:xin chao|chao|hello|hi|alo|e|tam biet|hen gap lai|cam on|khong co gi)\b/.test(normText)
            || hasAnyPhrase(normText, [
                'ban khoe khong', 'hom nay the nao', 'rat vui duoc gap ban',
                'ban dang lam gi vay', 'co the noi chuyen voi toi', 'nghe toi noi khong',
                'chao buoi sang', 'toi quay lai roi day', 'co ai o do khong',
                'tam biet', 'hen gap lai', 'cam on nhe', 'khong co gi dau'
            ]);
        if (isGreeting && !entities.all.length && !hasAnyPhrase(normText, ['phan tich', 'tom tat', 'tac gia'])) {
            signals.push('social-dialogue');
            return {
                intent: 'GREETING',
                subType: hasAnyPhrase(normText, ['cam on']) ? 'thanks' : (hasAnyPhrase(normText, ['tam biet', 'hen gap']) ? 'farewell' : 'greeting'),
                legacyIntent: 'greeting',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 20 & 11: Mỉa mai / Lúng túng ("hay quá ha, đọc chẳng hiểu gì", "ko hiểu bài này nói j")
        const isSarcasticConfusion = adaptation.slangAndTeencode.isSarcastic;
        const isHelpRequest = isSarcasticConfusion || hasAnyPhrase(normText, [
            'toi khong hieu', 'khong hieu bai nay', 'khong hieu gi', 'chang hieu gi',
            'muon tim hieu sau hon', 'bi y tuong viet van'
        ]);
        if (isHelpRequest && !hasAnyPhrase(normText, ['phan tich', 'tom tat'])) {
            signals.push(isSarcasticConfusion ? 'sarcastic-confusion-help' : 'personal-help-request');
            return {
                intent: 'HELP_REQUEST',
                subType: isSarcasticConfusion ? 'sarcasm-clarify' : 'guidance',
                legacyIntent: 'recommend',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        const isPersonalShare = hasAnyPhrase(normText, [
            'toi rat thich', 'khien toi buon', 'toi thay cach phan tich',
            'toi nghi nhan vat nay', 'ban co dong y voi toi khong'
        ]);
        if (isPersonalShare) {
            signals.push('personal-emotional-share');
            return {
                intent: 'EMOTIONAL_SHARE',
                subType: 'reflection',
                legacyIntent: 'search',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 9: Sáng tác mới
        const isHistoricalCompositionContext = hasAnyPhrase(normText, ['boi canh sang tac', 'hoan canh sang tac', 'nam sang tac', 'duoc sang tac']);
        const isCreativeWriting = !isHistoricalCompositionContext && (
            hasAnyPhrase(normText, ['tao mot nhan vat', 'thu viet mot bai tho', 'viet mot truyen ngan', 'viet mot bai tho', 'viet mot doan van', 'viet mot doan doi thoai'])
            || /^(?:viet|sang tac)\s+(?:mot\s+)?(?:bai tho|truyen ngan|doan van|cau doi|nhan vat)/.test(normText)
            || (hasWord(normText, 'sang tac') && hasAnyPhrase(normText, ['bai tho', 'cau doi', 'truyen ngan', 'doan van', 'tho luc bat']))
        ) && !entities.works.length;
        if (isCreativeWriting) {
            signals.push('creative-writing');
            return {
                intent: 'CREATIVE_WRITING',
                subType: 'compose',
                legacyIntent: 'creative',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 8: Tác vụ thực thi cụ thể (tóm tắt, lập dàn ý, chuyển văn phong, rút gọn...)
        const taskMap = [
            ['outline', ['lap dan y', 'dan y nghi luan']],
            ['rewrite_style', ['chuyen doan van', 'van phong hoc thuat']],
            ['condense', ['rut gon doan van']],
            ['expand', ['mo rong luan diem']],
            ['rewrite_ending', ['viet lai doan ket']],
            ['list_arguments', ['liet ke luan cu']],
            ['comparison_table', ['lap bang so sanh']],
            ['extract_entities', ['trich xuat ten tac gia']],
            ['draft_essay', ['viet mot bai phan tich']],
            ['summarize', ['tom tat']]
        ];
        for (const [taskSubType, phrases] of taskMap) {
            if (hasAnyPhrase(normText, phrases) && !multiTask) {
                signals.push(`task:${taskSubType}`);
                return {
                    intent: 'TASK_EXECUTION',
                    subType: taskSubType,
                    legacyIntent: taskSubType === 'summarize' ? 'factoid' : 'analyze',
                    signals,
                    isConditional,
                    multiTask,
                    subTasks
                };
            }
        }

        // Nhóm 5: Thi pháp & hình thức thơ
        const isPoetics = hasAnyPhrase(normText, [
            'the tho gi', 'thuoc the tho', 'luat bang trac', 'gieo van', 'nhip tho',
            'tho luc bat khong', 'niem luat', 'that ngon bat cu', 'phep doi',
            'bien phap tu tu', 'cau truc hinh anh va bieu tuong', 'diep ngu',
            'thuoc the loai gi'
        ]);
        if (isPoetics && !hasAnyPhrase(normText, ['duoc sang tac bang the tho nao', 'co bao nhieu the tho'])) {
            signals.push('poetics-form-check');
            return {
                intent: 'POETICS_ANALYSIS',
                subType: 'prosody-poetics',
                legacyIntent: 'analyze',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 10 & 14: So sánh & phản biện
        const isComparisonOrArgument = hasAnyPhrase(normText, [
            'so sanh', 'khac gi', 'giong gi', 'doi chieu', 'tuong dong', 'khac biet',
            'dat canh', 'dat canh nhau', 'diem gi giong nhau', 'uu diem va han che', 'co phai moi',
            'phan bien nhan dinh', 'bang chung ung ho', 'cach hieu nao khac',
            'goc nhin nguoc lai', 'bac bo', 'hai cach giai thich doi lap'
        ]) || isConditional;
        if (isComparisonOrArgument) {
            signals.push('comparison-or-argument');
            return {
                intent: 'COMPARISON_ARGUMENT',
                subType: isConditional ? 'counterfactual' : 'dialectic',
                legacyIntent: 'compare',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 17 / 22 / 6: Câu hỏi liên tiếp, chia nhiều tin nhắn, thiếu chủ ngữ/đối tượng
        const isExplicitAnalysisWithObject = hasAnyPhrase(normText, [
            'phan tich hinh tuong', 'phan tich tam ly', 'phan tich tac pham',
            'phan tich cau truc', 'phan tich bieu tuong', 'phan tich nghe thuat',
            'phan tich bai tho'
        ]) || (hasAnyPhrase(normText, ['phan tich']) && hasAnyPhrase(normText, ['bai tho nay', 'tac pham nay']));

        if (contextRecon?.wasReconstructed) {
            signals.push('context-split-message-reconstructed');
            const isAnalyzeContinuation = contextRecon.inheritedAction === 'phan tich'
                || hasAnyPhrase(normText, ['phan tich', 'tung kho', 'doan cuoi', 'kho cuoi']);
            return {
                intent: 'CONTEXT_FOLLOWUP',
                subType: 'split-message-continuation',
                legacyIntent: isAnalyzeContinuation ? 'analyze' : 'factoid',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        if ((reference.needsContext || contextRecon?.isSplitFragment) && !entities.all.length && !isExplicitAnalysisWithObject) {
            signals.push(reference.resolved ? 'context-followup-resolved' : 'context-followup-unresolved');
            const wantsAnalyze = hasAnyPhrase(normText, ['phan tich', 'doan cuoi', 'kho cuoi', 'tung kho', 'kho du vay'])
                || contextRecon?.inheritedAction === 'phan tich';
            return {
                intent: 'CONTEXT_FOLLOWUP',
                subType: contextRecon?.isSplitFragment ? 'split-message-continuation' : (reference.referenceType || 'elliptical'),
                legacyIntent: wantsAnalyze ? 'analyze' : 'factoid',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 4: Phân tích văn học chuyên sâu (kể cả khi viết tắt/slang/emoji/trộn Việt–Anh)
        const isDeepAnalysis = hasAnyPhrase(normText, [
            'phan tich', 'gia tri hien thuc', 'nghe thuat xay dung',
            'cau truc tu su', 'noi dung va hinh thuc', 'bieu tuong thien nhien',
            'y nghia dac biet', 'van dong tam ly', 'danh gia', 'binh giang', 'cam nhan',
            'nghe thuat bai tho'
        ]) || multiTask || (adaptation.slangAndTeencode.hasSlang && hasAnyPhrase(normText, ['y nghia', 'sau sac']));
        if (isDeepAnalysis) {
            signals.push(correction.isInlineSelfCorrection ? 'deep-literary-analysis-after-self-correction' : 'deep-literary-analysis');
            return {
                intent: 'LITERARY_ANALYSIS',
                subType: multiTask ? 'multi-task' : 'analysis',
                legacyIntent: 'analyze',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 3: Tra cứu danh sách / thực thể
        const isConceptualDistinction = hasAnyPhrase(normText, ['phan biet']);
        const isCatalogSearch = !isConceptualDistinction && (hasAnyPhrase(normText, [
            'cac tac pham cua', 'nhung bai tho noi tieng cua', 'tac pham nao cua',
            'co nhung tac pham nao cua', 'danh sach', 'tim tac pham', 'tim nhung tac pham',
            'tac pham nao viet ve', 'cho toi xem', 'nha tho nu viet nam', 'thuoc van hoc dan gian'
        ]) || /^(?:tim|cho toi xem)\s+/.test(normText));
        if (isCatalogSearch) {
            signals.push('catalog-lookup');
            return {
                intent: 'CATALOG_SEARCH',
                subType: 'catalog',
                legacyIntent: hasAnyPhrase(normText, ['cua']) ? 'list-author-works' : 'search',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        // Nhóm 2: Kiến thức & sự kiện / giải thích
        const isFactoidQuestion = hasAnyPhrase(normText, [
            'la ai', 'la gi', 'sinh nam nao', 'mat nam nao', 'ra doi khi nao',
            'ai la tac gia', 'ai viet', 'the tho nao', 'dac diem gi',
            'boi canh nao', 'tai sao', 'vi sao', 'co bao nhieu', 'phan biet',
            'noi ve dieu gi', 'noi ve gi', 'noi gi', 'cua ai', 'giai thich', 'noi dung chinh'
        ]) || (entities.all.length >= 1 && hasAnyPhrase(normText, ['gioi thieu', 'nam nao', 'tac gia']));

        if (isFactoidQuestion) {
            signals.push('factoid-knowledge');
            return {
                intent: 'FACTOID',
                subType: hasAnyPhrase(normText, ['tai sao', 'vi sao', 'dac diem', 'phan biet']) ? 'conceptual' : 'factual',
                legacyIntent: 'factoid',
                signals,
                isConditional,
                multiTask,
                subTasks
            };
        }

        signals.push('default-catalog');
        return {
            intent: 'CATALOG_SEARCH',
            subType: 'entity-lookup',
            legacyIntent: 'search',
            signals,
            isConditional,
            multiTask,
            subTasks
        };
    }
};

function hasAnyWordOrPhraseMissingObject(normText, entities) {
    if (entities.all.length > 0) return false;
    return hasAnyPhrase(normText, ['bai tho nay', 'tac pham nay', 'doan cuoi', 'kho cuoi']);
}

// =====================================================================
// ROUTE & CAPABILITY TARGET SELECTOR
// =====================================================================
export const RouteSelector = {
    select(classification, reference, ambiguity, entities = { all: [] }) {
        let route;
        if (ambiguity.detected && (
            ambiguity.reasons.includes('ambiguous-dialogue-reference')
            || ambiguity.reasons.includes('competing-entities-with-unresolved-pronoun')
            || ambiguity.reasons.includes('keyword-soup-multiple-entities')
            || ambiguity.reasons.includes('ambiguous-shorthand-token')
            || ambiguity.reasons.includes('self-aborted-utterance')
        )) {
            route = 'Clarification';
        } else {
            switch (classification.intent) {
                case 'GREETING':
                case 'EMOTIONAL_SHARE':
                case 'HELP_REQUEST':
                    route = 'Dialogue';
                    break;
                case 'OUT_OF_DOMAIN':
                    route = 'Out-of-domain';
                    break;
                case 'CORRECTION':
                    route = 'Context update';
                    break;
                case 'SOURCE_VERIFICATION':
                    route = 'Evidence';
                    break;
                case 'CREATIVE_WRITING':
                    route = 'Literary';
                    break;
                case 'TASK_EXECUTION':
                    if (classification.subType === 'summarize') route = 'Knowledge/RAG';
                    else if (['draft_essay', 'comparison_table'].includes(classification.subType)) route = 'Expert';
                    else route = 'Literary';
                    break;
                case 'POETICS_ANALYSIS':
                case 'LITERARY_ANALYSIS':
                case 'COMPARISON_ARGUMENT':
                    route = 'Expert';
                    break;
                case 'CATALOG_SEARCH':
                    route = 'Catalog';
                    break;
                case 'CONTEXT_FOLLOWUP':
                    if (reference.missingReferent) route = 'Clarification';
                    else route = classification.legacyIntent === 'analyze' ? 'Memory + Expert' : 'Memory + RAG';
                    break;
                case 'AMBIGUOUS_QUERY':
                    route = 'Clarification';
                    break;
                case 'FACTOID':
                default:
                    route = 'Knowledge/RAG';
                    break;
            }
        }

        const capabilityTarget = this.selectCapabilityTarget(route, classification, entities);
        return { route, capabilityTarget, agentTarget: capabilityTarget };
    },

    selectCapabilityTarget(route, classification, entities) {
        if (route === 'Clarification') return 'clarification-dialogue';
        if (route === 'Out-of-domain') return 'out-of-domain-guard';
        if (route === 'Context update') return 'memory';
        if (route === 'Evidence') return 'verification';
        if (route === 'Dialogue') return 'dialogue';

        if (classification.intent === 'CREATIVE_WRITING') return 'creative-boundary';
        if (classification.intent === 'POETICS_ANALYSIS') return 'poetics';
        if (classification.intent === 'COMPARISON_ARGUMENT') return 'comparison';
        if (classification.intent === 'LITERARY_ANALYSIS') return 'analysis';
        if (classification.intent === 'TASK_EXECUTION') {
            if (classification.subType === 'summarize') return 'literature';
            if (classification.subType === 'comparison_table') return 'comparison';
            return 'analysis';
        }
        if (classification.intent === 'CATALOG_SEARCH') {
            if (entities?.eras?.length) return 'history';
            if (entities?.authors?.length && !entities?.works?.length) return 'knowledge';
            return 'literature';
        }
        if (classification.intent === 'CONTEXT_FOLLOWUP') {
            return route === 'Memory + Expert' ? 'analysis' : 'literature';
        }
        if (entities?.characters?.length && !entities?.works?.length) return 'character';
        return 'literature';
    },

    // Compatibility alias: selected targets are Mộc-owned capabilities,
    // never autonomous Agents or secondary decision-makers.
    selectAgentTarget(route, classification, entities) {
        return this.selectCapabilityTarget(route, classification, entities);
    }
};

// =====================================================================
// 14. CONFIDENCE CALIBRATOR
// =====================================================================
export const ConfidenceCalibrator = {
    calibrate(adaptation, classification, entities, reference, ambiguity, correction) {
        let score = 0.90;
        const adjustments = [];

        if (adaptation.normalized.wasAccentless) {
            score -= 0.04;
            adjustments.push('accentless-input:-0.04');
        }
        if (adaptation.normalized.hadElongation || adaptation.rawMeta.hasPunctuationNoise) {
            score -= 0.04;
            adjustments.push('surface-noise:-0.04');
        }
        if (adaptation.typos.hasTypos || adaptation.speechErrors.hasSpeechErrors) {
            score -= 0.05;
            adjustments.push('recovered-typo-or-asr:-0.05');
        }
        if (adaptation.typos.homophones.length > 0) {
            score -= 0.06;
            adjustments.push('homophone-candidate:-0.06');
        }
        if (adaptation.slangAndTeencode.isSarcastic) {
            score -= 0.06;
            adjustments.push('sarcasm-inversion:-0.06');
        }
        if (correction.isInlineSelfCorrection) {
            score -= 0.03;
            adjustments.push('inline-self-correction:-0.03');
        }
        if (ambiguity.detected) {
            score -= 0.35;
            adjustments.push(`ambiguity(${ambiguity.reasons.join(',')}):-0.35`);
        }
        if (reference.needsContext && !reference.resolved) {
            score -= 0.28;
            adjustments.push('unresolved-reference:-0.28');
        }
        if (classification.multiTask) {
            score -= 0.05;
            adjustments.push('multi-task:-0.05');
        }
        if (entities.all.length === 1 && !ambiguity.detected) {
            score += 0.05;
            adjustments.push('clear-single-entity:+0.05');
        }

        const clamped = Math.max(0.15, Math.min(0.98, Number(score.toFixed(2))));
        const level = clamped >= 0.78 ? 'high' : (clamped >= 0.5 ? 'medium' : 'low');
        return { score: clamped, level, adjustments };
    }
};

// =====================================================================
// 15. INPUT AUDIT (HAI TRỤC ĐỘC LẬP: NGỮ NGHĨA + BIỂU ĐẠT)
// =====================================================================
export const InputAudit = {
    build(rawInput, adaptation, contextRecon, entities, dialogueState, correction, reference, ambiguity, classification, routeInfo, confidence) {
        const semanticAxis = {
            intent: classification.intent,
            subType: classification.subType,
            entities: entities.all.map(e => ({ id: e.id, name: e.name, type: e.type })),
            eras: entities.eras.map(e => e.name),
            genres: entities.genres.map(g => g.name),
            reference: {
                needsContext: reference.needsContext,
                resolved: reference.resolved,
                primaryId: reference.primaryId,
                referenceType: reference.referenceType,
                ambiguous: reference.ambiguous
            },
            reconstructedQuery: contextRecon.reconstructedQuery,
            mergedWithPreviousTurn: contextRecon.mergedWithPreviousTurn,
            route: routeInfo.route,
            capabilityTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            agentTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            ambiguity: {
                detected: ambiguity.detected,
                reasons: ambiguity.reasons,
                competingEntities: ambiguity.competingEntities
            },
            correction: {
                detected: correction.detected,
                type: correction.type,
                isInlineSelfCorrection: correction.isInlineSelfCorrection,
                cancelledSegment: correction.cancelledSegment,
                correctedSegment: correction.correctedSegment
            }
        };

        const expressionAxis = {
            rawInput,
            adaptedText: adaptation.adaptedText,
            surfaceTraits: adaptation.surfaceTraits,
            wasAccentless: adaptation.normalized.wasAccentless,
            hadElongation: adaptation.normalized.hadElongation,
            hasIrregularCasing: adaptation.rawMeta.hasIrregularCasing,
            missingPunctuationRunOn: adaptation.normalized.missingPunctuationRunOn,
            hasPastedArtifacts: adaptation.rawMeta.hasPastedArtifacts,
            emojis: adaptation.rawMeta.emojis,
            abbreviations: adaptation.abbreviations,
            slangAndTeencode: {
                hasTeencode: adaptation.slangAndTeencode.hasTeencode,
                hasSlang: adaptation.slangAndTeencode.hasSlang,
                isSarcastic: adaptation.slangAndTeencode.isSarcastic,
                teencodeHits: adaptation.slangAndTeencode.teencodeHits,
                slangHits: adaptation.slangAndTeencode.slangHits
            },
            typos: adaptation.typos,
            speechErrors: adaptation.speechErrors,
            mixedLanguage: adaptation.mixedLanguage,
            dialects: adaptation.dialects
        };

        return {
            rawInput,
            normalized: adaptation.adaptedText,
            intent: classification.intent,
            subType: classification.subType,
            route: routeInfo.route,
            capabilityTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            agentTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            confidence: confidence.score,
            confidenceLevel: confidence.level,
            entities: semanticAxis.entities,
            reference: semanticAxis.reference,
            ambiguity: semanticAxis.ambiguity,
            correction: semanticAxis.correction,
            topicShift: dialogueState.topicShift,
            multiTask: classification.multiTask,
            subTasks: classification.subTasks,
            isConditional: classification.isConditional,
            semanticAxis,
            expressionAxis,
            reasons: [...classification.signals, ...confidence.adjustments]
        };
    }
};

// =====================================================================
// PUBLIC FACADE: InputUnderstanding
// =====================================================================
export const InputUnderstanding = {
    version: '0.0.0',

    analyze(rawInput, options = {}) {
        const adaptation = LanguageAdaptation.adapt(rawInput, options);
        const baseState = DialogueStateTracker.getState(options);

        if (!adaptation.raw || !adaptation.adaptedText) {
            return {
                raw: adaptation.raw,
                normalized: '',
                adaptedText: '',
                preservedText: '',
                inputEnvelope: adaptation.inputEnvelope,
                intent: 'EMPTY',
                legacyIntent: 'search',
                route: 'Dialogue',
                capabilityTarget: 'dialogue',
            agentTarget: 'dialogue',
                entities: { authors: [], works: [], characters: [], genres: [], eras: [], all: [], competingEntities: [] },
                reference: { needsContext: false, resolved: false, primaryId: null, ambiguous: false, missingReferent: false },
                dialogueState: baseState,
                contextReconstruction: { wasReconstructed: false, mergedWithPreviousTurn: false, isSplitFragment: false, reconstructedQuery: '' },
                ambiguity: { detected: false, reasons: [], competingEntities: [] },
                correction: { detected: false, type: null, isInlineSelfCorrection: false },
                adaptation,
                confidence: { score: 0, level: 'low', adjustments: [] },
                semanticAxis: { intent: 'EMPTY', route: 'Dialogue', capabilityTarget: 'dialogue', agentTarget: 'dialogue', entities: [] },
                expressionAxis: { rawInput: adaptation.raw, surfaceTraits: [] },
                audit: { rawInput: adaptation.raw, intent: 'EMPTY', route: 'Dialogue', confidence: 0, reasons: ['empty-input'] }
            };
        }

        // Bước 1: Kiểm tra đính chính ngay trong câu trước khi trích xuất thực thể
        const correction = CorrectionDetector.detect(adaptation.adaptedText, adaptation.raw);
        const effectiveText = correction.effectiveText || adaptation.adaptedText;

        // Bước 2: Trích xuất thực thể & kiểm tra tái tạo ngữ cảnh chia nhiều tin nhắn
        const preEntities = EntityExtractorStage.extract(effectiveText, adaptation.raw, options);
        const contextReconstruction = ContextReconstruction.reconstruct(effectiveText, preEntities, baseState, options);
        const analysisText = contextReconstruction.wasReconstructed
            ? contextReconstruction.reconstructedQuery
            : effectiveText;

        const { entities, reference } = EntityAndReferenceResolver.resolve(
            analysisText,
            adaptation.raw,
            baseState,
            contextReconstruction,
            options
        );

        const topicShift = DialogueStateTracker.detectTopicShift(analysisText, entities, baseState);
        const dialogueState = { ...baseState, topicShift };

        const ambiguity = AmbiguityDetector.detect(analysisText, entities, reference, correction, adaptation);
        const classification = IntentClassifier.classify(
            analysisText,
            adaptation.raw,
            entities,
            reference,
            correction,
            ambiguity,
            adaptation,
            contextReconstruction
        );
        const routeInfo = RouteSelector.select(classification, reference, ambiguity, entities);
        const confidence = ConfidenceCalibrator.calibrate(adaptation, classification, entities, reference, ambiguity, correction);
        const audit = InputAudit.build(
            adaptation.raw,
            adaptation,
            contextReconstruction,
            entities,
            dialogueState,
            correction,
            reference,
            ambiguity,
            classification,
            routeInfo,
            confidence
        );

        return {
            raw: adaptation.raw,
            normalized: adaptation.adaptedText,
            adaptedText: adaptation.adaptedText,
            preservedText: adaptation.preservedText,
            inputEnvelope: adaptation.inputEnvelope,
            normalization: {
                original: adaptation.raw,
                normalized: adaptation.adaptedText,
                rawNormalized: adaptation.normalized.normalized,
                tokens: adaptation.adaptedText ? adaptation.adaptedText.split(/\s+/).filter(Boolean) : [],
                hasQuestionMark: adaptation.rawMeta.hasQuestionMark,
                hasPunctuationNoise: adaptation.rawMeta.hasPunctuationNoise,
                hadElongation: adaptation.normalized.hadElongation,
                wasAccentless: adaptation.normalized.wasAccentless,
                repeatedWordCount: adaptation.normalized.repeatedWordCount
            },
            adaptation,
            contextReconstruction,
            intent: classification.intent,
            subType: classification.subType,
            legacyIntent: classification.legacyIntent,
            multiTask: classification.multiTask,
            subTasks: classification.subTasks,
            isConditional: classification.isConditional,
            entities,
            reference,
            dialogueState,
            ambiguity,
            correction,
            route: routeInfo.route,
            capabilityTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            agentTarget: routeInfo.capabilityTarget || routeInfo.agentTarget,
            confidence,
            semanticAxis: audit.semanticAxis,
            expressionAxis: audit.expressionAxis,
            audit
        };
    }
};
