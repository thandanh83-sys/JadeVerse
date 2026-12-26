import test from 'node:test';
import assert from 'node:assert/strict';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { MocAI } from '../js/ai/moc-master.js';

test('RAG passes resolved conversation context into Native Mộc', async () => {
    const engine=new RagEngine();
    engine.retrieve=async query=>({records:[{id:'work-a',title:'Truyện A',type:'tinh-hoa',data:{title:'Truyện A',desc:'Hồ sơ thử nghiệm.'}}]});
    let received=null;
    engine.moc={answer:(question,records,context)=>{received={question,records,context};return {
        answer:'Truyện A [work-a]. Hồ sơ thử nghiệm.',source:'moc-native-grounded',meta:[],evidenceIds:['work-a']
    };}};
    const result=await engine.ask('Ý nghĩa nhan đề của tác phẩm này?',{
        resolveConversationContext:()=>({retrievalQuery:'Truyện A Ý nghĩa nhan đề',targetEntity:{id:'work-a',name:'Truyện A'},conversationContext:'Follow-up'})
    });
    assert.equal(result.source,'moc-native-grounded');
    assert.equal(received.context.targetEntity.id,'work-a');
    assert.equal(received.question,'Ý nghĩa nhan đề của tác phẩm này?');
});

test('RAG supports the synchronous DataHub resolver compatibility path', async () => {
    const original = {
        resolveIdFromPath: DataHub.resolveIdFromPath,
        resolveIdFromQuery: DataHub.resolveIdFromQuery,
        search: DataHub.search,
        getMetadata: DataHub.getMetadata,
        getDetail: DataHub.getDetail
    };
    const calls = [];
    DataHub.resolveIdFromPath = query => {
        calls.push(['resolvePath', query]);
        return null;
    };
    DataHub.resolveIdFromQuery = query => {
        calls.push(['resolve', query]);
        return null;
    };
    DataHub.search = async query => {
        calls.push(['search', query]);
        return [{ id: 'sync-resolver-work', title: 'Tác phẩm đồng bộ', type: 'tinh-hoa' }];
    };
    DataHub.getMetadata = id => ({
        id, group: 'tinh-hoa', data: { id, title: 'Tác phẩm đồng bộ', desc: 'Mô tả có căn cứ.' }
    });
    DataHub.getDetail = async () => ({ content: 'Nội dung chi tiết.' });
    try {
        const result = await new RagEngine().retrieve('Câu hỏi chưa resolve trực tiếp');
        assert.equal(result.records.length, 1);
        assert.equal(result.records[0].id, 'sync-resolver-work');
        assert.deepEqual(calls.map(call => call[0]), ['resolvePath', 'resolve', 'search']);
    } finally {
        Object.assign(DataHub, original);
        DataHub.clearCache();
    }
});

test('RAG prefers full metadata content over a short search excerpt', async () => {
    const original = {
        search: DataHub.search,
        getMetadata: DataHub.getMetadata,
        getDetail: DataHub.getDetail
    };
    DataHub.search = async () => [{
        id: 'work-rag-content',
        title: 'Truyện A',
        type: 'tinh-hoa',
        content: 'Đoạn mô tả ngắn.'
    }];
    DataHub.getMetadata = () => ({
        data: { title: 'Truyện A', content: 'Toàn văn gốc đầy đủ để đối chiếu.' }
    });
    DataHub.getDetail = async () => ({});
    try {
        const result = await new RagEngine().retrieve('Truyện A');
        assert.equal(result.records[0].content, 'Toàn văn gốc đầy đủ để đối chiếu.');
    } finally {
        Object.assign(DataHub, original);
        DataHub.clearCache();
    }
});

