import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { RagEngine } from '../js/runtime/rag-engine.js';
import { buildRagStylePrompt } from '../js/ai/moc-style.js';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('RAG keeps its prompt bounded while preserving the user question and source IDs', () => {
    const engine = new RagEngine();
    const records = Array.from({ length: 12 }, (_, index) => ({
        id: `work-${index + 1}`,
        title: `Tác phẩm ${index + 1}`,
        author: 'Tác giả kiểm thử',
        content: 'Nội dung tác phẩm đã được kiểm tra. '.repeat(40)
    }));

    const context = engine.buildContext(records);
    assert.ok(context.length <= 1200);
    assert.match(context, /\[BẢN GHI ID: work-1\]/);
    assert.match(context, /Tên: Tác phẩm 1/);
    assert.match(context, /Tác giả: Tác giả kiểm thử/);

    const question = 'Ai viết Truyện Kiều?';
    const prompt = engine.buildPrompt(question, 'Dữ liệu tham chiếu. '.repeat(500), {
        conversationContext: 'Ngữ cảnh cũ. '.repeat(100),
        agentEnrichment: '[Văn học]: Dữ liệu agent. '.repeat(100)
    });

    assert.ok(prompt.includes(question), 'the original user question must never be removed');
    assert.ok(prompt.length < 3000, 'the assembled RAG user prompt should stay within its character budget');
    assert.ok(prompt.includes('Dẫn ID dạng [id]'));
    assert.ok(prompt.includes('không bổ sung kiến thức ngoài'));
});

test('RAG style prompt is compact and does not carry few-shot examples', () => {
    const prompt = buildRagStylePrompt();
    assert.ok(prompt.length < 300);
    assert.match(prompt, /xưng "Ta"/);
    assert.match(prompt, /gọi người dùng là "Bạn"/);
    assert.doesNotMatch(prompt, /Hỏi:|Đáp:|VÍ DỤ/);
});

test('Mộc is optional in the UI and failures fall back to MasterAI dispatch', () => {
    const master = readRepoFile('../js/ai/master.js');
    const rag = readRepoFile('../js/runtime/rag-engine.js');
    const agents = readRepoFile('../js/ai/agent-context-provider.js');

    assert.match(master, /Văn Hiến · Tra cứu tri thức/);
    assert.doesNotMatch(master, /Mộc · Tra cứu dữ liệu|Mộc đang tra cứu dữ liệu Văn Hiến/);
    assert.match(master, /needsAgentFallback/);
    assert.match(master, /moc-rag-error/);
    assert.match(master, /moc-rag-empty/);
    assert.match(master, /result = await this\.dispatch\(text\)/);

    assert.match(rag, /buildRagStylePrompt\(\)/);
    assert.match(rag, /MAX_CONTEXT_CHARS = 1200/);
    assert.match(rag, /safeAgentEnrichment = fitText\(agentEnrichment, 360\)/);
    assert.match(agents, /MAX_AGENT_CONTEXT_CHARS = 360/);
});

test('factoid and multi-agent questions do not depend on the Mộc RAG route', () => {
    assert.equal(RagEngine.isQuestion('Ai viết Truyện Kiều?'), false);
    assert.equal(RagEngine.isQuestion('Phân tích Truyện Kiều'), false);
    assert.equal(RagEngine.isQuestion('Truyện Kiều'), false);
    assert.equal(RagEngine.isQuestion('Xin chào'), true);
});
