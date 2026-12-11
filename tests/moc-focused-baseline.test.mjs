import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_DATA, STATE } from '../js/config.js';
import { VDSearchEngine } from '../js/search.js';
import { DataHub } from '../js/network/data-hub.js';
import { MocAI } from '../js/ai/moc-master.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { normalizeAnswerText, formatAnswerHtml } from '../js/ai/answer-format.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const readJson = path => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

function memoryStorage() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(String(key), String(value)),
        removeItem: key => values.delete(key),
        clear: () => values.clear()
    };
}

function repoFetch(url) {
    const raw = String(url || '').replace(/^\.\//, '').split(/[?#]/, 1)[0];
    const target = normalize(resolve(ROOT, raw));
    if (!target.startsWith(ROOT + '/') || !existsSync(target)) {
        return { ok: false, status: 404, async json() { throw new Error('404 ' + raw); }, async text() { return ''; } };
    }
    const body = readFileSync(target, 'utf8');
    return { ok: true, status: 200, async json() { return JSON.parse(body); }, async text() { return body; } };
}

function snapshot() {
    return {
        works: APP_DATA.WORKS_DATA, authors: APP_DATA.AUTHOR_DATA,
        theory: APP_DATA.THEORY_DATA, genres: APP_DATA.THE_LOAI_DATA,
        cats: APP_DATA.CATEGORY_NAMES, quotes: APP_DATA.QUOTES_DATA,
        prompts: APP_DATA.CONTEMPLATIVE_PROMPTS, fortune: APP_DATA.FORTUNE_CONFIG,
        advice: APP_DATA.FORTUNE_ADVICE, records: [...STATE.GLOBAL_RECORDS],
        idx: [...STATE.GLOBAL_INDEX], keys: [...STATE.GLOBAL_INDEX_BY_KEY],
        hasLS: Object.hasOwn(globalThis, 'localStorage'), ls: globalThis.localStorage,
        fetch: globalThis.fetch
    };
}

function restore(state) {
    APP_DATA.WORKS_DATA = state.works;
    APP_DATA.AUTHOR_DATA = state.authors;
    APP_DATA.THEORY_DATA = state.theory;
    APP_DATA.THE_LOAI_DATA = state.genres;
    APP_DATA.CATEGORY_NAMES = state.cats;
    APP_DATA.QUOTES_DATA = state.quotes;
    APP_DATA.CONTEMPLATIVE_PROMPTS = state.prompts;
    APP_DATA.FORTUNE_CONFIG = state.fortune;
    APP_DATA.FORTUNE_ADVICE = state.advice;
    STATE.GLOBAL_RECORDS.length = 0;
    STATE.GLOBAL_RECORDS.push(...state.records);
    STATE.GLOBAL_INDEX.clear();
    for (const entry of state.idx) STATE.GLOBAL_INDEX.set(...entry);
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    for (const entry of state.keys) STATE.GLOBAL_INDEX_BY_KEY.set(...entry);
    if (state.hasLS) globalThis.localStorage = state.ls;
    else delete globalThis.localStorage;
    globalThis.fetch = state.fetch;
}

async function boot() {
    const works = readJson('data/data-tac-pham.json');
    const authors = readJson('data/data-tac-gia.json');
    const theory = readJson('data/data-ly-thuyet.json');
    const genres = readJson('data/data-tu-dien-the-loai.json');
    const cats = readJson('data/data-the-loai.json');
    const quotes = readJson('data/data-danh-ngon.json');
    const prompts = readJson('data/contemplative-prompts.json');
    const fortune = readJson('data/data-van-khi.json');

    Object.assign(APP_DATA, {
        WORKS_DATA: works, AUTHOR_DATA: authors, THEORY_DATA: theory,
        THE_LOAI_DATA: genres, CATEGORY_NAMES: cats, QUOTES_DATA: quotes,
        CONTEMPLATIVE_PROMPTS: prompts, FORTUNE_CONFIG: fortune.config || {},
        FORTUNE_ADVICE: fortune.advice || {}
    });

    STATE.GLOBAL_INDEX.clear();
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    STATE.GLOBAL_RECORDS.length = 0;
    const add = (items, group) => {
        for (const item of items) {
            if (!item?.id || (!item.title && !item.name)) continue;
            const key = group + ':' + item.id;
            if (STATE.GLOBAL_INDEX_BY_KEY.has(key)) continue;
            const record = { key, id: item.id, group, type: group, data: item };
            STATE.GLOBAL_INDEX_BY_KEY.set(key, record);
            STATE.GLOBAL_RECORDS.push(record);
            if (!STATE.GLOBAL_INDEX.has(item.id)) STATE.GLOBAL_INDEX.set(item.id, record);
        }
    };
    add(theory, 'triet-thuyet');
    add(authors, 'ky-tai');
    add(works, 'tinh-hoa');
    add(genres, 'the-loai');

    globalThis.localStorage = memoryStorage();
    globalThis.fetch = async url => repoFetch(url);

    MocAI.registerSystemModule('data-hub', DataHub, {
        path: 'js/network/data-hub.js', layer: 'data',
        phases: ['boot', 'data-ready'], methods: MocAI.getSystemCapabilityMethods('data-hub')
    });
    MocAI.registerSystemModule('search', VDSearchEngine, {
        path: 'js/search.js', layer: 'search', dependencies: ['data-hub'],
        phases: ['data-ready'], methods: MocAI.getSystemCapabilityMethods('search')
    });
    MocAI.registerSystemModule('moc-memory', MemoryEngine, {
        path: 'js/ai/memory-engine.js', layer: 'memory',
        phases: ['boot'], methods: MocAI.getSystemCapabilityMethods('moc-memory')
    });
    MocAI.registerSystemModule('moc-input', {
        parse: (...args) => SmartInputParser.parse(...args),
        analyze: (...args) => import('../js/ai/input-understanding.js').then(module => module.InputUnderstanding.analyze(...args))
    }, {
        path: 'js/ai/smart-input-parser.js', layer: 'input',
        dependencies: ['moc-memory', 'data-hub'], phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-input')
    });
    MocAI.registerSystemModule('moc-native-core', getNativeMocCore(), {
        path: 'js/runtime/moc-core.js', layer: 'runtime',
        phases: ['boot'], methods: MocAI.getSystemCapabilityMethods('moc-native-core')
    });
    MocAI.registerSystemModule('moc-rag', new RagEngine(), {
        path: 'js/runtime/rag-engine.js', layer: 'retrieval',
        dependencies: ['data-hub', 'moc-native-core'], phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-rag')
    });
    await MocAI.coordinateSystem('boot');
    await MocAI.coordinateSystem('data-ready');
    await MocAI.prepareSearchIndex();
}

const focusedCases = [
    { number: 1, question: 'Ai là tác giả của tác phẩm Truyện Kiều?' },
    { number: 3, question: 'Phân tích giá trị nội dung và nghệ thuật của Truyện Kiều.' },
    { number: 101, question: 'Tác phẩm Truyện Kiều do ai sáng tác?' },
    { number: 104, question: 'Xác định thể loại của tác phẩm Truyện Kiều.' },
    { number: 105, question: 'Tác phẩm Chí Phèo do ai sáng tác?' },
    { number: 106, question: 'Tóm lược Chí Phèo trong vài câu.' },
    { number: 107, question: 'Nhận xét những giá trị nội dung và nghệ thuật nổi bật trong Chí Phèo.' }
];

test('baseline d1da034: capture seven focused answers, route, evidence and elapsed time', async () => {
    const state = snapshot();
    try {
        await boot();
        const results = [];
        for (const item of focusedCases) {
            MemoryEngine.clear();
            const requestContext = MocAI.createRequestContext(item.question);
            const startedAt = performance.now();
            let result;
            try {
                result = await MocAI.dispatch(item.question, { requestContext });
            } catch (error) {
                result = { answer: '', source: 'dispatch-error', detail: String(error?.message || error), meta: [] };
            }
            results.push({
                number: item.number,
                question: item.question,
                elapsedMs: Math.round(performance.now() - startedAt),
                route: requestContext.executionPlan?.[0]?.strategy || null,
                intent: requestContext.parsedInput?.intent || null,
                attempt: requestContext.attempt || null,
                answer: String(result?.answer || ''),
                source: String(result?.source || ''),
                evidence: (Array.isArray(result?.meta) ? result.meta : []).map(record => ({
                    id: record?.id || '',
                    title: record?.title || record?.name || ''
                })),
                trace: requestContext.trace || []
            });
        }
        const report = {
            baseCommit: 'd1da034fbdf239005934b85ae22baeb9ca60179e',
            generatedAt: new Date().toISOString(),
            total: results.length,
            results
        };
        writeFileSync(resolve(ROOT, 'MOC-FOCUSED-BASELINE.json'), JSON.stringify(report, null, 2), 'utf8');
        console.log('[MOC-FOCUSED-BASELINE]' + JSON.stringify(results.map(item => ({
            number: item.number,
            elapsedMs: item.elapsedMs,
            route: item.route,
            intent: item.intent,
            attempt: item.attempt,
            source: item.source,
            evidence: item.evidence,
            answer: String(item.answer || '').slice(0, 400)
        }))));
        assert.equal(results.length, 7);
    } finally {
        restore(state);
    }
});

test('baseline format cleanup and idempotence', () => {
    const samples = [
        'Mở đầu.&amp;lt;br&amp;gt;&amp;lt;b&amp;gt;Giá trị:&amp;lt;/b&amp;gt; Nội dung.',
        'Nội dung chính. Ghi chú: Nguồn tổng hợp.',
        'Bản ghi "Chí Phèo": Tên ghi trong hồ sơ: Nam Cao; trạng thái xác minh cần đối chiếu.',
        'Tác giả Nguyễn Du...'
    ];
    for (const sample of samples) {
        const once = normalizeAnswerText(sample);
        const twice = normalizeAnswerText(once);
        assert.equal(twice, once);
        assert.ok(!/&amp;lt;|&amp;gt;|&quot;/.test(formatAnswerHtml(sample)));
    }
});
