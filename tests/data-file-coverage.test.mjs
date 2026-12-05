import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";
import { VDSearchEngine } from "../js/search.js";
import { normalizeRouteText } from "../js/utils.js";

const readJson = async path => JSON.parse(
  await readFile(new URL("../" + path, import.meta.url), "utf8")
);

async function listFiles(directory) {
  const entries = await readdir(new URL("../" + directory + "/", import.meta.url), {
    withFileTypes: true
  });
  const nested = await Promise.all(entries.map(async entry => {
    const path = directory + "/" + entry.name;
    return entry.isDirectory() ? listFiles(path) : entry.isFile() ? [path] : [];
  }));
  return nested.flat().sort();
}

function withoutDiacritics(value) {
  return String(value).normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D");
}

function installProductionCatalogue(authors, works) {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY,
    records: STATE.GLOBAL_RECORDS
  };

  const records = [
    ...authors.map(data => ({
      id: data.id, group: "ky-tai", key: "ky-tai:" + data.id, type: "author", data
    })),
    ...works.map(data => ({
      id: data.id, group: "tinh-hoa", key: "tinh-hoa:" + data.id, type: "work", data
    }))
  ];

  APP_DATA.AUTHOR_DATA = authors;
  APP_DATA.WORKS_DATA = works;
  STATE.GLOBAL_RECORDS = records;
  STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
  STATE.GLOBAL_INDEX_BY_KEY = new Map(records.map(record => [record.key, record]));
  DataHub.clearCache();

  return () => {
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    STATE.GLOBAL_RECORDS = previous.records;
    DataHub.clearCache();
  };
}

test("DATA FILE MATRIX — every file under data exists, is non-empty and parses when JSON", async t => {
  const files = await listFiles("data");
  assert.ok(files.length >= 200, "expected the complete data tree, not a partial fixture");

  for (const path of files) {
    await t.test(path, async () => {
      const bytes = await readFile(new URL("../" + path, import.meta.url));
      assert.ok(bytes.length > 0, "empty data file");
      const content = bytes.toString("utf8");
      assert.ok(!content.includes("\uFFFD"), "invalid UTF-8 replacement character");
      if (path.endsWith(".json")) {
        const value = JSON.parse(content);
        assert.notEqual(value, null, "JSON root must not be null");
        assert.ok(typeof value === "object", "JSON root must be an object or array");
      }
    });
  }
});

test("DATA FILE MATRIX — every non-AI data file has an exact offline revision hash", async t => {
  const files = await listFiles("data");
  const manifestPath = "data/manifests/data-version.json";
  const manifest = await readJson(manifestPath);
  assert.equal(manifest.hashAlgorithm, "git-blob-sha1");

  const expectedPaths = files
    .filter(path => !path.startsWith("data/ai/") && path !== manifestPath)
    .map(path => "./" + path)
    .sort();
  const manifestPaths = Object.keys(manifest.files).sort();
  assert.deepEqual(manifestPaths, expectedPaths, "manifest must cover every non-AI data file and no stale path");

  for (const path of expectedPaths) {
    await t.test(path, async () => {
      const bytes = await readFile(new URL("../" + path.slice(2), import.meta.url));
      const header = Buffer.from("blob " + bytes.length + "\0");
      const actual = createHash("sha1").update(Buffer.concat([header, bytes])).digest("hex");
      assert.equal(actual, manifest.files[path], "offline revision hash mismatch");
    });
  }
});

test("DATA RECORD MATRIX — every active author detail matches its catalogue row", async t => {
  const authors = await readJson("data/data-tac-gia.json");
  assert.equal(authors.length, 82);
  for (const row of authors) {
    await t.test(row.id, async () => {
      const detail = await readJson("data/tac-gia/" + row.id + ".json");
      assert.equal(detail.id, row.id);
      assert.equal(detail.title, row.title);
      assert.equal(detail.nationality, row.nationality);
      assert.deepEqual(detail.sourceReferences || [], row.sourceReferences || []);
    });
  }
});

test("DATA RECORD MATRIX — every active work detail matches its catalogue row", async t => {
  const works = await readJson("data/data-tac-pham.json");
  assert.equal(works.length, 94);
  for (const row of works) {
    await t.test(row.id, async () => {
      const detail = await readJson("data/tac-pham/" + row.id + ".json");
      assert.equal(detail.id, row.id);
      assert.equal(detail.title, row.title);
      assert.equal(detail.author, row.author);
      assert.deepEqual(detail.sourceReferences || [], row.sourceReferences || []);
    });
  }
});

