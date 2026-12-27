from __future__ import annotations

import unittest

from moc.agent.cognitive_orchestrator import CognitiveOrchestrator


class FakeGraph:
    def retrieve_subgraph(self, query, **kwargs):
        return {"query": query, "kwargs": kwargs, "source": "graph"}

    def expand_from_seed_ids(self, seed_ids, **kwargs):
        return {"seeds": list(seed_ids), "kwargs": kwargs, "source": "graph"}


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

    
class CognitiveOrchestratorTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = CognitiveOrchestrator(
            graph=FakeGraph(),
            reasoner=FakeReasoner(),
            developmental=object(),
            speech=FakeProfile(),
            language_tutor=FakeProfile(),
        )

    def test_manifest_declares_one_deterministic_dispatch_owner(self):
        manifest = self.orchestrator.manifest()
        self.assertEqual(manifest["version"], "moc.cognitive-orchestrator.v1")
        self.assertEqual(manifest["mode"], "single_deterministic_orchestrator")
        self.assertFalse(manifest["model_weights"])
        self.assertFalse(manifest["external_inference"])
        self.assertEqual(manifest["authority"]["literary_content_and_ranking"], "store_v1.2")
        self.assertEqual(manifest["authority"]["semantic_entailment"], "not_proven")
        self.assertIn("one_dispatch_owner", manifest["invariants"])

    def test_plan_and_empty_evidence_are_deterministic(self):
        first = self.orchestrator.plan("định nghĩa quang hợp", "lookup")
        second = self.orchestrator.plan("định nghĩa quang hợp", "lookup")
        self.assertEqual(first, second)
        self.assertEqual(first["mode"], "deterministic_bounded_reasoning")
        evidence = self.orchestrator.assess_evidence([])
        self.assertEqual(evidence["status"], "empty")
        self.assertIn("no_evidence", evidence["blockers"])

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
