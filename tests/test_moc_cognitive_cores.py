import unittest

from moc.agent.evidence_algorithms import LikelihoodSignal
from moc.agent.probabilistic_algorithms import PlattCalibrator
from moc.agent.cores import EvidenceCore, ProbabilisticCore, UncertaintyCore


class IndependentCognitiveCoreTests(unittest.TestCase):
    def test_probabilistic_core_is_reproducible_and_auditable(self):
        core = ProbabilisticCore()
        signals = [LikelihoodSignal("ev-1", 3.0, "source-a", "book-a")]
        first = core.evaluate(0.4, signals)
        second = core.evaluate(0.4, signals)
        self.assertEqual(first.input_digest, second.input_digest)
        self.assertEqual(first.output["posterior"], second.output["posterior"])
        self.assertFalse(first.calibrated)
        self.assertIsNone(first.output["calibrated_probability"])
        self.assertFalse(core.audit()["store_dependency"])

    def test_probabilistic_core_requires_fitted_calibrator(self):
        calibrator = PlattCalibrator(1.0, 0.0, False)
        with self.assertRaises(ValueError):
            ProbabilisticCore().evaluate(0.5, [], calibrator=calibrator)

    def test_evidence_core_deduplicates_ids_and_does_not_claim_truth(self):
        result = EvidenceCore().fuse_rankings([["a", "b"], ["b", "c"]], rrf_k=1)
        rows = result.output["ranked_evidence"]
        self.assertEqual([row["evidence_id"] for row in rows], ["b", "a", "c"])
        self.assertFalse(result.output["truth_verified"])

    def test_uncertainty_core_reports_entropy_and_simulation(self):
        result = UncertaintyCore().assess(0.5, simulation_draws=[0.2, 0.4, 0.6])
        self.assertAlmostEqual(result.output["binary_entropy_bits"], 1.0)
        self.assertEqual(result.output["simulation_summary"]["count"], 3)
        self.assertFalse(result.calibrated)

    def test_core_result_digest_is_stable(self):
        left = EvidenceCore().fuse_rankings([["x", "y"]])
        right = EvidenceCore().fuse_rankings([["x", "y"]])
        self.assertEqual(left.input_digest, right.input_digest)


if __name__ == "__main__":
    unittest.main()
