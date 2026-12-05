import test from "node:test";
import assert from "node:assert/strict";
import { RagEngine } from "../js/runtime/rag-engine.js";
import { readFile } from "node:fs/promises";

function createFixture({ matches = [], records = {}, createMoc: customCreateMoc } = {}) {
  const calls = { init: 0, generate: [], progress: [] };
  const dataHub = {
    resolveIdFromQuery(query) {
      const pair = Object.entries(records).find(([, record]) =>
        [record.data.title, record.data.name].some(value => value && value.toLowerCase() === query.toLowerCase())
      );
      return pair ? { id: pair[0], group: pair[1].group } : null;
    },
    getMetadata(id) { return records[id] || null; },
    async getDetail(id) { return records[id]?.detail || records[id]?.data || null; },
    getGraph() { return null; },
    getWorksByAuthor() { return []; },
    getAuthorsByNationality() { return []; },
    getAuthorsByStyle() { return []; },
    getWorksByMood() { return []; }
  };
  const searchEngine = { search() { return matches; } };
  const createMoc = () => ({
    async init(onProgress) {
      calls.init += 1;
      onProgress?.({ loaded: 5, total: 10 });
    },
    async generate(prompt, onToken) {
      calls.generate.push(prompt);
      onToken?.("Câu trả lời dựa trên dữ liệu.");
      return "Câu trả lời dựa trên dữ liệu. [song]";
    }
  });
  const engine = new RagEngine({ dataHub, searchEngine, createMoc: customCreateMoc || createMoc, minSearchScore: 100 });
  return { engine, calls };
}

test("RAG retrieves local DataHub details before asking Mộc to generate", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: {
      id: "song",
      title: "Sóng",
      author: "Xuân Quỳnh",
      desc: "Bản ghi tóm tắt về tác phẩm.",
      authorshipStatus: "verified"
    },
    detail: {
      content: "Nội dung chi tiết trong tệp dữ liệu tác phẩm.",
      verificationStatus: "verified"
    }
  };
  const { engine, calls } = createFixture({
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }],
    records: { song: record }
  });
  const progress = [];
  const pieces = [];
  const result = await engine.ask("Phân tích bài thơ Sóng?", {
    onProgress: state => progress.push(state),
    onToken: piece => pieces.push(piece)
  });

  assert.equal(result.source, "moc-rag");
  assert.equal(result.meta[0].title, "Sóng");
  assert.match(calls.generate[0], /Nội dung chi tiết trong tệp dữ liệu tác phẩm/);
  assert.match(calls.generate[0], /Chỉ khẳng định điều được các bản ghi hỗ trợ/);
  assert.match(calls.generate[0], /Phân tích bài thơ Sóng/);
  assert.deepEqual(pieces, ["Câu trả lời dựa trên dữ liệu."]);
  assert.equal(calls.init, 1);
  assert.ok(progress.some(state => state.stage === "retrieval"));
  assert.ok(progress.some(state => state.stage === "generation"));
});

test("RAG does not start or call the model when the local search finds no evidence", async () => {
  const { engine, calls } = createFixture({ matches: [], records: {} });
  const result = await engine.ask("Một câu hỏi không có trong dữ liệu?");

  assert.equal(result.source, "moc-rag-empty");
  assert.match(result.answer, /không tự bổ sung thông tin ngoài kho dữ liệu/);
  assert.equal(calls.init, 0);
  assert.equal(calls.generate.length, 0);
});

test("RAG preserves unverified authorship metadata in the evidence context", async () => {
  const record = {
    id: "work-uncertain",
    group: "tinh-hoa",
    data: {
      id: "work-uncertain",
      title: "Bản ghi thử",
      author: "Tên đang gắn",
      authorshipStatus: "unverified",
      attributionNote: "Quy thuộc chưa có nguồn đủ mạnh."
    }
  };
  const { engine, calls } = createFixture({
    matches: [{ id: "work-uncertain", group: "tinh-hoa", score: 900 }],
    records: { "work-uncertain": record }
  });
  await engine.ask("Thông tin về Bản ghi thử?");
  assert.match(calls.generate[0], /authorshipStatus: unverified/);
  assert.match(calls.generate[0], /Quy thuộc chưa có nguồn đủ mạnh/);
});

