"""Evidence aggregation and rank-fusion primitives for Mộc.

These functions combine supplied signals; they do not verify sources or prove
semantic entailment. Correlated signals must share a dependence_group.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence

from .probabilistic_algorithms import _probability, _sigmoid


@dataclass(frozen=True)
class LikelihoodSignal:
    evidence_id: str
    likelihood_ratio: float
    dependence_group: str
    source_family: str = ""


def fuse_likelihood_signals(prior: float,
                            signals: Iterable[LikelihoodSignal]) -> dict[str, object]:
    """Fuse independent groups in log-odds space; strongest signal per group wins.

    Selecting one signal per dependence group is a conservative anti-double-count
    policy, not a learned dependence model. Source-family IDs must be canonicalized
    by the caller; exact duplicate evidence IDs are ignored.
    """
    prior = _probability(prior, "prior")
    unique: dict[str, LikelihoodSignal] = {}
    for signal in signals:
        if not signal.evidence_id or not signal.dependence_group:
            raise ValueError("evidence_id and dependence_group are required")
        ratio = float(signal.likelihood_ratio)
        if not math.isfinite(ratio) or ratio <= 0:
            raise ValueError("likelihood_ratio must be finite and positive")
        unique.setdefault(signal.evidence_id, signal)
    grouped: dict[str, list[LikelihoodSignal]] = {}
    for signal in unique.values():
        grouped.setdefault(signal.dependence_group, []).append(signal)
    selected: list[LikelihoodSignal] = []
    for group in sorted(grouped):
        selected.append(max(grouped[group],
                            key=lambda item: (abs(math.log(item.likelihood_ratio)),
                                              item.evidence_id)))
    selected.sort(key=lambda item: item.evidence_id)
    if prior in (0.0, 1.0):
        posterior = prior
    else:
        log_odds = math.log(prior / (1.0 - prior))
        log_odds += sum(math.log(item.likelihood_ratio) for item in selected)
        posterior = _sigmoid(log_odds)
    return {
        "posterior": posterior,
        "prior": prior,
        "unique_signal_count": len(unique),
        "selected_signal_count": len(selected),
        "dependence_groups": sorted(grouped),
        "selected_evidence_ids": [item.evidence_id for item in selected],
        "source_families": sorted({item.source_family for item in selected if item.source_family}),
        "policy": "one_strongest_signal_per_declared_dependence_group",
        "calibrated": False,
    }


def reciprocal_rank_fusion(rankings: Sequence[Sequence[str]], *,
                           k: int = 60,
                           weights: Sequence[float] | None = None) -> list[tuple[str, float]]:
    """Weighted Reciprocal Rank Fusion with deterministic tie-breaking."""
    if isinstance(k, bool) or not isinstance(k, int) or k <= 0:
        raise ValueError("k must be a positive integer")
    if weights is None:
        weights = [1.0] * len(rankings)
    if len(weights) != len(rankings):
        raise ValueError("weights must match rankings")
    scores: dict[str, float] = {}
    for ranking, weight in zip(rankings, weights):
        weight = float(weight)
        if not math.isfinite(weight) or weight < 0:
            raise ValueError("weights must be finite and non-negative")
        seen: set[str] = set()
        for rank, raw_id in enumerate(ranking, start=1):
            item_id = str(raw_id)
            if not item_id or item_id in seen:
                continue
            seen.add(item_id)
            scores[item_id] = scores.get(item_id, 0.0) + weight / (k + rank)
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))
