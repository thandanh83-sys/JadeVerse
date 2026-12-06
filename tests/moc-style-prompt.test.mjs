import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    buildCompactStyledPrompt,
    buildStyledSystemPrompt
} from '../js/ai/moc-style.js';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('compact Mộc prompt contains the concise Văn Đạo rules and three maintained examples', () => {
    const compact = buildCompactStyledPrompt();
    const full = buildStyledSystemPrompt();

    assert.equal(typeof compact, 'string');
    assert.ok(compact.length > 0);
    assert.match(compact, /Xưng "Ta" và gọi người dùng là "Bạn"/);
    assert.match(compact, /Không chấm điểm hoặc phán xét tác phẩm/);
    assert.match(compact, /Không bịa dữ kiện, nguồn hoặc trích dẫn/);
    assert.match(compact, /Hôm nay tôi buồn/);
    assert.match(compact, /Truyện Kiều nói về gì/);
    assert.match(compact, /Thơ lục bát là gì/);
    assert.equal((compact.match(/^Hỏi:/gm) || []).length, 3);
    assert.ok(compact.length < full.length, 'compact prompt must be shorter than the full RAG style prompt');
    assert.ok(compact.length <= 12000, 'compact prompt must fit the worker custom-prompt safety limit');
});

test('Bói Thơ sends the compact style prompt as the fourth argument in the active advice flow', () => {
    const main = readRepoFile('../js/main.js');
    const helperStart = main.indexOf('async function generateMocAdvice');
    const randomPoemStart = main.indexOf('async function randomPoem');
    assert.ok(helperStart >= 0, 'generateMocAdvice must exist');
    assert.ok(randomPoemStart > helperStart, 'randomPoem must follow the advice helper');

    const adviceHelper = main.slice(helperStart, randomPoemStart);
    assert.match(main, /import \{ buildCompactStyledPrompt \} from '\.\/ai\/moc-style\.js';/);
    assert.match(adviceHelper, /const styledSystemPrompt = buildCompactStyledPrompt\(\);/);
    assert.match(adviceHelper, /moc\.generate\([\s\S]*?'fate',\s*styledSystemPrompt\s*\)/);
    assert.match(main.slice(randomPoemStart), /generateMocAdvice\(aiTextEl, randomWork, fortuneInfo\);/);
});

test('LLM client queue and worker preserve the custom system prompt end to end', () => {
    const client = readRepoFile('../js/runtime/llm-client.js');
    const worker = readRepoFile('../js/runtime/llm.worker.js');

    assert.match(client, /generate\(instruction,\s*onToken,\s*context\s*=\s*'default',\s*systemPrompt\s*=\s*null\)/);
    assert.match(client, /systemPrompt:\s*typeof systemPrompt === 'string' \? systemPrompt : null/);
    assert.match(client, /systemPrompt:\s*job\.systemPrompt/);
    assert.match(worker, /generate\(id,\s*payload\.instruction,\s*payload\.genId,\s*payload\.context,\s*payload\.systemPrompt\)/);
    assert.match(worker, /const effectiveSystemPrompt = customSystemPrompt/);
    assert.match(worker, /\{ role: 'system', content: effectiveSystemPrompt \}/);
});
