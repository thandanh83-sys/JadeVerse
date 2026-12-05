import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sanitizeHTML } from "../js/ai/html-sanitizer.js";
import { DictionaryDB } from "../js/network/dictionary-db.js";
import { downloadAllOffline } from "../js/offline.js";
import { EntityExtractor } from "../js/ai/nlp/entity-extractor.js";
import { PoeticsAgent } from "../js/ai/agents/poetics.js";
import { ComparisonAgent } from "../js/ai/agents/comparison.js";
import { AnalysisAgent, analyzeWork } from "../js/ai/agents/analysis.js";
import { TranslationAgent } from "../js/ai/agents/translation.js";
import { KhucTanThuongAgent } from "../js/ai/agents/khuc-tan-thuong.js";
import { GoiMoAgent } from "../js/ai/agents/goi-mo.js";
import { countWeightedMatches, extractEntity } from "../js/ai/core.js";
import { DialogueEngine } from "../js/ai/dialogue-engine.js";
import { VDSearchEngine } from "../js/search.js";
import { preprocessText, isStopword, filterStopwords, invalidateVocabulary, buildVocabulary } from "../js/ai/nlp-tools.js";
import { removeAccents, escapeHTML, highlightText, formatContent, showConfirm, showAlert } from "../js/utils.js";
import { MemoryEngine } from "../js/ai/memory-engine.js";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { APP_DATA, STATE, getRandomContemplativeQuestion, isContemplativeReady, listContemplativeDimensions } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { MasterAI } from "../js/ai/master.js";
import { AgentMap, AgentRegistry } from "../js/ai/agents/index.js";
import { OutputAI } from "../js/ai/output-ai.js";
import { Identity } from "../js/ai/identity.js";
import { resolveEncyclopediaTarget, getRecordsForGroup, getTheorySectionHeading, gotoEncyclopediaById } from "../js/router.js";
import { renderContemplativeQuestions, ContentManager } from "../js/render.js";

test("HTML sanitizer escapes markup when no browser DOM is available", () => {
  const dirty = '<script>alert(1)</script><img src=x onerror=alert(2)>';
  const safe = sanitizeHTML(dirty);
  assert.ok(!safe.includes("<script"));
  assert.ok(!safe.includes("<img"));
  assert.ok(safe.includes("&lt;script&gt;"));
  assert.ok(safe.includes("&lt;img"));
});

test("HTML sanitizer safely handles nulls and multiline plain text", () => {
  assert.equal(sanitizeHTML(null), "");
  assert.equal(sanitizeHTML("dòng một\ndòng hai"), "dòng một<br>dòng hai");
});

