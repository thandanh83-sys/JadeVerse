import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";
import { LiteratureAgent } from "../js/ai/agents/literature.js";
import { HistoryAgent } from "../js/ai/agents/history.js";
import { ComparisonAgent } from "../js/ai/agents/comparison.js";
import { CharacterAgent } from "../js/ai/agents/character.js";
import { PoeticsAgent } from "../js/ai/agents/poetics.js";
import { TranslationAgent } from "../js/ai/agents/translation.js";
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


test("COMPARISON — unsupported entity groups are not misclassified as authors or works", () => {
  const result = ComparisonAgent._buildComparison(
    { record: { id: "genre-1", title: "Thơ tự do" }, group: "the-loai" },
    { record: { id: "author-1", title: "Chân Dung Tác Giả: Nguyễn Du" }, group: "ky-tai" },
    "Thơ tự do",
    "Nguyễn Du"
  );
  assert.match(result.answer, /Hiện chỉ hỗ trợ so sánh/);
  assert.deepEqual(result.meta.map(item => item.id), ["genre-1", "author-1"]);
});

test("COMPARISON — author attribution requires a whole normalized name, not a substring", () => {
  const result = ComparisonAgent._buildComparison(
    { record: { id: "author-an", title: "Chân Dung Tác Giả: An" }, group: "ky-tai" },
    { record: { id: "work-an", title: "Tác phẩm thử", author: "Nguyễn Văn An" }, group: "tinh-hoa" },
    "An",
    "Tác phẩm thử"
  );
  assert.match(result.answer, /Chưa tìm thấy liên kết tác giả trực tiếp/);
  assert.doesNotMatch(result.answer, /Có, "An" được ghi nhận/);
});

test("COMPARISON — common-thread language reports the actual matching proportion", () => {
  const thread = ComparisonAgent.findCommonThread([
    { author: "Nguyễn Du", cam_xuc: ["bi thương"], the_loai: ["truyện thơ"] },
    { author: "Nam Cao", cam_xuc: ["bi thương"], the_loai: ["truyện ngắn"] },
    { author: "Hồ Xuân Hương", cam_xuc: ["hóm hỉnh"], the_loai: ["thơ"] }
  ]);
  assert.match(thread, /2\/3 tác phẩm cùng mang cảm xúc/);
  assert.doesNotMatch(thread, /Tất cả tác phẩm cùng mang cảm xúc/);
});

test("COMPARISON — malformed input and markup in metadata are handled safely", async () => {
  const invalid = await ComparisonAgent.compare({ query: "A và B" });
  assert.match(invalid.answer, /Vui lòng nhập rõ 2 đối tượng/);
  const thread = ComparisonAgent.findCommonThread([
    { cam_xuc: ["<img src=x onerror=alert(1)>"] },
    { cam_xuc: ["<img src=x onerror=alert(1)>"] }
  ]);
  assert.ok(thread.includes("&lt;img"));
  assert.ok(!thread.includes("<img"));
});

test("CHARACTER — malformed input is rejected and short substrings do not match names", async () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  APP_DATA.WORKS_DATA = [
    { id: "partial", title: "Thân phận", desc: "Bi kịch thân phận con người." },
    { id: "exact", title: "Chí Phèo", desc: "Một truyện ngắn hiện thực." }
  ];
  try {
    const invalid = await CharacterAgent.getCharacterInfo({ name: "Chí Phèo" });
    assert.match(invalid.answer, /Bạn muốn tìm hiểu về nhân vật nào/);
    assert.deepEqual(CharacterAgent._scanWorksForCharacter("an"), []);
    assert.deepEqual(
      CharacterAgent._scanWorksForCharacter("chi pheo").map(item => item.work.id),
      ["exact"]
    );
  } finally {
    APP_DATA.WORKS_DATA = previousWorks;
  }
});

test("POETICS — whitespace and punctuation-only dictionary queries do not return arbitrary entries", async () => {
  const whitespace = await PoeticsAgent.searchDictionary("   ");
  const punctuation = await PoeticsAgent.searchDictionary("!!!");
  const punctuationExplanation = await PoeticsAgent.explainSymbol("!!!");
  assert.match(whitespace.answer, /nhập từ khóa cần tìm/);
  assert.match(punctuation.answer, /chữ hoặc số để tra cứu/);
  assert.match(punctuationExplanation.answer, /chữ hoặc số để tra cứu/);
  assert.deepEqual(whitespace.meta, []);
  assert.deepEqual(punctuation.meta, []);
  assert.deepEqual(punctuationExplanation.meta, []);
});


test("HISTORY — empty normalized era queries do not match every work", async () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  APP_DATA.WORKS_DATA = [
    { id: "work-era-one", title: "Tác phẩm một", era: "thế kỷ XIX" },
    { id: "work-era-two", title: "Tác phẩm hai", era: "thế kỷ XX" }
  ];
  try {
    const whitespace = await HistoryAgent.findWorksByEra("   ");
    const punctuation = await HistoryAgent.findWorksByEra("!!!");
    assert.match(whitespace.answer, /Bạn muốn tìm tác phẩm thuộc thời kỳ nào/);
    assert.match(punctuation.answer, /gồm chữ hoặc số để tra cứu/);
    assert.deepEqual(whitespace.meta, []);
    assert.deepEqual(punctuation.meta, []);
  } finally {
    APP_DATA.WORKS_DATA = previousWorks;
  }
});


