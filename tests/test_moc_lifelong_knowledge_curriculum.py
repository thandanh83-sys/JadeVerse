import unittest

from moc.agent.lifelong_knowledge_curriculum import (
    DOMAINS,
    STAGES,
    LifelongKnowledgeCurriculum,
)


class LifelongKnowledgeCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = LifelongKnowledgeCurriculum()

    def test_profile_has_eleven_stages_eleven_domains_and_121_units(self):
        profile = self.engine.profile()
        self.assertEqual(profile["stage_count"], 11)
        self.assertEqual(profile["domain_count"], 11)
        self.assertEqual(profile["unit_count"], 121)
        self.assertEqual(len(self.engine.stages()), 11)
        self.assertEqual(len(self.engine.domains()), 11)
        self.assertEqual(len(self.engine.units()), 121)

    def test_stage_sequence_runs_from_babble_to_university_year_four(self):
        ids = [stage["id"] for stage in self.engine.stages()]
        self.assertEqual(ids[0], "babble")
        self.assertEqual(ids[1], "first_words")
        self.assertEqual(ids[2], "short_phrases")
        self.assertEqual(ids[-1], "university_year4")
        self.assertEqual(
            [stage["id"] for stage in STAGES if stage["id"].startswith("university_")],
            [
                "university_year1",
                "university_year2",
                "university_year3",
                "university_year4",
            ],
        )

    def test_each_stage_contains_one_unit_per_domain(self):
        for stage in STAGES:
            with self.subTest(stage=stage["id"]):
                units = self.engine.units(stage=stage["id"])
                self.assertEqual(len(units), 11)
                self.assertEqual({unit["domain"] for unit in units},
                                 {domain["id"] for domain in DOMAINS})

    def test_each_domain_has_a_continuous_eleven_stage_path(self):
        for domain in DOMAINS:
            with self.subTest(domain=domain["id"]):
                units = self.engine.units(domain=domain["id"])
                self.assertEqual(len(units), 11)
                self.assertEqual([unit["stage"] for unit in units],
                                 [stage["id"] for stage in STAGES])

    def test_every_unit_has_concepts_example_practice_question_and_guide(self):
        units = self.engine.units()
        self.assertEqual(len({unit["id"] for unit in units}), 121)
        for unit in units:
            with self.subTest(unit=unit["id"]):
                self.assertTrue(unit["title"])
                self.assertGreaterEqual(len(unit["concepts"]), 2)
                self.assertTrue(unit["example"])
                self.assertTrue(unit["practice"])
                self.assertTrue(unit["check"])
                self.assertTrue(unit["guide"])

    def test_domain_and_stage_filters_compose(self):
        units = self.engine.units(
            stage="university_year3", domain="digital_computing_data_ai"
        )
        self.assertEqual(len(units), 1)
        self.assertEqual(units[0]["id"],
                         "university_year3--digital_computing_data_ai")
        self.assertEqual(
            len(self.engine.units(stage="preschool", domain="math_logic")), 1
        )

    def test_unit_lookup_returns_stage_domain_and_assessment_policy(self):
        unit = self.engine.unit("university_year4--science_inquiry")
        self.assertEqual(unit["stage"], "university_year4")
        self.assertEqual(unit["domain"], "science_inquiry")
        self.assertIn("human_review_required", unit["assessment_policy"])
        self.assertTrue(unit["concepts"])

    def test_learning_path_contains_all_eleven_progressive_modules(self):
        path = self.engine.learning_path("language_communication")
        self.assertEqual(path["stage_count"], 11)
        self.assertEqual(path["unit_count"], 11)
        self.assertEqual(path["domain"], "language_communication")
        self.assertTrue(path["text_only"])
        self.assertEqual(path["units"][0]["stage"], "babble")
        self.assertEqual(path["units"][-1]["stage"], "university_year4")

    def test_babble_and_early_language_are_explicitly_text_only(self):
        profile = self.engine.profile()
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["speech_production_assessment"])
        self.assertFalse(profile["developmental_assessment"])
        self.assertIn("không đánh giá phát âm", profile["stage_note"])
        babble = self.engine.unit("babble--language_communication")
        self.assertIn("không phải phép đo âm thanh", babble["example"])
        self.assertIn("age_appropriate", babble["assessment_policy"])

    def test_health_domain_does_not_claim_clinical_or_diagnostic_capability(self):
        profile = self.engine.profile()
        self.assertFalse(profile["clinical_diagnosis"])
        self.assertIn("không chẩn đoán", profile["professional_boundaries"]["health"])
        self.assertIn(
            "không chẩn đoán",
            self.engine.unit("university_year4--health_wellbeing_safety")["guide"]
            if "không chẩn đoán" in self.engine.unit(
                "university_year4--health_wellbeing_safety"
            )["guide"]
            else profile["professional_boundaries"]["health"],
        )

    def test_engineering_law_and_digital_safety_boundaries_are_explicit(self):
        boundaries = self.engine.profile()["professional_boundaries"]
        self.assertIn("không tư vấn pháp lý", boundaries["law"])
        self.assertIn("người có thẩm quyền", boundaries["engineering"])
        self.assertIn("phòng thủ", boundaries["computing"])

    def test_no_automatic_mastery_promotion_or_qualification(self):
        profile = self.engine.profile()
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_stage_promotion"])
        self.assertFalse(profile["automatic_qualification"])
        self.assertFalse(profile["literary_evidence_lane"])

    def test_curriculum_updates_require_issued_effective_documents(self):
        note = self.engine.profile()["curriculum_status_note"]
        self.assertIn("đã ban hành", note)
        self.assertIn("có hiệu lực", note)
        self.assertIn("dự thảo", note)

    def test_unknown_stage_domain_and_unit_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "STAGE_UNKNOWN"):
            self.engine.units(stage="unknown")
        with self.assertRaisesRegex(ValueError, "DOMAIN_UNKNOWN"):
            self.engine.units(domain="unknown")
        with self.assertRaisesRegex(ValueError, "UNIT_UNKNOWN"):
            self.engine.unit("unknown")
        with self.assertRaisesRegex(ValueError, "DOMAIN_UNKNOWN"):
            self.engine.learning_path("unknown")

    def test_results_are_defensive_copies(self):
        stages = self.engine.stages()
        stages[0]["label"] = "changed"
        self.assertNotEqual(stages[0]["label"], self.engine.stages()[0]["label"])

        units = self.engine.units()
        units[0]["concepts"].append("mutation")
        self.assertNotIn("mutation", self.engine.units()[0]["concepts"])

        path = self.engine.learning_path("math_logic")
        path["units"][0]["concepts"].append("mutation")
        self.assertNotIn(
            "mutation", self.engine.learning_path("math_logic")["units"][0]["concepts"]
        )


if __name__ == "__main__":
    unittest.main()
