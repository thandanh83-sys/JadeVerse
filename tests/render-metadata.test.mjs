import test from "node:test";
import assert from "node:assert/strict";
import { renderRecordMetadata } from "../js/render.js";

test("RENDER — author profile exposes era, nationality, style, tags and sources safely", () => {
  const html = renderRecordMetadata({
    id: "author-ui-test",
    era: "THẾ KỶ XIX",
    nationality: "Việt Nam",
    style: ["thơ trữ tình", "<img src=x onerror=alert(1)>"],
    tags: ["nhân đạo"],
    sourceReferences: [
      "https://example.org/author",
      "javascript:alert(1)"
    ]
  }, "ky-tai", {});

  assert.match(html, /THẾ KỶ XIX/);
  assert.match(html, /Việt Nam/);
  assert.match(html, /thơ trữ tình/);
  assert.match(html, /&lt;img/);
  assert.match(html, /https:\/\/example\.org/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /Nguồn tham khảo/);
});

test("RENDER — work profile exposes author, genres, script, moods and tags", () => {
  const html = renderRecordMetadata({
    id: "work-ui-test",
    author: "Nguyễn Du",
    era: "TK 19",
    loai_hinh: "thi-ca",
    the_loai: ["Truyện thơ Nôm", "Lục bát"],
    script: "Chữ Nôm",
    cam_xuc: ["bi thương"],
    tags: ["nhân đạo"]
  }, "tinh-hoa", {});

  for (const field of ["Nguyễn Du", "TK 19", "thi-ca", "Truyện thơ Nôm", "Lục bát", "Chữ Nôm", "bi thương", "nhân đạo"]) {
    assert.ok(html.includes(field), "missing metadata field: " + field);
  }
});
