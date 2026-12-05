import test from "node:test";
import assert from "node:assert/strict";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";
import { LiteratureAgent } from "../js/ai/agents/literature.js";

const author = {
  id: "tac-gia-nguyen-du",
  title: "Chân Dung Tác Giả: Nguyễn Du"
};
const work = {
  id: "truyen-kieu",
  title: "Truyện Kiều",
  author: "Nguyễn Du"
};
const profileWorks = [
  { id: "thanh-hien-thi-tap", title: "Thanh Hiên thi tập", recordStatus: "profile-only" },
  { id: "nam-trung-tap-ngam", title: "Nam trung tạp ngâm", recordStatus: "profile-only" },
  { id: "bac-hanh-tap-luc", title: "Bắc hành tạp lục", recordStatus: "profile-only" },
  { id: "truyen-kieu", title: "Đoạn trường tân thanh", aliases: ["Truyện Kiều"], recordStatus: "catalogued" },
  { id: "van-chieu-hon", title: "Văn chiêu hồn", recordStatus: "profile-only" }
];

function installFixture() {
  const authorRow = { id: author.id, group: "ky-tai", data: author, key: "ky-tai:" + author.id };
  const workRow = { id: work.id, group: "tinh-hoa", data: work, key: "tinh-hoa:" + work.id };
  APP_DATA.AUTHOR_DATA = [author];
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_INDEX = new Map([
    [author.id, authorRow],
    [work.id, workRow]
  ]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([
    [authorRow.key, authorRow],
    [workRow.key, workRow]
  ]);
  STATE.GLOBAL_RECORDS = [authorRow, workRow];
  DataHub.clearCache();
}

test("author-work question is classified as a factoid and extracts only the author name", () => {
  const parsed = SmartInputParser.parse("Nguyễn Du có những tác phẩm gì?");
  assert.equal(parsed.intent, "list-author-works");
  assert.equal(parsed.isFactoid, true);
  assert.equal(parsed.isDeepQuery, false);
  assert.equal(parsed.coreKeyword, "nguyen du");
});

test("unknown long questions are not automatically sent to literary analysis", () => {
  const parsed = SmartInputParser.parse("Xin cho biết thông tin tổng quan về một nhà văn trong lịch sử văn học Việt Nam?");
  assert.equal(parsed.intent, "search");
  assert.equal(parsed.isDeepQuery, false);
});

test("common author-work phrasings all resolve to the author name", () => {
  const questions = [
    "Các tác phẩm của Nguyễn Du",
    "Liệt kê tác phẩm của Nguyễn Du",
    "Nguyễn Du sáng tác những tác phẩm nào?"
  ];
  for (const question of questions) {
    const parsed = SmartInputParser.parse(question);
    assert.equal(parsed.intent, "list-author-works", question);
    assert.equal(parsed.coreKeyword, "nguyen du", question);
  }
});

test("DataHub resolves author-to-work relations without accent-sensitive string matching", () => {
  installFixture();
  assert.deepEqual(DataHub.getWorksByAuthor("tac-gia-nguyen-du").map(item => item.id), ["truyen-kieu"]);
  assert.deepEqual(DataHub.getWorksByAuthor("Nguyễn Du").map(item => item.id), ["truyen-kieu"]);
});

test("KnowledgeAgent combines profile-listed works and catalog records without duplicating aliases", async () => {
  installFixture();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() { return { id: author.id, works: profileWorks }; }
  });
  try {
    const parsed = SmartInputParser.parse("Nguyễn Du có những tác phẩm gì?");
    const result = await KnowledgeAgent.listAuthorWorks(parsed.coreKeyword);
    for (const title of [
      "Thanh Hiên thi tập",
      "Nam trung tạp ngâm",
      "Bắc hành tạp lục",
      "Truyện Kiều (Đoạn trường tân thanh)",
      "Văn chiêu hồn"
    ]) assert.ok(result.answer.includes(title), "missing " + title);
    assert.equal((result.answer.match(/Truyện Kiều/g) || []).length, 1);
    assert.equal(result.meta.length, 1);
    assert.equal(result.meta[0].id, "truyen-kieu");
    assert.match(result.detail, /không phải xác nhận/);
  } finally {
    globalThis.fetch = previousFetch;
    DataHub.clearCache();
  }
});

