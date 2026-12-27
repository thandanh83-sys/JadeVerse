"""Auditable feedback aggregation and exploration policies."""
from __future__ import annotations

import math
from typing import Mapping, Sequence

from .probabilistic_algorithms import BetaPosterior, beta_binomial_posterior


def posterior_from_feedback(
    positive: int, negative: int, *, prior_alpha: float = 1.0, prior_beta: float = 1.0
) -> BetaPosterior:
    """Estimate a Bernoulli feedback rate; feedback is not ground-truth relevance."""
    return beta_binomial_posterior(
        positive, negative, alpha=prior_alpha, beta=prior_beta
    )


def upper_confidence_bound(
    counts: Mapping[str, int],
    rewards: Mapping[str, float],
    *,
    total_observations: int | None = None,
    exploration: float = 2.0,
) -> dict[str, float]:
    """UCB1 scores for choosing which candidate to collect more feedback about."""
    if not counts:
        return {}
    c = float(exploration)
    if not math.isfinite(c) or c < 0:
        raise ValueError("exploration must be finite and non-negative")
    if set(counts) - set(rewards):
        raise ValueError("every candidate needs a reward total")
    total = sum(counts.values()) if total_observations is None else int(total_observations)
    if total <= 0:
        raise ValueError("total_observations must be positive")
    output = {}
    for key in sorted(counts):
        n = counts[key]
        reward = float(rewards[key])
        if isinstance(n, bool) or not isinstance(n, int) or n <= 0:
            raise ValueError("each candidate count must be a positive integer")
        if not math.isfinite(reward) or reward < 0:
            raise ValueError("reward totals must be finite and non-negative")
        mean = reward / n
        bonus = math.sqrt(c * math.log(max(total, n)) / n)
        output[key] = mean + bonus
    return output


def deterministic_feedback_update(
    current: Mapping[str, float], positive: Sequence[str], negative: Sequence[str],
    *, step: float = 0.1, lower: float = -1.0, upper: float = 1.0
) -> dict[str, float]:
    """Bounded additive preference update; keeps feedback separate from evidence."""
    rate = float(step)
    lo, hi = float(lower), float(upper)
    if not all(math.isfinite(x) for x in (rate, lo, hi)) or rate < 0 or lo > hi:
        raise ValueError("invalid update bounds")
    result = {str(key): float(value) for key, value in current.items()}
    if any(not math.isfinite(value) for value in result.values()):
        raise ValueError("current values must be finite")
    for key in positive:
        name = str(key)
        result[name] = min(hi, result.get(name, 0.0) + rate)
    for key in negative:
        name = str(key)
        result[name] = max(lo, result.get(name, 0.0) - rate)
    return dict(sorted(result.items()))
