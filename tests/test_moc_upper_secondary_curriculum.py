import unittest

from moc.agent.upper_secondary_curriculum import (
    ANNUAL_PERIODS,
    GRADE_IDS,
    REQUIRED_SUBJECT_IDS,
    SELECTABLE_SUBJECT_IDS,
    OPTIONAL_SUBJECT_IDS,
    SPECIAL_STUDY_SUBJECT_IDS,
    SUBJECTS,
    SYLLABI,
    UpperSecondaryCurriculumEngine,
)


class UpperSecondaryCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = UpperSecondaryCurriculumEngine()

    def test_profile_covers_three_grades_and_51_curriculum_units(self):
        profile = self.engine.profile()
        self.assertEqual(profile["grade_count"], 3)
        self.assertEqual(tuple(row["grade"] for row in self.engine.grades()), GRADE_IDS)
        self.assertEqual(profile["unit_count"], 51)
        self.assertEqual(profile["units_by_grade"], {10: 17, 11: 17, 12: 17})

    def test_subject_structure_matches_required_selected_and_optional_groups(self):
        self.assertEqual(len(REQUIRED_SUBJECT_IDS), 8)
        self.assertEqual(len(SELECTABLE_SUBJECT_IDS), 9)
        self.assertEqual(len(OPTIONAL_SUBJECT_IDS), 2)
        self.assertEqual(len(SUBJECTS), 19)
        self.assertEqual(len(self.engine.subjects(status="required")), 8)
        self.assertEqual(len(self.engine.subjects(status="selected")), 9)
        self.assertEqual(len(self.engine.subjects(status="optional")), 2)

    def test_each_core_and_selectable_subject_has_one_unit_for_each_grade(self):
        expected = set(REQUIRED_SUBJECT_IDS) | set(SELECTABLE_SUBJECT_IDS)
        self.assertEqual(set(SYLLABI), expected)
        for grade in GRADE_IDS:
            actual = {unit["subject"] for unit in self.engine.units(grade=grade)}
            self.assertEqual(actual, expected)

    def test_every_grade_subject_unit_has_topics_outcomes_and_task(self):
        units = self.engine.units()
        self.assertEqual(len(units), 51)
        self.assertEqual(len({unit["id"] for unit in units}), 51)
        for unit in units:
            with self.subTest(unit=unit["id"]):
                self.assertTrue(unit["topics"])
                self.assertTrue(unit["learning_outcomes"])
                self.assertTrue(unit["task"])
                self.assertEqual(unit["assessment_policy"],
                                 "open_ended_human_review_required_no_automatic_scoring")

    def test_grade_and_subject_filters_compose(self):
        units = self.engine.units(grade=12, subject="mathematics")
        self.assertEqual([unit["id"] for unit in units], ["g12-mathematics"])
        self.assertEqual(len(self.engine.units(grade=10)), 17)

    def test_individual_unit_lookup_returns_course_and_status_metadata(self):
        unit = self.engine.unit("g11-physics")
        self.assertEqual(unit["grade"], 11)
        self.assertEqual(unit["subject"], "physics")
        self.assertEqual(unit["subject_status"], "selected")
        self.assertTrue(unit["topics"])

    def test_valid_study_plan_requires_four_selected_subjects_and_three_clusters(self):
        result = self.engine.validate_study_plan(
            ["physics", "chemistry", "mathematics", "informatics"],
            ["literature", "mathematics", "physics"],
        )
        self.assertTrue(result["valid"])
        self.assertEqual(result["special_study_periods_per_year"], 105)
        self.assertTrue(result["manual_school_confirmation_required"])

    def test_study_plan_rejects_wrong_counts_duplicates_and_unavailable_subjects(self):
        too_few = self.engine.validate_study_plan(
            ["physics", "chemistry"], ["literature", "mathematics", "physics"]
        )
        self.assertFalse(too_few["valid"])
        self.assertIn("MOC_UPPER_SECONDARY_SELECT_EXACTLY_FOUR_DISTINCT_SUBJECTS",
                      too_few["errors"])
        duplicate = self.engine.validate_study_plan(
            ["physics", "physics", "chemistry", "biology"],
            ["literature", "mathematics", "physics"],
        )
        self.assertFalse(duplicate["valid"])
        unavailable = self.engine.validate_study_plan(
            ["physics", "chemistry", "biology", "unknown"],
            ["literature", "mathematics", "physics"],
        )
        self.assertFalse(unavailable["valid"])
        self.assertIn("MOC_UPPER_SECONDARY_SELECTED_SUBJECT_NOT_ALLOWED",
                      unavailable["errors"])

    def test_special_study_clusters_must_be_three_distinct_eligible_subjects(self):
        duplicate = self.engine.validate_study_plan(
            ["physics", "chemistry", "biology", "informatics"],
            ["literature", "literature", "physics"],
        )
        self.assertFalse(duplicate["valid"])
        not_eligible = self.engine.validate_study_plan(
            ["physics", "chemistry", "biology", "informatics"],
            ["foreign_language_1", "literature", "physics"],
        )
        self.assertFalse(not_eligible["valid"])

    def test_annual_period_calculation_is_consistent_with_four_selected_subjects(self):
        compulsory = sum(ANNUAL_PERIODS[key] for key in (
            "literature", "mathematics", "foreign_language_1", "history",
            "physical_education", "national_defense", "experiential_career",
            "local_education",
        ))
        total = compulsory + 4 * ANNUAL_PERIODS["each_selected_subject"] \
            + ANNUAL_PERIODS["three_special_study_clusters"]
        self.assertEqual(compulsory, 612)
        self.assertEqual(total, 997)
        self.assertEqual(total,
                         ANNUAL_PERIODS["mandatory_plus_four_selected_plus_special_study_total"])

    def test_optional_languages_are_not_marked_as_mandatory_or_selectable(self):
        for subject_id in OPTIONAL_SUBJECT_IDS:
            row = next(subject for subject in SUBJECTS if subject["id"] == subject_id)
            self.assertEqual(row["status"], "optional")
            self.assertNotIn(subject_id, REQUIRED_SUBJECT_IDS)
            self.assertNotIn(subject_id, SELECTABLE_SUBJECT_IDS)

    def test_text_only_non_diagnostic_and_safety_boundaries(self):
        profile = self.engine.profile()
        self.assertEqual(profile["modality"], "text_only")
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["physical_execution"])
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_grade_promotion"])
        self.assertFalse(profile["diagnostic_use"])
        self.assertFalse(profile["literary_evidence_lane"])
        self.assertIn("no_weapons_or_tactical_instruction",
                      profile["defense_content_safety"])
        defense = next(row for row in SUBJECTS if row["id"] == "national_defense")
        self.assertIn("không có hướng dẫn vũ khí", defense["safety_note"])

    def test_local_education_requires_authoritative_local_material(self):
        local = next(row for row in SUBJECTS if row["id"] == "local_education")
        self.assertIn("không tự suy đoán", local["locality_rule"])
        self.assertIn("không phải toàn bộ từng tiết học",
                      self.engine.profile()["completeness_note"])

    def test_unknown_grade_subject_and_unit_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "GRADE_UNKNOWN"):
            self.engine.units(grade=9)
        with self.assertRaisesRegex(ValueError, "SUBJECT_UNKNOWN"):
            self.engine.units(subject="unknown")
        with self.assertRaisesRegex(ValueError, "UNIT_UNKNOWN"):
            self.engine.unit("unknown")

    def test_subject_and_unit_results_are_defensive_copies(self):
        subject = self.engine.subjects(status="required")[0]
        subject["strands"].append("mutation")
        self.assertNotIn("mutation", self.engine.subjects(status="required")[0]["strands"])
        unit = self.engine.unit("g10-literature")
        unit["topics"].append("mutation")
        self.assertNotIn("mutation", self.engine.unit("g10-literature")["topics"])


if __name__ == "__main__":
    unittest.main()
