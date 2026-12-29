from __future__ import annotations

import ast
import inspect
import unittest
from unittest import mock

from moc.agent.cognitive_orchestrator import CognitiveOrchestrator


class FakeGraph:
    def retrieve_subgraph(self, query, **kwargs):
        return {"query": query, "kwargs": kwargs, "source": "graph"}

    def expand_from_seed_ids(self, seed_ids, **kwargs):
        return {"seeds": list(seed_ids), "kwargs": kwargs, "source": "graph"}

    def is_store_snapshot_current(self):
        return True

    def summary(self):
        return {"node_count": 0}

    def rebuild(self, curriculum=None):
        return {"status": "rebuilt"}

    def export(self, destination):
        return {"destination": destination}

    def sync_latest_episode(self):
        return {"status": "synced"}


class FakeReasoner:
    def trace_paths(self, source_id, target_id, **kwargs):
        return {"source": source_id, "target": target_id, "kwargs": kwargs}

    def prerequisite_plan(self, target_id):
        return {"target_id": target_id, "ordered_ids": []}

    def contradictions(self, **kwargs):
        return {"kwargs": kwargs, "conflicts": []}

    def audit(self):
        return {"status": "ok"}


class FakeProfile:
    def profile(self):
        return {"stage": "babble"}


class FakeDevelopment:
    def report(self):
        return {"status": "ok"}

    def learning_plan(self):
        return {"status": "plan"}

    def review_milestone(self, milestone_id, decision, **kwargs):
        return {"milestone_id": milestone_id, "decision": decision, **kwargs}


class FakeDevelopmental:
    def audit(self):
        return {"status": "ok"}

    def personality(self):
        return {"identity_id": "moc.single-childlike.v2"}

    def record_cognitive_cycle(self, cycle, decision, cycles_completed):
        return {"decision": decision, "cycles_completed": cycles_completed}

    def record_turn(self, query, intent, decision, evidence_ids, turn_id=None):
        return {"intent": intent, "turn_id": turn_id}

    def research_plan(self, curiosity, evidence_ids):
        return {"evidence_ids": list(evidence_ids)}

    def set_personality(self, changes, reviewer):
        return {"changes": changes, "reviewer": reviewer}

    def propose_learning(self, title, observation, tests, rollback):
        return {"title": title, "tests": tests}

    def review_learning(self, proposal_id, decision, reviewer, note):
        return {"proposal_id": proposal_id, "decision": decision}

    def learning_proposals(self):
        return [{"proposal_id": 1}]


class FakeEducationRouter:
    def resolve(self, query):
        return {"query": query}

    def profile(self):
        return {"status": "ready"}


class CognitiveOrchestratorTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = CognitiveOrchestrator(
            graph=FakeGraph(),
            reasoner=FakeReasoner(),
            developmental=FakeDevelopmental(),
            development_ledger=FakeDevelopment(),
            education_router=FakeEducationRouter(),
            speech=FakeProfile(),
            language_tutor=FakeProfile(),
        )

    def test_orchestrator_has_no_duplicate_method_definitions(self):
        tree = ast.parse(inspect.getsource(CognitiveOrchestrator))
        class_node = next(
            node for node in tree.body
            if isinstance(node, ast.ClassDef) and node.name == "CognitiveOrchestrator"
        )
        method_names = [
            node.name for node in class_node.body
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        ]
        duplicates = sorted({
            name for name in method_names if method_names.count(name) > 1
        })
        self.assertEqual(duplicates, [])

    def test_manifest_declares_one_deterministic_dispatch_owner(self):
        manifest = self.orchestrator.manifest()
        self.assertEqual(manifest["version"], "moc.cognitive-orchestrator.v1")
        self.assertEqual(manifest["mode"], "single_deterministic_orchestrator")
        self.assertEqual(manifest["components"]["request_lane_dispatch"], "CognitiveOrchestrator.route_request")
        self.assertFalse(manifest["model_weights"])
        self.assertFalse(manifest["external_inference"])
        self.assertEqual(manifest["authority"]["literary_content_and_ranking"], "current_retrieval_adapter")
        self.assertEqual(
            manifest["components"]["deduction_and_exact_calculation"],
            "cognitive_algorithms.run_cognitive_pipeline",
        )
        self.assertIn(
            "retrieval_adapter_is_replaceable_and_not_a_core_boundary",
            manifest["invariants"],
        )
        self.assertEqual(manifest["authority"]["semantic_entailment"], "not_proven")
        self.assertEqual(
            manifest["components"]["curiosity_gap_detection"],
            "human_cognition.CuriosityEngine.assess_requested_facets",
        )
        self.assertIn("one_dispatch_owner", manifest["invariants"])

    def test_computation_dispatch_routes_math_and_preserves_literary_lane(self):
        arithmetic = self.orchestrator.dispatch_query("Tính 9 nhân 7")
        self.assertEqual(arithmetic["status"], "completed")
        self.assertEqual(arithmetic["result"]["exact"], "63")
        equation = self.orchestrator.dispatch_query("Giải 3x = 12")
        self.assertEqual(equation["result"]["exact"], "4")
        literary = self.orchestrator.dispatch_query("Phân tích hình tượng người lính")
        self.assertEqual(literary["route"], "normal_reasoning")

    def test_route_request_selects_one_lane_with_security_precedence(self):
        blocked = self.orchestrator.route_request("Tính 2 + 2", blocked=True)
        self.assertEqual(blocked, {"lane": "blocked", "route": None, "reason": "security_gate"})

        computation = self.orchestrator.route_request("Tính 9 nhân 7")
        self.assertEqual(computation["lane"], "computation")
        self.assertEqual(computation["route"]["result"]["exact"], "63")

        education = self.orchestrator.route_request("đạo hàm")
        self.assertEqual(education["lane"], "education")
        self.assertEqual(education["route"]["query"], "đạo hàm")

        with mock.patch.object(self.orchestrator, "resolve_education", return_value=None):
            literary = self.orchestrator.route_request("Phân tích hình tượng người lính")
        self.assertEqual(literary["lane"], "literary")
        self.assertIsNone(literary["route"])

    def test_plan_and_empty_evidence_are_deterministic(self):
        first = self.orchestrator.plan("định nghĩa quang hợp", "lookup")
        second = self.orchestrator.plan("định nghĩa quang hợp", "lookup")
        self.assertEqual(first, second)
        self.assertEqual(first["mode"], "deterministic_bounded_reasoning")
        evidence = self.orchestrator.assess_evidence([])
        self.assertEqual(evidence["status"], "empty")
        self.assertIn("no_evidence", evidence["blockers"])

    def test_thinking_and_calculation_are_exposed_through_one_orchestrator(self):
        from moc.agent.reasoning_algorithms import Rule

        result = self.orchestrator.think_and_calculate(
            facts=["a"], rules=[Rule("r", ("a",), "b")],
            calculations=["6 * 7"], equations=["2*x = 10"],
        )
        self.assertIn("b", result["deduction"]["facts"])
        self.assertEqual(result["calculations"][0]["exact"], "42")
        self.assertEqual(result["equations"][0]["exact"], "5")

    def test_curiosity_facet_audit_is_delegated_without_semantic_promotion(self):
        result = self.orchestrator.explore(
            {"requested_facets": ["author", "theme"]},
            {"status": "structurally_ready"},
            [{"id": "work-1", "body": "Văn bản."}],
        )
        self.assertEqual(result["facet_assessment"]["author"]["status"], "missing_metadata")
        self.assertEqual(
            result["facet_assessment"]["theme"]["status"],
            "not_semantically_assessed",
        )
        self.assertTrue(result["semantic_facets_are_not_auto_verified"])

    def test_graph_context_and_reasoning_are_delegated(self):
        retrieved = self.orchestrator.retrieve_graph("đạo hàm", limit=4, max_hops=1)
        self.assertEqual(retrieved["query"], "đạo hàm")
        self.assertEqual(retrieved["kwargs"], {"limit": 4, "max_hops": 1})
        expanded = self.orchestrator.expand_graph(
            ["curriculum:math:unit:u1"], max_hops=2, include_unverified=False
        )
        self.assertEqual(expanded["seeds"], ["curriculum:math:unit:u1"])
        path = self.orchestrator.trace_paths("a", "b", max_hops=3)
        self.assertEqual(path["target"], "b")
        self.assertEqual(self.orchestrator.prerequisite_plan("unit-2")["target_id"], "unit-2")
        self.assertEqual(self.orchestrator.graph_contradictions()["conflicts"], [])
        self.assertEqual(self.orchestrator.graph_audit()["status"], "ok")

    def test_development_and_education_share_the_same_dispatch_boundary(self):
        self.assertEqual(self.orchestrator.development_snapshot()["status"], "ok")
        self.assertEqual(self.orchestrator.developmental_audit()["status"], "ok")
        self.assertEqual(self.orchestrator.personality_profile()["identity_id"], "moc.single-childlike.v2")
        self.assertEqual(self.orchestrator.resolve_education("đạo hàm")["query"], "đạo hàm")
        self.assertEqual(self.orchestrator.education_profile()["status"], "ready")
        self.assertTrue(self.orchestrator.graph_snapshot_current())
        self.assertEqual(self.orchestrator.graph_summary()["node_count"], 0)
        self.assertEqual(self.orchestrator.rebuild_graph()["status"], "rebuilt")
        self.assertEqual(self.orchestrator.export_graph("graph.json")["destination"], "graph.json")
        self.assertEqual(self.orchestrator.sync_latest_episode()["status"], "synced")
        self.assertEqual(self.orchestrator.record_developmental_cycle({}, "reviewed", 2)["cycles_completed"], 2)
        self.assertEqual(self.orchestrator.record_turn("q", "lookup", "ok", [], 7)["turn_id"], 7)
        self.assertEqual(self.orchestrator.research_plan({}, ["r1"])["evidence_ids"], ["r1"])
        self.assertEqual(self.orchestrator.development_learning_plan()["status"], "plan")
        self.assertEqual(self.orchestrator.review_development_milestone("m1", "approve")["decision"], "approve")
        self.assertEqual(self.orchestrator.set_personality_profile({"voice": "formal"}, reviewer="mentor")["reviewer"], "mentor")
        self.assertEqual(self.orchestrator.propose_learning_change("p", "o", ["t"], "r")["tests"], ["t"])
        self.assertEqual(self.orchestrator.review_learning_change(1, "approve", reviewer="mentor", note="reviewed")["proposal_id"], 1)
        self.assertEqual(self.orchestrator.learning_proposals()[0]["proposal_id"], 1)

    def test_brain_state_uses_shared_learning_profiles(self):
        state = self.orchestrator.brain_state(
            intent="lookup", perception={"modality": "text"},
            semantic_frame={}, memory={}, plan={"version": "plan"},
            evidence_state={"status": "empty"}, evidence_validation={"errors": []},
            claim_validation={"errors": []}, source_conflicts={"conflict_count": 0},
            curiosity={}, reflection={"confidence_assessment": {"tier": "insufficient_evidence"}},
            evidence_ids=[],
        )
        self.assertEqual(state["architecture"], "deterministic_symbolic_orchestration")
        self.assertFalse(state["model_weights"])
        self.assertEqual(state["learning_state"]["speech"]["stage"], "babble")


if __name__ == "__main__":
    unittest.main()
