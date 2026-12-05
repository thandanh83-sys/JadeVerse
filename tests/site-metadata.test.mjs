import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const readText = path => readFile(new URL(path, import.meta.url), "utf8");
const readJson = async path => JSON.parse(await readText(path));

test("canonical and Open Graph URLs point to this repository's Pages owner", async () => {
  const html = await readText("../index.html");
  const expectedBase = "https://thandanh83-sys.github.io/van_hien/";
  const getAttribute = (pattern, label) => {
    const match = html.match(pattern);
    assert.ok(match, label + " metadata is present");
    return match[1];
  };

  assert.equal(getAttribute(/<link rel="canonical" href="([^"]+)"/i, "canonical"), expectedBase);
  assert.equal(getAttribute(/<meta property="og:url" content="([^"]+)"/i, "Open Graph URL"), expectedBase);
  assert.equal(getAttribute(/<meta property="og:image" content="([^"]+)"/i, "Open Graph image"), expectedBase + "assets/khung.jpg");
});

test("PWA shortcut counts match the author and work catalogues", async () => {
  const [manifest, index, authors, works] = await Promise.all([
    readJson("../manifest.json"),
    readJson("../data/manifests/index.json"),
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json")
  ]);
  const authorNode = index.nodes.find(node => node.id === "node-ky-tai");
  const workNode = index.nodes.find(node => node.id === "node-tinh-hoa");
  assert.ok(authorNode);
  assert.ok(workNode);
  assert.equal(authorNode.recordCount, authors.length);
  assert.equal(workNode.recordCount, works.length);
  assert.ok(manifest.shortcuts[0].description.includes(String(works.length)) && manifest.shortcuts[0].description.includes("tác phẩm"));
  assert.ok(manifest.shortcuts[1].description.includes(authors.length + " tác giả"));
});

test("Service Worker cache version matches the registration URL", async () => {
  const [html, sw] = await Promise.all([
    readText("../index.html"),
    readText("../sw.js")
  ]);
  const registration = html.match(/const swUrl = ['"]\.\/sw\.js\?v=([^'"]+)['"]/);
  const cache = sw.match(/const CACHE_VERSION\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(registration, "Service Worker registration URL is present");
  assert.ok(cache, "Service Worker cache version is present");
  assert.equal(registration[1], cache[1].replace(/^v/, ''));
});


test("project release version is consistent across the app and PWA", async () => {
  const [version, manifest, html, offline] = await Promise.all([
    readText("../VERSION"),
    readJson("../manifest.json"),
    readText("../index.html"),
    readText("../js/offline.js")
  ]);
  const release = version.trim();
  const appVersion = html.match(/window\.VD_APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  const swRegistration = html.match(/const swUrl = ['"]\.\/sw\.js\?v=([^'"]+)['"]/);
  const offlineCache = offline.match(/const CACHE_NAME\s*=\s*['"]vandao-core-v([^'"]+)['"]/);
  assert.equal(release, "1.0.0");
  assert.equal(manifest.version, release);
  assert.ok(appVersion, "application version is present");
  assert.equal(appVersion[1], release);
  assert.ok(swRegistration, "service worker registration version is present");
  assert.equal(swRegistration[1], release);
  assert.ok(offlineCache, "offline core cache version is present");
  assert.equal(offlineCache[1], release);
});
