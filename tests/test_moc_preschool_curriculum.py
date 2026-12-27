import unittest

from moc.agent.preschool_curriculum import (
    AREA_IDS,
    LESSONS,
    STAGE_IDS,
    PreschoolCurriculumEngine,
)


class PreschoolCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = PreschoolCurriculumEngine()

    def test_curriculum_covers_six_stages_and_six_areas(self):
        profile = self.engine.profile()
        self.assertEqual(profile["stage_count"], 6)
        self.assertEqual(profile["area_count"], 6)
        self.assertEqual(len(self.engine.stages()), 6)
        self.assertEqual(tuple(stage["id"] for stage in self.engine.stages()), STAGE_IDS)
        self.assertEqual(tuple(area["id"] for area in self.engine.areas()), AREA_IDS)

    def test_every_stage_has_a_lesson_for_every_development_area(self):
        self.assertEqual(len(LESSONS), 36)
        self.assertEqual(len({lesson["id"] for lesson in LESSONS}), 36)
        for stage in STAGE_IDS:
            self.assertEqual(
                {lesson["area"] for lesson in self.engine.lessons(stage=stage)},
                set(AREA_IDS),
                stage,
            )

    def test_stage_and_area_filters_compose(self):
        lessons = self.engine.lessons(stage="preschool_5_6", area="language")
        self.assertEqual(len(lessons), 1)
        self.assertEqual(lessons[0]["id"], "age56-language")

    def test_lesson_has_objective_examples_and_practice_check(self):
        lesson = self.engine.lesson("age56-cognition")
        self.assertTrue(lesson["objective"])
        self.assertTrue(lesson["concepts"])
        self.assertTrue(lesson["examples"])
        self.assertTrue(lesson["practice"])
        self.assertTrue(lesson["question"])
        self.assertTrue(lesson["accepted_answers"])

    def test_answer_check_normalizes_case_and_punctuation_without_mastery_claim(self):
        result = self.engine.check("age56-cognition", "5.")
        self.assertTrue(result["correct"])
        self.assertFalse(result["stored_raw_attempt"])
        self.assertFalse(result["mastery_established"])
        self.assertFalse(result["stage_advanced"])
        wrong = self.engine.check("age56-cognition", "4")
        self.assertFalse(wrong["correct"])
        self.assertFalse(wrong["stage_advanced"])

    def test_unknown_stage_area_and_lesson_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "STAGE_UNKNOWN"):
            self.engine.lessons(stage="school")
        with self.assertRaisesRegex(ValueError, "AREA_UNKNOWN"):
            self.engine.lessons(area="sports")
        with self.assertRaisesRegex(ValueError, "LESSON_UNKNOWN"):
            self.engine.lesson("unknown")

    def test_profile_states_text_only_and_non_diagnostic_limits(self):
        profile = self.engine.profile()
        self.assertEqual(profile["modality"], "text_only")
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["physical_execution"])
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["diagnostic_use"])
        self.assertFalse(profile["literary_evidence_lane"])

    def test_returned_lesson_cannot_mutate_curriculum_catalogue(self):
        lesson = self.engine.lesson("babble-language")
        lesson["examples"].append("untrusted mutation")
        self.assertNotIn("untrusted mutation", self.engine.lesson("babble-language")["examples"])


if __name__ == "__main__":
    unittest.main()
