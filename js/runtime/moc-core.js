import { normalizeRouteText, stripHtml } from '../utils.js';
import { LiteraryEngine } from '../ai/literary-engine.js';
import { CapabilityEngine, SkillEngine } from '../ai/skills-engine.js';
import { InputUnderstanding } from '../ai/input-understanding.js';
import { formatWorkAttribution, isRecommendationWork, isVerifiedSingleAuthorAttribution } from '../ai/work-policy.js';

export const MOC_CORE_VERSION = '0.0.0';
const MAX_RECORDS = 5;

const LITERARY_TERMS = Object.freeze({
    poetics: ['thi phap','but phap','uoc le tuong trung','ta canh ngu tinh','cham pha','dien co','dien tich','an du','hoan du','nhan hoa','diep tu','diep ngu','doi ngu','dao ngu','doc thoai noi tam','ngoa du','thi trung huu hoa','thi trung huu nhac','van dieu','thanh dieu','bang trac','nhip dieu','ngat nhip','the tho','niem luat'],
    genres: ['tho luc bat','song that luc bat','that ngon bat cu','that ngon tu tuyet','tho tu do','tho moi','ngam khuc','truyen tho','van te','hich','chieu','cao','truyen ngan','tieu thuyet chuong hoi','ca dao','tuc ngu','su thi'],
    themes: ['nhan dao','yeu nuoc','the su','triet ly nhan sinh','than phan con nguoi','tinh mau tu','tinh yeu','chi lam trai','an dat','thien nhien','u hoai','hoai niem','noi sau','bi trang','khi phach'],
    eras: ['trung dai','can dai','hien dai','tho moi','thoi ly tran','thoi hau le','thoi tay son','thoi nha nguyen','khang chien','hien thuc phe phan']
});

function clean(value, limit = 2400) {
    return stripHtml(value, limit);
}
function field(source, keys, limit = 1600) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return '';
    for (const key of keys) {
        const value = clean(source[key], limit);
        if (value) return value;
    }
    return '';
}

function list(value) {
    const values = Array.isArray(value) ? value : (typeof value === 'string' ? [value] : []);
    return [...new Set(values.map(item => clean(item, 120)).filter(Boolean))].slice(0, 20);
}

function sourceReferences(value) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value
        .filter(item => typeof item === 'string')
        .map(item => item.trim())
        .filter(item => /^https:\/\/[^\s<>"']+$/i.test(item)))]
        .slice(0, 10);
}


const RIGHTS_STATUSES = new Set(['public_domain', 'licensed', 'authorized', 'restricted', 'unknown']);
const EXPORTABLE_RIGHTS = new Set(['public_domain', 'licensed', 'authorized']);

function normalizeRightsStatus(value) {
    const status = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (status === 'permission_granted') return 'authorized';
    if (status === 'public-domain' || status === 'public domain') return 'public_domain';
    if (['copyright_restricted', 'copyright-restricted', 'full_text_not_mirrored_without_permission',
        'reading_reference_only_copyright_restricted', 'restricted_read_only'].includes(status)) return 'restricted';
    return RIGHTS_STATUSES.has(status) ? status : 'unknown';
}

function resolveRightsStatus(record, data) {
    const explicit = data.rightsStatus ?? data.rights_status ?? record.rightsStatus ?? record.rights_status;
    const normalized = normalizeRightsStatus(explicit);
    if (normalized !== 'unknown') return normalized;
    const sourceStatus = [
        record.sourceStatus, record.source_status, record.recordStatus, record.contentReferenceStatus,
        record.textStatus, data.sourceStatus, data.source_status, data.recordStatus,
        data.externalTextStatus, data.contentReferenceStatus, data.textStatus
    ].filter(value => typeof value === 'string').join(' ').toLowerCase();
    if (/(copyright[_-]restricted|full_text_not_mirrored_without_permission|reading_reference_only_copyright_restricted)/.test(sourceStatus)) {
        return 'restricted';
    }
    return 'unknown';
}

function canExportFullText(record) {
    return Boolean(record && EXPORTABLE_RIGHTS.has(record.rightsStatus));
}

function normalizeRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
    const data = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data : {};
    const id = clean(record.id || data.id, 100);
    const rawTitle = field(record, ['title'], 240) || field(data, ['title', 'name'], 240);
    const title = rawTitle.replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
    if (!id || !title) return null;
    const hasVerificationStatus = Object.prototype.hasOwnProperty.call(data, 'verificationStatus')
        || Object.prototype.hasOwnProperty.call(record, 'verificationStatus');
    const verificationStatus = Object.prototype.hasOwnProperty.call(data, 'verificationStatus')
        ? data.verificationStatus
        : record.verificationStatus;
    return {
        id,
        title,
        type: clean(record.type || record.group || record._group, 50),
        author: field(data, ['author'], 180) || field(record, ['author'], 180),
        authors: list(data.authors || record.authors),
        authorId: field(data, ['authorId'], 180) || field(record, ['authorId'], 180),
        recordType: field(data, ['recordType'], 60) || field(record, ['recordType'], 60),
        summary: field(data, ['summary', 'tom_tat', 'desc', 'description', 'bio', 'overview'], 2400),
        content: clean(record.content || data.content, 6000),
        genres: list(data.the_loai || data.genres || data.genre),
        tags: list(data.tags || data.cam_xuc || data.themes),
        era: field(data, ['era', 'period', 'thoi_ky', 'thoi_dai'], 160),
        nationality: field(data, ['nationality', 'quoc_tich'], 120),
        authorshipStatus: clean(
            Object.prototype.hasOwnProperty.call(data, 'authorshipStatus') ? data.authorshipStatus : record.authorshipStatus,
            80
        ),
        authorshipStatusPresent: Object.prototype.hasOwnProperty.call(data, 'authorshipStatus')
            || Object.prototype.hasOwnProperty.call(record, 'authorshipStatus'),
        traditionalAttribution: field(data, ['traditionalAttribution'], 500) || field(record, ['traditionalAttribution'], 500),
        attributionNote: field(data, ['attributionNote'], 700) || field(record, ['attributionNote'], 700),
        ...(hasVerificationStatus ? { verificationStatus: clean(verificationStatus, 80) } : {}),
        verificationNote: field(data, ['verificationNote'], 300),
        sourceReferences: sourceReferences(data.sourceReferences || record.sourceReferences),
        referenceStatus: field(data, ['referenceStatus'], 80) || field(record, ['referenceStatus'], 80),
        rightsStatus: resolveRightsStatus(record, data),
        data
    };
}

