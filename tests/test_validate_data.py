#!/usr/bin/env python3
"""Regression tests for catalogue-specific detail path validation."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from validate_data import DATA, ERRORS, resolve_catalog_detail  # noqa: E402


class CatalogueDetailPathTests(unittest.TestCase):
    def test_work_catalogue_rejects_existing_author_detail_file(self):
        authors = json.loads((DATA / "data-tac-gia.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            {"file": authors[0]["file"]},
            "Works",
            "fixture-work",
            DATA / "tac-pham",
        )
        self.assertIsNone(result)
        self.assertTrue(any("must remain inside" in error for error in ERRORS))

    def test_author_catalogue_rejects_existing_work_detail_file(self):
        works = json.loads((DATA / "data-tac-pham.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            {"file": works[0]["file"]},
            "Authors",
            "fixture-author",
            DATA / "tac-gia",
        )
        self.assertIsNone(result)
        self.assertTrue(any("must remain inside" in error for error in ERRORS))

    def test_all_author_foreign_keys_must_resolve_to_author_catalogue(self):
        from validate_data import validate_author_references

        ERRORS.clear()
        validate_author_references(
            [
                {"id": "good", "authorId": "author-a", "traditionalAttributionId": "author-b", "collectiveAuthorId": "author-c"},
                {"id": "bad-author", "authorId": "missing-author"},
                {"id": "bad-traditional", "traditionalAttributionId": "missing-traditional"},
                {"id": "bad-collective", "collectiveAuthorId": ""},
            ],
            [
                {"id": "author-a"},
                {"id": "author-b"},
                {"id": "author-c"},
            ],
        )
        self.assertEqual(len(ERRORS), 3)
        self.assertTrue(any("authorId references unknown" in error for error in ERRORS))
        self.assertTrue(any("traditionalAttributionId references unknown" in error for error in ERRORS))
        self.assertTrue(any("collectiveAuthorId must be a non-empty" in error for error in ERRORS))

    def test_author_foreign_keys_in_detail_files_are_validated(self):
        from validate_data import validate_author_references
        import json
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            detail_dir = Path(tmp)
            detail = detail_dir / "detail.json"
            detail.write_text(json.dumps({
                "authorId": "missing-detail-author",
                "traditionalAttributionId": "author-a",
                "collectiveAuthorId": "author-a",
            }), encoding="utf-8")
            ERRORS.clear()
            validate_author_references(
                [{"id": "detail-work", "title": "Work", "file": str(detail)}],
                [{"id": "author-a"}],
            )
            self.assertTrue(any("authorId references unknown" in error for error in ERRORS))

    def test_work_catalogue_accepts_nested_work_detail_file(self):
        works = json.loads((DATA / "data-tac-pham.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            works[0],
            "Works",
            works[0]["id"],
            DATA / "tac-pham",
        )
        self.assertIsNotNone(result)
        self.assertTrue(result.resolve().is_relative_to((DATA / "tac-pham").resolve()))


if __name__ == "__main__":
    unittest.main()
