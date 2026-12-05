import test from "node:test";
import assert from "node:assert/strict";
import { formatWorkAttribution, getRecommendationWorks } from "../js/ai/work-policy.js";

test("recommendations exclude unverified records without discarding disputed works", () => {
  const works = [
    { id: "confirmed", author: "Nguyễn Du" },
    { id: "disputed", author: "Ngô Thừa Ân", authorshipStatus: "disputed" },
    { id: "unverified", author: "Tố Hữu", authorshipStatus: "unverified" },
    null,
    { author: "missing id" }
  ];

  assert.deepEqual(
    getRecommendationWorks(works).map(work => work.id),
    ["confirmed", "disputed"]
  );
});

test("disputed attribution is labelled as traditional and contested", () => {
  assert.match(
    formatWorkAttribution({
      author: "Ngô Thừa Ân",
      traditionalAttribution: "Ngô Thừa Ân",
      authorshipStatus: "disputed"
    }),
    /Theo truyền thống quy thuộc: Ngô Thừa Ân \(tác quyền còn tranh luận\)/
  );
});

test("confirmed attribution keeps the catalogue author label", () => {
  assert.equal(
    formatWorkAttribution({ author: "Nguyễn Du" }),
    "Nguyễn Du"
  );
});
