"""Uncertainty and probabilistic-evaluation utilities for Mộc."""
from __future__ import annotations

import math
from typing import Iterable, Sequence

from .probabilistic_algorithms import _probability


def binary_entropy(probability: float, *, base: float = 2.0) -> float:
    """Shannon entropy in the requested logarithm base; 0 at deterministic ends."""
    p = _probability(probability, "probability")
    base = float(base)
    if not math.isfinite(base) or base <= 0 or base == 1:
        raise ValueError("base must be positive and different from 1")
    if p in (0.0, 1.0):
        return 0.0
    return -(p * math.log(p, base) + (1 - p) * math.log(1 - p, base))


def brier_score(probabilities: Sequence[float], outcomes: Sequence[int]) -> float:
    """Mean squared probability error for binary outcomes; lower is better."""
    if len(probabilities) != len(outcomes) or not probabilities:
        raise ValueError("probabilities and outcomes need equal non-zero length")
    total = 0.0
    for probability, outcome in zip(probabilities, outcomes):
        p = _probability(probability, "probability")
        if isinstance(outcome, bool) or outcome not in (0, 1):
            raise ValueError("outcomes must contain only 0 or 1")
        total += (p - outcome) ** 2
    return total / len(probabilities)


def wilson_interval(successes: int, trials: int, *,
                    z: float = 1.959963984540054) -> tuple[float, float]:
    """Wilson score interval for a binomial proportion (default approx. 95%)."""
    if (isinstance(successes, bool) or isinstance(trials, bool)
            or not isinstance(successes, int) or not isinstance(trials, int)
            or trials <= 0 or not 0 <= successes <= trials):
        raise ValueError("require integer counts with 0 <= successes <= trials and trials > 0")
    z = float(z)
    if not math.isfinite(z) or z <= 0:
        raise ValueError("z must be finite and positive")
    p = successes / trials
    z2 = z * z
    denominator = 1 + z2 / trials
    center = (p + z2 / (2 * trials)) / denominator
    margin = z * math.sqrt((p * (1 - p) / trials) + z2 / (4 * trials * trials)) / denominator
    return max(0.0, center - margin), min(1.0, center + margin)


def monte_carlo_summary(samples: Iterable[float]) -> dict[str, float | int]:
    """Summarize caller-generated simulation draws; no sampler or hidden randomness."""
    values = sorted(float(value) for value in samples)
    if not values or any(not math.isfinite(value) for value in values):
        raise ValueError("samples must be a non-empty sequence of finite numbers")

    def quantile(fraction: float) -> float:
        position = (len(values) - 1) * fraction
        lower = math.floor(position)
        upper = math.ceil(position)
        if lower == upper:
            return values[lower]
        weight = position - lower
        return values[lower] * (1 - weight) + values[upper] * weight

    mean = sum(values) / len(values)
    variance = sum((value - mean) ** 2 for value in values) / len(values)
    return {
        "count": len(values), "mean": mean, "variance": variance,
        "stddev": math.sqrt(variance), "q05": quantile(0.05),
        "median": quantile(0.5), "q95": quantile(0.95),
        "method": "empirical_quantiles_from_supplied_draws",
    }
