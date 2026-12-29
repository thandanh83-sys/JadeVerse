import test from 'node:test';
import assert from 'node:assert/strict';

import { MocAI } from '../js/ai/moc-master.js';
import { MocCapabilityMap, MocCapabilityRegistry } from '../js/ai/capabilities/index.js';
import { AnalysisCapability } from '../js/ai/capabilities/analysis.js';
import { resolveAndFetch } from '../js/ai/core.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { DialogueEngine } from '../js/ai/dialogue-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { STATE } from '../js/config.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { RagEngine } from '../js/runtime/rag-engine.js';

test('Sync ledger caches undefined, detects re-entrancy, and shares errors with both sync and async callers', async () => {
    let syncCalls = 0;
    const syncService = {
        undef() {
            syncCalls += 1;
            return undefined;
        },
        reentrant(ctx) {
            return MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'reentrant', [ctx], {
                requestContext: ctx.requestContext,
                target: 'loop'
            });
        },
        failOnce() {
            syncCalls += 1;
            throw new Error('sync-boom');
        }
    };
    MocAI.registerSystemModule('moc-sync-fixture', syncService, {
        path: 'tests/fixtures/moc-sync.js',
        methods: ['undef', 'reentrant', 'failOnce']
    });

    const ctx1 = MocAI.createRequestContext('sync-undef');
    assert.equal(MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'undef', [], { requestContext: ctx1, target: 'u' }), undefined);
    assert.equal(MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'undef', [], { requestContext: ctx1, target: 'u' }), undefined);
    assert.equal(syncCalls, 1, 'undefined result must be cached instead of re-executing');

    const ctx2 = MocAI.createRequestContext('sync-reentrant');
    assert.throws(
        () => MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'reentrant', [{ requestContext: ctx2 }], {
            requestContext: ctx2,
            target: 'loop'
        }),
        /already running in this request/
    );

    const ctx3 = MocAI.createRequestContext('sync-fail-share');
    assert.throws(
        () => MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'failOnce', [], { requestContext: ctx3, target: 'err' }),
        /sync-boom/
    );
    assert.throws(
        () => MocAI.invokeCapabilitySync('system:moc-sync-fixture', 'failOnce', [], { requestContext: ctx3, target: 'err' }),
        /sync-boom/
    );
    await assert.rejects(
        MocAI.invokeCapability('system:moc-sync-fixture', 'failOnce', [], { requestContext: ctx3, target: 'err' }),
        /sync-boom/
    );
    assert.equal(syncCalls, 2, 'failed sync call must not re-run when shared by sync or async caller');
});

test('MocAI.invokeCapability rejects immediately with AbortError when signal is already aborted', async () => {
    let called = false;
    MocAI.registerSystemModule('moc-abort-fixture', {
        async work() {
            called = true;
            return { ok: true };
        }
    }, {
        path: 'tests/fixtures/moc-abort.js',
        methods: ['work']
    });

    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
        MocAI.invokeCapability('system:moc-abort-fixture', 'work', [], { signal: controller.signal }),
        err => err?.name === 'AbortError'
    );
    assert.equal(called, false);
});

test('resolveAndFetch forwards AbortSignal to DataHub.getDetail and rethrows AbortError', async () => {
    const controller = new AbortController();
    let seenSignal = null;
    const mockHub = {
        getMetadata: () => ({ id: 'work-abort', group: 'tinh-hoa', data: { id: 'work-abort', title: 'Tác phẩm' } }),
        resolveIdFromQuery: () => null,
        getDetail: async (_id, opts = {}) => {
            seenSignal = opts.signal || null;
            controller.abort();
            const err = new Error('aborted detail');
            err.name = 'AbortError';
            throw err;
        }
    };

    await assert.rejects(
        resolveAndFetch('work-abort', { dataHub: mockHub, signal: controller.signal }),
        err => err?.name === 'AbortError'
    );
    assert.equal(seenSignal, controller.signal);
});

