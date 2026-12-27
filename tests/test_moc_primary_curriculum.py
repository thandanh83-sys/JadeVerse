import unittest

from moc.agent.primary_curriculum import (
    GRADE_IDS,
    SUBJECT_BY_ID,
    SUBJECTS,
    UNITS,
    PrimaryCurriculumEngine,
)


class PrimaryCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = PrimaryCurriculumEngine()

    def test_curriculum_covers_all_five_primary_grades(self):
        profile = self.engine.profile()
        self.assertEqual(profile["grade_count"], 5)
        self.assertEqual(tuple(item["grade"] for item in self.engine.grades()), GRADE_IDS)
        self.assertEqual(profile["unit_count"], 45)

    def test_every_grade_has_a_unit_for_each_required_subject(self):
        for grade in GRADE_IDS:
            required = {
                subject["id"]
                for subject in self.engine.subjects(grade)
                if subject["status"] in {"required", "required_with_school_language_rule"}
            }
            available = {unit["subject"] for unit in self.engine.units(grade=grade)}
            self.assertEqual(available, required, f"grade {grade}")

    def test_every_unit_has_learning_topics_outcomes_and_assessment(self):
        self.assertEqual(len(UNITS), 45)
        self.assertEqual(len({unit["id"] for unit in UNITS}), 45)
        for unit in UNITS:
            with self.subTest(unit=unit["id"]):
                self.assertTrue(unit["topics"])
                self.assertTrue(unit["learning_outcomes"])
                self.assertTrue(unit["example"])
                self.assertTrue(unit["check_question"])
                self.assertTrue(unit["accepted_answers"])
                self.assertTrue(unit["explanation"])

    def test_grade_and_subject_filters_compose(self):
        units = self.engine.units(grade=5, subject="mathematics")
        self.assertEqual([unit["id"] for unit in units], ["g5-mathematics"])
        self.assertEqual(self.engine.subjects(grade=3)[0]["grades"], [1, 2, 3, 4, 5])

    def test_subject_catalogue_includes_required_and_optional_language(self):
        self.assertEqual(SUBJECT_BY_ID["ethnic_language_elective"]["status"], "elective")
        self.assertEqual(SUBJECT_BY_ID["foreign_language_1"]["status"], "required_with_school_language_rule")
        self.assertIn("delivery_rule", SUBJECT_BY_ID["foreign_language_1"])

    def test_answer_check_is_normalized_and_does_not_claim_mastery(self):
        result = self.engine.check("g1-tnxh", " NƯỚC! ")
        self.assertTrue(result["correct"])
        self.assertFalse(result["stored_raw_attempt"])
        self.assertFalse(result["mastery_established"])
        self.assertFalse(result["grade_advanced"])
        wrong = self.engine.check("g1-tnxh", "lửa")
        self.assertFalse(wrong["correct"])
        self.assertFalse(wrong["grade_advanced"])

    def test_unknown_grade_subject_and_unit_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "GRADE_UNKNOWN"):
            self.engine.units(grade=6)
        with self.assertRaisesRegex(ValueError, "SUBJECT_UNKNOWN"):
            self.engine.units(subject="unknown")
        with self.assertRaisesRegex(ValueError, "UNIT_UNKNOWN"):
            self.engine.unit("unknown")

    def test_profile_marks_curriculum_text_only_and_non_diagnostic(self):
        profile = self.engine.profile()
        self.assertEqual(profile["modality"], "text_only")
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["physical_execution"])
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_grade_promotion"])
        self.assertFalse(profile["diagnostic_use"])
        self.assertFalse(profile["literary_evidence_lane"])
        self.assertIn("chưa phải toàn bộ tiết dạy", profile["completeness_note"])

    def test_returned_units_cannot_mutate_catalogue(self):
        unit = self.engine.unit("g1-vietnamese")
        unit["topics"].append("untrusted mutation")
        self.assertNotIn("untrusted mutation", self.engine.unit("g1-vietnamese")["topics"])

    def test_language_rules_do_not_assume_one_language_for_every_school(self):
        rule = SUBJECT_BY_ID["foreign_language_1"]["delivery_rule"]
        self.assertIn("Tiếng Anh", rule)
        self.assertIn("ngoại ngữ khác", rule)


if __name__ == "__main__":
    unittest.main()
