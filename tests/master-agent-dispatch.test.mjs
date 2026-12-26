import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { MocCapabilityMap, MocCapabilityRegistry } from '../js/ai/capabilities/index.js';
import { MasterAI, MocAI } from '../js/ai/moc-master.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { askHybrid, clearHybridCache } from '../js/ai/moc-hybrid.js';

async function withCapabilityMethod(capabilityId, methodName, implementation, callback) {
    const capability = MocCapabilityMap[capabilityId];
    assert.ok(capability, `Missing registered capability: ${capabilityId}`);
    const original = capability[methodName];
    capability[methodName] = implementation;
    try {
        return await callback();
    } finally {
        capability[methodName] = original;
    }
}

async function withDataHubMethods(replacements, callback) {
    const originals = Object.keys(replacements).map(name => [name, DataHub[name]]);
    try {
        Object.assign(DataHub, replacements);
        return await callback();
    } finally {
        for (const [name, original] of originals) DataHub[name] = original;
        clearHybridCache();
    }
}

async function withMemoryStorage(callback) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => values.has(key) ? values.get(key) : null,
            setItem: (key, value) => values.set(key, String(value))
        }
    });
    try {
        return await callback(values);
    } finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
}

test('SmartInputParser recognizes History era and historical-context intents', () => {
    assert.equal(MasterAI.parseIntent('Tác phẩm thời nhà Lê').intent, 'find-works-by-era');
    assert.equal(MasterAI.parseIntent('Tác giả thời nhà Trần').intent, 'find-authors-by-era');
    const context = MasterAI.parseIntent('Truyện Kiều viết thời nào');
    assert.equal(context.intent, 'get-historical-context');
    assert.equal(context.facetQuery, 'truyen kieu');
});

test('Common factoid questions bypass Mộc and use the existing literature capability', async () => {

test('Mộc identifies an author-works follow-up as a list-author-works request', () => {
    const parsed = MasterAI.parseIntent('đã viết nhưng tác phẩm nào');
    assert.equal(parsed.intent, 'list-author-works');
    assert.equal(parsed.isFactoid, true);
});

test('Mộc returns the original input in its no-answer fallback when the author is not in memory', async () => {
    await withMemoryStorage(async () => {
        MemoryEngine.clear();
        const input = 'đã viết nhưng tác phẩm nào';
        const result = await MocAI.dispatch(input);
        assert.equal(result.source, 'moc-answer-unavailable');
        assert.equal(result.answer, `Mộc hiện tại chưa thể trả lời “${input}”.`);
        assert.doesNotMatch(result.answer, /da viet nhung tac pham nao/);
    });
});

    const parsed = MasterAI.parseIntent('Ai viết Truyện Kiều?');
    assert.equal(parsed.intent, 'factoid');
    assert.equal(parsed.isFactoid, true);
    assert.equal(parsed.coreKeyword, 'truyen kieu');
    assert.equal(RagEngine.isQuestion('Ai viết Truyện Kiều?'), false);

    let received = '';
    const result = await withCapabilityMethod('literature', 'findAuthor', async keyword => {
        received = keyword;
        return {
            answer: 'Theo bản ghi đã tra cứu, tác giả được ghi nhận là Nguyễn Du.',
            source: 'literature',
            meta: [{ id: 'fixture-truyen-kieu', title: 'Truyện Kiều' }]
        };
    }, () => MasterAI.dispatch('Ai viết Truyện Kiều?'));

    assert.equal(received, 'truyen kieu');
    assert.equal(result.source, 'literature');
    assert.match(result.answer, /Nguyễn Du/);
    assert.equal(result.meta[0]?.id, 'fixture-truyen-kieu');
});

