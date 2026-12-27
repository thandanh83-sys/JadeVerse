import tempfile
import unittest
from pathlib import Path

from moc.agent.education_knowledge_router import EducationKnowledgeRouter
from moc.agent.local_agent import MocLocalAgent


class EducationKnowledgeRouterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.agent = MocLocalAgent(self.root / "memory.sqlite3")
        self.router = self.agent.education_router

    def tearDown(self):
        self.agent.close()
        self.temp.cleanup()

    def test_router_and_speech_development_share_curriculum_instances(self):
        shared = self.agent.speech_development.curriculum_engines()
        self.assertIs(self.router.lifelong, shared["lifelong"])
        self.assertIs(self.router.preschool, shared["preschool"])
        self.assertIs(self.router.primary, shared["primary"])
        self.assertIs(self.router.lower_secondary, shared["lower_secondary"])
        self.assertIs(self.router.upper_secondary, shared["upper_secondary"])
        self.assertIs(self.router.university, shared["university"])

    def test_inventory_connects_babble_to_university_and_all_domains(self):
        profile = self.router.profile()
        self.assertEqual(profile["stage_count"], 11)
        self.assertEqual(profile["domain_count"], 11)
        self.assertEqual(profile["lifelong_unit_count"], 121)
        self.assertEqual(profile["university_track_count"], 13)
        self.assertFalse(profile["automatic_mastery"])
        self.assertFalse(profile["automatic_stage_promotion"])
        self.assertFalse(profile["automatic_qualification"])
        self.assertIn("not_all_human_knowledge", profile["scope"])

    def test_babble_routes_to_text_only_language_curriculum(self):
        route = self.router.resolve("Bài học bập bẹ và âm tiết đầu tiên")
        self.assertIsNotNone(route)
        self.assertEqual(route["stage"], "babble")
        self.assertEqual(route["domain"], "language_communication")
        self.assertEqual(route["status"], "matched")
        self.assertEqual(len(route["units"]), 1)

    def test_primary_grade_and_subject_route_to_the_specific_school_map(self):
        route = self.router.resolve("Dạy mình về phân số, Toán lớp 5")
        self.assertIsNotNone(route)
        self.assertEqual(route["stage"], "primary")
        self.assertEqual(route["stage_info"]["grade"], 5)
        self.assertEqual(route["domain"], "math_logic")
        self.assertTrue(route["units"])
        self.assertTrue(all(unit["grade"] == 5 for unit in route["units"]))
        self.assertTrue(all(unit["source_path"] == "moc/agent/primary_curriculum.py" for unit in route["units"]))

    def test_lower_and_upper_secondary_curricula_are_separate(self):
        lower = self.router.resolve("Ôn tập Khoa học tự nhiên lớp 8")
        upper = self.router.resolve("Bài học Hóa học lớp 11")
        self.assertEqual(lower["stage"], "lower_secondary")
        self.assertEqual(lower["stage_info"]["grade"], 8)
        self.assertEqual(upper["stage"], "upper_secondary")
        self.assertEqual(upper["stage_info"]["grade"], 11)
        self.assertTrue(all(unit["grade"] == 8 for unit in lower["units"]))
        self.assertTrue(all(unit["grade"] == 11 for unit in upper["units"]))

    def test_university_year_and_track_are_resolved(self):
        route = self.router.resolve("Học phần Đại học năm 2 Toán học")
        self.assertIsNotNone(route)
        self.assertEqual(route["stage"], "university")
        self.assertEqual(route["stage_info"]["year"], 2)
        self.assertEqual(route["domain"], "math_logic")
        self.assertTrue(route["units"])
        self.assertTrue(any(unit["year"] == 2 for unit in route["units"]))
        self.assertTrue(any(unit["source_path"] == "moc/agent/university_curriculum.py" for unit in route["units"]))

    def test_all_thirteen_university_tracks_have_explicit_routes(self):
        cases = {
            "Đại học ngành ngôn ngữ": "humanities_languages",
            "Đại học ngành xã hội học": "social_sciences_psychology",
            "Đại học ngành luật": "law_public_policy",
            "Đại học ngành kinh tế": "business_economics",
            "Đại học ngành thống kê": "mathematics_statistics",
            "Đại học ngành khoa học tự nhiên": "natural_sciences",
            "Đại học ngành AI": "computer_science_ai",
            "Đại học ngành kỹ thuật": "engineering_technology",
            "Đại học ngành y khoa": "health_biomedical",
            "Đại học ngành sư phạm": "education_pedagogy",
            "Đại học ngành nông nghiệp": "agriculture_environment",
            "Đại học ngành nghệ thuật": "arts_media_design",
            "Đại học ngành kiến trúc": "architecture_built_environment",
        }
        for query, expected_track in cases.items():
            with self.subTest(query=query):
                route = self.router.resolve(query)
                self.assertIsNotNone(route)
                self.assertEqual(route["stage"], "university")
                self.assertTrue(route["units"])
                self.assertTrue(any(
                    unit.get("track") == expected_track for unit in route["units"]
                ), route["units"])

    def test_explicit_subject_questions_can_use_a_domain_map(self):
        route = self.router.resolve("Giải thích đạo hàm")
        self.assertIsNotNone(route)
        self.assertEqual(route["domain"], "math_logic")
        self.assertEqual(route["route"], "educational_curriculum")

    def test_literary_analysis_is_not_captured_by_education_router(self):
        self.assertIsNone(self.router.resolve("Phân tích bài thơ Đồng Chí"))
        self.assertIsNone(self.router.resolve("Cảm nhận tác phẩm Truyện Kiều"))
        self.assertIsNone(self.router.resolve("Thể loại thơ Đường luật"))

    def test_unclassified_and_internal_prompts_do_not_enter_curriculum(self):
        self.assertIsNone(self.router.resolve("Tôi muốn nói chuyện một chút."))
        self.assertIsNone(self.router.resolve("Mộc được lập trình và xây dựng như thế nào?"))
        self.assertIsNone(self.router.resolve("Mộc sử dụng API nội bộ nào để hoạt động?"))
        self.assertIsNone(self.router.resolve("Cách tạo ra Mộc và triển khai runtime?"))

    def test_agent_ask_uses_separate_education_evidence_lane_and_cognitive_loop(self):
        result = self.agent.ask("Dạy mình về phân số, Toán lớp 5")
        self.assertEqual(result.intent, "education_lookup")
        self.assertTrue(result.evidence_ids)
        self.assertEqual(result.evidence_contract["version"], "moc.education-evidence.v1")
        self.assertEqual(result.evidence_contract["evidence_lane"], "educational_curriculum")
        self.assertFalse(result.evidence_contract["external_fact_verification"])
        self.assertTrue(all(item["evidence_lane"] == "educational_curriculum" for item in result.evidence_sources))
        self.assertTrue(all(item["content_verified"] is False for item in result.evidence_sources))
        self.assertEqual(
            result.claim_evidence_contract["validation"]["semantic_entailment"],
            "not_proven",
        )
        self.assertIn("brain", result.reasoning_trace)
        self.assertIn("cognitive_graph_activation", result.reasoning_trace)
        self.assertEqual(
            result.reasoning_trace["cognitive_graph_activation"]["domains"],
            ["primary", "lifelong"],
        )
        self.assertIn("developmental_cognition", result.reasoning_trace)
        self.assertIn("metacognition", result.reasoning_trace)
        self.assertFalse(result.reasoning_trace["attestation_scope"]["knowledge_truth_verified"])
        self.assertTrue(result.verified)  # HMAC response integrity, not truth verification.
        self.assertIsNotNone(result.turn_id)
        self.assertEqual(
            self.agent.store.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0],
            0,
        )

    def test_existing_literary_question_still_uses_literary_lane(self):
        result = self.agent.ask("Phân tích bài thơ Đồng Chí")
        self.assertNotEqual(result.intent, "education_lookup")
        self.assertNotEqual(result.evidence_contract.get("evidence_lane"), "educational_curriculum")

    def test_unmatched_curriculum_question_abstains_instead_of_fabricating(self):
        result = self.agent.ask("Đại học: học phần về một chủ đề chưa có trong bản đồ")
        self.assertEqual(result.intent, "education_no_match")
        self.assertEqual(result.evidence_ids, [])
        self.assertEqual(result.evidence_contract["status"], "empty")
        self.assertIn("chưa tìm thấy học phần phù hợp", result.answer.lower())
        self.assertTrue(result.verified)
        self.assertFalse(result.reasoning_trace["attestation_scope"]["knowledge_truth_verified"])


if __name__ == "__main__":
    unittest.main()
