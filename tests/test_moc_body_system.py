from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import MocLocalAgent


class MocBodySystemTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.agent = MocLocalAgent(db_path=Path(self.temp.name) / "moc-body.sqlite3")

    def tearDown(self):
        self.agent.close()
        self.temp.cleanup()

    def test_body_report_maps_all_functional_regions_to_existing_organs(self):
        report = self.agent.body_report()
        self.assertEqual(report["version"], "moc.functional-body.v1")
        self.assertEqual(report["kind"], "functional_software_body")
        self.assertEqual(report["state"], "integrated")
        self.assertFalse(report["physical_body"])
        self.assertFalse(report["rendered_avatar"])
        self.assertFalse(report["html_body"])
        self.assertTrue(report["brain_is_central_controller"])
        for region in (
            "head", "torso", "senses", "left_arm", "right_arm",
            "left_leg", "right_leg", "hands", "organs", "skin",
            "nervous_system",
        ):
            self.assertIn(region, report["regions"])
        self.assertIn("sense", report["coordination_loop"])
        self.assertIn("attest", report["coordination_loop"])

    def test_body_arms_keep_tool_access_read_only_and_gateway_bound(self):
        report = self.agent.body_report()
        self.assertEqual(
            report["regions"]["left_arm"]["allowed_impacts"], ["read"]
        )
        denied = self.agent.body.reach("shell", {"command": "anything"})
        self.assertEqual(denied["status"], "error")
        self.assertEqual(denied["error"]["code"], "unknown_tool")
        denied_write = self.agent.body.reach(
            "search_literary_corpus", {"query": "Nguyễn Trãi"}, impact="write"
        )
        self.assertEqual(denied_write["error"]["code"], "tool_not_authorized")

    def test_right_arm_runs_only_registered_defensive_checks(self):
        report = self.agent.body.protect(
            "securing-agent-tool-boundary",
            {"tool_name": "shell", "impact": "write"},
        )
        self.assertTrue(report["ok"])
        self.assertFalse(report["authorized"])
        self.assertEqual(report["decision"], "deny")

    def test_body_senses_plan_and_navigates_through_existing_components(self):
        sensed = self.agent.body.sense("Vì sao bài thơ này có nhiều cách hiểu?")
        self.assertEqual(sensed["perception"]["modality"], "text")
        self.assertTrue(sensed["raw_input_is_not_evidence"])
        plan = self.agent.body.plan("phân tích bài thơ", "analysis")
        self.assertEqual(plan["mode"], "deterministic_bounded_reasoning")
        graph = self.agent.body.navigate(
            "Nguyễn Trãi", limit=100, max_hops=100, domains=["literature"]
        )
        self.assertIn("status", graph)
        self.assertFalse(graph.get("unverified_edges_included", False))

    def test_body_legs_follow_exact_record_and_curriculum_ids(self):
        literary = self.agent.body.follow_records(["work-1"], max_hops=99)
        curriculum = self.agent.body.follow_curriculum(
            ["unit-1"], ["primary"], max_hops=99
        )
        self.assertIn("status", literary)
        self.assertIn("status", curriculum)
        self.assertFalse(literary.get("unverified_edges_included", False))
        self.assertFalse(curriculum.get("unverified_edges_included", False))

    def test_body_hands_attest_output_integrity_without_claiming_truth(self):
        attestation = self.agent.body.attest(
            "Kết quả kiểm tra.",
            request_id="body-test-request",
            evidence_ids=[],
            evidence_sources=[],
            claim_evidence_contract={"status": "empty"},
        )
        self.assertTrue(attestation.code.startswith("MOC-"))
        self.assertEqual(attestation.request_id, "body-test-request")

    def test_self_model_exposes_the_same_live_body_report(self):
        report = self.agent.self_model_report()
        self.assertEqual(report["body"], self.agent.body_report())
        self.assertEqual(report["body"]["version"], "moc.functional-body.v1")


if __name__ == "__main__":
    unittest.main()
