import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {PassThrough, Writable} from "node:stream";
import {mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createJsonMemoryStore, createLocalAssistantLoop, createVanHienAssistant, startOm0Worker} from "../runtime/assistant.mjs";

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


test("memory store rejects invalid configuration and search limits", async () => {
  assert.throws(() => createJsonMemoryStore({filePath: "", maxEntries: 10}), /filePath/);
  assert.throws(() => createJsonMemoryStore({maxEntries: 0}), /maxEntries/);
  assert.throws(() => createJsonMemoryStore({maxEntries: 1.5}), /maxEntries/);
  assert.throws(() => createJsonMemoryStore({maxCharacters: 0}), /maxCharacters/);
  assert.throws(() => createJsonMemoryStore({maxCharacters: 20001}), /maxCharacters/);

  const memory = createJsonMemoryStore();
  for (const limit of [-1, 1.5, 21, Number.NaN, "2"]) {
    await assert.rejects(
      memory.search({scopeId: "scope-a", actorId: "owner", query: "văn học", limit}),
      /limit must be an integer/
    );
  }
  assert.deepEqual(
    await memory.search({scopeId: "scope-a", actorId: "owner", query: "văn học", limit: 0}),
    []
  );
});

test("memory store rejects malformed persisted entries instead of crashing during search", async () => {
  const directory = await mkdtemp(join(tmpdir(), "van-hien-invalid-memory-"));
  const path = join(directory, "memory.json");
  const memory = createJsonMemoryStore({filePath: path});
  try {
    await writeFile(path, JSON.stringify({schemaVersion: 1, entries: [null]}), "utf8");
    await assert.rejects(
      memory.search({scopeId: "scope-a", actorId: "owner", query: "văn học"}),
      /entry at index 0 is invalid/
    );

    await writeFile(path, JSON.stringify({
      schemaVersion: 1,
      entries: [{
        id: "turn-valid",
        scopeId: "scope-a",
        actorId: "owner",
        text: "Nội dung hợp lệ",
        createdAt: "not-a-date"
      }]
    }), "utf8");
    await assert.rejects(
      memory.search({scopeId: "scope-a", actorId: "owner", query: "hợp lệ"}),
      /entry at index 0 is invalid/
    );
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});

test("memory store enforces configured entry and character caps", async () => {
  const directory = await mkdtemp(join(tmpdir(), "van-hien-memory-limits-"));
  const memory = createJsonMemoryStore({
    filePath: join(directory, "memory.json"),
    maxEntries: 2,
    maxCharacters: 64
  });
  try {
    await memory.remember({scopeId: "scope-a", actorId: "owner", userText: "chủ đề thứ nhất", assistantText: "đã lưu"});
    await memory.remember({scopeId: "scope-a", actorId: "owner", userText: "chủ đề thứ hai", assistantText: "đã lưu"});
    const result = await memory.remember({scopeId: "scope-a", actorId: "owner", userText: "chủ đề thứ ba", assistantText: "đã lưu"});
    const persisted = JSON.parse(await readFile(memory.path, "utf8"));
    assert.equal(result.count, 2);
    assert.equal(persisted.entries.length, 2);
    assert.ok(persisted.entries.every(entry => entry.text.length <= 64));
    assert.match(persisted.entries.at(-1).text, /chủ đề thứ ba/);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
});



test("assistant cancellation after generation does not write memory", async () => {
  const controller = new AbortController();
  let remembered = 0;
  const memory = {
    search: async () => [],
    remember: async () => { remembered += 1; }
  };
  const loop = createLocalAssistantLoop({
    memory,
    generate: async () => {
      controller.abort();
      return "Kết quả đã tạo";
    }
  });
  await assert.rejects(
    loop.processText({text: "Câu hỏi", signal: controller.signal}),
    {code: "ASSISTANT_ABORTED"}
  );
  assert.equal(remembered, 0);
});

test("assistant cancellation during memory search prevents model invocation", async () => {
  const controller = new AbortController();
  let generated = 0;
  const memory = {
    search: async () => {
      controller.abort();
      return [];
    },
    remember: async () => {}
  };
  const loop = createLocalAssistantLoop({
    memory,
    generate: async () => { generated += 1; return "Không được gọi"; }
  });
  await assert.rejects(
    loop.processText({text: "Câu hỏi", signal: controller.signal}),
    {code: "ASSISTANT_ABORTED"}
  );
  assert.equal(generated, 0);
});

class FakeChildProcess extends EventEmitter {
  constructor({exitOnEnd = false} = {}) {
    super();
    this.stdout = new PassThrough();
    this.stderr = new PassThrough();
    this.requests = [];
    this.killed = false;
    this.stdin = new Writable({
      write: (chunk, encoding, callback) => {
        try {
          this.requests.push(JSON.parse(chunk.toString("utf8")));
          callback();
        } catch (error) {
          callback(error);
        }
      }
    });
    if (exitOnEnd) {
      const originalEnd = this.stdin.end.bind(this.stdin);
      this.stdin.end = (...args) => {
        const result = originalEnd(...args);
        this.emit("exit", 0, null);
        return result;
      };
    }
  }

  send(message) {
    this.stdout.write(JSON.stringify(message) + "\n");
  }

  kill() {
    this.killed = true;
    this.emit("exit", null, "SIGTERM");
  }
}


test("assistant factory closes the worker when local initialization fails", async () => {
  const child = new FakeChildProcess({exitOnEnd: true});
  const creation = createVanHienAssistant({
    spawnProcess: () => child,
    maxNewTokens: 0
  });
  child.send({type: "ready", ok: true, model: "openmind-om0"});
  await assert.rejects(creation, /maxNewTokens is invalid/);
  assert.equal(child.requests.at(-1).op, "shutdown");
  assert.equal(child.stdin.writableEnded, true);
});

test("native worker rejects an in-flight request promptly when its signal is aborted", async () => {
  const child = new FakeChildProcess();
  const runtimePromise = startOm0Worker({spawnProcess: () => child});
  child.send({type: "ready", ok: true, model: "openmind-om0"});
  const runtime = await runtimePromise;
  const controller = new AbortController();

  const request = runtime.generate(
    [{role: "user", content: "Câu hỏi thử nghiệm"}],
    {signal: controller.signal}
  );
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(child.requests.length, 1);
  controller.abort();
  await assert.rejects(request, {code: "ASSISTANT_ABORTED"});

  const requestId = child.requests[0].id;
  child.send({id: requestId, ok: true, text: "Phản hồi đến muộn"});
  child.kill();
});

test("native worker close observes an exit that occurs during stdin.end", async () => {
  const child = new FakeChildProcess({exitOnEnd: true});
  const runtimePromise = startOm0Worker({spawnProcess: () => child});
  child.send({type: "ready", ok: true, model: "openmind-om0"});
  const runtime = await runtimePromise;

  await runtime.close();
  assert.equal(child.requests.at(-1).op, "shutdown");
});

test("native worker rejects generation after its input stream closes", async () => {
  const child = new FakeChildProcess();
  const runtimePromise = startOm0Worker({spawnProcess: () => child});
  child.send({type: "ready", ok: true, model: "openmind-om0"});
  const runtime = await runtimePromise;
  child.stdin.end();
  await assert.rejects(
    runtime.generate([{role: "user", content: "Câu hỏi"}]),
    /input is closed/
  );
  child.kill();
});