test("Only question-like inputs enter RAG; plain catalogue names stay on lookup route", () => {
  assert.equal(RagEngine.isQuestion("Sóng"), false);
  assert.equal(RagEngine.isQuestion("Tìm tác giả"), false);
  assert.equal(RagEngine.isQuestion("Tác giả của Truyện Kiều"), true);
  assert.equal(RagEngine.isQuestion("Phân tích bài thơ Sóng"), true);
  assert.equal(RagEngine.isQuestion("Ai là tác giả Truyện Kiều?"), true);
  assert.equal(RagEngine.isQuestion("Truyện Kiều có giá trị như thế nào"), true);
});


test("RAG recognizes common Vietnamese questions without requiring a question mark", () => {
  assert.equal(RagEngine.isQuestion("Sóng thuộc thể loại nào"), true);
  assert.equal(RagEngine.isQuestion("Tác phẩm này ra đời khi nào"), true);
  assert.equal(RagEngine.isQuestion("Nêu chủ đề của Truyện Kiều"), true);
  assert.equal(RagEngine.isQuestion("Lịch sử văn học Việt Nam"), false);
});

test("RAG uses a resolved conversation entity as retrieval evidence", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: { id: "song", title: "Sóng", author: "Xuân Quỳnh" },
    detail: { content: "Bản ghi chi tiết của Sóng." }
  };
  const { engine, calls } = createFixture({
    records: { song: record },
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }]
  });

  const result = await engine.ask("Tác phẩm này của ai?", {
    retrievalQuery: "Sóng",
    conversationContext: 'Câu hỏi tiếp nối về tác phẩm "Sóng" (ID: song).'
  });

  assert.equal(result.source, "moc-rag");
  assert.equal(result.meta[0].id, "song");
  assert.match(calls.generate[0], /Câu hỏi tiếp nối về tác phẩm "Sóng"/);
  assert.match(calls.generate[0], /Tác phẩm này của ai/);
});

test("RAG queues overlapping requests instead of dropping the later question", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: { id: "song", title: "Sóng", author: "Xuân Quỳnh" },
    detail: { content: "Bản ghi chi tiết của Sóng." }
  };
  let releaseFirst;
  let firstStarted;
  const firstStartedPromise = new Promise(resolve => { firstStarted = resolve; });
  const prompts = [];
  let active = 0;
  let maxActive = 0;

  const customCreateMoc = () => ({
    async init() {},
    async generate(prompt) {
      prompts.push(prompt);
      active += 1;
      maxActive = Math.max(maxActive, active);
      try {
        if (prompts.length === 1) {
          firstStarted();
          await new Promise(resolve => { releaseFirst = resolve; });
        }
        return "Đã tổng hợp từ dữ liệu.";
      } finally {
        active -= 1;
      }
    }
  });

  const { engine } = createFixture({
    records: { song: record },
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }],
    createMoc: customCreateMoc
  });

  const first = engine.ask("Phân tích bài thơ Sóng?");
  await firstStartedPromise;
  const second = engine.ask("Tóm tắt nội dung bài thơ Sóng?");
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(prompts.length, 1, "the second generation must wait for the active one");
  releaseFirst();
  const results = await Promise.all([first, second]);

  assert.equal(prompts.length, 2);
  assert.equal(maxActive, 1, "only one model generation may run at a time");
  assert.ok(results.every(result => result.source === "moc-rag"));
});

test("RAG keeps retrieved records available when model initialization fails", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: { id: "song", title: "Sóng", author: "Xuân Quỳnh" },
    detail: { content: "Bản ghi chi tiết của Sóng." }
  };
  const customCreateMoc = () => ({
    async init() { throw new Error("model unavailable"); },
    async generate() { throw new Error("generation should not start"); }
  });
  const { engine } = createFixture({
    records: { song: record },
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }],
    createMoc: customCreateMoc
  });

  const result = await engine.ask("Phân tích bài thơ Sóng?");
  assert.equal(result.source, "moc-rag-error");
  assert.equal(result.meta[0]?.id, "song");
  assert.match(result.detail, /model unavailable/);
});


