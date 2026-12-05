import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";

test("DATA HUB — getEntity reads requested fields from detail files", async () => {
  const originalFetch = globalThis.fetch;
  const originalRecords = STATE.GLOBAL_RECORDS;
  const originalIndex = STATE.GLOBAL_INDEX;
  const originalByKey = STATE.GLOBAL_INDEX_BY_KEY;
  const record = {
    key: "ky-tai:author-detail-test",
    id: "author-detail-test",
    group: "ky-tai",
    type: "ky-tai",
    data: {
      id: "author-detail-test",
      title: "Chân Dung Tác Giả: Tác giả kiểm thử",
      nationality: "Việt Nam"
    }
  };

  STATE.GLOBAL_RECORDS = [record];
  STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  DataHub.clearCache();
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: "author-detail-test",
    content: "Tiểu sử chi tiết từ hồ sơ.",
    works: [{ id: "work-detail-test", title: "Tác phẩm kiểm thử" }],
    bibliography: ["Nguồn tham khảo"]
  }), { status: 200, headers: { "content-type": "application/json" } });

  try {
    const result = await DataHub.getEntity(record.id, ["title", "works", "content", "bibliography", "missingField"]);
    assert.equal(result.title, record.data.title);
    assert.deepEqual(result.works, [{ id: "work-detail-test", title: "Tác phẩm kiểm thử" }]);
    assert.equal(result.content, "Tiểu sử chi tiết từ hồ sơ.");
    assert.deepEqual(result.bibliography, ["Nguồn tham khảo"]);
    assert.equal("missingField" in result, false);
  } finally {
    globalThis.fetch = originalFetch;
    STATE.GLOBAL_RECORDS = originalRecords;
    STATE.GLOBAL_INDEX = originalIndex;
    STATE.GLOBAL_INDEX_BY_KEY = originalByKey;
    DataHub.clearCache();
  }
});
