import test from "node:test";
import assert from "node:assert/strict";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";
import { AgentMap } from "../js/ai/agents/index.js";
import { MasterAI } from "../js/ai/master.js";
import { MemoryEngine } from "../js/ai/memory-engine.js";

const author = {
  id: "tac-gia-nguyen-du",
  title: "Chân Dung Tác Giả: Nguyễn Du"
};
const works = [
  { id: "truyen-kieu", title: "Truyện Kiều", author: "Nguyễn Du" },
  { id: "van-te", title: "Văn tế thập loại chúng sinh", author: "Nguyễn Du" },
  { id: "chi-pheo", title: "Chí Phèo", author: "Nam Cao" }
];
const profileWorks = [
  { id: "thanh-hien-thi-tap", title: "Thanh Hiên thi tập", recordStatus: "profile-only" },
  { id: "nam-trung-tap-ngam", title: "Nam trung tạp ngâm", recordStatus: "profile-only" },
  { id: "bac-hanh-tap-luc", title: "Bắc hành tạp lục", recordStatus: "profile-only" },
  { id: "truyen-kieu", title: "Đoạn trường tân thanh", aliases: ["Truyện Kiều"], recordStatus: "catalogued" },
  { id: "van-chieu-hon", title: "Văn chiêu hồn", recordStatus: "profile-only" }
];

function installFixture() {
  const authorRow = { id: author.id, group: "ky-tai", data: author, key: "ky-tai:" + author.id };
  const rows = works.map(work => ({
    id: work.id, group: "tinh-hoa", data: work, key: "tinh-hoa:" + work.id
  }));
  APP_DATA.AUTHOR_DATA = [author, {
    id: "tac-gia-nam-cao", title: "Chân Dung Tác Giả: Nam Cao"
  }];
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_INDEX = new Map([[author.id, authorRow], ...rows.map(row => [row.id, row])]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[authorRow.key, authorRow], ...rows.map(row => [row.key, row])]);
  STATE.GLOBAL_RECORDS = [authorRow, ...rows];
  DataHub.clearCache();
}

test("parser: author-work requests across natural Vietnamese phrasings", () => {
  const cases = [
    "Nguyễn Du có những tác phẩm gì?",
    "Nguyễn Du có những tác phẩm nào?",
    "Các tác phẩm của Nguyễn Du",
    "Những tác phẩm của Nguyễn Du là gì?",
    "Liệt kê tác phẩm của Nguyễn Du",
    "Tác phẩm nào của Nguyễn Du?",
    "Nguyễn Du sáng tác những tác phẩm nào?",
    "Nguyễn Du viết những tác phẩm gì?",
    "Cho tôi biết tác phẩm của Nguyễn Du",
    "Hãy kể tên các tác phẩm của Nguyễn Du."
  ];
  for (const question of cases) {
    const parsed = SmartInputParser.parse(question);
    assert.equal(parsed.intent, "list-author-works", question);
    assert.equal(parsed.isFactoid, true, question);
    assert.equal(parsed.isDeepQuery, false, question);
    assert.equal(parsed.coreKeyword, "nguyen du", question + " -> " + parsed.coreKeyword);
  }
});

test("parser: core query classes remain distinct", () => {
  const cases = [
    ["Ai viết Truyện Kiều?", "factoid", "truyen kieu"],
    ["Tác giả của Chí Phèo là ai?", "factoid", "chi pheo"],
    ["Tóm tắt Truyện Kiều", "factoid", "truyen kieu"],
    ["Phân tích nghệ thuật Truyện Kiều", "analyze", "nghe thuat truyen kieu"],
    ["So sánh Truyện Kiều và Chí Phèo", "compare", "truyen kieu va chi pheo"],
    ["Gợi ý cho tôi một bài thơ buồn", "recommend", "mot bai tho buon"],
    ["Truyện Kiều", "search", "truyen kieu"],
    ["Xin cho biết thông tin tổng quan về một nhà văn trong lịch sử văn học Việt Nam?", "search", "xin cho biet thong tin tong quan mot nha van trong lich su van hoc viet nam"]
  ];
  for (const [question, intent, keyword] of cases) {
    const parsed = SmartInputParser.parse(question);
    assert.equal(parsed.intent, intent, question);
    assert.equal(parsed.coreKeyword, keyword, question + " -> " + parsed.coreKeyword);
  }
});