test("queued RAG requests resolve follow-up memory only when their turn starts", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: { id: "song", title: "Sóng", author: "Xuân Quỳnh" },
    detail: { content: "Bản ghi chi tiết của Sóng." }
  };
  let releaseFirst;
  let firstStarted;
  const firstStartedPromise = new Promise(resolve => { firstStarted = resolve; });
  let firstFinished = false;
  let secondResolvedAfterFirst = false;
  let generationCount = 0;

  const customCreateMoc = () => ({
    async init() {},
    async generate() {
      generationCount += 1;
      if (generationCount === 1) {
        firstStarted();
        await new Promise(resolve => { releaseFirst = resolve; });
        firstFinished = true;
      }
      return "Đã tổng hợp từ dữ liệu.";
    }
  });
  const { engine } = createFixture({
    records: { song: record },
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }],
    createMoc: customCreateMoc
  });

  const first = engine.ask("Phân tích bài thơ Sóng?");
  await firstStartedPromise;
  const second = engine.ask("Tác phẩm này của ai?", {
    resolveConversationContext: () => {
      secondResolvedAfterFirst = firstFinished;
      return {
        retrievalQuery: "Sóng",
        conversationContext: 'Câu hỏi tiếp nối về tác phẩm "Sóng" (ID: song).'
      };
    }
  });

  releaseFirst();
  await Promise.all([first, second]);
  assert.equal(secondResolvedAfterFirst, true);
  assert.equal(generationCount, 2);
});

test("MasterAI RAG route uses the shared memory contract and persists one turn", async () => {
  const master = await readFile(new URL("../js/ai/master.js", import.meta.url), "utf8");
  assert.match(master, /resolveConversationContext:\s*\(\)\s*=>/);
  assert.match(master, /MemoryEngine\.resolveContext\(parsedForMemory\.normalized\)/);
  assert.match(master, /EntityExtractor\.resolveEntity\(previousContext\.targetEntity\)/);
  assert.match(master, /MemoryEngine\.saveTurn\(text, result\)/);
});


test("RAG rejects invalid dependency contracts and configuration limits", () => {
  assert.throws(() => new RagEngine({ maxResults: 0 }), /maxResults/);
  assert.throws(() => new RagEngine({ maxResults: 1.5 }), /maxResults/);
  assert.throws(() => new RagEngine({ minSearchScore: Number.NaN }), /minSearchScore/);
  assert.throws(() => new RagEngine({ maxContextChars: 0 }), /maxContextChars/);
  assert.throws(() => new RagEngine({ maxRecordChars: 1.5 }), /maxRecordChars/);
  assert.throws(() => new RagEngine({ searchEngine: {} }), /searchEngine/);
  assert.throws(() => new RagEngine({ parser: {} }), /parser/);
  assert.throws(() => new RagEngine({ createMoc: null }), /createMoc/);
});

test("RAG ignores malformed local search results instead of crashing retrieval", async () => {
  const record = {
    id: "song",
    group: "tinh-hoa",
    data: { id: "song", title: "Sóng" }
  };
  const { engine } = createFixture({
    records: { song: record },
    matches: [{ id: "song", group: "tinh-hoa", score: 900 }]
  });
  engine.searchEngine = { search: () => null };
  const empty = await engine.retrieve("Phân tích bài thơ không có dữ liệu");
  assert.deepEqual(empty.records, []);

  engine.searchEngine = {
    search: () => [
      null,
      { id: 42, score: 900 },
      { id: "song", score: "900" },
      { id: "song", score: 900 }
    ]
  };
  const valid = await engine.retrieve("Phân tích bài thơ Sóng");
  assert.equal(valid.records.length, 1);
  assert.equal(valid.records[0].id, "song");
});
