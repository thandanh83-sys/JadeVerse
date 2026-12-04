import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createJsonMemoryStore, createLocalAssistantLoop} from "../runtime/assistant.mjs";

test("local assistant uses one injected model and persists a scoped memory", async () => {
  const directory = await mkdtemp(join(tmpdir(), "van-hien-runtime-"));
  const memory = createJsonMemoryStore({filePath: join(directory, "memory.json")});
  const calls = [];
  const loop = createLocalAssistantLoop({
    memory,
    generate: async request => {
      calls.push(request);
      return {ok: true, text: "Kết quả có căn cứ."};
    }
  });
  try {
    const result = await loop.processText({text: "Phân tích Truyện Kiều", scopeId: "van-hien-local", actorId: "owner"});
    assert.equal(result.text, "Kết quả có căn cứ.");
    assert.equal(result.model, "openmind-om0");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].messages[0].role, "system");
    assert.equal(calls[0].messages[1].content, "Phân tích Truyện Kiều");
    const persisted = JSON.parse(await readFile(join(directory, "memory.json"), "utf8"));
    assert.equal(persisted.entries.length, 1);
    assert.match(persisted.entries[0].text, /Truyện Kiều/);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});

test("memory is isolated by scope and actor", async () => {
  const directory = await mkdtemp(join(tmpdir(), "van-hien-memory-"));
  const memory = createJsonMemoryStore({filePath: join(directory, "memory.json")});
  try {
    await memory.remember({scopeId: "scope-a", actorId: "owner", userText: "Tôi đang học văn học", assistantText: "Đã ghi nhận."});
    assert.equal((await memory.search({scopeId: "scope-a", actorId: "owner", query: "văn học"})).length, 1);
    assert.equal((await memory.search({scopeId: "scope-b", actorId: "owner", query: "văn học"})).length, 0);
    assert.equal((await memory.search({scopeId: "scope-a", actorId: "other", query: "văn học"})).length, 0);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});

test("assistant fails closed when the local model returns no text", async () => {
  const loop = createLocalAssistantLoop({generate: async () => ({ok: true, text: "  "})});
  await assert.rejects(loop.processText({text: "Xin chào"}), {code: "ASSISTANT_EMPTY_MODEL_RESPONSE"});
});

test("assistant rejects invalid identifiers and empty input", async () => {
  const loop = createLocalAssistantLoop({generate: async () => "ok"});
  await assert.rejects(loop.processText({text: "Xin chào", actorId: "Invalid Actor"}), /normalized identifier/);
  await assert.rejects(loop.processText({text: "   "}), /non-empty text/);
});
