import unittest

from moc.agent.query_algorithms import build_query_plan, classify_query_shape, extract_exact_phrases
from moc.agent.feedback_algorithms import posterior_from_feedback, upper_confidence_bound, deterministic_feedback_update
from moc.agent.source_algorithms import content_fingerprint, group_duplicate_content, detect_source_family_collisions
from moc.agent.benchmark_algorithms import precision_at_k, recall_at_k, reciprocal_rank, ndcg_at_k, expected_calibration_error


class ExtendedAlgorithmTests(unittest.TestCase):
    def test_query_planning_is_explicit(self):
        plan = build_query_plan('"Đất Nước" Nguyễn Khoa Điềm', aliases={"đất": ["nước"]})
        self.assertEqual(plan.intent_hint, "exact_phrase")
        self.assertEqual(plan.exact_phrases, ("Đất Nước",))
        self.assertTrue(plan.requires_evidence)
        self.assertEqual(classify_query_shape(""), "empty")
        self.assertEqual(extract_exact_phrases("“lục bát”"), ("lục bát",))

    def test_feedback_is_bounded_and_not_truth(self):
        posterior = posterior_from_feedback(8, 2)
        self.assertAlmostEqual(posterior.mean, 0.75)
        scores = upper_confidence_bound({"a": 2, "b": 4}, {"a": 1.0, "b": 2.0})
        self.assertGreater(scores["a"], 0)
        updated = deterministic_feedback_update({}, ["a"], ["b"], step=0.2)
        self.assertEqual(updated, {"a": 0.2, "b": -0.2})

    def test_source_duplicate_detection_does_not_merge(self):
        records = [
            {"id": "a", "body": "Một bài thơ"},
            {"id": "b", "body": " một   bài thơ "},
            {"id": "c", "body": "khác", "source_id": "book-1"},
            {"id": "d", "body": "khác 2", "source_id": "book-1"},
        ]
        self.assertEqual(content_fingerprint("Một bài thơ"), content_fingerprint(" một bài thơ "))
        self.assertEqual(len(group_duplicate_content(records)), 1)
        self.assertEqual(detect_source_family_collisions(records)["book-1"], ("c", "d"))

    def test_benchmark_metrics(self):
        ranked = ["a", "x", "b"]
        relevant = {"a", "b"}
        self.assertAlmostEqual(precision_at_k(ranked, relevant, 2), 0.5)
        self.assertAlmostEqual(recall_at_k(ranked, relevant, 2), 0.5)
        self.assertEqual(reciprocal_rank(ranked, relevant), 1.0)
        self.assertAlmostEqual(ndcg_at_k(["a", "b"], {"a": 2, "b": 1}, 2), 1.0)
        self.assertAlmostEqual(expected_calibration_error([0.9, 0.1], [1, 0]), 0.1)


if __name__ == "__main__":
    unittest.main()
