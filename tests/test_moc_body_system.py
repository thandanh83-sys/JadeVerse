from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import MocLocalAgent


class MocRepositoryBodyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.agent = MocLocalAgent(db_path=Path(self.temp.name) / "moc-body.sqlite3")

    def tearDown(self):
        self.agent.close()
        self.temp.cleanup()

    def test_every_manifest_file_is_represented_as_a_body_component(self):
        report = self.agent.body_report()
        self.assertEqual(report["version"], "moc.repository-body.v2")
        self.assertEqual(report["kind"], "repository_defined_software_body")
        self.assertEqual(report["state"], "integrated", report)
        self.assertEqual(
            report["body_unit"],
            "one node per tracked file plus one node per Git submodule link",
        )
        self.assertGreater(report["repository"]["tracked_files"], 0)
        self.assertGreater(report["topology"]["node_count"], 0)
        self.assertGreater(report["topology"]["edge_count"], 0)
        self.assertGreater(report["topology"]["runtime_entrypoint_count"], 0)
        self.assertIn("cognitive-engine", report["repository"]["files_by_role"])
        self.assertNotIn("regions", report)
        self.assertNotIn("rendered_avatar", report)
        self.assertTrue(report["boundaries"]["indexed_source_is_never_executed_by_navigation"])

    def test_body_navigator_finds_a_real_path_from_local_runtime(self):
        result = self.agent.body.navigate(
            "body_system.py", start_id="agent:local-runtime", max_hops=8
        )
        self.assertEqual(result["status"], "routes_found", result)
        route = result["routes"][0]["route"]
        self.assertEqual(route["status"], "found")
        self.assertEqual(route["source_id"], "agent:local-runtime")
        self.assertIn("body_system.py", " ".join(node["label"] for node in route["nodes"]))
        self.assertFalse(route["execution_claim"])
        self.assertTrue(result["route_policy"]["only_declared_repository_relations"])

    def test_body_navigator_refuses_to_route_through_corrupt_graph(self):
        self.agent.body.ensure_repository_graph_current()
        self.agent.store.db.execute(
            "DELETE FROM moc_system_graph_nodes WHERE node_id='agent:local-runtime'"
        )
        self.agent.store.db.commit()
        result = self.agent.body.navigate("tool_gateway.py")
        self.assertEqual(result["status"], "graph_integrity_error")
        self.assertFalse(result["graph_integrity"]["ok"])
        self.assertIn("agent:local-runtime", result["graph_integrity"]["missing_required_anchors"])

    def test_body_search_reports_no_match_instead_of_fabricating_a_component(self):
        result = self.agent.body.navigate("qzxv739204", start_id="agent:local-runtime")
        self.assertEqual(result["status"], "no_match")
        self.assertEqual(result["routes"], [])

    def test_body_navigation_and_knowledge_graph_remain_separate(self):
        knowledge = self.agent.body.navigate_knowledge(
            "Nguyễn Trãi", limit=100, max_hops=100, domains=["literature"]
        )
        self.assertIn("status", knowledge)
        self.assertFalse(knowledge.get("unverified_edges_included", False))
        self.assertEqual(
            self.agent.system_graph.summary()["policy"],
            "separate_system_graph_read_only_for_literary_retrieval",
        )

    def test_existing_plan_and_text_sensing_remain_wired(self):
        sensed = self.agent.body.sense("Phân tích một tác phẩm văn học")
        self.assertEqual(sensed["perception"]["modality"], "text")
        self.assertTrue(sensed["raw_input_is_not_evidence"])
        plan = self.agent.body.plan("phân tích bài thơ", "analysis")
        self.assertEqual(plan["mode"], "deterministic_bounded_reasoning")
        navigation = plan["repository_navigation"]
        self.assertEqual(navigation["start_id"], "agent:local-runtime")
        self.assertIn(navigation["status"], {
            "routes_found", "no_route_found", "no_match", "missing_sources",
        })

    def test_normal_agent_answer_keeps_body_dispatch_trace(self):
        result = self.agent.ask("Nguyễn Trãi")
        dispatch = result.reasoning_trace["input"]["tool_dispatch"]
        self.assertEqual(dispatch["version"], "moc.body-dispatch.v1")
        self.assertTrue(dispatch["registered_tool"])
        self.assertEqual(dispatch["tool_name"], "search_literary_corpus")
        self.assertEqual(dispatch["authorization_authority"], "ToolInvocationPolicy")
        self.assertEqual(dispatch["gateway_result_status"], "success")

    def test_tool_access_remains_deny_by_default_and_gateway_bound(self):
        denied = self.agent.body.reach("shell", {"command": "anything"})
        self.assertEqual(denied["status"], "error")
        self.assertEqual(denied["error"]["code"], "unknown_tool")
        denied_write = self.agent.body.reach(
            "search_literary_corpus", {"query": "Nguyễn Trãi"}, impact="write"
        )
        self.assertEqual(denied_write["error"]["code"], "tool_not_authorized")

    def test_body_profile_reports_live_coverage_and_graph_audits(self):
        report = self.agent.body_report()
        self.assertIn(report["coverage_audit"]["status"], {"complete", "manifest_only"}, report["coverage_audit"])
        self.assertEqual(report["coverage_audit"]["missing_on_disk"], [])
        self.assertEqual(report["coverage_audit"]["hash_mismatches"], [])
        self.assertTrue(report["graph_integrity"]["ok"])
        self.assertTrue(report["boundaries"]["manifest_coverage_must_be_audited"])

    def test_registered_tool_dispatch_resolves_implementation_and_uses_gateway(self):
        result = self.agent.body.reach(
            "search_literary_corpus", {"query": "Nguyễn Trãi", "limit": 2}
        )
        self.assertEqual(result["status"], "success", result)
        dispatch = result["dispatch"]
        self.assertTrue(dispatch["registered_tool"])
        self.assertEqual(dispatch["implementation_component"], "moc/agent/tool_gateway.py")
        self.assertEqual(dispatch["authorization_authority"], "ToolInvocationPolicy")
        self.assertEqual(dispatch["gateway_result_status"], "success")
        self.assertFalse(dispatch["route_is_execution_trace"])
        self.assertIn(dispatch["implementation_route_status"], {
            "routes_found", "no_route_found", "missing_sources", "graph_integrity_error",
        })
        if dispatch["implementation_route_status"] == "routes_found":
            route = dispatch["implementation_route"]
            self.assertEqual(route["status"], "found")
            self.assertEqual(route["source_id"], "agent:local-runtime")
            self.assertTrue(any(
                node["label"].endswith("tool_gateway.py") for node in route["nodes"]
            ))

    def test_unknown_tool_is_still_denied_by_gateway(self):
        result = self.agent.body.reach("shell", {"command": "no"})
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["error"]["code"], "unknown_tool")
        self.assertFalse(result["dispatch"]["registered_tool"])
        self.assertFalse(result["dispatch"]["gateway_authorized"])

    def test_protection_runs_only_registered_defensive_checks(self):
        report = self.agent.body.protect(
            "securing-agent-tool-boundary",
            {"tool_name": "shell", "impact": "write"},
        )
        self.assertTrue(report["ok"])
        self.assertFalse(report["authorized"])
        self.assertEqual(report["decision"], "deny")

    def test_attestation_proves_integrity_not_truth(self):
        attestation = self.agent.body.attest(
            "Kết quả kiểm tra.",
            request_id="repository-body-test",
            evidence_ids=[],
            evidence_sources=[],
            claim_evidence_contract={"status": "empty"},
        )
        self.assertTrue(attestation.code.startswith("MOC-"))
        self.assertEqual(attestation.request_id, "repository-body-test")

    def test_self_model_exposes_the_same_repository_body(self):
        report = self.agent.self_model_report()
        self.assertEqual(report["body"], self.agent.body_report())
        self.assertEqual(report["body"]["version"], "moc.repository-body.v2")


if __name__ == "__main__":
    unittest.main()
