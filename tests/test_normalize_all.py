#!/usr/bin/env python3
"""Regression tests for the recursive detail-file discovery used by normalize_all."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from normalize_all import discover_detail_files  # noqa: E402


class DiscoverDetailFilesTests(unittest.TestCase):
    def test_finds_nested_active_work_records(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            files = (
                root / "thi-ca" / "tho-luc-bat.json",
                root / "van-xuoi" / "truyen-ngan" / "record.json",
                root / "top-level.json",
            )
            for path in files:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("{}", encoding="utf-8")

            self.assertEqual(discover_detail_files(root), sorted(files))

    def test_excludes_review_and_classification_archives_recursively(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            active = root / "thi-ca" / "active.json"
            excluded = (
                root / "cho-xac-minh" / "pending.json",
                root / "phan-loai" / "draft.json",
                root / "thi-ca" / "cho-xac-minh" / "nested-pending.json",
            )
            for path in (active, *excluded):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("{}", encoding="utf-8")

            self.assertEqual(discover_detail_files(root), [active])

    def test_skips_symlinked_detail_files(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            outside = root.parent / (root.name + "-outside.json")
            outside.write_text("{}", encoding="utf-8")
            link = root / "linked.json"
            try:
                link.symlink_to(outside)
            except (OSError, NotImplementedError):
                self.skipTest("File symlinks are unavailable")
            self.assertEqual(discover_detail_files(root), [])
            outside.unlink(missing_ok=True)

    def test_missing_directory_returns_empty_list(self):
        with tempfile.TemporaryDirectory() as temporary:
            missing = Path(temporary) / "missing"
            self.assertEqual(discover_detail_files(missing), [])


if __name__ == "__main__":
    unittest.main()
