"""Offline retrieval evaluation metrics for labelled Mộc query sets.

Labels can identify a literary record by both its stable data ID and one or
more repository paths. Matching both fields on the same retrieved record
prevents a coincidental ID-only or path-only hit from being counted.
"""
from __future__ import annotations

import json
from math import log2
from pathlib import PurePosixPath
from statistics import mean, median
from time import perf_counter
from typing import Any, Callable, Iterable, Mapping


def _normal_path(value: Any) -> str:
    path = str(value or "").strip().replace("\\", "/")
    while path.startswith("./"):
        path = path[2:]
    return str(PurePosixPath(path)) if path else ""


def _hit_identity(hit: Mapping[str, Any]) -> dict[str, set[str]]:
    record = hit.get("record") if isinstance(hit.get("record"), Mapping) else {}
    raw = record.get("raw_json", {})
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (TypeError, ValueError, json.JSONDecodeError):
            raw = {}
    if not isinstance(raw, Mapping):
        raw = {}

    ids = {
        str(value).strip()
        for value in (
            hit.get("canonical_id"), hit.get("id"), record.get("id"),
            raw.get("id"), raw.get("workId"), raw.get("work_id"),
        )
        if value is not None and str(value).strip()
    }
    paths: set[str] = set()
    path_keys = (
        "source_path", "content_path", "metadata_path",
        "sourcePath", "sourceFile", "filePath", "file", "path",
        "contentPath", "contentFile", "textFile", "text_path", "textPath",
        "metadataPath", "metadataFile", "metadata_file", "_moc_repo_path", "_moc_source_path",
    )
    for source in (hit, raw):
        for key in path_keys:
            value = source.get(key)
            if isinstance(value, str) and value.strip():
                paths.add(_normal_path(value))
    return {"ids": ids, "paths": paths}


def _path_matches(expected: str, actual: str) -> bool:
    expected, actual = _normal_path(expected), _normal_path(actual)
    if not expected or not actual:
        return False
    # Ingestion may store paths relative to the data root. Permit only a
    # complete path-component suffix match, never a basename-only match.
    return (
        expected == actual
        or expected.endswith("/" + actual)
        or actual.endswith("/" + expected)
    )


