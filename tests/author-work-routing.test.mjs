import test from "node:test";
import assert from "node:assert/strict";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";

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
