#!/usr/bin/env python3
"""Regression tests for split-tool protection against reusing another record's detail path."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import split_authors  # noqa: E402
import split_works  # noqa: E402


class SplitPathOwnershipTests(unittest.TestCase):
    def test_work_splitter_uses_category_scoped_id_paths_and_ignores_legacy_destination(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            detail_dir = data / "van" / "tac-pham" / "danh-gia" / "thi-ca"
            detail_dir.mkdir(parents=True)
            work_a = detail_dir / "work-a.json"
            work_b = detail_dir / "work-b.json"
            original_a = {"id": "work-a", "title": "Tác phẩm A"}
            original_b = {"id": "work-b", "title": "Tác phẩm B"}
            work_a.write_text(json.dumps(original_a), encoding="utf-8")
            work_b.write_text(json.dumps(original_b), encoding="utf-8")
            index_path = data / "van" / "tac-pham" / "danh-gia" / "danh-muc.json"
            original_index = [
                {"id": "work-a", "title": "Tác phẩm A", "file": "van/tac-pham/danh-gia/thi-ca/work-a.json", "loai_hinh": "thi-ca"},
                {"id": "work-b", "title": "Tác phẩm B", "file": "van/tac-pham/danh-gia/thi-ca/work-b.json", "loai_hinh": "thi-ca"},
            ]
            index_path.write_text(json.dumps(original_index), encoding="utf-8")
            master_path = data / "data-tac-pham-master.json"
            master_path.write_text(json.dumps([{
                "id": "work-b",
                "title": "Tác phẩm B cập nhật",
                "file": "van/tac-pham/danh-gia/thi-ca/work-a.json", "loai_hinh": "thi-ca",
                "author": "Tác giả B",
                "desc": "Mô tả.",
                "loai_hinh": "thi-ca",
                "the_loai": ["Thơ"],
            }]), encoding="utf-8")

            old = (split_works.ROOT, split_works.DATA, split_works.MASTER_FILE, split_works.INDEX_FILE)
            split_works.ROOT, split_works.DATA = root, data
            split_works.MASTER_FILE, split_works.INDEX_FILE = master_path, index_path
            try:
                self.assertEqual(split_works.main(), 0)
                self.assertEqual(json.loads(work_a.read_text(encoding="utf-8")), original_a)
                updated_b = json.loads(work_b.read_text(encoding="utf-8"))
                self.assertEqual(updated_b["title"], "Tác phẩm B cập nhật")
                updated_index = json.loads(index_path.read_text(encoding="utf-8"))
                self.assertEqual(updated_index[1]["file"], "van/tac-pham/danh-gia/thi-ca/work-b.json")
            finally:
                split_works.ROOT, split_works.DATA, split_works.MASTER_FILE, split_works.INDEX_FILE = old

    def test_work_splitter_rejects_symlinked_detail_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            outside = root / "outside"
            outside.mkdir()
            data.mkdir()
            category_parent = data / "van" / "tac-pham" / "danh-gia"
            category_parent.mkdir(parents=True)
            try:
                (category_parent / "thi-ca").symlink_to(outside, target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("Directory symlinks are unavailable")
            index_path = data / "van" / "tac-pham" / "danh-gia" / "danh-muc.json"
            index_path.write_text("[]", encoding="utf-8")
            master_path = data / "data-tac-pham-master.json"
            master_path.write_text(json.dumps([{
                "id": "work-symlink",
                "title": "Tác phẩm symlink",
                "file": "van/tac-pham/danh-gia/thi-ca/work-symlink.json",
                "author": "Tác giả",
                "desc": "Mô tả.",
                "loai_hinh": "Thơ",
                "the_loai": ["Thơ"],
            }]), encoding="utf-8")
            old = (split_works.ROOT, split_works.DATA, split_works.MASTER_FILE, split_works.INDEX_FILE)
            split_works.ROOT, split_works.DATA = root, data
            split_works.MASTER_FILE, split_works.INDEX_FILE = master_path, index_path
            try:
                with self.assertRaises(SystemExit):
                    split_works.main()
                self.assertFalse((outside / "escape.json").exists())
            finally:
                split_works.ROOT, split_works.DATA, split_works.MASTER_FILE, split_works.INDEX_FILE = old

    def test_author_splitter_rejects_symlinked_detail_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            outside = root / "outside"
            outside.mkdir()
            data.mkdir()
            try:
                (data / "van" / "tac-gia").symlink_to(outside, target_is_directory=True)
            except (OSError, NotImplementedError):
                self.skipTest("Directory symlinks are unavailable")
            index_path = data / "van" / "tac-gia" / "danh-muc.json"
            index_path.write_text("[]", encoding="utf-8")
            master_path = data / "van" / "tac-gia" / "data-tac-gia-master.json"
            master_path.write_text(json.dumps([{
                "id": "author-symlink",
                "title": "Tác giả symlink",
                "nationality": "Việt Nam",
                "bio": "Tiểu sử."
            }]), encoding="utf-8")
            old = (split_authors.ROOT, split_authors.DATA, split_authors.MASTER_FILE, split_authors.INDEX_FILE)
            split_authors.ROOT, split_authors.DATA = root, data
            split_authors.MASTER_FILE, split_authors.INDEX_FILE = master_path, index_path
            try:
                with self.assertRaises(SystemExit):
                    split_authors.main()
                self.assertFalse((outside / "tac-gia-author-symlink.json").exists())
            finally:
                split_authors.ROOT, split_authors.DATA, split_authors.MASTER_FILE, split_authors.INDEX_FILE = old

    def test_author_splitter_rejects_path_owned_by_author_not_in_master(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            detail_dir = data / "van" / "tac-gia"
            detail_dir.mkdir(parents=True)
            shared = detail_dir / "tac-gia-author-b.json"
            original_detail = {"id": "author-a", "title": "Tác giả A"}
            shared.write_text(json.dumps(original_detail), encoding="utf-8")
            index_path = data / "van" / "tac-gia" / "danh-muc.json"
            original_index = [
                {"id": "author-a", "title": "Tác giả A", "file": "./data/van/tac-gia/tac-gia-author-b.json"},
                {"id": "author-b", "title": "Tác giả B", "file": "van/tac-gia/tac-gia-author-b.json"},
            ]
            index_path.write_text(json.dumps(original_index), encoding="utf-8")
            master_path = data / "van" / "tac-gia" / "data-tac-gia-master.json"
            master_path.write_text(json.dumps([{
                "id": "author-b",
                "title": "Tác giả B cập nhật",
                "nationality": "Việt Nam",
                "bio": "Tiểu sử."
            }]), encoding="utf-8")

            old = (split_authors.ROOT, split_authors.DATA, split_authors.MASTER_FILE, split_authors.INDEX_FILE)
            split_authors.ROOT, split_authors.DATA = root, data
            split_authors.MASTER_FILE, split_authors.INDEX_FILE = master_path, index_path
            try:
                with self.assertRaises(SystemExit):
                    split_authors.main()
                self.assertEqual(json.loads(shared.read_text(encoding="utf-8")), original_detail)
                self.assertEqual(json.loads(index_path.read_text(encoding="utf-8")), original_index)
            finally:
                split_authors.ROOT, split_authors.DATA, split_authors.MASTER_FILE, split_authors.INDEX_FILE = old


if __name__ == "__main__":
    unittest.main()
