import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA, STATE } from "../js/config.js";
import { HistoryAgent } from "../js/ai/agents/history.js";

const author = {
  id: "author-real-42",
  title: "Chân Dung Tác Giả: Nguyễn Du",
  era: "THẾ KỶ XVIII–XIX",
  nationality: "Việt Nam"
};
const work = {
  id: "work-real-42",
  title: "Truyện Kiều",
  author: "Nguyễn Du",
  era: "đầu thế kỷ XIX",
  the_loai: ["Truyện thơ Nôm"]
};
const records = [
  { key: "ky-tai:author-real-42", id: author.id, group: "ky-tai", type: "ky-tai", data: author },
  { key: "tinh-hoa:work-real-42", id: work.id, group: "tinh-hoa", type: "tinh-hoa", data: work }
];

function installFixture() {
  const previous = {
    authors: APP_DATA.AUTHOR_DATA,
    works: APP_DATA.WORKS_DATA,
    records: STATE.GLOBAL_RECORDS,
    index: STATE.GLOBAL_INDEX,
    byKey: STATE.GLOBAL_INDEX_BY_KEY
  };
  APP_DATA.AUTHOR_DATA = [author];
  APP_DATA.WORKS_DATA = [work];
  STATE.GLOBAL_RECORDS = records;
  STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
  STATE.GLOBAL_INDEX_BY_KEY = new Map(records.map(record => [record.key, record]));
  return () => {
    APP_DATA.AUTHOR_DATA = previous.authors;
    APP_DATA.WORKS_DATA = previous.works;
    STATE.GLOBAL_RECORDS = previous.records;
    STATE.GLOBAL_INDEX = previous.index;
    STATE.GLOBAL_INDEX_BY_KEY = previous.byKey;
  };
}

test("HISTORY — era author results use canonical indexed IDs", async () => {
  const restore = installFixture();
  try {
    const result = await HistoryAgent.findAuthorsByEra("thế kỷ xviii");
    assert.equal(result.meta.length, 1);
    assert.equal(result.meta[0].id, "author-real-42");
    assert.equal(result.meta[0].id.startsWith("tac-gia-nguyen-du"), false);
  } finally {
    restore();
  }
});

test("HISTORY — author context is labeled as an author and uses its profile era", async () => {
  const restore = installFixture();
  try {
    const result = await HistoryAgent.getHistoricalContext("Nguyễn Du");
    assert.match(result.answer, /Tác giả "Nguyễn Du"/);
    assert.match(result.answer, /THẾ KỶ XVIII–XIX/);
    assert.doesNotMatch(result.answer, /^Tác phẩm/);
  } finally {
    restore();
  }
});


test("HISTORY — punctuation-only era queries return no broad matches", async () => {
  const restore = installFixture();
  try {
    const authors = await HistoryAgent.findAuthorsByEra("!!!");
    assert.deepEqual(authors.meta, []);

    const previousWorks = APP_DATA.WORKS_DATA;
    APP_DATA.WORKS_DATA = [
      ...previousWorks,
      { id: "work-empty-era", title: "Bản ghi thời kỳ lỗi", era: "!!!" }
    ];
    try {
      const works = await HistoryAgent.findWorksByEra("thế kỷ");
      assert.deepEqual(works.meta.map(item => item.id), ["work-real-42"]);
    } finally {
      APP_DATA.WORKS_DATA = previousWorks;
    }
  } finally {
    restore();
  }
});