function unique(values) {
    return [...new Set(values.filter(value => typeof value === 'string' && value.trim()))];
}

export const LanguageEngine = {
    understand(question, context = {}) {
        const text = typeof question === 'string' ? question.trim().slice(0, 5000) : '';
        const normalized = normalizeRouteText(text);
        const rawTokens = normalized.split(/\s+/).filter(token => token.length > 1);
        const tokens = unique(rawTokens).slice(0, 60);
        const compounds = [];
        const categories = Object.entries(LITERARY_TERMS);
        for (let index = 0; index < rawTokens.length; index += 1) {
            for (let width = 4; width >= 2; width -= 1) {
                if (index + width > rawTokens.length) continue;
                const phrase = rawTokens.slice(index, index + width).join(' ');
                if (categories.some(([, terms]) => terms.includes(phrase)) && !compounds.includes(phrase)) {
                    compounds.push(phrase);
                }
            }
        }

        let intent = 'lookup';
        let facet = 'general';
        if (/\b(so sanh|doi chieu|khac nhau|giong nhau|tuong dong|khac biet)\b/.test(normalized)) {
            intent = 'comparison'; facet = 'comparative';
        } else if (/\b(tom tat|noi dung chinh|ke lai|dai y|thong diep)\b/.test(normalized)) {
            intent = 'summary'; facet = 'content';
        } else if (/\b(la gi|nghia la gi|khai niem|dinh nghia|dien tich)\b/.test(normalized)) {
            intent = 'definition'; facet = 'concept';
        } else if (/\b(thi phap|van dieu|thanh dieu|the tho|bang trac|nhip|tu tu|an du|uoc le|ta canh ngu tinh)\b/.test(normalized)) {
            intent = 'poetics'; facet = 'poetics';
        } else if (/\b(thoi ky|thoi dai|hoan canh sang tac|nam sang tac|thoi nao|nam nao|lich su|xuat than)\b/.test(normalized)) {
            intent = 'history_context'; facet = 'historical';
        } else if (/\b(triet ly|nhan sinh|tu tuong|than phan|kiep nguoi|noi niem|dao ly|nhan dao)\b/.test(normalized)) {
            intent = 'philosophy'; facet = 'philosophical';
        } else if (/\b(phan tich|cam nhan|binh giang|y nghia|nghe thuat|chieu sau|dac sac|gia tri)\b/.test(normalized)) {
            intent = 'analysis'; facet = 'analytical';
        } else if (/\b(vi sao|tai sao|nguyen nhan)\b/.test(normalized)) {
            intent = 'explanation'; facet = 'causal';
        }

        let mood = 'trung_tinh';
        if (/\b(buon|sau|u hoai|ngam ngui|xot xa|co don|hoai niem)\b/.test(normalized)) mood = 'u_hoai';
        else if (/\b(hao hung|hung trang|khi phach|manh me|chien dau)\b/.test(normalized)) mood = 'hung_trang';
        else if (/\b(thanh tinh|thanh thoi|an dat|thien nhien|nhe nhang)\b/.test(normalized)) mood = 'thanh_tinh';
        else if (/\b(yeu thuong|lang man|tuong tu|thiet tha)\b/.test(normalized)) mood = 'lang_man';

        const contextEntity = context && typeof context.targetEntity === 'object' ? context.targetEntity : null;
        return {
            text, normalized, tokens, compounds, intent, facet, mood,
            contextEntityId: contextEntity?.id || null,
            contextEntityName: contextEntity?.name || contextEntity?.title || null,
            hasConversationContext: Boolean(contextEntity || context?.conversationContext)
        };
    }
};

