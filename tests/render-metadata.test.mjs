import test from "node:test";
import assert from "node:assert/strict";
import { renderRecordMetadata, renderQuoteProvenance, findRelatedAuthors } from "../js/render.js";
import { DataHub } from "../js/network/data-hub.js";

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

test("RENDER — unverified attribution and collection status are visible without raw HTML", () => {
  const html = renderRecordMetadata({
    id: "work-provenance-test",
    title: "Tuổi thơ thơ",
    author: "Tố Hữu",
    recordType: "collection",
    authorshipStatus: "unverified",
    attributionNote: "Chưa có bản ghi thư mục đáng tin cậy.",
    verificationStatus: "needs-source",
    verificationNote: "<script>alert(1)</script> cần đối chiếu."
  }, "tinh-hoa", {});

  assert.match(html, /Nhóm chủ đề \/ tuyển tập/);
  assert.match(html, /Chưa xác minh/);
  assert.match(html, /Chưa có nguồn kiểm chứng đầy đủ/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test("RENDER — quote provenance shows source and verification note safely", () => {
  const html = renderQuoteProvenance({
    source: "Tuyên ngôn Văn Đạo - Quyển 0",
    verificationStatus: "original-in-repository",
    verificationNote: "Nội dung gốc <không sửa> trong kho."
  });
  assert.match(html, /Nội dung gốc trong kho/);
  assert.match(html, /Tuyên ngôn Văn Đạo/);
  assert.match(html, /&lt;không sửa&gt;/);
  assert.doesNotMatch(html, /<không sửa>/);
});


test("RENDER — related work records are never mislabeled as related authors", () => {
  const previous = DataHub.getGraph;
  try {
    DataHub.getGraph = () => ({
      author: null,
      works: [],
      genres: ["truyen tho"],
      relatedWorks: [
        { id: "related-work", title: "Tác phẩm liên quan", author: "Nguyễn Du" }
      ]
    });

    assert.deepEqual(findRelatedAuthors({ id: "current-work" }), []);

    const author = { id: "author-related", title: "Chân Dung Tác Giả: Nguyễn Du" };
    DataHub.getGraph = () => ({
      author,
      works: [],
      genres: [],
      relatedWorks: []
    });
    assert.deepEqual(findRelatedAuthors({ id: "current-work" }), [
      { ...author, _reason: "Tác giả của tác phẩm" }
    ]);
  } finally {
    DataHub.getGraph = previous;
  }
});
