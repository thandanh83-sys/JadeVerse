import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { renderRecordMetadata, findRelatedAuthors, findRelatedWorks, findEncyclopediaItem, renderCopyButton, renderSkeleton, renderContemplativeQuestions, romanToInt, sortEncyData, renderPagination, changePage } from "../js/render.js";
import { DataHub } from "../js/network/data-hub.js";
import { STATE } from "../js/config.js";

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


test("RENDER — helper functions safely normalize malformed content and counts", () => {
  const copyButton = renderCopyButton("nội dung", '<img src=x onerror=alert(1)>');
  assert.ok(copyButton.includes("&lt;img"));
  assert.ok(!copyButton.includes("<img"));

  const skeleton = renderSkeleton(100000);
  assert.equal((skeleton.match(/skeleton-bach-ngoc/g) || []).length, 12);
  assert.equal((renderSkeleton(Number.NaN).match(/skeleton-bach-ngoc/g) || []).length, 3);

  const questions = renderContemplativeQuestions([
    null,
    [],
    { question: { html: "<script>" } },
    { question: "   " },
    { question: "Một câu hỏi hợp lệ?", quote: "<img src=x>" }
  ]);
  assert.ok(questions.includes("Một câu hỏi hợp lệ?"));
  assert.ok(questions.includes("&lt;img"));
  assert.ok(!questions.includes("<img"));

  assert.equal(romanToInt("IV"), 4);
  assert.equal(romanToInt("0"), 0);
  assert.equal(romanToInt(null), 999);
  assert.equal(romanToInt("not-roman"), 999);

  const sorted = sortEncyData([
    null,
    [],
    { id: 42, title: {} },
    { id: "author-z", title: "Z" },
    { id: "author-a", title: "A" }
  ], "ky-tai");
  assert.deepEqual(sorted.map(item => item.title), [{}, "A", "Z"]);
  assert.deepEqual(sortEncyData(null, "ky-tai"), []);
});


test("RENDER — related records reject malformed authors, works and mismatched IDs", () => {
  const previousGraph = DataHub.getGraph;
  const previousMetadata = DataHub.getMetadata;
  const current = { id: "render-current-item", _group: "tinh-hoa" };

  try {
    DataHub.getMetadata = id => id === current.id
      ? { id, group: "tinh-hoa", data: { id } }
      : null;
    DataHub.getGraph = () => ({
      author: { id: "bad-author", title: {}, name: {} },
      works: [
        null,
        [],
        { id: 42, title: "Sai ID" },
        { id: "empty-title", title: {} },
        { id: "good-work", title: "Tác phẩm hợp lệ" }
      ],
      relatedWorks: [
        null,
        [],
        { id: "no-title", title: {} },
        { id: "good-related", title: "Tác phẩm liên quan" }
      ]
    });

    assert.deepEqual(findRelatedAuthors(current), []);
    assert.deepEqual(findRelatedWorks(current, 50).map(work => work.id), ["good-related"]);
    assert.deepEqual(findRelatedWorks(current, 0), []);
    assert.deepEqual(findRelatedWorks(null), []);
    assert.deepEqual(findRelatedAuthors({ id: 42 }), []);
    assert.equal(findEncyclopediaItem(current.id, "ky-tai"), null);
    assert.deepEqual(findEncyclopediaItem(current.id, "tinh-hoa"), { id: current.id });
  } finally {
    DataHub.getGraph = previousGraph;
    DataHub.getMetadata = previousMetadata;
  }
});


test("PAGINATION — only allowlisted targets reach inline handlers", () => {
  const previousDocument = globalThis.document;
  const previousPage = STATE.currentPage;
  const calls = [];
  const pagination = {
    innerHTML: "initial",
    replaceChildren() { calls.push("clear"); this.innerHTML = ""; }
  };
  globalThis.document = {
    getElementById(id) {
      return id === "pagination-container" ? pagination : null;
    }
  };

  try {
    const attackId = "pagination-container');alert(1);//";
    const attackType = "heritage');alert(2);//";
    renderPagination(4, attackId, attackType);

    assert.ok(pagination.innerHTML.includes("window.changePage"));
    assert.ok(pagination.innerHTML.includes("'pagination-container', 'heritage'"));
    assert.ok(!pagination.innerHTML.includes(attackId));
    assert.ok(!pagination.innerHTML.includes(attackType));

    renderPagination("4);alert(1)//", "pagination-container", "heritage");
    assert.ok(calls.includes("clear"));

    const before = STATE.currentPage;
    changePage(0, "pagination-container", "heritage");
    changePage("NaN", "pagination-container", "heritage");
    changePage(1, "x');alert(1)//", "unknown");
    assert.equal(STATE.currentPage, before);
  } finally {
    STATE.currentPage = previousPage;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("RENDER — daily quotes hide provenance while verification data stays available internally", async () => {
  const [mainSource, renderSource, readerCss, quoteDataSource] = await Promise.all([
    readFile(new URL("../js/main.js", import.meta.url), "utf8"),
    readFile(new URL("../js/render.js", import.meta.url), "utf8"),
    readFile(new URL("../css/reader.css", import.meta.url), "utf8"),
    readFile(new URL("../data/data-danh-ngon.json", import.meta.url), "utf8")
  ]);

  const quoteRenderer = mainSource.match(/function renderRandomQuote\(\) \{([\s\S]*?)\n\}/);
  assert.ok(quoteRenderer, "daily quote renderer exists");
  assert.match(quoteRenderer[1], /quote\.verificationStatus !== 'needs-source'/);
  assert.match(quoteRenderer[1], /quote-text/);
  assert.match(quoteRenderer[1], /quote-author/);
  assert.match(quoteRenderer[1], /escapeHTML\(quote\.text\)/);
  assert.match(quoteRenderer[1], /escapeHTML\(author\)/);
  assert.doesNotMatch(quoteRenderer[1], /renderQuoteProvenance|quote\.source|quote\.verificationNote/);

  assert.doesNotMatch(renderSource, /renderQuoteProvenance|quote-provenance|quote-verification-status|quote-verification-note/);
  assert.doesNotMatch(readerCss, /quote-provenance|quote-source|quote-verification-status|quote-verification-note/);

  const quoteRows = JSON.parse(quoteDataSource);
  assert.ok(Array.isArray(quoteRows) && quoteRows.length > 0);
  assert.ok(quoteRows.every(record =>
    record && typeof record.source === "string"
    && typeof record.verificationStatus === "string"
    && typeof record.verificationNote === "string"
  ), "source and verification fields remain stored for internal review");
});


