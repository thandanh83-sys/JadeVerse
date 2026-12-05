import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("closed fate overlay is removed from hit testing until explicitly opened", async () => {
  const [html, css, main] = await Promise.all([
    read("../index.html"),
    read("../css/reader.css"),
    read("../js/main.js")
  ]);
  const closed = css.match(/#fate-modal-overlay\s*\{([^}]*)\}/);
  const opened = css.match(/#fate-modal-overlay\.show\s*\{([^}]*)\}/);
  assert.ok(closed, "closed overlay rule exists");
  assert.ok(opened, "opened overlay rule exists");
  assert.match(closed[1], /display:\s*none/);
  assert.match(closed[1], /pointer-events:\s*none/);
  assert.match(opened[1], /display:\s*flex/);
  assert.match(opened[1], /pointer-events:\s*auto/);
  assert.match(html, /id="fate-close-btn"/);
  assert.match(main, /getElementById\('fate-close-btn'\)/);
  assert.doesNotMatch(html, /onclick="[^"]*fate-modal-overlay/);
});

test("settings dialog JavaScript selector matches the existing HTML and CSS contract", async () => {
  const [html, main, css] = await Promise.all([
    read("../index.html"),
    read("../js/main.js"),
    read("../css/layouts.css")
  ]);
  assert.match(html, /<dialog id="settings-modal">/);
  assert.match(main, /getElementById\('settings-modal'\)/);
  assert.match(css, /#settings-modal\s*\{/);
  assert.doesNotMatch(main, /getElementById\('settings-dialog'\)/);
});

test("network status refresh targets the existing network-nodes class", async () => {
  const [html, main] = await Promise.all([
    read("../index.html"),
    read("../js/main.js")
  ]);
  assert.match(html, /class="network-nodes"/);
  assert.match(main, /querySelector\('\.network-nodes'\)/);
  assert.doesNotMatch(main, /getElementById\('network-nodes'\)/);
});

test("catalogue views expose the DOM controls consumed by search and pagination", async () => {
  const html = await read("../index.html");
  for (const id of [
    "search-input", "clear-search-btn-heritage", "main-filter-bar",
    "sub-filter-bar", "heritage-grid", "heritage-count", "pagination-container",
    "encyclopedia-search", "clear-search-btn", "encyclopedia-filter-bar",
    "encyclopedia-container", "encyclopedia-count", "encyclopedia-pagination"
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
  assert.doesNotMatch(html, /id="encyclopedia-list"/);
});

test("encyclopedia filters use supported groups and render all catalogue groups", async () => {
  const [html, main, render] = await Promise.all([
    read("../index.html"),
    read("../js/main.js"),
    read("../js/render.js")
  ]);
  for (const group of ["all", "triet-thuyet", "ky-tai", "tinh-hoa", "the-loai"]) {
    assert.match(html, new RegExp(`data-filter="${group}"`));
  }
  assert.match(main, /encyclopediaFilterBar\?\.addEventListener\('click'/);
  assert.match(main, /window\.filterEncyclopediaGroup\?\.\(button\.dataset\.filter, button\)/);
  assert.match(render, /STATE\.currentEncyGroup === 'all'/);
  for (const group of ["triet-thuyet", "ky-tai", "tinh-hoa", "the-loai"]) {
    assert.match(render, new RegExp(`\\['${group}', APP_DATA\\.`));
  }
});

test("Thi Pháp button invokes the analysis pipeline using the actual page IDs", async () => {
  const [html, main] = await Promise.all([
    read("../index.html"),
    read("../js/main.js")
  ]);
  assert.match(html, /id="analyze-input"/);
  assert.match(html, /id="btn-analyze"/);
  assert.match(html, /id="analyze-result"/);
  assert.match(main, /getElementById\('analyze-input'\) \|\| document\.getElementById\('poemInput'\)/);
  assert.match(main, /analyzeButton\?\.addEventListener\('click', async \(\) =>/);
  assert.match(main, /await executePipeline\(\)/);
});

test("Service Worker update banner is connected to the waiting worker lifecycle", async () => {
  const [html, main, css] = await Promise.all([
    read("../index.html"),
    read("../js/main.js"),
    read("../css/layouts.css")
  ]);
  assert.match(html, /id="update-banner"[^>]*aria-hidden="true"/);
  assert.match(html, /id="update-btn"/);
  assert.match(html, /id="dismiss-btn"/);
  assert.doesNotMatch(html, /serviceWorker\.register/);
  assert.match(main, /registration\.addEventListener\('updatefound'/);
  assert.match(main, /waitingWorker\.postMessage\(\{ type: 'SKIP_WAITING' \}\)/);
  assert.match(main, /navigator\.serviceWorker\.addEventListener\('controllerchange'/);
  assert.match(main, /window\.location\.reload\(\)/);
  assert.match(css, /#update-banner\.show\s*\{/);
});

test("the removed footer is absent from the page and its stylesheet", async () => {
  const [html, css] = await Promise.all([
    read("../index.html"),
    read("../css/layouts.css")
  ]);
  assert.doesNotMatch(html, /<footer\b|class="app-footer"/i);
  assert.doesNotMatch(css, /\.app-footer|\.footer-grid|\.footer-col|\.footer-bottom/);
});


test("hero action buttons share Văn Hiến's white jade-glass hover, focus and press states", async () => {
  const [html, css] = await Promise.all([
    read("../index.html"),
    read("../css/reader.css")
  ]);
  assert.match(html, /class="btn-hero-primary"[^>]*>Khám Phá Tuyệt Tác</);
  assert.match(html, /class="btn-hero-secondary" id="btn-daily-poem"/);

  const sharedBase = css.match(/\.btn-hero-primary,\s*\.btn-hero-secondary\s*\{([^}]*)\}/);
  assert.ok(sharedBase, "both homepage actions share one base style");
  assert.match(sharedBase[1], /background:\s*rgba\(255,\s*255,\s*255,\s*0\.5\)/i);
  assert.match(sharedBase[1], /border:\s*1px solid rgba\(46,\s*139,\s*87,\s*0\.2\)/i);
  assert.match(sharedBase[1], /color:\s*var\(--text-main\)/);

  const interactiveStates = css.match(/\.btn-hero-primary:hover,[\s\S]*?\.btn-hero-secondary:active\s*\{([^}]*)\}/);
  assert.ok(interactiveStates, "hover, keyboard focus and pointer press share one state");
  assert.match(interactiveStates[1], /background:\s*rgba\(139,\s*184,\s*168,\s*0\.14\)/i);
  assert.match(interactiveStates[1], /border-color:\s*var\(--accent\)/);
  assert.match(interactiveStates[1], /color:\s*var\(--accent-text\)/);
  assert.match(interactiveStates[1], /box-shadow:\s*0 4px 12px rgba\(46,\s*139,\s*87,\s*0\.10\)/i);
  assert.match(css, /\.btn-hero-primary:focus-visible[\s\S]*?outline:\s*2px solid var\(--accent\)/);
  assert.doesNotMatch(css, /#C0E8D5|#A0D6B4|#F1E9D2|#E3DAC9/i);
});


test("daily poem button uses the supplied loading spinner within its bounds", async () => {
  const [html, css, spinner] = await Promise.all([
    read("../index.html"),
    read("../css/reader.css"),
    readFile(new URL("../assets/loading-spinner.webp", import.meta.url))
  ]);
  assert.match(html, /<img class="daily-poem-spinner" src="assets\/loading-spinner\.webp" width="28" height="28" alt="" aria-hidden="true"/);
  assert.match(css, /\.daily-poem-spinner\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;[^}]*object-fit:\s*contain;/s);
  assert.match(css, /\.btn-hero-secondary:hover \.daily-poem-spinner[\s\S]*?rotate\(180deg\)/);
  assert.equal(spinner.subarray(0, 4).toString("ascii"), "RIFF");
  assert.ok(spinner.length > 1000, "spinner asset is present and non-empty");
});


test("both hero buttons keep equal dimensions without losing either action", async () => {
  const [html, css, main] = await Promise.all([
    read("../index.html"),
    read("../css/reader.css"),
    read("../js/main.js")
  ]);

  const sharedButtonRule = css.match(/\.btn-hero-primary,\s*\n\.btn-hero-secondary\s*\{([^}]*)\}/);
  assert.ok(sharedButtonRule, "both buttons share a base rule");
  assert.match(sharedButtonRule[1], /width:\s*300px/);
  assert.match(sharedButtonRule[1], /height:\s*58px/);
  assert.match(sharedButtonRule[1], /box-sizing:\s*border-box/);
  assert.match(sharedButtonRule[1], /white-space:\s*nowrap/);

  const mobileSection = css.match(/@media\s*\(max-width:\s*850px\)\s*\{([\s\S]*)$/);
  assert.ok(mobileSection, "mobile responsive rules exist");
  const mobileRule = mobileSection[1].match(/\.btn-hero-primary, \.btn-hero-secondary\s*\{([^}]*)\}/);
  assert.ok(mobileRule, "both buttons share the mobile size rule");
  assert.match(mobileRule[1], /width:\s*min\(100%, 320px\)/);
  assert.match(mobileRule[1], /height:\s*58px/);

  assert.match(html, /class="btn-hero-primary" onclick="window\.switchView\('heritage'\)">Khám Phá Tuyệt Tác/);
  assert.match(html, /class="btn-hero-secondary" id="btn-daily-poem"/);
  assert.match(html, /src="assets\/loading-spinner\.webp"/);
  assert.match(main, /getElementById\('btn-daily-poem'\)/);
  assert.match(main, /dailyPoemButton\?\.addEventListener\('click'/);
  assert.match(main, /dailyPoemButton\.setAttribute\('aria-busy', 'true'\)/);
  assert.match(main, /await dailyPoemRuntime\.init\(/);
  assert.match(main, /dailyPoemRuntime\.generate\(/);
  assert.match(main, /quoteContainer\.textContent = generatedText\.trim\(\)/);
  assert.match(main, /authorContainer\.textContent = 'Mộc · Sáng tác mới'/);
  assert.match(main, /dailyPoemButton\.removeAttribute\('aria-busy'\)/);
});
