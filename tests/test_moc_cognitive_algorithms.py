import unittest
from fractions import Fraction

from moc.agent.cognitive_algorithms import (
    evaluate_expression, solve_linear_equation, run_cognitive_pipeline,
)
from moc.agent.reasoning_algorithms import Rule


class CognitiveAlgorithmTests(unittest.TestCase):
    def test_exact_arithmetic_avoids_binary_float_error(self):
        result = evaluate_expression("0.1 + 0.2")
        self.assertEqual(result["exact"], "3/10")
        self.assertEqual(result["decimal"], 0.3)

    def test_arithmetic_rejects_names_calls_and_complexity(self):
        for expression in ("__import__('os')", "x + 1", "1 / 0"):
            with self.subTest(expression=expression):
                with self.assertRaises((ValueError, ZeroDivisionError)):
                    evaluate_expression(expression)

    def test_linear_equation(self):
        result = solve_linear_equation("2*x + 3 = 11")
        self.assertEqual(result["status"], "unique_solution")
        self.assertEqual(result["exact"], "4")

    def test_linear_equation_handles_fraction_and_degenerate_cases(self):
        self.assertEqual(solve_linear_equation("x/2 = 3")["exact"], "6")
        self.assertEqual(solve_linear_equation("2*x = 2*x")["status"], "identity")
        self.assertEqual(solve_linear_equation("2*x = 2*x + 1")["status"], "inconsistent")
        with self.assertRaises(ValueError):
            solve_linear_equation("x*x = 4")

    def test_cognitive_pipeline_keeps_deduction_and_evidence_distinct(self):
        result = run_cognitive_pipeline(
            facts=["a"], rules=[Rule("r1", ("a",), "b")],
            calculations=["7 * 8"], equations=["3*x = 12"],
            claim_ids=["c1", "c2"], supported_by={"c1": ["e1"]},
        )
        self.assertIn("b", result["deduction"]["facts"])
        self.assertEqual(result["calculations"][0]["exact"], "56")
        self.assertEqual(result["equations"][0]["exact"], "4")
        self.assertEqual(result["evidence_coverage"]["coverage_ratio"], 0.5)
        self.assertFalse(result["evidence_coverage"]["semantic_entailment_verified"])


    def test_forward_chain_preserves_legacy_mapping_and_all_provenance(self):
        from moc.agent.reasoning_algorithms import forward_chain

        result = forward_chain(
            ["a", "b"],
            [
                Rule("r1", ("a",), "c"),
                Rule("r2", ("b",), "c"),
            ],
        )
        self.assertEqual(result["derived"], {"c": ["r1", "r2"]})
        self.assertEqual(result["derivation_sources"], {"c": ["r1", "r2"]})
        self.assertEqual(len(result["trace"]), 2)
        self.assertTrue(result["complete"])

    def test_forward_chain_reports_resource_limit_instead_of_claiming_completion(self):
        from moc.agent.reasoning_algorithms import forward_chain

        result = forward_chain(
            ["a"],
            [
                Rule("z_derive_b", ("a",), "b"),
                Rule("a_derive_c", ("b",), "c"),
            ],
            max_rounds=1,
        )
        self.assertEqual(result["termination"], "max_rounds_reached")
        self.assertFalse(result["complete"])
        self.assertIn("b", result["facts"])
        self.assertNotIn("c", result["facts"])

    def test_forward_chain_rejects_duplicate_rule_ids_and_invalid_limits(self):
        from moc.agent.reasoning_algorithms import forward_chain

        with self.assertRaises(ValueError):
            forward_chain(
                ["a"],
                [Rule("same", ("a",), "b"), Rule("same", ("a",), "c")],
            )
        with self.assertRaises(ValueError):
            forward_chain(["a"], [], max_facts=0)

    def test_large_exact_result_does_not_overflow_decimal_projection(self):
        result = evaluate_expression("9" * 512)
        self.assertIsNone(result["decimal"])
        self.assertFalse(result["decimal_available"])
        self.assertTrue(result["exact"].startswith("9"))

    def test_linear_solver_accepts_selected_variable_and_rejects_other_names(self):
        self.assertEqual(
            solve_linear_equation("3*y - 2 = 10", variable="y")["exact"], "4"
        )
        with self.assertRaises(ValueError):
            solve_linear_equation("x + y = 5")


    def test_evidence_generator_is_consumed_once_for_both_audits(self):
        evidence_ids = (item for item in ["source-1", "source-2"])
        result = run_cognitive_pipeline(
            claim_ids=["claim-1"],
            supported_by={"claim-1": evidence_ids},
        )
        self.assertEqual(
            result["claim_mapping"]["claims"][0]["evidence_ids"],
            ("source-1", "source-2"),
        )
        self.assertEqual(
            result["evidence_coverage"]["claims"][0]["evidence_ids"],
            ("source-1", "source-2"),
        )

    def test_evidence_mapping_rejects_invalid_container(self):
        with self.assertRaises(TypeError):
            run_cognitive_pipeline(claim_ids=["claim-1"], supported_by=["not-a-map"])


if __name__ == "__main__":
    unittest.main()
