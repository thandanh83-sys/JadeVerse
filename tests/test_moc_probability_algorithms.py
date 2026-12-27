import unittest

from moc.agent.probabilistic_algorithms import (
    MultinomialNaiveBayes, PlattCalibrator, bayesian_update,
    beta_binomial_posterior,
)
from moc.agent.evidence_algorithms import (
    LikelihoodSignal, fuse_likelihood_signals, reciprocal_rank_fusion,\n    assess_evidence_coverage, detect_claim_polarity_conflicts,
)
from moc.agent.uncertainty_algorithms import (
    binary_entropy, brier_score, monte_carlo_summary, wilson_interval,
)


class ProbabilityAlgorithmTests(unittest.TestCase):
    def test_bayesian_update(self):
        self.assertAlmostEqual(bayesian_update(0.2, 0.9, 0.1), 0.6923076923)
        with self.assertRaises(ValueError):
            bayesian_update(0.5, 0.0, 0.0)

    def test_beta_binomial_posterior(self):
        result = beta_binomial_posterior(8, 2)
        self.assertAlmostEqual(result.mean, 0.75)
        self.assertEqual(result.observations, 10)
        self.assertGreater(result.variance, 0)

    def test_naive_bayes_is_deterministic_and_normalized(self):
        model = MultinomialNaiveBayes().fit(
            ["thơ lục bát", "bài thơ", "phương trình đại số", "toán học"],
            ["van_hoc", "van_hoc", "toan", "toan"],
        )
        probabilities = model.predict_proba("bài thơ lục bát")
        self.assertEqual(model.predict("bài thơ lục bát"), "van_hoc")
        self.assertAlmostEqual(sum(probabilities.values()), 1.0)
        self.assertEqual(model.classes_, ("toan", "van_hoc"))

    def test_platt_calibrator_fits_binary_labels(self):
        scores = [-3, -2, -1, 1, 2, 3]
        labels = [0, 0, 0, 1, 1, 1]
        model = PlattCalibrator.fit(scores, labels)
        self.assertTrue(model.fitted)
        self.assertLess(model.predict(-2), model.predict(2))
        self.assertTrue(0 < model.predict(0) < 1)

    def test_fusion_deduplicates_and_limits_correlated_signals(self):
        signals = [
            LikelihoodSignal("a", 4.0, "same-source", "book-a"),
            LikelihoodSignal("a", 4.0, "same-source", "book-a"),
            LikelihoodSignal("b", 3.0, "same-source", "book-a"),
            LikelihoodSignal("c", 2.0, "independent-source", "book-b"),
        ]
        result = fuse_likelihood_signals(0.5, signals)
        self.assertEqual(result["unique_signal_count"], 3)
        self.assertEqual(result["selected_signal_count"], 2)
        self.assertEqual(result["selected_evidence_ids"], ["a", "c"])
        self.assertFalse(result["calibrated"])

    def test_evidence_coverage_and_conflict_detection(self):
        coverage = assess_evidence_coverage(["c1", "c2"], {"c1": ["e1", "e1"]})
        self.assertEqual(coverage["coverage_ratio"], 0.5)
        self.assertFalse(coverage["semantic_entailment_verified"])
        conflicts = detect_claim_polarity_conflicts([
            {"claim_id": "c1", "evidence_id": "e1", "source_family": "book-a", "polarity": "support"},
            {"claim_id": "c1", "evidence_id": "e2", "source_family": "book-b", "polarity": "refute"},
            {"claim_id": "c1", "evidence_id": "e3", "source_family": "book-b", "polarity": "refute"},
        ])
        self.assertEqual(conflicts["independent_conflict_count"], 1)
        self.assertFalse(conflicts["truth_decided"])

    def test_conflicting_duplicate_evidence_is_rejected(self):
        signals = [
            LikelihoodSignal("same", 2.0, "source-a", "book-a"),
            LikelihoodSignal("same", 3.0, "source-a", "book-a"),
        ]
        with self.assertRaises(ValueError):
            fuse_likelihood_signals(0.5, signals)

    def test_reciprocal_rank_fusion(self):
        result = reciprocal_rank_fusion([["a", "b"], ["b", "c"]], k=1)
        self.assertEqual(result[0][0], "b")
        self.assertEqual([item[0] for item in result], ["b", "a", "c"])

    def test_uncertainty_and_evaluation_metrics(self):
        self.assertEqual(binary_entropy(0), 0)
        self.assertAlmostEqual(binary_entropy(0.5), 1)
        self.assertAlmostEqual(brier_score([0.9, 0.2], [1, 0]), 0.025)
        low, high = wilson_interval(8, 10)
        self.assertLess(low, 0.8)
        self.assertGreater(high, 0.8)
        summary = monte_carlo_summary([1, 2, 3, 4, 5])
        self.assertEqual(summary["median"], 3)
        self.assertEqual(summary["count"], 5)


if __name__ == "__main__":
    unittest.main()
