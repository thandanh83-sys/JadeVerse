import test from 'node:test';
import assert from 'node:assert/strict';
import { DictionaryDB } from '../js/network/dictionary-db.js';
import {
    cancelDownload,
    clearOfflineData,
    downloadAllOffline,
    isDownloadingNow
} from '../js/offline.js';

const GLOBAL_KEYS = ['window', 'caches', 'localStorage', 'document', 'navigator', 'fetch'];
let originalGlobals = new Map();

function installGlobals(values) {
    originalGlobals = new Map(GLOBAL_KEYS.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    for (const key of GLOBAL_KEYS) {
        if (!Object.hasOwn(values, key)) continue;
        Object.defineProperty(globalThis, key, {
            configurable: true,
            enumerable: true,
            writable: true,
            value: values[key]
        });
    }
}

function restoreGlobals() {
    for (const [key, descriptor] of originalGlobals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
    }
    originalGlobals.clear();
}

function makeStorage(initial = {}) {
    const values = new Map(Object.entries(initial));
    return {
        getItem: key => values.has(key) ? values.get(key) : null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: key => values.delete(key)
    };
}

function makeCacheApi(initialNames = []) {
    const names = new Set(initialNames);
    const entries = new Map();
    const deleted = [];
    return {
        deleted,
        entries,
        api: {
            async keys() { return [...names]; },
            async delete(name) {
                deleted.push(name);
                entries.delete(name);
                return names.delete(name);
            },
            async open(name) {
                names.add(name);
                if (!entries.has(name)) entries.set(name, new Map());
                const cache = entries.get(name);
                return {
                    async match(url) { return cache.get(url) || null; },
                    async put(url, response) { cache.set(url, response); }
                };
            }
        }
    };
}

function stubDictionary({ count = async () => 0, clear = async () => {}, importData = async () => {} } = {}) {
    const originals = {
        count: DictionaryDB.count,
        clear: DictionaryDB.clear,
        importData: DictionaryDB.importData
    };
    DictionaryDB.count = count;
    DictionaryDB.clear = clear;
    DictionaryDB.importData = importData;
    return () => Object.assign(DictionaryDB, originals);
}

function makeDocument() {
    const storageText = { textContent: '', title: '' };
    return { storageText, getElementById: id => id === 'settings-storage-text' ? storageText : null };
}

function makeNavigator() {
    return { storage: { estimate: async () => ({ usage: 1024, quota: 1024 * 1024 }) } };
}

function installDownloadEnvironment({ files, fetchFile, cachePut } = {}) {
    const cache = makeCacheApi();
    const storage = makeStorage();
    const restoreDictionary = stubDictionary();
    const fetchImpl = async url => {
        if (String(url).includes('data-version.json')) {
            return new Response(JSON.stringify({ version: 'fixture', files }), { status: 200 });
        }
        if (fetchFile) return fetchFile(url);
        return new Response(JSON.stringify({ url: String(url) }), { status: 200 });
    };
    if (cachePut) {
        const originalOpen = cache.api.open.bind(cache.api);
        cache.api.open = async name => {
            const opened = await originalOpen(name);
            return { ...opened, put: async (url, response) => cachePut(url, response, opened) };
        };
    }
    installGlobals({
        window: { caches: cache.api },
        caches: cache.api,
        localStorage: storage,
        document: makeDocument(),
        navigator: makeNavigator(),
        fetch: fetchImpl
    });
    return { cache, storage, restoreDictionary };
}

test('offline clear removes only the downloaded library and preserves app caches and preferences', async () => {
    const cache = makeCacheApi([
        'vandao-core-v1.3.1',
        'vandao-static-v1.5.8',
        'vandao-html-v1.5.8',
        'vandao-data-v1.5.8',
        'vandao-runtime-v1.5.8',
        'unrelated-cache'
    ]);
    const storage = makeStorage({
        vandao_core_version: JSON.stringify({ files: {} }),
        theme: 'light',
        vandao_draft_poem: 'Bản nháp cần giữ'
    });
    const restoreDictionary = stubDictionary({ count: async () => 7, clear: async () => {} });
    installGlobals({
        window: { caches: cache.api }, caches: cache.api, localStorage: storage,
        document: makeDocument(), navigator: makeNavigator()
    });
    try {
        assert.equal(await clearOfflineData(), true);
        assert.deepEqual(cache.deleted, ['vandao-core-v1.3.1']);
        for (const name of ['vandao-static-v1.5.8', 'vandao-html-v1.5.8', 'vandao-data-v1.5.8', 'vandao-runtime-v1.5.8', 'unrelated-cache']) {
            assert.ok((await cache.api.keys()).includes(name), `Expected preserved cache: ${name}`);
        }
        assert.equal(storage.getItem('vandao_core_version'), null);
        assert.equal(storage.getItem('theme'), 'light');
        assert.equal(storage.getItem('vandao_draft_poem'), 'Bản nháp cần giữ');
        assert.match((await import('../js/offline.js')).isSafeOfflineAssetUrl('./data/example.json') ? 'safe' : 'unsafe', /safe/);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline clear fails closed and preserves cache/version marker when IndexedDB clear fails', async () => {
    const cache = makeCacheApi(['vandao-core-v1.3.1', 'vandao-static-v1.5.8']);
    const storage = makeStorage({ vandao_core_version: '{"files":{}}', theme: 'dark' });
    const restoreDictionary = stubDictionary({
        count: async () => 7,
        clear: async () => { throw new Error('indexeddb-clear-failed'); }
    });
    installGlobals({
        window: { caches: cache.api }, caches: cache.api, localStorage: storage,
        document: makeDocument(), navigator: makeNavigator()
    });
    try {
        assert.equal(await clearOfflineData(), false);
        assert.deepEqual(cache.deleted, []);
        assert.ok((await cache.api.keys()).includes('vandao-core-v1.3.1'));
        assert.equal(storage.getItem('vandao_core_version'), '{"files":{}}');
        assert.equal(storage.getItem('theme'), 'dark');
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download cancellation stops before the next batch and does not commit a complete version marker', async () => {
    const files = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`./data/fixture-${i}.json`, `hash-${i}`]));
    const { cache, storage, restoreDictionary } = installDownloadEnvironment({ files });
    try {
        const progress = [];
        const result = await downloadAllOffline((percent, completed, total, failed) => {
            progress.push({ percent, completed, total, failed });
            if (completed >= 5) cancelDownload();
        });
        assert.equal(result.status, 'cancelled');
        assert.equal(result.success, false);
        assert.equal(result.total, 8);
        assert.equal(result.completed, 5);
        assert.equal(result.failed, 0);
        assert.equal(progress.length, 1);
        assert.equal(storage.getItem('vandao_core_version'), null);
        assert.equal(isDownloadingNow(), false);
        assert.equal((await cache.api.keys()).includes('vandao-core-v1.3.1'), true);
        assert.equal(cache.entries.get('vandao-core-v1.3.1').size, 5);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download does not mark a version complete when a cache write fails', async () => {
    const files = { './data/fixture-a.json': 'hash-a', './data/fixture-b.json': 'hash-b' };
    const { cache, storage, restoreDictionary } = installDownloadEnvironment({
        files,
        cachePut: async (url, response, opened) => {
            if (url.endsWith('fixture-b.json')) throw new Error('cache-write-failed');
            await opened.put(url, response);
        }
    });
    try {
        const result = await downloadAllOffline();
        assert.equal(result.status, 'partial');
        assert.equal(result.success, false);
        assert.equal(result.completed, 1);
        assert.equal(result.failed, 1);
        assert.equal(storage.getItem('vandao_core_version'), null);
        assert.equal(isDownloadingNow(), false);
        assert.equal(cache.entries.get('vandao-core-v1.3.1').size, 1);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});
