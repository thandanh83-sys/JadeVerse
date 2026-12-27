"""Deterministic thinking and exact calculation pipelines for Mộc.

This module composes explicit rules, evidence mapping and safe arithmetic.
It does not generate hidden thoughts, infer unstated facts, or execute Python.
"""
from __future__ import annotations

import ast
import math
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
_MAX_INTEGER_BITS = 4096
_MAX_BATCH_ITEMS = 64


def _checked(value: Fraction) -> Fraction:
    if value.numerator.bit_length() > _MAX_INTEGER_BITS or value.denominator.bit_length() > _MAX_INTEGER_BITS:
        raise ValueError("calculation exceeds the exact-number size limit")
    return value


def _fraction(value: object) -> Fraction:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("only numeric literals are allowed")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError("numeric literals must be finite")
    return _checked(Fraction(str(value)) if isinstance(value, float) else Fraction(value))


def _eval_node(node: ast.AST) -> Fraction:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    if isinstance(node, ast.Constant):
        return _fraction(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY:
        return _checked(_UNARY[type(node.op)](_eval_node(node.operand)))
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY:
        left, right = _eval_node(node.left), _eval_node(node.right)
        if isinstance(node.op, ast.Pow):
            if right.denominator != 1 or abs(right.numerator) > 100:
                raise ValueError("exponent must be an integer with absolute value <= 100")
            if left == 0 and right < 0:
                raise ZeroDivisionError("zero cannot have a negative exponent")
            return _checked(left ** right.numerator)
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)) and right == 0:
            raise ZeroDivisionError("division by zero")
        result = _BINARY[type(node.op)](left, right)
        return _checked(result if isinstance(result, Fraction) else Fraction(result))
    raise ValueError("unsupported expression syntax; only numeric arithmetic is allowed")


def _decimal_or_none(value: Fraction) -> float | None:
    try:
        result = float(value)
    except OverflowError:
        return None
    return result if math.isfinite(result) else None


def _validate_expression_batch(items: Sequence[str], label: str) -> None:
    if len(items) > _MAX_BATCH_ITEMS:
        raise ValueError(f"{label} batch exceeds {_MAX_BATCH_ITEMS} items")
    if any(not isinstance(item, str) for item in items):
        raise TypeError(f"{label} items must be strings")


