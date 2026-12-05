import test from "node:test";
import assert from "node:assert/strict";
import { STATE } from "../js/config.js";
import { VDSearchEngine } from "../js/search.js";

test("SEARCH — alternate titles and provenance metadata are searchable", () => {
  const previous = {
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  const item = {
    id: "work-search-metadata",
    title: "Chữ Người Tử Tù",
    aliases: ["Giòng chữ cuối cùng"],
    recordType: "collection",
    authorshipStatus: "unverified",
    attributionNote: "Nhan đề và quy thuộc chưa xác minh."
  };
  const record = {
    key: "tinh-hoa:work-search-metadata",
    id: item.id,
    group: "tinh-hoa",
    type: "tinh-hoa",
    data: item
  };
  STATE.GLOBAL_RECORDS = [record];
  STATE.GLOBAL_INDEX = new Map([[item.id, record]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  try {
    assert.equal(VDSearchEngine.search("Giòng chữ cuối cùng")[0]?.id, item.id);
    assert.equal(VDSearchEngine.search("quy thuộc chưa xác minh")[0]?.id, item.id);
  } finally {
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
  }
});
