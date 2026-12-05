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


test("SEARCH — concurrent index builds share completion and empty datasets become ready", async () => {
  const previousRecords = STATE.GLOBAL_RECORDS;
  try {
    STATE.GLOBAL_RECORDS = Array.from({ length: 121 }, (_, index) => ({
      key: "test:concurrent-" + index,
      id: "test-concurrent-" + index,
      group: "tinh-hoa",
      data: {
        id: "test-concurrent-" + index,
        title: "Tác phẩm kiểm thử " + index,
        desc: "Nội dung dùng để kiểm tra tiến trình xây dựng chỉ mục."
      }
    }));

    const results = await Promise.all([
      VDSearchEngine.buildIndexAsync(),
      VDSearchEngine.buildIndexAsync(),
      VDSearchEngine.buildIndexAsync(),
      VDSearchEngine.buildIndexAsync()
    ]);
    assert.deepEqual(results, [true, true, true, true]);
    assert.equal(VDSearchEngine.getIndexStatus(), true);

    STATE.GLOBAL_RECORDS = [];
    assert.equal(await VDSearchEngine.buildIndexAsync(), true);
    assert.equal(VDSearchEngine.getIndexStatus(), true);
  } finally {
    STATE.GLOBAL_RECORDS = previousRecords;
    await VDSearchEngine.buildIndexAsync();
  }
});

test("SEARCH — semantic index ignores non-string optional metadata", async () => {
  const previousRecords = STATE.GLOBAL_RECORDS;
  const previousIndex = STATE.GLOBAL_INDEX;
  const previousByKey = STATE.GLOBAL_INDEX_BY_KEY;
  const record = {
    key: "test:malformed-optional-fields",
    id: "test-malformed-optional-fields",
    group: "tinh-hoa",
    data: {
      id: "test-malformed-optional-fields",
      title: "Tác phẩm an toàn",
      author: {},
      desc: ["không phải chuỗi"],
      tags: ["thiên nhiên", null, {}],
      cam_xuc: [42, "trầm lắng"],
      the_loai: [null, "truyện ngắn"],
      style: { unexpected: true },
      aliases: [false, "Nhan đề thay thế"]
    }
  };
  try {
    STATE.GLOBAL_RECORDS = [null, record, { key: "bad", data: null }];
    STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
    STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
    await VDSearchEngine.buildIndexAsync();
    assert.equal(VDSearchEngine.getIndexStatus(), true);
    assert.equal(VDSearchEngine.search("Nhan đề thay thế")[0]?.id, record.id);
    assert.equal(VDSearchEngine.search("trầm lắng")[0]?.id, record.id);
  } finally {
    STATE.GLOBAL_RECORDS = previousRecords;
    STATE.GLOBAL_INDEX = previousIndex;
    STATE.GLOBAL_INDEX_BY_KEY = previousByKey;
    await VDSearchEngine.buildIndexAsync();
  }
});
