import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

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

test("DATA SYSTEM MAP — inventories every data file except its own generated output", async () => {
  const map = await readJson("data/manifests/system-map.json");
  const files = await listFiles("data");
  const expected = files
    .filter(path => path !== "data/manifests/system-map.json")
    .map(path => "./" + path)
    .sort();
  const actual = map.files.map(file => file.path).sort();

  assert.equal(map.schemaVersion, 1);
  assert.equal(map.scope.includesAllFiles, true);
  assert.deepEqual(actual, expected, "map must include every data file and no stale path");
  assert.equal(map.summary.fileCount, expected.length);
  assert.equal(new Set(map.files.map(file => file.id)).size, map.files.length);
});

test("DATA SYSTEM MAP — every graph edge resolves to a file, directory or record node", async () => {
  const map = await readJson("data/manifests/system-map.json");
  const ids = new Set([
    ...map.files.map(node => node.id),
    ...map.directories.map(node => node.id),
    ...map.records.map(node => node.id)
  ]);
  for (const edge of map.edges) {
    assert.ok(ids.has(edge.from), "unknown edge source: " + edge.from);
    assert.ok(ids.has(edge.to), "unknown edge target: " + edge.to);
  }
  assert.equal(map.summary.edgeCount, map.edges.length);
  assert.equal(map.summary.recordCount, map.records.length);
});

test("DATA SYSTEM MAP — active catalogues and their detail relationships are represented", async () => {
  const map = await readJson("data/manifests/system-map.json");
  const authors = await readJson("data/data-tac-gia.json");
  const works = await readJson("data/data-tac-pham.json");
  const genres = await readJson("data/data-tu-dien-the-loai.json");
  const theory = await readJson("data/data-ly-thuyet.json");

  for (const [type, rows] of [
    ["author", authors], ["work", works], ["genre", genres], ["theory", theory]
  ]) {
    const mapped = map.records.filter(record => record.recordType === type);
    assert.equal(mapped.length, rows.length, type + " record count mismatch");
  }

  const relations = new Set(map.edges.map(edge => edge.relation));
  assert.ok(relations.has("has-detail"));
  assert.ok(relations.has("authored-by"));
  assert.ok(relations.has("belongs-to-category"));
  assert.ok(relations.has("tracks-revision-of"));
  assert.ok(relations.has("routes-to-manifest"));
  assert.ok(relations.has("loads-index"), "node manifests must link to their actual catalogue files");
  assert.ok(relations.has("loads-detail-directory"), "node manifests must link to detail directories");
});

test("DATA SYSTEM MAP — manifest endpoints and offline revision inventory are connected", async () => {
  const map = await readJson("data/manifests/system-map.json");
  const filePaths = new Set(map.files.map(file => file.path));
  for (const required of [
    "./data/manifests/index.json",
    "./data/manifests/data-version.json",
    "./data/manifests/node-ky-tai.json",
    "./data/manifests/node-tinh-hoa.json",
    "./data/manifests/node-the-loai.json",
    "./data/manifests/node-triet-thuyet.json",
    "./data/data-tac-gia.json",
    "./data/data-tac-pham.json",
    "./data/data-ly-thuyet.json",
    "./data/data-tu-dien-the-loai.json"
  ]) assert.ok(filePaths.has(required), "missing mapped file: " + required);
});
