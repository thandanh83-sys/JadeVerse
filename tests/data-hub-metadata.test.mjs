import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { DataHub } from "../js/network/data-hub.js";

test("DATA HUB — alternate work titles resolve to the canonical record ID", () => {
  const previous = {
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  const work = {
    id: "work-alias-test",
    title: "Chữ Người Tử Tù",
    aliases: ["Giòng chữ cuối cùng", "Người tử tù"]
  };
  const record = {
    key: "tinh-hoa:work-alias-test",
    id: work.id,
    group: "tinh-hoa",
    type: "tinh-hoa",
    data: work
  };
  STATE.GLOBAL_RECORDS = [record];
  STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  DataHub.clearCache();
  try {
    assert.deepEqual(DataHub.resolveIdFromQuery("Giòng chữ cuối cùng"), {
      id: "work-alias-test",
      group: "tinh-hoa"
    });
    assert.deepEqual(DataHub.resolveIdFromQuery("Người tử tù"), {
      id: "work-alias-test",
      group: "tinh-hoa"
    });
  } finally {
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    DataHub.clearCache();
  }
});

test("DATA HUB — author with no catalogued works still returns a stable empty graph", () => {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA,
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  const author = {
    id: "author-without-works",
    title: "Chân Dung Tác Giả: Tác giả chưa có tác phẩm độc lập"
  };
  const record = {
    key: "ky-tai:author-without-works",
    id: author.id,
    group: "ky-tai",
    type: "ky-tai",
    data: author
  };
  APP_DATA.AUTHOR_DATA = [author];
  APP_DATA.WORKS_DATA = [];
  STATE.GLOBAL_RECORDS = [record];
  STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[record.key, record]]);
  DataHub.clearCache();
  try {
    assert.deepEqual(DataHub.getGraph(author.id), {
      author: null,
      works: [],
      genres: [],
      relatedWorks: []
    });
  } finally {
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    DataHub.clearCache();
  }
});

test("DATA HUB — unverified work does not create an author edge or author-work link", () => {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA,
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  const author = { id: "author-to-huu-test", title: "Chân Dung Tác Giả: Tố Hữu" };
  const work = {
    id: "work-unverified-link-test",
    title: "Bản ghi chưa xác minh",
    author: "Tố Hữu",
    authorshipStatus: "unverified"
  };
  const authorRecord = {
    key: "ky-tai:author-to-huu-test",
    id: author.id,
    group: "ky-tai",
    type: "ky-tai",
    data: author
  };
  const workRecord = {
    key: "tinh-hoa:work-unverified-link-test",
    id: work.id,
    group: "tinh-hoa",
    type: "tinh-hoa",
    data: work
  };
  APP_DATA.AUTHOR_DATA = [author];
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_RECORDS = [authorRecord, workRecord];
  STATE.GLOBAL_INDEX = new Map([[author.id, authorRecord], [work.id, workRecord]]);
  STATE.GLOBAL_INDEX_BY_KEY = new Map([[authorRecord.key, authorRecord], [workRecord.key, workRecord]]);
  DataHub.clearCache();
  try {
    assert.equal(DataHub.getGraph(work.id)?.author, null);
    assert.deepEqual(DataHub.getWorksByAuthor(author.id), []);
  } finally {
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
    DataHub.clearCache();
  }
});


test("DATA HUB — semantic queries reject inputs that normalize to empty text", () => {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA
  };
  APP_DATA.AUTHOR_DATA = [{
    id: "author-semantic-empty-test",
    title: "Tác giả kiểm thử",
    nationality: "Việt Nam",
    style: ["trào phúng"]
  }];
  APP_DATA.WORKS_DATA = [{
    id: "work-semantic-empty-test",
    title: "Tác phẩm kiểm thử",
    cam_xuc: ["buồn"],
    tags: ["chiến tranh"],
    the_loai: ["thơ"]
  }];
  try {
    assert.deepEqual(DataHub.getWorksByMood("!!!"), []);
    assert.deepEqual(DataHub.getWorksByTag("!!!"), []);
    assert.deepEqual(DataHub.getAuthorsByNationality("!!!"), []);
    assert.deepEqual(DataHub.getAuthorsByStyle("!!!"), []);

    assert.equal(DataHub.getWorksByMood("buồn").length, 1);
    assert.equal(DataHub.getWorksByTag("chiến tranh").length, 1);
    assert.equal(DataHub.getAuthorsByNationality("Việt Nam").length, 1);
    assert.equal(DataHub.getAuthorsByStyle("trào phúng").length, 1);
  } finally {
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
  }
});
