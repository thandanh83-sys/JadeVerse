import unittest

from moc.agent.university_curriculum import (
    COMMON_COURSES,
    FRAMEWORK,
    TRACKS,
    UniversityCurriculumEngine,
    YEAR_IDS,
)


class UniversityCurriculumTests(unittest.TestCase):
    def setUp(self):
        self.engine = UniversityCurriculumEngine()

    def test_profile_declares_four_year_reference_path_and_level_six(self):
        profile = self.engine.profile()
        self.assertEqual(profile["year_count"], 4)
        self.assertEqual(tuple(row["year"] for row in self.engine.years()), YEAR_IDS)
        self.assertEqual(profile["framework"]["qualification_level"], 6)
        self.assertEqual(profile["framework"]["minimum_credits"], 120)
        self.assertEqual(profile["framework"]["requested_reference_path_years"], 4)
        self.assertEqual(profile["framework"]["standard_duration_years_vn"], [3, 4])

    def test_learning_outcomes_cover_knowledge_skills_and_responsibility(self):
        self.assertEqual(
            FRAMEWORK["learning_outcome_dimensions"],
            ["knowledge", "skills", "autonomy_and_responsibility"],
        )

    def test_thirteen_representative_tracks_are_available(self):
        tracks = self.engine.tracks()
        self.assertEqual(len(tracks), 13)
        self.assertEqual(len({track["id"] for track in tracks}), 13)
        for track in tracks:
            with self.subTest(track=track["id"]):
                self.assertTrue(track["name"])
                self.assertTrue(track["description"])
                self.assertEqual(len(track["year_titles"]), 4)

    def test_course_map_has_sixteen_common_and_fifty_two_track_units(self):
        profile = self.engine.profile()
        self.assertEqual(profile["common_course_count"], 16)
        self.assertEqual(profile["track_course_count"], 52)
        self.assertEqual(profile["unit_count"], 68)
        self.assertEqual(len(COMMON_COURSES), 4)

    def test_each_year_has_four_common_units_and_thirteen_track_units(self):
        profile = self.engine.profile()
        self.assertEqual(profile["units_by_year"], {1: 17, 2: 17, 3: 17, 4: 17})
        for year in YEAR_IDS:
            units = self.engine.units(year=year)
            self.assertEqual(len(units), 17)
            self.assertEqual(sum(unit["track"] == "common" for unit in units), 4)
            self.assertEqual(sum(unit["track"] != "common" for unit in units), 13)

    def test_every_track_has_a_progression_for_all_four_years(self):
        for track in TRACKS:
            with self.subTest(track=track["id"]):
                units = self.engine.units(track=track["id"], include_common=False)
                self.assertEqual(len(units), 4)
                self.assertEqual([unit["year"] for unit in units], [1, 2, 3, 4])
                self.assertEqual(
                    [unit["id"] for unit in units],
                    [f"u{year}-{track['id']}" for year in YEAR_IDS],
                )

    def test_each_unit_has_topics_outcomes_and_a_project_or_assessment_task(self):
        units = self.engine.units()
        self.assertEqual(len(units), 68)
        self.assertEqual(len({unit["id"] for unit in units}), 68)
        for unit in units:
            with self.subTest(unit=unit["id"]):
                self.assertTrue(unit["title"])
                self.assertTrue(unit["topics"])
                self.assertTrue(unit["learning_outcomes"])
                self.assertTrue(unit["project"])
                self.assertEqual(
                    unit["assessment_policy"],
                    "portfolio_or_open_ended_human_review_no_automatic_mastery",
                )

    def test_year_and_track_filters_compose_with_common_core(self):
        units = self.engine.units(year=2, track="computer_science_ai")
        self.assertEqual(len(units), 5)
        self.assertEqual(sum(unit["track"] == "common" for unit in units), 4)
        self.assertEqual(
            [unit["id"] for unit in units if unit["track"] != "common"],
            ["u2-computer_science_ai"],
        )
        only_track = self.engine.units(
            year=2, track="computer_science_ai", include_common=False
        )
        self.assertEqual([unit["id"] for unit in only_track], ["u2-computer_science_ai"])

    def test_learning_path_contains_one_major_and_common_units_over_four_years(self):
        path = self.engine.learning_path("mathematics_statistics")
        self.assertEqual(path["year_count"], 4)
        self.assertEqual(path["unit_count"], 20)
        self.assertTrue(path["institutional_confirmation_required"])
        self.assertEqual(
            sum(unit["track"] == "common" for unit in path["units"]), 16
        )
        self.assertEqual(
            sum(unit["track"] == "mathematics_statistics" for unit in path["units"]),
            4,
        )

    def test_unit_lookup_returns_individual_reference_module(self):
        unit = self.engine.unit("u3-computer_science_ai")
        self.assertEqual(unit["year"], 3)
        self.assertEqual(unit["track"], "computer_science_ai")
        self.assertTrue(unit["topics"])
        self.assertTrue(unit["learning_outcomes"])

    def test_all_returned_data_are_defensive_copies(self):
        tracks = self.engine.tracks()
        tracks[0]["career_examples"].append("mutation")
        self.assertNotIn("mutation", self.engine.tracks()[0]["career_examples"])
        unit = self.engine.unit("u1-core-academic-literacy")
        unit["topics"].append("mutation")
        self.assertNotIn(
            "mutation", self.engine.unit("u1-core-academic-literacy")["topics"]
        )
        path = self.engine.learning_path("education_pedagogy")
        path["units"][0]["topics"].append("mutation")
        fresh = self.engine.learning_path("education_pedagogy")
        self.assertNotIn("mutation", fresh["units"][0]["topics"])

    def test_invalid_year_track_and_unit_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "YEAR_UNKNOWN"):
            self.engine.units(year=5)
        with self.assertRaisesRegex(ValueError, "TRACK_UNKNOWN"):
            self.engine.units(track="unknown")
        with self.assertRaisesRegex(ValueError, "UNIT_UNKNOWN"):
            self.engine.unit("unknown")
        with self.assertRaisesRegex(ValueError, "TRACK_UNKNOWN"):
            self.engine.learning_path("unknown")

    def test_specialist_track_scope_is_explicit(self):
        profile = self.engine.profile()
        self.assertIn("không có một chương trình bốn năm thống nhất", profile["scope_note"].casefold())
        self.assertIn("đặc thù", profile["framework"]["note"])
        self.assertFalse(profile["automatic_degree_award"])

    def test_health_track_is_academic_and_not_a_clinical_authorization(self):
        profile = self.engine.profile()
        boundaries = profile["professional_boundaries"]
        self.assertIn("không chẩn đoán", boundaries["health"])
        self.assertIn("cấp phép", boundaries["health"])
        health = next(track for track in TRACKS if track["id"] == "health_biomedical")
        self.assertIn("không chẩn đoán", health["description"].lower())

    def test_law_engineering_and_security_boundaries_are_explicit(self):
        boundaries = self.engine.profile()["professional_boundaries"]
        self.assertIn("không phải tư vấn pháp lý", boundaries["law"])
        self.assertIn("kỹ sư có thẩm quyền", boundaries["engineering"])
        self.assertIn("phòng thủ", boundaries["security"])

    def test_text_only_non_diagnostic_no_degree_claim_or_literary_evidence(self):
        profile = self.engine.profile()
        self.assertEqual(profile["modality"], "text_only")
        self.assertFalse(profile["audio_perception"])
        self.assertFalse(profile["physical_execution"])
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_degree_award"])
        self.assertFalse(profile["diagnostic_or_licensing_use"])
        self.assertFalse(profile["literary_evidence_lane"])


if __name__ == "__main__":
    unittest.main()
