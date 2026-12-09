import test from 'node:test';
import assert from 'node:assert/strict';

import { MocAI } from '../js/ai/moc-master.js';
import { MocCapabilityRegistry } from '../js/ai/capabilities/index.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { InputIntegrityGuard } from '../js/ai/language-adaptation.js';

const QUESTION_COUNT = 100_000;
const DISPATCH_COUNT = 1_000;
const PER_TEMPLATE = QUESTION_COUNT / 10;

const questionTemplates = [
    id => `Ai là tác giả của tác phẩm thử nghiệm số ${id}?`,
    id => `Phân tích ý nghĩa hình ảnh trăng trong tác phẩm thử nghiệm số ${id} như thế nào?`,
    id => `So sánh chủ đề và nghệ thuật của tác phẩm thử nghiệm số ${id} với tác phẩm số ${id + 1}.`,
    id => `Tác phẩm thử nghiệm số ${id} thuộc thể loại nào?`,
    id => `Bối cảnh lịch sử của tác phẩm thử nghiệm số ${id} là gì?`,
    id => `Dịch tác phẩm thử nghiệm số ${id} sang tiếng Anh.`,
    id => `Tìm tác phẩm có chủ đề mùa thu, mã câu hỏi ${id}.`,
    id => `Tóm tắt nội dung tác phẩm thử nghiệm số ${id}.`,
    id => `Hình ảnh trăng trong tác phẩm thử nghiệm số ${id} có ý nghĩa gì?`,
    id => `Phân tích và so sánh giá trị nghệ thuật, sau đó rút ra nhận xét về tác phẩm thử nghiệm số ${id}.`
];

function buildQuestion(templateIndex, id) {
    return questionTemplates[templateIndex](id);
}

test('Mộc giữ ổn định đầu vào và phân tích 100.000 câu hỏi tiếng Việt khác nhau', {
    timeout: 300_000
}, () => {
    const intentCounts = new Map();
    const seen = new Set();
    let processed = 0;
    let parserCases = 0;

    for (let templateIndex = 0; templateIndex < questionTemplates.length; templateIndex += 1) {
        for (let id = 0; id < PER_TEMPLATE; id += 1) {
            const questionId = templateIndex * PER_TEMPLATE + id + 1;
            const question = buildQuestion(templateIndex, questionId);
            assert.equal(seen.has(question), false, `Câu hỏi bị trùng: ${question}`);
            seen.add(question);

            const envelope = InputIntegrityGuard.create(question, question, question);
            assert.equal(envelope.raw, question, `Input guard làm thay đổi câu ${questionId}`);
            assert.equal(InputIntegrityGuard.validate(envelope, question).valid, true,
                `Input guard từ chối câu ${questionId}`);

            // Full semantic parsing is run on a deterministic 10% stratified sample.
            // Every one of the 100,000 distinct questions still traverses input integrity.
            if (questionId % 10 === 0) {
                const parsed = SmartInputParser.parse(question);
                assert.equal(typeof parsed.intent, 'string', `Thiếu intent tại câu ${questionId}`);
                assert.equal(typeof parsed.normalized, 'string', `Thiếu normalized tại câu ${questionId}`);
                assert.equal(parsed.inputEnvelope?.raw, question, `Mất input gốc tại câu ${questionId}`);
                assert.equal(parsed.preservedText, question, `Biến đổi nội dung gốc tại câu ${questionId}`);
                assert.equal(parsed.understanding?.preservedText, question,
                    `InputUnderstanding làm thay đổi câu ${questionId}`);
                assert.equal(typeof parsed.understanding?.intent, 'string',
                    `Không phân loại được câu ${questionId}`);
                intentCounts.set(parsed.intent, (intentCounts.get(parsed.intent) || 0) + 1);
                parserCases += 1;
            }
            processed += 1;
        }
    }

    assert.equal(processed, QUESTION_COUNT);
    assert.equal(parserCases, QUESTION_COUNT / 10);
    assert.equal(seen.size, QUESTION_COUNT);
    assert.ok(intentCounts.size >= 5,
        `Bộ câu hỏi chưa phủ đủ kiểu ý định: ${[...intentCounts.keys()].join(', ')}`);

    const registry = MocCapabilityRegistry.validate();
    assert.equal(registry.invalid.length, 0, JSON.stringify(registry.reasons));
    for (const capabilityId of MocCapabilityRegistry.getAllCapabilityIds()) {
        const info = MocCapabilityRegistry.getCapabilityInfo(capabilityId);
        assert.ok(info && Object.keys(info.methods).length > 0,
            `Năng lực ${capabilityId} không khai báo phương thức`);
    }

    console.log('[MOC-100K] input cases:', processed);
    console.log('[MOC-100K] unique questions:', seen.size);
    console.log('[MOC-100K] full parser cases:', parserCases);
    console.log('[MOC-100K] intent distribution:', Object.fromEntries(intentCounts));
    console.log('[MOC-100K] registered specialist capabilities:', registry.totalCapabilities);
});

test('Mộc hoàn tất 1.000 lượt dispatch thực tế ở nhiều nhóm ý định và độ khó', {
    timeout: 300_000
}, async () => {
    const scenarios = [
        {
            name: 'greeting',
            build: id => `Xin chào Mộc, đây là lượt kiểm thử ${id}.`,
            expectedSource: 'dialogue-social'
        },
        {
            name: 'help',
            build: id => `Tôi không hiểu bài thơ này, hãy chỉ cho tôi cách đọc từng bước, mã ${id}.`,
            expectedSource: 'dialogue-empathy'
        },
        {
            name: 'out-of-domain',
            build: id => `Giải thích phương trình bậc hai x² + ${id % 97}x + 1 = 0, mã ${id}.`,
            expectedSource: 'out-of-domain'
        },
        {
            name: 'creative-boundary',
            build: id => `Hãy sáng tác một bài thơ mới về mùa thu, mã ${id}.`,
            expectedSource: 'creative-boundary'
        },
        {
            name: 'emotional-share',
            build: id => `Tôi thấy buồn và bâng khuâng khi đọc bài thơ này, mã ${id}.`,
            expectedSource: 'dialogue-empathy'
        }
    ];

    const counts = Object.create(null);
    for (const scenario of scenarios) {
        for (let id = 1; id <= DISPATCH_COUNT / scenarios.length; id += 1) {
            const question = scenario.build(id);
            const result = await MocAI.dispatch(question);
            assert.equal(typeof result?.answer, 'string',
                `Mộc không trả về answer cho ${scenario.name} #${id}`);
            assert.ok(result.answer.trim().length > 0,
                `Mộc trả lời rỗng cho ${scenario.name} #${id}`);
            assert.equal(result.source, scenario.expectedSource,
                `Sai tuyến xử lý cho ${scenario.name} #${id}: ${result.source}`);
            assert.ok(result.source !== 'error', `Lỗi điều phối tại ${scenario.name} #${id}`);
            counts[scenario.name] = (counts[scenario.name] || 0) + 1;
        }
    }

    assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), DISPATCH_COUNT);
    console.log('[MOC-100K] full dispatch cases:', DISPATCH_COUNT);
    console.log('[MOC-100K] dispatch distribution:', counts);
});
