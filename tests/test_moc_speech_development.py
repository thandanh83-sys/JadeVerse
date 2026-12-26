import sqlite3
import unittest

from moc.agent.speech_development import SpeechDevelopmentEngine, STAGE_IDS


class SpeechDevelopmentEngineTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.engine = SpeechDevelopmentEngine(self.db)

    def tearDown(self):
        self.db.close()

    def test_starts_with_babble_and_one_identity(self):
        profile = self.engine.profile()
        self.assertEqual(profile["stage"], "babble")
        self.assertEqual(profile["identity"], "Mộc")
        self.assertEqual(profile["persona_count"], 1)
        self.assertFalse(profile["automatic_stage_promotion"])

    def test_first_lesson_contains_ba_and_me(self):
        lesson = self.engine.lesson()
        self.assertIn("ba", lesson["vocabulary"])
        self.assertIn("mẹ", lesson["vocabulary"])
        self.assertIn("ba mẹ", lesson["practice"])
        self.assertFalse(lesson["audio_perception"])

    def test_practice_checks_text_without_persisting_raw_attempt(self):
        self.assertTrue(self.engine.check_practice("ba mẹ", "BA MẸ")["correct"])
        self.assertFalse(self.engine.check_practice("ba mẹ", "ba ba")["correct"])
        self.assertFalse(self.engine.check_practice("ba mẹ", "ba mẹ")["stored_raw_attempt"])

    def test_stage_does_not_advance_without_human_approval(self):
        result = self.engine.advance_stage("first_words", reviewer="mentor", note="Đã kiểm tra")
        self.assertEqual(result["status"], "review_required")
        self.assertEqual(self.engine.profile()["stage"], "babble")

    def test_approved_progression_advances_exactly_one_stage(self):
        result = self.engine.advance_stage(
            "first_words", reviewer="mentor", note="Đã kiểm tra bài luyện.", approved=True
        )
        self.assertEqual(result["status"], "advanced")
        self.assertEqual(self.engine.profile()["stage"], "first_words")
        self.assertEqual(self.engine.audit()["approved_transitions"], 1)

    def test_cannot_skip_or_reverse_stages(self):
        with self.assertRaisesRegex(ValueError, "ONE_STEP"):
            self.engine.advance_stage(
                "two_word_phrases", reviewer="mentor", note="skip", approved=True
            )
        self.assertEqual(self.engine.profile()["stage"], STAGE_IDS[0])

    def test_review_requires_reviewer_and_note(self):
        with self.assertRaisesRegex(ValueError, "REVIEW_METADATA_REQUIRED"):
            self.engine.advance_stage("first_words", reviewer="", note="", approved=True)

    def test_profile_persists_between_engine_instances(self):
        self.engine.advance_stage(
            "first_words", reviewer="mentor", note="Reviewed", approved=True
        )
        second = SpeechDevelopmentEngine(self.db)
        self.assertEqual(second.profile()["stage"], "first_words")


if __name__ == "__main__":
    unittest.main()
