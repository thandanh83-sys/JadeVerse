import unittest

from moc.agent.evaluation import evaluate_retrieval


class RetrievalEvaluationTests(unittest.TestCase):
    def test_labelled_metrics_and_latency_are_reported_without_reranking(self):
        responses = {
            "query one": {
                "literary_evidence": [
                    {"canonical_id": "work-a"},
                    {"canonical_id": "work-c"},
                ],
                "results": [],
            },
            "query two": {
                "results": [
                    {"canonical_id": "internal.py", "evidence_type": "internal_file"},
                ],
            },
        }
        ticks = iter((0.0, 0.002, 1.0, 1.004))
        report = evaluate_retrieval(
            lambda query: responses[query],
            [
                {"query": "query one", "relevant_ids": ["work-a", "work-b"]},
                {"query": "query two", "relevant_ids": ["work-z"]},
            ],
            k_values=(1, 2),
            clock=lambda: next(ticks),
        )

        self.assertEqual(report["case_count"], 2)
        self.assertEqual(report["metrics"]["mrr"], 0.5)
        self.assertEqual(report["metrics"]["coverage"], 0.5)
        self.assertEqual(report["metrics"]["zero_evidence_rate"], 0.5)
        self.assertEqual(report["metrics"]["recall@1"], 0.25)
        self.assertEqual(report["metrics"]["precision@1"], 0.5)
        self.assertEqual(report["metrics"]["ndcg@1"], 0.5)
        self.assertAlmostEqual(report["metrics"]["mean_latency_ms"], 3.0)
        self.assertTrue(report["ground_truth_required"])
        self.assertFalse(report["ranking_modified"])

    def test_uses_only_literary_items_from_unified_stream(self):
        report = evaluate_retrieval(
            lambda _query: {
                "results": [
                    {"canonical_id": "internal.py", "evidence_type": "internal_file"},
                    {"canonical_id": "work-a", "evidence_type": "literary"},
                    {"canonical_id": "turn-1", "evidence_type": "conversation"},
                ],
            },
            [{"query": "find work", "relevant_ids": ["work-a"]}],
            k_values=(1,),
        )
        self.assertEqual(report["cases"][0]["retrieved_literary_ids"], ["work-a"])
        self.assertEqual(report["metrics"]["recall@1"], 1.0)

    def test_requires_labelled_cases(self):
        with self.assertRaises(ValueError):
            evaluate_retrieval(lambda _query: {}, [])
        with self.assertRaises(ValueError):
            evaluate_retrieval(
                lambda _query: {},
                [{"query": "unlabelled", "relevant_ids": []}],
            )


if __name__ == "__main__":
    unittest.main()
