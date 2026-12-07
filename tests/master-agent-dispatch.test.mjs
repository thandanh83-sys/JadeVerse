import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { AgentMap, AgentRegistry } from '../js/ai/agents/index.js';
import { MasterAI, MocAI } from '../js/ai/moc-master.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { askHybrid, clearHybridCache } from '../js/ai/moc-hybrid.js';

async function withAgentMethod(agentKey, methodName, implementation, callback) {
    const agent = AgentMap[agentKey];
    assert.ok(agent, `Missing registered agent: ${agentKey}`);
    const original = agent[methodName];
    agent[methodName] = implementation;
    try {
        return await callback();
    } finally {
        agent[methodName] = original;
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

test('Common factoid questions bypass Mộc and use the existing LiteratureAgent', async () => {
    const parsed = MasterAI.parseIntent('Ai viết Truyện Kiều?');
    assert.equal(parsed.intent, 'factoid');
    assert.equal(parsed.isFactoid, true);
    assert.equal(parsed.coreKeyword, 'truyen kieu');
    assert.equal(RagEngine.isQuestion('Ai viết Truyện Kiều?'), false);

    let received = '';
    const result = await withAgentMethod('literature', 'findAuthor', async keyword => {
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

test('MasterAI dispatches History work-era intent through AgentRegistry', async () => {
    let received = '';
    const result = await withAgentMethod('history', 'findWorksByEra', async query => {
        received = query;
        return { answer: 'History route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Tác phẩm thời nhà Lê'));

    assert.equal(received, 'nha le');
    assert.equal(result.source, 'history');
    assert.equal(result.answer, 'History route reached.');
});

test('MasterAI dispatches History author-era intent', async () => {
    let received = '';
    const result = await withAgentMethod('history', 'findAuthorsByEra', async query => {
        received = query;
        return { answer: 'Author-era route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Tác giả thời nhà Trần'));

    assert.equal(received, 'nha tran');
    assert.equal(result.answer, 'Author-era route reached.');
});

test('MasterAI dispatches historical-context intent', async () => {
    let received = '';
    const result = await withAgentMethod('history', 'getHistoricalContext', async query => {
        received = query;
        return { answer: 'Historical context route reached.', source: 'history', meta: [] };
    }, () => MasterAI.dispatch('Truyện Kiều viết thời nào'));

    assert.equal(received, 'truyen kieu');
    assert.equal(result.answer, 'Historical context route reached.');
});

test('SmartInputParser calls the registered Character special detector', () => {
    const info = AgentRegistry.getAgentInfo('character');
    const original = info.specialDetector;
    info.specialDetector = () => 'get-character-info';
    try {
        assert.equal(MasterAI.parseIntent('Thúy Kiều là ai').intent, 'get-character-info');
    } finally {
        info.specialDetector = original;
    }
});

test('MasterAI dispatches Character intent to CharacterAgent.getCharacterInfo', async () => {
    let received = '';
    const result = await withAgentMethod('character', 'getCharacterInfo', async query => {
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
    const result = await withAgentMethod('translation', 'translate', async query => {
        received = query;
        return {
            answer: 'Bản dịch mô phỏng đã được định tuyến.',
            detail: 'Agent hiện dùng bộ dịch mô phỏng.',
            source: 'translation',
            meta: []
        };
    }, () => MasterAI.dispatch('Dịch Truyện Kiều sang tiếng Anh'));

    assert.equal(received, 'truyen kieu');
    assert.equal(result.source, 'translation');
    assert.match(result.detail, /mô phỏng/);
});

test('RagEngine leaves registered deterministic agent intents for MasterAI', () => {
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

test('Fortune queries use the registered FortuneAgent without requiring Mộc', async () => {
    const parsed = MasterAI.parseIntent('Gieo quẻ giúp tôi');
    assert.equal(parsed.intent, 'fortune');
    assert.equal(RagEngine.isQuestion('Gieo quẻ giúp tôi'), false);

    let received = '';
    const result = await withAgentMethod('fortune', 'getFortune', async query => {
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
        assert.equal(clearHybridCache(), true);
    } finally {
        MocAI.dispatch = original;
    }
});

test('MasterAI starts all three perspective agents concurrently and keeps per-agent fallbacks', async () => {
    const work = {
        id: 'test-work-concurrency',
        title: 'Tác phẩm kiểm thử',
        author: 'Tác giả kiểm thử',
        desc: 'Nội dung mô tả để kiểm tra pipeline.',
        recordType: 'work',
        authorshipStatus: 'verified',
        cam_xuc: []
    };

    const createDeferred = () => {
        let resolve;
        let reject;
        const promise = new Promise((res, rej) => {
            resolve = res;
            reject = rej;
        });
        return { promise, resolve, reject };
    };

    const pending = {
        analysis: createDeferred(),
        praise: createDeferred(),
        goiMo: createDeferred()
    };
    const started = [];
    const replacements = [
        [AgentMap.literature, 'getWorkInfo', async () => ({
            ok: true,
            record: work,
            detail: { content: 'Nội dung đầy đủ dùng trong kiểm thử.' }
        })],
        [AgentMap.analysis, 'analyze', () => {
            started.push('analysis');
            return pending.analysis.promise;
        }],
        [AgentMap['khuc-tan-thuong'], 'analyze', () => {
            started.push('praise');
            return pending.praise.promise;
        }],
        [AgentMap['goi-mo'], 'analyze', () => {
            started.push('goiMo');
            return pending.goiMo.promise;
        }]
    ];
    const originals = replacements.map(([agent, method]) => [agent, method, agent[method]]);
    let resultPromise;

    try {
        for (const [agent, method, implementation] of replacements) {
            assert.ok(agent, 'All pipeline agents must be registered');
            agent[method] = implementation;
        }

        resultPromise = MasterAI.dispatch('Phân tích Truyện Kiều');
        await new Promise(resolve => setImmediate(resolve));

        const allStartedBeforeCompletion = ['analysis', 'praise', 'goiMo']
            .every(name => started.includes(name));

        // Một Agent lỗi không được làm mất kết quả của hai Agent còn lại.
        pending.analysis.reject(new Error('analysis test failure'));
        pending.praise.resolve({ commentary: 'Khúc tán thưởng kiểm thử.' });
        pending.goiMo.resolve({ commentary: 'Gợi mở kiểm thử.' });

        const result = await resultPromise;
        assert.equal(allStartedBeforeCompletion, true, 'All three agents should start before any one is resolved');
        assert.match(result.answer, /Cần thêm thời gian để phân tích cấu trúc bài thơ/);
        assert.match(result.answer, /Khúc tán thưởng kiểm thử/);
        assert.match(result.answer, /Gợi mở kiểm thử/);
    } finally {
        // Tránh để pipeline treo nếu một assertion xảy ra trước lúc giải phóng deferred promises.
        pending.analysis.resolve({ answer: 'Analysis fallback cleanup.' });
        pending.praise.resolve({ commentary: 'Praise cleanup.' });
        pending.goiMo.resolve({ commentary: 'GoiMo cleanup.' });
        for (const [agent, method, original] of originals) {
            agent[method] = original;
        }
        if (resultPromise) await resultPromise.catch(() => {});
    }
});

test('TranslationAgent reports a limited capability instead of fabricating a translation', async () => {
    const result = await MocAI.dispatch('Dịch Truyện Kiều sang tiếng Anh');

    assert.equal(result.source, 'capability-limited');
    assert.equal(result.status, 'limited');
    assert.match(result.answer, /không tạo ra một bản dịch giả/);
    assert.equal(typeof AgentMap.translation._mockTranslateText, 'undefined');
});

test('Mộc owns poem reflection and analysis entry points used by the UI', async () => {
    const calls = [];
    const reflection = await withAgentMethod('khuc-tan-thuong', 'analyze', async (text, title, options) => {
        calls.push({ key: 'praise', text, title, options });
        return { commentary: 'Khúc Tán Thưởng do Mộc điều phối.' };
    }, () => withAgentMethod('goi-mo', 'analyze', async (text, title, options) => {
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

    const analysis = await withAgentMethod('analysis', 'analyze', async () => ({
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

test('main UI delegates poem and work analysis to Mộc instead of importing specialist agents', () => {
    const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
    assert.match(main, /MocAI\.analyzePoem\(/);
    assert.match(main, /MocAI\.analyzeWork\(/);
    assert.match(main, /MocAI\.calculateFortune\(/);
    assert.match(main, /MocAI\.synthesizeFortune\(/);
    assert.match(main, /MocAI\.clearConversationMemory\(/);
    assert.doesNotMatch(main, /KhucTanThuongAgent|GoiMoAgent|synthesizeDynamicFortune/);
});
