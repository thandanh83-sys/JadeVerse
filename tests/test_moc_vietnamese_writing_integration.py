import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import MocLocalAgent


class VietnameseWritingIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.agent = MocLocalAgent(Path(self.temporary.name) / "moc.sqlite3")

    def tearDown(self):
        self.agent.close()
        self.temporary.cleanup()

    def test_local_agent_exposes_writing_profile(self):
        profile = self.agent.vietnamese_writing_profile()
        self.assertEqual(profile["canonical_unicode_form"], "NFC")
        self.assertEqual(profile["text_encoding"], "UTF-8")
        self.assertEqual(profile["alphabet_count"], 29)
        self.assertFalse(profile["auto_correct_spelling"])

    def test_local_agent_inspects_and_normalizes_display_text(self):
        report = self.agent.inspect_vietnamese_text("Tie\u0302\u0301ng Vie\u0323\u0302t")
        self.assertTrue(report["safe_to_publish"])
        self.assertEqual(report["normalized_text"], "Tiếng Việt")
        self.assertTrue(report["utf8_round_trip"])

    def test_local_agent_blocks_suspected_corrupt_output(self):
        report = self.agent.prepare_vietnamese_output("Tiáº¿ng Viá»‡t")
        self.assertTrue(report["blocked"])
        self.assertIn("kiểm tra lại nguồn", report["output_text"])
        self.assertNotIn("Tiáº¿ng", report["output_text"])

    def test_local_agent_exposes_eight_orthography_lessons(self):
        lessons = self.agent.vietnamese_writing_lessons()
        self.assertEqual(len(lessons), 8)
        lesson = self.agent.vietnamese_writing_lesson("six-tones-and-diacritics")
        self.assertIn("sáu thanh", " ".join(lesson["rules"]).lower())

    def test_self_model_reports_vietnamese_writing_capability(self):
        report = self.agent.self_model_report()
        self.assertIn("vietnamese_writing_profile", report)
        self.assertEqual(
            report["vietnamese_writing_profile"]["canonical_unicode_form"], "NFC"
        )


if __name__ == "__main__":
    unittest.main()
