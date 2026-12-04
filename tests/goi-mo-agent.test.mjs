import test from "node:test";
import assert from "node:assert/strict";
import { AgentRegistry } from "../js/ai/agents/index.js";
import { GoiMoAgent } from "../js/ai/agents/goi-mo.js";
import { escapeHTML } from "../js/utils.js";

const VALID_POEM = "Quạt giấy khép lại mùi thi,\nÁo dài bay giữa kinh kỳ sắc xuân.";

test("analysis returns source-grounded evidence and a stable result shape", () => {
  const result = GoiMoAgent.analyze(VALID_POEM, "Bài thơ thử nghiệm");
  assert.equal(typeof result, "object");
  assert.equal(typeof result.commentary, "string");
  assert.ok(result.commentary.length > 30);
  assert.ok(result.evidence.quote);
  assert.ok(VALID_POEM.includes(result.evidence.quote));
  assert.equal(result.isValid, true);
});

test("analysis handles null, empty and short input without throwing", () => {
  for (const input of [null, "", "Trăng"]) {
    assert.doesNotThrow(() => GoiMoAgent.analyze(input));
    assert.equal(GoiMoAgent.analyze(input).isValid, false);
  }
});

test("analysis commentary avoids judgmental language and scoring", () => {
  const result = GoiMoAgent.analyze(VALID_POEM);
  assert.doesNotMatch(result.commentary.toLowerCase(), /dở|tệ|kém|tầm thường|chấm điểm/);
  assert.doesNotMatch(result.commentary, /\d+(?:\.\d+)?\s*\/\s*10/);
});

test("quick comment uses emotional metadata when available", () => {
  const comment = GoiMoAgent.getQuickComment({ cam_xuc: ["bi thương"] });
  assert.match(comment.toLowerCase(), /bi thương/);
  assert.match(comment, /<b>/);
});

test("quick comment falls back to genre metadata when mood is absent", () => {
  const comment = GoiMoAgent.getQuickComment({ the_loai: ["Lục bát"] });
  assert.match(comment, /Lục bát/);
});

test("quick comment returns a safe fallback for missing or malformed work", () => {
  for (const work of [null, undefined, "not-an-object", 42, {}]) {
    assert.equal(typeof GoiMoAgent.getQuickComment(work), "string");
    assert.ok(GoiMoAgent.getQuickComment(work).length > 0);
  }
});

test("quick comment escapes untrusted mood text before returning HTML", () => {
  const payload = '<img src=x onerror="alert(1)">';
  const comment = GoiMoAgent.getQuickComment({ cam_xuc: [payload] });
  assert.ok(comment.includes(escapeHTML(payload)));
  assert.ok(!comment.includes(payload));
});

test("quick comment does not mutate the supplied work record", () => {
  const work = Object.freeze({
    id: "truyen-kieu",
    title: "Truyện Kiều",
    cam_xuc: Object.freeze(["bi thương"]),
    the_loai: Object.freeze(["Truyện thơ Nôm"])
  });
  const before = JSON.stringify(work);
  GoiMoAgent.getQuickComment(work);
  assert.equal(JSON.stringify(work), before);
});

test("agent metadata exposes both supported capabilities", () => {
  assert.equal(GoiMoAgent.agentInfo.key, "goi-mo");
  assert.equal(GoiMoAgent.agentInfo.name, "Lời Gợi Mở AI");
  assert.equal(GoiMoAgent.agentInfo.capabilities["open-depth"], "analyze");
  assert.equal(GoiMoAgent.agentInfo.capabilities["quick-open-depth"], "getQuickComment");
  assert.ok(GoiMoAgent.agentInfo.intentPatterns["open-depth"].length > 0);
  assert.ok(GoiMoAgent.agentInfo.canRead.includes("work"));
  assert.ok(GoiMoAgent.agentInfo.canDelegate.includes("poetics"));
  assert.equal(GoiMoAgent.agentInfo.score, undefined);
  assert.equal(GoiMoAgent.agentInfo.rubric, undefined);
  assert.equal(GoiMoAgent.agentInfo.weight, undefined);
});

test("AgentRegistry registers goi-mo and resolves its methods", () => {
  assert.ok(AgentRegistry.getAllAgentKeys().includes("goi-mo"));
  assert.equal(AgentRegistry.getMethodName("goi-mo", "open-depth"), "analyze");
  assert.equal(AgentRegistry.getMethodName("goi-mo", "quick-open-depth"), "getQuickComment");
});

test("validator rejects a quote that does not exist in the source text", () => {
  const result = GoiMoAgent._validateOpen(
    'Câu **"không có trong nguồn"** mở ra một câu hỏi.',
    "Một dòng thơ có thật nằm ở đây.",
    "Một dòng thơ có thật nằm ở đây."
  );
  assert.equal(result.valid, false);
  assert.equal(result.reason, "quote_not_in_source");
  assert.doesNotMatch(result.commentary, /không có trong nguồn/);
});

test("validator accepts evidence after decoding escaped HTML entities", () => {
  const source = "Nắng & mưa dịu dàng trên phố.";
  const escaped = escapeHTML(source);
  const result = GoiMoAgent._validateOpen(
    'Câu **"' + escaped + '"** gợi ra một hướng suy ngẫm.',
    source,
    source
  );
  assert.equal(result.valid, true);
});

test("validator inserts a verified core line when commentary has no quote", () => {
  const source = "Câu thơ này nằm nguyên trong văn bản.";
  const result = GoiMoAgent._validateOpen("Ta tự hỏi điều gì đang được gửi gắm.", source, source);
  assert.equal(result.valid, true);
  assert.match(result.commentary, /Câu thơ này nằm nguyên trong văn bản/);
  assert.equal(result.reason, "quote_injected");
});

test("validator rejects quote-free commentary when the core line is not in the source", () => {
  const result = GoiMoAgent._validateOpen("Ta tự hỏi điều gì đang được gửi gắm.", "Văn bản gốc khác hẳn.", "Dẫn chứng không tồn tại.");
  assert.equal(result.valid, false);
  assert.equal(result.reason, "missing_source_evidence");
});

test("analysis can be called repeatedly without mutating the source text", () => {
  const before = VALID_POEM;
  assert.doesNotThrow(() => GoiMoAgent.analyze(VALID_POEM));
  assert.doesNotThrow(() => GoiMoAgent.analyze(VALID_POEM));
  assert.equal(VALID_POEM, before);
});
