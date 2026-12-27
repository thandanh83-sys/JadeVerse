import unittest

from moc.agent.lower_secondary_curriculum import (
    GRADE_IDS,
    GRADE_PERIODS,
    SUBJECT_BY_ID,
    SUBJECTS,
    UNITS,
    LowerSecondaryCurriculumEngine,
)


class LowerSecondaryCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = LowerSecondaryCurriculumEngine()

    def test_curriculum_covers_four_lower_secondary_grades(self):
        profile = self.engine.profile()
        self.assertEqual(profile["grade_count"], 4)
        self.assertEqual(tuple(item["grade"] for item in self.engine.grades()), GRADE_IDS)
        self.assertEqual(profile["unit_count"], 48)

    def test_every_grade_has_all_twelve_required_subject_units(self):
        required = {
            subject["id"] for subject in SUBJECTS if subject["status"] == "required"
        }
        self.assertEqual(len(required), 12)
        for grade in GRADE_IDS:
            actual = {unit["subject"] for unit in self.engine.units(grade=grade)}
            self.assertEqual(actual, required, f"grade {grade}")

    def test_every_unit_has_topics_outcomes_examples_and_assessment(self):
        self.assertEqual(len(UNITS), 48)
        self.assertEqual(len({unit["id"] for unit in UNITS}), 48)
        for unit in UNITS:
            with self.subTest(unit=unit["id"]):
                self.assertTrue(unit["topics"])
                self.assertTrue(unit["learning_outcomes"])
                self.assertTrue(unit["example"])
                self.assertTrue(unit["check_question"])
                self.assertTrue(unit["accepted_answers"])
                self.assertTrue(unit["explanation"])

    def test_grade_and_subject_filters_compose(self):
        units = self.engine.units(grade=9, subject="mathematics")
        self.assertEqual([unit["id"] for unit in units], ["g9-mathematics"])
        self.assertEqual(len(self.engine.units(grade=7)), 12)

    def test_elective_languages_are_not_marked_as_required(self):
        self.assertEqual(SUBJECT_BY_ID["foreign_language_2"]["status"], "elective")
        self.assertEqual(SUBJECT_BY_ID["ethnic_language_elective"]["status"], "elective")
        self.assertEqual(len(self.engine.subjects(grade=6, include_electives=False)), 12)
        self.assertEqual(len(self.engine.subjects(grade=6)), 14)
        self.assertIn("có thể tự chọn", SUBJECT_BY_ID["foreign_language_2"]["delivery_rule"])

    def test_local_education_requires_real_local_sources(self):
        rule = SUBJECT_BY_ID["local_education"]["locality_rule"]
        self.assertIn("không tự bịa", rule)
        self.assertIn("local_content_policy", self.engine.profile())

    def test_official_annual_period_totals_are_consistent(self):
        self.assertEqual(GRADE_PERIODS[6]["total"], 1015)
        self.assertEqual(GRADE_PERIODS[7]["total"], 1015)
        self.assertEqual(GRADE_PERIODS[8]["total"], 1032)
        self.assertEqual(GRADE_PERIODS[9]["total"], 1032)
        for grade, schedule in GRADE_PERIODS.items():
            self.assertEqual(sum(value for key, value in schedule.items() if key != "total"), schedule["total"])

    def test_answer_check_is_normalized_and_does_not_claim_mastery(self):
        result = self.engine.check("g6-mathematics", " 2. ")
        self.assertTrue(result["correct"])
        self.assertFalse(result["stored_raw_attempt"])
        self.assertFalse(result["mastery_established"])
        self.assertFalse(result["grade_advanced"])
        wrong = self.engine.check("g6-mathematics", "3")
        self.assertFalse(wrong["correct"])
        self.assertFalse(wrong["grade_advanced"])

    def test_unknown_grade_subject_and_unit_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "GRADE_UNKNOWN"):
            self.engine.units(grade=10)
        with self.assertRaisesRegex(ValueError, "SUBJECT_UNKNOWN"):
            self.engine.units(subject="unknown")
        with self.assertRaisesRegex(ValueError, "UNIT_UNKNOWN"):
            self.engine.unit("unknown")

    def test_profile_marks_text_only_and_no_automatic_progression(self):
        profile = self.engine.profile()
        self.assertEqual(profile["modality"], "text_only")
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["physical_execution"])
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_grade_promotion"])
        self.assertFalse(profile["diagnostic_use"])
        self.assertFalse(profile["literary_evidence_lane"])
        self.assertIn("chưa phải toàn bộ tiết dạy", profile["completeness_note"])

    def test_returned_subjects_and_units_cannot_mutate_catalogue(self):
        subject = self.engine.subjects(grade=6)[0]
        subject["strands"].append("untrusted mutation")
        self.assertNotIn("untrusted mutation", self.engine.subjects(grade=6)[0]["strands"])
        unit = self.engine.unit("g6-literature")
        unit["topics"].append("untrusted mutation")
        self.assertNotIn("untrusted mutation", self.engine.unit("g6-literature")["topics"])


if __name__ == "__main__":
    unittest.main()
