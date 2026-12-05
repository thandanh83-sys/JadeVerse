#!/usr/bin/env python3
"""Regression tests for data-map and teacher-data tooling edge cases."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from tools import build_data_map
from runtime.model import teacher_data_pipeline


class DataMapToolingTests(unittest.TestCase):
    def test_author_row_without_id_is_skipped_without_crashing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            data.mkdir()
            (data / "data-tac-gia.json").write_text(
                json.dumps([{"title": "Chân Dung Tác Giả: Thiếu ID"}], ensure_ascii=False),
                encoding="utf-8",
            )
            output = data / "manifests" / "system-map.json"
            with (
                patch.object(build_data_map, "ROOT", root),
                patch.object(build_data_map, "DATA", data),
                patch.object(build_data_map, "OUTPUT", output),
            ):
                result = build_data_map.build_map()
            self.assertEqual(result["records"], [])
            self.assertEqual(result["summary"]["fileCount"], 1)


class TeacherDataPipelineTests(unittest.TestCase):
    def _write_jsonl(self, path: Path, rows: list[dict]) -> None:
        path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )

    def test_summary_tolerates_non_object_provenance(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "samples.jsonl"
            self._write_jsonl(path, [{
                "id": "sample-1",
                "review_status": "pending",
                "provenance": "not-an-object",
            }])
            summary = teacher_data_pipeline.dataset_summary(path)
            self.assertEqual(summary["teacher_counts"], {"unknown": 1})
            self.assertEqual(summary["pending_ids"], ["sample-1"])

    def test_review_rejects_duplicate_sample_ids(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "samples.jsonl"
            row = {"id": "sample-1", "review_status": "pending"}
            self._write_jsonl(path, [row, row])
            with self.assertRaisesRegex(ValueError, "duplicate sample id"):
                teacher_data_pipeline.review_dataset(path, {"sample-1"}, "approved", "reviewer")
            self.assertEqual(len(path.read_text(encoding="utf-8").splitlines()), 2)

    def test_review_rejects_non_string_ids_without_type_error(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "samples.jsonl"
            self._write_jsonl(path, [{"id": ["sample-1"], "review_status": "pending"}])
            with self.assertRaisesRegex(ValueError, "sample id must be a non-empty string"):
                teacher_data_pipeline.review_dataset(path, {"sample-1"}, "approved", "reviewer")

    def test_review_removes_temporary_file_when_atomic_replace_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "samples.jsonl"
            self._write_jsonl(path, [{"id": "sample-1", "review_status": "pending"}])
            with patch.object(Path, "replace", side_effect=OSError("simulated replace failure")):
                with self.assertRaisesRegex(OSError, "simulated replace failure"):
                    teacher_data_pipeline.review_dataset(path, {"sample-1"}, "approved", "reviewer")
            self.assertEqual(list(Path(directory).glob("*.tmp")), [])
            self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["review_status"], "pending")


if __name__ == "__main__":
    unittest.main()
