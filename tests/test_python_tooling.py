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

from tools import build_data_map, validate_data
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



    def test_data_map_handles_malformed_manifest_nodes_and_route_ids(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            manifests = data / "manifests"
            manifests.mkdir(parents=True)
            (data / "data-tac-gia.json").write_text("[]", encoding="utf-8")
            (data / "data-tac-pham.json").write_text("[]", encoding="utf-8")
            (data / "data-tu-dien-the-loai.json").write_text("[]", encoding="utf-8")
            (data / "data-the-loai.json").write_text("{}", encoding="utf-8")
            (manifests / "index.json").write_text(json.dumps({
                "nodes": None,
                "routing": {"bad-route": []}
            }), encoding="utf-8")
            output = manifests / "system-map.json"
            with (
                patch.object(build_data_map, "ROOT", root),
                patch.object(build_data_map, "DATA", data),
                patch.object(build_data_map, "OUTPUT", output),
            ):
                result = build_data_map.build_map()
            unresolved_types = {item["type"] for item in result["unresolvedReferences"]}
            self.assertIn("invalid-manifest-node-list", unresolved_types)
            self.assertIn("unresolved-route", unresolved_types)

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



class ValidateDataShapeTests(unittest.TestCase):
    def setUp(self):
        self.old_errors = validate_data.ERRORS
        self.old_warnings = validate_data.WARNINGS
        validate_data.ERRORS = []
        validate_data.WARNINGS = []

    def tearDown(self):
        validate_data.ERRORS = self.old_errors
        validate_data.WARNINGS = self.old_warnings

    def test_genre_validation_reports_unhashable_parent_and_links(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            data.mkdir(parents=True, exist_ok=True)
            (data / "data-tu-dien-the-loai.json").write_text(json.dumps([{
                "id": "genre-1",
                "name": "Thể loại thử",
                "description": "Mô tả",
                "parent": [],
                "related": [[]]
            }]), encoding="utf-8")
            with patch.object(validate_data, "ROOT", root), patch.object(validate_data, "DATA", data):
                validate_data.validate_genres({}, {}, {}, [{"id": []}, {"id": "theory-1"}])
            joined = "\n".join(validate_data.ERRORS)
            self.assertIn("unknown parent", joined)
            self.assertIn("dangling work link", joined)

    def test_manifest_validation_reports_malformed_nested_shapes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            manifests = data / "manifests"
            manifests.mkdir(parents=True)
            (manifests / "index.json").write_text(json.dumps({
                "nodes": [{"id": []}, "not-an-object"],
                "metadata": []
            }), encoding="utf-8")
            (manifests / "static-assets.json").write_text(
                json.dumps({"json_data": None}), encoding="utf-8"
            )
            with patch.object(validate_data, "ROOT", root), patch.object(validate_data, "DATA", data):
                validate_data.validate_manifests([], [], [], [])
            joined = "\n".join(validate_data.ERRORS)
            self.assertIn("invalid id", joined)
            self.assertIn("metadata must be an object", joined)
            self.assertIn("json_data must be an array", joined)

    def test_offline_manifest_rejects_path_traversal_and_invalid_hashes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            manifests = data / "manifests"
            manifests.mkdir(parents=True)
            (manifests / "data-version.json").write_text(json.dumps({
                "hashAlgorithm": "git-blob-sha1",
                "files": {"../outside.json": "0" * 40, "./data/record.json": "invalid"}
            }), encoding="utf-8")
            with patch.object(validate_data, "ROOT", root), patch.object(validate_data, "DATA", data):
                validate_data.validate_offline_versions()
            joined = "\n".join(validate_data.ERRORS)
            self.assertIn("escapes repository root", joined)
            self.assertIn("invalid git-blob SHA-1", joined)

    def test_auxiliary_validation_handles_malformed_nested_values(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / "data"
            data.mkdir(parents=True)
            (data / "contemplative-prompts.json").write_text(json.dumps({
                "dimension": {"questions": ["a", [], "c"]}
            }), encoding="utf-8")
            (data / "data-van-khi.json").write_text(json.dumps({
                "config": [], "advice": {}
            }), encoding="utf-8")
            (data / "data-danh-ngon.json").write_text(json.dumps([{
                "text": "Nội dung", "author": "Tác giả", "source": "Nguồn",
                "verificationStatus": []
            }]), encoding="utf-8")
            (data / "data-tac-pham.json").write_text(json.dumps([{"id": []}]), encoding="utf-8")
            archive = data / "tac-pham-chua-xac-minh"
            archive.mkdir()
            (archive / "bad.json").write_text(json.dumps({
                "id": [], "reviewStatus": [], "activeInCatalogue": False, "auditReason": "test"
            }), encoding="utf-8")
            with patch.object(validate_data, "ROOT", root), patch.object(validate_data, "DATA", data):
                validate_data.validate_auxiliary()
            joined = "\n".join(validate_data.ERRORS)
            self.assertIn("non-empty string questions", joined)
            self.assertIn("config and advice must be objects", joined)
            self.assertIn("unknown verificationStatus", joined)
            self.assertIn("invalid review status", joined)


if __name__ == "__main__":
    unittest.main()
