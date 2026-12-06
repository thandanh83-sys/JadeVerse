import test from 'node:test';
import assert from 'node:assert/strict';

import { AgentMap, AgentRegistry } from '../js/ai/agents/index.js';
import { MasterAI } from '../js/ai/master.js';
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

    assert.equal(received, 'gieo que giup toi');
    assert.equal(result.source, 'fortune');
    assert.match(result.answer, /Bói Thơ/);
});

test('RagEngine routes greetings and thanks to askHybrid Tier 1 templates', async () => {
    const conversationalInputs = [
        'Chào',
        'Xin chào Mộc',
        'Xin chao Moc',
        'Hello',
        'Hi Mộc',
        'Cảm ơn',
        'Cam on',
        'Thank you'
    ];

    for (const input of conversationalInputs) {
        assert.equal(RagEngine.isQuestion(input), true, input);
    }

    const greeting = await askHybrid('Xin chao Moc');
    assert.equal(greeting.tier, 1);
    assert.equal(greeting.source, 'template');
    assert.match(greeting.answer, /Chào Bạn/);

    const thanks = await askHybrid('Cam on Moc');
    assert.equal(thanks.tier, 1);
    assert.equal(thanks.source, 'template');
    assert.match(thanks.answer, /Không có gì/);

    // Do not mistake ordinary Vietnamese words beginning with "hi" for greetings.
    assert.equal(RagEngine.isQuestion('Hiện nay văn học Việt Nam'), false);
});

test('Tier 1 templates return ID-bearing metadata and MemoryEngine stores entities', async () => {
    await withDataHubMethods({
        resolveIdFromQuery: query => ({
            id: query === 'Nguyễn Du' ? 'author-nguyen-du' : 'work-truyen-kieu',
            group: query === 'Nguyễn Du' ? 'ky-tai' : 'tinh-hoa'
        }),
        getMetadata: id => id === 'author-nguyen-du'
            ? {
                id, group: 'ky-tai',
                data: { id, title: 'Nguyễn Du', nationality: 'Việt Nam', era: 'thế kỷ XVIII', bio: 'Nhà thơ Việt Nam.' }
            }
            : {
                id, group: 'tinh-hoa',
                data: { id, title: 'Truyện Kiều', the_loai: ['Truyện thơ'] }
            },
        getWorksByAuthor: () => [
            { id: 'work-a', title: 'Truyện Kiều' },
            { id: 'work-b', title: 'Văn chiêu hồn' }
        ]
    }, async () => withMemoryStorage(async () => {
        const author = await askHybrid('Nguyễn Du là ai');
        assert.equal(author.tier, 1);
        assert.equal(author.meta[0]?.id, 'author-nguyen-du');
        assert.equal(MemoryEngine.saveTurn('Nguyễn Du là ai', author), true);
        let data = MemoryEngine.getData();
        assert.deepEqual(data.history.at(-1).entities, ['author-nguyen-du']);

        const cachedAuthor = await askHybrid('Nguyễn Du là ai');
        assert.equal(cachedAuthor.source, 'cache');
        assert.equal(cachedAuthor.meta[0]?.id, 'author-nguyen-du');

        const works = await askHybrid('Tác phẩm của Nguyễn Du');
        assert.deepEqual(works.meta.map(item => item.id), ['work-a', 'work-b']);
        assert.equal(MemoryEngine.saveTurn('Tác phẩm của Nguyễn Du', works), true);
        data = MemoryEngine.getData();
        assert.deepEqual(data.history.at(-1).entities, ['work-a', 'work-b']);

        const genre = await askHybrid('Truyện Kiều thuộc thể loại gì');
        assert.equal(genre.meta[0]?.id, 'work-truyen-kieu');
    }));
});

test('Tier 2 Agent results attach meta for nationality, author works and mood', async () => {
    let authorWorkCalls = 0;
    await withDataHubMethods({
        getAuthorsByNationality: () => [{ id: 'author-russian-1', title: 'Tác giả Nga' }],
        getWorksByAuthor: () => {
            authorWorkCalls += 1;
            // The Tier 1 template checks first; return empty there so Tier 2 is exercised.
            return authorWorkCalls === 1 ? [] : [{ id: 'work-author-1', title: 'Tác phẩm của tác giả' }];
        },
        getWorksByMood: () => [{ id: 'work-mood-1', title: 'Tác phẩm mang sắc thái buồn' }]
    }, async () => withMemoryStorage(async () => {
        clearHybridCache();
        const nationality = await askHybrid('Nhà văn Nga');
        assert.equal(nationality.tier, 2);
        assert.deepEqual(nationality.meta.map(item => item.id), ['author-russian-1']);
        assert.equal(MemoryEngine.saveTurn('Nhà văn Nga', nationality), true);

        const works = await askHybrid('Tác phẩm của Nguyễn Du');
        assert.equal(works.tier, 2);
        assert.deepEqual(works.meta.map(item => item.id), ['work-author-1']);
        assert.equal(MemoryEngine.saveTurn('Tác phẩm của Nguyễn Du', works), true);

        const mood = await askHybrid('Tác phẩm buồn');
        assert.equal(mood.tier, 2);
        assert.deepEqual(mood.meta.map(item => item.id), ['work-mood-1']);
        assert.equal(MemoryEngine.saveTurn('Tác phẩm buồn', mood), true);

        const data = MemoryEngine.getData();
        assert.deepEqual(data.history.map(turn => turn.entities), [
            ['author-russian-1'],
            ['work-author-1'],
            ['work-mood-1']
        ]);
    }));
});

test('Registry methods exist for all newly routed tasks', () => {
    for (const task of [
        'find-works-by-era',
        'find-authors-by-era',
        'get-historical-context',
        'get-character-info',
        'translate-work'
    ]) {
        const agentKey = AgentRegistry.findAgentForTask(task);
        const methodName = AgentRegistry.getMethodName(agentKey, task);
        assert.ok(agentKey, `No agent registered for ${task}`);
        assert.equal(typeof AgentMap[agentKey]?.[methodName], 'function');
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
