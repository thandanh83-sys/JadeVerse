#!/usr/bin/env python3
"""Regression tests for explicit author-reference edges in the system map."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import build_data_map  # noqa: E402
from build_data_map import build_map, record_id  # noqa: E402


class SystemMapAuthorReferenceTests(unittest.TestCase):
    def test_collective_and_anonymous_records_never_create_individual_authorship_edges(self):
        from build_data_map import is_collective_or_anonymous_attribution

        fixtures = [
            {"author": "Nhiều tác giả", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Dân gian", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Dân gian Ê-đê", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Khuyết danh", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Vô danh", "authorshipStatus": "verified", "authorId": "author-a"},
            {"author": "Tập thể", "authorshipStatus": "verified", "authorId": "author-a"},
            {"recordType": "collection", "author": "Tác giả A", "authorshipStatus": "verified", "authorId": "author-a"},
            {"authors": ["Tác giả A", "Tác giả B"], "authorshipStatus": "verified", "authorId": "author-a"},
        ]
        for work in fixtures:
            self.assertTrue(is_collective_or_anonymous_attribution(work), work)

        self.assertTrue(is_collective_or_anonymous_attribution({
            "author": ["Tác giả A", "Tác giả B"],
            "authorshipStatus": "verified",
            "authorId": "author-a",
        }))

        self.assertFalse(is_collective_or_anonymous_attribution({
            "author": "Tác giả A", "authorshipStatus": "verified", "authorId": "author-a"
        }))

    def test_system_map_scan_rejects_symlinked_data_files(self):
        import tempfile

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            data.mkdir()
            outside = root / "outside.json"
            outside.write_text("{}", encoding="utf-8")
            try:
                (data / "linked.json").symlink_to(outside)
            except (OSError, NotImplementedError):
                self.skipTest("File symlinks are unavailable")
            old_data = build_data_map.DATA
            build_data_map.DATA = data
            try:
                self.assertTrue(build_data_map.has_symlink_component(data / "linked.json"))
                with self.assertRaises(ValueError):
                    build_data_map.build_map()
            finally:
                build_data_map.DATA = old_data

    def test_system_map_builder_rejects_a_symlinked_data_root(self):
        import tempfile

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            outside = root / "outside"
            outside.mkdir()
            link = root / "data"
            try:
                link.symlink_to(outside, target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("Directory symlinks are unavailable")
            old_data = build_data_map.DATA
            build_data_map.DATA = link
            try:
                with self.assertRaises(ValueError):
                    build_data_map.build_map()
            finally:
                build_data_map.DATA = old_data

    def test_genre_module_resolver_rejects_symlinked_parent_directory(self):
        import tempfile

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            detail_dir = data / "the-loai"
            inside = detail_dir / "inside"
            inside.mkdir(parents=True)
            (inside / "module.js").write_text("module", encoding="utf-8")
            try:
                (detail_dir / "linked-dir").symlink_to(inside, target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("Directory symlinks are unavailable")
            old_data = build_data_map.DATA
            build_data_map.DATA = data
            try:
                self.assertIsNone(build_data_map.resolve_data_module_path("van/the-loai/linked-dir/module.js"))
            finally:
                build_data_map.DATA = old_data

    def test_explicit_author_ids_are_mapped_without_claiming_authorship(self):
        result = build_map()
        edges = result["edges"]
        work_catalogue = json.loads(
            (ROOT / "data" / "van" / "tac-pham" / "danh-gia" / "danh-muc.json").read_text(encoding="utf-8")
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
