import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('Service Worker fallback precache covers every nested Mộc JavaScript module', () => {
    const match = source.match(/const FALLBACK_ASSETS = \[([\s\S]*?)\n\];/);
    assert.ok(match, 'fallback asset list must remain statically discoverable');
    const fallback = new Set([...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]));
    const walk = directory => readdirSync(directory).flatMap(name => {
        const localPath = join(directory, name);
        if (statSync(localPath).isDirectory()) return walk(localPath);
        return localPath.endsWith('.js') ? [localPath] : [];
    });
    const root = fileURLToPath(new URL('../js/ai/', import.meta.url));
    const expected = walk(root).map(path => './js/ai/' + relative(root, path).split(sep).join('/'));
    const missing = expected.filter(path => !fallback.has(path));
    assert.deepEqual(missing, [], 'fallback must include agents, task adapters, native skills and core AI modules');
});

test('Service Worker keeps stale-while-revalidate alive until the cache write completes', async () => {
    const listeners = new Map();
    const waitUntilPromises = [];
    let cacheWriteCompleted = false;
    const cachedResponse = { ok: true, type: 'basic', clone() { return this; } };
    const networkResponse = { ok: true, type: 'basic', clone() { return this; } };
    const cache = {
        async match() { return cachedResponse; },
        async put() {
            await Promise.resolve();
            cacheWriteCompleted = true;
        }
    };
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: {},
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: {
            async open() { return cache; },
            async keys() { return []; },
            async delete() { return true; }
        },
        fetch: async () => networkResponse,
        URL,
        Response,
        AbortController,
        setTimeout,
        clearTimeout,
        console,
        Promise,
        Set,
        Array,
        Object,
        String,
        RegExp,
        Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });

    const handler = listeners.get('fetch');
    assert.equal(typeof handler, 'function');
    let responsePromise;
    const event = {
        request: {
            method: 'GET',
            url: 'https://example.test/van_hien/js/main.js',
            mode: 'cors',
            headers: { get: () => '' }
        },
        respondWith(promise) { responsePromise = promise; },
        waitUntil(promise) { waitUntilPromises.push(promise); }
    };
    handler(event);

    assert.equal(waitUntilPromises.length, 1, 'revalidation must extend FetchEvent lifetime');
    assert.strictEqual(await responsePromise, cachedResponse, 'stale cache should be returned immediately');
    await Promise.all(waitUntilPromises);
    assert.equal(cacheWriteCompleted, true, 'background cache update must finish before waitUntil resolves');
});

test('Service Worker activation survives optional navigation-preload and old-cache deletion failures', async () => {
    const listeners = new Map();
    const waitUntilPromises = [];
    let claimed = false;
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: {
                navigationPreload: {
                    async enable() { throw new Error('preload-unavailable'); }
                }
            },
            clients: { async claim() { claimed = true; } },
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: {
            async keys() { return ['vandao-static-v-old', 'unrelated-cache']; },
            async delete() { throw new Error('cache-delete-denied'); }
        },
        URL, Response, AbortController, setTimeout, clearTimeout, console,
        Promise, Set, Array, Object, String, RegExp, Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });
    const handler = listeners.get('activate');
    assert.equal(typeof handler, 'function');
    handler({ waitUntil(promise) { waitUntilPromises.push(promise); } });
    await Promise.all(waitUntilPromises);
    assert.equal(claimed, true, 'optional activation failures must not prevent clients.claim()');
});

test('Service Worker install bounds manifest and precache requests with a timeout', () => {
    assert.match(source, /fetchWithTimeout\(MANIFEST_URL, NETWORK_TIMEOUT, \{ cache: 'no-store' \}\)/);
    assert.match(source, /fetchWithTimeout\(url, NETWORK_TIMEOUT, \{ cache: 'no-store' \}\)/);
    assert.match(source, /const CACHE_VERSION = 'v\d+\.\d+\.\d+'/);
});

test('Service Worker rejects external and traversal manifest paths before fetch', () => {
    const listeners = new Map();
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: { scope: 'https://example.test/van_hien/' },
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: { async open() { return {}; }, async keys() { return []; }, async delete() { return true; } },
        fetch: async () => ({ ok: true, type: 'basic' }),
        URL, Response, AbortController, setTimeout, clearTimeout, console,
        Promise, Set, Array, Object, String, RegExp, Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });
    assert.equal(context.resolveLocalAssetUrl('https://outside.example/track'), null);
    assert.equal(context.resolveLocalAssetUrl('../outside.json'), null);
    assert.equal(context.resolveLocalAssetUrl('%2e%2e%2foutside.json'), null);
    assert.equal(context.resolveLocalAssetUrl('..\\\\outside.json'), null);
    assert.equal(
        context.resolveLocalAssetUrl('./js/main.js'),
        'https://example.test/van_hien/js/main.js'
    );
});

