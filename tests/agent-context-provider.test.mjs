import test from 'node:test';
import assert from 'node:assert/strict';

import { AgentMap } from '../js/ai/agents/index.js';
import { DataHub } from '../js/network/data-hub.js';
import { enrichContextWithAgents } from '../js/ai/agent-context-provider.js';

function replaceMethod(target, methodName, replacement) {
    const descriptor = Object.getOwnPropertyDescriptor(target, methodName);
    target[methodName] = replacement;

    return () => {
        if (descriptor) Object.defineProperty(target, methodName, descriptor);
        else delete target[methodName];
    };
}

test('agent context provider obtains relationship context through KnowledgeAgent', async () => {
    const relationGraph = {
        author: { title: 'Nguyễn Du', name: 'Nguyễn Du' },
        relatedWorks: [
            { title: 'Lục Vân Tiên' },
            { title: 'Chinh phụ ngâm' }
        ]
    };
    const requestedIds = [];

    const restore = [
        replaceMethod(DataHub, 'getGraph', id => {
            requestedIds.push(id);
            return relationGraph;
        }),
        replaceMethod(AgentMap.literature, 'findAuthor', async () => null),
        replaceMethod(AgentMap.history, 'analyze', async () => null),
        replaceMethod(AgentMap.character, 'analyze', async () => null)
    ];

    try {
        assert.equal(await AgentMap.knowledge.getRelationGraph('   '), null);

        const context = await enrichContextWithAgents(
            [{ id: 'fixture-work', title: 'Tác phẩm thử nghiệm', content: '' }],
            'một truy vấn kiểm thử'
        );

        assert.deepEqual(requestedIds, ['fixture-work']);
        assert.match(context, /\[Quan hệ\]: tác giả Nguyễn Du/);
        assert.match(context, /cùng thể loại: Lục Vân Tiên, Chinh phụ ngâm/);
    } finally {
        for (const restoreMethod of restore.reverse()) restoreMethod();
    }
});

test('agent context provider selects the first valid indexed record as activeEntity', async () => {
    let activeEntity = null;
    const restore = replaceMethod(AgentMap.literature, 'findAuthor', async (query, context) => {
        activeEntity = context.activeEntity;
        return { answer: 'Hồ sơ tác giả thử nghiệm đã được tìm thấy.' };
    });
    try {
        const context = await enrichContextWithAgents([
            null,
            { id: 42, title: 'ID sai kiểu', content: {} },
            { id: 'fixture-valid', title: 'Bản ghi hợp lệ', content: { unsafe: true } }
        ], 'truy vấn thử nghiệm');
        assert.equal(activeEntity.id, 'fixture-valid');
        assert.match(context, /Hồ sơ tác giả thử nghiệm/);
    } finally {
        restore();
    }
});
