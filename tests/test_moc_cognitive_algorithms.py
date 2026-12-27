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


if __name__ == "__main__":
    unittest.main()
