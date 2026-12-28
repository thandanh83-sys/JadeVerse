import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { LocalAgentClient } from '../js/runtime/local-agent-client.js';
import { NativeMocCore } from '../js/runtime/moc-core.js';
import { DataHub } from '../js/network/data-hub.js';
import { STATE } from '../js/config.js';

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

test('DataHub RAG search ignores malformed records and non-string text fields', () => {
    const previousRecords = STATE.GLOBAL_RECORDS;
    const previousIndex = STATE.GLOBAL_INDEX;
    const validRecord = { id: 'valid-record', group: 'tinh-hoa', data: { id: 'valid-record', title: 'Truyện thử nghiệm', author: 42, desc: { unsafe: true }, tags: ['văn học', null, 7] } };
    STATE.GLOBAL_RECORDS = [
        null,
        { id: 'missing-data', group: 'tinh-hoa', data: null },
        { id: 'array-data', group: 'tinh-hoa', data: [] },
        validRecord
    ];
    STATE.GLOBAL_INDEX = new Map([[validRecord.id, validRecord]]);
    DataHub.clearCache();
    try {
        const results = DataHub.search('Truyện thử nghiệm');
        assert.equal(results.length, 1);
        assert.equal(results[0].id, 'valid-record');
        assert.equal(results[0].title, 'Truyện thử nghiệm');
        assert.equal(results[0].author, 'Khuyết danh');
        assert.equal(results[0].content, '');
        assert.deepEqual(DataHub.search(''), []);
    } finally {
        STATE.GLOBAL_RECORDS = previousRecords;
        STATE.GLOBAL_INDEX = previousIndex;
        DataHub.clearCache();
    }
});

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


test('Native evidence normalization preserves authorship fields and collection type', async () => {
    const { EvidenceEngine } = await import('../js/runtime/moc-core.js');
    const coAuthored = EvidenceEngine.select([{
        id: 'native-coauthored',
        title: 'Truyện đồng sáng tác',
        type: 'tinh-hoa',
        data: {
            title: 'Truyện đồng sáng tác',
            recordType: 'work',
            authors: ['Tác giả A', 'Tác giả B'],
            author: 'Tác giả A, Tác giả B',
            authorshipStatus: 'co-authored'
        }
    }], {
        normalized: 'truyen dong sang tac',
        tokens: ['truyen', 'dong', 'sang', 'tac'],
        compounds: [],
        contextEntityId: 'native-coauthored'
    });
    assert.equal(coAuthored.length, 1);
    assert.deepEqual(coAuthored[0].authors, ['Tác giả A', 'Tác giả B']);
    assert.match((await import('../js/ai/work-policy.js')).formatWorkAttribution(coAuthored[0]), /Đồng tác giả: Tác giả A, Tác giả B/);

    const legacyLinked = EvidenceEngine.select([{
        id: 'native-legacy-link',
        title: 'Bản ghi liên kết cũ',
        type: 'tinh-hoa',
        data: {
            title: 'Bản ghi liên kết cũ',
            recordType: 'work',
            author: 'Tác giả C',
            authorId: 'author-c'
        }
    }], {
        normalized: 'ban ghi lien ket cu',
        tokens: ['ban', 'ghi', 'lien', 'ket', 'cu'],
        compounds: [],
        contextEntityId: 'native-legacy-link'
    });
    assert.equal(legacyLinked.length, 1);
    assert.equal(legacyLinked[0].authorId, 'author-c');
    assert.match((await import('../js/ai/work-policy.js')).formatWorkAttribution(legacyLinked[0]), /chưa có trạng thái xác minh tác quyền tường minh/);

    const collection = EvidenceEngine.select([{
        id: 'native-collection',
        title: 'Tuyển tập chủ đề',
        type: 'tinh-hoa',
        data: {
            title: 'Tuyển tập chủ đề',
            recordType: 'collection',
            author: 'Nhiều tác giả',
            authorshipStatus: 'verified'
        }
    }], {
        normalized: 'tuyen tap chu de',
        tokens: ['tuyen', 'tap', 'chu', 'de'],
        compounds: [],
        contextEntityId: 'native-collection'
    });
    assert.equal(collection.length, 1);
    assert.equal(collection[0].recordType, 'collection');
    const { SynthesisEngine, ReasoningEngine } = await import('../js/runtime/moc-core.js');
    assert.match(SynthesisEngine.compose({
        supported: true,
        evidence: collection,
        intent: 'lookup',
        relations: { authors: [], eras: [], sharedGenres: [] }
    }), /Bản ghi nhóm chủ đề hoặc tuyển tập/);

    const collectionComparison = ReasoningEngine.evaluate(
        { normalized: 'so sanh', intent: 'comparison', facet: 'comparative', mood: 'trung_tinh' },
        [
            { ...coAuthored[0], recordType: 'work', author: 'Tác giả A', authorshipStatus: 'verified', authorshipStatusPresent: true },
            { ...collection[0], author: 'Tác giả A', authorshipStatus: 'verified', authorshipStatusPresent: true }
        ]
    );
    assert.equal(collectionComparison.relations.sameAuthor, false,
        'a collection must not count as a single-author work in comparison relations');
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
        assert.doesNotMatch(result.answer, /\[fixture-work\]/);
        assert.match(result.answer, /Tác phẩm thử/);
        assert.match(result.answer, /trạng thái quyền: unknown/);
        assert.doesNotMatch(result.answer, /Nội dung chi tiết/);
        assert.equal(emitted, result.answer);
        assert.ok(engine.moc instanceof NativeMocCore);
    } finally { restore(); }
});