test('MasterAI dispatches History work-era intent through MocCapabilityRegistry', async () => {
    let received = '';
    const result = await withCapabilityMethod('history', 'findWorksByEra', async query => {
        received = query;
        return { answer: 'History route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Tác phẩm thời nhà Lê'));

    assert.equal(received, 'nha le');
    assert.equal(result.source, 'history');
    assert.equal(result.answer, 'History route reached.');
});

test('MasterAI dispatches History author-era intent', async () => {
    let received = '';
    const result = await withCapabilityMethod('history', 'findAuthorsByEra', async query => {
        received = query;
        return { answer: 'Author-era route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Tác giả thời nhà Trần'));

    assert.equal(received, 'nha tran');
    assert.equal(result.answer, 'Author-era route reached.');
});

test('MasterAI dispatches historical-context intent', async () => {
    let received = '';
    const result = await withCapabilityMethod('history', 'getHistoricalContext', async query => {
        received = query;
        return { answer: 'Historical context route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Truyện Kiều viết thời nào'));

    assert.equal(received, 'truyen kieu');
    assert.equal(result.answer, 'Historical context route reached.');
});

test('SmartInputParser calls the registered Character special detector', () => {
    const info = MocCapabilityRegistry.getCapabilityInfo('character');
    const original = info.specialDetector;
    info.specialDetector = () => 'get-character-info';
    try {
        assert.equal(MasterAI.parseIntent('Thúy Kiều là ai').intent, 'get-character-info');
    } finally {
        info.specialDetector = original;
    }
});

test('MasterAI dispatches Character intent to Character capability getCharacterInfo', async () => {
    let received = '';
    const result = await withCapabilityMethod('character', 'getCharacterInfo', async query => {
        received = query;
        return { answer: 'Character route reached.', source: 'character', meta: [] };
    }, () => MasterAI.dispatch('Nhân vật Thúy Kiều'));

    assert.equal(received, 'thuy kieu');
    assert.equal(result.source, 'character');
    assert.equal(result.answer, 'Character route reached.');
});

test('SmartInputParser and MasterAI route Translation through the registered capability', async () => {
    const parsed = MasterAI.parseIntent('Dịch Truyện Kiều sang tiếng Anh');
    assert.equal(parsed.intent, 'translate-work');
    assert.equal(parsed.facetQuery, 'truyen kieu');

    let received = '';
    const result = await withCapabilityMethod('translation', 'translate', async query => {
        received = query;
        return {
            answer: 'Bản dịch mô phỏng đã được định tuyến.',
            detail: 'Năng lực hiện dùng bộ dịch mô phỏng.',
            source: 'translation',
            meta: []
        };
    }, () => MasterAI.dispatch('Dịch Truyện Kiều sang tiếng Anh'));

    assert.equal(received, 'truyen kieu');
    assert.equal(result.source, 'translation');
    assert.match(result.detail, /mô phỏng/);
});

test('RagEngine leaves registered deterministic capability intents for MasterAI', () => {
    for (const query of [
        'Tác phẩm thời nhà Lê',
        'Tác giả thời nhà Trần',
        'Truyện Kiều viết thời nào',
        'Nhân vật Thúy Kiều',
        'Dịch Truyện Kiều sang tiếng Anh'
    ]) {
        assert.equal(RagEngine.isQuestion(query), false, query);
    }
    assert.equal(RagEngine.isQuestion('Phân tích Truyện Kiều'), false);
});

test('Fortune queries use the registered Fortune capability through the Mộc-owned capability', async () => {
    const parsed = MasterAI.parseIntent('Gieo quẻ giúp tôi');
    assert.equal(parsed.intent, 'fortune');
    assert.equal(RagEngine.isQuestion('Gieo quẻ giúp tôi'), false);

    let received = '';
    const result = await withCapabilityMethod('fortune', 'getFortune', async query => {
        received = query;
        return { answer: 'Hãy dùng chức năng Bói Thơ trên Trang Chủ.', source: 'fortune', meta: [] };
    }, () => MasterAI.dispatch('Gieo quẻ giúp tôi'));

    assert.equal(received, 'gieo que');
    assert.equal(result.source, 'fortune');
    assert.match(result.answer, /Bói Thơ/);
});

test('Social dialogue is handled by Mộc and legacy askHybrid delegates to the same dispatcher', async () => {
    const conversationalInputs = [
        'Chào', 'Xin chào Mộc', 'Xin chao Moc', 'Hello', 'Hi Mộc',
        'Cảm ơn', 'Cam on', 'Thank you'
    ];
    for (const input of conversationalInputs) assert.equal(RagEngine.isQuestion(input), true, input);
    assert.equal(RagEngine.isQuestion('Hiện nay văn học Việt Nam'), false);

    const greeting = await MocAI.dispatch('Xin chao Moc');
    assert.equal(greeting.source, 'dialogue-social');
    assert.match(greeting.answer, /Chào Bạn/);
    const compatibilityResult = await askHybrid('Xin chao Moc');
    assert.equal(compatibilityResult.source, 'dialogue-social');
    assert.match(compatibilityResult.answer, /Chào Bạn/);
});

test('Legacy Hybrid adapter forwards requests and options to the one Mộc orchestrator', async () => {
    const original = MocAI.dispatch;
    let receivedQuery = '';
    let receivedOptions = null;
    MocAI.dispatch = async (query, options) => {
        receivedQuery = query;
        receivedOptions = options;
        return { answer: 'Single Mộc dispatch.', source: 'moc-test', meta: [] };
    };
    try {
        const onProgress = () => {};
        const result = await askHybrid('Câu hỏi kiểm thử', { onProgress });
        assert.equal(receivedQuery, 'Câu hỏi kiểm thử');
        assert.equal(receivedOptions.onProgress, onProgress);
        assert.equal(result.source, 'moc-test');
        assert.equal(result.answer, 'Single Mộc dispatch.');
        assert.equal(await clearHybridCache(), true);
    } finally {
        MocAI.dispatch = original;
    }
});

test('Mộc invokes one composite analysis capability and does not execute its components again', async () => {
    const work = {
        id: 'test-work-concurrency',
        title: 'Tác phẩm kiểm thử',
        author: 'Tác giả kiểm thử',
        desc: 'Nội dung mô tả để kiểm tra pipeline.',
        recordType: 'work',
        authorshipStatus: 'verified',
        the_loai: ['Thơ tự do'],
        cam_xuc: []
    };

    let resolveAnalysis;
    let rejectAnalysis;
    const pendingAnalysis = new Promise((resolve, reject) => {
        resolveAnalysis = resolve;
        rejectAnalysis = reject;
    });
    const started = [];
    const replacements = [
        [MocCapabilityMap.literature, 'getWorkInfo', async () => ({
            ok: true,
            record: work,
            detail: { content: 'Nội dung đầy đủ dùng trong kiểm thử.' }
        })],
        [MocCapabilityMap.analysis, 'analyze', () => {
            started.push('analysis');
            return pendingAnalysis;
        }],
        [MocCapabilityMap['khuc-tan-thuong'], 'analyze', () => {
            started.push('praise');
            return { commentary: 'Không được gọi ngoài năng lực tổng hợp.' };
        }],
        [MocCapabilityMap['goi-mo'], 'analyze', () => {
            started.push('goiMo');
            return { commentary: 'Không được gọi ngoài năng lực tổng hợp.' };
        }]
    ];
    const originals = replacements.map(([capability, method]) => [capability, method, capability[method]]);
    let resultPromise;

    try {
        for (const [capability, method, implementation] of replacements) {
            assert.ok(capability, 'All required Mộc capabilities must be registered');
            capability[method] = implementation;
        }

        resultPromise = MasterAI.dispatch('Phân tích Truyện Kiều');
        await new Promise(resolve => setImmediate(resolve));

        assert.deepEqual(started, ['analysis'], 'Mộc must invoke only the composite analysis capability');
        rejectAnalysis(new Error('analysis test failure'));

        const result = await resultPromise;
        assert.equal(result.source, 'master-pipeline');
        assert.match(result.answer, /Cần thêm thời gian để phân tích văn bản/);
        assert.doesNotMatch(result.answer, /Không được gọi ngoài năng lực tổng hợp/);
    } finally {
        resolveAnalysis({ answer: 'Analysis fallback cleanup.' });
        for (const [capability, method, original] of originals) {
            capability[method] = original;
        }
        if (resultPromise) await resultPromise.catch(() => {});
    }
});


test('Mộc ghi nhận cả năng lực tổng hợp và năng lực con trong cùng RequestContext', async () => {
    const calls = { praise: 0, openDepth: 0 };
    const work = {
        id: 'moc-ledger-fixture',
        title: 'Tác phẩm thử nghiệm',
        author: 'Tác giả thử nghiệm',
        desc: 'Mô tả tác phẩm dùng cho bài kiểm tra.',
        content: 'Đêm thu gió thổi bên cầu,\\nVầng trăng lặng lẽ soi sầu bến sông.',
        recordType: 'work',
        authorshipStatus: 'verified',
        the_loai: ['Thơ tự do'],
        cam_xuc: []
    };
    const requestContext = {
        id: 'moc-ledger-test',
        capabilityLedger: new Map(),
        evidence: new Map(),
        trace: []
    };
    const originals = [
        [MocCapabilityMap.literature, 'getWorkInfo', MocCapabilityMap.literature.getWorkInfo],
        [MocCapabilityMap['khuc-tan-thuong'], 'analyze', MocCapabilityMap['khuc-tan-thuong'].analyze],
        [MocCapabilityMap['goi-mo'], 'analyze', MocCapabilityMap['goi-mo'].analyze]
    ];

    try {
        MocCapabilityMap.literature.getWorkInfo = async () => ({
            ok: true,
            record: work,
            detail: { content: work.content }
        });
        MocCapabilityMap['khuc-tan-thuong'].analyze = () => {
            calls.praise++;
            return { commentary: 'Nhận xét có căn cứ.', isValid: true, evidence: {} };
        };
        MocCapabilityMap['goi-mo'].analyze = () => {
            calls.openDepth++;
            return { commentary: 'Một hướng gợi mở.', isValid: true, evidence: {} };
        };

        const result = await MocAI.dispatch('Phân tích Tác phẩm thử nghiệm', { requestContext });
        const entries = [...requestContext.capabilityLedger.values()].map(record => record.entry);
        const executed = new Set(entries.map(entry => entry.capabilityId + ':' + entry.methodName));

        assert.ok(result?.answer, 'Mộc phải hoàn tất câu trả lời');
        assert.equal(calls.praise, 1);
        assert.equal(calls.openDepth, 1);
        assert.ok(executed.has('literature:getWorkInfo'));
        assert.ok(executed.has('analysis:analyze'));
        assert.ok(executed.has('khuc-tan-thuong:analyze'));
        assert.ok(executed.has('goi-mo:analyze'));
        assert.ok(entries.every(entry => entry.status === 'completed'));
        assert.equal(entries.filter(entry => entry.capabilityId === 'khuc-tan-thuong').length, 1);
        assert.equal(entries.filter(entry => entry.capabilityId === 'goi-mo').length, 1);
    } finally {
        for (const [capability, method, original] of originals) capability[method] = original;
    }
});

test('Translation capability reports a limited capability instead of fabricating a translation', async () => {
    const result = await MocAI.dispatch('Dịch Truyện Kiều sang tiếng Anh');

    assert.equal(result.source, 'capability-limited');
    assert.equal(result.status, 'limited');
    assert.match(result.answer, /không tạo ra một bản dịch giả/);
    assert.equal(typeof MocCapabilityMap.translation._mockTranslateText, 'undefined');
});

test('Mộc owns poem reflection and analysis entry points used by the UI', async () => {
    const calls = [];
    const reflection = await withCapabilityMethod('khuc-tan-thuong', 'analyze', async (text, title, options) => {
        calls.push({ key: 'praise', text, title, options });
        return { commentary: 'Khúc Tán Thưởng do Mộc điều phối.' };
    }, () => withCapabilityMethod('goi-mo', 'analyze', async (text, title, options) => {
        calls.push({ key: 'goi-mo', text, title, options });
        return { commentary: 'Lời Gợi Mở do Mộc điều phối.' };
    }, () => MocAI.analyzePoem('Bài thơ thử nghiệm', {
        title: 'Bài thơ kiểm thử',
        prompts: {}
    })));

    assert.equal(calls.length, 2);
    assert.equal(reflection.praiseCommentary, 'Khúc Tán Thưởng do Mộc điều phối.');
    assert.equal(reflection.goiMoCommentary, 'Lời Gợi Mở do Mộc điều phối.');
    assert.ok(Array.isArray(reflection.contemplativeQuestions));

    const analysis = await withCapabilityMethod('analysis', 'analyze', async () => ({
        _raw: { commentaryText: 'Phân tích do Mộc điều phối.', strength: 'Vừa' }
    }), () => MocAI.analyzeWork({ title: 'Tác phẩm kiểm thử', content: 'Nội dung kiểm thử.' }));
    assert.equal(analysis.commentaryText, 'Phân tích do Mộc điều phối.');

    assert.equal(typeof MocAI.calculateFortune(), 'string');
    assert.ok(MocAI.synthesizeFortune({}, 'binh-hoa').fortuneInfo);
});

test('ask-dao UI controller delegates requests to Mộc only', () => {
    const askDao = readFileSync(new URL('../js/ask-dao.js', import.meta.url), 'utf8');
    assert.match(askDao, /import \{ MocAI \}/);
    assert.match(askDao, /MocAI\.processQuery\(/);
    assert.match(askDao, /MocAI\.cancelPendingQuery\(/);
    assert.doesNotMatch(askDao, /MasterAI/);
});

test('main UI delegates work and fortune analysis to Mộc instead of calling specialist capabilities directly', () => {
    const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
    assert.match(main, /MocAI\.analyzeWork\(/);
    assert.match(main, /MocAI\.calculateFortune\(/);
    assert.match(main, /MocAI\.synthesizeFortune\(/);
    assert.match(main, /MocAI\.clearConversationMemory\(/);
    assert.doesNotMatch(main, /KhucTanThuongAgent|GoiMoAgent|synthesizeDynamicFortune/);
    assert.match(main, /MocAI\.connectWorkspace\(/);
    assert.match(main, /MocAI\.registerSystemModule\('search'/);
    assert.match(main, /MocAI\.coordinateSystem\('data-ready'/);
    assert.match(main, /MocAI\.loadSystemFootprint\(/);
    assert.match(main, /MocAI\.getRecordDetail\(/);
    assert.match(main, /MocAI\.navigateToRecord\(/);
    assert.doesNotMatch(main, /DataHub\.getDetail|triggerAsyncSearchIndex\(/);
});


test('MocAI passes Input Understanding keywords, intent, entities and reference into the single RAG route', async () => {
    await withMemoryStorage(async () => {
        MemoryEngine.clear();
        const originalAsk = RagEngine.prototype.ask;
        const input = 'Nguồn nào xác nhận thông tin về Truyện Kiều?';
        let received = null;
        RagEngine.prototype.ask = async (query, options = {}) => {
            received = {
                query,
                input: options.resolveConversationContext?.()
            };
            return {
                answer: 'Đã tiếp nhận yêu cầu xác minh nguồn [truyen-kieu].',
                source: 'moc-native-grounded',
                meta: [{ id: 'truyen-kieu', title: 'Truyện Kiều' }]
            };
        };
        try {
            const result = await MocAI.dispatch(input);
            assert.equal(result.source, 'moc-native-grounded');
            assert.equal(received.query, input, 'RAG must retain the unmodified user question');
            assert.equal(received.input.retrievalQuery, input, 'exact ID/path resolution must still see the original input');
            assert.equal(received.input.inputIntent, 'SOURCE_VERIFICATION');
            assert.ok(received.input.coreKeyword, 'the parser core keyword must reach retrieval');
            assert.ok(received.input.facetQuery, 'the parser facet query must reach retrieval');
            assert.ok(received.input.normalizedQuery, 'the normalized query must reach retrieval');
            assert.ok(Array.isArray(received.input.inputEntities));
            assert.ok(received.input.inputReference && typeof received.input.inputReference === 'object');
        } finally {
            RagEngine.prototype.ask = originalAsk;
        }
    });
});
