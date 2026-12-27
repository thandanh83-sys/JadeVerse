"""Bounded deterministic school computation engines.

The registry exposes explicit, auditable capabilities. Unsupported problem forms
are rejected instead of being approximated or silently routed to another solver.
Only Python's standard library is used.
"""
from __future__ import annotations

import ast
import math
import re
from fractions import Fraction
from typing import Any

VERSION = "moc.computation-engine.v1"


def _q(value: str) -> Fraction:
    return Fraction(value.strip())


def _out(value: Fraction) -> dict[str, Any]:
    return {"numerator": value.numerator, "denominator": value.denominator,
            "exact": str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}",
            "decimal": float(value)}


def _poly(node: ast.AST, var: str = "x") -> list[Fraction]:
    """Return ascending polynomial coefficients, supporting degree <= 2."""
    if isinstance(node, ast.Expression):
        return _poly(node.body, var)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return [Fraction(str(node.value))]
    if isinstance(node, ast.Name) and node.id == var:
        return [Fraction(0), Fraction(1)]
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        p = _poly(node.operand, var)
        return p if isinstance(node.op, ast.UAdd) else [-v for v in p]
    if isinstance(node, ast.BinOp):
        a, b = _poly(node.left, var), _poly(node.right, var)
        if isinstance(node.op, (ast.Add, ast.Sub)):
            sign = 1 if isinstance(node.op, ast.Add) else -1
            n = max(len(a), len(b))
            return [(a[i] if i < len(a) else 0) + sign * (b[i] if i < len(b) else 0) for i in range(n)]
        if isinstance(node.op, ast.Mult):
            result = [Fraction(0)] * (len(a) + len(b) - 1)
            for i, x in enumerate(a):
                for j, y in enumerate(b):
                    result[i + j] += x * y
            if len(result) > 3 and any(result[3:]):
                raise ValueError("polynomial degree greater than two is unsupported")
            return result[:3]
        if isinstance(node.op, ast.Div) and len(b) == 1 and b[0] != 0:
            return [x / b[0] for x in a]
        if isinstance(node.op, ast.Pow) and len(b) == 1 and b[0].denominator == 1 and 0 <= b[0] <= 2:
            power = b[0].numerator
            result = [Fraction(1)]
            for _ in range(power):
                expanded = [Fraction(0)] * (len(result) + len(a) - 1)
                for i, x in enumerate(result):
                    for j, y in enumerate(a):
                        expanded[i+j] += x*y
                result = expanded
            if len(result) > 3 and any(result[3:]):
                raise ValueError("polynomial degree greater than two is unsupported")
            return result[:3]
    raise ValueError("unsupported polynomial syntax")


def solve_quadratic(equation: str) -> dict[str, Any]:
    if equation.count("=") != 1 or len(equation) > 512:
        raise ValueError("equation must contain exactly one equals sign")
    left, right = equation.split("=")
    a = _poly(ast.parse(left, mode="eval"))
    b = _poly(ast.parse(right, mode="eval"))
    c = [(a[i] if i < len(a) else 0) - (b[i] if i < len(b) else 0) for i in range(3)]
    c0, c1, c2 = c
    if c2 == 0:
        raise ValueError("equation is not quadratic")
    d = c1*c1 - 4*c2*c0
    if d < 0:
        return {"status": "no_real_roots", "discriminant": str(d), "method": "exact_discriminant"}
    # Exact rational square root when numerator and denominator are perfect squares.
    sn, sd = math.isqrt(d.numerator), math.isqrt(d.denominator)
    if sn*sn == d.numerator and sd*sd == d.denominator:
        root = Fraction(sn, sd)
        roots = sorted({(-c1-root)/(2*c2), (-c1+root)/(2*c2)})
        return {"status": "real_roots", "roots": [_out(x) for x in roots],
                "discriminant": str(d), "method": "exact_quadratic_formula"}
    return {"status": "real_roots_irrational", "discriminant": str(d),
            "approx_roots": [(-float(c1)-math.sqrt(float(d)))/(2*float(c2)),
                             (-float(c1)+math.sqrt(float(d)))/(2*float(c2))],
            "method": "quadratic_formula_numeric"}