test('Production RAG delegates search, metadata and detail reads through the Mộc invocation gateway', async () => {
    const calls = [];
    const requestContext = MocAI.createRequestContext('RAG gateway fixture');
    const engine = new RagEngine();
    const records = [{
        id: 'gateway-rag-work',
        title: 'Tác phẩm qua cổng Mộc',
        type: 'tinh-hoa',
        content: 'Trích đoạn.'
    }];
    const invokeCapability = async (capabilityId, methodName, args, options) => {
        calls.push({ capabilityId, methodName, args, options });
        if (methodName === 'resolveIdFromPath') return null;
        if (methodName === 'resolveIdFromQuery') return null;
        if (methodName === 'search') return records;
        if (methodName === 'getMetadata') return {
            id: args[0], group: 'tinh-hoa',
            data: { title: 'Tác phẩm qua cổng Mộc', content: 'Toàn văn đối chiếu.' }
        };
        if (methodName === 'getDetail') return { content: 'Chi tiết đầy đủ.' };
        if (methodName === 'getWorkContent') return null;
        if (methodName === 'getGraph') return null;
        throw new Error('Unexpected capability method: ' + methodName);
    };
    const result = await engine.retrieve('Tác phẩm qua cổng Mộc', {
        requestContext, invokeCapability
    });
    assert.equal(result.records.length, 1);
    assert.equal(result.records[0].content, 'Chi tiết đầy đủ.');
    assert.deepEqual(calls.map(call => [call.capabilityId, call.methodName]), [
        ['system:data-hub', 'resolveIdFromPath'],
        ['system:data-hub', 'resolveIdFromQuery'],
        ['system:data-hub', 'search'],
        ['system:data-hub', 'getMetadata'],
        ['system:data-hub', 'getDetail'],
        ['system:data-hub', 'getWorkContent'],
        ['system:data-hub', 'getGraph']
    ]);
    assert.ok(calls.every(call => call.options.requestContext === requestContext));
    const searchCall = calls.find(call => call.methodName === 'search');
    assert.equal(searchCall.args[1].requestContext, requestContext,
        'RAG must forward the request context into DataHub so it can invoke Search through Mộc');
});

test('Production RAG resolves a named work before broad search', async () => {
    const requestContext = MocAI.createRequestContext('Nguồn nào xác nhận thông tin về Truyện Kiều?');
    const calls = [];
    const engine = new RagEngine();
    const result = await engine.retrieve('Nguồn nào xác nhận thông tin về Truyện Kiều?', {
        requestContext,
        invokeCapability: async (capabilityId, methodName, args, options) => {
            calls.push({ capabilityId, methodName, args, options });
            if (methodName === 'resolveIdFromPath') return null;
            if (methodName === 'resolveIdFromQuery') {
                return { id: 'truyen-kieu', group: 'tinh-hoa' };
            }
            if (methodName === 'getMetadata') {
                return {
                    id: 'truyen-kieu',
                    group: 'tinh-hoa',
                    data: { title: 'Truyện Kiều', the_loai: ['Truyện thơ Nôm', 'Lục bát'] }
                };
            }
            if (methodName === 'getDetail') return { content: 'Hồ sơ gốc của Truyện Kiều.' };
            if (methodName === 'getWorkContent') return null;
            if (methodName === 'getGraph') return null;
            if (methodName === 'search') {
                return [{ id: 'tac-gia-aesop', title: 'Aesop', type: 'ky-tai' }];
            }
            throw new Error('Unexpected DataHub method: ' + methodName);
        }
    });

    assert.deepEqual(result.records.map(record => record.id), ['truyen-kieu']);
    assert.equal(result.records[0].title, 'Truyện Kiều');
    assert.equal(calls[0].methodName, 'resolveIdFromPath');
    assert.equal(calls[1].methodName, 'resolveIdFromQuery');
    assert.equal(requestContext.activeEntity?.id, 'truyen-kieu',
        'A uniquely resolved title must become the focal entity for conversation memory');
    assert.equal(calls.some(call => call.methodName === 'search'), false,
        'A uniquely resolved title must not be displaced by unrelated broad-search results');
    assert.ok(calls.every(call => call.options.requestContext === requestContext));
});

test('RAG reports retrieval failures separately from an empty search result', async () => {
    const originalSearch = DataHub.search;
    DataHub.search = async () => { throw new Error('DataHub unavailable'); };
    try {
        const result = await new RagEngine().ask('Tra cứu Truyện A');
        assert.equal(result.source, 'moc-rag-error');
        assert.match(result.detail, /DataHub unavailable/);
    } finally {
        DataHub.search = originalSearch;
    }
});

test('RagEngine.isQuestion reuses the intent already parsed by Mộc', () => {
    const originalParse = SmartInputParser.parse;
    SmartInputParser.parse = () => {
        throw new Error('RAG must not parse the same request a second time.');
    };
    try {
        assert.equal(RagEngine.isQuestion('Tác phẩm thời nhà Lê', {
            intent: 'find-works-by-era',
            isFactoid: false,
            isDeepQuery: false
        }), false);
    } finally {
        SmartInputParser.parse = originalParse;
    }
});


test('RAG returns a cancelled result when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    let progressCalls = 0;
    let tokenCalls = 0;
    const result = await new RagEngine().ask('Câu hỏi đã bị hủy', {
        signal: controller.signal,
        onProgress: () => { progressCalls += 1; },
        onToken: () => { tokenCalls += 1; }
    });
    assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
    assert.equal(progressCalls, 0);
    assert.equal(tokenCalls, 0);
});

