import test from 'node:test';
import assert from 'node:assert/strict';

import { OutputAI } from '../js/ai/output-ai.js';

const REJECTION_MESSAGE = 'Mộc chưa thể hiển thị nội dung vừa tạo vì cách diễn đạt chưa đáp ứng nguyên tắc tôn trọng và không phán xét.';

test('OutputAI accepts a neutral, contemplative answer', () => {
    const answer = 'Ta tự hỏi, hình ảnh mùa xuân đang mở ra điều gì trong câu thơ?';
    const result = OutputAI.validateAnswerForDisplay(answer);

    assert.equal(result.valid, true);
    assert.equal(result.answer, answer);
    assert.deepEqual(result.failures, []);
});

test('OutputAI blocks judgmental language instead of expecting nonexistent cleanedText', () => {
    const result = OutputAI.validateAnswerForDisplay('Bài thơ này dở và vô nghĩa.');

    assert.equal(result.valid, false);
    assert.equal(result.answer, REJECTION_MESSAGE);
    assert.ok(result.failures.some(failure => failure.criterion === 'tone'));
});

test('OutputAI blocks unsupported empty praise', () => {
    const result = OutputAI.validateAnswerForDisplay('Tác phẩm này rất hay.');

    assert.equal(result.valid, false);
    assert.equal(result.answer, REJECTION_MESSAGE);
    assert.ok(result.failures.some(failure => failure.criterion === 'specificity'));
});

test('OutputAI does not treat every quoted phrase as evidence without a source text', () => {
    const answer = 'Ta tự hỏi: "Ta sẽ bắt đầu từ đâu?"';
    const result = OutputAI.validateAnswerForDisplay(answer);

    assert.equal(result.valid, true);
    assert.equal(result.answer, answer);
});

test('render validates commentary fallback before inserting it into the page', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null
    };

    OutputAI.render(container, {
        answer: ' ',
        commentary: 'Nhận xét này thật tầm thường.'
    }, 'Hãy nhận xét');

    assert.ok(container.innerHTML.includes(REJECTION_MESSAGE));
    assert.ok(!container.innerHTML.includes('tầm thường'));
});
