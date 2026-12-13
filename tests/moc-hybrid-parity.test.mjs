import test from 'node:test';
import assert from 'node:assert/strict';
import { MocAI } from '../js/ai/moc-master.js';
import { MocCapabilityMap } from '../js/ai/capabilities/index.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { DataHub } from '../js/network/data-hub.js';
import { askHybrid } from '../js/ai/moc-hybrid.js';

async function withMethod(target, key, implementation, callback) {
    const original = target[key];
    target[key] = implementation;
    try { return await callback(); }
    finally { target[key] = original; }
}

async function withMemory(callback) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, String(value))
        }
    });
    try { return await callback(); }
    finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
}

test('Hybrid tier 1: author lookup is handled by Mộc Knowledge capability', async () => {
    await withMemory(async () => {
        const parsed = SmartInputParser.parse('Nguyễn Du là ai?');
        assert.ok(['factoid', 'search'].includes(parsed.intent));
        const result = await withMethod(MocCapabilityMap.knowledge, 'getAuthorInfo', async () => ({
            answer: 'Hồ sơ thử nghiệm: Nguyễn Du là tác giả được ghi nhận trong dữ liệu.',
            source: 'knowledge',
            meta: [{ id: 'fixture-author-nguyen-du', title: 'Nguyễn Du' }]
        }), () => MocAI.dispatch('Nguyễn Du là ai?'));
        assert.match(result.answer, /Nguyễn Du/);
        assert.equal(result.meta[0]?.id, 'fixture-author-nguyen-du');
    });
});

test('Hybrid tier 1: author-work listing is handled by Mộc Knowledge capability', async () => {
    await withMemory(async () => {
        const parsed = SmartInputParser.parse('Các tác phẩm của Nguyễn Du');
        assert.equal(parsed.intent, 'list-author-works');
        assert.ok(
            parsed.understanding.semanticAxis.entities.some(entity => entity.id === 'tac-gia-nguyen-du'),
            'The named author must be available in the semantic entity list before routing'
        );
        let received = '';
        const result = await withMethod(MocCapabilityMap.knowledge, 'listAuthorWorks', async query => {
            received = query;
            return { answer: 'Theo hồ sơ của Nguyễn Du, tác phẩm được ghi nhận trong fixture là Truyện Kiều.', source: 'knowledge', meta: [{ id: 'fixture-work', title: 'Truyện Kiều' }] };
        }, () => MocAI.dispatch('Các tác phẩm của Nguyễn Du'));
        assert.ok(received);
        assert.match(result.answer, /Truyện Kiều/);
        assert.equal(result.meta[0]?.id, 'fixture-work');
    });
});

test('Hybrid tier 1: genre lookup is handled by Mộc Literature capability', async () => {
    await withMemory(async () => {
        const result = await withMethod(MocCapabilityMap.literature, 'defineGenre', async () => ({
            answer: 'Thể loại được ghi trong dữ liệu thử nghiệm.',
            source: 'literature',
            meta: [{ id: 'fixture-genre', title: 'Truyện thơ Nôm' }]
        }), () => MocAI.dispatch('Thể loại của Truyện Kiều là gì?'));
        assert.match(result.answer, /Thể loại/);
        assert.equal(result.meta[0]?.id, 'fixture-genre');
    });
});

test('Hybrid tier 2: nationality lookup is handled by Mộc Knowledge capability', async () => {
    await withMemory(async () => {
        assert.equal(SmartInputParser.parse('Nhà văn Pháp').intent, 'find-authors-by-nationality');
        let received = '';
        const result = await withMethod(MocCapabilityMap.knowledge, 'findAuthorsByNationality', async query => {
            received = query;
            return { answer: 'Tác giả có quốc tịch Pháp trong dữ liệu thử nghiệm.', source: 'knowledge', meta: [{ id: 'fixture-author-fr' }] };
        }, () => MocAI.dispatch('Nhà văn Pháp'));
        assert.ok(received);
        assert.match(result.answer, /quốc tịch Pháp/);
        assert.equal(result.meta[0]?.id, 'fixture-author-fr');
    });
});

test('Hybrid tier 2: mood recommendations reuse DataHub inside Mộc pipeline', async () => {
    await withMemory(async () => {
        const parsed = SmartInputParser.parse('Gợi ý tác phẩm buồn');
        assert.equal(parsed.intent, 'recommend');
        assert.ok(parsed.mood);
        const fixture = [{ id: 'fixture-mood-work', title: 'Khúc hát trầm', author: 'Tác giả thử' }];
        const result = await withMethod(DataHub, 'getWorksByMood', mood => {
            assert.equal(mood, parsed.mood);
            return fixture;
        }, () => MocAI.dispatch('Gợi ý tác phẩm buồn'));
        assert.equal(result.source, 'smart-recommendation');
        assert.equal(result.meta[0]?.id, 'fixture-mood-work');
    });
});

test('Hybrid tier 3: RAG requests enter Mộc unified dispatcher', async () => {
    await withMemory(async () => {
        const result = await askHybrid('Hãy giải thích vì sao văn học thường phản ánh xã hội.');
        assert.equal(result.orchestration, 'moc-unified');
        assert.equal(typeof result.answer, 'string');
        assert.ok(result.answer.trim());
        assert.notEqual(result.source, 'moc-rag-error');
    });
});

test('Legacy Hybrid adapter cannot create a second router or answer cache', async () => {
    const source = (await import('node:fs')).readFileSync(new URL('../js/ai/moc-hybrid.js', import.meta.url), 'utf8');
    assert.match(source, /MocAI\.dispatch/);
    assert.doesNotMatch(source, /answerCache|TEMPLATES|tryAgentResponse|tryInstantResponse|new RagEngine/);
});