def _literary_hits(result: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    if isinstance(result.get("literary_evidence"), list):
        return [
            item for item in result["literary_evidence"]
            if isinstance(item, Mapping)
        ]
    return [
        item for item in result.get("results", [])
        if isinstance(item, Mapping)
        and item.get("evidence_type") == "literary"
    ]


def _legacy_ids(result: Mapping[str, Any]) -> list[str]:
    output: list[str] = []
    seen: set[str] = set()
    for hit in _literary_hits(result):
        record_id = str(hit.get("canonical_id") or hit.get("id") or "").strip()
        if record_id and record_id not in seen:
            seen.add(record_id)
            output.append(record_id)
    return output


def _normalise_labels(case: Mapping[str, Any], index: int) -> list[dict[str, Any]]:
    labels: list[dict[str, Any]] = []
    for value in case.get("relevant_records", []):
        if not isinstance(value, Mapping):
            raise ValueError(f"case {index} relevant_records entries must be objects")
        record_id = str(value.get("id") or "").strip()
        paths = value.get("paths", value.get("path", []))
        if isinstance(paths, str):
            paths = [paths]
        if not isinstance(paths, list):
            raise ValueError(f"case {index} record paths must be a string or list")
        clean_paths = {_normal_path(path) for path in paths if _normal_path(path)}
        if not record_id or not clean_paths:
            raise ValueError(
                f"case {index} relevant_records require both a non-empty id and paths"
            )
        labels.append({"id": record_id, "paths": clean_paths})

    # Backward compatibility for earlier ID-only benchmark fixtures.
    if not labels:
        labels = [
            {"id": str(value).strip(), "paths": None}
            for value in case.get("relevant_ids", [])
            if str(value).strip()
        ]
    return labels


def _is_relevant(identity: Mapping[str, set[str]], label: Mapping[str, Any]) -> bool:
    if label["id"] not in identity["ids"]:
        return False
    expected_paths = label.get("paths")
    if expected_paths is None:
        return True
    return any(
        _path_matches(expected, actual)
        for expected in expected_paths
        for actual in identity["paths"]
    )


def _work_ids(identity: Mapping[str, set[str]]) -> set[str]:
    """Return stable work IDs, excluding path#record storage keys."""
    return {value for value in identity["ids"] if "#" not in value}


def evaluate_retrieval(
    search: Callable[[str], Mapping[str, Any]],
    cases: Iterable[Mapping[str, Any]],
    k_values: Iterable[int] = (1, 3, 5, 8),
    clock: Callable[[], float] = perf_counter,
) -> dict[str, Any]:
    """Evaluate retrieval with either legacy IDs or strict {id, paths} labels.

    New preferred case shape:
    {"query": str, "relevant_records": [{"id": str, "paths": [str, ...]}]}.
    A record is relevant only when both its ID and at least one path match the
    same retrieved literary evidence item. Internal files/context never count.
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
        labels = _normalise_labels(case, index)
        if not query or not labels:
            raise ValueError(
                f"case {index} requires a query and non-empty relevant_records"
            )

        started = clock()
        result = search(query)
        elapsed_ms = max(0.0, (clock() - started) * 1000.0)
        latencies.append(elapsed_ms)
        hits = _literary_hits(result)
        identities = [_hit_identity(hit) for hit in hits]
        ranked_relevance = [
            any(_is_relevant(identity, label) for label in labels)
            for identity in identities
        ]
        relevant_work_ids = {label["id"] for label in labels}
        ranked_work_ids = [_work_ids(identity) for identity in identities]
        ranked_work_relevance = [
            bool(work_ids & relevant_work_ids) for work_ids in ranked_work_ids
        ]
        reciprocal_rank = next(
            (1.0 / rank for rank, relevant in enumerate(ranked_relevance, 1) if relevant),
            0.0,
        )
        metrics: dict[str, float] = {}
        for k in ks:
            top = ranked_relevance[:k]
            hit_count = sum(top)
            recall = hit_count / len(labels)
            # Precision@K uses the number actually returned when fewer than K
            # candidates exist; an absent result slot is not a false positive.
            precision = hit_count / len(top) if top else 0.0
            top_work_ids = set().union(*ranked_work_ids[:k]) if ranked_work_ids[:k] else set()
            matched_work_count = len(top_work_ids & relevant_work_ids)
            retrieved_work_count = len(top_work_ids)
            work_recall = (
                matched_work_count / len(relevant_work_ids)
                if relevant_work_ids else 0.0
            )
            work_precision = (
                matched_work_count / retrieved_work_count
                if retrieved_work_count else 0.0
            )
            dcg = sum(
                1.0 / log2(rank + 1)
                for rank, relevant in enumerate(top, 1) if relevant
            )
            ideal_hits = min(len(labels), k)
            idcg = sum(1.0 / log2(rank + 1) for rank in range(1, ideal_hits + 1))
            metrics[f"recall@{k}"] = recall
            metrics[f"precision@{k}"] = precision
            metrics[f"work_recall@{k}"] = work_recall
            metrics[f"work_precision@{k}"] = work_precision
            metrics[f"ndcg@{k}"] = dcg / idcg if idcg else 0.0

        per_case.append({
            "query": query,
            "relevant_count": len(labels),
            "retrieved_literary_ids": _legacy_ids(result),
            "matched_relevant_count": sum(ranked_relevance),
            "matched_work_count": len(set().union(*ranked_work_ids) & relevant_work_ids) if ranked_work_ids else 0,
            "retrieved_work_ids": sorted(set().union(*ranked_work_ids)) if ranked_work_ids else [],
            "reciprocal_rank": reciprocal_rank,
            "covered": any(ranked_relevance),
            "metrics": metrics,
            "latency_ms": elapsed_ms,
        })

    aggregate: dict[str, float] = {
        "mrr": mean(case["reciprocal_rank"] for case in per_case),
        "coverage": sum(case["covered"] for case in per_case) / len(per_case),
        "zero_evidence_rate": sum(
            case["matched_relevant_count"] == 0 for case in per_case
        ) / len(per_case),
        "mean_latency_ms": mean(latencies),
        "median_latency_ms": median(latencies),
        "max_latency_ms": max(latencies),
    }
    for k in ks:
        for metric in ("recall", "precision", "work_recall", "work_precision", "ndcg"):
            key = f"{metric}@{k}"
            aggregate[key] = mean(case["metrics"][key] for case in per_case)

    return {
        "case_count": len(per_case),
        "k_values": ks,
        "metrics": aggregate,
        "cases": per_case,
        "ground_truth_required": True,
        "identity_policy": "same_literary_record_must_match_id_and_at_least_one_path",
        "ranking_modified": False,
    }