test('MocAI.dispatch propagates AbortError from deep pipeline capabilities and returns moc-rag-cancelled', async () => {
    const originalGetWorkInfo = MocCapabilityMap.literature.getWorkInfo;
    const originalGetDetail = DataHub.getDetail;
    const originalGetMetadata = DataHub.getMetadata;
    const controller = new AbortController();

    DataHub.getMetadata = id => id === 'abort-work'
        ? { id: 'abort-work', group: 'tinh-hoa', data: { id: 'abort-work', title: 'Truyện Kiều' } }
        : originalGetMetadata.call(DataHub, id);
    DataHub.getDetail = async (_id, opts = {}) => {
        if (opts.signal) {
            controller.abort();
            const err = new Error('aborted during detail fetch');
            err.name = 'AbortError';
            throw err;
        }
        return { content: 'fallback' };
    };
    MocCapabilityMap.literature.getWorkInfo = async (_input, context = {}) => {
        const res = await resolveAndFetch('abort-work', {
            dataHub: context?.mocServices?.dataHub || DataHub,
            signal: context?.signal || context?.requestContext?.signal
        });
        return res ? { ok: true, record: res.record, detail: res.detail } : { ok: false };
    };

    try {
        const result = await MocAI.dispatch('Phân tích Truyện Kiều', { signal: controller.signal });
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
    } finally {
        MocCapabilityMap.literature.getWorkInfo = originalGetWorkInfo;
        DataHub.getDetail = originalGetDetail;
        DataHub.getMetadata = originalGetMetadata;
    }
});

test('MocAI.dispatch does not persist moc-rag-error results into MemoryEngine', async () => {
    const originalAsk = RagEngine.prototype.ask;
    const originalSave = MemoryEngine.saveTurn;
    let savedTurns = 0;

    RagEngine.prototype.ask = async () => ({
        answer: 'Không truy xuất được.',
        detail: 'Simulated failure',
        source: 'moc-rag-error',
        meta: []
    });
    MemoryEngine.saveTurn = () => {
        savedTurns += 1;
        return true;
    };

    try {
        const result = await MocAI.dispatch('Nguồn nào xác nhận tác phẩm này?');
        assert.equal(result.source, 'moc-rag-error');
        assert.equal(savedTurns, 0, 'moc-rag-error must not be saved into conversation history');
    } finally {
        RagEngine.prototype.ask = originalAsk;
        MemoryEngine.saveTurn = originalSave;
    }
});

test('MocAI preserves RAG abstention and never replaces it with catalog metadata', async () => {
    const originalAsk = RagEngine.prototype.ask;
    const originalResolve = DataHub.resolveIdFromQuery;
    const originalMetadata = DataHub.getMetadata;
    const originalDetail = DataHub.getDetail;
    const originalSave = MemoryEngine.saveTurn;
    const forbiddenCalls = [];
    const statuses = ['moc-rag-empty', 'moc-rag-error', 'moc-rag-degraded'];
    let ragCompleted = false;

    DataHub.resolveIdFromQuery = async (...args) => {
        if (ragCompleted) {
            forbiddenCalls.push(['resolveIdFromQuery', ...args]);
            return { id: 'work-a', group: 'tinh-hoa' };
        }
        return originalResolve.apply(DataHub, args);
    };
    DataHub.getMetadata = (...args) => {
        if (ragCompleted) {
            forbiddenCalls.push(['getMetadata', ...args]);
            return { id: 'work-a', group: 'tinh-hoa', data: { id: 'work-a', title: 'Truyện Kiều' } };
        }
        return originalMetadata.apply(DataHub, args);
    };
    DataHub.getDetail = (...args) => {
        if (ragCompleted) {
            forbiddenCalls.push(['getDetail', ...args]);
            return { content: 'Nội dung chi tiết' };
        }
        return originalDetail.apply(DataHub, args);
    };
    MemoryEngine.saveTurn = (...args) => {
        if (ragCompleted) {
            forbiddenCalls.push(['saveTurn']);
            return true;
        }
        return originalSave.apply(MemoryEngine, args);
    };

    try {
        for (const source of statuses) {
            ragCompleted = false;
            RagEngine.prototype.ask = async () => {
                ragCompleted = true;
                return {
                    answer: 'Không đủ bằng chứng để xác minh Truyện Kiều.',
                    source,
                    meta: [],
                    ...(source === 'moc-rag-degraded' ? { datahubStatus: 'degraded' } : {})
                };
            };
            const result = await MocAI.dispatch('Nguồn nào xác nhận Truyện Kiều?');
            assert.equal(result.source, source, source);
        }
        assert.deepEqual(forbiddenCalls, [], 'abstention results must not be upgraded from a title-only catalogue lookup or saved as answers');
    } finally {
        RagEngine.prototype.ask = originalAsk;
        DataHub.resolveIdFromQuery = originalResolve;
        DataHub.getMetadata = originalMetadata;
        DataHub.getDetail = originalDetail;
        MemoryEngine.saveTurn = originalSave;
    }
});