export const EvidenceEngine = {
    select(records, understanding) {
        if (!Array.isArray(records)) return [];
        const seen = new Set();
        const uniqueRecords = records.map(normalizeRecord).filter(record => {
            if (!record || seen.has(record.id)) return false;
            seen.add(record.id);
            return true;
        });
        const stopwords = new Set([
            'cua', 'va', 'la', 'gi', 'co', 'trong', 'cho', 'nhung', 'cac',
            'mot', 'duoc', 'voi', 'da', 'de', 'khi', 'ra', 've', 'tu',
            'nhu', 'nguoi', 'tai', 'thi', 'ma', 'nay', 'do', 'se', 'dang',
            'tac', 'gia', 'pham', 'nha', 'tho', 'van', 'hoc'
        ]);
        const tokens = (Array.isArray(understanding?.tokens) ? understanding.tokens : [])
            .filter(token => typeof token === 'string' && token.length > 1 && !stopwords.has(token));
        const compounds = (Array.isArray(understanding?.compounds) ? understanding.compounds : [])
            .filter(compound => typeof compound === 'string' && compound.trim());
        return uniqueRecords.map((record, index) => {
            const searchable = normalizeRouteText([
                record.title, record.author, record.summary, record.content,
                record.era, record.nationality, ...record.genres, ...record.tags
            ].join(' '));
            const searchableTokens = new Set(searchable.split(/\s+/).filter(Boolean));
            const paddedSearchable = ' ' + searchable + ' ';
            const title = normalizeRouteText(record.title);
            const author = normalizeRouteText(record.author || '');
            const tokenOverlap = tokens.filter(token => searchableTokens.has(token)).length;
            const compoundOverlap = compounds.filter(compound =>
                paddedSearchable.includes(' ' + compound + ' ')
            ).length * 15;
            const paddedTitle = ' ' + title + ' ';
            const paddedQuery = ' ' + (understanding?.normalized || '') + ' ';
            const exactTitle = Boolean(understanding?.normalized
                && paddedTitle.includes(paddedQuery));
            const exactAuthor = Boolean(author && understanding?.normalized
                && paddedQuery.includes(' ' + author + ' '));
            let relevance = tokenOverlap + compoundOverlap;
            if (exactTitle) relevance += 120;
            if (exactAuthor) relevance += 60;
            if (understanding?.contextEntityId && understanding.contextEntityId === record.id) relevance += 150;
            return { record, index, relevance };
        })
        .filter(item => item.relevance > 0)
        .sort((a, b) => b.relevance - a.relevance || a.index - b.index)
        .slice(0, MAX_RECORDS)
        .map(item => item.record);
    }
};