def evaluate_expression(expression: str) -> dict[str, object]:
    """Evaluate a bounded arithmetic expression exactly using rational numbers."""
    if not isinstance(expression, str):
        raise TypeError("expression must be a string")
    source = expression.strip()
    if not source or len(source) > 512:
        raise ValueError("expression must contain 1..512 characters")
    try:
        tree = ast.parse(source, mode="eval")
    except SyntaxError as exc:
        raise ValueError("invalid arithmetic expression") from exc
    if len(list(ast.walk(tree))) > 128:
        raise ValueError("expression is too complex")
    value = _eval_node(tree)
    decimal = _decimal_or_none(value)
    return {
        "expression": source,
        "numerator": value.numerator,
        "denominator": value.denominator,
        "exact": str(value.numerator) if value.denominator == 1
                 else f"{value.numerator}/{value.denominator}",
        "decimal": decimal,
        "decimal_available": decimal is not None,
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
        return _checked(sign * a), _checked(sign * b)
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY:
        a1, b1 = _linear(node.left, variable)
        a2, b2 = _linear(node.right, variable)
        if isinstance(node.op, ast.Add):
            return _checked(a1 + a2), _checked(b1 + b2)
        if isinstance(node.op, ast.Sub):
            return _checked(a1 - a2), _checked(b1 - b2)
        if isinstance(node.op, ast.Mult):
            if a1 and a2:
                raise ValueError("non-linear equations are not supported")
            return _checked(a1 * b2 + a2 * b1), _checked(b1 * b2)
        if isinstance(node.op, ast.Div):
            if a2 or b2 == 0:
                raise ValueError("divisor must be a non-zero constant")
            return _checked(a1 / b2), _checked(b1 / b2)
    raise ValueError("equation must be linear and use only +, -, *, /")


def solve_linear_equation(equation: str, *, variable: str = "x") -> dict[str, object]:
    """Solve one-variable linear equations exactly; reject nonlinear syntax."""
    if not isinstance(equation, str):
        raise TypeError("equation must be a string")
    source = equation.strip()
    if len(source) > 512 or source.count("=") != 1:
        raise ValueError("equation must contain exactly one '=' and be <=512 characters")
    if not isinstance(variable, str) or not variable.isidentifier():
        raise ValueError("variable must be a valid identifier")
    left, right = (part.strip() for part in source.split("=", 1))
    if not left or not right:
        raise ValueError("both sides of the equation are required")
    try:
        lhs = ast.parse(left, mode="eval")
        rhs = ast.parse(right, mode="eval")
    except SyntaxError as exc:
        raise ValueError("invalid equation syntax") from exc
    if len(list(ast.walk(lhs))) + len(list(ast.walk(rhs))) > 128:
        raise ValueError("equation is too complex")
    la, lb = _linear(lhs, variable)
    ra, rb = _linear(rhs, variable)
    coefficient, constant = _checked(la - ra), _checked(rb - lb)
    if coefficient == 0:
        status = "identity" if constant == 0 else "inconsistent"
        return {
            "equation": source, "status": status, "solution": None,
            "method": "exact_linear_algebra",
        }
    solution = _checked(constant / coefficient)
    decimal = _decimal_or_none(solution)
    return {
        "equation": source, "status": "unique_solution",
        "variable": variable, "numerator": solution.numerator,
        "denominator": solution.denominator,
        "exact": str(solution.numerator) if solution.denominator == 1
                 else f"{solution.numerator}/{solution.denominator}",
        "decimal": decimal, "decimal_available": decimal is not None,
        "method": "exact_linear_algebra",
    }


def run_cognitive_pipeline(
    *, facts: Iterable[str] = (), rules: Sequence[Rule] = (),
    calculations: Sequence[str] = (), equations: Sequence[str] = (),
    claim_ids: Sequence[str] = (),
    supported_by: Mapping[str, Sequence[str]] | None = None,
    max_rounds: int = 20, max_facts: int = 10000,
) -> dict[str, object]:
    """Run a bounded, auditable sequence: derive, calculate, then audit evidence."""
    initial_facts = list(facts)
    calculation_inputs = list(calculations)
    equation_inputs = list(equations)
    claims = list(claim_ids)
    if len(calculation_inputs) > _MAX_BATCH_ITEMS or len(equation_inputs) > _MAX_BATCH_ITEMS:
        raise ValueError(f"calculation and equation batches are limited to {_MAX_BATCH_ITEMS} each")
    _validate_expression_batch(calculation_inputs, "calculation")
    _validate_expression_batch(equation_inputs, "equation")
    derivation = forward_chain(
        initial_facts, rules, max_rounds=max_rounds, max_facts=max_facts
    )
    calculation_results = [evaluate_expression(item) for item in calculation_inputs]
    equation_results = [solve_linear_equation(item) for item in equation_inputs]
    if supported_by is not None and not isinstance(supported_by, Mapping):
        raise TypeError("supported_by must be a mapping of claim IDs to evidence IDs")
    evidence_map: dict[str, tuple[str, ...]] = {}
    for raw_claim_id, raw_evidence_ids in (supported_by or {}).items():
        claim_key = str(raw_claim_id).strip()
        if not claim_key:
            continue
        if isinstance(raw_evidence_ids, str):
            evidence_items = (raw_evidence_ids,)
        else:
            try:
                evidence_items = tuple(raw_evidence_ids)
            except TypeError as exc:
                raise TypeError("each evidence mapping must be an iterable of IDs") from exc
        evidence_map[claim_key] = tuple(
            str(item).strip() for item in evidence_items
            if item is not None and str(item).strip()
        )
    mapping = compare_claims(claims, evidence_map)
    coverage = assess_evidence_coverage(claims, evidence_map)
    complete = bool(derivation["complete"])
    return {
        "version": "moc.cognitive-pipeline.v2",
        "status": "completed" if complete else "partial",
        "stages": [
            "input_validation",
            "bounded_explicit_rule_deduction",
            "exact_arithmetic",
            "linear_equation_solving",
            "claim_evidence_mapping",
            "boundary_and_completion_reporting",
        ],
        "facts": derivation["initial_facts"],
        "deduction": derivation,
        "calculations": calculation_results,
        "equations": equation_results,
        "claim_mapping": mapping,
        "evidence_coverage": coverage,
        "limits": [
            "Only caller-supplied facts and explicit positive Horn rules are used.",
            "A partial deduction means a configured processing limit was reached.",
            "Evidence mapping is structural and does not prove semantic entailment.",
            "Exact arithmetic does not validate the real-world meaning of inputs.",
            "No unstated premise or conclusion is invented.",
        ],
    }
