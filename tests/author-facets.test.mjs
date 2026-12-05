import test from "node:test";
import assert from "node:assert/strict";
import { APP_DATA } from "../js/config.js";
import { KnowledgeAgent } from "../js/ai/agents/knowledge.js";

const authors = [
  {
    id: "author-vn-01",
    title: "Chân Dung Tác Giả: Tác giả Việt",
    nationality: "Việt Nam",
    style: ["thơ trữ tình, giàu cảm xúc", "ngôn ngữ tinh luyện"]
  },
  {
    id: "author-fr-01",
    title: "Chân Dung Tác Giả: Tác giả Pháp",
    nationality: "Pháp",
    style: ["văn xuôi hiện thực"]
  }
];

test("KNOWLEDGE — query authors by nationality using real catalogue records", async () => {
  const previous = APP_DATA.AUTHOR_DATA;
  APP_DATA.AUTHOR_DATA = authors;
  try {
    const result = await KnowledgeAgent.findAuthorsByNationality("Việt Nam");
    assert.equal(result.meta.length, 1);
    assert.equal(result.meta[0].id, "author-vn-01");
    assert.match(result.answer, /Tác giả Việt/);
  } finally {
    APP_DATA.AUTHOR_DATA = previous;
  }
});

test("KNOWLEDGE — query authors by literary style using real catalogue records", async () => {
  const previous = APP_DATA.AUTHOR_DATA;
  APP_DATA.AUTHOR_DATA = authors;
  try {
    const result = await KnowledgeAgent.findAuthorsByStyle("trữ tình");
    assert.equal(result.meta.length, 1);
    assert.equal(result.meta[0].id, "author-vn-01");
    assert.match(result.answer, /Tác giả Việt/);
  } finally {
    APP_DATA.AUTHOR_DATA = previous;
  }
});
