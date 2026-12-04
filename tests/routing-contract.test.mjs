import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SmartInputParser } from "../js/ai/smart-input-parser.js";
import { MasterAI } from "../js/ai/master.js";

const readSource = path => readFile(new URL(path, import.meta.url), "utf8");

test("MasterAI.parseIntent is a transparent facade over the production SmartInputParser", () => {
  const questions = [
    "Nguyễn Du có những tác phẩm gì?",
    "Ai viết Truyện Kiều?",
    "Tóm tắt Chí Phèo",
    "Phân tích nghệ thuật Truyện Kiều",
    "So sánh Truyện Kiều và Chí Phèo",
    "Gợi ý cho tôi một bài thơ buồn",
    "Truyện Kiều",
    "Câu hỏi dài chưa có ý định rõ ràng"
  ];
  for (const question of questions) {
    assert.deepEqual(MasterAI.parseIntent(question), SmartInputParser.parse(question), question);
  }
});

test("the interactive request path uses MasterAI, not the diagnostic InputAI parser", async () => {
  const [askDao, master] = await Promise.all([
    readSource("../js/ask-dao.js"),
    readSource("../js/ai/master.js")
  ]);
  assert.match(askDao, /MasterAI\.processQuery\(/);
  assert.match(master, /SmartInputParser\.parse\(safeQuery\)/);
  assert.doesNotMatch(master, /InputAI\.parseIntent|from ['"]\.\/input-ai\.js['"]/);
});

test("MasterAI is an orchestrator and does not define a second intent dictionary", async () => {
  const master = await readSource("../js/ai/master.js");
  assert.match(master, /if \(parsed\.isFactoid\)/);
  assert.match(master, /if \(parsed\.isDeepQuery\)/);
  assert.doesNotMatch(master, /SEMANTIC_DICTIONARY|INTENT_DEFINITIONS|classifyIntent\(/);
});
