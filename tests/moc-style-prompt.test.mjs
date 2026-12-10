import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { buildStyledSystemPrompt } from '../js/ai/moc-style.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Native Mộc Core trả lời bằng dữ kiện và không cần mô hình', () => {
    const result = new NativeMocCore().answer('Giới thiệu tác giả này', [{
        id: 'author-sample', title: 'Tác giả thử', type: 'ky-tai',
        data: { title: 'Tác giả thử', nationality: 'Việt Nam', bio: 'Thông tin tiểu sử có trong hồ sơ.' }
    }]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.match(result.answer, /Tác giả thử \[author-sample\]/);
    assert.match(result.answer, /Việt Nam/);
    assert.match(result.answer, /Thông tin tiểu sử/);
});

test('Production không khởi động hoặc import Wllama runtime', () => {
    const main = read('../js/main.js');
    const rag = read('../js/runtime/rag-engine.js');
    assert.doesNotMatch(main, /getSharedMocAI|llm-client\.js|Bắt đầu tải ngầm Mộc AI/);
    assert.doesNotMatch(rag, /getSharedMocAI|llm-client\.js|Wllama|Hugging Face|enrichContextWithAgents/);
    assert.match(rag, /getNativeMocCore/);
    assert.equal(RagEngine.isQuestion('Xin chào'), true);
});

test('Wllama client và worker được loại khỏi runtime', () => {
    assert.throws(() => read('../js/runtime/llm.worker.js'));
    assert.throws(() => read('../js/runtime/llm-client.js'));
});

test('styled system prompt declares Mộc identity once without duplicate instruction', () => {
    assert.equal((buildStyledSystemPrompt().match(/Bạn là Mộc/g) || []).length, 1);
});


test('Mộc style prompt uses Mộc as first person and standardizes author headings', () => {
    const prompt = buildStyledSystemPrompt();
    assert.ok(prompt.includes('Tự xưng là \\"Mộc\\"'));
    assert.ok(prompt.includes('Tác giả [Họ tên]'));
    assert.ok(prompt.includes('Tuyệt đối không tự xưng là \\"Ta\\"'));
});
