import { normalizeRouteText } from '../utils.js';

export const MOC_CORE_VERSION = '1.0.0';
const MAX_RECORDS = 5;

function clean(value, limit = 2400) {
    if (typeof value !== 'string') return '';
    return value
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, limit);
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
    return [...new Set(values.map(item => clean(item, 120)).filter(Boolean))].slice(0, 5);
}

function normalizeRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
    const data = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data : {};
    const id = clean(record.id || data.id, 100);
    const rawTitle = field(record, ['title'], 240) || field(data, ['title', 'name'], 240);
    const title = rawTitle.replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
    if (!id || !title) return null;
    return {
        id,
        title,
        type: clean(record.type || record.group || record._group, 50),
        author: field(data, ['author'], 180) || field(record, ['author'], 180),
        summary: field(data, ['summary', 'tom_tat', 'desc', 'description', 'bio', 'overview'], 2400),
        content: clean(record.content || data.content, 2400),
        genres: list(data.the_loai || data.genres || data.genre),
        tags: list(data.tags || data.cam_xuc || data.themes),
        era: field(data, ['era', 'period', 'thoi_ky', 'thoi_dai'], 160),
        nationality: field(data, ['nationality', 'quoc_tich'], 120),
        authorshipStatus: clean(data.authorshipStatus, 80),
        verificationStatus: clean(data.verificationStatus, 80),
        verificationNote: field(data, ['verificationNote'], 300),
        data
    };
}

export const LanguageEngine = {
    understand(question) {
        const text = typeof question === 'string' ? question.trim().slice(0, 5000) : '';
        const normalized = normalizeRouteText(text);
        const tokens = [...new Set(normalized.split(/\s+/).filter(token => token.length > 1))].slice(0, 40);
        let intent = 'lookup';
        if (/\b(so sanh|doi chieu|khac nhau|giong nhau)\b/.test(normalized)) intent = 'comparison';
        else if (/\b(tom tat|noi dung chinh|ke lai)\b/.test(normalized)) intent = 'summary';
        else if (/\b(la gi|nghia la gi|khai niem|dinh nghia)\b/.test(normalized)) intent = 'definition';
        else if (/\b(phan tich|cam nhan|binh giang|y nghia|nghe thuat)\b/.test(normalized)) intent = 'analysis';
        else if (/\b(vi sao|tai sao|nguyen nhan)\b/.test(normalized)) intent = 'explanation';
        return { text, normalized, tokens, intent };
    }
};

export const EvidenceEngine = {
    select(records, understanding) {
        if (!Array.isArray(records)) return [];
        const seen = new Set();
        const unique = records.map(normalizeRecord).filter(record => {
            if (!record || seen.has(record.id)) return false;
            seen.add(record.id);
            return true;
        });
        const tokens = Array.isArray(understanding?.tokens) ? understanding.tokens : [];
        return unique.map((record, index) => {
            const searchable = normalizeRouteText([
                record.title, record.author, record.summary, record.content,
                record.era, record.nationality, ...record.genres, ...record.tags
            ].join(' '));
            const title = normalizeRouteText(record.title);
            const overlap = tokens.filter(token => searchable.includes(token)).length;
            const exactTitle = Boolean(understanding?.normalized && title.includes(understanding.normalized));
            return { record, index, relevance: (exactTitle ? 100 : 0) + overlap };
        }).sort((a, b) => b.relevance - a.relevance || a.index - b.index)
            .slice(0, MAX_RECORDS).map(item => item.record);
    }
};

export const ReasoningEngine = {
    evaluate(understanding, evidence) {
        if (!understanding?.normalized) return { supported: false, reason: 'empty-question', evidence: [] };
        if (!Array.isArray(evidence) || evidence.length === 0) {
            return { supported: false, reason: 'no-local-evidence', evidence: [] };
        }
        return { supported: true, evidence, intent: understanding.intent };
    }
};

function shorten(value, limit) {
    const text = clean(value, limit + 80);
    if (text.length <= limit) return text;
    const head = text.slice(0, limit - 1);
    const boundary = Math.max(head.lastIndexOf('. '), head.lastIndexOf('; '), head.lastIndexOf(', '));
    return (boundary >= limit * 0.65 ? head.slice(0, boundary + 1) : head.trimEnd()) + '…';
}

