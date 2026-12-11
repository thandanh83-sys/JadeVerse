#!/usr/bin/env python3
"""Regression tests for explicit author-reference edges in the system map."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from build_data_map import build_map, record_id  # noqa: E402


class SystemMapAuthorReferenceTests(unittest.TestCase):
    def test_collective_and_anonymous_records_never_create_individual_authorship_edges(self):
        from build_data_map import is_collective_or_anonymous_attribution

        fixtures = [
            {"author": "Nhiều tác giả", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Dân gian", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Khuyết danh", "authorshipStatus": "verified", "authorId": "author-a"},
            {"recordType": "collection", "author": "Tác giả A", "authorshipStatus": "verified", "authorId": "author-a"},
            {"authors": ["Tác giả A", "Tác giả B"], "authorshipStatus": "verified", "authorId": "author-a"},
        ]
        for work in fixtures:
            self.assertTrue(is_collective_or_anonymous_attribution(work), work)

        self.assertFalse(is_collective_or_anonymous_attribution({
            "author": "Tác giả A", "authorshipStatus": "verified", "authorId": "author-a"
        }))

    def test_explicit_author_ids_are_mapped_without_claiming_authorship(self):
        result = build_map()
        edges = result["edges"]
        work_catalogue = json.loads(
            (ROOT / "data" / "data-tac-pham.json").read_text(encoding="utf-8")
        )
        expected = []
        for row in work_catalogue:
            for field, relation in (
                ("authorId", "author-id-reference"),
                ("traditionalAttributionId", "traditional-attribution"),
                ("collectiveAuthorId", "collective-attribution"),
            ):
                author_id = row.get(field)
                if isinstance(author_id, str) and author_id.strip():
                    expected.append((
                        record_id("work", row["id"]),
                        record_id("author", author_id),
                        relation,
                        field,
                    ))

        actual = {
            (edge["from"], edge["to"], edge["relation"], edge["field"])
            for edge in edges
        }
        self.assertTrue(expected)
        self.assertTrue(set(expected).issubset(actual))
        self.assertGreaterEqual(
            sum(edge["relation"] == "author-id-reference" for edge in edges),
            sum("authorId" in row for row in work_catalogue),
        )
        self.assertGreaterEqual(
            sum(edge["relation"] == "traditional-attribution" for edge in edges),
            sum("traditionalAttributionId" in row for row in work_catalogue),
        )
        self.assertGreaterEqual(
            sum(edge["relation"] == "collective-attribution" for edge in edges),
            sum("collectiveAuthorId" in row for row in work_catalogue),
        )
        work_rows = {record_id("work", row["id"]): row for row in work_catalogue}
        for edge in edges:
            if edge["relation"] == "authored-by":
                self.assertEqual(
                    work_rows[edge["from"]].get("authorshipStatus"),
                    "verified",
                    "only explicitly verified work attributions may create authored-by edges",
                )


if __name__ == "__main__":
    unittest.main()
