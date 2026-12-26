"""Offline retrieval evaluation metrics for labelled Mộc query sets.

This module measures retrieval quality; it does not alter Store v1.2 scores,
candidate ranking, source data, or runtime behavior.
"""
from __future__ import annotations

from math import log2
from statistics import mean, median
from time import perf_counter
from typing import Any, Callable, Iterable, Mapping


def _literary_ids(result: Mapping[str, Any]) -> list[str]:
    """Read literary IDs from the canonical stream or its compatibility view."""
    if isinstance(result.get("literary_evidence"), list):
        hits = result["literary_evidence"]
    else:
        hits = [
            item for item in result.get("results", [])
            if isinstance(item, Mapping)
            and item.get("evidence_type") == "literary"
        ]
    output: list[str] = []
    seen: set[str] = set()
    for hit in hits:
        if not isinstance(hit, Mapping):
            continue
        record_id = str(hit.get("canonical_id") or hit.get("id") or "").strip()
        if record_id and record_id not in seen:
            seen.add(record_id)
            output.append(record_id)
    return output


def evaluate_retrieval(
    search: Callable[[str], Mapping[str, Any]],
    cases: Iterable[Mapping[str, Any]],
    k_values: Iterable[int] = (1, 3, 5, 8),
    clock: Callable[[], float] = perf_counter,
) -> dict[str, Any]:
    """Evaluate a search callable against explicit query/relevant-ID labels.

    Required case shape: {"query": str, "relevant_ids": [str, ...]}.
    Precision@K uses K as its denominator. Relevance is binary.
    """
    ks = sorted({int(k) for k in k_values if int(k) > 0})
    if not ks:
        raise ValueError("k_values must contain at least one positive integer")
    prepared = list(cases)
    if not prepared:
        raise ValueError("at least one labelled evaluation case is required")

    per_case: list[dict[str, Any]] = []
    latencies: list[float] = []
    for index, case in enumerate(prepared):
        query = str(case.get("query") or "").strip()
        relevant = {
            str(value).strip() for value in case.get("relevant_ids", [])
            if str(value).strip()
        }
        if not query or not relevant:
            raise ValueError(f"case {index} requires a query and non-empty relevant_ids")

        started = clock()
        result = search(query)
        elapsed_ms = max(0.0, (clock() - started) * 1000.0)
        latencies.append(elapsed_ms)
        ranked = _literary_ids(result)
        reciprocal_rank = next(
            (1.0 / rank for rank, record_id in enumerate(ranked, 1)
             if record_id in relevant),
            0.0,
        )
        metrics: dict[str, float] = {}
        for k in ks:
            top = ranked[:k]
            hits = sum(record_id in relevant for record_id in top)
            recall = hits / len(relevant)
            precision = hits / k
            dcg = sum(
                1.0 / log2(rank + 1)
                for rank, record_id in enumerate(top, 1)
                if record_id in relevant
            )
            ideal_hits = min(len(relevant), k)
            idcg = sum(1.0 / log2(rank + 1) for rank in range(1, ideal_hits + 1))
            metrics[f"recall@{k}"] = recall
            metrics[f"precision@{k}"] = precision
            metrics[f"ndcg@{k}"] = dcg / idcg if idcg else 0.0

        per_case.append({
            "query": query,
            "relevant_count": len(relevant),
            "retrieved_literary_ids": ranked,
            "reciprocal_rank": reciprocal_rank,
            "covered": any(record_id in relevant for record_id in ranked),
            "metrics": metrics,
            "latency_ms": elapsed_ms,
        })

    aggregate: dict[str, float] = {
        "mrr": mean(case["reciprocal_rank"] for case in per_case),
        "coverage": sum(case["covered"] for case in per_case) / len(per_case),
        "zero_evidence_rate": sum(
            not case["retrieved_literary_ids"] for case in per_case
        ) / len(per_case),
        "mean_latency_ms": mean(latencies),
        "median_latency_ms": median(latencies),
        "max_latency_ms": max(latencies),
    }
    for k in ks:
        for metric in ("recall", "precision", "ndcg"):
            key = f"{metric}@{k}"
            aggregate[key] = mean(case["metrics"][key] for case in per_case)

    return {
        "case_count": len(per_case),
        "k_values": ks,
        "metrics": aggregate,
        "cases": per_case,
        "ground_truth_required": True,
        "ranking_modified": False,
    }
