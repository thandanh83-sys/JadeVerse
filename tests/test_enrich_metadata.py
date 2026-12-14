#!/usr/bin/env python3
"""Regression tests for safe metadata detail-path resolution."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from enrich_metadata import resolve_detail_path  # noqa: E402


class ResolveDetailPathTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.data = self.root / "data"
        self.work = self.data / "van" / "tac-pham" / "danh-gia" / "thi-ca"
        self.author = self.data / "tac-gia"
        self.work.mkdir(parents=True)
        self.author.mkdir(parents=True)
        (self.work / "record.json").write_text("{}", encoding="utf-8")

    def tearDown(self):
        self.temporary.cleanup()

    def test_accepts_expected_relative_path_conventions(self):
        expected = self.work / "record.json"
        self.assertEqual(
            resolve_detail_path("van/tac-pham/danh-gia/thi-ca/record.json", "van/tac-pham/danh-gia", self.root, self.data),
            expected,
        )
        self.assertEqual(
            resolve_detail_path("data/van/tac-pham/danh-gia/thi-ca/record.json", "van/tac-pham/danh-gia", self.root, self.data),
            expected,
        )

    def test_rejects_parent_traversal_absolute_and_wrong_catalogue_paths(self):
        invalid = (
            "../outside.json",
            "van/tac-pham/danh-gia/thi-ca/../../../../outside.json",
            str(self.root / "outside.json"),
            "tac-gia/record.json",
            "van/tac-pham/danh-gia/thi-ca/missing.json",
            r"danh-gia-tac-pham\record.json",
        )
        for value in invalid:
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    resolve_detail_path(value, "van/tac-pham/danh-gia", self.root, self.data)

    def test_rejects_symlink_that_escapes_expected_catalogue(self):
        outside = self.root / "outside.json"
        outside.write_text("{}", encoding="utf-8")
        link = self.work / "linked.json"
        try:
            link.symlink_to(outside)
        except (OSError, NotImplementedError):
            self.skipTest("Symlinks are unavailable in this environment")
        with self.assertRaises(ValueError):
            resolve_detail_path("van/tac-pham/danh-gia/thi-ca/linked.json", "van/tac-pham/danh-gia", self.root, self.data)


if __name__ == "__main__":
    unittest.main()
