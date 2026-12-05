import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { MocAI, getSharedMocAI } from "../js/runtime/llm-client.js";

class FakeWorker {
  static instances = [];

  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.messages = [];
    this.terminated = false;
    this.generating = false;
    FakeWorker.instances.push(this);
  }

  postMessage(message) {
    this.messages.push(message);
    queueMicrotask(() => {
      if (message.type === "init") {
        this.onmessage?.({ data: {
          id: message.id,
          type: "progress",
          payload: { loaded: 50, total: 100 }
        }});
        this.onmessage?.({ data: { id: message.id, type: "ready", payload: {} }});
      } else if (message.type === "generate") {
        if (this.generating) {
          this.onmessage?.({ data: {
            id: message.id,
            type: "error",
            payload: { code: "MOC_BUSY", message: "Only one generation may run at once." }
          }});
          return;
        }
        this.generating = true;
        setTimeout(() => {
          if (this.terminated) return;
          this.onmessage?.({ data: {
            id: message.id,
            type: "token",
            payload: { piece: "Một vầng trăng yên." }
          }});
          this.generating = false;
          this.onmessage?.({ data: {
            id: message.id,
            type: "done",
            payload: { text: "Một vầng trăng yên." }
          }});
        }, 5);
      }
    });
  }

  terminate() { this.terminated = true; }
}

test("Mộc creates no Worker until init is requested", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  assert.equal(FakeWorker.instances.length, 0);

  const progress = [];
  const firstInit = moc.init(value => progress.push(value));
  const secondInit = moc.init();
  assert.equal(firstInit, secondInit);
  await Promise.all([firstInit, secondInit]);

  assert.equal(FakeWorker.instances.length, 1);
  assert.equal(moc.ready, true);
  assert.deepEqual(progress, [{ loaded: 50, total: 100 }]);
  assert.equal(FakeWorker.instances[0].options.type, "module");
});

test("Mộc streams local model output and reuses the loaded Worker", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  await moc.init();
  const pieces = [];
  const result = await moc.generate("Sáng tác bốn câu.", piece => pieces.push(piece));

  assert.equal(result, "Một vầng trăng yên.");
  assert.deepEqual(pieces, ["Một vầng trăng yên."]);
  assert.equal(FakeWorker.instances.length, 1);
  assert.equal(FakeWorker.instances[0].messages.filter(item => item.type === "generate").length, 1);
  moc.dispose();
  assert.equal(FakeWorker.instances[0].terminated, true);
});


test("a failing UI token callback does not abandon the active Worker generation", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  await moc.init();

  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const first = await moc.generate("Yêu cầu thứ nhất.", () => {
      throw new Error("detached UI");
    });
    const second = await moc.generate("Yêu cầu thứ hai.");

    assert.equal(first, "Một vầng trăng yên.");
    assert.equal(second, "Một vầng trăng yên.");
    assert.equal(FakeWorker.instances[0].messages.filter(item => item.type === "generate").length, 2);
  } finally {
    console.warn = originalWarn;
    moc.dispose();
  }
});

test("Mộc serializes generations from different UI features on one Worker", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  await moc.init();

  const first = moc.generate("Yêu cầu thứ nhất.");
  const second = moc.generate("Yêu cầu thứ hai.");
  const results = await Promise.all([first, second]);

  assert.deepEqual(results, ["Một vầng trăng yên.", "Một vầng trăng yên."]);
  const worker = FakeWorker.instances[0];
  assert.equal(worker.messages.filter(item => item.type === "generate").length, 2);
  assert.equal(worker.terminated, false);
  moc.dispose();
});

