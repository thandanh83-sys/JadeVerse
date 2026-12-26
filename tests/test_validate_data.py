#!/usr/bin/env python3
"""Regression tests for catalogue-specific detail path validation."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from validate_data import DATA, ERRORS, resolve_catalog_detail  # noqa: E402


class CatalogueDetailPathTests(unittest.TestCase):
    def test_work_catalogue_rejects_existing_author_detail_file(self):
        authors = json.loads((DATA / "van" / "tac-gia" / "danh-muc.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            {"file": authors[0]["file"]},
            "Works",
            "fixture-work",
            DATA / "van" / "tac-pham" / "danh-gia",
        )
        self.assertIsNone(result)
        self.assertTrue(any("must remain inside" in error for error in ERRORS))

    def test_author_catalogue_rejects_existing_work_detail_file(self):
        works = json.loads((DATA / "van" / "tac-pham" / "danh-muc.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            {"file": works[0]["file"]},
            "Authors",
            "fixture-author",
            DATA / "van" / "tac-gia",
        )
        self.assertIsNone(result)
        self.assertTrue(any("must remain inside" in error for error in ERRORS))

    def test_genre_module_paths_are_confined_to_tac_pham(self):
        from validate_data import resolve_data_module_path

        valid = resolve_data_module_path("van/the-loai/thi-ca.js")
        self.assertIsNotNone(valid)
        self.assertIsNone(resolve_data_module_path("../README.md"))
        self.assertIsNone(resolve_data_module_path("tac-gia/tac-gia-nguyen-du.json"))
        self.assertIsNone(resolve_data_module_path("van/the-loai/../../README.md"))
        self.assertIsNone(resolve_data_module_path(r"van\the-loai\outside.js"))

    def test_catalogue_and_genre_module_resolvers_reject_symlinks(self):
        import validate_data

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            work_dir = data / "van" / "tac-pham" / "danh-gia"
            (work_dir / "thi-ca").mkdir(parents=True)
            outside = root / "outside.json"
            outside.write_text('{"id": "outside"}', encoding="utf-8")
            detail_link = work_dir / "thi-ca" / "linked.json"
            module_link = work_dir / "thi-ca" / "linked.js"
            inside_dir = work_dir / "thi-ca" / "inside"
            inside_dir.mkdir()
            (inside_dir / "safe.json").write_text('{"id": "safe"}', encoding="utf-8")
            (inside_dir / "safe.js").write_text("module", encoding="utf-8")
            linked_dir = work_dir / "thi-ca" / "linked-dir"
            try:
                detail_link.symlink_to(outside)
                module_link.symlink_to(outside)
                linked_dir.symlink_to(inside_dir, target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("Symlinks are unavailable")
            old_root, old_data = validate_data.ROOT, validate_data.DATA
            validate_data.ROOT, validate_data.DATA = root, data
            try:
                ERRORS.clear()
                self.assertIsNone(resolve_catalog_detail(
                    {"file": "van/tac-pham/danh-gia/thi-ca/linked.json"},
                    "Works",
                    "symlinked-work",
                    work_dir,
                ))
                self.assertTrue(any("must not be a symlink" in error for error in ERRORS))
                self.assertIsNone(validate_data.resolve_data_module_path("van/the-loai/linked.js"))
                self.assertIsNone(resolve_catalog_detail(
                    {"file": "van/tac-pham/danh-gia/thi-ca/linked-dir/safe.json"},
                    "Works",
                    "symlinked-directory-work",
                    work_dir,
                ))
                self.assertIsNone(validate_data.resolve_data_module_path("van/the-loai/linked-dir/safe.js"))
            finally:
                validate_data.ROOT, validate_data.DATA = old_root, old_data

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
        from unittest.mock import patch
        from validate_data import validate_author_references

        ERRORS.clear()
        with patch("validate_data.resolve_catalog_detail", return_value=Path("detail.json")), patch(
            "validate_data.load",
            return_value={
                "authorId": "missing-detail-author",
                "traditionalAttributionId": "author-a",
                "collectiveAuthorId": "author-a",
            },
        ):
            validate_author_references(
                [{"id": "detail-work", "title": "Work", "file": "van/tac-pham/danh-gia/thi-ca/detail.json"}],
                [{"id": "author-a"}],
                DATA / "van" / "tac-pham" / "danh-gia",
            )
        self.assertTrue(any("authorId references unknown" in error for error in ERRORS))

    def test_conflicting_author_ids_between_catalogue_and_detail_are_rejected(self):
        from unittest.mock import patch
        from validate_data import validate_author_references

        ERRORS.clear()
        with patch("validate_data.resolve_catalog_detail", return_value=Path("detail.json")), patch(
            "validate_data.load",
            return_value={"authorId": "author-a"},
        ):
            validate_author_references(
                [{"id": "conflicting-work", "title": "Work", "file": "van/tac-pham/danh-gia/detail.json", "authorId": "author-b"}],
                [{"id": "author-a"}, {"id": "author-b"}],
                DATA / "van" / "tac-pham" / "danh-gia",
            )
        self.assertTrue(any("conflicting authorId between detail and catalogue" in error for error in ERRORS))

    def test_json_report_is_machine_readable_and_includes_scope_counts(self):
        import io
        from contextlib import redirect_stdout
        from unittest.mock import patch
        import validate_data

        ERRORS.clear()
        validate_data.WARNINGS.clear()
        with (
            patch("validate_data.catalog", side_effect=[
                ([{"id": "work-a"}], {"work-a": {"id": "work-a"}}),
                ([{"id": "author-a"}], {"author-a": {"id": "author-a"}}),
            ]),
            patch("validate_data.validate_author_references"),
            patch("validate_data.load", side_effect=[[], []]),
            patch("validate_data.validate_genres", return_value=[{"id": "genre-a"}]),
            patch("validate_data.validate_precise_cross_references"),
            patch("validate_data.validate_manifests"),
            patch("validate_data.validate_offline_versions"),
            patch("validate_data.validate_auxiliary"),
        ):
            output = io.StringIO()
            with redirect_stdout(output):
                exit_code = validate_data.main(["--json"])
        report = json.loads(output.getvalue())
        self.assertEqual(exit_code, 0)
        self.assertTrue(report["ok"])
        self.assertEqual(report["schema_version"], "jadeverse.catalog-integrity.v1")
        self.assertEqual(report["counts"], {
            "works": 1, "authors": 1, "genres": 1, "theory_volumes": 0,
            "errors": 0, "warnings": 0,
        })
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["warnings"], [])

    def test_work_catalogue_accepts_nested_work_detail_file(self):
        works = json.loads((DATA / "van" / "tac-pham" / "danh-muc.json").read_text(encoding="utf-8"))
        ERRORS.clear()
        result = resolve_catalog_detail(
            works[0],
            "Works",
            works[0]["id"],
            DATA / "van" / "tac-pham" / "danh-gia",
        )
        self.assertIsNotNone(result)
        self.assertTrue(result.resolve().is_relative_to((DATA / "van" / "tac-pham" / "danh-gia").resolve()))


if __name__ == "__main__":
    unittest.main()