export const ReasoningEngine = {
    evaluate(understanding, evidence) {
        if (!understanding?.normalized) return { supported: false, reason: 'empty-question', evidence: [] };
        if (!Array.isArray(evidence) || evidence.length === 0) {
            return { supported: false, reason: 'no-local-evidence', evidence: [] };
        }
        const comparableEvidence = evidence.filter(record => record.recordType !== 'collection');
        const confirmedAuthorRecords = comparableEvidence.filter(record =>
            record.author
            && isRecommendationWork(record)
            && isVerifiedSingleAuthorAttribution(record)
        );
        const authors = unique(confirmedAuthorRecords.map(record => record.author));
        const allAuthorsConfirmed = confirmedAuthorRecords.length === comparableEvidence.length;
        const eras = unique(comparableEvidence.map(record => record.era));
        const nationalities = unique(comparableEvidence.map(record => record.nationality));
        const commonGenres = comparableEvidence.length > 1
            ? comparableEvidence[0].genres.filter(genre => comparableEvidence.every(record => record.genres.includes(genre)))
            : [];
        const sameConfirmedAuthor = comparableEvidence.length > 1 && allAuthorsConfirmed && authors.length === 1;
        // A shared value is only a confirmed relation when every compared
        // work actually supplies that field; collections are not individual works.
        const sameEra = comparableEvidence.length > 1
            && comparableEvidence.every(record => typeof record.era === 'string' && record.era.trim())
            && eras.length === 1;
        const relations = {
            sameAuthor: sameConfirmedAuthor,
            sameEra,
            sameGenre: evidence.length > 1 && commonGenres.length > 0,
            sharedAuthor: sameConfirmedAuthor ? authors[0] : null,
            sharedEra: sameEra ? eras[0] : null,
            sharedGenres: commonGenres,
            authors, eras, nationalities,
            isComparison: understanding.intent === 'comparison'
        };
        return {
            supported: true, evidence, intent: understanding.intent, facet: understanding.facet,
            mood: understanding.mood, relations
        };
    }
};

function shorten(value, limit) {
    const text = clean(value, limit + 120);
    if (text.length <= limit) return text;
    const head = text.slice(0, limit - 1);
    const boundary = Math.max(head.lastIndexOf('. '), head.lastIndexOf('; '), head.lastIndexOf(', '));
    return (boundary >= limit * 0.65 ? head.slice(0, boundary + 1) : head.trimEnd()) + '…';
}

function describe(record) {
    const parts = [];
    if (record.type === 'tinh-hoa') {
        if (record.recordType === 'collection') {
            parts.push('Bản ghi nhóm chủ đề hoặc tuyển tập; không xác định một tác giả riêng cho toàn bộ bản ghi.');
        } else {
            const hasAuthorLink = typeof record.authorId === 'string' && record.authorId.trim();
            if (hasAuthorLink && !record.authorshipStatusPresent && record.author) {
                parts.push(`Hồ sơ ghi ${record.author} là tác giả; hồ sơ tác giả đã được liên kết, nhưng trạng thái xác minh tác quyền chưa được nêu rõ.`);
            } else {
                parts.push(formatWorkAttribution(record) + '.');
            }
        }
        if (record.authorshipStatus === 'disputed') {
            parts.push('Tác quyền của bản ghi còn tranh luận.');
            if (record.traditionalAttribution) parts.push('Thông tin quy thuộc truyền thống: ' + record.traditionalAttribution);
            if (record.attributionNote) parts.push(record.attributionNote);
        }
    } else if (record.type === 'ky-tai') {
        if (record.nationality) parts.push('Quốc tịch được ghi nhận: ' + record.nationality + '.');
        if (record.era) parts.push('Thời kỳ: ' + record.era + '.');
    } else {
        if (record.author) parts.push('Tác giả được ghi trong bản ghi: ' + record.author + '.');
        if (record.nationality) parts.push('Quốc tịch: ' + record.nationality + '.');
        if (record.era) parts.push('Thời kỳ: ' + record.era + '.');
    }
    if (canExportFullText(record)) {
        if (record.summary) parts.push(shorten(record.summary, 520));
        else if (record.content) parts.push('Nội dung lưu trong bản ghi: ' + shorten(record.content, 520));
    } else if (record.summary || record.content) {
        parts.push('Văn bản có trạng thái quyền: ' + record.rightsStatus + '; Mộc không xuất nguyên văn hoặc trích đoạn từ bản ghi này.');
    }
    if (record.genres.length) parts.push('Thể loại ghi nhận: ' + record.genres.join(', ') + '.');
    if (record.tags.length) parts.push('Chủ đề hoặc sắc thái được gắn trong hồ sơ: ' + record.tags.join(', ') + '.');
    if (record.verificationStatus === 'needs-source') {
        parts.push(record.verificationNote || 'Bản ghi đang cần bổ sung nguồn kiểm chứng.');
    } else if (record.verificationStatus === 'source-listed-unreviewed') {
        parts.push(record.verificationNote || 'Nguồn đã được liệt kê nhưng chưa được rà soát.');
    }
    if (record.sourceReferences.length) {
        const status = record.referenceStatus
            ? ` (trạng thái ghi trong hồ sơ: ${record.referenceStatus})`
            : ' (hồ sơ chưa ghi trạng thái rà soát nguồn)';
        parts.push('Nguồn tham khảo được ghi trong hồ sơ' + status + ': ' + record.sourceReferences.join('; ') + '.');
    }
    if (!parts.length) parts.push('Bản ghi hiện chỉ có thông tin nhận diện, chưa đủ dữ liệu để kết luận sâu hơn.');
    return parts.join(' ');
}

