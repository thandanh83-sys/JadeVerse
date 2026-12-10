from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

MODEL_DIR = Path(__file__).resolve().parents[2] / "moc" / "native" / "om0" / "model"
sys.path.insert(0, str(MODEL_DIR))

from om0_model import ByteTokenizer
from om0_training import _read_teacher_jsonl_documents


def approved_row(**overrides):
    row = {
        "id": "sample-001",
        "prompt": "Phân tích hình ảnh mùa xuân.",
        "response": "Hình ảnh mùa xuân gợi mở sự sinh thành.",
        "review_status": "approved",
        "reviewed_by": "human-reviewer",
        "reviewed_at": "2026-12-07T04:00:00+00:00",
        "provenance": {
            "source_kind": "openmind-native-checkpoint",
            "provider": "openmind-native",
            "teacher_id": "openmind-om0",
            "model_tag": "openmind-om0",
            "checkpoint_sha256": "a" * 64,
        },
    }
    row.update(overrides)
    return row


class TeacherDataValidationTests(unittest.TestCase):
    def read_rows(self, rows):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "teacher.jsonl"
            path.write_text(
                "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                encoding="utf-8",
            )
            return _read_teacher_jsonl_documents(path, ByteTokenizer())

    def test_approved_teacher_row_requires_review_timestamp(self):
        row = approved_row()
        row.pop("reviewed_at")
        with self.assertRaisesRegex(ValueError, "reviewed_at"):
            self.read_rows([row])

    def test_approved_teacher_row_requires_timezone_aware_iso_timestamp(self):
        row = approved_row(reviewed_at="2026-12-07T04:00:00")
        with self.assertRaisesRegex(ValueError, "timezone"):
            self.read_rows([row])

    def test_approved_teacher_row_with_auditable_review_metadata_is_accepted(self):
        documents = self.read_rows([approved_row()])
        self.assertEqual(len(documents), 1)
        self.assertGreater(len(documents[0]), 0)

    def test_pending_and_rejected_rows_are_not_used_for_training(self):
        pending = approved_row(review_status="pending", reviewed_by=None, reviewed_at=None)
        rejected = approved_row(review_status="rejected", reviewed_by=None, reviewed_at=None)
        self.assertEqual(self.read_rows([pending, rejected]), [])


if __name__ == "__main__":
    unittest.main()
