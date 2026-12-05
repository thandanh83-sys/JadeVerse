import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { MocAI } from "../js/runtime/llm-client.js";

class FakeWorker {
  static instances = [];

  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.messages = [];
    this.terminated = false;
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
        this.onmessage?.({ data: {
          id: message.id,
          type: "token",
          payload: { piece: "Một vầng trăng yên." }
        }});
        this.onmessage?.({ data: {
          id: message.id,
          type: "done",
          payload: { text: "Một vầng trăng yên." }
        }});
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
  assert.match(main, /new MocAI\(\)/);
  assert.match(main, /quoteContainer\.textContent\s*=/);
  assert.ok(assets.js_core.includes("./js/runtime/llm-client.js"));
  assert.ok(assets.js_core.includes("./js/runtime/llm.worker.js"));
  assert.match(serviceWorker, /\.\/js\/runtime\/rag-engine\.js/, "manifest-failure fallback must cache the imported RAG module");
  assert.match(manifestBuilder, /scan_glob\("js\/runtime", "\*\.js", recursive=True\)/);
  assert.ok(!assets.assets.some(path => path.endsWith(".gguf")));
});
