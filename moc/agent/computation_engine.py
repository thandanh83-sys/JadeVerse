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


def _normalise_polynomial_syntax(expression: str) -> str:
    """Accept conventional implicit multiplication such as 5x and 2(x+1)."""
    value = str(expression or "").strip().replace("^", "**")
    value = re.sub(r"(?<=\d)\s*(?=[A-Za-z(])", "*", value)
    value = re.sub(r"(?<=[A-Za-z)])\s*(?=\()", "*", value)
    return value


def solve_quadratic(equation: str) -> dict[str, Any]:
    if equation.count("=") != 1 or len(equation) > 512:
        raise ValueError("equation must contain exactly one equals sign")
    left, right = equation.split("=")
    a = _poly(ast.parse(_normalise_polynomial_syntax(left), mode="eval"))
    b = _poly(ast.parse(_normalise_polynomial_syntax(right), mode="eval"))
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


def solve_trigonometry(function: str, degrees: str) -> dict[str, Any]:
    angle = Fraction(degrees)
    if angle.denominator != 1 or angle < 0 or angle > 360:
        raise ValueError("angle must be an integer degree from 0 to 360")
    table = {
        0: ("0", "1"), 30: ("1/2", "sqrt(3)/2"),
        45: ("sqrt(2)/2", "sqrt(2)/2"), 60: ("sqrt(3)/2", "1/2"),
        90: ("1", "0"), 180: ("0", "-1"), 270: ("-1", "0"), 360: ("0", "1"),
    }
    n = int(angle)
    if n not in table:
        raise ValueError("only standard exact angles 0, 30, 45, 60, 90, 180, 270, 360 are supported")
    sin_value, cos_value = table[n]
    key = function.casefold()
    values = {"sin": sin_value, "cos": cos_value}
    if key == "tan":
        tangent_values = {
            0: "0", 30: "sqrt(3)/3", 45: "1", 60: "sqrt(3)",
            90: None, 180: "0", 270: None, 360: "0",
        }
        tangent = tangent_values[n]
        if tangent is None:
            raise ValueError("tangent is undefined at this angle")
        return {"status":"completed","function":"tan","degrees":n,
                "exact":tangent,"method":"exact_special_angle"}
    if key not in values:
        raise ValueError("function must be sin, cos, or tan")
    return {"status":"completed","function":key,"degrees":n,"exact":values[key],"method":"exact_special_angle"}


def solve_physics(formula: str, values: dict[str, str]) -> dict[str, Any]:
    """Small explicit formula set; units are not inferred."""
    key = formula.casefold()
    if key == "speed":
        distance, time = Fraction(values["distance"]), Fraction(values["time"])
        if time <= 0: raise ValueError("time must be positive")
        return {"status":"completed","quantity":"speed","value":_out(distance/time),"formula":"v=s/t","unit":"distance-unit per time-unit"}
    if key == "ohm_voltage":
        current, resistance = Fraction(values["current"]), Fraction(values["resistance"])
        return {"status":"completed","quantity":"voltage","value":_out(current*resistance),"formula":"V=I*R","unit":"volt if SI inputs are used"}
    if key == "ohm_current":
        voltage, resistance = Fraction(values["voltage"]), Fraction(values["resistance"])
        if resistance == 0: raise ValueError("resistance cannot be zero")
        return {"status":"completed","quantity":"current","value":_out(voltage/resistance),"formula":"I=V/R","unit":"ampere if SI inputs are used"}
    raise ValueError("supported physics formulas: speed, Ohm voltage, Ohm current")


def _formula_atoms(formula: str) -> dict[str, int]:
    tokens = re.findall(r"[A-Z][a-z]?\d*", formula)
    if not tokens or "".join(tokens) != formula:
        raise ValueError("chemical formulas must use element symbols and integer subscripts; parentheses are not yet supported")
    atoms: dict[str, int] = {}
    for token in tokens:
        match = re.fullmatch(r"([A-Z][a-z]?)(\d*)", token)
        assert match
        element, count = match.groups()
        atoms[element] = atoms.get(element, 0) + int(count or "1")
    return atoms


def balance_chemical_equation(equation: str) -> dict[str, Any]:
    import itertools
    if equation.count("->") != 1:
        raise ValueError("equation must use one -> separator")
    left, right = equation.split("->")
    reactants = [x.strip() for x in left.split("+")]
    products = [x.strip() for x in right.split("+")]
    formulas = reactants + products
    if not 2 <= len(formulas) <= 4 or any(not x for x in formulas):
        raise ValueError("balancing supports two to four compounds")
    parsed = [_formula_atoms(x) for x in formulas]
    elements = sorted(set().union(*(x.keys() for x in parsed)))
    best = None
    # Bounded exhaustive integer search; no external chemistry database is used.
    for candidate in itertools.product(range(1, 9), repeat=len(formulas)):
        if any(sum(candidate[i]*parsed[i].get(el,0)*(1 if i < len(reactants) else -1)
                   for i in range(len(formulas))) != 0 for el in elements):
            continue
        gcd = math.gcd(*candidate)
        normalized = tuple(x//gcd for x in candidate)
        if best is None or (sum(normalized), normalized) < (sum(best), best):
            best = normalized
    if best is None:
        return {"status":"no_solution_in_search_bound","search_bound":"coefficients 1..8"}
    return {"status":"balanced","equation":" + ".join(f"{best[i]}{formulas[i]}" for i in range(len(reactants))) +
            " -> " + " + ".join(f"{best[i+len(reactants)]}{formulas[i+len(reactants)]}" for i in range(len(products))),
            "coefficients":list(best),"elements_checked":elements,"method":"bounded_integer_stoichiometric_search"}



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
        m=re.search(r"(?:cân bằng|balance)\s+(?:phương trình hóa học\s*)?[:：]?\s*(.+->.+)",raw,flags=re.IGNORECASE)
        if m:
            return {"version":VERSION,"status":"completed","domain":"chemistry","solver":"stoichiometric_balancer","query":raw,"result":balance_chemical_equation(m.group(1).replace(" ",""))}
        m=re.search(r"(?:sin|cos|tan)\s*\(?\s*(\d+)\s*°?\s*\)?",q)
        if m:
            fn=re.search(r"\b(sin|cos|tan)\b",q).group(1)
            return {"version":VERSION,"status":"completed","domain":"trigonometry","solver":"special_angles","query":raw,"result":solve_trigonometry(fn,m.group(1))}
        m=re.search(r"(?:tốc độ|vận tốc|speed)\s*[:：]?\s*(\d+(?:/\d+)?)\s*(?:m|km)?\s*(?:trong|in|/)\s*(\d+(?:/\d+)?)",q)
        if m:
            return {"version":VERSION,"status":"completed","domain":"physics","solver":"uniform_speed","query":raw,"result":solve_physics("speed",{"distance":m.group(1),"time":m.group(2)})}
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
    "trigonometry.special_angles": solve_trigonometry,
    "physics.formula_set": solve_physics,
    "chemistry.stoichiometric_balancer": balance_chemical_equation,
}