test("unknown author requests abstain instead of returning unrelated works", async () => {
  installFixture();
  const result = await KnowledgeAgent.listAuthorWorks("Tác giả không có trong dữ liệu");
  assert.match(result.answer, /Không tìm thấy tác giả/);
  assert.deepEqual(result.meta, []);
});


test("KnowledgeAgent explores genre records and includes only linked catalogue works", async () => {
  installFixture();
  const genre = {
    id: "genre-test",
    name: "Thể loại kiểm thử",
    description: "Mô tả thể loại kiểm thử.",
    verificationStatus: "needs-source",
    verificationNote: "Mô tả cần nguồn học thuật.",
    related: ["truyen-kieu", "missing-work"]
  };
  const genreRow = {
    id: genre.id,
    group: "the-loai",
    data: genre,
    key: "the-loai:" + genre.id
  };
  STATE.GLOBAL_INDEX.set(genre.id, genreRow);
  STATE.GLOBAL_INDEX_BY_KEY.set(genreRow.key, genreRow);
  STATE.GLOBAL_RECORDS.push(genreRow);
  DataHub.clearCache();

  const result = await KnowledgeAgent.exploreEntity("Thể loại kiểm thử");
  assert.match(result.answer, /Thể loại kiểm thử/);
  assert.match(result.detail, /Mô tả cần nguồn học thuật/);
  assert.deepEqual(result.meta.map(item => item.id), ["truyen-kieu"]);
});

test("KnowledgeAgent returns null when a resolved record is missing from the canonical index", async () => {
  installFixture();
  const previousIndex = STATE.GLOBAL_INDEX;
  STATE.GLOBAL_INDEX = new Map();
  DataHub.clearCache();
  try {
    assert.equal(await KnowledgeAgent.exploreEntity("Truyện Kiều"), null);
  } finally {
    STATE.GLOBAL_INDEX = previousIndex;
    DataHub.clearCache();
  }
});

test("KnowledgeAgent safely handles author records with name-only metadata and non-text detail content", async () => {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY,
    records: STATE.GLOBAL_RECORDS,
    fetch: globalThis.fetch
  };
  const authorRecord = {
    id: "author-name-only",
    group: "ky-tai",
    data: { id: "author-name-only", name: "Tác giả chỉ có tên", desc: "Tiểu sử dự phòng." },
    key: "ky-tai:author-name-only"
  };
  APP_DATA.AUTHOR_DATA = [authorRecord.data];
  APP_DATA.WORKS_DATA = [];
  STATE.GLOBAL_INDEX = new Map([[authorRecord.id, authorRecord]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[authorRecord.key, authorRecord]]);
  STATE.GLOBAL_RECORDS = [authorRecord];
  globalThis.fetch = async () => ({
    ok: true,
    async json() { return { id: authorRecord.id, content: { unexpected: true }, works: [] }; }
  });
  DataHub.clearCache();
  try {
    const info = await KnowledgeAgent.getAuthorInfo("Tác giả chỉ có tên");
    assert.equal(info.answer, "Tiểu sử dự phòng.");
    assert.match(info.detail, /Tác giả chỉ có tên/);

    const list = await KnowledgeAgent.listAuthorWorks("Tác giả chỉ có tên");
    assert.match(list.answer, /Tác giả chỉ có tên/);
    assert.match(list.answer, /Chưa có tác phẩm nào/);
  } finally {
    globalThis.fetch = previous.fetch;
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    STATE.GLOBAL_RECORDS = previous.records;
    DataHub.clearCache();
  }
});


test("LiteratureAgent does not treat punctuation-only genre input as an unfiltered recommendation", async () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  APP_DATA.WORKS_DATA = [
    { id: "recommend-poetry", title: "Tập thơ kiểm thử", the_loai: ["Thơ"] },
    { id: "recommend-prose", title: "Tập văn xuôi kiểm thử", the_loai: ["Văn xuôi"] }
  ];
  try {
    const invalid = await LiteratureAgent.recommend("!!!");
    assert.match(invalid.answer, /phải có chữ hoặc số/);
    assert.deepEqual(invalid.meta, []);

    const filtered = await LiteratureAgent.recommend("thơ");
    assert.deepEqual(filtered.meta.map(item => item.id), ["recommend-poetry"]);

    const unfiltered = await LiteratureAgent.recommend();
    assert.equal(unfiltered.meta.length, 2);
  } finally {
    APP_DATA.WORKS_DATA = previousWorks;
  }
});
