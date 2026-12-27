"""Conservative natural-language routing into Mộc's deterministic math engine.

Only explicit calculation/solve cues are executable. Ordinary questions stay on
their normal retrieval route; unsupported expressions are reported, never guessed.
"""
from __future__ import annotations

import ast
import re
import unicodedata
from typing import Any

from .cognitive_algorithms import evaluate_expression, solve_linear_equation
from .computation_engine import dispatch_domain


def _normalise(value: str) -> str:
    text = str(value or "").replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFKD", text).casefold()
    return "".join(char for char in text if not unicodedata.combining(char))


def _clean_expression(value: str) -> str:
    expression = str(value or "").strip()
    expression = expression.rstrip("?!;").strip()
    expression = re.sub(r"^(?:la|bang)\s+", "", expression, flags=re.I)
    replacements = (
        (r"\bnhan\s+voi\b|\bnhan\b", "*"),
        (r"\bchia\s+cho\b|\bchia\b", "/"),
        (r"\bcong\b", "+"),
        (r"\btru\b", "-"),
        (r"\bmu\b", "**"),
        (r"\^", "**"),
        (r"[×·]", "*"),
        (r"÷", "/"),
        (r"−", "-"),
        (r"＝", "="),
    )
    for pattern, replacement in replacements:
        expression = re.sub(pattern, replacement, expression, flags=re.I)
    # Conventional school notation: 2x and 3(x + 1) mean multiplication.
    expression = re.sub(r"(?<=\d)\s*([A-Za-z])", r"*\1", expression)
    expression = re.sub(r"(?<=[A-Za-z0-9)])\s*(?=\()", "*", expression)
    expression = re.sub(r"(?<=\))\s*(?=[A-Za-z0-9])", "*", expression)
    return expression.strip().rstrip(".")


def _variables(equation: str) -> tuple[str, ...]:
    """Extract candidate identifiers without evaluating either side."""
    if not isinstance(equation, str) or equation.count("=") != 1:
        raise ValueError("equation must contain exactly one equals sign")
    names = set()
    for part in equation.split("=", 1):
        # The expression has already been reduced to a bounded arithmetic
        # grammar. Identifier scanning avoids AST indentation edge cases and
        # does not execute or evaluate user input.
        names.update(re.findall(r"(?<![A-Za-z0-9_])[A-Za-z_][A-Za-z0-9_]*", part.strip()))
    return tuple(sorted(names))


def dispatch_computation(query: str) -> dict[str, Any]:
    """Route explicit Vietnamese/English arithmetic or linear-equation requests."""
    raw = str(query or "").strip()
    domain_result = dispatch_domain(raw)
    if domain_result is not None:
        return domain_result
    normalized = _normalise(raw)

    equation_cues = (
        r"^\s*(?:hay\s+)?giai\s+phuong\s+trinh\s+",
        r"^\s*(?:hay\s+)?giai\s+(?=[^=]{0,256}=)",
        r"^\s*solve\s+(?:(?:the\s+)?(?:linear\s+)?equation\s+)",
        r"^\s*solve\s+(?=[^=]{0,256}=)",
    )
    for cue in equation_cues:
        match = re.match(cue, normalized, flags=re.I)
        if match:
            expression = _clean_expression(normalized[match.end():])
            if expression.count("=") != 1:
                return {
                    "version": "moc.computation-dispatch.v1",
                    "status": "invalid_request", "route": "linear_equation",
                    "query": raw, "reason": "equation_requires_exactly_one_equals_sign",
                }
            try:
                variables = _variables(expression)
                if len(variables) != 1:
                    return {
                        "version": "moc.computation-dispatch.v1",
                        "status": "unsupported", "route": "linear_equation",
                        "query": raw, "reason": "requires_exactly_one_variable",
                    }
                result = solve_linear_equation(expression, variable=variables[0])
                return {
                    "version": "moc.computation-dispatch.v1",
                    "status": "completed", "route": "linear_equation",
                    "query": raw, "result": result,
                    "limits": ["Only one-variable linear equations are supported.",
                               "No unstated conditions are inferred."],
                }
            except (SyntaxError, TypeError, ValueError, ZeroDivisionError) as exc:
                return {
                    "version": "moc.computation-dispatch.v1",
                    "status": "unsupported", "route": "linear_equation",
                    "query": raw, "reason": str(exc),
                }

    arithmetic_cues = (
        r"^\s*(?:hay\s+)?tinh\s+(?:gia\s+tri\s+cua\s+)?",
        r"^\s*(?:calculate|compute|evaluate)\s+",
        r"^\s*what\s+is\s+",
        r"^\s*ket\s+qua\s+cua\s+",
        r"^\s*bao\s+nhieu\s+la\s+",
    )
    for cue in arithmetic_cues:
        match = re.match(cue, normalized, flags=re.I)
        if match:
            expression = _clean_expression(normalized[match.end():])
            # Do not mistake ordinary Vietnamese phrases such as "tính năng"
            # for arithmetic. Arithmetic must begin with an explicit numeric term.
            if not re.match(r"^[0-9(+-]", expression):
                continue
            try:
                result = evaluate_expression(expression)
                return {
                    "version": "moc.computation-dispatch.v1",
                    "status": "completed", "route": "exact_arithmetic",
                    "query": raw, "result": result,
                    "limits": ["Only explicit numeric arithmetic is evaluated.",
                               "The result does not validate the real-world meaning of inputs."],
                }
            except (SyntaxError, TypeError, ValueError, ZeroDivisionError, OverflowError) as exc:
                return {
                    "version": "moc.computation-dispatch.v1",
                    "status": "invalid_or_unsupported", "route": "exact_arithmetic",
                    "query": raw, "reason": str(exc),
                }

    return {
        "version": "moc.computation-dispatch.v1",
        "status": "no_computation_intent", "route": "normal_reasoning",
        "query": raw,
        "reason": "No explicit calculation or equation-solving cue was detected.",
    }
