import unittest

from moc.agent.cognitive_core import CognitiveCore


class CognitiveCoreTests(unittest.TestCase):
    def test_plan_is_intent_specific_and_bounded(self):
        plan = CognitiveCore.plan("Phân tích tác phẩm", "analysis", max_evidence=99)
        self.assertEqual(plan["version"], "moc.cognitive-plan.v1")
        self.assertEqual(plan["max_evidence"], 8)
        self.assertIn("separate_observation_from_interpretation", plan["operations"])
        self.assertIn("never_treat_self_consistency_as_semantic_proof", plan["invariants"])

    def test_unknown_intent_falls_back_to_lookup(self):
        plan = CognitiveCore.plan("query", "invented-intent")
        self.assertEqual(plan["intent"], "lookup")
        self.assertIn("retrieve_records", plan["operations"])

    def test_empty_evidence_requires_abstention(self):
        state = CognitiveCore.assess_evidence([])
        self.assertEqual(state["status"], "empty")
        self.assertIn("no_evidence", state["blockers"])
        self.assertEqual(state["truth_status"], "not_established_by_self_evaluation")

    def test_missing_provenance_and_unknown_rights_are_explicit(self):
        state = CognitiveCore.assess_evidence([{
            "id": "work-1", "body": "Text", "rights_status": "unknown",
        }])
        self.assertEqual(state["status"], "degraded")
        self.assertEqual(state["records_without_provenance"], 1)
        self.assertEqual(state["records_with_unknown_rights"], 1)
        self.assertEqual(state["checks"]["semantic_entailment"], "not_proven")

    def test_internal_lane_is_blocked(self):
        state = CognitiveCore.assess_evidence([{
            "id": "file-1", "body": "internal", "source_path": "README.md",
            "evidence_lane": "internal_references",
        }])
        self.assertEqual(state["status"], "blocked")
        self.assertIn("evidence_lane_violation", state["blockers"])


if __name__ == "__main__":
    unittest.main()
