import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA } from '../js/config.js';
import { DictionaryDB } from '../js/network/dictionary-db.js';
import { VDBus } from '../js/network/bus.js';
import { auditStaticFiles, auditWorks, auditAuthors, auditDictionaryDB, auditAIPipeline, countDiagnosisErrors } from '../js/audit.js';
import { InputAI } from '../js/ai/input-ai.js';
import { MocAI } from '../js/ai/moc-master.js';
import { OutputAI } from '../js/ai/output-ai.js';

async function withAuditFixtures(run) {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalFetch = globalThis.fetch;
    const originalConsole = {
        group: console.group,
        groupEnd: console.groupEnd,
        error: console.error,
        log: console.log,
        table: console.table
    };
    APP_DATA.WORKS_DATA = [
        { id: 'fixture-work', title: 'Tác phẩm thử', categoryId: 'thi-ca', file: 'van/tac-pham/danh-gia/thi-ca/fixture-work.json' },
        { title: 'Thiếu ID' }
    ];
    APP_DATA.AUTHOR_DATA = [
        { id: 'tac-gia-fixture-author', title: 'Tác giả thử', file: 'van/tac-gia/tac-gia-fixture-author.json' },
        null
    ];
    const fetchedPaths = [];
    globalThis.fetch = async url => {
        const pathname = new URL(String(url)).pathname;
        fetchedPaths.push(pathname);
        const id = pathname.split('/').pop().replace(/\.json$/i, '');
        const title = id === 'fixture-work' ? 'Tác phẩm thử' : 'Tác giả thử';
        return { ok: true, json: async () => ({ id, title, content: { unsafe: true } }) };
    };
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try { await run(fetchedPaths); }
    finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
}

test('auditWorks reports missing IDs and malformed content without crashing', async () => {
    await withAuditFixtures(async fetchedPaths => {
        const result = await auditWorks();
        assert.ok(fetchedPaths.some(path => path.endsWith('/data/van/tac-pham/danh-gia/thi-ca/fixture-work.json')));
        assert.equal(result.issues.length, 2);
        assert.match(result.issues[0].error, /content dạng văn bản/);
        assert.match(result.issues[1].error, /thiếu ID/i);
    });
});

test('auditAuthors reports malformed detail JSON and missing IDs without crashing', async () => {
    await withAuditFixtures(async fetchedPaths => {
        const result = await auditAuthors();
        assert.ok(fetchedPaths.some(path => path.endsWith('/data/van/tac-gia/tac-gia-fixture-author.json')));
        assert.equal(result.issues.length, 2);
        assert.match(result.issues[0].error, /content dạng văn bản/);
        assert.match(result.issues[1].error, /thiếu ID/i);
    });
});


test('record audits reject missing or out-of-scope detail paths without fetching them', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalFetch = globalThis.fetch;
    const originalConsole = {
        group: console.group, groupEnd: console.groupEnd,
        error: console.error, log: console.log, table: console.table
    };
    const fetched = [];
    APP_DATA.WORKS_DATA = [
        { id: 'missing-path', title: 'Thiếu đường dẫn' },
        { id: 'wrong-path', title: 'Sai thư mục', file: 'tac-gia/tac-gia-sai.json' }
    ];
    APP_DATA.AUTHOR_DATA = [
        { id: 'missing-author-path', title: 'Thiếu đường dẫn' },
        { id: 'traversal', title: 'Vượt thư mục', file: 'tac-gia/../outside.json' }
    ];
    globalThis.fetch = async url => {
        fetched.push(String(url));
        return { ok: true, json: async () => ({ content: 'Nội dung đủ dài để vượt qua kiểm tra độ dài.' }) };
    };
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try {
        const works = await auditWorks();
        const authors = await auditAuthors();
        assert.equal(works.issues.length, 2);
        assert.equal(authors.issues.length, 2);
        assert.ok([...works.issues, ...authors.issues].every(item => /đường dẫn file chi tiết/i.test(item.error)));
        assert.equal(fetched.length, 0, 'invalid metadata paths must not trigger network requests');
    } finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
});

test('record audits report empty or unloaded catalogues as errors', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalConsole = {
        group: console.group, groupEnd: console.groupEnd,
        error: console.error, log: console.log, table: console.table
    };
    APP_DATA.WORKS_DATA = [];
    APP_DATA.AUTHOR_DATA = null;
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try {
        const works = await auditWorks();
        const authors = await auditAuthors();
        assert.equal(works.issues.length, 1);
        assert.match(works.issues[0].error, /chưa được nạp hoặc đang rỗng/);
        assert.equal(authors.issues.length, 1);
        assert.match(authors.issues[0].error, /chưa được nạp hoặc đang rỗng/);
    } finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        Object.assign(console, originalConsole);
    }
});

