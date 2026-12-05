import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { downloadAllOffline } from "../js/offline.js";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

function installOfflineGlobals(t, { cachedResponse = null } = {}) {
  const names = ["fetch", "caches", "localStorage", "document", "navigator"];
  const previous = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const stored = new Map();
  const requests = [];
  let savedManifest = null;

  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    writable: true,
    value: async url => {
      const value = String(url);
      requests.push(value);
      if (value.includes("data-version.json")) {
        return new Response(JSON.stringify({
          files: { "./data/example-core.json": "same-hash" }
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response('{"ok":true}', {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  });
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    writable: true,
    value: {
      open: async () => ({
        match: async url => stored.get(String(url))?.clone() || cachedResponse?.clone() || null,
        put: async (url, response) => { stored.set(String(url), response.clone()); }
      })
    }
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: () => JSON.stringify({ files: { "./data/example-core.json": "same-hash" } }),
      setItem: (_key, value) => { savedManifest = value; },
      removeItem: () => {}
    }
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: { getElementById: () => null }
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: { storage: { estimate: async () => ({ usage: 1024, quota: 1024 * 1024 }) } }
  });

  t.after(() => {
    for (const name of names) {
      const descriptor = previous.get(name);
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  return { requests, stored, get savedManifest() { return savedManifest; } };
}

test("same manifest hash is re-downloaded when its offline cache entry is missing", async t => {
  const state = installOfflineGlobals(t);
  const result = await downloadAllOffline();

  assert.equal(result.success, true);
  assert.equal(result.status, "completed");
  assert.equal(result.total, 1);
  assert.equal(result.completed, 1);
  assert.equal(result.failed, 0);
  assert.ok(state.requests.some(url => url.includes("example-core.json")));
  assert.ok(state.stored.has("./data/example-core.json"));
  assert.ok(state.savedManifest);
});

test("up-to-date offline result has a stable result shape when all cache entries exist", async t => {
  const state = installOfflineGlobals(t, {
    cachedResponse: new Response('{"ok":true}', { status: 200 })
  });
  const result = await downloadAllOffline();

  assert.deepEqual({
    success: result.success,
    status: result.status,
    total: result.total,
    completed: result.completed,
    failed: result.failed
  }, {
    success: true,
    status: "up-to-date",
    total: 0,
    completed: 0,
    failed: 0
  });
  assert.equal(state.requests.filter(url => url.includes("example-core.json")).length, 0);
});

test("Service Worker preserves and serves the separately downloaded offline library", async () => {
  const sw = await read("../sw.js");
  assert.match(sw, /const OFFLINE_CACHE = 'vandao-core-v1\.3\.0'/);
  assert.match(sw, /RUNTIME_CACHE, OFFLINE_CACHE\]\s*\.includes\(name\)/);
  assert.match(sw, /staleWhileRevalidate\(request, DATA_CACHE, OFFLINE_CACHE\)/);
  assert.match(sw, /const fallbackCache = await caches\.open\(fallbackCacheName\)/);
});

test("Service Worker only caches successful navigation responses and validates manifest entries", async () => {
  const sw = await read("../sw.js");
  assert.match(sw, /preloadResponse\.ok && preloadResponse\.type === 'basic'/);
  assert.match(sw, /networkResponse\.ok && networkResponse\.type === 'basic'/);
  assert.match(sw, /typeof item !== 'string' \|\| !item\.trim\(\)/);
  for (const path of [
    "./js/ai/math-utils.js",
    "./js/ai/work-policy.js",
    "./js/network/dictionary-db.js",
    "./data/manifests/data-version.json"
  ]) {
    assert.ok(sw.includes(path), "missing fallback dependency " + path);
  }
});

test("offline settings exposes progress, cancellation, and accurate up-to-date messaging", async () => {
  const [html, main, css] = await Promise.all([
    read("../index.html"),
    read("../js/main.js"),
    read("../css/layouts.css")
  ]);
  for (const id of [
    "offline-progress-section", "offline-progress-text", "offline-progress-percent",
    "offline-progress-track", "offline-progress-bar", "offline-btn-cancel"
  ]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(main, /result\.status === 'up-to-date'/);
  assert.doesNotMatch(main, /result\.total - result\.failed/);
  const cancelBlock = main.match(/btnOfflineCancel\.addEventListener\('click', \(\) => \{([\s\S]*?)\}\);/);
  assert.ok(cancelBlock, "cancel event handler exists");
  assert.match(cancelBlock[1], /cancelDownload\(\)/);
  assert.match(cancelBlock[1], /btnOfflineCancel\.disabled = true/);
  assert.doesNotMatch(cancelBlock[1], /btnOfflineStart\.disabled = false/);
  assert.match(css, /\.offline-progress-track\s*\{/);
});
