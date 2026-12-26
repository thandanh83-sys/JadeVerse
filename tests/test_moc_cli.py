"""Command-line contract tests for non-interactive Mộc audit commands."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


class MocAuditCliTests(unittest.TestCase):
    def _run_audit(self, flag: str):
        with tempfile.TemporaryDirectory(prefix="moc-audit-cli-") as directory:
            database = Path(directory) / "audit.sqlite3"
            result = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "moc.agent",
                    "--db",
                    str(database),
                    flag,
                ],
                cwd=REPOSITORY_ROOT,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("Mộc Local Agent — nhập câu hỏi", result.stdout)
        return result, json.loads(result.stdout)

    def test_graph_audit_is_machine_readable_and_non_interactive(self):
        result, report = self._run_audit("--graph-audit")
        self.assertTrue(report["ok"])
        self.assertEqual(report["violation_count"], 0)
        self.assertEqual(report["node_count"], 0)
        self.assertEqual(result.stderr, "")

    def test_feedback_audit_is_machine_readable_and_non_interactive(self):
        result, report = self._run_audit("--feedback-audit")
        self.assertTrue(report["ok"])
        self.assertEqual(report["audit_entries"], 0)
        self.assertEqual(report["record_targets"], 0)
        self.assertEqual(report["orphan_targets"], 0)
        self.assertEqual(result.stderr, "")


if __name__ == "__main__":
    unittest.main()
