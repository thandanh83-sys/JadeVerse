import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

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

test('Service Worker install bounds manifest and precache requests with a timeout', () => {
    assert.match(source, /fetchWithTimeout\(MANIFEST_URL, NETWORK_TIMEOUT, \{ cache: 'no-store' \}\)/);
    assert.match(source, /fetchWithTimeout\(url, NETWORK_TIMEOUT, \{ cache: 'no-store' \}\)/);
    assert.match(source, /const CACHE_VERSION = 'v1\.5\.5'/);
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
