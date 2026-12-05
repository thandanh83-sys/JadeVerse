#!/usr/bin/env python3
"""Regression tests for OM-0 corpus and checkpoint integrity."""
from __future__ import annotations

import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from runtime.model import om0_training
from runtime.model.om0_model import ByteTokenizer, torch


class OM0TrainingIntegrityTests(unittest.TestCase):
    def test_corpus_manifest_rejects_symlink_escape(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            corpus = root / "corpus"
            corpus.mkdir()
            external = root / "outside.txt"
            payload = b"outside corpus"
            external.write_bytes(payload)
            link = corpus / "leak.txt"
            try:
                link.symlink_to(external)
            except (OSError, NotImplementedError):
                self.skipTest("symlinks are not available on this platform")
            blob_sha = hashlib.sha1(
                b"blob " + str(len(payload)).encode("ascii") + b"\0" + payload
            ).hexdigest()
            manifest = {
                "schema_version": 1,
                "training_allowed": True,
                "provenance_reviewed": True,
                "rights_status": "approved",
                "privacy_reviewed": True,
                "privacy_review_status": "approved",
                "license": "documented permission",
                "permitted_uses": ["model-training"],
                "reviewed_by": "reviewer",
                "reviewed_at": "2026-12-05",
                "files": [{
                    "path": "leak.txt",
                    "size_bytes": len(payload),
                    "git_blob_sha1": blob_sha
                }]
            }
            (corpus / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "remain inside the corpus directory"):
                om0_training._validate_corpus_manifest(corpus)

    def test_teacher_loader_rejects_non_string_teacher_id(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "teacher.jsonl"
            row = {
                "review_status": "approved",
                "reviewed_by": "reviewer",
                "prompt": "prompt",
                "response": "response",
                "provenance": {
                    "source_kind": "openmind-native-checkpoint",
                    "teacher_id": [],
                    "provider": "openmind-native",
                    "model_tag": "native-model",
                    "checkpoint_sha256": "a" * 64
                }
            }
            path.write_text(json.dumps(row) + "\n", encoding="utf-8")
            with patch(
                "runtime.model.teacher_data_pipeline.load_teacher_registry",
                return_value={"teacher-1": {
                    "enabled": True,
                    "distillation_allowed": True,
                    "model_tag": "native-model"
                }}
            ):
                with self.assertRaisesRegex(ValueError, "non-empty teacher_id"):
                    om0_training._read_teacher_jsonl_documents(path, ByteTokenizer())

    @unittest.skipIf(torch is None, "PyTorch is not installed")
    def test_checkpoint_rejects_malformed_training_state(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad-checkpoint.pt"
            torch.save({
                "schema_version": om0_training.CHECKPOINT_SCHEMA_VERSION,
                "model_id": "openmind-om0",
                "tokenizer": om0_training.TOKENIZER_VERSION,
                "model_config": {},
                "state_dict": {},
                "training": []
            }, path)
            with self.assertRaisesRegex(ValueError, "training metadata"):
                om0_training._load_checkpoint_file(path, torch.device("cpu"))

    @unittest.skipIf(torch is None, "PyTorch is not installed")
    def test_atomic_checkpoint_write_preserves_previous_file_on_failure(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "checkpoint.pt"
            path.write_text("previous checkpoint", encoding="utf-8")
            with patch.object(om0_training.torch, "save", side_effect=OSError("simulated write failure")):
                with self.assertRaisesRegex(OSError, "simulated write failure"):
                    om0_training._atomic_torch_save({"state": {}}, path)
            self.assertEqual(path.read_text(encoding="utf-8"), "previous checkpoint")
            self.assertEqual(list(Path(directory).glob("*.tmp")), [])


if __name__ == "__main__":
    unittest.main()