test("parser: empty and whitespace input are safe", () => {
  for (const question of ["", "   ", "\n\t"]) {
    const parsed = SmartInputParser.parse(question);
    assert.equal(parsed.intent, "search");
    assert.equal(parsed.coreKeyword, "");
    assert.equal(parsed.isFactoid, false);
    assert.equal(parsed.isDeepQuery, false);
  }
});

test("DataHub: author lookup accepts canonical name and ID but rejects unrelated work", () => {
  installFixture();
  assert.deepEqual(DataHub.getWorksByAuthor("tac-gia-nguyen-du").map(item => item.id), ["truyen-kieu", "van-te"]);
  assert.deepEqual(DataHub.getWorksByAuthor("Nguyễn Du").map(item => item.id), ["truyen-kieu", "van-te"]);
  assert.deepEqual(DataHub.getWorksByAuthor("Chí Phèo").map(item => item.id), ["chi-pheo"]);
  assert.deepEqual(DataHub.getWorksByAuthor("Nguyen Duu"), []);
  assert.deepEqual(DataHub.getWorksByAuthor(""), []);
  assert.deepEqual(DataHub.getWorksByAuthor(null), []);
});

test("KnowledgeAgent: merges author profile and catalog, deduplicates aliases and marks evidence level", async () => {
  installFixture();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() { return { id: author.id, works: profileWorks }; }
  });
  try {
    const result = await KnowledgeAgent.listAuthorWorks("Nguyễn Du");
    for (const title of [
      "Thanh Hiên thi tập", "Nam trung tạp ngâm", "Bắc hành tạp lục",
      "Truyện Kiều (Đoạn trường tân thanh)", "Văn chiêu hồn"
    ]) assert.ok(result.answer.includes(title), "missing " + title);
    assert.equal((result.answer.match(/Truyện Kiều/g) || []).length, 1);
    assert.equal(result.meta.length, 2);
    assert.match(result.detail, /2 tác phẩm có bản ghi riêng/);
    assert.match(result.detail, /4 tên tác phẩm chỉ được nêu trong hồ sơ/);
  } finally {
    globalThis.fetch = previousFetch;
    DataHub.clearCache();
  }
});

test("KnowledgeAgent: unknown authors abstain and never return another author's works", async () => {
  installFixture();
  const result = await KnowledgeAgent.listAuthorWorks("Tác giả không có trong dữ liệu");
  assert.match(result.answer, /Không tìm thấy tác giả/);
  assert.deepEqual(result.meta, []);
  assert.doesNotMatch(result.answer, /Truyện Kiều|Chí Phèo/);
});

test("MasterAI: author-work question is dispatched to KnowledgeAgent, not literary analysis", async () => {
  installFixture();
  const originalList = AgentMap.knowledge.listAuthorWorks;
  const originalFind = AgentMap.literature.findAuthor;
  const originalSummarize = AgentMap.literature.summarize;
  const originalSaveTurn = MemoryEngine.saveTurn;
  let received = null;
  AgentMap.knowledge.listAuthorWorks = async input => {
    received = input;
    return { answer: "Danh sách đã truy xuất.", source: "test", meta: [] };
  };
  AgentMap.literature.findAuthor = async () => {
    throw new Error("Wrong route: findAuthor called");
  };
  AgentMap.literature.summarize = async () => {
    throw new Error("Wrong route: summarize called");
  };
  MemoryEngine.saveTurn = () => {};
  try {
    const result = await MasterAI.dispatch("Nguyễn Du có những tác phẩm gì?");
    assert.equal(received, "nguyen du");
    assert.equal(result.answer, "Danh sách đã truy xuất.");
    assert.equal(result.source, "test");
  } finally {
    AgentMap.knowledge.listAuthorWorks = originalList;
    AgentMap.literature.findAuthor = originalFind;
    AgentMap.literature.summarize = originalSummarize;
    MemoryEngine.saveTurn = originalSaveTurn;
  }
});