function literaryObservations(record) {
    if (!record.content || !canExportFullText(record)) return [];
    const context = LiteraryEngine.analyzeContext(record.content, record.title);
    const meter = LiteraryEngine.detectPoeticMeter(record.content);
    const parts = [];
    if (meter?.meter && meter.meter !== 'unknown') {
        parts.push('Mẫu thể thơ khảo sát sơ bộ: ' + meter.name + '. ' + meter.description);
    }
    if (context?.isValid && context.coreLine) {
        parts.push('Câu thơ trung tâm được trích nguyên văn: “' + context.coreLine + '”.');
        parts.push('Khảo sát thanh của câu trích: ' + context.prosody.bang + ' tiếng bằng, ' +
            context.prosody.trac + ' tiếng trắc.');
        if (context.rhyme?.hasRhyme && context.rhyme.details) {
            parts.push('Đối chiếu vần sơ bộ giữa hai dòng liền nhau: ' + context.rhyme.details + '.');
        }
        const tone = LiteraryEngine.analyzeToneRule(context.coreLine);
        if (tone.pattern) parts.push('Mẫu thanh ở vị trí 2–4–6: ' + tone.pattern + '. ' + tone.explanation);
    }
    return parts;
}

export const SynthesisEngine = {
    compose(reasoning) {
        if (!reasoning?.supported || !Array.isArray(reasoning.evidence)) return '';
        const evidence = reasoning.evidence;
        let opening = 'Theo các bản ghi trong kho tri thức Ngọc Thanh, ta tìm thấy thông tin sau:';
        if (reasoning.intent === 'comparison') opening = 'Đối chiếu các trường dữ liệu hiện có trong những bản ghi sau:';
        else if (reasoning.intent === 'analysis') opening = 'Phần dưới đây tách dữ kiện hồ sơ và quan sát hình thức có thể kiểm tra từ văn bản:';
        else if (reasoning.intent === 'summary') opening = 'Tóm lược các thông tin được lưu trong hồ sơ, không bổ sung chi tiết ngoài nguồn:';
        else if (reasoning.intent === 'poetics') opening = 'Khảo sát thi pháp ở mức hình thức từ văn bản đã lưu:';
        else if (reasoning.intent === 'history_context') opening = 'Các dữ kiện về thời kỳ và xuất xứ được ghi trong hồ sơ:';
        else if (reasoning.intent === 'philosophy') opening = 'Các chủ đề được ghi nhận trong hồ sơ; phần diễn giải tư tưởng cần căn cứ vào văn bản cụ thể:';
        else if (evidence.length > 1) opening = 'Kho tri thức Văn Hiến tìm thấy ' + evidence.length + ' bản ghi có liên quan:';

        const blocks = evidence.map(record => {
            const details = [describe(record)];
            if (['analysis','poetics'].includes(reasoning.intent)) details.push(...literaryObservations(record));
            return record.title + '. ' + details.filter(Boolean).join(' ');
        });
        let comparison = '';
        if (reasoning.intent === 'comparison' && evidence.length > 1) {
            const rel = reasoning.relations || {};
            const notes = [];
            if (rel.sharedAuthor) notes.push('Cùng tên tác giả được ghi trong hồ sơ: ' + rel.sharedAuthor + '.');
            else if (rel.authors.length > 1) notes.push('Tên tác giả ghi trong các hồ sơ không đồng nhất: ' + rel.authors.join('; ') + '.');
            if (rel.sharedEra) notes.push('Cùng thời kỳ được ghi: ' + rel.sharedEra + '.');
            else if (rel.eras.length > 1) notes.push('Các trường thời kỳ khác nhau: ' + rel.eras.join('; ') + '.');
            if (rel.sharedGenres.length) notes.push('Thể loại cùng được ghi: ' + rel.sharedGenres.join(', ') + '.');
            comparison = notes.length ? '\n\nĐối chiếu metadata: ' + notes.join(' ') : '\n\nCác trường metadata hiện có chưa đủ để kết luận điểm chung về nội dung hoặc phong cách.';
        }
        const note = reasoning.intent === 'explanation'
            ? '\n\nCác bản ghi trên là căn cứ hiện có; chúng chưa tự chứng minh quan hệ nguyên nhân nếu nội dung nguồn không nêu rõ.'
            : '';
        return opening + '\n\n' + blocks.map((block, index) => (index + 1) + '. ' + block).join('\n\n') + comparison + note;
    }
};