test('Local Python runtime is not contacted unless the user explicitly opts in', async () => {
    const originalFetch = globalThis.fetch;
    const originalOptIn = globalThis.MOC_LOCAL_AGENT_ENABLED;
    let fetchCalled = false;
    delete globalThis.MOC_LOCAL_AGENT_ENABLED;
    globalThis.fetch = async () => {
        fetchCalled = true;
        throw new Error('The local runtime must not be probed by default.');
    };
    LocalAgentClient.reset();
    try {
        const result = await LocalAgentClient.ask('Bài thơ A');
        assert.equal(result, null);
        assert.equal(fetchCalled, false);
    } finally {
        globalThis.fetch = originalFetch;
        if (originalOptIn === undefined) delete globalThis.MOC_LOCAL_AGENT_ENABLED;
        else globalThis.MOC_LOCAL_AGENT_ENABLED = originalOptIn;
        LocalAgentClient.reset();
    }
});

test('Cancelling one caller does not abort a shared local-agent session request', async () => {
    const originalFetch = globalThis.fetch;
    const originalOptIn = globalThis.MOC_LOCAL_AGENT_ENABLED;
    globalThis.MOC_LOCAL_AGENT_ENABLED = true;
    LocalAgentClient.reset();

    let sessionCalls = 0;
    let sessionSignal = null;
    let resolveSession;
    const askQueries = [];
    globalThis.fetch = (url, options = {}) => {
        if (String(url).endsWith('/v1/session')) {
            sessionCalls += 1;
            sessionSignal = options.signal;
            return new Promise((resolve, reject) => {
                resolveSession = resolve;
                options.signal?.addEventListener('abort', () => {
                    const error = new Error('session request aborted');
                    error.name = 'AbortError';
                    reject(error);
                }, { once: true });
            });
        }
        if (String(url).endsWith('/v1/ask')) {
            const contract = JSON.parse(options.body).input_contract;
            askQueries.push(contract.original_query);
            return Promise.resolve({
                ok: true,
                json: async () => ({
                    version: 'moc.local-response.v1',
                    result: { answer: 'Python answer for ' + contract.original_query }
                })
            });
        }
        throw new Error('Unexpected URL');
    };

    const cancelled = new AbortController();
    const first = LocalAgentClient.ask('Câu hỏi thứ nhất', {
        signal: cancelled.signal,
        inputContract: { version: 'moc.input.v2', original_query: 'Câu hỏi thứ nhất' }
    });
    const second = LocalAgentClient.ask('Câu hỏi thứ hai', {
        inputContract: { version: 'moc.input.v2', original_query: 'Câu hỏi thứ hai' }
    });
    cancelled.abort();
    resolveSession({
        ok: true,
        json: async () => ({ version: 'moc.local-session.v1', token: 't'.repeat(40) })
    });

    try {
        const [firstResult, secondResult] = await Promise.all([first, second]);
        assert.equal(firstResult, null, 'the cancelled caller must not submit its ask');
        assert.equal(secondResult.answer, 'Python answer for Câu hỏi thứ hai');
        assert.equal(sessionCalls, 1, 'concurrent callers must share one session negotiation');
        assert.equal(sessionSignal.aborted, false, 'the shared session request must outlive one caller');
        assert.deepEqual(askQueries, ['Câu hỏi thứ hai']);
    } finally {
        globalThis.fetch = originalFetch;
        if (originalOptIn === undefined) delete globalThis.MOC_LOCAL_AGENT_ENABLED;
        else globalThis.MOC_LOCAL_AGENT_ENABLED = originalOptIn;
        LocalAgentClient.reset();
    }
});

