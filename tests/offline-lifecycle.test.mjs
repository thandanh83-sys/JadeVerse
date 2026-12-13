import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

const OFFLINE_MODULE_URL = new URL('../js/offline.js', import.meta.url);
const APP_ASSET_BASE_URL = new URL('../', OFFLINE_MODULE_URL);
const absoluteAssetUrl = url => new URL(url, APP_ASSET_BASE_URL).href;

function gitBlobHash(content) {
    const bytes = Buffer.from(content, 'utf8');
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

function fixtureManifest(urls) {
    return Object.fromEntries(urls.map(url => [
        url,
        gitBlobHash(JSON.stringify({ url: absoluteAssetUrl(url) }))
    ]));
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

function installDownloadEnvironment({ files, fetchFile, cachePut, hashAlgorithm = 'git-blob-sha1' } = {}) {
    const cache = makeCacheApi();
    const storage = makeStorage();
    const restoreDictionary = stubDictionary();
    const fetchImpl = async url => {
        if (String(url).includes('data-version.json')) {
            return new Response(JSON.stringify({ version: 'fixture', hashAlgorithm, files }), { status: 200 });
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
        'jadeverse-core-v0.0.3',
        'jadeverse-static-v0.0.3',
        'jadeverse-html-v0.0.3',
        'jadeverse-data-v0.0.3',
        'jadeverse-runtime-v0.0.3',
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
        assert.deepEqual(cache.deleted, ['jadeverse-core-v0.0.3']);
        for (const name of ['jadeverse-static-v0.0.3', 'jadeverse-html-v0.0.3', 'jadeverse-data-v0.0.3', 'jadeverse-runtime-v0.0.3', 'unrelated-cache']) {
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
    const cache = makeCacheApi(['jadeverse-core-v0.0.3', 'jadeverse-static-v0.0.3']);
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
        assert.ok((await cache.api.keys()).includes('jadeverse-core-v0.0.3'));
        assert.equal(storage.getItem('vandao_core_version'), '{"files":{}}');
        assert.equal(storage.getItem('theme'), 'dark');
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download cancellation stops before the next batch and does not commit a complete version marker', async () => {
    const urls = Array.from({ length: 8 }, (_, i) => `./data/fixture-${i}.json`);
    const files = fixtureManifest(urls);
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
        assert.equal((await cache.api.keys()).includes('jadeverse-core-v0.0.3'), true);
        assert.equal(cache.entries.get('jadeverse-core-v0.0.3').size, 5);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download rejects unsupported hash algorithms and malformed manifest hashes', async () => {
    const { storage, restoreDictionary } = installDownloadEnvironment({
        files: { './data/invalid-hash.json': 'not-a-git-blob-sha1' }
    });
    try {
        const result = await downloadAllOffline();
        assert.equal(result.success, false);
        assert.equal(result.status, undefined);
        assert.match(result.message, /Manifest chứa dữ liệu không hợp lệ/);
        assert.equal(storage.getItem('vandao_core_version'), null);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download rejects unsupported manifest hash algorithms', async () => {
    const { storage, restoreDictionary } = installDownloadEnvironment({
        files: {},
        hashAlgorithm: 'sha256'
    });
    try {
        const result = await downloadAllOffline();
        assert.equal(result.success, false);
        assert.match(result.message, /thuật toán hash không được hỗ trợ/);
        assert.equal(storage.getItem('vandao_core_version'), null);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download re-fetches a cached asset whose content hash is wrong', async () => {
    const url = './data/cached-corrupt.json';
    const files = fixtureManifest([url]);
    const { cache, storage, restoreDictionary } = installDownloadEnvironment({ files });
    try {
        storage.setItem('vandao_core_version', JSON.stringify({ files }));
        const coreCache = await cache.api.open('jadeverse-core-v0.0.3');
        await coreCache.put(absoluteAssetUrl(url), new Response(JSON.stringify({ corrupted: true }), { status: 200 }));
        const result = await downloadAllOffline();
        assert.equal(result.status, 'completed');
        assert.equal(result.completed, 1);
        const cached = await coreCache.match(absoluteAssetUrl(url));
        assert.deepEqual(await cached.json(), { url: absoluteAssetUrl(url) });
        assert.equal(JSON.parse(storage.getItem('vandao_core_version')).files[url], files[url]);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download rejects content whose Git blob hash differs from the manifest', async () => {
    const files = fixtureManifest(['./data/fixture-mismatch.json']);
    const { cache, storage, restoreDictionary } = installDownloadEnvironment({
        files,
        fetchFile: async () => new Response(JSON.stringify({ tampered: true }), { status: 200 })
    });
    try {
        const result = await downloadAllOffline();
        assert.equal(result.status, 'failed');
        assert.equal(result.success, false);
        assert.equal(result.completed, 0);
        assert.equal(result.failed, 1);
        assert.equal(storage.getItem('vandao_core_version'), null);
        assert.equal(cache.entries.get('jadeverse-core-v0.0.3').size, 0);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});

test('offline download does not mark a version complete when a cache write fails', async () => {
    const files = fixtureManifest(['./data/fixture-a.json', './data/fixture-b.json']);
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
        assert.equal(cache.entries.get('jadeverse-core-v0.0.3').size, 1);
    } finally {
        restoreGlobals();
        restoreDictionary();
    }
});
