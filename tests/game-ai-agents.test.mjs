import test from "node:test";
import assert from "node:assert/strict";
import { GameAI } from "../js/ai/game/game-ai.js";
import { GameKnowledgeAgent } from "../js/ai/game/agents/game-knowledge-agent.js";
import { GameDistractorAgent } from "../js/ai/game/agents/game-distractor-agent.js";
import { GameValidationAgent } from "../js/ai/game/agents/game-validation-agent.js";
import { GAME_MODES } from "../js/ai/game/game-modes.js";

const works = [
  { id: "w1", title: "Tác phẩm Một", author: "Tác giả A", authorId: "a1", authorshipStatus: "verified", verificationStatus: "verified", the_loai: ["Thơ"] },
  { id: "w2", title: "Tác phẩm Hai", author: "Tác giả B", authorId: "a2", authorshipStatus: "verified", verificationStatus: "verified", the_loai: ["Truyện ngắn"] },
  { id: "w3", title: "Tác phẩm Ba", author: "Tác giả C", authorId: "a3", authorshipStatus: "verified", verificationStatus: "verified", the_loai: ["Kịch"] },
  { id: "w4", title: "Tác phẩm Bốn", author: "Tác giả D", authorId: "a4", authorshipStatus: "verified", verificationStatus: "verified", the_loai: ["Tùy bút"] },
  { id: "w5", title: "Tác phẩm Chưa rõ", author: "Tác giả E", authorId: "a5", authorshipStatus: "verified", verificationStatus: "unverified", the_loai: ["Thơ"] }
];
const metadata = new Map([
  ...works.map(work => [work.id, { group: "tinh-hoa", data: work }]),
  ...["a1", "a2", "a3", "a4", "a5"].map((id, index) => [id, { group: "ky-tai", data: { id, title: `Tác giả ${String.fromCharCode(65 + index)}`, verificationStatus: "verified" } }])
]);
const dataHub = {
  getAllWorks: () => works,
  getMetadata: id => metadata.get(String(id)) || null,
  resolveIdFromQuery: name => {
    const match = [...metadata.entries()].find(([, item]) => item.group === "ky-tai" && item.data.title === name);
    return match ? { id: match[0], group: "ky-tai" } : null;
  }
};

test("catalog exposes 30 modes while only the first four are marked ready", () => {
  assert.equal(GAME_MODES.length, 30);
  assert.deepEqual(GAME_MODES.filter(mode => mode.status === "ready").map(mode => mode.id), ["01", "02", "03", "04"]);
});

test("knowledge agent excludes records without explicit verified bibliographic status", () => {
  const agent = new GameKnowledgeAgent({ dataHub, worksProvider: () => works });
  assert.deepEqual(agent.getVerifiedWorks().map(work => work.id), ["w1", "w2", "w3", "w4"]);
  assert.equal(agent.getVerifiedAuthorWorkPairs().length, 4);
});

test("distractor agent always returns four unique options when enough candidates exist", () => {
  const agent = new GameDistractorAgent({ random: () => 0 });
  const options = agent.buildOptions("Đúng", ["Đúng", "Sai 1", "Sai 2", "Sai 3", "Sai 4"]);
  assert.deepEqual(Object.values(options).sort(), ["Đúng", "Sai 1", "Sai 2", "Sai 3"].sort());
});

test("validator rejects duplicate options and missing evidence", () => {
  const validator = new GameValidationAgent({ dataHub });
  const result = validator.validate({
    question: "Câu hỏi?",
    options: { A: "Đúng", B: "Sai", C: "Sai", D: "Khác" },
    correctValue: "Đúng",
    sources: { workId: "w1", authorId: "a1" },
    evidence: []
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes("OPTIONS_NOT_UNIQUE"));
  assert.ok(result.issues.includes("EVIDENCE_REQUIRED"));
});

test("GameAI generates a fresh four-option question with evidence and a separate answer key", async () => {
  const ai = new GameAI({ dataHub, worksProvider: () => works, random: () => 0.2 });
  const result = await ai.createQuestion({ mode: "guess-author", difficulty: "easy", sessionId: "test-session" });
  assert.equal(result.ok, true);
  assert.equal(Object.keys(result.question.options).length, 4);
  assert.ok(result.question.verification.sources.workId);
  assert.ok(result.answerKey.option);
  assert.equal("correctValue" in result.question, false);
});

test("GameAI refuses an unregistered mode instead of fabricating a question", async () => {
  const ai = new GameAI({ dataHub, worksProvider: () => works });
  const result = await ai.createQuestion({ mode: "guess-character" });
  assert.equal(result.ok, false);
});

test("GameAI does not reuse the same question within a session", async () => {
  let next = 0;
  const ai = new GameAI({
    dataHub,
    worksProvider: () => works,
    random: () => ((next++ % 4) / 4)
  });
  const first = await ai.createQuestion({ mode: "guess-author", sessionId: "repeat-check" });
  const second = await ai.createQuestion({ mode: "guess-author", sessionId: "repeat-check" });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.notEqual(first.question.question, second.question.question);
});
