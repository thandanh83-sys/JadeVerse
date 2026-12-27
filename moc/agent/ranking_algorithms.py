"""Candidate ranking and diversification algorithms; does not alter Store v1.2."""
from __future__ import annotations

import math
from typing import Mapping, Sequence

from .text_algorithms import jaccard_similarity


def minmax_normalize(values: Sequence[float]) -> list[float]:
    if not values:
        return []
    numbers = [float(v) for v in values]
    if any(not math.isfinite(v) for v in numbers):
        raise ValueError("scores must be finite")
    low, high = min(numbers), max(numbers)
    if high == low:
        return [1.0 if high > 0 else 0.0 for _ in numbers]
    return [(v-low)/(high-low) for v in numbers]


def weighted_score(features: Mapping[str, float], weights: Mapping[str, float]) -> float:
    if set(features) - set(weights):
        raise ValueError("every feature must have an explicit weight")
    score = 0.0
    for name, value in features.items():
        x, w = float(value), float(weights[name])
        if not math.isfinite(x) or not math.isfinite(w):
            raise ValueError("features and weights must be finite")
        score += x * w
    return score


def maximal_marginal_relevance(
    candidates: Sequence[str],
    relevance: Mapping[str, float],
    terms: Mapping[str, Sequence[str]],
    *,
    lambda_relevance: float = 0.7,
    limit: int | None = None,
) -> list[tuple[str, float]]:
    """Greedy MMR with lexical-set redundancy and deterministic tie-breaking."""
    lam = float(lambda_relevance)
    if not math.isfinite(lam) or not 0 <= lam <= 1:
        raise ValueError("lambda_relevance must be in [0, 1]")
    unique = list(dict.fromkeys(str(item) for item in candidates))
    if limit is not None and limit < 0:
        raise ValueError("limit must be non-negative")
    remaining = set(unique)
    selected: list[str] = []
    output: list[tuple[str, float]] = []
    while remaining and (limit is None or len(selected) < limit):
        best_id, best_score = None, -math.inf
        for item in sorted(remaining):
            rel = float(relevance.get(item, 0.0))
            if not math.isfinite(rel):
                raise ValueError("relevance values must be finite")
            redundancy = max(
                (jaccard_similarity(terms.get(item, ()), terms.get(chosen, ()))
                 for chosen in selected),
                default=0.0,
            )
            score = lam * rel - (1-lam) * redundancy
            if score > best_score:
                best_id, best_score = item, score
        selected.append(best_id)
        remaining.remove(best_id)
        output.append((best_id, best_score))
    return output


def rank_biased_overlap(
    left: Sequence[str], right: Sequence[str], *, persistence: float = 0.9
) -> float:
    """Finite-list RBO estimate for comparing two ranked result lists."""
    p = float(persistence)
    if not math.isfinite(p) or not 0 <= p < 1:
        raise ValueError("persistence must be in [0, 1)")
    depth = max(len(left), len(right))
    if depth == 0:
        return 1.0
    seen_a: set[str] = set()
    seen_b: set[str] = set()
    total = 0.0
    for d in range(1, depth + 1):
        if d <= len(left):
            seen_a.add(left[d-1])
        if d <= len(right):
            seen_b.add(right[d-1])
        overlap = len(seen_a & seen_b) / d
        total += (1-p) * (p ** (d-1)) * overlap
    return total + (p ** depth) * (len(seen_a & seen_b) / depth)