test('Service Worker serves the precached app shell when first navigation missed HTML_CACHE', async () => {
    const listeners = new Map();
    const shellResponse = { ok: true, type: 'basic', clone() { return this; } };
    const htmlCache = { async match() { return null; }, async put() {} };
    const staticCache = {
        async match(url) {
            return url === 'https://example.test/van_hien/' ? shellResponse : null;
        }
    };
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: {},
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: {
            async open(name) {
                return name === 'jadeverse-html-v0.0.10' ? htmlCache : staticCache;
            },
            async keys() { return []; },
            async delete() { return true; }
        },
        fetch: async () => { throw new Error('offline'); },
        URL, Response, AbortController, setTimeout, clearTimeout, console,
        Promise, Set, Array, Object, String, RegExp, Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });

    const handler = listeners.get('fetch');
    let responsePromise;
    handler({
        request: {
            method: 'GET',
            url: 'https://example.test/van_hien/',
            mode: 'navigate',
            headers: { get: () => 'text/html' }
        },
        preloadResponse: Promise.resolve(null),
        respondWith(promise) { responsePromise = promise; }
    });

    assert.strictEqual(
        await responsePromise,
        shellResponse,
        'offline navigation must fall back to the precached root document'
    );
});

test('Service Worker ignores a failed navigation preload and still checks the app-shell cache', async () => {
    const listeners = new Map();
    const shellResponse = { ok: true, type: 'basic', clone() { return this; } };
    const htmlCache = { async match() { return null; }, async put() {} };
    const staticCache = { async match() { return shellResponse; } };
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: {},
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: {
            async open(name) { return name === 'jadeverse-html-v0.0.10' ? htmlCache : staticCache; },
            async keys() { return []; },
            async delete() { return true; }
        },
        fetch: async () => { throw new Error('offline'); },
        URL, Response, AbortController, setTimeout, clearTimeout, console,
        Promise, Set, Array, Object, String, RegExp, Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });

    let responsePromise;
    listeners.get('fetch')({
        request: {
            method: 'GET',
            url: 'https://example.test/van_hien/',
            mode: 'navigate',
            headers: { get: () => 'text/html' }
        },
        preloadResponse: Promise.resolve({ ok: false, type: 'basic' }),
        respondWith(promise) { responsePromise = promise; }
    });

    assert.strictEqual(await responsePromise, shellResponse);
});

test('Service Worker falls back to static precache for JSON data when offline download cache is empty', async () => {
    const listeners = new Map();
    const waitUntilPromises = [];
    const dataResponse = { ok: true, type: 'basic', clone() { return this; } };
    const dataCache = { async match() { return null; }, async put() {} };
    const offlineCache = { async match() { return null; }, async put() {} };
    const staticCache = {
        async match(request) {
            return request.url.endsWith('/data/van/tac-pham/danh-muc.json') ? dataResponse : null;
        }
    };
    const context = {
        self: {
            location: { origin: 'https://example.test', href: 'https://example.test/van_hien/sw.js' },
            registration: {},
            addEventListener(name, handler) { listeners.set(name, handler); }
        },
        caches: {
            async open(name) {
                if (name === 'jadeverse-data-v0.0.10') return dataCache;
                if (name === 'jadeverse-core-v0.0.3') return offlineCache;
                if (name === 'jadeverse-static-v0.0.10') return staticCache;
                throw new Error('Unexpected cache: ' + name);
            },
            async keys() { return []; },
            async delete() { return true; }
        },
        fetch: async () => { throw new Error('offline'); },
        URL, Response, AbortController, setTimeout, clearTimeout, console,
        Promise, Set, Array, Object, String, RegExp, Map
    };
    vm.runInNewContext(source, context, { filename: 'sw.js' });

    let responsePromise;
    listeners.get('fetch')({
        request: {
            method: 'GET',
            url: 'https://example.test/van_hien/data/van/tac-pham/danh-muc.json',
            mode: 'cors',
            headers: { get: () => 'application/json' }
        },
        waitUntil(promise) { waitUntilPromises.push(promise); },
        respondWith(promise) { responsePromise = promise; }
    });

    assert.strictEqual(
        await responsePromise,
        dataResponse,
        'offline JSON fetch must fall back to the static manifest precache after offline and legacy caches miss'
    );
    await Promise.all(waitUntilPromises);
});


test('Current Mộc runtime assets are included in the static manifest and receive a fresh cache version', () => {
    const manifest = JSON.parse(readFileSync(new URL('../data/manifests/static-assets.json', import.meta.url), 'utf8'));
    const version = source.match(/const CACHE_VERSION = ['"]([^'"]+)['"]/)?.[1];
    assert.equal(version, 'v0.0.10', 'runtime asset changes must install a new static cache');
    assert.ok(manifest.js_core?.includes('./js/ai.js'), 'static manifest must precache the public Mộc facade');
    assert.ok(manifest.js_core?.includes('./js/runtime/rag-engine.js'), 'static manifest must precache the unified RAG runtime');
    assert.ok(manifest.js_network?.includes('./js/network/data-hub.js'), 'static manifest must precache DataHub');
});