test("AUTHOR RETRIEVAL MATRIX — every author is searchable by canonical and unaccented name", async t => {
  const [authors, works] = await Promise.all([
    readJson("data/data-tac-gia.json"),
    readJson("data/data-tac-pham.json")
  ]);
  const restore = installProductionCatalogue(authors, works);
  try {
    for (const author of authors) {
      const name = String(author.title || "").replace(/^Chân Dung Tác Giả:\s*/i, "").trim();
      await t.test(author.id + " — có dấu", () => {
        const results = VDSearchEngine.search(name);
        assert.ok(results.some(result => result.id === author.id), "author not found: " + name);
      });
      await t.test(author.id + " — không dấu", () => {
        const results = VDSearchEngine.search(withoutDiacritics(name));
        assert.ok(results.some(result => result.id === author.id), "unaccented author not found: " + name);
      });
    }
  } finally {
    restore();
  }
});

test("WORK RETRIEVAL MATRIX — every work is searchable by canonical and unaccented title", async t => {
  const [authors, works] = await Promise.all([
    readJson("data/data-tac-gia.json"),
    readJson("data/data-tac-pham.json")
  ]);
  const restore = installProductionCatalogue(authors, works);
  try {
    for (const work of works) {
      await t.test(work.id + " — có dấu", () => {
        const results = VDSearchEngine.search(work.title);
        assert.ok(results.some(result => result.id === work.id), "work not found: " + work.title);
      });
      await t.test(work.id + " — không dấu", () => {
        const results = VDSearchEngine.search(withoutDiacritics(work.title));
        assert.ok(results.some(result => result.id === work.id), "unaccented work not found: " + work.title);
      });
    }
  } finally {
    restore();
  }
});

test("AUTHOR → WORK GRAPH MATRIX — every author returns exactly the works attributed in the active index", async t => {
  const [authors, works] = await Promise.all([
    readJson("data/data-tac-gia.json"),
    readJson("data/data-tac-pham.json")
  ]);
  const restore = installProductionCatalogue(authors, works);
  const normalize = value => normalizeRouteText(value);
  try {
    for (const author of authors) {
      const name = String(author.title || "").replace(/^Chân Dung Tác Giả:\s*/i, "").trim();
      const expected = works.filter(work =>
        work.authorshipStatus !== 'unverified' && normalize(work.author) === normalize(name)
      ).map(work => work.id).sort();
      await t.test(author.id + " — truy vấn bằng tên", () => {
        const actual = DataHub.getWorksByAuthor(name).map(work => work.id).sort();
        assert.deepEqual(actual, expected);
      });
      await t.test(author.id + " — truy vấn bằng ID", () => {
        const actual = DataHub.getWorksByAuthor(author.id).map(work => work.id).sort();
        assert.deepEqual(actual, expected);
      });
    }
  } finally {
    restore();
  }
});

test("WORK → AUTHOR GRAPH MATRIX — every work resolves to its indexed author when one exists", async t => {
  const [authors, works] = await Promise.all([
    readJson("data/data-tac-gia.json"),
    readJson("data/data-tac-pham.json")
  ]);
  const restore = installProductionCatalogue(authors, works);
  const normalize = value => normalizeRouteText(value);
  const authorByName = new Map(authors.map(author => [
    normalize(String(author.title || "").replace(/^Chân Dung Tác Giả:\s*/i, "").trim()),
    author
  ]));
  try {
    for (const work of works) {
      const expected = work.authorshipStatus === 'unverified'
        ? undefined
        : authorByName.get(normalize(work.author));
      await t.test(work.id, () => {
        const graph = DataHub.getGraph(work.id);
        if (expected) {
          assert.equal(graph?.author?.id, expected.id, "wrong or missing author edge for " + work.title);
        } else {
          assert.equal(graph?.author || null, null, "unindexed attribution must not invent an author");
        }
      });
    }
  } finally {
    restore();
  }
});

test("RETRIEVAL NEGATIVE MATRIX — unknown names do not resolve to unrelated authors or works", async () => {
  const [authors, works] = await Promise.all([
    readJson("data/data-tac-gia.json"),
    readJson("data/data-tac-pham.json")
  ]);
  const restore = installProductionCatalogue(authors, works);
  try {
    assert.deepEqual(DataHub.getWorksByAuthor("tac-gia-khong-ton-tai-zzq-918273"), []);
    assert.deepEqual(DataHub.getWorksByAuthor("Tác giả giả định không có trong danh mục"), []);
    assert.deepEqual(VDSearchEngine.search("zzzxylophone qqqvortex"), []);
  } finally {
    restore();
  }
});
