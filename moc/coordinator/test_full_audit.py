"""Offline regression tests for the full-repository audit inventory and batching."""
import tempfile
import unittest
from pathlib import Path

from .full_audit import inventory, make_batches


class FullAuditTests(unittest.TestCase):
    def test_inventory_excludes_report_directory_inside_repository(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "src").mkdir()
            (root / "reports" / "nested").mkdir(parents=True)
            (root / "src" / "app.py").write_text("print('ok')", encoding="utf-8")
            (root / "reports" / "SUMMARY.md").write_text("generated report", encoding="utf-8")
            (root / "reports" / "nested" / "batch-001.md").write_text("old report", encoding="utf-8")

            files, skipped = inventory(root, excluded_paths=(root / "reports",))

            self.assertEqual([path for path, _ in files], ["src/app.py"])
            self.assertEqual(skipped, [])

    def test_inventory_ignores_report_directory_outside_repository(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            root = base / "repo"
            reports = base / "reports"
            root.mkdir()
            reports.mkdir()
            (root / "README.md").write_text("repository", encoding="utf-8")
            (reports / "SUMMARY.md").write_text("external report", encoding="utf-8")

            files, _ = inventory(root, excluded_paths=(reports,))

            self.assertEqual([path for path, _ in files], ["README.md"])

    def test_batches_preserve_every_character_of_large_files(self):
        source = "0123456789" * 5000
        batches = make_batches([("large.py", source)], max_chars=10000)
        joined = "".join(
            block.split("\n", 2)[2].rsplit("\n", 1)[0]
            for batch in batches
            for block in batch
        )

        self.assertEqual(joined, source)
        self.assertGreater(len(batches), 1)
        self.assertIn("SEGMENT 1/", batches[0][0])


if __name__ == "__main__":
    unittest.main()