def solve_linear_system(equations: list[str]) -> dict[str, Any]:
    """Solve 2x2 systems with x/y and exact rational coefficients."""
    if len(equations) != 2:
        raise ValueError("only two-equation, two-variable systems are supported")
    rows = []
    for equation in equations:
        if equation.count("=") != 1:
            raise ValueError("each equation requires exactly one equals sign")
        left, right = equation.split("=")
        # Reuse the polynomial parser with y substituted as a second symbol is
        # intentionally avoided; accept only explicit ax+by=c notation.
        match = re.fullmatch(r"\s*([+-]?\d*)\s*x\s*([+-]\s*\d*)\s*y\s*=\s*([+-]?\s*\d+(?:/\d+)?)\s*", equation.replace(" ", ""))
        if not match:
            raise ValueError("use explicit linear form ax+by=c with integer coefficients")
        ax, by, rhs = match.groups()
        def coeff(s: str) -> Fraction:
            s=s.replace(" ", "")
            if s in ("", "+"): return Fraction(1)
            if s == "-": return Fraction(-1)
            return Fraction(s)
        rows.append([coeff(ax), coeff(by), Fraction(rhs)])
    (a,b,c),(d,e,f)=rows
    det=a*e-b*d
    if det == 0:
        return {"status": "dependent_or_inconsistent", "solution": None}
    x=(c*e-b*f)/det
    y=(a*f-c*d)/det
    return {"status":"unique_solution","x":_out(x),"y":_out(y),"method":"exact_gaussian_elimination_2x2"}


def solve_geometry(kind: str, values: list[str]) -> dict[str, Any]:
    v=[_q(x) for x in values]
    if any(x < 0 for x in v):
        raise ValueError("lengths must be non-negative")
    if kind == "rectangle_area" and len(v)==2:
        return {"status":"completed","area":_out(v[0]*v[1]),"unit":"square units"}
    if kind == "triangle_area" and len(v)==2:
        return {"status":"completed","area":_out(v[0]*v[1]/2),"unit":"square units","assumption":"second value is the perpendicular height"}
    if kind == "circle_area" and len(v)==1:
        return {"status":"completed","area_expression":f"{v[0]**2}*pi","radius":_out(v[0]),"method":"A=pi*r^2"}
    raise ValueError("supported geometry: rectangle, base-height triangle, circle")


def differentiate_polynomial(expression: str) -> dict[str, Any]:
    p=_poly(ast.parse(expression, mode="eval"))
    derivative=[(i*p[i]) for i in range(1,len(p))]
    return {"status":"completed","variable":"x","derivative_coefficients_ascending":[str(x) for x in derivative],
            "method":"symbolic_polynomial_power_rule","scope":"polynomials of degree at most two"}


def integrate_polynomial(expression: str) -> dict[str, Any]:
    p=_poly(ast.parse(expression, mode="eval"))
    integral=[Fraction(0)]+[p[i]/(i+1) for i in range(len(p))]
    return {"status":"completed","variable":"x","antiderivative_coefficients_ascending":[str(x) for x in integral],
            "constant_of_integration":"C","method":"symbolic_polynomial_power_rule",
            "scope":"polynomials of degree at most two"}


def dispatch_domain(query: str) -> dict[str, Any] | None:
    raw=str(query or "").strip()
    q=raw.casefold()
    try:
        m=re.search(r"(?:giải|solve)\s+(?:phương trình\s+)?(?:bậc hai|quadratic)\s*[:：]?\s*(.+)",q)
        if m:
            return {"version":VERSION,"status":"completed","domain":"algebra","solver":"quadratic", "query":raw,"result":solve_quadratic(m.group(1).replace("^","**"))}
        m=re.search(r"(?:đạo hàm|differentiate)\s*[:：]?\s*(.+)",q)
        if m:
            return {"version":VERSION,"status":"completed","domain":"calculus","solver":"polynomial_derivative","query":raw,"result":differentiate_polynomial(m.group(1).replace("^","**"))}
        m=re.search(r"(?:nguyên hàm|tích phân bất định|integrate)\s*[:：]?\s*(.+)",q)
        if m:
            return {"version":VERSION,"status":"completed","domain":"calculus","solver":"polynomial_antiderivative","query":raw,"result":integrate_polynomial(m.group(1).replace("^","**"))}
        m=re.search(r"(?:diện tích hình chữ nhật|rectangle area)\s*[:：]?\s*(\d+(?:/\d+)?)\s*[x×, ]\s*(\d+(?:/\d+)?)",q)
        if m:
            return {"version":VERSION,"status":"completed","domain":"geometry","solver":"rectangle_area","query":raw,"result":solve_geometry("rectangle_area",list(m.groups()))}
        if any(k in q for k in ("vật lý","physics","hóa học","hoa hoc","chemistry","lượng giác","trigonometry")):
            return {"version":VERSION,"status":"unsupported","domain":"physics_chemistry_trigonometry","query":raw,
                    "reason":"Domain detected, but this problem form is not yet implemented in the deterministic solver registry."}
    except (ValueError, SyntaxError, ZeroDivisionError, OverflowError) as exc:
        return {"version":VERSION,"status":"invalid_or_unsupported","query":raw,"reason":str(exc)}
    return None


SOLVER_REGISTRY = {
    "algebra.quadratic": solve_quadratic,
    "algebra.linear_system_2x2": solve_linear_system,
    "geometry.area": solve_geometry,
    "calculus.polynomial_derivative": differentiate_polynomial,
    "calculus.polynomial_antiderivative": integrate_polynomial,
}
