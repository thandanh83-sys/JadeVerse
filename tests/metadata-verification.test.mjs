import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";
import { LiteratureAgent } from "../js/ai/agents/literature.js";
import { HistoryAgent } from "../js/ai/agents/history.js";
import { ComparisonAgent } from "../js/ai/agents/comparison.js";
import { OutputAI } from "../js/ai/output-ai.js";
import { DataHub } from "../js/network/data-hub.js";

const unverifiedWork = {
  id: "work-attribution-check",
  title: "Tuổi thơ thơ",
  author: "Tố Hữu",
  era: "1960",
  authorshipStatus: "unverified",
  attributionNote: "Chưa có bản ghi thư mục đáng tin cậy xác nhận quy thuộc."
};
const record = {
  key: "tinh-hoa:work-attribution-check",
  id: unverifiedWork.id,
  group: "tinh-hoa",
  type: "tinh-hoa",
  data: unverifiedWork
};

function installWork() {
  const previous = {
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  STATE.GLOBAL_RECORDS = [record];
  STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  DataHub.clearCache();
  return () => {
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    DataHub.clearCache();
  };
}

test("KNOWLEDGE — an unverified work attribution is not reported as a confirmed author", async () => {
  const restore = installWork();
  try {
    const result = await KnowledgeAgent.getAuthorInfo("Tuổi thơ thơ");
    assert.match(result.answer, /quy thuộc tác giả chưa được xác minh/);
    assert.match(result.detail, /bản ghi thư mục đáng tin cậy/);
    assert.deepEqual(result.meta, [unverifiedWork]);
  } finally {
    restore();
  }
});

test("KNOWLEDGE — exploring an unverified work keeps the attribution caveat", async () => {
  const restore = installWork();
  try {
    const result = await KnowledgeAgent.exploreEntity("Tuổi thơ thơ");
    assert.match(result.answer, /quy thuộc tác giả chưa được xác minh/);
    assert.match(result.detail, /quy thuộc/);
  } finally {
    restore();
  }
});

test("LITERATURE — genre definitions disclose their verification status", async () => {
  const previous = APP_DATA.THE_LOAI_DATA;
  APP_DATA.THE_LOAI_DATA = [{
    id: "genre-check",
    name: "Thơ Lục Bát",
    description: "Định nghĩa kiểm thử.",
    verificationStatus: "needs-source",
    verificationNote: "Chưa có nguồn học thuật gắn trực tiếp."
  }];
  try {
    const result = await LiteratureAgent.defineGenre("Thơ Lục Bát");
    assert.match(result.answer, /Chưa có nguồn học thuật gắn trực tiếp/);
    assert.match(result.detail, /Chưa được xác minh đầy đủ/);
  } finally {
    APP_DATA.THE_LOAI_DATA = previous;
  }
});

test("HISTORY — an unverified work is not counted as a confirmed work for its era", async () => {
  const previous = APP_DATA.WORKS_DATA;
  APP_DATA.WORKS_DATA = [unverifiedWork];
  try {
    const result = await HistoryAgent.findWorksByEra("1960");
    assert.match(result.answer, /chưa đủ căn cứ xác nhận/);
    assert.equal(result.meta[0].authorshipStatus, "unverified");
  } finally {
    APP_DATA.WORKS_DATA = previous;
  }
});

test("COMPARISON — author/work relationship is qualified when attribution is unverified", () => {
  const author = {
    id: "author-to-huu",
    title: "Chân Dung Tác Giả: Tố Hữu",
    nationality: "Việt Nam"
  };
  const result = ComparisonAgent._buildComparison(
    { record: author, group: "ky-tai" },
    { record: unverifiedWork, group: "tinh-hoa" },
    "Tố Hữu",
    "Tuổi thơ thơ"
  );
  assert.match(result.answer, /chưa được xác minh/);
  assert.doesNotMatch(result.answer, /là tác giả của tác phẩm/);
});

test("OUTPUT — result cards label unverified attribution instead of asserting an author", () => {
  assert.match(OutputAI._resolveMetaSubText(unverifiedWork), /Quy thuộc tác giả chưa xác minh/);
  assert.match(OutputAI._resolveMetaSubText({ id: "collection-1", recordType: "collection" }), /nhóm chủ đề/);
  assert.match(OutputAI._resolveMetaSubText({ id: "genre-1", verificationStatus: "needs-source" }), /chờ nguồn kiểm chứng/);
});
