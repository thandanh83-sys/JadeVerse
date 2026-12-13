import test from 'node:test';
import assert from 'node:assert/strict';
import { InputUnderstanding } from '../js/ai/input-understanding.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';

function withMockStorage(fn) {
    const store = new Map();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => store.has(key) ? store.get(key) : null,
            setItem: (key, value) => store.set(key, String(value)),
            removeItem: key => store.delete(key),
            clear: () => store.clear()
        }
    });
    const restore = () => {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    };
    try {
        const result = fn();
        if (result && typeof result.then === 'function') return result.finally(restore);
        restore();
        return result;
    } catch (error) {
        restore();
        throw error;
    }
}

function seedTurn(query, ids) {
    MemoryEngine.saveTurn(query, {
        answer: `Thông tin về ${query}`,
        meta: ids.map(id => ({ id, title: id }))
    });
}

test('Nhóm 1 — Chào hỏi và giao tiếp xã hội đi vào Dialogue', () => {
    for (const query of ['Xin chào Mộc!', 'Bạn khỏe không?', 'Cảm ơn nhé.', 'Tạm biệt.']) {
        const result = InputUnderstanding.analyze(query);
        assert.equal(result.intent, 'GREETING', query);
        assert.equal(result.route, 'Dialogue', query);
    }
});

test('Nhóm 2 — Câu hỏi kiến thức và sự kiện đi vào Knowledge/RAG', () => {
    const result = InputUnderstanding.analyze('Nguyễn Du là ai?');
    assert.equal(result.intent, 'FACTOID');
    assert.equal(result.route, 'Knowledge/RAG');
    assert.ok(result.entities.authors.some(entity => entity.name === 'Nguyễn Du'));
});

test('Nhóm 3 — Tra cứu tác giả, tác phẩm và thực thể đi vào Catalog', () => {
    const result = InputUnderstanding.analyze('Tìm các tác phẩm của Nam Cao');
    assert.equal(result.intent, 'CATALOG_SEARCH');
    assert.equal(result.route, 'Catalog');
    assert.ok(result.entities.authors.some(entity => entity.name === 'Nam Cao'));
});

test('Nhóm 4 — Phân tích văn học chuyên sâu đi vào Expert', () => {
    const result = InputUnderstanding.analyze('Phân tích tâm lý nhân vật Chí Phèo');
    assert.equal(result.intent, 'LITERARY_ANALYSIS');
    assert.equal(result.route, 'Expert');
});

test('Nhóm 5 — Thi pháp và hình thức thơ đi vào Expert/Poetics', () => {
    const result = InputUnderstanding.analyze('Hãy kiểm tra luật bằng trắc');
    assert.equal(result.intent, 'POETICS_ANALYSIS');
    assert.equal(result.route, 'Expert');
    assert.equal(result.agentTarget, 'poetics');
});

test('Nhóm 6 — Đại từ và câu hỏi liên tiếp được giải bằng Memory', () => {
    withMockStorage(() => {
        seedTurn('Nguyễn Du là ai?', ['tac-gia-nguyen-du']);
        const result = InputUnderstanding.analyze('Ông sinh năm nào?');
        assert.equal(result.intent, 'CONTEXT_FOLLOWUP');
        assert.equal(result.route, 'Memory + RAG');
        assert.equal(result.reference.resolved, true);
        assert.equal(result.reference.primaryId, 'tac-gia-nguyen-du');
    });
});

test('Nhóm 7 — Câu thiếu dấu vẫn giữ đúng ý định; lời đính chính được nhận diện', () => {
    const accentless = InputUnderstanding.analyze('nguyen du la ai');
    assert.equal(accentless.intent, 'FACTOID');
    assert.equal(accentless.expressionAxis.wasAccentless, true);

    const correction = InputUnderstanding.analyze('Không đúng, ý tôi không phải vậy.');
    assert.equal(correction.intent, 'CORRECTION');
    assert.equal(correction.route, 'Context update');
});

test('Nhóm 8 — Yêu cầu thực hiện nhiệm vụ được phân loại riêng', () => {
    const result = InputUnderstanding.analyze('Lập dàn ý nghị luận');
    assert.equal(result.intent, 'TASK_EXECUTION');
    assert.equal(result.subType, 'outline');
    assert.equal(result.route, 'Literary');
});

test('Nhóm 9 — Sáng tác mới không bị nhầm với tra cứu tác phẩm có thật', () => {
    const result = InputUnderstanding.analyze('Sáng tác một bài thơ lục bát về quê hương');
    assert.equal(result.intent, 'CREATIVE_WRITING');
    assert.equal(result.route, 'Literary');
});

test('Nhóm 10 — So sánh và phản biện đi vào tuyến Expert', () => {
    const result = InputUnderstanding.analyze('So sánh thơ Xuân Diệu và Huy Cận');
    assert.equal(result.intent, 'COMPARISON_ARGUMENT');
    assert.equal(result.route, 'Expert');
    assert.equal(result.agentTarget, 'comparison');
});