test('Cancelling an in-flight local ask does not poison the next request', async () => {
    const originalFetch = globalThis.fetch;
    const originalOptIn = globalThis.MOC_LOCAL_AGENT_ENABLED;
    globalThis.MOC_LOCAL_AGENT_ENABLED = true;
    LocalAgentClient.reset();

    let sessionCalls = 0;
    const askQueries = [];
    let markFirstAskStarted;
    const firstAskStarted = new Promise(resolve => { markFirstAskStarted = resolve; });
    globalThis.fetch = (url, options = {}) => {
        if (String(url).endsWith('/v1/session')) {
            sessionCalls += 1;
            return Promise.resolve({
                ok: true,
                json: async () => ({ version: 'moc.local-session.v1', token: 't'.repeat(40) })
            });
        }
        if (String(url).endsWith('/v1/ask')) {
            const query = JSON.parse(options.body).input_contract.original_query;
            askQueries.push(query);
            if (query === 'Câu hỏi bị hủy') {
                return new Promise((_resolve, reject) => {
                    options.signal?.addEventListener('abort', () => {
                        const error = new Error('ask cancelled');
                        error.name = 'AbortError';
                        reject(error);
                    }, { once: true });
                    markFirstAskStarted();
                });
            }
            return Promise.resolve({
                ok: true,
                json: async () => ({
                    version: 'moc.local-response.v1',
                    result: { answer: 'Agent vẫn hoạt động.' }
                })
            });
        }
        throw new Error('Unexpected URL');
    };

    const controller = new AbortController();
    const cancelledAsk = LocalAgentClient.ask('Câu hỏi bị hủy', {
        signal: controller.signal,
        inputContract: { version: 'moc.input.v2', original_query: 'Câu hỏi bị hủy' }
    });

    try {
        await firstAskStarted;
        controller.abort();
        assert.equal(await cancelledAsk, null);
        const nextResult = await LocalAgentClient.ask('Câu hỏi tiếp theo', {
            inputContract: { version: 'moc.input.v2', original_query: 'Câu hỏi tiếp theo' }
        });
        assert.equal(nextResult.answer, 'Agent vẫn hoạt động.');
        assert.equal(sessionCalls, 1, 'the valid session must be retained after caller cancellation');
        assert.deepEqual(askQueries, ['Câu hỏi bị hủy', 'Câu hỏi tiếp theo']);
    } finally {
        globalThis.fetch = originalFetch;
        if (originalOptIn === undefined) delete globalThis.MOC_LOCAL_AGENT_ENABLED;
        else globalThis.MOC_LOCAL_AGENT_ENABLED = originalOptIn;
        LocalAgentClient.reset();
    }
});

test('RAG ưu tiên Python local runtime khi loopback bridge được kết nối', async () => {
    const originalFetch = globalThis.fetch;
    const originalSearch = DataHub.search;
    const originalOptIn = globalThis.MOC_LOCAL_AGENT_ENABLED;
    globalThis.MOC_LOCAL_AGENT_ENABLED = true;
    LocalAgentClient.reset();
    let dataHubCalled = false;
    globalThis.fetch = async (url, options = {}) => {
        if (String(url).endsWith('/v1/session')) {
            return { ok: true, json: async () => ({
                version: 'moc.local-session.v1', token: 't'.repeat(40)
            }) };
        }
        if (String(url).endsWith('/v1/ask')) {
            assert.equal(options.method, 'POST');
            assert.match(options.headers.Authorization, /^Bearer /);
            const body = JSON.parse(options.body);
            assert.deepEqual(Object.keys(body), ['input_contract']);
            assert.equal(body.input_contract.version, 'moc.input.v2');
            assert.equal(body.input_contract.original_query, 'Bài thơ A');
            assert.equal(body.input_contract.intent, 'search');
            assert.ok(Array.isArray(body.input_contract.entities));
            return { ok: true, json: async () => ({
                version: 'moc.local-response.v1',
                result: {
                    answer: 'Câu trả lời từ Python local runtime.',
                    intent: 'lookup', confidence: 0.9, verified: true,
                    attestation: { version: 'moc.attestation.v1' }, sources: []
                }
            }) };
        }
        throw new Error('Unexpected URL');
    };
    DataHub.search = () => { dataHubCalled = true; return []; };
    try {
        const result = await new RagEngine().ask('Bài thơ A');
        assert.equal(result.source, 'moc-python-local-agent');
        assert.equal(result.answer, 'Câu trả lời từ Python local runtime.');
        assert.equal(result.evidenceContract, null);
        assert.equal(dataHubCalled, false);
    } finally {
        globalThis.fetch = originalFetch;
        DataHub.search = originalSearch;
        if (originalOptIn === undefined) delete globalThis.MOC_LOCAL_AGENT_ENABLED;
        else globalThis.MOC_LOCAL_AGENT_ENABLED = originalOptIn;
        LocalAgentClient.reset();
    }
});

test('Mộc sở hữu một tuyến RAG tập trung; UI không chạy Hybrid/RAG lần hai', () => {
    const master = readRepoFile('../js/ai/moc-master.js');
    assert.match(master, /invokeCapability\('system:moc-rag', 'ask'/);
    assert.doesNotMatch(master, /sharedRagEngine\.ask/);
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
    assert.equal(RagEngine.isQuestion('Cảm ơn'), true);
});
