import test from "node:test";
import assert from "node:assert/strict";
import { RagEngine } from "../js/runtime/rag-engine.js";

function createFixture({ matches = [], records = {} } = {}) {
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
  const engine = new RagEngine({ dataHub, searchEngine, createMoc, minSearchScore: 100 });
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