test("KNOWLEDGE — malformed profile aliases do not break author details or work lists", async () => {
  const original = {
    resolveIdFromQuery: DataHub.resolveIdFromQuery,
    getMetadata: DataHub.getMetadata,
    getDetail: DataHub.getDetail,
    getWorksByAuthor: DataHub.getWorksByAuthor
  };
  const author = {
    id: "author-alias-guard",
    title: "Chân Dung Tác Giả: Người Viết"
  };
  const linkedWork = {
    id: "work-alias-guard",
    title: "Tác phẩm kiểm thử",
    author: "Người Viết"
  };

  DataHub.resolveIdFromQuery = () => ({ id: author.id, group: "ky-tai" });
  DataHub.getMetadata = () => ({ id: author.id, group: "ky-tai", data: author });
  DataHub.getDetail = async () => ({
    content: "Tiểu sử kiểm thử.",
    works: [{ id: linkedWork.id, title: linkedWork.title, aliases: "không phải mảng" }]
  });
  DataHub.getWorksByAuthor = () => [linkedWork];

  try {
    const info = await KnowledgeAgent.getAuthorInfo("Người Viết");
    assert.equal(info.source, "knowledge");
    assert.match(info.detail, /1 tên tác phẩm/);

    const listed = await KnowledgeAgent.listAuthorWorks("Người Viết");
    assert.equal(listed.source, "knowledge");
    assert.match(listed.answer, /Tác phẩm kiểm thử/);
  } finally {
    DataHub.resolveIdFromQuery = original.resolveIdFromQuery;
    DataHub.getMetadata = original.getMetadata;
    DataHub.getDetail = original.getDetail;
    DataHub.getWorksByAuthor = original.getWorksByAuthor;
  }
});


test("LITERATURE — invalid genre inputs and malformed genre records are handled safely", async () => {
  const previous = APP_DATA.THE_LOAI_DATA;
  APP_DATA.THE_LOAI_DATA = [
    null,
    { id: "genre-string-name", name: "Lục bát", description: "Thể thơ dân tộc." },
    { id: "genre-invalid-name", name: 42, description: "Không hợp lệ." }
  ];
  try {
    for (const input of [null, {}, "   ", "!!!"]) {
      const result = await LiteratureAgent.defineGenre(input);
      assert.equal(typeof result.answer, "string");
      assert.ok(result.answer.length > 0);
    }
    const valid = await LiteratureAgent.defineGenre("luc bat");
    assert.match(valid.answer, /Thể thơ dân tộc/);
  } finally {
    APP_DATA.THE_LOAI_DATA = previous;
  }
});

test("LITERATURE — recommendation filters malformed metadata without throwing", async () => {
  const previous = APP_DATA.WORKS_DATA;
  APP_DATA.WORKS_DATA = [
    null,
    { id: "collection", title: "Nhóm chủ đề", recordType: "collection", the_loai: ["Lục bát"] },
    { id: "unverified", title: "Chưa xác minh", authorshipStatus: "unverified", the_loai: ["Lục bát"] },
    { id: "malformed", title: "Metadata sai", the_loai: 42 },
    { id: "valid-string", title: "Bản ghi thể loại dạng chuỗi", the_loai: "Lục bát" }
  ];
  try {
    const result = await LiteratureAgent.recommend("lục bát");
    assert.deepEqual(result.meta.map(item => item.id), ["valid-string"]);
    const invalid = await LiteratureAgent.recommend({ genre: "Lục bát" });
    assert.match(invalid.answer, /phải là văn bản/);
    assert.deepEqual(invalid.meta, []);
  } finally {
    APP_DATA.WORKS_DATA = previous;
  }
});

test("LITERATURE — free search validates its input type", async () => {
  for (const query of [null, {}, "   "]) {
    const result = await LiteratureAgent.search(query);
    assert.equal(result.source, "search-engine");
    assert.match(result.answer, /nhập nội dung cần tìm/);
    assert.deepEqual(result.meta, []);
  }
});

test("TRANSLATION — invalid input is rejected and unsupported entity groups return a clear result", async () => {
  for (const input of [null, {}, "   "]) {
    const result = await TranslationAgent.translate(input);
    assert.match(result.answer, /Bạn muốn dịch nội dung nào/);
    assert.deepEqual(result.meta, []);
  }

  const genreResult = TranslationAgent._translateEntity({
    group: "the-loai",
    record: { id: "genre-translation", name: "Lục bát", the_loai: "không phải mảng" }
  });
  assert.match(genreResult.answer, /chưa hỗ trợ dịch loại dữ liệu này/);
  assert.equal(genreResult.source, "translation");
  assert.deepEqual(genreResult.meta.map(item => item.id), ["genre-translation"]);
});

test("TRANSLATION — malformed genre metadata does not break work entity details", () => {
  const result = TranslationAgent._translateEntity({
    group: "tinh-hoa",
    record: {
      id: "work-translation",
      title: "Tác phẩm thử",
      author: "Tác giả thử",
      the_loai: "Truyện ngắn"
    }
  });
  assert.match(result.detail, /Truyện ngắn/);
  assert.match(result.answer, /chuyển ngữ mô phỏng tiêu đề/i);
  assert.match(result.detail, /không phải bản dịch đầy đủ/i);
});


test("COMPARISON — author/work relation output ends with a real newline", () => {
  const author = {
    id: "author-newline-check",
    title: "Chân Dung Tác Giả: Nguyễn Du"
  };
  const work = {
    id: "work-newline-check",
    title: "Truyện Kiều",
    author: "Nguyễn Du"
  };
  const result = ComparisonAgent._buildComparison(
    { record: author, group: "ky-tai" },
    { record: work, group: "tinh-hoa" },
    "Nguyễn Du",
    "Truyện Kiều"
  );
  assert.ok(result.answer.includes("**Mối quan hệ:** Có,"));
  assert.ok(result.answer.includes("\n"));
  assert.equal(result.answer.includes("\\n"), false);
});