test("website modules share one lazy Mộc client instead of creating duplicate Workers", async () => {
  const [main, rag] = await Promise.all([
    readFile(new URL("../js/main.js", import.meta.url), "utf8"),
    readFile(new URL("../js/runtime/rag-engine.js", import.meta.url), "utf8")
  ]);
  const sharedFirst = getSharedMocAI();
  const sharedSecond = getSharedMocAI();
  assert.equal(sharedFirst, sharedSecond);
  assert.equal(sharedFirst.ready, false, "the singleton must remain lazy until init()");
  assert.match(main, /getSharedMocAI\(\)/);
  assert.doesNotMatch(main, /new MocAI\(/);
  assert.match(rag, /createMoc = \(\) => getSharedMocAI\(\)/);
});

test("Wllama integration uses the pinned v4 chat API and the published GGUF", async () => {
  const worker = await readFile(new URL("../js/runtime/llm.worker.js", import.meta.url), "utf8");
  assert.match(worker, /@wllama\/wllama@4\.0\.0/);
  assert.match(worker, /loadModelFromHF/);
  assert.match(worker, /createChatCompletion/);
  assert.match(worker, /engine\.tokenize\(SYSTEM_PROMPT/);
  assert.match(worker, /MOC_CONTEXT_LIMIT/);
  assert.match(worker, /responseReserve\s*=\s*256/);
  assert.match(worker, /Qwen\/Qwen2\.5-0\.5B-Instruct-GGUF/);
  assert.match(worker, /qwen2\.5-0\.5b-instruct-q4_k_m\.gguf/);
  assert.match(worker, /allowOffline:\s*true/);
  assert.doesNotMatch(worker, /api\.openai\.com|generativelanguage\.googleapis\.com/);
});

test("daily poem is connected to the existing button without unsafe HTML rendering", async () => {
  const main = await readFile(new URL("../js/main.js", import.meta.url), "utf8");
  const assets = JSON.parse(await readFile(new URL("../data/manifests/static-assets.json", import.meta.url), "utf8"));
  const manifestBuilder = await readFile(new URL("../tools/update_manifests.py", import.meta.url), "utf8");
  const serviceWorker = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(main, /getElementById\('btn-daily-poem'\)/);
  assert.match(main, /getSharedMocAI\(\)/);
  assert.match(main, /quoteContainer\.textContent\s*=/);
  assert.ok(assets.js_core.includes("./js/runtime/llm-client.js"));
  assert.ok(assets.js_core.includes("./js/runtime/llm.worker.js"));
  assert.match(serviceWorker, /\.\/js\/runtime\/rag-engine\.js/, "manifest-failure fallback must cache the imported RAG module");
  assert.match(manifestBuilder, /scan_glob\("js\/runtime", "\*\.js", recursive=True\)/);
  assert.ok(!assets.assets.some(path => path.endsWith(".gguf")));
});

test("Mộc Worker returns protocol errors for missing or null generation payloads", async () => {
  const source = await readFile(new URL("../js/runtime/llm.worker.js", import.meta.url), "utf8");
  const messages = [];
  let onMessage;
  const self = {
    postMessage(message) { messages.push(message); },
    addEventListener(type, listener) {
      if (type === "message") onMessage = listener;
    }
  };
  runInNewContext(source, { self });

  onMessage({ data: { id: 71, type: "generate", payload: null } });
  onMessage({ data: { id: 72, type: "generate" } });
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(messages.map(message => ({
    id: message.id,
    type: message.type,
    code: message.payload?.code
  })), [
    { id: 71, type: "error", code: "MOC_INVALID_REQUEST" },
    { id: 72, type: "error", code: "MOC_INVALID_REQUEST" }
  ]);
});



test("Mộc rejects malformed Worker protocol messages instead of leaving requests pending", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  await moc.init();
  const worker = FakeWorker.instances[0];

  const malformedPayload = moc._request("generate", {});
  const malformedId = worker.messages.at(-1).id;
  moc._handleMessage({ id: malformedId, type: "token", payload: null });
  await assert.rejects(malformedPayload, { code: "MOC_PROTOCOL_ERROR" });

  const unknownMessage = moc._request("generate", {});
  const unknownId = worker.messages.at(-1).id;
  moc._handleMessage({ id: unknownId, type: "unexpected", payload: {} });
  await assert.rejects(unknownMessage, { code: "MOC_PROTOCOL_ERROR" });

  const malformedCompletion = moc._request("generate", {});
  const completionId = worker.messages.at(-1).id;
  moc._handleMessage({ id: completionId, type: "done", payload: { text: 42 } });
  await assert.rejects(malformedCompletion, { code: "MOC_PROTOCOL_ERROR" });
  moc.dispose();
});

test("Mộc requires a string instruction instead of coercing arbitrary values", async () => {
  FakeWorker.instances = [];
  const moc = new MocAI({ WorkerClass: FakeWorker });
  await moc.init();
  await assert.rejects(moc.generate({ prompt: "không hợp lệ" }), /phải là văn bản/);
  assert.equal(FakeWorker.instances[0].messages.filter(item => item.type === "generate").length, 0);
  moc.dispose();
});