test("memory engine tolerates malformed persisted JSON", () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() { return "{not-json"; },
    setItem() {}
  };
  try {
    assert.deepEqual(MemoryEngine.getData(), { history: [], lessons: [], gaps: [] });
    assert.equal(MemoryEngine.saveTurn("câu hỏi", { answer: "đáp án", meta: {} }), true);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("memory engine never breaks answering when browser storage is blocked", () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() { throw new Error("storage blocked"); },
    setItem() { throw new Error("quota exceeded"); }
  };
  try {
    assert.equal(MemoryEngine.saveTurn("q", { answer: "a", meta: [] }), false);
    assert.equal(MemoryEngine.learnLesson("topic", "lesson"), false);
    assert.equal(MemoryEngine.logKnowledgeGap("unknown"), false);
    assert.deepEqual(MemoryEngine.getData(), { history: [], lessons: [], gaps: [] });
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("parser bounds oversized input and accepts non-string input safely", () => {
  const huge = SmartInputParser.parse("x".repeat(12000));
  assert.equal(huge.raw.length, 5000);
  assert.doesNotThrow(() => SmartInputParser.parse({ unexpected: true }));
  assert.doesNotThrow(() => SmartInputParser.parse(null));
});

test("DataHub semantic filters tolerate malformed optional fields", () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  APP_DATA.WORKS_DATA = [
    null,
    { id: "work-string-mood", cam_xuc: "buồn", tags: "chiến tranh" },
    { id: "work-valid", cam_xuc: ["buồn"], tags: ["chiến tranh"] }
  ];
  APP_DATA.AUTHOR_DATA = [
    { id: "author-string-style", style: "trào phúng" },
    { id: "author-valid", style: ["trào phúng"] }
  ];
  try {
    assert.deepEqual(DataHub.getWorksByMood("buồn").map(item => item.id), ["work-valid"]);
    assert.deepEqual(DataHub.getWorksByTag("chiến tranh").map(item => item.id), ["work-valid"]);
    assert.deepEqual(DataHub.getAuthorsByStyle("trào phúng").map(item => item.id), ["author-valid"]);
    assert.deepEqual(DataHub.getWorksByGenre(null), []);
    assert.deepEqual(DataHub.getWorksByMood({}), []);
  } finally {
    APP_DATA.WORKS_DATA = previousWorks;
    APP_DATA.AUTHOR_DATA = previousAuthors;
    DataHub.clearCache();
  }
});

test("DataHub retries a failed detail request instead of caching offline fallback", async () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousFetch = globalThis.fetch;
  const work = { id: "retry-work", title: "Tác phẩm thử", desc: "Mô tả tạm", author: "Tác giả" };
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_INDEX = new Map([[work.id, { id: work.id, group: "tinh-hoa", data: work }]]);
  STATE.GLOBAL_RECORDS = [{ id: work.id, group: "tinh-hoa", data: work }];
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) throw new Error("offline");
    return { ok: true, async json() { return { id: work.id, content: "Nội dung đã tải lại" }; } };
  };
  DataHub.clearCache();
  try {
    const fallback = await DataHub.getDetail(work.id);
    assert.equal(fallback.content, "Mô tả tạm");
    const recovered = await DataHub.getDetail(work.id);
    assert.equal(recovered.content, "Nội dung đã tải lại");
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = previousFetch;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("MasterAI contains internal dispatch failures and returns a stable result shape", async () => {
  const originalParse = SmartInputParser.parse;
  SmartInputParser.parse = () => { throw new Error("simulated parser failure"); };
  try {
    const result = await MasterAI.dispatch("câu hỏi");
    assert.equal(result.source, "error");
    assert.equal(typeof result.answer, "string");
    assert.deepEqual(result.meta, []);
  } finally {
    SmartInputParser.parse = originalParse;
  }
});

test("MasterAI returns a clear response for empty dispatch input", async () => {
  const result = await MasterAI.dispatch("   ");
  assert.equal(result.source, "empty");
  assert.match(result.answer, /nhập câu hỏi/);
  assert.deepEqual(result.meta, []);
});

test("MasterAI does not render stale responses after a newer question", async () => {
  const originalDispatch = MasterAI.dispatch;
  const originalLoading = OutputAI.renderLoading;
  const originalRender = OutputAI.render;
  const pending = new Map();
  const rendered = [];
  MasterAI.dispatch = query => new Promise(resolve => pending.set(query, resolve));
  OutputAI.renderLoading = () => {};
  OutputAI.render = (_container, result) => rendered.push(result.answer);
  try {
    const container = {};
    const first = MasterAI.processQuery({ value: "câu hỏi thứ nhất" }, container);
    const second = MasterAI.processQuery({ value: "câu hỏi thứ hai" }, container);
    pending.get("câu hỏi thứ hai")({ answer: "kết quả hai", meta: [] });
    assert.deepEqual(await second, { type: "answered" });
    pending.get("câu hỏi thứ nhất")({ answer: "kết quả một", meta: [] });
    assert.deepEqual(await first, { type: "superseded" });
    assert.deepEqual(rendered, ["kết quả hai"]);
  } finally {
    MasterAI.dispatch = originalDispatch;
    OutputAI.renderLoading = originalLoading;
    OutputAI.render = originalRender;
  }
});

test("MasterAI sanitizes every agent-generated section before composing report HTML", async () => {
  const master = await readFile(new URL("../js/ai/master.js", import.meta.url), "utf8");
  assert.match(master, /import.*sanitizeHTML.*html-sanitizer/);
  assert.ok(master.includes("${sanitizeHTML((analysis && analysis.answer) || 'Cần thêm thời gian.')}"));
  assert.ok(master.includes("${sanitizeHTML((praise && praise.commentary) || 'Cần thêm thời gian.')}"));
  assert.ok(master.includes("${sanitizeHTML((goiMo && goiMo.commentary) || 'Cần thêm thời gian.')}"));
});

test("render helpers escape untrusted contemplative prompt content", () => {
  const html = renderContemplativeQuestions([
    null,
    { quote: '<img src=x onerror=alert(1)>', question: '<script>alert(1)</script>' }
  ]);
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;img"));
});

test("DataHub entity lookup treats invalid field selectors as a full-record request", async () => {
  const previousIndex = STATE.GLOBAL_INDEX;
  const work = { id: "entity-fields", title: "Bản ghi kiểm thử" };
  STATE.GLOBAL_INDEX = new Map([[work.id, { id: work.id, group: "tinh-hoa", data: work }]]);
  DataHub.clearCache();
  try {
    assert.equal(await DataHub.getEntity(work.id, null), work);
    assert.equal(await DataHub.getEntity(work.id, "title"), work);
  } finally {
    STATE.GLOBAL_INDEX = previousIndex;
    DataHub.clearCache();
  }
});

test("memory resolves a recent entity pronoun without crashing on old records", () => {
  const previous = globalThis.localStorage;
  let saved = JSON.stringify({
    history: [{ query: "Truyện Kiều là gì?", entities: ["truyen-kieu"] }, null],
    lessons: [],
    gaps: []
  });
  globalThis.localStorage = {
    getItem() { return saved; },
    setItem(_key, value) { saved = value; }
  };
  try {
    assert.equal(MemoryEngine.resolveContext("noi dung do")?.targetEntity, "truyen-kieu");
    assert.equal(MemoryEngine.resolveContext("câu hỏi mới"), null);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("offline precache manifests include the new sanitizer dependency", async () => {
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../data/manifests/static-assets.json", import.meta.url), "utf8"));
  assert.match(sw, /\.\/js\/ai\/html-sanitizer\.js/);
  assert.ok(manifest.js_ai.includes("./js/ai/html-sanitizer.js"));
});

test("independent search panels do not cancel one another's requests", async () => {
  const originalDispatch = MasterAI.dispatch;
  const originalLoading = OutputAI.renderLoading;
  const originalRender = OutputAI.render;
  const pending = new Map();
  const rendered = [];
  MasterAI.dispatch = query => new Promise(resolve => pending.set(query, resolve));
  OutputAI.renderLoading = () => {};
  OutputAI.render = (container, result) => rendered.push([container.id, result.answer]);
  try {
    const mainPanel = { id: "main-panel" };
    const encyclopediaPanel = { id: "encyclopedia-panel" };
    const first = MasterAI.processQuery({ value: "tìm tác phẩm" }, mainPanel);
    const second = MasterAI.processQuery({ value: "tìm tác giả" }, encyclopediaPanel);
    pending.get("tìm tác giả")({ answer: "kết quả tác giả", meta: [] });
    pending.get("tìm tác phẩm")({ answer: "kết quả tác phẩm", meta: [] });
    assert.deepEqual(await Promise.all([first, second]), [
      { type: "answered" },
      { type: "answered" }
    ]);
    assert.deepEqual(rendered.sort((a, b) => a[0].localeCompare(b[0])), [
      ["encyclopedia-panel", "kết quả tác giả"],
      ["main-panel", "kết quả tác phẩm"]
    ]);
  } finally {
    MasterAI.dispatch = originalDispatch;
    OutputAI.renderLoading = originalLoading;
    OutputAI.render = originalRender;
  }
});


test("praise agent rejects quotations that are absent from the source text", () => {
  const result = KhucTanThuongAgent._validatePraise(
    'Câu **"trích dẫn được bịa ra"** mở một hướng diễn giải.',
    "Văn bản gốc chỉ có một câu hoàn toàn khác.",
    "Văn bản gốc chỉ có một câu hoàn toàn khác."
  );
  assert.equal(result.valid, false);
  assert.equal(result.reason, "quote_not_in_source");
});

test("praise agent injects a core line only when it is verified in the source", () => {
  const source = "Dòng thơ được trích dẫn nằm trong văn bản.";
  const accepted = KhucTanThuongAgent._validatePraise(
    "Ta tự hỏi câu thơ mở ra hướng suy ngẫm nào.",
    source,
    source
  );
  assert.equal(accepted.valid, true);
  assert.equal(accepted.reason, "quote_injected");
  assert.ok(accepted.commentary.includes(source));

  const rejected = KhucTanThuongAgent._validatePraise(
    "Ta tự hỏi câu thơ mở ra hướng suy ngẫm nào.",
    "Nguồn này không có dòng thơ ấy.",
    "Một dòng thơ không tồn tại trong nguồn."
  );
  assert.equal(rejected.valid, false);
  assert.equal(rejected.reason, "missing_source_evidence");
});

test("praise agent recognizes source quotations after HTML entity escaping", () => {
  const source = "Nắng & mưa dịu dàng trên phố.";
  const result = KhucTanThuongAgent._validatePraise(
    'Câu **"' + source.replace("&", "&amp;") + '"** gợi ra một liên tưởng.',
    source,
    source
  );
  assert.equal(result.valid, true);
  assert.equal(result.reason, undefined);
});


test("shared AI text utilities return safe empty results for malformed inputs", () => {
  for (const [text, terms] of [
    [null, [{ t: "a", w: 1 }]],
    [{ text: "x" }, [{ t: "x", w: 1 }]],
    ["văn bản", null],
    ["văn bản", "not-an-array"]
  ]) {
    assert.deepEqual(countWeightedMatches(text, terms), { score: 0, hits: [] });
  }

  assert.deepEqual(countWeightedMatches("abc ABC", [
    null,
    { t: 42, w: 3 },
    { t: "abc", w: 2 },
    { t: " ", w: 1 },
    { t: "ABC", w: Infinity }
  ]), { score: 4, hits: ["abc"] });

  assert.equal(extractEntity(null, [/x/]), "");
  assert.equal(extractEntity({ value: "Truyện Kiều" }), "");
  assert.equal(extractEntity("Hãy nói về Truyện Kiều?", [/Hãy nói về/i]), "Truyện Kiều");
  assert.equal(extractEntity("Truyện Kiều?", "not-an-array"), "Truyện Kiều");
});


test("dialogue engine tolerates null and malformed agent results", () => {
  assert.equal(DialogueEngine.generateFollowUp(null), "");
  assert.equal(DialogueEngine.generateFollowUp("not-an-object"), "");

  for (const [query, result] of [
    [null, null],
    [{ question: "Truyện Kiều" }, "malformed"],
    ["câu hỏi", { source: "search-engine", answer: null, meta: {} }],
    ["câu hỏi", { source: "dictionary", answer: 42, meta: "not-an-array" }]
  ]) {
    const conversation = DialogueEngine.processConversation(query, result);
    assert.equal(typeof conversation.intro, "string");
    assert.equal(typeof conversation.followUp, "string");
    assert.equal(typeof conversation.outro, "string");
  }
});


test("search engine skips malformed records and handles string-valued metadata in semantic fallback", async () => {
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousIndex = STATE.GLOBAL_INDEX_BY_KEY;
  const record = {
    key: "test:string-metadata",
    id: "test-string-metadata",
    group: "tinh-hoa",
    data: {
      id: "test-string-metadata",
      title: "Bản ghi kiểm thử",
      tags: "văn học",
      cam_xuc: "trầm lắng",
      aliases: "bản ghi thử"
    }
  };
  STATE.GLOBAL_RECORDS = [null, { key: "invalid:no-data", data: null }, record];
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  try {
    await VDSearchEngine.buildIndexAsync();
    assert.deepEqual(VDSearchEngine.search("từ khóa hoàn toàn không tồn tại"), []);
  } finally {
    STATE.GLOBAL_RECORDS = previousRecords;
    STATE.GLOBAL_INDEX_BY_KEY = previousIndex;
    await VDSearchEngine.buildIndexAsync();
  }
});


test("Vietnamese NLP normalization preserves uppercase Đ and removes accented stopwords", () => {
  assert.equal(preprocessText("Đặng"), "dang");
  assert.equal(isStopword("là"), true);
  assert.equal(isStopword("VÀ"), true);
  assert.equal(isStopword("những"), true);
  assert.equal(isStopword(null), true);
  assert.deepEqual(filterStopwords(["là", "đẹp", "và", 42, "", "thơ"]), ["đẹp", "thơ"]);
  assert.equal(preprocessText("tcs"), "tuy but song huong");
});

test("NLP vocabulary builder tolerates malformed global records", () => {
  const previousRecords = STATE.GLOBAL_RECORDS;
  STATE.GLOBAL_RECORDS = [null, {}, { data: null }, { data: "not-an-object" }];
  try {
    invalidateVocabulary();
    assert.doesNotThrow(() => buildVocabulary());
    assert.doesNotThrow(() => preprocessText("tac gia"));
  } finally {
    STATE.GLOBAL_RECORDS = previousRecords;
    invalidateVocabulary();
    buildVocabulary();
  }
});


test("MasterAI normalizes malformed meta returned by an otherwise valid agent result", async () => {
  const originalParse = SmartInputParser.parse;
  const originalHandler = AgentMap.knowledge.findAuthorsByNationality;
  SmartInputParser.parse = () => ({
    raw: "tìm tác giả",
    normalized: "tim tac gia",
    coreKeyword: "Việt Nam",
    facetQuery: "Việt Nam",
    intent: "find-authors-by-nationality",
    isFactoid: true,
    isDeepQuery: false
  });
  AgentMap.knowledge.findAuthorsByNationality = async () => ({
    answer: "Đã tìm thấy tác giả.",
    detail: "Kết quả kiểm thử",
    source: "knowledge",
    meta: { id: "not-an-array" },
    extra: "field is preserved"
  });
  try {
    const result = await MasterAI.dispatch("tìm tác giả");
    assert.equal(result.answer, "Đã tìm thấy tác giả.");
    assert.deepEqual(result.meta, []);
    assert.equal(result.extra, "field is preserved");
  } finally {
    SmartInputParser.parse = originalParse;
    AgentMap.knowledge.findAuthorsByNationality = originalHandler;
  }
});

test("MasterAI rejects array values as standard agent result objects", async () => {
  const originalParse = SmartInputParser.parse;
  const originalHandler = AgentMap.knowledge.findAuthorsByNationality;
  SmartInputParser.parse = () => ({
    raw: "tìm tác giả",
    normalized: "tim tac gia",
    coreKeyword: "Việt Nam",
    facetQuery: "Việt Nam",
    intent: "find-authors-by-nationality",
    isFactoid: true,
    isDeepQuery: false
  });
  const malformed = [];
  malformed.answer = "Không phải object kết quả chuẩn.";
  malformed.meta = [];
  AgentMap.knowledge.findAuthorsByNationality = async () => malformed;
  try {
    const result = await MasterAI.dispatch("tìm tác giả");
    assert.equal(result.source, "error");
    assert.match(result.answer, /không xác định/);
    assert.deepEqual(result.meta, []);
  } finally {
    SmartInputParser.parse = originalParse;
    AgentMap.knowledge.findAuthorsByNationality = originalHandler;
  }
});

test("MasterAI.validate checks actual agent registry integrity", () => {
  const key = "__review_invalid_agent__";
  const previous = AgentRegistry.agents[key];
  AgentRegistry.agents[key] = {
    key,
    capabilities: {},
    canRead: [],
    canDelegate: [],
    specialDetector: null
  };
  try {
    const result = MasterAI.validate();
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(error => error.includes(key)));
  } finally {
    if (previous === undefined) delete AgentRegistry.agents[key];
    else AgentRegistry.agents[key] = previous;
  }

  const healthy = MasterAI.validate();
  assert.equal(healthy.ok, true, healthy.errors.join("; "));
});


test("OutputAI escapes mutable identity strings in fallback render states", () => {
  const previous = {
    self: Identity.pronouns.self,
    user: Identity.pronouns.user,
    humility: Identity.philosophy.humility
  };
  const attack = '<img src=x onerror=alert(1)>';
  const container = {};

  try {
    Identity.pronouns.self = attack;
    Identity.pronouns.user = attack;
    Identity.philosophy.humility = attack;

    OutputAI.renderLoading(container);
    assert.ok(container.innerHTML.includes("&lt;img"));
    assert.ok(!container.innerHTML.includes("<img"));

    OutputAI.renderError(container, "Lỗi kiểm thử");
    assert.ok(container.innerHTML.includes("&lt;img"));
    assert.ok(!container.innerHTML.includes("<img"));

    OutputAI._renderEmpty(container, "câu hỏi");
    assert.ok(container.innerHTML.includes("&lt;img"));
    assert.ok(!container.innerHTML.includes("<img"));
  } finally {
    Identity.pronouns.self = previous.self;
    Identity.pronouns.user = previous.user;
    Identity.philosophy.humility = previous.humility;
  }
});


test("router skips malformed global records and resolves only valid encyclopedia data", () => {
  const previous = STATE.GLOBAL_RECORDS;
  const author = {
    id: "tac-gia-nguyen-du-review",
    title: "Chân Dung Tác Giả: Nguyễn Du"
  };
  STATE.GLOBAL_RECORDS = [
    null,
    { id: "bad-no-data", group: "ky-tai", data: null },
    { id: "bad-data-array", group: "ky-tai", data: [] },
    
    { id: author.id, group: "ky-tai", data: author }
  ];
  try {
    const resolved = resolveEncyclopediaTarget({ group: "ky-tai", id: author.id });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.record.id, author.id);
    assert.deepEqual(getRecordsForGroup("ky-tai"), [author]);
    assert.deepEqual(getRecordsForGroup({ group: "ky-tai" }), []);
  } finally {
    STATE.GLOBAL_RECORDS = previous;
  }
});

test("router handles missing global records and malformed theory content", () => {
  const previous = STATE.GLOBAL_RECORDS;
  STATE.GLOBAL_RECORDS = null;
  try {
    assert.deepEqual(resolveEncyclopediaTarget("Nguyễn Du"), { ok: false, reason: "not-ready" });
    assert.deepEqual(getRecordsForGroup("ky-tai"), []);
    assert.equal(getTheorySectionHeading({
      id: "invalid-theory",
      group: "triet-thuyet",
      data: { content: { html: "<h2>1.1. Không hợp lệ</h2>" } }
    }, "1.1"), "");
  } finally {
    STATE.GLOBAL_RECORDS = previous;
  }
});

test("router returns a structured failure for null navigation targets", async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById() { return null; } };
  try {
    const result = await gotoEncyclopediaById(null);
    assert.equal(result.ok, false);
    assert.equal(typeof result.reason, "string");
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});


test("accordion content propagates cancellation to the detail fetch", async () => {
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousFetch = globalThis.fetch;
  const work = {
    id: "abort-detail-review",
    title: "Tác phẩm đang tải",
    desc: "Nội dung dự phòng",
    author: "Tác giả thử"
  };
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_INDEX = new Map([
    [work.id, { id: work.id, group: "tinh-hoa", data: work }]
  ]);
  STATE.GLOBAL_RECORDS = [
    { id: work.id, group: "tinh-hoa", data: work }
  ];
  DataHub.clearCache();

  let requestSignal = null;
  globalThis.fetch = (_url, options = {}) => new Promise((_resolve, reject) => {
    requestSignal = options.signal;
    if (!requestSignal) {
      reject(new Error("DataHub did not forward an AbortSignal"));
      return;
    }
    requestSignal.addEventListener("abort", () => {
      const error = new Error("request aborted");
      error.name = "AbortError";
      reject(error);
    }, { once: true });
  });

  const controller = new AbortController();
  try {
    const pending = ContentManager.load(work, "tinh-hoa", controller.signal);
    await Promise.resolve();
    await Promise.resolve();
    assert.ok(requestSignal, "detail fetch should receive a signal");
    controller.abort();
    await assert.rejects(pending, error => error && error.name === "AbortError");
    assert.equal(requestSignal.aborted, true);
  } finally {
    controller.abort();
    globalThis.fetch = previousFetch;
    APP_DATA.WORKS_DATA = previousWorks;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("ContentManager normalizes malformed detail payloads and invalid records", async () => {
  const previousGetDetail = DataHub.getDetail;
  DataHub.getDetail = async () => ({ content: { html: "<script>" }, description: 42 });
  try {
    const result = await ContentManager.load({ id: "malformed-detail" }, "tinh-hoa");
    assert.deepEqual(result.content, "");
    assert.deepEqual(await ContentManager.load(null, "tinh-hoa"), { content: "" });
    assert.deepEqual(await ContentManager.load({ id: 42 }, "tinh-hoa"), { content: "" });
  } finally {
    DataHub.getDetail = previousGetDetail;
  }
});


test("DataHub ignores malformed global records during ID and name resolution", () => {
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const validAuthor = {
    id: "datahub-valid-author",
    title: "Chân Dung Tác Giả: Nguyễn Du",
    aliases: ["Tố Như"]
  };
  STATE.GLOBAL_INDEX = new Map([
    ["invalid-index", { id: "invalid-index", group: "ky-tai", data: null }],
    [validAuthor.id, { id: validAuthor.id, group: "ky-tai", data: validAuthor }]
  ]);
  STATE.GLOBAL_RECORDS = [
    null,
    { id: "no-data", group: "ky-tai", data: null },
    { id: "array-data", group: "ky-tai", data: [] },
    { id: "wrong-title", group: "ky-tai", data: { title: 42, aliases: [null, {}] } },
    { id: validAuthor.id, group: "ky-tai", data: validAuthor }
  ];
  DataHub.clearCache();
  try {
    assert.equal(DataHub.getMetadata("invalid-index"), null);
    assert.equal(DataHub.resolveIdFromQuery({ query: "Nguyễn Du" }), null);
    assert.equal(DataHub.resolveIdFromQuery("   "), null);
    assert.deepEqual(DataHub.resolveIdFromQuery("Nguyễn Du"), {
      id: validAuthor.id,
      group: "ky-tai"
    });
    assert.deepEqual(DataHub.resolveIdFromQuery("Tố Như"), {
      id: validAuthor.id,
      group: "ky-tai"
    });
  } finally {
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    DataHub.clearCache();
  }
});

test("DataHub graph building ignores malformed catalogue rows and optional metadata", () => {
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousWorks = APP_DATA.WORKS_DATA;
  const previousAuthors = APP_DATA.AUTHOR_DATA;
  const work = {
    id: "datahub-graph-work",
    title: "Tác phẩm kiểm thử",
    author: 42,
    the_loai: ["thơ", null, 7, {}],
    cam_xuc: ["trầm lắng", null, {}],
    tags: ["thiên nhiên", 42, null]
  };
  const author = {
    id: "datahub-graph-author",
    title: "Chân Dung Tác Giả: Nguyễn Du"
  };

  STATE.GLOBAL_INDEX = new Map([
    [work.id, { id: work.id, group: "tinh-hoa", data: work }],
    [author.id, { id: author.id, group: "ky-tai", data: { ...author, title: 42 } }]
  ]);
  STATE.GLOBAL_RECORDS = [
    { id: work.id, group: "tinh-hoa", data: work },
    { id: author.id, group: "ky-tai", data: { ...author, title: 42 } }
  ];
  APP_DATA.WORKS_DATA = [null, [], { id: "broken" }, work];
  APP_DATA.AUTHOR_DATA = [null, [], { title: 42 }, author];
  DataHub.clearCache();

  try {
    const edges = DataHub.getStructuredGraph(work.id);
    assert.deepEqual(edges.map(edge => edge.relation), ["has_genre", "has_mood", "has_tag"]);
    assert.deepEqual(edges.map(edge => edge.to), [
      "genre:tho",
      "mood:tram lang",
      "tag:thien nhien"
    ]);
    assert.deepEqual(DataHub.getStructuredGraph(author.id), []);
    assert.deepEqual(DataHub.getWorksByAuthor(author.id), []);
    assert.deepEqual(DataHub.getGraph(author.id), {
      author: null,
      works: [],
      genres: [],
      relatedWorks: []
    });
    assert.deepEqual(DataHub.getWorksByMood("trầm lắng").map(record => record.id), [work.id]);
    assert.deepEqual(DataHub.getWorksByTag("thiên nhiên").map(record => record.id), [work.id]);
    assert.deepEqual(DataHub.getAuthorsByNationality("Việt Nam"), []);
    assert.deepEqual(DataHub.getAuthorsByStyle("trào phúng"), []);
    assert.deepEqual(DataHub.getWorksByGenre("thơ").map(record => record.id), [work.id]);
  } finally {
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_RECORDS = previousRecords;
    APP_DATA.WORKS_DATA = previousWorks;
    APP_DATA.AUTHOR_DATA = previousAuthors;
    DataHub.clearCache();
  }
});


test("main entry point escapes splash quotes and normalizes loaded JSON payloads", async () => {
  const main = await readFile(new URL("../js/main.js", import.meta.url), "utf8");
  assert.match(main, /escapeHTML\(quote\.text\)/);
  assert.match(main, /escapeHTML\(author\)/);
  assert.ok(!main.includes("${q.text}"));
  assert.ok(!main.includes("${q.author}"));
  assert.match(main, /APP_DATA\.QUOTES_DATA = Array\.isArray\(quotes\) \? quotes : \[\]/);
  assert.match(main, /APP_DATA\.WORKS_DATA = Array\.isArray\(works\) \? works : \[\]/);
  assert.match(main, /const asObject = value =>/);
  assert.match(main, /catch \(backgroundError\)/);
});


test("main poetry report escapes classifier metadata derived from input analysis", async () => {
  const main = await readFile(new URL("../js/main.js", import.meta.url), "utf8");
  assert.ok(main.includes("${escapeHTML(report.form.form)}"));
  assert.ok(main.includes("${escapeHTML(report.form.note)}"));
});


test("entity extractor normalizes names and ignores malformed lookup records", () => {
  const previousResolve = DataHub.resolveIdFromQuery;
  const previousMetadata = DataHub.getMetadata;
  try {
    DataHub.resolveIdFromQuery = query => query === "nguyen du"
      ? { id: "entity-author-test", group: "ky-tai" }
      : null;
    DataHub.getMetadata = id => id === "entity-author-test"
      ? {
          id,
          group: "ky-tai",
          data: {
            title: { malformed: true },
            name: "Chân Dung Tác Giả: Nguyễn Du"
          }
        }
      : null;

    assert.deepEqual(EntityExtractor.extract("nguyen du"), [{
      id: "entity-author-test",
      group: "ky-tai",
      name: "Nguyễn Du"
    }]);
    assert.deepEqual(EntityExtractor.resolveEntity("entity-author-test"), {
      id: "entity-author-test",
      group: "ky-tai",
      name: "Nguyễn Du"
    });
    assert.deepEqual(EntityExtractor.extract(null), []);
    assert.deepEqual(EntityExtractor.extract("   "), []);
    assert.equal(EntityExtractor.resolveEntity("missing-entity"), null);
  } finally {
    DataHub.resolveIdFromQuery = previousResolve;
    DataHub.getMetadata = previousMetadata;
  }
});


test("dictionary database rejects malformed inputs and propagates IndexedDB transaction failures", async () => {
  const previousInit = DictionaryDB.init;
  try {
    DictionaryDB.init = async () => ({
      transaction() {
        const tx = {
          objectStore() {
            return {
              count() {
                const request = {};
                queueMicrotask(() => request.onerror?.({ target: { error: new Error("count failed") } }));
                return request;
              },
              clear() {
                queueMicrotask(() => tx.onabort?.({ target: { error: new Error("clear aborted") } }));
                return {};
              }
            };
          }
        };
        return tx;
      }
    });

    assert.equal(await DictionaryDB.getExact("   "), null);
    assert.deepEqual(await DictionaryDB.searchPartial("", 5), []);
    assert.deepEqual(await DictionaryDB.searchPartial("van", 0), []);
    await assert.rejects(DictionaryDB.importData(null), TypeError);
    await assert.rejects(DictionaryDB.importData({ invalid: null }), TypeError);
    await assert.rejects(DictionaryDB.count(), /count failed/);
    await assert.rejects(DictionaryDB.clear(), /clear aborted/);
  } finally {
    DictionaryDB.init = previousInit;
  }
});

test("offline download does not mark dictionary data current when IndexedDB import fails", async () => {
  const names = ["fetch", "caches", "localStorage", "document", "navigator"];
  const previousGlobals = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const previousImport = DictionaryDB.importData;
  let versionSaved = false;

  const restoreGlobal = name => {
    const descriptor = previousGlobals.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  };

  try {
    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      writable: true,
      value: async url => {
        if (String(url).includes("data-version.json")) {
          return new Response(JSON.stringify({
            files: { "./data/tu-dien/han-viet.json": "dictionary-hash" }
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(JSON.stringify({
          hanViet: { "nhân sinh": { mean: "Cuộc đời." } }
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
    });
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      writable: true,
      value: { open: async () => ({ match: async () => null, put: async () => {} }) }
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: {
        getItem: () => null,
        setItem: () => { versionSaved = true; },
        removeItem: () => {}
      }
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: { getElementById: () => null }
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: {}
    });
    DictionaryDB.importData = async () => {
      throw new Error("IndexedDB write failed");
    };

    const result = await downloadAllOffline();
    assert.equal(result.success, false);
    assert.equal(result.status, "failed");
    assert.equal(result.failed, 1);
    assert.equal(versionSaved, false);
  } finally {
    DictionaryDB.importData = previousImport;
    for (const name of names) restoreGlobal(name);
  }
});


test("shared text utilities handle falsy and malformed values without throwing", () => {
  assert.equal(removeAccents(null), "");
  assert.equal(removeAccents(0), "0");
  assert.equal(removeAccents(false), "false");
  assert.equal(removeAccents({ value: "Đặng" }), "[object Object]");

  assert.equal(escapeHTML(null), "");
  assert.equal(escapeHTML(0), "0");
  assert.equal(escapeHTML(false), "false");
  assert.equal(escapeHTML('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');

  assert.equal(highlightText("<img>", "img"), "&lt;img&gt;");
  assert.equal(highlightText("Văn học", [null, {}, " ", "học"]), "Văn <mark>học</mark>");
  assert.equal(highlightText("Văn học", null), "Văn học");
  assert.equal(formatContent(null), "");
  assert.equal(formatContent({ html: "<b>không hợp lệ</b>" }), "");
});

test("custom modal helpers fall back safely when dialog markup is incomplete", async () => {
  const previousDocument = globalThis.document;
  const previousWindow = globalThis.window;
  const calls = [];
  globalThis.document = {
    getElementById(id) {
      return id === "custom-modal-overlay" ? {
        showModal() { throw new Error("Incomplete modal should not open"); }
      } : null;
    }
  };
  globalThis.window = {
    confirm(message) { calls.push(["confirm", message]); return true; },
    alert(message) { calls.push(["alert", message]); }
  };

  try {
    assert.equal(await showConfirm("Xác nhận thử", "Tiêu đề"), true);
    await showAlert("Thông báo thử", "Tiêu đề");
    assert.deepEqual(calls, [
      ["confirm", "Xác nhận thử"],
      ["alert", "Thông báo thử"]
    ]);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});


test("full diagnosis counts AI pipeline failures instead of reporting a healthy system", async () => {
  const names = ["window", "BroadcastChannel", "localStorage"];
  const descriptors = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const restore = name => {
    const descriptor = descriptors.get(name);
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  };

  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {}
    });
    Object.defineProperty(globalThis, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: undefined
    });
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      writable: true,
      value: undefined
    });

    const { countDiagnosisErrors } = await import("../js/audit.js");
    const baseline = {
      staticResult: { missingFiles: [] },
      networkResult: { errors: [] },
      worksResult: { issues: [] },
      authorsResult: { issues: [] }
    };

    assert.equal(countDiagnosisErrors(baseline), 0);
    assert.equal(countDiagnosisErrors({
      ...baseline,
      aiResult: { results: [], failedCases: [{ question: "test" }] }
    }), 1);
    assert.equal(countDiagnosisErrors({
      ...baseline,
      aiResult: { failedCases: [{}, {}] },
      worksResult: { issues: [{}] }
    }), 3);
  } finally {
    for (const name of names) restore(name);
  }
});


test("poetics special detector matches complete concepts, not common isolated words", () => {
  const detect = PoeticsAgent.agentInfo.specialDetector;

  assert.equal(detect("nguyen du co nhung tac pham nao"), null);
  assert.equal(detect("y nghia cua trang"), "explain-symbol");
  assert.equal(detect("bieu tuong con co"), "explain-symbol");
  assert.equal(detect("dien tich tai ong that ma"), "explain-allusion");
  assert.equal(detect("dinh nghia luc bat"), "define-term");
  assert.equal(detect(null), null);
});


test("VDBus request handlers receive request context and destroy settles pending requests", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "BroadcastChannel");
  class FakeBroadcastChannel {
    static instances = [];
    constructor(name) {
      this.name = name;
      this.sent = [];
      this.onmessage = null;
      this.closed = false;
      FakeBroadcastChannel.instances.push(this);
    }
    postMessage(message) { this.sent.push(message); }
    receive(message) { this.onmessage?.({ data: message }); }
    close() { this.closed = true; }
  }

  try {
    Object.defineProperty(globalThis, "BroadcastChannel", {
      configurable: true,
      writable: true,
      value: FakeBroadcastChannel
    });

    const { VDBus, MESSAGE_TYPES } = await import("../js/network/bus.js?request-context-regression");
    const channel = FakeBroadcastChannel.instances[0];
    assert.ok(channel);
    assert.equal(VDBus.isActive, true);

    let receivedContext = null;
    const unsubscribe = VDBus.subscribe("ECHO", (data, from, context) => {
      receivedContext = { data, from, context };
      context.respond({ echoed: data.value });
    });

    channel.receive({
      type: "ECHO",
      data: { value: "van-hien" },
      from: "peer-node",
      to: VDBus.nodeId,
      requestId: "peer-request-1"
    });

    assert.equal(receivedContext.from, "peer-node");
    assert.equal(receivedContext.context.requestId, "peer-request-1");
    assert.equal(receivedContext.context.isRequest, true);
    assert.deepEqual(channel.sent.at(-1), {
      type: "response",
      data: { echoed: "van-hien" },
      from: VDBus.nodeId,
      to: "peer-node",
      requestId: "peer-request-1",
      isResponse: true
    });

    channel.receive({
      type: MESSAGE_TYPES.PING,
      data: {},
      from: "peer-node",
      to: VDBus.nodeId,
      requestId: "peer-ping-1"
    });
    assert.equal(channel.sent.at(-1).isResponse, true);
    assert.equal(channel.sent.at(-1).requestId, "peer-ping-1");
    assert.equal(channel.sent.at(-1).to, "peer-node");

    const pending = VDBus.request("WAIT", {}, "peer-node", 10000);
    assert.equal(VDBus.debug().pendingRequests, 1);
    VDBus.destroy();
    assert.equal(await pending, null);
    assert.equal(VDBus.isActive, false);
    assert.equal(VDBus.debug().pendingRequests, 0);
    assert.equal(channel.closed, true);
    unsubscribe();
  } finally {
    if (previous) Object.defineProperty(globalThis, "BroadcastChannel", previous);
    else delete globalThis.BroadcastChannel;
  }
});


test("config contemplative helpers ignore malformed and empty prompt entries", () => {
  const previous = APP_DATA.CONTEMPLATIVE_PROMPTS;
  try {
    APP_DATA.CONTEMPLATIVE_PROMPTS = {
      _schema: "test-schema",
      valid: {
        name: "Chiều kích hợp lệ",
        questions: ["Một câu hỏi hợp lệ?", "   ", null, { text: "invalid" }]
      },
      invalid: { name: {}, questions: [null, {}, 42] },
      empty: { name: "Rỗng", questions: [] },
      malformed: []
    };

    assert.equal(isContemplativeReady(), true);
    assert.equal(getRandomContemplativeQuestion("valid"), "Một câu hỏi hợp lệ?");
    assert.equal(getRandomContemplativeQuestion("invalid"), null);
    assert.equal(getRandomContemplativeQuestion("missing"), null);
    assert.equal(getRandomContemplativeQuestion(null), null);
    assert.deepEqual(listContemplativeDimensions(), [
      { key: "valid", name: "Chiều kích hợp lệ", count: 1 }
    ]);

    APP_DATA.CONTEMPLATIVE_PROMPTS = { invalid: { questions: [null, "   "] } };
    assert.equal(isContemplativeReady(), false);
    assert.deepEqual(listContemplativeDimensions(), []);
  } finally {
    APP_DATA.CONTEMPLATIVE_PROMPTS = previous;
  }
});


test("comparison does not present disputed authorship as confirmed", () => {
  const author = {
    title: "Chân Dung Tác Giả: Ngô Thừa Ân"
  };
  const disputedWork = {
    title: "Tây Du Ký",
    author: "Ngô Thừa Ân",
    authorshipStatus: "disputed",
    attributionNote: "Tác quyền còn được thảo luận trong nghiên cứu văn bản học."
  };

  const disputed = ComparisonAgent._buildComparison(
    { record: author, group: "ky-tai" },
    { record: disputedWork, group: "tinh-hoa" },
    "Ngô Thừa Ân",
    "Tây Du Ký"
  );

  assert.match(disputed.answer, /theo truyền thống quy thuộc/i);
  assert.match(disputed.answer, /tác quyền còn tranh luận/i);
  assert.doesNotMatch(disputed.answer, /Có, "Ngô Thừa Ân" được ghi nhận là tác giả/);
  assert.equal(disputed.detail, disputedWork.attributionNote);

  const verified = ComparisonAgent._buildComparison(
    { record: { title: "Chân Dung Tác Giả: Nguyễn Du" }, group: "ky-tai" },
    {
      record: { title: "Truyện Kiều", author: "Nguyễn Du", authorshipStatus: "verified" },
      group: "tinh-hoa"
    },
    "Nguyễn Du",
    "Truyện Kiều"
  );
  assert.match(verified.answer, /Có, "Nguyễn Du" được ghi nhận là tác giả/);
});


test("analysis agent normalizes malformed work records and preserves the themes array contract", () => {
  const result = analyzeWork({
    title: { unexpected: "object title" },
    author: 42,
    desc: null,
    content: "Trăm năm trong cõi người ta,\\nChữ tài chữ mệnh khéo là ghét nhau.",
    the_loai: [" Lục bát ", null, 42, { name: "invalid" }, "   "]
  });

  assert.deepEqual(result.themes, ["Lục bát"]);
  assert.equal(typeof result.commentaryText, "string");
  assert.doesNotThrow(() => analyzeWork([]));
  assert.deepEqual(analyzeWork([]).themes, []);
  assert.deepEqual(analyzeWork({
    title: "Một tác phẩm có nội dung",
    content: "Nội dung hợp lệ để phân tích.",
    the_loai: "Văn xuôi"
  }).themes, ["Văn xuôi"]);
  assert.equal(typeof AnalysisAgent.analyze, "function");
});


test("praise and open-depth validators retain verified evidence after filtering", () => {
  const source = "Câu thơ gốc nằm trong văn bản này, vẫn còn nguyên văn.";
  const coreLine = "Câu thơ gốc nằm trong văn bản này";
  const commentary = 'Câu **"' + coreLine + '"** dở. Một đoạn gợi mở đủ dài vẫn còn lại sau khi lọc câu không phù hợp.';

  const praise = KhucTanThuongAgent._validatePraise(commentary, source, coreLine);
  assert.equal(praise.valid, true);
  assert.equal(praise.reason, "quote_reinserted_after_filter");
  assert.ok(praise.commentary.includes(coreLine));

  const open = GoiMoAgent._validateOpen(commentary, source, coreLine);
  assert.equal(open.valid, true);
  assert.equal(open.reason, "quote_reinserted_after_filter");
  assert.ok(open.commentary.includes(coreLine));

  const ungrounded = 'Câu **"Câu không tồn tại trong nguồn"** dở. Một đoạn gợi mở đủ dài vẫn còn lại sau khi lọc câu không phù hợp.';
  const rejectedPraise = KhucTanThuongAgent._validatePraise(
    ungrounded,
    "Văn bản gốc hoàn toàn khác.",
    "Câu không tồn tại trong nguồn"
  );
  assert.equal(rejectedPraise.valid, false);
  assert.equal(rejectedPraise.reason, "evidence_removed_with_judgment");

  const rejectedOpen = GoiMoAgent._validateOpen(
    ungrounded,
    "Văn bản gốc hoàn toàn khác.",
    "Câu không tồn tại trong nguồn"
  );
  assert.equal(rejectedOpen.valid, false);
  assert.equal(rejectedOpen.reason, "evidence_removed_with_judgment");
});


test("translation agent labels entity output as simulated", () => {
  const work = TranslationAgent._translateEntity({
    group: "tinh-hoa",
    record: {
      title: "Truyện Kiều",
      author: "Nguyễn Du",
      the_loai: ["Truyện thơ Nôm"]
    }
  });
  assert.match(work.answer, /chuyển ngữ mô phỏng/i);
  assert.match(work.detail, /không phải bản dịch đầy đủ/i);

  const author = TranslationAgent._translateEntity({
    group: "ky-tai",
    record: { title: "Chân Dung Tác Giả: Nguyễn Du" }
  });
  assert.match(author.answer, /chuyển ngữ mô phỏng/i);
  assert.match(author.detail, /không phải bản dịch tác phẩm/i);
});
