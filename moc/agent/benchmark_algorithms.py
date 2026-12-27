"""Offline retrieval and probability evaluation metrics."""
from __future__ import annotations

import math
from typing import Sequence

from .probabilistic_algorithms import _probability


def precision_at_k(ranked: Sequence[str], relevant: set[str], k: int) -> float:
    if k <= 0:
        raise ValueError("k must be positive")
    selected = list(dict.fromkeys(ranked))[:k]
    return sum(item in relevant for item in selected) / k


def recall_at_k(ranked: Sequence[str], relevant: set[str], k: int) -> float:
    if k <= 0:
        raise ValueError("k must be positive")
    if not relevant:
        return 0.0
    selected = list(dict.fromkeys(ranked))[:k]
    return sum(item in relevant for item in selected) / len(relevant)


def reciprocal_rank(ranked: Sequence[str], relevant: set[str]) -> float:
    for index, item in enumerate(ranked, start=1):
        if item in relevant:
            return 1.0 / index
    return 0.0


def ndcg_at_k(ranked: Sequence[str], relevance: dict[str, float], k: int) -> float:
    if k <= 0:
        raise ValueError("k must be positive")
    def gain(item: str, index: int) -> float:
        value = float(relevance.get(item, 0.0))
        if not math.isfinite(value) or value < 0:
            raise ValueError("relevance grades must be finite and non-negative")
        return (2.0 ** value - 1.0) / math.log2(index + 2)
    selected = list(dict.fromkeys(ranked))[:k]
    dcg = sum(gain(item, index) for index, item in enumerate(selected))
    ideal = sorted((float(v) for v in relevance.values()), reverse=True)[:k]
    idcg = sum((2.0 ** value - 1.0) / math.log2(index + 2)
               for index, value in enumerate(ideal))
    return dcg / idcg if idcg else 0.0


def expected_calibration_error(
    probabilities: Sequence[float], outcomes: Sequence[int], *, bins: int = 10
) -> float:
    if len(probabilities) != len(outcomes) or not probabilities:
        raise ValueError("probabilities and outcomes need equal non-zero length")
    if isinstance(bins, bool) or not isinstance(bins, int) or bins <= 0:
        raise ValueError("bins must be a positive integer")
    buckets: list[list[tuple[float, int]]] = [[] for _ in range(bins)]
    for probability, outcome in zip(probabilities, outcomes):
        p = _probability(probability, "probability")
        if isinstance(outcome, bool) or outcome not in (0, 1):
            raise ValueError("outcomes must be binary integers")
        index = min(bins - 1, int(p * bins))
        buckets[index].append((p, outcome))
    total = len(probabilities)
    return sum(
        len(bucket) / total
        * abs(sum(p for p, _ in bucket) / len(bucket)
              - sum(y for _, y in bucket) / len(bucket))
        for bucket in buckets if bucket
    )
