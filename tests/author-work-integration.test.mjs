import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";
import { appendRelatedSection } from "../js/render.js";

const readJson = async path => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const normalize = value => String(value || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

test("production author-to-work index resolves Nguyễn Du and the full profile list", async () => {
  const [authors, works, authorDetail] = await Promise.all([
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json"),
    readJson("../data/tac-gia/tac-gia-nguyen-du.json")
  ]);
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousFetch = globalThis.fetch;

  APP_DATA.AUTHOR_DATA = authors;
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_INDEX = new Map();
  STATE.GLOBAL_RECORDS = [
    ...authors.map(data => ({ id: data.id, group: "ky-tai", data })),
    ...works.map(data => ({ id: data.id, group: "tinh-hoa", data }))
  ];
  for (const record of STATE.GLOBAL_RECORDS) {
    if (!STATE.GLOBAL_INDEX.has(record.id)) STATE.GLOBAL_INDEX.set(record.id, record);
  }
  globalThis.fetch = async url => {
    assert.match(String(url), /tac-gia-nguyen-du\.json$/);
    return { ok: true, async json() { return authorDetail; } };
  };
  DataHub.clearCache();

  try {
    const result = await KnowledgeAgent.listAuthorWorks("Nguyễn Du");
    for (const title of [
      "Thanh Hiên thi tập",
      "Nam trung tạp ngâm",
      "Bắc hành tạp lục",
      "Truyện Kiều",
      "Văn chiêu hồn"
    ]) assert.ok(result.answer.includes(title), `missing expected title: ${title}`);
    assert.equal(result.meta.some(work => work.id === "truyen-kieu"), true);
    assert.match(result.detail, /1 tác phẩm có bản ghi riêng/);
  } finally {
    globalThis.fetch = previousFetch;
    APP_DATA.AUTHOR_DATA = previousAuthors;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("author profile renderer exposes catalogue works as navigable cards and profile-only works as non-links", async () => {
  const [authors, works, authorDetail] = await Promise.all([
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json"),
    readJson("../data/tac-gia/tac-gia-nguyen-du.json")
  ]);
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousDocument = globalThis.document;

  APP_DATA.AUTHOR_DATA = authors;
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_INDEX = new Map();
  STATE.GLOBAL_RECORDS = [
    ...authors.map(data => ({ id: data.id, group: "ky-tai", data })),
    ...works.map(data => ({ id: data.id, group: "tinh-hoa", data }))
  ];
  for (const record of STATE.GLOBAL_RECORDS) {
    if (!STATE.GLOBAL_INDEX.has(record.id)) STATE.GLOBAL_INDEX.set(record.id, record);
  }
  DataHub.clearCache();

  try {
    let appended = null;
    globalThis.document = {
      createElement(tagName) {
        return { tagName, className: "", innerHTML: "" };
      }
    };
    const container = {
      querySelector() { return null; },
      appendChild(node) { appended = node; }
    };
    const author = authors.find(item => item.id === "tac-gia-nguyen-du");
    appendRelatedSection(container, author, "ky-tai", authorDetail);

    assert.ok(appended, "author detail should append a works section");
    assert.match(appended.innerHTML, /Tác phẩm của tác giả/);
    assert.match(appended.innerHTML, /data-route-id="truyen-kieu"/);
    assert.match(appended.innerHTML, /Thanh Hiên thi tập/);
    assert.match(appended.innerHTML, /Chỉ được ghi nhận trong hồ sơ tác giả/);
    assert.doesNotMatch(
      appended.innerHTML.match(/Thanh Hiên thi tập[\s\S]*?<\/div>/)?.[0] || "",
      /data-route-encyclopedia/
    );
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    APP_DATA.AUTHOR_DATA = previousAuthors;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("production work-to-author graph resolves Truyện Kiều back to Nguyễn Du", async () => {
  const [authors, works] = await Promise.all([
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json")
  ]);
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;

  APP_DATA.AUTHOR_DATA = authors;
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_INDEX = new Map();
  STATE.GLOBAL_RECORDS = [
    ...authors.map(data => ({ id: data.id, group: "ky-tai", data })),
    ...works.map(data => ({ id: data.id, group: "tinh-hoa", data }))
  ];
  for (const record of STATE.GLOBAL_RECORDS) {
    if (!STATE.GLOBAL_INDEX.has(record.id)) STATE.GLOBAL_INDEX.set(record.id, record);
  }
  DataHub.clearCache();

  try {
    const graph = DataHub.getGraph("truyen-kieu");
    assert.equal(graph?.author?.id, "tac-gia-nguyen-du");
    assert.equal(graph.author.title, "Chân Dung Tác Giả: Nguyễn Du");
  } finally {
    APP_DATA.AUTHOR_DATA = previousAuthors;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("Lý Bạch's orphaned poem is indexed and navigable from the author profile", async () => {
  const [authors, works, authorDetail] = await Promise.all([
    readJson("../data/data-tac-gia.json"),
    readJson("../data/data-tac-pham.json"),
    readJson("../data/tac-gia/tac-gia-ly-bach.json")
  ]);
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousFetch = globalThis.fetch;
  const previousDocument = globalThis.document;

  APP_DATA.AUTHOR_DATA = authors;
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_INDEX = new Map();
  STATE.GLOBAL_RECORDS = [
    ...authors.map(data => ({ id: data.id, group: "ky-tai", data })),
    ...works.map(data => ({ id: data.id, group: "tinh-hoa", data }))
  ];
  for (const record of STATE.GLOBAL_RECORDS) {
    if (!STATE.GLOBAL_INDEX.has(record.id)) STATE.GLOBAL_INDEX.set(record.id, record);
  }
  globalThis.fetch = async url => {
    assert.match(String(url), /tac-gia-ly-bach\.json$/);
    return { ok: true, async json() { return authorDetail; } };
  };
  DataHub.clearCache();

  try {
    const result = await KnowledgeAgent.listAuthorWorks("Lý Bạch");
    for (const title of ["Tĩnh Dạ Tứ", "Tương tiến tửu", "Hành lộ nan", "Hoàng Hạc lâu tống Mạnh Hạo Nhiên chi Quảng Lăng"]) {
      assert.ok(result.answer.includes(title), `missing Lý Bạch work: ${title}`);
    }
    assert.ok(result.meta.some(work => work.id === "tinh-da-tu"));

    let appended = null;
    globalThis.document = {
      createElement(tagName) { return { tagName, className: "", innerHTML: "" }; }
    };
    const container = {
      querySelector() { return null; },
      appendChild(node) { appended = node; }
    };
    appendRelatedSection(container, authors.find(a => a.id === "tac-gia-ly-bach"), "ky-tai", authorDetail);
    assert.match(appended.innerHTML, /data-route-id="tinh-da-tu"/);
    assert.match(appended.innerHTML, /Tương tiến tửu/);
    assert.match(appended.innerHTML, /Chỉ được ghi nhận trong hồ sơ tác giả/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    APP_DATA.AUTHOR_DATA = previousAuthors;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});