test('RAG discards a retrieval result if cancellation occurs while DataHub search is pending', async () => {
    const originalSearch = DataHub.search;
    const controller = new AbortController();
    let resolveSearch;
    let answerCalls = 0;
    let tokenCalls = 0;
    DataHub.search = () => new Promise(resolve => { resolveSearch = resolve; });
    const engine = new RagEngine();
    engine.moc = { answer: () => { answerCalls += 1; return { answer: 'Không được phát câu trả lời cũ.' }; } };
    try {
        const pending = engine.ask('Câu hỏi đang truy xuất', {
            signal: controller.signal,
            onToken: () => { tokenCalls += 1; }
        });
        while (!resolveSearch) await new Promise(resolve => setImmediate(resolve));
        controller.abort();
        resolveSearch([{
            id: 'cancelled-search-record',
            title: 'Bản ghi thử',
            type: 'work',
            content: 'Nội dung đã truy xuất nhưng yêu cầu bị hủy.'
        }]);
        const result = await pending;
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
        assert.equal(answerCalls, 0, 'Native Mộc must not reason over a superseded retrieval');
        assert.equal(tokenCalls, 0, 'Cancelled RAG must not emit an answer');
    } finally {
        DataHub.search = originalSearch;
    }
});

test('RAG propagates cancellation from a pending detail fetch without emitting a partial answer', async () => {
    const original = {
        search: DataHub.search,
        getMetadata: DataHub.getMetadata,
        getDetail: DataHub.getDetail
    };
    const controller = new AbortController();
    let signalDetailStarted;
    const detailStarted = new Promise(resolve => { signalDetailStarted = resolve; });
    let tokenCalls = 0;
    DataHub.search = async () => [{
        id: 'cancelled-detail-record',
        title: 'Hồ sơ thử',
        type: 'tinh-hoa',
        content: 'Trích đoạn ngắn.'
    }];
    DataHub.getMetadata = () => ({
        id: 'cancelled-detail-record',
        group: 'tinh-hoa',
        data: { title: 'Hồ sơ thử' }
    });
    DataHub.getDetail = (_id, { signal } = {}) => new Promise((resolve, reject) => {
        signalDetailStarted();
        const abort = () => reject(Object.assign(new Error('Detail fetch aborted.'), { name: 'AbortError' }));
        if (signal?.aborted) abort();
        else signal?.addEventListener('abort', abort, { once: true });
    });
    try {
        const pending = new RagEngine().ask('Câu hỏi cần hồ sơ chi tiết', {
            signal: controller.signal,
            onToken: () => { tokenCalls += 1; }
        });
        await detailStarted;
        controller.abort();
        const result = await pending;
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
        assert.equal(tokenCalls, 0);
    } finally {
        Object.assign(DataHub, original);
        DataHub.clearCache();
    }
});


test('Mộc preserves the RAG cancellation result instead of normalizing it into an error answer', async () => {
    const originalAsk = RagEngine.prototype.ask;
    let calls = 0;
    RagEngine.prototype.ask = async () => {
        calls += 1;
        return { answer: '', source: 'moc-rag-cancelled', meta: [] };
    };
    try {
        const result = await MocAI.dispatch('Nguồn nào xác nhận thông tin về Truyện Kiều?');
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
        assert.equal(calls, 1, 'The source-verification request should use Mộc-owned RAG');
    } finally {
        RagEngine.prototype.ask = originalAsk;
    }
});

test('Mộc returns cancellation when a RAG AbortError occurs', async () => {
    const originalAsk = RagEngine.prototype.ask;
    RagEngine.prototype.ask = async () => {
        throw Object.assign(new Error('Request aborted.'), { name: 'AbortError' });
    };
    try {
        const result = await MocAI.dispatch('Nguồn nào xác nhận thông tin về Truyện Kiều?');
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
    } finally {
        RagEngine.prototype.ask = originalAsk;
    }
});


test('Mộc stops an already-aborted request before parsing or invoking RAG', async () => {
    const originalAsk = RagEngine.prototype.ask;
    const controller = new AbortController();
    controller.abort();
    let calls = 0;
    RagEngine.prototype.ask = async () => {
        calls += 1;
        return { answer: 'Không được chạy.', source: 'moc-native-grounded', meta: [] };
    };
    try {
        const result = await MocAI.dispatch('Nguồn nào xác nhận thông tin về Truyện Kiều?', {
            signal: controller.signal
        });
        assert.deepEqual(result, { answer: '', source: 'moc-rag-cancelled', meta: [] });
        assert.equal(calls, 0, 'An already-aborted request must not start RAG');
    } finally {
        RagEngine.prototype.ask = originalAsk;
    }
});


