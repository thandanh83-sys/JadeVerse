import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA } from '../js/config.js';
import { DictionaryDB } from '../js/network/dictionary-db.js';
import { VDBus } from '../js/network/bus.js';
import { auditStaticFiles, auditWorks, auditAuthors, auditDictionaryDB, countDiagnosisErrors } from '../js/audit.js';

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
    APP_DATA.WORKS_DATA = [{ id: 'fixture-work', title: 'Tác phẩm thử' }, { title: 'Thiếu ID' }];
    APP_DATA.AUTHOR_DATA = [{ id: 'fixture-author', title: 'Tác giả thử' }, null];
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ content: { unsafe: true } }) });
    console.group = console.groupEnd = console.error = console.log = console.table = () => {};
    try { await run(); }
    finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        globalThis.fetch = originalFetch;
        Object.assign(console, originalConsole);
    }
}

test('auditWorks reports missing IDs and malformed content without crashing', async () => {
    await withAuditFixtures(async () => {
        const result = await auditWorks();
        assert.equal(result.issues.length, 2);
        assert.match(result.issues[0].error, /content dạng văn bản/);
        assert.match(result.issues[1].error, /thiếu ID/i);
    });
});

test('auditAuthors reports malformed detail JSON and missing IDs without crashing', async () => {
    await withAuditFixtures(async () => {
        const result = await auditAuthors();
        assert.equal(result.issues.length, 2);
        assert.match(result.issues[0].error, /content dạng văn bản/);
        assert.match(result.issues[1].error, /thiếu ID/i);
    });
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
                    css: [], js_core: [], js_ai: [], js_agents: [],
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
