from fractions import Fraction

from moc.agent.computation_engine import (
    differentiate_polynomial,
    integrate_polynomial,
    solve_geometry,
    solve_linear_system,
    solve_quadratic,
)
from moc.agent.reasoning_dispatch import dispatch_computation


def test_quadratic_exact_roots():
    result = solve_quadratic("x^2 - 5*x + 6 = 0")
    assert result["status"] == "real_roots"
    assert [item["exact"] for item in result["roots"]] == ["2", "3"]


def test_quadratic_irrational_roots_are_not_falsely_exact():
    result = solve_quadratic("x^2 - 2 = 0")
    assert result["status"] == "real_roots_irrational"
    assert result["discriminant"] == "8"


def test_two_by_two_linear_system():
    result = solve_linear_system(["2x+1y=5", "1x-1y=1"])
    assert result["status"] == "unique_solution"
    assert result["x"]["exact"] == "2"
    assert result["y"]["exact"] == "1"


def test_geometry_rectangle_area_exact():
    result = solve_geometry("rectangle_area", ["3/2", "4"])
    assert result["area"]["exact"] == "6"


def test_polynomial_calculus():
    derivative = differentiate_polynomial("3*x^2 + 2*x + 1")
    integral = integrate_polynomial("2*x + 4")
    assert derivative["derivative_coefficients_ascending"] == ["2", "6"]
    assert integral["antiderivative_coefficients_ascending"] == ["0", "4", "1"]


def test_dispatch_routes_quadratic_without_touching_literary_queries():
    result = dispatch_computation("Giải phương trình bậc hai: x^2 - 5x + 6 = 0")
    assert result["domain"] == "algebra"
    assert result["result"]["status"] == "real_roots"
    ordinary = dispatch_computation("Phân tích hình ảnh con thuyền trong thơ")
    assert ordinary["status"] == "no_computation_intent"


def test_known_but_unimplemented_domain_is_explicitly_unsupported():
    result = dispatch_computation("Giải bài vật lý về chuyển động")
    assert result["status"] == "unsupported"
