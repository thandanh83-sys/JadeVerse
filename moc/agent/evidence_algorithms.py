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
        previous = unique.get(signal.evidence_id)
        if previous is not None and previous != signal:
            raise ValueError("conflicting payloads share the same evidence_id")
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


def assess_evidence_coverage(
    claim_ids: Sequence[str], evidence_by_claim: Mapping[str, Sequence[str]]
) -> dict[str, object]:
    """Measure structural claim-to-evidence mapping, not semantic entailment."""
    claims = tuple(dict.fromkeys(str(item) for item in claim_ids))
    rows = []
    for claim_id in claims:
        evidence_ids = tuple(dict.fromkeys(
            str(item) for item in evidence_by_claim.get(claim_id, ()) if str(item)
        ))
        rows.append({
            "claim_id": claim_id,
            "evidence_ids": evidence_ids,
            "status": "mapped" if evidence_ids else "unmapped",
        })
    covered = sum(row["status"] == "mapped" for row in rows)
    return {
        "claim_count": len(rows),
        "covered_claims": covered,
        "uncovered_claims": len(rows) - covered,
        "coverage_ratio": covered / len(rows) if rows else 0.0,
        "claims": rows,
        "semantic_entailment_verified": False,
    }


def detect_claim_polarity_conflicts(
    observations: Iterable[Mapping[str, str]]
) -> dict[str, object]:
    """Detect explicit opposing claim labels and expose source-family dependence.

    Each observation must provide claim_id, evidence_id, source_family and polarity
    ('support' or 'refute'). This reports metadata conflicts only; it does not decide
    which source is correct.
    """
    unique: dict[tuple[str, str], dict[str, str]] = {}
    for raw in observations:
        claim_id = str(raw.get("claim_id", "")).strip()
        evidence_id = str(raw.get("evidence_id", "")).strip()
        source_family = str(raw.get("source_family", "")).strip()
        polarity = str(raw.get("polarity", "")).strip().lower()
        if not claim_id or not evidence_id or not source_family:
            raise ValueError("claim_id, evidence_id and source_family are required")
        if polarity not in {"support", "refute"}:
            raise ValueError("polarity must be 'support' or 'refute'")
        observation = {
            "claim_id": claim_id,
            "evidence_id": evidence_id,
            "source_family": source_family,
            "polarity": polarity,
        }
        key = (claim_id, evidence_id)
        previous = unique.get(key)
        if previous is not None and previous != observation:
            raise ValueError("conflicting metadata shares the same claim/evidence identity")
        unique.setdefault(key, observation)
    grouped: dict[str, list[dict[str, str]]] = {}
    for item in unique.values():
        grouped.setdefault(item["claim_id"], []).append(item)
    conflicts = []
    for claim_id in sorted(grouped):
        rows = grouped[claim_id]
        support = sorted({row["source_family"] for row in rows if row["polarity"] == "support"})
        refute = sorted({row["source_family"] for row in rows if row["polarity"] == "refute"})
        if support and refute:
            independent_pairs = [
                (left, right) for left in support for right in refute if left != right
            ]
            conflicts.append({
                "claim_id": claim_id,
                "support_source_families": support,
                "refute_source_families": refute,
                "independent_source_pairs": independent_pairs,
                "independent_conflict": bool(independent_pairs),
                "same_family_conflict": bool(set(support) & set(refute)),
                "evidence_ids": sorted({row["evidence_id"] for row in rows}),
            })
    return {
        "conflict_count": len(conflicts),
        "independent_conflict_count": sum(item["independent_conflict"] for item in conflicts),
        "conflicts": conflicts,
        "truth_decided": False,
    }
