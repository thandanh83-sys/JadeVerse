import unittest
from moc.agent.developmental_cognition import DevelopmentalCognitionEngine


class DevelopmentalCognitionTests(unittest.TestCase):
    def run_cycle(self, **overrides):
        data = {
            "query":"Phân tích hình ảnh trong bài thơ","intent":"analysis",
            "perception":{"modality":"text"},"semantic_frame":{
                "speech_act":"request_analysis","subject":"bài thơ","ambiguity_status":"clear",
                "requested_facets":["imagery"],"entities":[{"id":"poem-1","type":"work"}]},
            "memory":{"memory_is_literary_evidence":False},
            "records":[{"id":"poem-1","body":"Một đoạn văn bản."}],
            "evidence_state":{"status":"structurally_ready"},"curiosity":{"knowledge_gaps":[]},
            "reflection":{"status":"passed"},"evidence_validation":{"status":"valid","errors":[]},
            "claim_validation":{"status":"complete","errors":[]},"source_conflicts":{"conflicts":[]},
        }
        data.update(overrides)
        return DevelopmentalCognitionEngine.run(**data)

    def test_three_bounded_cycles(self):
        self.assertEqual(self.run_cycle()["cycles_completed"],3)

    def test_ambiguous_subject_requests_clarification(self):
        r=self.run_cycle(semantic_frame={"ambiguity_status":"detected","entities":[]})
        self.assertEqual(r["decision"],"clarify_subject")

    def test_analysis_without_body_is_prediction_error(self):
        r=self.run_cycle(records=[{"id":"poem-1","body":""}])
        self.assertIn("analysis_requested_but_no_source_body",r["prediction_errors"])

    def test_missing_evidence_seeks_more(self):
        r=self.run_cycle(records=[],evidence_state={"status":"empty"})
        self.assertEqual(r["decision"],"seek_more_evidence")

    def test_conflict_qualifies_answer(self):
        r=self.run_cycle(source_conflicts={"conflicts":[{"id":"x"}]})
        self.assertEqual(r["decision"],"qualify_and_escalate")

    def test_hypotheses_are_not_facts(self):
        self.assertFalse(self.run_cycle()["hypotheses_are_facts"])

    def test_no_automatic_learning_or_mutation(self):
        p=self.run_cycle()["development_policy"]
        self.assertFalse(p["automatic_rule_learning"])
        self.assertFalse(p["automatic_corpus_or_graph_mutation"])
        self.assertTrue(p["human_review_for_learning_changes"])

    def test_no_private_chain_of_thought(self):
        self.assertFalse(self.run_cycle()["private_chain_of_thought_exposed"])


if __name__ == "__main__":
    unittest.main()