test('SmartInputParser.parse forwards options (mocServices) to character specialDetector', () => {
    const info = MocCapabilityRegistry.getCapabilityInfo('character');
    const original = info.specialDetector;
    let receivedOptions = null;
    const sentinelServices = { dataHub: {} };
    info.specialDetector = (_text, options) => {
        receivedOptions = options;
        return null;
    };
    try {
        SmartInputParser.parse('Nguyễn Du là ai', { mocServices: sentinelServices });
        assert.equal(receivedOptions?.mocServices, sentinelServices);
    } finally {
        info.specialDetector = original;
    }
});

test('AnalysisCapability.analyze rejects array input instead of treating it as a work object', async () => {
    const result = await AnalysisCapability.analyze(['not', 'a', 'work']);
    assert.equal(result.source, 'analysis');
    assert.equal(result._raw.strength, 'Yếu');
    assert.match(result.answer, /Chưa có đủ nội dung để phân tích/);
});

test('DialogueEngine logs knowledge gaps and suppresses follow-ups on RAG empty/error/cancelled states', () => {
    const gaps = [];
    const memory = {
        resolveContext: () => null,
        logKnowledgeGap: query => {
            gaps.push(query);
            return true;
        }
    };

    DialogueEngine.processConversation('Câu hỏi 1', { source: 'moc-rag-empty', answer: 'Không đủ căn cứ.' }, { mocServices: { memory } });
    DialogueEngine.processConversation('Câu hỏi 2', { source: 'moc-rag-error', answer: 'Lỗi truy xuất.' }, { mocServices: { memory } });
    DialogueEngine.processConversation('Câu hỏi 3', { source: 'agent-guided-search', answer: 'Chưa tìm thấy dữ liệu đủ phù hợp.' }, { mocServices: { memory } });
    DialogueEngine.processConversation('Câu hỏi 4', { source: 'moc-rag-degraded', answer: 'DataHub gặp lỗi.' }, { mocServices: { memory } });

    assert.deepEqual(gaps, ['Câu hỏi 1', 'Câu hỏi 2', 'Câu hỏi 3', 'Câu hỏi 4']);
    assert.equal(DialogueEngine.generateFollowUp({ source: 'moc-rag-error', answer: 'x' }), '');
    assert.equal(DialogueEngine.generateFollowUp({ source: 'moc-rag-degraded', answer: 'x' }), '');
    assert.equal(DialogueEngine.generateFollowUp({ source: 'moc-rag-cancelled', answer: '' }), '');
    assert.equal(DialogueEngine.generateFollowUp({ source: 'moc-verification-fallback', answer: 'x' }), '');
});

import { OutputAI } from '../js/ai/output-ai.js';
import { VDSearchEngine } from '../js/search.js';

