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
  const closed = css.match(/#fate-modal-overlay\\s*\\{([^}]*)\\}/);
  const opened = css.match(/#fate-modal-overlay\\.show\\s*\\{([^}]*)\\}/);
  assert.ok(closed, "closed overlay rule exists");
  assert.ok(opened, "opened overlay rule exists");
  assert.match(closed[1], /display:\\s*none/);
  assert.match(closed[1], /pointer-events:\\s*none/);
  assert.match(opened[1], /display:\\s*flex/);
  assert.match(opened[1], /pointer-events:\\s*auto/);
  assert.match(html, /id="fate-close-btn"/);
  assert.match(main, /getElementById\\('fate-close-btn'\\)/);
  assert.doesNotMatch(html, /onclick="[^"]*fate-modal-overlay/);
});

test("settings dialog JavaScript selector matches the existing HTML and CSS contract", async () => {
  const [html, main, css] = await Promise.all([
    read("../index.html"),
    read("../js/main.js"),
    read("../css/layouts.css")
  ]);
  assert.match(html, /<dialog id="settings-modal">/);
  assert.match(main, /getElementById\\('settings-modal'\\)/);
  assert.match(css, /#settings-modal\\s*\\{/);
  assert.doesNotMatch(main, /getElementById\\('settings-dialog'\\)/);
});

test("network status refresh targets the existing network-nodes class", async () => {
  const [html, main] = await Promise.all([
    read("../index.html"),
    read("../js/main.js")
  ]);
  assert.match(html, /class="network-nodes"/);
  assert.match(main, /querySelector\\('\\.network-nodes'\\)/);
  assert.doesNotMatch(main, /getElementById\\('network-nodes'\\)/);
});
