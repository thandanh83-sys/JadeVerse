import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { DICTIONARY_GROUPS, getDictionaryIndex, invalidateDictionaryIndex } from "../js/ai/core.js";
import { APP_DATA } from "../js/config.js";

const json = async path => JSON.parse(await readFile(new URL("../" + path, import.meta.url), "utf8"));
const normalize = value => String(value ?? "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

test("active catalogues have unique identifiers and normalized titles", async () => {
  const [authors, works, genres] = await Promise.all([
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json"), json("data/data-tu-dien-the-loai.json")
  ]);
  assert.equal(authors.length, 82);
  assert.equal(works.length, 94);
  assert.equal(genres.length, 24);
  for (const rows of [authors, works, genres]) {
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  }
  for (const rows of [authors, works]) {
    assert.equal(new Set(rows.map(row => normalize(row.title))).size, rows.length);
  }
});

test("every active author and work detail file matches its index and provenance", async () => {
  const [authors, works, authorFiles, workFiles] = await Promise.all([
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json"),
    readdir(new URL("../data/tac-gia/", import.meta.url)),
    readdir(new URL("../data/tac-pham/", import.meta.url))
  ]);
  const authorIds = new Set(authorFiles.filter(name => name.endsWith(".json")).map(name => name.slice(0, -5)));
  const workIds = new Set(workFiles.filter(name => name.endsWith(".json")).map(name => name.slice(0, -5)));
  assert.deepEqual(authors.filter(row => !authorIds.has(row.id)), []);
  assert.deepEqual(works.filter(row => !workIds.has(row.id)), []);
  assert.deepEqual([...authorIds].filter(id => !authors.some(row => row.id === id)), []);
  assert.deepEqual([...workIds].filter(id => !works.some(row => row.id === id)), []);

  for (const row of authors) {
    const detail = await json("data/tac-gia/" + row.id + ".json");
    assert.equal(detail.id, row.id);
    assert.equal(detail.title, row.title);
    assert.equal(detail.nationality, row.nationality, row.id);
    assert.deepEqual(detail.sourceReferences || [], row.sourceReferences || [], row.id + " sourceReferences");
  }
  for (const row of works) {
    const detail = await json("data/tac-pham/" + row.id + ".json");
    assert.equal(detail.id, row.id);
    assert.equal(detail.title, row.title);
    assert.equal(detail.author, row.author, row.id);
    assert.deepEqual(detail.sourceReferences || [], row.sourceReferences || [], row.id + " sourceReferences");
  }
});

test("source references are explicit absolute web URLs", async () => {
  const [authors, works] = await Promise.all([
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json")
  ]);
  for (const row of [...authors, ...works]) {
    if (row.sourceReferences === undefined) continue;
    assert.ok(Array.isArray(row.sourceReferences), row.id);
    assert.equal(new Set(row.sourceReferences).size, row.sourceReferences.length, row.id);
    for (const url of row.sourceReferences) {
      assert.ok(url.startsWith("http://") || url.startsWith("https://"), row.id + " source URL");
    }
  }
});

test("every work author is a known profile or an explicit collective attribution", async () => {
  const [authors, works] = await Promise.all([
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json")
  ]);
  const names = new Set(authors.map(row => normalize(row.title.replace(/^Chân Dung Tác Giả:\s*/i, ""))));
  const collective = new Set(["dân gian", "dân gian ê đê", "khuyết danh", "nhiều tác giả"].map(normalize));
  for (const work of works) {
    assert.ok(names.has(normalize(work.author)) || collective.has(normalize(work.author)), work.id + ": " + work.author);
  }
});

test("genre links resolve only to existing record collections", async () => {
  const [genres, categories, authors, works, theory] = await Promise.all([
    json("data/data-tu-dien-the-loai.json"), json("data/data-the-loai.json"),
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json"), json("data/data-ly-thuyet.json")
  ]);
  const authorIds = new Set(authors.map(row => row.id));
  const workIds = new Set(works.map(row => row.id));
  const theoryIds = new Set(theory.map(row => row.id));
  for (const genre of genres) {
    assert.ok(categories[genre.parent], genre.id);
    for (const id of genre.related || []) assert.ok(workIds.has(id), genre.id + ":" + id);
    for (const id of genre.relatedAuthors || []) assert.ok(authorIds.has(id), genre.id + ":" + id);
    for (const id of genre.relatedTheory || []) assert.ok(theoryIds.has(id), genre.id + ":" + id);
    if (genre.sourceReferences !== undefined) {
      assert.ok(Array.isArray(genre.sourceReferences) && genre.sourceReferences.length > 0, genre.id);
      for (const url of genre.sourceReferences) assert.ok(url.startsWith("http://") || url.startsWith("https://"), genre.id + " source URL");
    }
  }
  for (const id of ["chieu", "su-thi", "truong-ca", "van-te"]) {
    const item = genres.find(genre => genre.id === id);
    assert.ok(item?.sourceReferences?.length, "new genre must have sources: " + id);
  }
});


test("every on-disk dictionary group is searchable through the RAM dictionary index", async () => {
  const [symbols, allusions] = await Promise.all([
    json("data/tu-dien/symbols.json"),
    json("data/tu-dien/dien-tich.json")
  ]);
  for (const key of Object.keys(symbols)) {
    assert.ok(DICTIONARY_GROUPS[key], "symbols.json group is not indexed: " + key);
  }
  for (const key of Object.keys(allusions)) {
    assert.ok(DICTIONARY_GROUPS[key], "dien-tich.json group is not indexed: " + key);
  }
  assert.ok(DICTIONARY_GROUPS.hanViet, "Hán Việt must remain registered for the IndexedDB lookup path");
  assert.equal(new Set(Object.keys(DICTIONARY_GROUPS)).size, Object.keys(DICTIONARY_GROUPS).length);
});

async function listJsonFiles(directory) {
  const entries = await readdir(new URL("../" + directory + "/", import.meta.url), { withFileTypes: true });
  const nested = await Promise.all(entries.map(async entry => {
    const child = directory + "/" + entry.name;
    if (entry.isDirectory()) return listJsonFiles(child);
    return entry.isFile() && entry.name.endsWith(".json") ? [child] : [];
  }));
  return nested.flat();
}

test("dictionary lazy loading retries a failed group and does not cache a partial index", async () => {
  const originalFetch = globalThis.fetch;
  const originalDictionary = APP_DATA.DICTIONARY_DATA;
  let denyDienTichOnce = true;
  let dienTichRequests = 0;
  APP_DATA.DICTIONARY_DATA = { symbols: {}, dienTich: {} };
  invalidateDictionaryIndex();

  globalThis.fetch = async url => {
    const target = String(url);
    if (target.includes("symbols.json")) {
      return { ok: true, json: () => json("data/tu-dien/symbols.json") };
    }
    if (target.includes("dien-tich.json")) {
      dienTichRequests += 1;
      if (denyDienTichOnce) {
        denyDienTichOnce = false;
        throw new Error("simulated temporary dictionary fetch failure");
      }
      return { ok: true, json: () => json("data/tu-dien/dien-tich.json") };
    }
    throw new Error("Unexpected dictionary request: " + target);
  };

  try {
    const first = await getDictionaryIndex();
    assert.ok(first.length > 0, "available dictionary groups should still be returned");
    assert.ok(!first.some(item => item.groupKey === "thanhNgu"));

    const second = await getDictionaryIndex();
    assert.ok(second.some(item => item.groupKey === "tuBieuThaiDo"));
    assert.ok(second.some(item => item.groupKey === "tuCo"));
    assert.ok(second.some(item => item.groupKey === "thanhNgu"));
    assert.ok(dienTichRequests >= 2, "missing dictionary source should be retried");

    const third = await getDictionaryIndex();
    assert.strictEqual(third, second, "complete index should be cached");
    assert.equal(dienTichRequests, 2, "complete dictionary should not be fetched again");
  } finally {
    globalThis.fetch = originalFetch;
    APP_DATA.DICTIONARY_DATA = originalDictionary;
    invalidateDictionaryIndex();
  }
});

test("all JSON files in the data tree parse successfully", async () => {
  const paths = await listJsonFiles("data");
  assert.ok(paths.length > 0, "data tree should contain JSON files");
  for (const path of paths) {
    const content = await readFile(new URL("../" + path, import.meta.url), "utf8");
    assert.doesNotThrow(() => JSON.parse(content), path);
  }
});

test("manifest totals and PWA shortcuts match current catalogues", async () => {
  const [index, authorsNode, worksNode, genresNode, theoryNode, manifest, authors, works, genres, theory] = await Promise.all([
    json("data/manifests/index.json"), json("data/manifests/node-ky-tai.json"),
    json("data/manifests/node-tinh-hoa.json"), json("data/manifests/node-the-loai.json"),
    json("data/manifests/node-triet-thuyet.json"), json("manifest.json"),
    json("data/data-tac-gia.json"), json("data/data-tac-pham.json"),
    json("data/data-tu-dien-the-loai.json"), json("data/data-ly-thuyet.json")
  ]);
  assert.equal(index.metadata.totalRecords, authors.length + works.length + genres.length + theory.length);
  assert.equal(authorsNode.recordCount, authors.length);
  assert.equal(worksNode.recordCount, works.length);
  assert.equal(genresNode.recordCount, genres.length);
  assert.equal(theoryNode.recordCount, theory.length);
  assert.equal(authorsNode.metadata.totalDetailFiles, authors.length);
  assert.equal(worksNode.metadata.totalDetailFiles, works.length);
  assert.equal(authorsNode.eraGroups.reduce((sum, row) => sum + row.count, 0), authors.length);
  assert.equal(authorsNode.nationalityGroups.reduce((sum, row) => sum + row.count, 0), authors.length);
  assert.equal(worksNode.loaiHinhGroups.reduce((sum, row) => sum + row.count, 0), works.length);
  assert.equal(genresNode.parentGroups.reduce((sum, row) => sum + row.count, 0), genres.length);
  assert.equal(genresNode.classificationGroups.reduce((sum, row) => sum + row.count, 0), genres.length);
  for (const field of ["publicationDate", "authorshipStatus", "attributionNote"]) {
    assert.ok(worksNode.recordSchema.fields.includes(field), "missing work schema field: " + field);
  }
  assert.ok(Array.isArray(authorsNode.tagGroups), "author tag groups must be explicit");
  assert.ok(manifest.shortcuts[0].description.includes(String(works.length)));
  assert.ok(manifest.shortcuts[0].description.includes("tác phẩm"));
  assert.ok(manifest.shortcuts[1].description.includes(authors.length + " tác giả"));
});

test("offline revision tokens are valid Git blob IDs for current bytes", async () => {
  const manifest = await json("data/manifests/data-version.json");
  assert.equal(manifest.hashAlgorithm, "git-blob-sha1");
  assert.ok(manifest.files["./data/data-tac-gia.json"]);
  assert.ok(manifest.files["./data/data-tac-pham.json"]);
  for (const [path, expected] of Object.entries(manifest.files)) {
    const bytes = await readFile(new URL("../" + path.replace(/^\.\//, ""), import.meta.url));
    const header = Buffer.from("blob " + bytes.length + "\0");
    const actual = createHash("sha1").update(Buffer.concat([header, bytes])).digest("hex");
    assert.equal(actual, expected, path);
  }
});

test("archived records have valid review states and are excluded from active catalogue", async () => {
  const works = await json("data/data-tac-pham.json");
  const active = new Set(works.map(row => row.id));
  const folder = new URL("../data/tac-pham-chua-xac-minh/", import.meta.url);
  const files = (await readdir(folder)).filter(name => name.endsWith(".json")).sort();
  const allowed = new Set(["needs-source", "duplicate-record", "reclassified-as-dictionary-entry"]);
  assert.equal(files.length, 20);
  const archivedIds = new Set();
  for (const file of files) {
    const item = await json("data/tac-pham-chua-xac-minh/" + file);
    assert.ok(allowed.has(item.reviewStatus), file);
    assert.equal(item.activeInCatalogue, false, file);
    assert.ok(item.id && !active.has(item.id), file);
    assert.ok(!archivedIds.has(item.id), "duplicate archive id: " + item.id);
    archivedIds.add(item.id);
    assert.ok(typeof item.auditReason === "string" && item.auditReason.trim(), file);
    if (item.reviewStatus === "duplicate-record") {
      assert.ok(typeof item.duplicateOf === "string" && active.has(item.duplicateOf), file);
    } else if (item.reviewStatus === "reclassified-as-dictionary-entry") {
      assert.ok(typeof item.reclassifiedTo === "string", file);
      const target = item.reclassifiedTo.split("#")[0];
      await readFile(new URL("../" + target, import.meta.url));
    }
  }
});

test("quote records carry an explicit verification state and unverified items stay hidden", async () => {
  const [quotes, main] = await Promise.all([
    json("data/data-danh-ngon.json"), readFile(new URL("../js/main.js", import.meta.url), "utf8")
  ]);
  const allowed = new Set(["needs-source", "translated-paraphrase", "original-in-repository", "verified"]);
  for (const quote of quotes) assert.ok(allowed.has(quote.verificationStatus), quote.text);
  assert.ok(quotes.filter(quote => quote.verificationStatus === "needs-source").length >= 65);
  assert.ok(quotes.filter(quote => quote.verificationStatus === "original-in-repository" && quote.author === "Văn Đạo").length >= 4);
  assert.ok(quotes.some(quote => quote.author === "Will Durant" && quote.verificationStatus === "translated-paraphrase"));
  assert.ok(main.includes("quote.verificationStatus !== 'needs-source'"));
  assert.ok(main.includes("typeof quote.text === 'string'"));
});

test("all contemplative dimensions have three questions and precache is complete", async () => {
  const [prompts, staticAssets] = await Promise.all([
    json("data/contemplative-prompts.json"), json("data/manifests/static-assets.json")
  ]);
  for (const [key, value] of Object.entries(prompts)) {
    if (key.startsWith("_")) continue;
    assert.equal(value.questions.length, 3, key);
  }
  assert.ok(staticAssets.json_data.includes("./data/contemplative-prompts.json"));
});
