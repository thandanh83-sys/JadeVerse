"""Deterministic thinking and exact calculation pipelines for Mộc.

This module composes explicit rules, evidence mapping and safe arithmetic.
It does not generate hidden thoughts, infer unstated facts, or execute Python.
"""
from __future__ import annotations

import ast
import operator
from fractions import Fraction
from typing import Iterable, Mapping, Sequence

from .reasoning_algorithms import Rule, forward_chain, compare_claims
from .evidence_algorithms import assess_evidence_coverage


_BINARY = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARY = {ast.UAdd: operator.pos, ast.USub: operator.neg}


def _fraction(value: object) -> Fraction:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("only numeric literals are allowed")
    if isinstance(value, float):
        return Fraction(str(value))
    return Fraction(value)


def _eval_node(node: ast.AST) -> Fraction:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    if isinstance(node, ast.Constant):
        return _fraction(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY:
        return _UNARY[type(node.op)](_eval_node(node.operand))
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY:
        left, right = _eval_node(node.left), _eval_node(node.right)
        if isinstance(node.op, ast.Pow):
            if right.denominator != 1 or abs(right.numerator) > 100:
                raise ValueError("exponent must be an integer with absolute value <= 100")
            if left == 0 and right < 0:
                raise ZeroDivisionError("zero cannot have a negative exponent")
            return left ** right.numerator
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
            raise ZeroDivisionError("division by zero")
        result = _BINARY[type(node.op)](left, right)
        return result if isinstance(result, Fraction) else Fraction(result)
    raise ValueError("unsupported expression syntax; only numeric arithmetic is allowed")


def evaluate_expression(expression: str) -> dict[str, object]:
    """Evaluate a bounded arithmetic expression exactly using rational numbers."""
    source = str(expression).strip()
    if not source or len(source) > 512:
        raise ValueError("expression must contain 1..512 characters")
    try:
        tree = ast.parse(source, mode="eval")
    except SyntaxError as exc:
        raise ValueError("invalid arithmetic expression") from exc
    nodes = list(ast.walk(tree))
    if len(nodes) > 128:
        raise ValueError("expression is too complex")
    value = _eval_node(tree)
    return {
        "expression": source,
        "numerator": value.numerator,
        "denominator": value.denominator,
        "exact": str(value.numerator) if value.denominator == 1
                 else f"{value.numerator}/{value.denominator}",
        "decimal": float(value),
        "method": "exact_fraction_arithmetic",
    }


def _linear(node: ast.AST, variable: str) -> tuple[Fraction, Fraction]:
    """Return (coefficient, constant) for an affine expression."""
    if isinstance(node, ast.Expression):
        return _linear(node.body, variable)
    if isinstance(node, ast.Name) and node.id == variable:
        return Fraction(1), Fraction(0)
    if isinstance(node, ast.Constant):
        return Fraction(0), _fraction(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY:
        a, b = _linear(node.operand, variable)
        sign = 1 if isinstance(node.op, ast.UAdd) else -1
        return sign * a, sign * b
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY:
        a1, b1 = _linear(node.left, variable)
        a2, b2 = _linear(node.right, variable)
        if isinstance(node.op, ast.Add):
            return a1 + a2, b1 + b2
        if isinstance(node.op, ast.Sub):
            return a1 - a2, b1 - b2
        if isinstance(node.op, ast.Mult):
            if a1 and a2:
                raise ValueError("non-linear equations are not supported")
            return a1 * b2 + a2 * b1, b1 * b2
        if isinstance(node.op, ast.Div):
            if a2 or b2 == 0:
                raise ValueError("divisor must be a non-zero constant")
            return a1 / b2, b1 / b2
    raise ValueError("equation must be linear and use only +, -, *, /")


def solve_linear_equation(equation: str, *, variable: str = "x") -> dict[str, object]:
    """Solve one-variable linear equations exactly; reject nonlinear syntax."""
    source = str(equation).strip()
    if len(source) > 512 or source.count("=") != 1:
        raise ValueError("equation must contain exactly one '=' and be <=512 characters")
    if not variable.isidentifier():
        raise ValueError("variable must be a valid identifier")
    left, right = (part.strip() for part in source.split("=", 1))
    try:
        lhs = ast.parse(left, mode="eval")
        rhs = ast.parse(right, mode="eval")
    except SyntaxError as exc:
        raise ValueError("invalid equation syntax") from exc
    if len(list(ast.walk(lhs))) + len(list(ast.walk(rhs))) > 128:
        raise ValueError("equation is too complex")
    la, lb = _linear(lhs, variable)
    ra, rb = _linear(rhs, variable)
    coefficient, constant = la - ra, rb - lb
    if coefficient == 0:
        status = "identity" if constant == 0 else "inconsistent"
        return {"equation": source, "status": status, "solution": None,
                "method": "exact_linear_algebra"}
    solution = constant / coefficient
    return {
        "equation": source, "status": "unique_solution",
        "variable": variable, "numerator": solution.numerator,
        "denominator": solution.denominator,
        "exact": str(solution.numerator) if solution.denominator == 1
                 else f"{solution.numerator}/{solution.denominator}",
        "decimal": float(solution), "method": "exact_linear_algebra",
    }


def run_cognitive_pipeline(
    *, facts: Iterable[str] = (), rules: Sequence[Rule] = (),
    calculations: Sequence[str] = (), equations: Sequence[str] = (),
    claim_ids: Sequence[str] = (),
    supported_by: Mapping[str, Sequence[str]] | None = None,
) -> dict[str, object]:
    """Run an auditable sequence: normalize inputs, derive, calculate, map evidence."""
    initial_facts = sorted(set(str(item) for item in facts))
    derivation = forward_chain(initial_facts, rules)
    calculation_results = [evaluate_expression(item) for item in calculations]
    equation_results = [solve_linear_equation(item) for item in equations]
    mapping = compare_claims(claim_ids, supported_by or {})
    coverage = assess_evidence_coverage(claim_ids, supported_by or {})
    return {
        "version": "moc.cognitive-pipeline.v1",
        "status": "completed",
        "stages": [
            "input_facts",
            "explicit_rule_deduction",
            "exact_arithmetic",
            "linear_equation_solving",
            "claim_evidence_mapping",
            "uncertainty_and_boundary_reporting",
        ],
        "facts": initial_facts,
        "deduction": derivation,
        "calculations": calculation_results,
        "equations": equation_results,
        "claim_mapping": mapping,
        "evidence_coverage": coverage,
        "limits": [
            "Only caller-supplied facts and explicit rules are used.",
            "Evidence mapping is structural and does not prove semantic entailment.",
            "Exact arithmetic does not validate the real-world meaning of inputs.",
            "No unstated premise or conclusion is invented.",
        ],
    }