test('Nhóm 11 — Chia sẻ cảm xúc không tự biến thành câu hỏi kiến thức', () => {
    const result = InputUnderstanding.analyze('Tôi rất thích bài thơ này.');
    assert.equal(result.intent, 'EMOTIONAL_SHARE');
    assert.equal(result.route, 'Dialogue');
});

test('Nhóm 12 — Câu hỏi ngoài phạm vi văn học được nhận diện riêng', () => {
    const result = InputUnderstanding.analyze('Giải phương trình bậc hai');
    assert.equal(result.intent, 'OUT_OF_DOMAIN');
    assert.equal(result.subType, 'MATH');
    assert.equal(result.route, 'Out-of-domain');
});

test('Nhóm 13 — Nhiều thực thể cạnh tranh và đại từ mơ hồ phải yêu cầu làm rõ', () => {
    withMockStorage(() => {
        seedTurn('So sánh Truyện Kiều và Chí Phèo', ['truyen-kieu', 'chi-pheo']);
        const result = InputUnderstanding.analyze('Tác phẩm này có giá trị gì?');
        assert.equal(result.ambiguity.detected, true);
        assert.equal(result.route, 'Clarification');
    });
});

test('Nhóm 14 — Câu điều kiện và lập luận nhiều tầng được nhận diện', () => {
    const result = InputUnderstanding.analyze('Nếu nhận định trên sai thì bằng chứng nào có thể bác bỏ?');
    assert.equal(result.intent, 'COMPARISON_ARGUMENT');
    assert.equal(result.isConditional, true);
    assert.equal(result.route, 'Expert');
});

test('Nhóm 15 — Yêu cầu xác minh nguồn đi vào tuyến Evidence', () => {
    const result = InputUnderstanding.analyze('Nguồn nào xác nhận thông tin đó?');
    assert.equal(result.intent, 'SOURCE_VERIFICATION');
    assert.equal(result.route, 'Evidence');
    assert.equal(result.agentTarget, 'verification');
});

test('SmartInputParser phải giữ nguyên kết quả phân tích đầu vào cho tầng điều phối', () => {
    const parsed = SmartInputParser.parse('Xin chào Mộc!');
    assert.equal(parsed.understanding.intent, 'GREETING');
    assert.equal(parsed.understanding.route, 'Dialogue');
    assert.equal(parsed.understanding.raw, 'Xin chào Mộc!');
});

test('SmartInputParser uses phrase boundaries for mood signals', () => {
    assert.equal(SmartInputParser.parse('Tôi buồn trong chiều mưa').mood, 'buon');
    assert.equal(SmartInputParser.parse('Buông tay trong chiều mưa').mood, null);
});


test('InputUnderstanding does not resolve a work-typed follow-up to author-only conversation history', () => {
    withMockStorage(() => {
        seedTurn('Nguồn nào xác nhận thông tin về Truyện Kiều?', [
            'tac-gia-aesop',
            'tac-gia-lao-tu',
            'tac-gia-nguyen-du'
        ]);
        const result = InputUnderstanding.analyze('Tác phẩm này thuộc thể loại nào?');
        assert.equal(result.reference.resolved, false);
        assert.equal(result.reference.primaryId, null);
    });
});


test('InputUnderstanding resolves an author follow-up through the previous work authorship graph', () => {
    withMockStorage(() => {
        seedTurn('Tóm tắt Chí Phèo', ['chi-pheo']);
        const mockDataHub = {
            resolveIdFromQuery: query => query === 'Tóm tắt Chí Phèo'
                ? { id: 'chi-pheo', group: 'tinh-hoa' }
                : null,
            getGraph: id => id === 'chi-pheo'
                ? { author: { id: 'tac-gia-nam-cao' } }
                : null,
            getMetadata: id => id === 'tac-gia-nam-cao'
                ? { id, group: 'ky-tai', data: { title: 'Nam Cao' } }
                : null
        };
        const result = InputUnderstanding.analyze('Tác giả này thuộc thời kỳ nào?', {
            mocServices: { dataHub: mockDataHub }
        });
        assert.equal(result.reference.resolved, true);
        assert.equal(result.reference.primaryId, 'tac-gia-nam-cao');
        assert.equal(result.reference.referenceType, 'author');
    });
});


test('InputUnderstanding resolves "đã viết những tác phẩm nào" to the remembered author', () => {
    withMockStorage(() => {
        seedTurn('Nguyễn Du', ['tac-gia-nguyen-du']);
        const result = InputUnderstanding.analyze('đã viết nhưng tác phẩm nào');
        assert.equal(result.reference.resolved, true);
        assert.equal(result.reference.primaryId, 'tac-gia-nguyen-du');
        assert.equal(result.reference.referenceType, 'author');
        assert.equal(result.raw, 'đã viết nhưng tác phẩm nào');
    });
});