export const VerificationEngine = {
    verify(answer, evidence) {
        if (typeof answer !== 'string' || !answer.trim() || !Array.isArray(evidence) || evidence.length === 0) {
            return { ok: false, reason: 'empty-answer-or-evidence' };
        }
        const citedRecords = evidence.filter(record =>
            typeof record.title === 'string' && record.title.trim() && answer.includes(record.title)
        );
        if (!citedRecords.length) return { ok: false, reason: 'missing-evidence-title-reference' };
        return { ok: true, citedIds: [...new Set(citedRecords.map(record => record.id))] };
    }
};

function selectSkillCapability(intent) {
    if (intent === 'poetics') return 'poetics';
    if (intent === 'analysis') return 'analysis';
    if (intent === 'history_context') return 'history';
    if (intent === 'comparison') return 'comparison';
    if (intent === 'philosophy') return 'goi-mo';
    return 'literature';
}

export class NativeMocCore {
    answer(question, records, context = {}) {
        // Mộc tự kiểm tra lại đầu vào ở ranh giới lõi: giữ câu gốc, thích ứng
        // biến thể ngôn ngữ, khôi phục ngữ cảnh và ghi nhận độ tin cậy.
        const safeQuestion = typeof question === 'string'
            ? question
            : (question == null || typeof question === 'object' ? '' : String(question));
        const inputUnderstanding = (context?.inputUnderstanding
            && (context.inputUnderstanding.rawInput === safeQuestion || context.inputUnderstanding.raw === safeQuestion))
            ? context.inputUnderstanding
            : InputUnderstanding.analyze(safeQuestion, {
                memoryData: context?.memoryData
            });

        const validInputRecords = Array.isArray(records)
            ? records.filter(record => record && typeof record.id === 'string' && record.id.trim() && typeof record.title === 'string' && record.title.trim())
            : [];
        const uniqueInputRecordIds = [...new Set(validInputRecords.map(record => record.id))];
        const hasExplicitEntityContext = Boolean(
            context.targetEntity?.id || inputUnderstanding.reference?.resolved
        );
        // A single retrieved record can resolve a missing singular referent;
        // it must not override genuinely competing entities or explicit ambiguity.
        const canResolveFromSingleEvidence = uniqueInputRecordIds.length === 1
            && !(inputUnderstanding.ambiguity?.competingEntities || []).length
            && !(inputUnderstanding.ambiguity?.reasons || []).some(reason =>
                ['keyword-soup-multiple-entities', 'ambiguous-shorthand-token', 'self-aborted-utterance'].includes(reason)
            );
        const clarificationRequired = inputUnderstanding.route === 'Clarification'
            && !canResolveFromSingleEvidence;
        if (clarificationRequired) {
            const candidates = inputUnderstanding.ambiguity?.competingEntities || [];
            const hasShorthandAmbiguity = (inputUnderstanding.ambiguity?.reasons || [])
                .includes('ambiguous-shorthand-token');
            const answer = hasShorthandAmbiguity
                ? 'Cụm viết tắt hoặc ký hiệu có thể mang nhiều nghĩa. Bạn hãy viết rõ từ hoặc ký hiệu muốn hỏi.'
                : candidates.length > 1
                    ? `Có nhiều đối tượng phù hợp (${candidates.join(', ')}). Bạn muốn hỏi về đối tượng nào?`
                    : 'Mộc chưa xác định được đối tượng mà bạn đang nhắc tới. Hãy nêu rõ tác giả, tác phẩm hoặc nhân vật.';
            return {
                answer,
                detail: 'Mộc yêu cầu làm rõ trước khi suy luận hoặc chọn bằng chứng.',
                source: 'moc-input-clarification',
                meta: [],
                evidenceIds: [],
                inputUnderstanding
            };
        }

        if (inputUnderstanding.intent === 'OUT_OF_DOMAIN') {
            return {
                answer: 'Yêu cầu này nằm ngoài phạm vi ngôn ngữ và văn học của Mộc. Mộc không gán ghép dữ liệu văn học để trả lời.',
                detail: 'Đầu vào được phân loại ngoài phạm vi.',
                source: 'moc-input-out-of-domain',
                meta: [],
                evidenceIds: [],
                inputUnderstanding
            };
        }

        const effectiveQuestion = inputUnderstanding.contextReconstruction?.wasReconstructed
            ? inputUnderstanding.contextReconstruction.reconstructedQuery
            : (inputUnderstanding.correction?.effectiveText
                || inputUnderstanding.adaptedText
                || question);
        const resolvedEntity = inputUnderstanding.reference?.resolved
            ? inputUnderstanding.reference.primaryEntity
            : null;
        const singleEvidenceEntity = canResolveFromSingleEvidence
            ? validInputRecords.find(record => uniqueInputRecordIds.includes(record.id))
            : null;
        const languageContext = {
            ...context,
            targetEntity: resolvedEntity || context.targetEntity || (singleEvidenceEntity
                ? { id: singleEvidenceEntity.id, name: singleEvidenceEntity.title }
                : null),
            conversationContext: inputUnderstanding.dialogueState?.hasHistory || Boolean(context.conversationContext)
        };
        const language = LanguageEngine.understand(effectiveQuestion, languageContext);
        const evidence = EvidenceEngine.select(records, language);
        const reasoning = ReasoningEngine.evaluate(language, evidence);
        if (!reasoning.supported) {
            return { answer: '', source: 'moc-native-empty', detail: 'Không có bản ghi nội bộ đủ điều kiện.', meta: [], evidenceIds: [] };
        }
        const draft = SynthesisEngine.compose(reasoning);
        const validation = VerificationEngine.verify(draft, evidence);
        if (!validation.ok) {
            return { answer: '', source: 'moc-native-invalid', detail: validation.reason, meta: [], evidenceIds: [] };
        }
        const skillCapability = selectSkillCapability(language.intent);
        const languageProfile = CapabilityEngine.analyzeLanguageTask({ text: effectiveQuestion });
        const skillProfile = SkillEngine.getCapabilitySkillProfile(skillCapability);
        return {
            answer: draft,
            detail: 'Đã đối chiếu ' + validation.citedIds.length + ' bản ghi bằng chứng.',
            source: 'moc-native-grounded',
            meta: evidence.map(record => ({
                id: record.id,
                title: record.title,
                name: record.title,
                _group: record.type,
                author: record.author,
                authors: record.authors,
                authorId: record.authorId,
                recordType: record.recordType,
                authorshipStatus: record.authorshipStatus,
                authorshipStatusPresent: record.authorshipStatusPresent,
                era: record.era,
                nationality: record.nationality,
                genres: record.genres,
                tags: record.tags,
                verificationStatus: record.verificationStatus
            })),
            // Only explicitly exportable source text may cross into the
            // display-side quote validator. Internal analysis keeps raw evidence local.
            evidenceText: evidence.filter(canExportFullText).map(record => [
                record.content, record.summary
            ].filter(Boolean).join('\n')).filter(Boolean).join('\n\n'),
            evidenceIds: validation.citedIds,
            // Expose the resolved focal entity separately from the complete
            // evidence pack so Memory can preserve follow-up focus safely.
            contextEntityId: language.contextEntityId || null,
            contextEntityGroup: evidence.find(record => record.id === language.contextEntityId)?.type || null,
            engine: MOC_CORE_VERSION,
            internalContext: {
                intent: language.intent,
                facet: language.facet,
                mood: language.mood,
                contextEntityId: language.contextEntityId,
                contextEntityName: language.contextEntityName,
                hasConversationContext: language.hasConversationContext
            },
            languageProfile,
            skillProfile,
            inputUnderstanding
        };
    }
}

let sharedCore = null;
export function getNativeMocCore() {
    if (!sharedCore) sharedCore = new NativeMocCore();
    return sharedCore;
}
