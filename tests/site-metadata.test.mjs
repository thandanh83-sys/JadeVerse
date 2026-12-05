import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ITEMS_PER_PAGE, ENCY_ITEMS_PER_PAGE } from "../js/config.js";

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
  const [main, sw] = await Promise.all([
    readText("../js/main.js"),
    readText("../sw.js")
  ]);
  const registration = main.match(/navigator\.serviceWorker\.register\(['"]\.\/sw\.js\?v=([^'"]+)['"]\)/);
  const cache = sw.match(/const CACHE_VERSION\s*=\s*['"]([^'"]+)['"]/);
  assert.ok(registration, "Service Worker registration URL is present");
  assert.ok(cache, "Service Worker cache version is present");
  assert.equal(registration[1], cache[1].replace(/^v/, ''));
});


test("project release and cache versions are consistent across the app and PWA", async () => {
  const [version, manifest, html, main, offline, sw] = await Promise.all([
    readText("../VERSION"),
    readJson("../manifest.json"),
    readText("../index.html"),
    readText("../js/main.js"),
    readText("../js/offline.js"),
    readText("../sw.js")
  ]);
  const release = version.trim();
  const appVersion = html.match(/window\.VD_APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  const swRegistration = main.match(/navigator\.serviceWorker\.register\(['"]\.\/sw\.js\?v=([^'"]+)['"]\)/);
  const swCache = sw.match(/const CACHE_VERSION\s*=\s*['"]v?([^'"]+)['"]/);
  const offlineCache = offline.match(/const CACHE_NAME\s*=\s*['"]vandao-core-v([^'"]+)['"]/);
  assert.match(release, /^\d+\.\d+\.\d+$/, "release version uses semantic versioning");
  assert.equal(manifest.version, release);
  const appMeta = html.match(/<meta name="app-version" content="([^"]+)"/);
  assert.ok(appVersion, "application version is present");
  assert.ok(appMeta, "application version metadata is present");
  assert.equal(appVersion[1], release);
  assert.equal(appMeta[1].replace(/^v/, ""), release);
  assert.ok(swRegistration, "service worker registration version is present");
  assert.ok(swCache, "service worker cache version is present");
  assert.equal(swRegistration[1], swCache[1]);
  assert.ok(offlineCache, "offline core cache version is present");
  assert.equal(offlineCache[1], release);
});


test("encyclopedia routes all four data groups to existing catalogues", async () => {
  const [index, theory, authors, works, genres, genreNode, html, renderer, main] = await Promise.all([
    readJson("../data/manifests/index.json"),
    readJson("../data/data-ly-thuyet.json"),
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json"),
    readJson("../data/data-tu-dien-the-loai.json"),
    readJson("../data/manifests/node-the-loai.json"),
    readText("../index.html"),
    readText("../js/render.js"),
    readText("../js/main.js")
  ]);
  const expected = { "triet-thuyet": theory.length, "ky-tai": authors.length, "tinh-hoa": works.length, "the-loai": genres.length };
  for (const [group, count] of Object.entries(expected)) {
    assert.ok(index.routing[group], "missing route for " + group);
    const node = index.nodes.find(item => item.id === index.routing[group]);
    assert.ok(node, "missing manifest node for " + group);
    assert.equal(node.recordCount, count, "manifest count mismatch for " + group);

  }
  assert.equal(genreNode.endpoint, "../data-tu-dien-the-loai.json");
  assert.equal(genreNode.recordCount, genres.length);
  assert.ok(renderer.includes("STATE.currentEncyGroup === 'the-loai'") && renderer.includes("APP_DATA.THE_LOAI_DATA"));
  assert.ok(main.includes("window.filterEncyclopediaGroup = filterEncyclopediaGroup"), "group filter handler is exposed to the UI");
  assert.ok(main.includes("initMainFilters();") && main.includes("buildGlobalIndex();") && main.includes("renderEncyclopedia();"));
  assert.ok(main.includes("requestIdleCallback(callback, { timeout: 1500 })"));
});

test("settings network panel shows group labels and right-aligned load states only", async () => {
  const [html, main, css] = await Promise.all([
    readText("../index.html"), readText("../js/main.js"), readText("../css/layouts.css")
  ]);
  assert.ok(html.includes("Mạng Lưới Tri Thức</p>"));
  assert.ok(!html.includes("Mạng Lưới Tri Thức (DataHub)"));
  assert.ok(!/network-summary-text|network-refresh-btn|network-dots/.test(html));
  assert.ok(main.includes("ready ? 'Sẵn sàng' : 'Không tải được'"));
  assert.ok(css.includes("justify-content: space-between") && css.includes(".network-node-status.offline"));
});


test("all catalogue pagination surfaces show exactly five records per page", () => {
  assert.equal(ITEMS_PER_PAGE, 5, "Văn Hiến work catalogue page size");
  assert.equal(ENCY_ITEMS_PER_PAGE, 5, "Đại Bách Khoa catalogue page size");
});


test("settings network panel has four consistently highlighted rows with right-aligned statuses", async () => {
  const [html, main, css, sw] = await Promise.all([
    readText("../index.html"),
    readText("../js/main.js"),
    readText("../css/layouts.css"),
    readText("../sw.js")
  ]);

  assert.ok(html.includes('href="css/layouts.css?v=settings-network-v2"'));

  assert.ok(!/thực thể trong mạng lưới|network-summary-text|network-refresh-btn|network-refresh|network-dots/i.test(html + main));
  assert.ok(![
    ".network-summary", ".network-summary-text", ".network-dot",
    ".network-timestamp", ".network-refresh"
  ].some(selector => css.includes(selector)));
  assert.ok(css.includes("grid-template-columns: minmax(0, 1fr) auto !important"));
  assert.ok(css.includes("background: rgba(139, 184, 168, 0.11) !important"));
  assert.ok(css.includes(".network-node-label::before") && css.includes("content: none !important"));
  for (const label of ["Triết Thuyết", "Kỳ Tài", "Tinh Hoa", "Thể Loại"]) {
    assert.ok(main.includes("label: '" + label + "'"), "missing network row: " + label);
  }
  assert.ok(main.includes('class="network-node-row"'));
  assert.ok(main.includes('class="network-node-label"'));
  assert.ok(main.includes('class="network-node-status \${status}"'));

});
