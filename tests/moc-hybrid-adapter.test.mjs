import test from 'node:test';
import assert from 'node:assert/strict';

import { MocAI } from '../js/ai/moc-master.js';
import { askHybrid, clearHybridCache } from '../js/ai/moc-hybrid.js';

test('legacy adapter validates empty and non-string questions without dispatching', async () => {
    const original = MocAI.dispatch;
    let calls = 0;
    MocAI.dispatch = async () => { calls++; return { answer: 'unexpected' }; };
    try {
        const invalid = await askHybrid(null);
        const empty = await askHybrid('   ');
        assert.equal(invalid.isError, true);
        assert.equal(invalid.source, 'legacy-adapter-invalid-input');
        assert.equal(empty.isError, true);
        assert.equal(empty.source, 'legacy-adapter-empty-input');
        assert.equal(calls, 0);
    } finally {
        MocAI.dispatch = original;
    }
});

test('legacy adapter trims input and adds metadata without discarding caller options', async () => {
    const original = MocAI.dispatch;
    let receivedQuery;
    let receivedOptions;
    const onProgress = () => {};
    MocAI.dispatch = async (query, options) => {
        receivedQuery = query;
        receivedOptions = options;
        return { answer: 'Mộc result', source: 'moc-test', meta: [] };
    };
    try {
        const result = await askHybrid('  Câu hỏi kiểm thử  ', {
            onProgress,
            metadata: { requestKind: 'test' }
        });
        assert.equal(receivedQuery, 'Câu hỏi kiểm thử');
        assert.equal(receivedOptions.onProgress, onProgress);
        assert.deepEqual(receivedOptions.metadata, {
            requestKind: 'test',
            legacyAdapter: true,
            adapterVersion: '2.0.0'
        });
        assert.equal(result.source, 'moc-test');
    } finally {
        MocAI.dispatch = original;
    }
});

test('legacy adapter converts unexpected dispatcher exceptions into a stable fallback', async () => {
    const original = MocAI.dispatch;
    MocAI.dispatch = async () => { throw new Error('private internal detail'); };
    try {
        const result = await askHybrid('Câu hỏi kiểm thử');
        assert.equal(result.isError, true);
        assert.equal(result.source, 'legacy-adapter-fallback');
        assert.equal(result.detail, 'legacy-adapter-dispatch-failed');
        assert.doesNotMatch(result.answer, /private internal detail/);
    } finally {
        MocAI.dispatch = original;
    }
});

test('clearHybridCache delegates to Mộc data cache and never clears conversation memory', async () => {
    const originalClearDataCache = MocAI.clearDataCache;
    const originalClearConversationMemory = MocAI.clearConversationMemory;
    let dataCacheCalls = 0;
    let memoryCalls = 0;
    MocAI.clearDataCache = () => { dataCacheCalls++; };
    MocAI.clearConversationMemory = () => { memoryCalls++; return true; };
    try {
        assert.equal(await clearHybridCache(), true);
        assert.equal(dataCacheCalls, 1);
        assert.equal(memoryCalls, 0);
    } finally {
        MocAI.clearDataCache = originalClearDataCache;
        MocAI.clearConversationMemory = originalClearConversationMemory;
    }
});

test('clearHybridCache reports unavailable or failing invalidation APIs', async () => {
    const original = MocAI.clearDataCache;
    try {
        MocAI.clearDataCache = undefined;
        assert.equal(await clearHybridCache(), false);
        MocAI.clearDataCache = () => { throw new Error('cache failure'); };
        assert.equal(await clearHybridCache(), false);
    } finally {
        MocAI.clearDataCache = original;
    }
});