function describe(record) {
    const parts = [];
    if (record.type === 'tinh-hoa') {
        if (record.author) {
            parts.push(record.authorshipStatus === 'unverified'
                ? 'Bản ghi gắn với tên tác giả ' + record.author + ', nhưng quy thuộc này chưa được xác minh.'
                : 'Tác giả được ghi trong bản ghi: ' + record.author + '.');
        } else parts.push('Bản ghi chưa nêu tên tác giả.');
    } else if (record.type === 'ky-tai') {
        if (record.nationality) parts.push('Quốc tịch được ghi nhận: ' + record.nationality + '.');
        if (record.era) parts.push('Thời kỳ: ' + record.era + '.');
    } else {
        if (record.author) parts.push('Tác giả được ghi trong bản ghi: ' + record.author + '.');
        if (record.nationality) parts.push('Quốc tịch: ' + record.nationality + '.');
        if (record.era) parts.push('Thời kỳ: ' + record.era + '.');
    }
    if (record.summary) parts.push(shorten(record.summary, 520));
    else if (record.content) parts.push('Nội dung lưu trong bản ghi: ' + shorten(record.content, 320));
    if (record.genres.length) parts.push('Thể loại: ' + record.genres.join(', ') + '.');
    if (record.tags.length) parts.push('Chủ đề hoặc sắc thái được gắn: ' + record.tags.join(', ') + '.');
    if (record.authorshipStatus === 'unverified') parts.push('Trạng thái quy thuộc tác giả: chưa được xác minh.');
    if (record.verificationStatus === 'needs-source') {
        parts.push(record.verificationNote || 'Bản ghi đang cần bổ sung nguồn kiểm chứng.');
    } else if (record.verificationStatus === 'source-listed-unreviewed') {
        parts.push(record.verificationNote || 'Nguồn đã được liệt kê nhưng chưa được rà soát.');
    }
    if (!parts.length) parts.push('Bản ghi hiện chỉ có thông tin nhận diện, chưa đủ dữ liệu để kết luận sâu hơn.');
    return parts.join(' ');
}

export const SynthesisEngine = {
    compose(reasoning) {
        if (!reasoning?.supported || !Array.isArray(reasoning.evidence)) return '';
        const evidence = reasoning.evidence;
        let opening = 'Theo các bản ghi trong kho tri thức Văn Hiến, ta tìm thấy thông tin sau:';
        if (reasoning.intent === 'comparison') opening = 'Các bản ghi dưới đây là những dữ kiện có thể đối chiếu trong kho Văn Hiến:';
        else if (reasoning.intent === 'analysis') opening = 'Ta tổng hợp những thông tin hiện có trong hồ sơ; phần diễn giải chỉ giới hạn ở dữ kiện được lưu:';
        else if (reasoning.intent === 'summary') opening = 'Phần tóm lược dưới đây được dựng từ mô tả và nội dung đã lưu trong hồ sơ:';
        else if (evidence.length > 1) opening = 'Kho tri thức Văn Hiến tìm thấy ' + evidence.length + ' bản ghi có liên quan:';
        const blocks = evidence.map(record => record.title + ' [' + record.id + ']. ' + describe(record));
        const note = reasoning.intent === 'explanation'
            ? '\n\nCác bản ghi trên là căn cứ hiện có; chúng chưa tự chứng minh quan hệ nguyên nhân nếu nội dung nguồn không nêu rõ.'
            : '';
        return opening + '\n\n' + blocks.map((block, index) => (index + 1) + '. ' + block).join('\n\n') + note;
    }
};

export const VerificationEngine = {
    verify(answer, evidence) {
        if (typeof answer !== 'string' || !answer.trim() || !Array.isArray(evidence) || evidence.length === 0) {
            return { ok: false, reason: 'empty-answer-or-evidence' };
        }
        const allowed = new Set(evidence.map(record => record.id));
        const cited = [...answer.matchAll(/\[([^\]]+)\]/g)].map(match => match[1]);
        if (!cited.length || cited.some(id => !allowed.has(id))) return { ok: false, reason: 'invalid-evidence-citation' };
        return { ok: true, citedIds: [...new Set(cited)] };
    }
};

export class NativeMocCore {
    answer(question, records) {
        const language = LanguageEngine.understand(question);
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
        return {
            answer: draft,
            detail: 'Đã đối chiếu ' + validation.citedIds.length + ' ID bản ghi nội bộ.',
            source: 'moc-native-grounded',
            meta: evidence.map(record => ({ ...record.data, id: record.id, title: record.title, _group: record.type })),
            evidenceIds: validation.citedIds,
            engine: MOC_CORE_VERSION
        };
    }
}

let sharedCore = null;
export function getNativeMocCore() {
    if (!sharedCore) sharedCore = new NativeMocCore();
    return sharedCore;
}
