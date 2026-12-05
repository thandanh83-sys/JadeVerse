import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { EntityExtractor } from "../js/ai/nlp/entity-extractor.js";
import { InputAI } from "../js/ai/input-ai.js";
import { MasterAI } from "../js/ai/master.js";
import { MemoryEngine } from "../js/ai/memory-engine.js";
import { DialogueEngine } from "../js/ai/dialogue-engine.js";

const author = {
  id: "tac-gia-nguyen-du",
  title: "Chân Dung Tác Giả: Nguyễn Du"
};
const work = {
  id: "truyen-kieu",
  title: "Truyện Kiều",
  author: "Nguyễn Du",
  desc: "Kiệt tác thơ Nôm lục bát của Nguyễn Du.",
  the_loai: ["Truyện thơ Nôm", "Lục bát"],
  cam_xuc: ["bi thương"]
};

function installFixture() {
  const authorRow = {
    id: author.id,
    group: "ky-tai",
    data: author,
    key: "ky-tai:" + author.id
  };
  const workRow = {
    id: work.id,
    group: "tinh-hoa",
    data: work,
    key: "tinh-hoa:" + work.id
  };
  APP_DATA.AUTHOR_DATA = [author];
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_INDEX = new Map([
    [author.id, authorRow],
    [work.id, workRow]
  ]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([
    [authorRow.key, authorRow],
    [workRow.key, workRow]
  ]);
  STATE.GLOBAL_RECORDS = [authorRow, workRow];
  DataHub.clearCache();
}

function installStorage() {
  const values = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  return () => {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  };
}

test("EntityExtractor resolves indexed author and work IDs and safely rejects missing IDs", () => {
  installFixture();
  try {
    assert.deepEqual(EntityExtractor.resolveEntity("truyen-kieu"), {
      id: "truyen-kieu",
      group: "tinh-hoa",
      name: "Truyện Kiều"
    });
    assert.deepEqual(EntityExtractor.resolveEntity("tac-gia-nguyen-du"), {
      id: "tac-gia-nguyen-du",
      group: "ky-tai",
      name: "Nguyễn Du"
    });
    assert.equal(EntityExtractor.resolveEntity("missing-record"), null);
    assert.equal(EntityExtractor.resolveEntity(null), null);
  } finally {
    DataHub.clearCache();
  }
});

test("InputAI resolves a pronoun through the stored entity without throwing", () => {
  installFixture();
  const restoreStorage = installStorage();
  try {
    MemoryEngine.saveTurn("Truyện Kiều", {
      answer: "Đã tra cứu Truyện Kiều.",
      source: "test",
      meta: [work]
    });

    const parsed = InputAI.parseIntent("Tác phẩm này của ai?");
    assert.ok(parsed.entities.some(entity => entity.id === "truyen-kieu"));
    assert.equal(parsed.query, "Truyện Kiều");
  } finally {
    restoreStorage();
    DataHub.clearCache();
  }
});

test("MasterAI resolves a Vietnamese follow-up using the previous turn's entity", async () => {
  installFixture();
  const restoreStorage = installStorage();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return {
        ...work,
        content: "<p>Truyện Kiều là tác phẩm của Nguyễn Du.</p>"
      };
    }
  });

  try {
    MemoryEngine.saveTurn("Truyện Kiều", {
      answer: "Đã tra cứu Truyện Kiều.",
      source: "test",
      meta: [work]
    });

    const parsed = MasterAI.parseIntent("Tác phẩm này của ai?");
    assert.equal(parsed.intent, "factoid");
    const result = await MasterAI.dispatch("Tác phẩm này của ai?");
    assert.match(result.answer, /Nguyễn Du/);
    assert.equal(result.meta[0]?.id, "truyen-kieu");
    assert.equal(MemoryEngine.getData().history.length, 2);
  } finally {
    globalThis.fetch = previousFetch;
    restoreStorage();
    DataHub.clearCache();
  }
});

test("MemoryEngine resolves common Vietnamese follow-up references", () => {
  const restoreStorage = installStorage();
  try {
    MemoryEngine.saveTurn("Truyện Kiều", {
      answer: "Đã tra cứu Truyện Kiều.",
      source: "test",
      meta: [work]
    });

    for (const query of [
      "Tác phẩm đó của ai?",
      "Bài thơ ấy thuộc thể loại nào?",
      "Nội dung vừa nêu có ý nghĩa gì?",
      "Tác giả nói trên là ai?"
    ]) {
      const context = MemoryEngine.resolveContext(query);
      assert.equal(context?.targetEntity, "truyen-kieu", "follow-up not resolved: " + query);
    }
  } finally {
    restoreStorage();
  }
});

test("DialogueEngine reads the previous turn and does not persist the current turn twice", () => {
  installFixture();
  const restoreStorage = installStorage();
  try {
    MemoryEngine.saveTurn("Truyện Kiều", {
      answer: "Đã tra cứu Truyện Kiều.",
      source: "test",
      meta: [work]
    });
    MemoryEngine.saveTurn("Tác phẩm này của ai?", {
      answer: "Tác giả: Nguyễn Du",
      source: "test",
      meta: [work]
    });
    const before = MemoryEngine.getData().history.length;
    const dialogue = DialogueEngine.processConversation(
      "Tác phẩm này của ai?",
      { source: "local-data", answer: "Tác giả: Nguyễn Du", meta: [work] }
    );

    assert.match(dialogue.intro, /Nhắc lại chuyện cũ/);
    assert.equal(MemoryEngine.getData().history.length, before);
  } finally {
    restoreStorage();
    DataHub.clearCache();
  }
});
