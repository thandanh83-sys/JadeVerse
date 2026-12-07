import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { NativeMocCore } from '../js/runtime/moc-core.js';
import { DataHub } from '../js/network/data-hub.js';

const readRepoFile = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function mockDataHub(replacements) {
    const originals = {};
    for (const [key, value] of Object.entries(replacements)) {
        originals[key] = DataHub[key];
        DataHub[key] = value;
    }
    return () => {
        for (const [key, value] of Object.entries(originals)) DataHub[key] = value;
    };
}

test('RAG tải metadata và nội dung chi tiết từ DataHub', async () => {
    const restore = mockDataHub({
        search: () => [{ id: 'fixture-work', title: 'Tác phẩm thử', type: 'tinh-hoa', content: 'Chỉ mục' }],
        getMetadata: () => ({ id: 'fixture-work', group: 'tinh-hoa', data: { title: 'Tác phẩm thử', author: 'Tác giả thử' } }),
        getDetail: async () => ({ content: 'Nội dung chi tiết đã lưu.' })
    });
    try {
        const records = await new RagEngine().retrieve('Tác phẩm thử');
        assert.equal(records.records.length, 1);
        assert.equal(records.records[0].data.author, 'Tác giả thử');
        assert.equal(records.records[0].content, 'Nội dung chi tiết đã lưu.');
    } finally { restore(); }
});

test('RAG trả lời bằng Native Mộc mà không khởi tạo mô hình hay Worker', async () => {
    const restore = mockDataHub({
        search: () => [{ id: 'fixture-work', title: 'Tác phẩm thử', type: 'tinh-hoa', content: 'Nội dung chi tiết.' }],
        getMetadata: () => ({ id: 'fixture-work', group: 'tinh-hoa', data: { title: 'Tác phẩm thử', desc: 'Mô tả có căn cứ.' } }),
        getDetail: async () => ({ content: 'Nội dung chi tiết đã lưu.' })
    });
    try {
        const engine = new RagEngine();
        let emitted = '';
        const result = await engine.ask('Nội dung Tác phẩm thử là gì?', { onToken: piece => { emitted += piece; } });
        assert.equal(result.source, 'moc-native-grounded');
        assert.match(result.answer, /\[fixture-work\]/);
        assert.equal(emitted, result.answer);
        assert.ok(engine.moc instanceof NativeMocCore);
    } finally { restore(); }
});

test('Mộc sở hữu một tuyến RAG tập trung; UI không chạy Hybrid/RAG lần hai', () => {
    const master = readRepoFile('../js/ai/moc-master.js');
    assert.match(master, /sharedRagEngine\.ask/);
    assert.match(master, /moc-rag-error/);
    const rag = readRepoFile('../js/runtime/rag-engine.js');
    assert.match(rag, /moc-rag-empty/);
    assert.match(master, /await this\.dispatch\(text,/);
    assert.doesNotMatch(master, /askHybrid|needsAgentFallback/);
});

test('Factoid, chuyên môn và tìm kiếm danh mục không phụ thuộc RAG', () => {
    assert.equal(RagEngine.isQuestion('Ai viết Truyện Kiều?'), false);
    assert.equal(RagEngine.isQuestion('Phân tích Truyện Kiều'), false);
    assert.equal(RagEngine.isQuestion('Truyện Kiều'), false);
    assert.equal(RagEngine.isQuestion('Xin chào'), true);
});