test('Batch 2: RagEngine.retrieve và DataHub.search đi qua system:search trên cùng một RequestContext ledger', async () => {
    const originalSearch = VDSearchEngine.search;
    const originalGetMetadata = DataHub.getMetadata;
    const originalGetDetail = DataHub.getDetail;
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const searchCalls = [];
    const indexedWork = {
        id: 'work-unify-1',
        group: 'tinh-hoa',
        data: {
            id: 'work-unify-1',
            title: 'Bình Ngô đại cáo',
            author: 'Nguyễn Trãi',
            desc: 'Áng thiên cổ hùng văn.',
            file: 'van/tac-pham/danh-gia/van-chinh-luan/work-unify-1.json',
            categoryId: 'van-chinh-luan',
            loai_hinh: 'van-chinh-luan',
            genreIds: [],
            referenceStatus: 'verified'
        }
    };
    STATE.GLOBAL_RECORDS = [indexedWork];
    STATE.GLOBAL_INDEX = new Map([[indexedWork.id, indexedWork]]);

    VDSearchEngine.search = query => {
        searchCalls.push(query);
        return [{ id: 'work-unify-1', group: 'tinh-hoa', score: 1 }];
    };
    DataHub.getMetadata = id => id === 'work-unify-1'
        ? {
            id: 'work-unify-1',
            group: 'tinh-hoa',
            data: { id: 'work-unify-1', title: 'Bình Ngô đại cáo', author: 'Nguyễn Trãi', desc: 'Áng thiên cổ hùng văn.' }
        }
        : originalGetMetadata.call(DataHub, id);
    DataHub.getDetail = async id => id === 'work-unify-1'
        ? { content: 'Việc nhân nghĩa cốt ở yên dân.' }
        : originalGetDetail.call(DataHub, id);

    try {
        const ctx1 = MocAI.createRequestContext('Tìm tác phẩm chính luận');
        const retrieved = await MocAI.invokeCapability(
            'system:moc-rag',
            'retrieve',
            [
                'Tìm tác phẩm chính luận',
                {
                    requestContext: ctx1,
                    invokeCapability: (id, method, args, opts) => MocAI.invokeCapability(id, method, args, { ...opts, requestContext: ctx1 })
                }
            ],
            { requestContext: ctx1, target: 'Tìm tác phẩm chính luận' }
        );

        assert.equal(retrieved.records.length, 1);
        assert.equal(retrieved.records[0].id, 'work-unify-1');
        assert.ok(ctx1.capabilityLedger.has('system:moc-rag:retrieve:Tìm tác phẩm chính luận'));
        assert.ok(ctx1.capabilityLedger.has('system:data-hub:search:Tìm tác phẩm chính luận'));
        assert.ok(ctx1.capabilityLedger.has('system:search:search:Tìm tác phẩm chính luận'));
        assert.ok(ctx1.capabilityLedger.has('system:data-hub:getMetadata:work-unify-1'));
        assert.ok(ctx1.capabilityLedger.has('system:data-hub:getDetail:work-unify-1'));

        const ctx2 = MocAI.createRequestContext('Direct DataHub search');
        const directHits = await MocAI.invokeCapability('system:data-hub', 'search', ['Nguyễn Trãi'], { requestContext: ctx2 });
        assert.equal(directHits.length, 1);
        assert.ok(ctx2.capabilityLedger.has('system:data-hub:search:Nguyễn Trãi'));
        assert.ok(ctx2.capabilityLedger.has('system:search:search:Nguyễn Trãi'));
        assert.deepEqual(searchCalls, ['Tìm tác phẩm chính luận', 'Nguyễn Trãi']);
    } finally {
        VDSearchEngine.search = originalSearch;
        DataHub.getMetadata = originalGetMetadata;
        DataHub.getDetail = originalGetDetail;
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});

test('Batch 1: OutputAI.render đưa DialogueEngine (resolveContext & logKnowledgeGap) vào chung RequestContext ledger', async () => {
    const requestContext = MocAI.createRequestContext('Output dialogue test');
    const container = { innerHTML: '', querySelector: () => null };
    const query = 'Chi tiết này chưa có trong kho?';
    const result = {
        answer: 'Chưa tìm thấy bản ghi đủ liên quan trong dữ liệu Văn Hiến.',
        source: 'moc-rag-empty',
        meta: []
    };

    await MocAI.invokeCapability(
        'system:moc-output',
        'render',
        [container, result, query, { requestContext }],
        { requestContext, target: query }
    );

    assert.match(container.innerHTML, /ask-result/);
    assert.ok(requestContext.capabilityLedger.has(`system:moc-output:render:${query}`));
    assert.ok(requestContext.capabilityLedger.has(`system:moc-memory:resolveContext:${query}`));
    assert.ok(requestContext.capabilityLedger.has(`system:moc-memory:logKnowledgeGap:${query}`));
    // Ensure OutputAI module usage passes static import check
    assert.equal(typeof OutputAI.render, 'function');
});

test('Batch 3: Toàn bộ system modules có allowlist chuẩn qua Mộc và từ chối method chưa đăng ký', async () => {
    const expectedModules = {
        offline: ['downloadAllOffline', 'cancelDownload', 'clearOfflineData', 'checkStorageSize'],
        diagnostics: ['runFullDiagnosis', 'auditStaticFiles', 'auditNetwork', 'auditWorks', 'auditAuthors', 'auditDictionaryDB', 'auditAIPipeline'],
        contemplative: ['generate'],
        'ui-renderer': ['initMainFilters', 'renderHeritage', 'renderEncyclopedia', 'searchEncyclopedia', 'filterMainCategory', 'filterSubGenre', 'filterEncyclopediaGroup', 'changePage'],
        'ui-search': ['handleSmartSearch', 'resetSearchState', 'cancelSmartSearch'],
        'moc-native-core': ['answer'],
        network: ['bootstrap', 'debug'],
        'application-index': ['buildGlobalIndex'],
        'system-footprint': ['loadSystemFootprint', 'getFileFootprint', 'getSystemFootprintSummary'],
        'background-support': ['startBackgroundSupport', 'getBackgroundSupportStatus', 'stopBackgroundSupport']
    };

    for (const [moduleId, methods] of Object.entries(expectedModules)) {
        const registered = MocAI.getSystemCapabilityMethods(moduleId);
        for (const method of methods) {
            assert.ok(registered.includes(method), `${moduleId} thiếu method ${method}`);
        }
    }

    const offlineCtx = MocAI.createRequestContext('cancel-offline');
    MocAI.invokeCapabilitySync('system:offline', 'cancelDownload', [], {
        requestContext: offlineCtx,
        target: 'offline-library'
    });
    assert.ok(offlineCtx.capabilityLedger.has('system:offline:cancelDownload:offline-library'));

    const contemplativeCtx = MocAI.createRequestContext('contemplative-poem');
    const questions = MocAI.invokeCapabilitySync('system:contemplative', 'generate', ['Trăm năm trong cõi người ta', {}], {
        requestContext: contemplativeCtx,
        target: 'Truyện Kiều'
    });
    assert.ok(Array.isArray(questions));
    assert.ok(contemplativeCtx.capabilityLedger.has('system:contemplative:generate:Truyện Kiều'));

    await assert.rejects(
        MocAI.invokeCapability('system:offline', 'unregisteredMethod', []),
        /chưa được Mộc đăng ký/
    );
    await assert.rejects(
        MocAI.invokeCapability('system:contemplative', 'unregisteredMethod', []),
        /chưa được Mộc đăng ký/
    );
});

test('Concurrent same-key capability invocations share single execution and errors do not poison new requests', async () => {
    let calls = 0;
    let shouldFail = true;
    MocAI.registerSystemModule('moc-concurrency-fixture', {
        async run(value) {
            calls += 1;
            await new Promise(resolve => setTimeout(resolve, 10));
            if (shouldFail) throw new Error('transient-failure');
            return { value, calls };
        }
    }, {
        path: 'tests/fixtures/moc-concurrency.js',
        methods: ['run']
    });

    const failingCtx = MocAI.createRequestContext('fail-concurrent');
    const results = await Promise.allSettled([
        MocAI.invokeCapability('system:moc-concurrency-fixture', 'run', ['a'], { requestContext: failingCtx, target: 'shared' }),
        MocAI.invokeCapability('system:moc-concurrency-fixture', 'run', ['a'], { requestContext: failingCtx, target: 'shared' })
    ]);
    assert.equal(results[0].status, 'rejected');
    assert.equal(results[1].status, 'rejected');
    assert.equal(calls, 1, 'concurrent callers in the same request must deduplicate');

    shouldFail = false;
    const freshCtx = MocAI.createRequestContext('success-concurrent');
    const [r1, r2] = await Promise.all([
        MocAI.invokeCapability('system:moc-concurrency-fixture', 'run', ['b'], { requestContext: freshCtx, target: 'shared' }),
        MocAI.invokeCapability('system:moc-concurrency-fixture', 'run', ['b'], { requestContext: freshCtx, target: 'shared' })
    ]);
    assert.deepEqual(r1, { value: 'b', calls: 2 });
    assert.deepEqual(r2, { value: 'b', calls: 2 });
    assert.equal(calls, 2, 'fresh request must recover cleanly after prior request failure');
});
