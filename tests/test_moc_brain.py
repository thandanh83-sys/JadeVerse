import unittest

from moc.agent.brain import BrainEngine


class BrainEngineTests(unittest.TestCase):
    def call(self, **overrides):
        values = {
            "intent": "analysis", "perception": {"query_length": 12},
            "semantic_frame": {"intent": "analysis"}, "memory": {},
            "plan": {"version": "moc.cognitive-plan.v1"},
            "evidence_state": {"truth_status": "supported"},
            "evidence_validation": {"errors": []}, "claim_validation": {"errors": []},
            "source_conflicts": [], "curiosity": {"knowledge_gaps": []},
            "reflection": {"status": "passed"}, "evidence_ids": ["poem-1"],
        }
        values.update(overrides)
        return BrainEngine.think(**values)

    def test_grounded_evidence_selects_citation_posture(self):
        result = self.call()
        self.assertEqual(result["state"]["posture"], "evidence_bounded")
        self.assertEqual(result["state"]["next_action"], "answer_with_citations")

    def test_no_evidence_never_claims_grounded_answer(self):
        result = self.call(evidence_ids=[])
        self.assertEqual(result["state"]["posture"], "insufficient_evidence")

    def test_validation_errors_withhold_claims(self):
        result = self.call(claim_validation={"errors": [{"code": "bad"}]})
        self.assertEqual(result["state"]["next_action"], "withhold_unvalidated_claims")

    def test_source_conflicts_force_qualified_posture(self):
        result = self.call(source_conflicts=[{"source": "a"}, {"source": "b"}])
        self.assertEqual(result["state"]["posture"], "qualified")

    def test_blocked_intent_is_refused_even_with_evidence(self):
        result = self.call(intent="blocked")
        self.assertEqual(result["state"]["posture"], "blocked")

    def test_speech_stage_is_part_of_the_same_brain_state(self):
        result = self.call(speech_profile={"stage": "first_words"})
        self.assertEqual(
            result["identity"]["speech_development"]["current_stage"], "first_words"
        )
        self.assertIn("speech_expression", [stage["stage"] for stage in result["stages"]])
        self.assertTrue(result["safety_invariants"]["babble_is_practice_only"])

    def test_learning_state_is_unified_without_becoming_evidence(self):
        result = self.call(language_profile={"total_letters": 29, "modality": "orthographic_text"}, speech_profile={"stage": "babble"})
        self.assertEqual(result["learning_state"]["language"]["total_letters"], 29)
        self.assertFalse(result["learning_state"]["learning_is_literary_evidence"])
        self.assertIn("language_development", [x["stage"] for x in result["stages"]])

    def test_output_is_audit_summary_not_chain_of_thought(self):
        result = self.call()
        self.assertFalse(result["private_chain_of_thought_exposed"])
        self.assertTrue(result["safety_invariants"]["conversation_is_not_literary_evidence"])
        self.assertEqual(result["identity"]["persona_count"], 1)
        self.assertEqual(result["identity"]["self_reference"], "Mộc")
        self.assertEqual(result["identity"]["speech_development"]["initial_stage"], "babble")
        self.assertEqual(result["identity"]["speech_development"]["progression"], "human_review_required")
        self.assertTrue(result["safety_invariants"]["one_stable_personality"])
        self.assertIn("curiosity", [stage["stage"] for stage in result["stages"]])


    def test_three_tier_confidence_controls_response_action(self):
        qualified=self.call(reflection={
            "status":"partial_review",
            "confidence_assessment":{"tier":"qualified_review","label":"Cần đối chiếu dị bản/quy thuộc"},
        })
        self.assertEqual(qualified["state"]["posture"],"qualified")
        self.assertEqual(qualified["state"]["next_action"],"answer_with_caveat")
        self.assertEqual(qualified["state"]["confidence_tier"],"qualified_review")

        insufficient=self.call(reflection={
            "status":"abstain",
            "confidence_assessment":{"tier":"insufficient_evidence","label":"Chưa đủ bằng chứng"},
        })
        self.assertEqual(insufficient["state"]["posture"],"insufficient_evidence")
        self.assertEqual(insufficient["state"]["next_action"],"ask_clarifying_question_or_abstain")

if __name__ == "__main__":
    unittest.main()