test('auditStaticFiles counts an invalid manifest as a diagnostic error', async () => {
    const originalFetch = globalThis.fetch;
    const originalConsole = {
        group: console.group,
        groupEnd: console.groupEnd,
        error: console.error,
        log: console.log,
        table: console.table
    };
    globalThis.fetch = async () => ({
        ok: true,
        json: async () => ({ root: [], css: {} })
    });
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try {
        const result = await auditStaticFiles();
        assert.equal(result.missingFiles.length, 1);
        assert.equal(result.missingFiles[0].file, 'data/manifests/static-assets.json');
        assert.match(result.missingFiles[0].status, /css.*mảng/);
        assert.equal(countDiagnosisErrors({ staticResult: result }), 1);
    } finally {
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
});

test('runFullDiagnosis can count IndexedDB failures instead of reporting a healthy system', async () => {
    const originalCount = DictionaryDB.count;
    const originalConsole = {
        group: console.group,
        groupEnd: console.groupEnd,
        error: console.error,
        log: console.log
    };
    DictionaryDB.count = async () => { throw new Error('IndexedDB unavailable'); };
    console.group = console.groupEnd = console.error = console.log = () => {};
    try {
        const result = await auditDictionaryDB();
        assert.equal(result.errors.length, 1);
        assert.equal(result.errors[0].node, 'DictionaryDB');
        assert.equal(countDiagnosisErrors({ dictionaryResult: result }), 1);
    } finally {
        DictionaryDB.count = originalCount;
        Object.assign(console, originalConsole);
    }
});

test('VDBus does not open a Node BroadcastChannel outside a browser', () => {
    assert.equal(typeof window, 'undefined');
    assert.equal(VDBus.debug().adapter, 'none');
});

test('auditStaticFiles checks every manifest bucket, including data_modules', async () => {
    const originalFetch = globalThis.fetch;
    const originalConsole = {
        group: console.group, groupEnd: console.groupEnd,
        error: console.error, log: console.log, table: console.table
    };
    const requests = [];
    globalThis.fetch = async (url, options = {}) => {
        requests.push({ url: String(url), method: options.method || 'GET' });
        if (String(url).endsWith('data/manifests/static-assets.json')) {
            return { ok: true, json: async () => ({ data_modules: ['./data/tac-pham/thi-ca/fixture.js'] }) };
        }
        return { ok: true, status: 200 };
    };
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try {
        const result = await auditStaticFiles();
        assert.equal(result.totalFiles, 1);
        assert.equal(result.validFiles, 1);
        assert.equal(result.missingFiles.length, 0);
        assert.ok(requests.some(request =>
            request.method === 'HEAD' && request.url.endsWith('/data/tac-pham/thi-ca/fixture.js')
        ));
    } finally {
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
});

test('auditStaticFiles rejects external and parent paths in the manifest without fetching them', async () => {
    const originalFetch = globalThis.fetch;
    const originalConsole = {
        group: console.group,
        groupEnd: console.groupEnd,
        error: console.error,
        log: console.log,
        table: console.table
    };
    const calls = [];
    globalThis.fetch = async (url, options = {}) => {
        calls.push({ url: String(url), method: options.method || 'GET' });
        if (String(url).endsWith('data/manifests/static-assets.json')) {
            return {
                ok: true,
                json: async () => ({
                    root: ['https://outside.example/track', '../outside.json', '%2e%2e%2foutside.json', '..\\\\outside.json', 'index.html'],
                    css: [], js_core: [], js_ai: [],
                    js_network: [], json_data: [], json_manifests: [], assets: []
                })
            };
        }
        return { ok: true, status: 200 };
    };
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try {
        const result = await auditStaticFiles();
        assert.equal(calls.length, 2, 'only the manifest and valid local asset may be fetched');
        assert.equal(result.missingFiles.length, 4);
        assert.ok(result.missingFiles.some(item => item.file === 'https://outside.example/track'));
        assert.ok(result.missingFiles.some(item => item.file === '../outside.json'));
        assert.ok(result.missingFiles.some(item => item.file === '%2e%2e%2foutside.json'));
        assert.ok(result.missingFiles.some(item => item.file.includes('outside.json') && item.file.includes('\\\\')));
    } finally {
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
});
test('auditAIPipeline does not fail production when the legacy InputAI diagnostic parser is unavailable', async () => {
    const originals = {
        inputParse: InputAI.parseIntent,
        mocParse: MocAI.parseIntent,
        mocDispatch: MocAI.dispatch,
        render: OutputAI.render,
        document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
        group: console.group,
        groupEnd: console.groupEnd,
        error: console.error,
        log: console.log,
        warn: console.warn,
        table: console.table
    };
    const expectedKeywords = [
        'Nguyễn Du', 'Chí Phèo', 'Nguyễn Du', 'Nguyễn Du', 'Truyện Kiều',
        'Lê', 'TK 19', 'trăng', 'The Tale of Kieu', 'Truyện Kiều',
        'Nguyễn Du', 'Tây Tiến', 'Lời Gợi Mở'
    ];
    InputAI.parseIntent = () => { throw new Error('legacy diagnostic parser unavailable'); };
    MocAI.parseIntent = () => ({ intent: 'test-production-route' });
    MocAI.dispatch = async () => ({ answer: expectedKeywords.join(' '), source: 'test', meta: [] });
    OutputAI.render = (container, result) => { container.innerHTML = result.answer; };
    globalThis.document = { createElement: () => ({ innerHTML: '' }) };
    console.group = console.groupEnd = console.error = console.log = console.warn = console.table = () => {};

    try {
        const result = await auditAIPipeline();
        assert.equal(result.results.length, expectedKeywords.length);
        assert.equal(result.failedCases.length, 0);
        assert.equal(result.diagnosticMismatches.length, expectedKeywords.length);
        assert.ok(result.results.every(row => row.productionRouteValid && row.resultOk && row.renderedOk));
    } finally {
        InputAI.parseIntent = originals.inputParse;
        MocAI.parseIntent = originals.mocParse;
        MocAI.dispatch = originals.mocDispatch;
        OutputAI.render = originals.render;
        if (originals.document) Object.defineProperty(globalThis, 'document', originals.document);
        else delete globalThis.document;
        console.group = originals.group;
        console.groupEnd = originals.groupEnd;
        console.error = originals.error;
        console.log = originals.log;
        console.warn = originals.warn;
        console.table = originals.table;
    }
});
