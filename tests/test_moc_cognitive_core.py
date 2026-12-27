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
    def test_thinking_pipeline_combines_deduction_exact_math_and_evidence(self):
        from moc.agent.reasoning_algorithms import Rule

        result = CognitiveCore.think_and_calculate(
            facts=["premise_a"],
            rules=[Rule("derive_b", ("premise_a",), "premise_b")],
            calculations=["(12 + 8) * 3"],
            equations=["4*x - 2 = 14"],
            claim_ids=["claim_supported", "claim_missing"],
            supported_by={"claim_supported": ["source-1"]},
        )
        self.assertIn("premise_b", result["deduction"]["facts"])
        self.assertEqual(result["calculations"][0]["exact"], "60")
        self.assertEqual(result["equations"][0]["exact"], "4")
        self.assertEqual(result["evidence_coverage"]["coverage_ratio"], 0.5)
        self.assertFalse(result["evidence_coverage"]["semantic_entailment_verified"])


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
