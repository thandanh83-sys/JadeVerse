from __future__ import annotations

import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

MODEL_DIR = Path(__file__).resolve().parents[2] / "moc" / "native" / "om0" / "model"
sys.path.insert(0, str(MODEL_DIR))

import om0_worker
from om0_model import ByteTokenizer


class WorkerProtocolTests(unittest.TestCase):
    def test_build_prompt_accepts_supported_roles_and_vietnamese(self) -> None:
        prompt = om0_worker.build_prompt([
            {"role": "system", "content": "Bạn là Mộc."},
            {"role": "user", "content": "Giải thích lực hấp dẫn."},
        ])
        self.assertIn("System: Bạn là Mộc.", prompt)
        self.assertIn("User: Giải thích lực hấp dẫn.", prompt)
        self.assertTrue(prompt.endswith("Assistant:"))

    def test_build_prompt_requires_a_user_message(self) -> None:
        with self.assertRaisesRegex(ValueError, "at least one user message"):
            om0_worker.build_prompt([
                {"role": "system", "content": "Chỉ có chỉ dẫn hệ thống."}
            ])

    def test_build_prompt_rejects_unsupported_roles(self) -> None:
        with self.assertRaisesRegex(ValueError, "unsupported role"):
            om0_worker.build_prompt([
                {"role": "tool", "content": "Không phải vai trò được phép."}
            ])

    def test_finish_reason_distinguishes_eos_from_token_limit(self) -> None:
        self.assertEqual(om0_worker._finish_reason([1, ByteTokenizer.EOS_ID]), "stop")
        self.assertEqual(om0_worker._finish_reason([1, 2, 3]), "length")

    def test_malformed_json_returns_protocol_error_and_worker_can_shutdown(self) -> None:
        stdin = io.StringIO(
            "{not-json}\n"
            "{\"id\":\"stop-1\",\"op\":\"shutdown\"}\n"
        )
        stdout = io.StringIO()
        with patch.object(om0_worker, "_choose_device", return_value="cpu"):
            with patch.object(om0_worker, "load_model", return_value=(None, {})):
                with patch.object(om0_worker.sys, "stdin", stdin):
                    with patch.object(om0_worker.sys, "stdout", stdout):
                        exit_code = om0_worker.run("unused-checkpoint.pt", "cpu")

        lines = [json.loads(line) for line in stdout.getvalue().splitlines()]
        self.assertEqual(exit_code, 0)
        self.assertEqual(lines[0]["type"], "ready")
        self.assertFalse(lines[0]["model_ready"])
        self.assertIsNone(lines[0]["context_window"])
        self.assertFalse(lines[1]["ok"])
        self.assertEqual(lines[1]["code"], "OM0_INFERENCE_FAILED")
        self.assertIsNone(lines[1]["id"])
        self.assertEqual(lines[2]["id"], "stop-1")
        self.assertTrue(lines[2]["shutdown"])


if __name__ == "__main__":
    unittest.main()