test('RAG merges grounded query variants without duplicating DataHub records', async () => {
    const requestContext = MocAI.createRequestContext('Tìm hiểu tác phẩm A của Nguyễn Du');
    const calls = [];
    const engine = new RagEngine();
    const invokeCapability = async (capabilityId, methodName, args, options) => {
        calls.push({ capabilityId, methodName, args, options });
        if (methodName === 'resolveIdFromQuery') return null;
        if (methodName === 'search') {
            if (args[0] === 'Tìm hiểu tác phẩm A của Nguyễn Du') {
                return [
                    { id: 'work-a', title: 'Tác phẩm A', type: 'triet-thuyet' },
                    { id: 'work-b', title: 'Tác phẩm B', type: 'triet-thuyet' }
                ];
            }
            if (args[0] === 'Nguyễn Du') {
                return [
                    { id: 'work-b', title: 'Tác phẩm B', type: 'triet-thuyet' },
                    { id: 'author-a', title: 'Nguyễn Du', type: 'ky-tai' }
                ];
            }
            return [{ id: 'work-c', title: 'Tác phẩm C', type: 'triet-thuyet' }];
        }
        if (methodName === 'getMetadata') {
            const id = args[0];
            return {
                id,
                group: id === 'author-a' ? 'ky-tai' : 'triet-thuyet',
                data: { title: id === 'author-a' ? 'Nguyễn Du' : `Hồ sơ ${id}` }
            };
        }
        if (methodName === 'getDetail') return {};
        if (methodName === 'getGraph') return null;
        throw new Error('Unexpected DataHub method: ' + methodName);
    };

    const result = await engine.retrieve('Tìm hiểu tác phẩm A của Nguyễn Du', {
        requestContext,
        invokeCapability,
        queryVariants: ['Tìm hiểu tác phẩm A của Nguyễn Du', 'Nguyễn Du', 'Tác phẩm A']
    });

    assert.deepEqual(result.records.map(record => record.id), ['work-a', 'work-b', 'author-a', 'work-c']);
    const searches = calls.filter(call => call.methodName === 'search');
    assert.deepEqual(searches.map(call => call.args[0]), [
        'Tìm hiểu tác phẩm A của Nguyễn Du',
        'Nguyễn Du',
        'Tác phẩm A'
    ]);
    assert.ok(searches.every(call => call.options.requestContext === requestContext));
    assert.ok(searches.every(call => call.args[1].requestContext === requestContext));
});


test('RAG expands explicit author graph relations through DataHub metadata', async () => {
    const requestContext = MocAI.createRequestContext('Liệt kê tác phẩm của tác giả A');
    const calls = [];
    const engine = new RagEngine();
    const metadata = {
        'author-a': { group: 'ky-tai', data: { title: 'Tác giả A', name: 'Tác giả A' } },
        'work-confirmed': { group: 'tinh-hoa', data: { title: 'Tác phẩm đã xác nhận', authorId: 'author-a', authorshipStatus: 'verified' } },
        'work-attributed': { group: 'tinh-hoa', data: { title: 'Tác phẩm quy thuộc truyền thống', traditionalAttributionId: 'author-a', authorshipStatus: 'disputed' } },
        'work-candidate': { group: 'tinh-hoa', data: { title: 'Tác phẩm ứng viên', attributionCandidateId: 'author-a', authorshipStatus: 'unverified' } }
    };
    const invokeCapability = async (capabilityId, methodName, args, options) => {
        calls.push({ capabilityId, methodName, args, options });
        if (methodName === 'resolveIdFromQuery') return { id: 'author-a', group: 'ky-tai' };
        if (methodName === 'getMetadata') {
            const item = metadata[args[0]];
            return item ? { id: args[0], ...item } : null;
        }
        if (methodName === 'getDetail') return { content: `Nội dung hồ sơ ${args[0]}.` };
        if (methodName === 'getGraph') {
            assert.equal(args[0], 'author-a');
            return {
                works: [{ id: 'work-confirmed' }],
                attributedWorks: [{ id: 'work-attributed' }],
                unverifiedAttributions: [{ id: 'work-candidate' }]
            };
        }
        throw new Error('Unexpected DataHub method: ' + methodName);
    };

    const result = await engine.retrieve('Liệt kê tác phẩm của tác giả A', {
        requestContext,
        invokeCapability
    });

    assert.deepEqual(result.records.map(record => record.id), [
        'author-a', 'work-confirmed'
    ]);
    assert.equal(result.records[1].data.authorshipStatus, 'verified');
    assert.ok(!result.records.some(record => record.id === 'work-attributed'),
        'traditional disputed attribution must not be treated as confirmed authorship');
    assert.ok(!result.records.some(record => record.id === 'work-candidate'),
        'unverified candidate attribution must not enter the verified graph evidence lane');
    assert.ok(calls.some(call => call.methodName === 'getGraph'));
    assert.ok(calls.every(call => call.options.requestContext === requestContext));
});
