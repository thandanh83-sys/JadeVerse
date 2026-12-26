"""Ground-truth retrieval evaluation for Mộc.

Legacy record Recall@K and adaptive Precision@K remain unchanged. Additional
metrics expose achievable recall, work-level retrieval, strict fixed-K
precision, identity/path diagnostics, evidence quality and abstention.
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
    path = "/".join(part for part in path.split("/") if part not in ("", "."))
    return path


def _norm_id(value: Any) -> str:
    return str(value or "").strip().casefold()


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

    ids: set[str] = set()
    work_ids: set[str] = set()
    for source in (hit, record, raw):
        for key in ("canonical_id", "id"):
            value = source.get(key)
            if value is not None and str(value).strip():
                candidate = str(value).strip()
                # Older stores use <source-path>#<stable-record-id> as row keys.
                ids.add(candidate.rsplit("#", 1)[-1])
        for key in ("workId", "work_id", "workID", "collectionId"):
            value = source.get(key)
            if value is not None and str(value).strip():
                work_ids.add(str(value).strip())
    paths: set[str] = set()
    # Only the retrieved record's own source path identifies that record.
    # content_path/metadata_path are outgoing references to other files and
    # must never let one catalogue record impersonate those separate records.
    path_keys = (
        "source_path", "source_path_norm", "repository_path", "repo_path",
        "sourcePath", "sourceFile", "filePath", "file", "path",
        "_moc_repo_path", "_moc_source_path",
    )
    for source in (hit, record, raw):
        for key in path_keys:
            value = source.get(key)
            if isinstance(value, str) and value.strip():
                normalized = _normal_path(value)
                if normalized:
                    paths.add(normalized)
    return {
        "ids": {_norm_id(value) for value in ids if _norm_id(value)},
        "work_ids": {_norm_id(value) for value in work_ids if _norm_id(value)},
        "paths": paths,
    }


def _path_matches(expected: str, actual: str) -> bool:
    expected, actual = _normal_path(expected), _normal_path(actual)
    if not expected or not actual:
        return False
    if expected == actual:
        return True
    # The only tolerated prefix difference is the explicit data/ corpus root.
    if expected.startswith("data/") and expected[5:] == actual:
        return True
    if actual.startswith("data/") and actual[5:] == expected:
        return True
    return False


def _literary_hits(result: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    if isinstance(result.get("literary_evidence"), list):
        return [item for item in result["literary_evidence"] if isinstance(item, Mapping)]
    return [
        item for item in result.get("results", [])
        if isinstance(item, Mapping) and item.get("evidence_type") == "literary"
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
            raise ValueError(f"case {index} relevant_records require both a non-empty id and paths")
        work_id = str(value.get("work_id") or value.get("workId") or record_id).strip()
        labels.append({"id": _norm_id(record_id), "paths": clean_paths, "work_id": _norm_id(work_id)})

    # Backward compatibility for earlier ID-only benchmark fixtures.
    if not labels:
        labels = [
            {"id": _norm_id(value), "paths": None, "work_id": _norm_id(value)}
            for value in case.get("relevant_ids", []) if str(value).strip()
        ]
    return labels


def _pair_dedup_key(identity: Mapping[str, set[str]]) -> tuple[Any, ...]:
    ids = tuple(sorted(identity.get("ids", set())))
    paths = tuple(sorted({
        path[5:] if path.startswith("data/") else path
        for path in identity.get("paths", set())
    }))
    return (ids, paths)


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


def _is_id_match(identity: Mapping[str, set[str]], labels: list[dict[str, Any]]) -> bool:
    return any(label["id"] in identity["ids"] for label in labels)


def _is_path_match(identity: Mapping[str, set[str]], labels: list[dict[str, Any]]) -> bool:
    expected_paths = {
        path for label in labels for path in (label.get("paths") or set())
    }
    return any(_path_matches(expected, actual) for expected in expected_paths for actual in identity["paths"])


def _work_ids(identity: Mapping[str, set[str]]) -> set[str]:
    # Explicit work/collection IDs take precedence, while ordinary stable IDs
    # remain the backward-compatible work identity when no parent ID exists.
    explicit = set(identity.get("work_ids", set()))
    return explicit or set(identity["ids"])


def evaluate_retrieval(
    search: Callable[[str], Mapping[str, Any]],
    cases: Iterable[Mapping[str, Any]],
    k_values: Iterable[int] = (1, 3, 5, 8),
    clock: Callable[[], float] = perf_counter,
) -> dict[str, Any]:
    """Evaluate labelled retrieval without modifying candidate generation or ranking.

    Answerable cases accept either strict {id, path(s)} labels or legacy IDs.
    Unanswerable cases set expect_abstain=true and may omit relevance labels.
    Optional work_id labels let multiple record IDs map to one literary work.
    """
    ks = sorted({int(k) for k in k_values if int(k) > 0})
    if not ks:
        raise ValueError("k_values must contain at least one positive integer")
    prepared = list(cases)
    if not prepared:
        raise ValueError("at least one labelled evaluation case is required")

    per_case: list[dict[str, Any]] = []
    latencies: list[float] = []
    abstain_correct: list[float] = []
    answerable_cases: list[dict[str, Any]] = []

    for index, case in enumerate(prepared):
        query = str(case.get("query") or "").strip()
        group = str(case.get("group") or "unspecified").strip() or "unspecified"
        expect_abstain = bool(case.get("expect_abstain", False))
        evidence_mode = str(case.get("evidence_mode") or "record").strip().lower()
        if evidence_mode not in {"record", "work"}:
            raise ValueError(f"case {index} evidence_mode must be 'record' or 'work'")
        labels = _normalise_labels(case, index)
        if not query:
            raise ValueError(f"case {index} requires a query")
        if not labels and not expect_abstain:
            raise ValueError(f"case {index} requires relevant_records/relevant_ids or expect_abstain=true")

        prepare_case = getattr(search, "prepare_case", None)
        if callable(prepare_case):
            prepare_case(case)
        started = clock()
        result = search(query)
        result_diagnostics = result.get("diagnostics", {})
        if not isinstance(result_diagnostics, Mapping):
            result_diagnostics = {}
        datahub_enabled = result_diagnostics.get("datahub_enabled")
        elapsed_ms = max(0.0, (clock() - started) * 1000.0)
        latencies.append(elapsed_ms)
        raw_hits = _literary_hits(result)
        hits: list[Mapping[str, Any]] = []
        identities: list[dict[str, set[str]]] = []
        seen_pairs: set[tuple[Any, ...]] = set()
        for hit in raw_hits:
            identity = _hit_identity(hit)
            pair_key = _pair_dedup_key(identity)
            if pair_key != ((), ()) and pair_key in seen_pairs:
                continue
            if pair_key != ((), ()):
                seen_pairs.add(pair_key)
            hits.append(hit)
            identities.append(identity)
        context_items = result.get("conversation_context", [])
        if not isinstance(context_items, list):
            context_items = []
        expected_context_ids = {
            str(value).strip() for value in case.get("relevant_context_ids", [])
            if str(value).strip()
        }
        retrieved_context_ids = {
            str(item.get("canonical_id") or item.get("id") or "").strip()
            for item in context_items if isinstance(item, Mapping)
        }
        context_required = bool(case.get("requires_context") or expected_context_ids)
        context_hit = (
            bool(retrieved_context_ids & expected_context_ids)
            if expected_context_ids else bool(retrieved_context_ids)
        )
        abstained = len(hits) == 0

        if expect_abstain:
            abstain_correct.append(1.0 if abstained else 0.0)
            abstain_record_fpr = 1.0 if hits else 0.0
            abstain_work_ids = set().union(*[_work_ids(identity) for identity in identities]) if identities else set()
            abstain_work_fpr = 1.0 if abstain_work_ids else 0.0
            per_case.append({
                "query": query, "group": group, "expect_abstain": True, "abstained": abstained, "context_hit": context_hit if context_required else None,
                "relevant_count": 0, "retrieved_literary_ids": _legacy_ids(result),
                "first_relevant_rank": None, "top1_relevant": False,
                "datahub_enabled": datahub_enabled,
                "matched_relevant_count": 0, "matched_work_count": 0,
                "retrieved_work_ids": [], "reciprocal_rank": 0.0,
                "covered": False, "metrics": {
                    **{f"{name}@{k}": 0.0 for k in ks for name in (
                        "recall", "record_recall", "norm_recall", "hit", "hit_rate", "precision", "precision_actual",
                        "precision_strict_k", "work_recall", "work_precision",
                        "ndcg", "answer_evidence_accuracy",
                    )},
                    "exact_id_accuracy_at_1": 0.0,
                    "source_path_accuracy_at_1": 0.0,
                    "false_positive_rate": 0.0 if abstained else 1.0,
                    "false_positive_rate_record": abstain_record_fpr,
                    "false_positive_rate_work": abstain_work_fpr,
                }, "latency_ms": elapsed_ms,
            })
            continue

        answerable_cases.append(case)
        ranked_relevance = [any(_is_relevant(identity, label) for label in labels) for identity in identities]
        relevant_work_ids = {label["work_id"] for label in labels}
        ranked_work_ids = [_work_ids(identity) for identity in identities]
        ranked_work_relevance = [
            bool(work_ids & relevant_work_ids) for work_ids in ranked_work_ids
        ]
        primary_relevance = (
            ranked_work_relevance if evidence_mode == "work" else ranked_relevance
        )
        first_relevant_record_rank = next(
            (rank for rank, relevant in enumerate(ranked_relevance, 1) if relevant), None
        )
        first_relevant_work_rank = next(
            (rank for rank, relevant in enumerate(ranked_work_relevance, 1) if relevant), None
        )
        first_relevant_rank = (
            first_relevant_work_rank if evidence_mode == "work"
            else first_relevant_record_rank
        )
        record_reciprocal_rank = (
            1.0 / first_relevant_record_rank if first_relevant_record_rank else 0.0
        )
        work_reciprocal_rank = (
            1.0 / first_relevant_work_rank if first_relevant_work_rank else 0.0
        )
        reciprocal_rank = (
            work_reciprocal_rank if evidence_mode == "work"
            else record_reciprocal_rank
        )
        top1 = identities[0] if identities else {"ids": set(), "paths": set()}
        exact_id_accuracy = 1.0 if _is_id_match(top1, labels) else 0.0
        source_path_accuracy = 1.0 if _is_path_match(top1, labels) else 0.0
        max_k_record_hits = ranked_relevance[:max(ks)]
        false_positive_rate_record = (
            sum(not value for value in max_k_record_hits) / len(max_k_record_hits)
            if max_k_record_hits else 0.0
        )
        max_k_work_ids = set().union(*ranked_work_ids[:max(ks)]) if ranked_work_ids[:max(ks)] else set()
        false_positive_rate_work = (
            len(max_k_work_ids - relevant_work_ids) / len(max_k_work_ids)
            if max_k_work_ids else 0.0
        )
        false_positive_rate = (
            false_positive_rate_work if evidence_mode == "work"
            else false_positive_rate_record
        )
        metrics: dict[str, float] = {}
        for k in ks:
            top = ranked_relevance[:k]
            primary_top = primary_relevance[:k]
            record_hit_count = sum(top)
            primary_hit_count = sum(primary_top)
            record_recall = record_hit_count / len(labels) if labels else 0.0
            record_precision = record_hit_count / len(top) if top else 0.0
            record_strict_precision = record_hit_count / k
            top_work_ids = set().union(*ranked_work_ids[:k]) if ranked_work_ids[:k] else set()
            matched_work_count = len(top_work_ids & relevant_work_ids)
            work_recall = matched_work_count / len(relevant_work_ids) if relevant_work_ids else 0.0
            work_precision = matched_work_count / len(top_work_ids) if top_work_ids else 0.0

            primary_recall = work_recall if evidence_mode == "work" else record_recall
            primary_precision = work_precision if evidence_mode == "work" else record_precision
            primary_matched_count = matched_work_count if evidence_mode == "work" else record_hit_count
            primary_relevant_count = len(relevant_work_ids) if evidence_mode == "work" else len(labels)
            normalized_denom = min(k, primary_relevant_count)
            norm_recall = (
                primary_matched_count / normalized_denom if normalized_denom else 0.0
            )
            primary_strict_precision = primary_hit_count / k
            dcg = sum(
                1.0 / log2(rank + 1)
                for rank, relevant in enumerate(primary_top, 1) if relevant
            )
            ideal_hits = min(primary_relevant_count, k)
            idcg = sum(1.0 / log2(rank + 1) for rank in range(1, ideal_hits + 1))

            # Primary metrics follow the declared evidence granularity. Record
            # and work metrics remain separately visible as diagnostics.
            metrics[f"recall@{k}"] = primary_recall
            metrics[f"record_recall@{k}"] = record_recall
            metrics[f"norm_recall@{k}"] = norm_recall
            metrics[f"record_hit_rate@{k}"] = 1.0 if record_hit_count else 0.0
            metrics[f"work_hit_rate@{k}"] = 1.0 if any(ranked_work_relevance[:k]) else 0.0
            metrics[f"hit@{k}"] = 1.0 if primary_hit_count else 0.0
            metrics[f"hit_rate@{k}"] = metrics[f"hit@{k}"]
            metrics[f"precision@{k}"] = primary_precision
            metrics[f"precision_actual@{k}"] = primary_precision
            metrics[f"precision_strict_k@{k}"] = primary_strict_precision
            metrics[f"record_precision@{k}"] = record_precision
            metrics[f"record_precision_strict_k@{k}"] = record_strict_precision
            metrics[f"work_recall@{k}"] = work_recall
            metrics[f"work_precision@{k}"] = work_precision
            metrics[f"ndcg@{k}"] = dcg / idcg if idcg else 0.0
            metrics[f"answer_evidence_accuracy@{k}"] = primary_precision

        metrics["exact_id_accuracy_at_1"] = exact_id_accuracy
        metrics["source_path_accuracy_at_1"] = source_path_accuracy
        metrics["false_positive_rate"] = false_positive_rate
        metrics["false_positive_rate_record"] = false_positive_rate_record
        metrics["false_positive_rate_work"] = false_positive_rate_work
        retrieved_work_ids = set().union(*ranked_work_ids) if ranked_work_ids else set()
        matched_work_ids = retrieved_work_ids & relevant_work_ids
        per_case.append({
            "query": query, "group": group, "evidence_mode": evidence_mode,
            "expect_abstain": False, "abstained": abstained,
            "context_hit": context_hit if context_required else None,
            "relevant_count": len(labels), "retrieved_literary_ids": _legacy_ids(result),
            "matched_relevant_count": sum(ranked_relevance),
            "first_relevant_rank": first_relevant_rank,
            "first_relevant_record_rank": first_relevant_record_rank,
            "first_relevant_work_rank": first_relevant_work_rank,
            "record_reciprocal_rank": record_reciprocal_rank,
            "work_reciprocal_rank": work_reciprocal_rank,
            "top1_record_relevant": bool(ranked_relevance and ranked_relevance[0]),
            "top1_work_relevant": bool(ranked_work_relevance and ranked_work_relevance[0]),
            "top1_relevant": bool(primary_relevance and primary_relevance[0]),
            "datahub_enabled": datahub_enabled,
            "matched_work_count": len(matched_work_ids),
            "retrieved_work_ids": sorted(retrieved_work_ids),
            "reciprocal_rank": reciprocal_rank, "covered": any(primary_relevance),
            "metrics": metrics, "latency_ms": elapsed_ms,
        })

    def avg(values: Iterable[float]) -> float:
        materialized = list(values)
        return mean(materialized) if materialized else 0.0

    record_answerable = [
        case for case in per_case
        if not case["expect_abstain"] and case.get("evidence_mode") == "record"
    ]
    work_answerable = [
        case for case in per_case
        if not case["expect_abstain"] and case.get("evidence_mode") == "work"
    ]

    def avg_or_none(values: Iterable[float]) -> float | None:
        materialized = list(values)
        return mean(materialized) if materialized else None

    aggregate: dict[str, Any] = {
        "mrr": avg(case["reciprocal_rank"] for case in per_case if not case["expect_abstain"]),
        "top1_hit_rate": avg(1.0 if case["top1_relevant"] else 0.0 for case in per_case if not case["expect_abstain"]),
        "record_top1_hit_rate": avg_or_none(1.0 if case["top1_record_relevant"] else 0.0 for case in record_answerable),
        "work_top1_hit_rate": avg_or_none(1.0 if case["top1_work_relevant"] else 0.0 for case in work_answerable),
        "record_mrr": avg_or_none(case["record_reciprocal_rank"] for case in record_answerable),
        "work_mrr": avg_or_none(case["work_reciprocal_rank"] for case in work_answerable),
        "coverage": avg(1.0 if case["covered"] else 0.0 for case in per_case if not case["expect_abstain"]),
        "zero_evidence_rate": avg(1.0 if not case["covered"] else 0.0 for case in per_case if not case["expect_abstain"]),
        "mean_latency_ms": avg(latencies),
        "median_latency_ms": median(latencies) if latencies else 0.0,
        "max_latency_ms": max(latencies) if latencies else 0.0,
        "exact_id_accuracy_at_1": avg_or_none(case["metrics"]["exact_id_accuracy_at_1"] for case in record_answerable),
        "source_path_accuracy_at_1": avg_or_none(case["metrics"]["source_path_accuracy_at_1"] for case in record_answerable),
        "false_positive_rate": avg(case["metrics"]["false_positive_rate"] for case in per_case if not case["expect_abstain"]),
        "false_positive_rate_record": avg_or_none(case["metrics"]["false_positive_rate_record"] for case in record_answerable),
        "false_positive_rate_work": avg_or_none(case["metrics"]["false_positive_rate_work"] for case in work_answerable),
        "abstention_accuracy": avg(abstain_correct) if abstain_correct else None,
        "answerable_case_count": len(answerable_cases),
        "record_mode_case_count": sum(case.get("evidence_mode") == "record" for case in per_case),
        "work_mode_case_count": sum(case.get("evidence_mode") == "work" for case in per_case),
        "record_mode_answerable_case_count": len(record_answerable),
        "work_mode_answerable_case_count": len(work_answerable),
        "datahub_enabled_case_count": sum(case.get("datahub_enabled") is True for case in per_case),
        "datahub_disabled_case_count": sum(case.get("datahub_enabled") is False for case in per_case),
        "abstention_case_count": len(abstain_correct),
        "context_required_case_count": sum(bool(case.get("requires_context") or case.get("relevant_context_ids")) for case in prepared),
        "context_retrieval_accuracy": avg(case["context_hit"] for case in per_case if case.get("context_hit") is not None) if any(bool(case.get("requires_context") or case.get("relevant_context_ids")) for case in prepared) else None,
    }
    aggregate["by_group"] = {}
    for group in sorted({case["group"] for case in per_case}):
        group_cases = [case for case in per_case if case["group"] == group]
        group_answerable = [case for case in group_cases if not case["expect_abstain"]]
        group_abstain = [case for case in group_cases if case["expect_abstain"]]
        group_record_answerable = [case for case in group_answerable if case.get("evidence_mode") == "record"]
        group_work_answerable = [case for case in group_answerable if case.get("evidence_mode") == "work"]
        group_metrics: dict[str, Any] = {
            "query_count": len(group_cases),
            "answerable_count": len(group_answerable),
            "record_mode_answerable_count": len(group_record_answerable),
            "work_mode_answerable_count": len(group_work_answerable),
            "abstain_count": len(group_abstain),
            "mrr": avg(case["reciprocal_rank"] for case in group_answerable),
            "top1_hit_rate": avg(1.0 if case["top1_relevant"] else 0.0 for case in group_answerable),
            "record_mrr": avg_or_none(case["record_reciprocal_rank"] for case in group_record_answerable),
            "work_mrr": avg_or_none(case["work_reciprocal_rank"] for case in group_work_answerable),
            "coverage": avg(1.0 if case["covered"] else 0.0 for case in group_answerable),
            "exact_id_accuracy_at_1": avg_or_none(case["metrics"]["exact_id_accuracy_at_1"] for case in group_record_answerable),
            "source_path_accuracy_at_1": avg_or_none(case["metrics"]["source_path_accuracy_at_1"] for case in group_record_answerable),
            "false_positive_rate": avg(case["metrics"]["false_positive_rate"] for case in group_answerable),
            "false_positive_rate_record": avg_or_none(case["metrics"]["false_positive_rate_record"] for case in group_record_answerable),
            "false_positive_rate_work": avg_or_none(case["metrics"]["false_positive_rate_work"] for case in group_work_answerable),
            "abstention_accuracy": avg(1.0 if case["abstained"] else 0.0 for case in group_abstain) if group_abstain else None,
            "mean_latency_ms": avg(case["latency_ms"] for case in group_cases),
            "context_retrieval_accuracy": avg(
                case["context_hit"] for case in group_cases if case["context_hit"] is not None
            ) if any(case["context_hit"] is not None for case in group_cases) else None,
        }
        for k in ks:
            for metric in (
                "recall", "norm_recall", "hit", "hit_rate", "precision",
                "precision_actual", "precision_strict_k", "ndcg", "answer_evidence_accuracy",
            ):
                key = f"{metric}@{k}"
                group_metrics[key] = avg(
                    case["metrics"][key] for case in group_answerable
                )
            for metric in ("record_recall", "record_precision", "record_hit_rate"):
                key = f"{metric}@{k}"
                group_metrics[key] = avg_or_none(
                    case["metrics"][key] for case in group_record_answerable
                )
            for metric in ("work_recall", "work_precision", "work_hit_rate"):
                key = f"{metric}@{k}"
                group_metrics[key] = avg_or_none(
                    case["metrics"][key] for case in group_work_answerable
                )
        aggregate["by_group"][group] = group_metrics

    for k in ks:
        for metric in (
            "recall", "norm_recall", "hit", "hit_rate", "precision",
            "precision_actual", "precision_strict_k", "ndcg", "answer_evidence_accuracy",
        ):
            key = f"{metric}@{k}"
            aggregate[key] = avg(
                case["metrics"][key] for case in per_case if not case["expect_abstain"]
            )
        for metric in ("record_recall", "record_precision", "record_hit_rate"):
            key = f"{metric}@{k}"
            aggregate[key] = avg_or_none(
                case["metrics"][key] for case in record_answerable
            )
        for metric in ("work_recall", "work_precision", "work_hit_rate"):
            key = f"{metric}@{k}"
            aggregate[key] = avg_or_none(
                case["metrics"][key] for case in work_answerable
            )

    datahub_states = {case.get("datahub_enabled") for case in per_case}
    if datahub_states == {True}:
        datahub_policy = "mandatory_on"
    elif datahub_states == {False}:
        datahub_policy = "controlled_off"
    elif datahub_states == {None}:
        datahub_policy = "unreported"
    else:
        datahub_policy = "mixed"

    return {
        "case_count": len(per_case),
        "k_values": ks,
        "metrics": aggregate,
        "cases": per_case,
        "datahub_enabled_case_count": sum(case.get("datahub_enabled") is True for case in per_case),
        "datahub_disabled_case_count": sum(case.get("datahub_enabled") is False for case in per_case),
        "datahub_unreported_case_count": sum(case.get("datahub_enabled") is None for case in per_case),
        "ground_truth_required": True,
        "identity_policy": "same_literary_record_must_match_id_and_at_least_one_path",
        "path_policy": "exact_path_or_explicit_data_root_prefix_only",
        "ranking_modified": False,
        "datahub_policy": datahub_policy,
        "metric_definitions": {
            "recall@k": "Primary recall at the case's declared evidence_mode: record-level or work-level.",
            "record_recall@k": "Relevant source-record ID+path pairs retrieved in top K divided by all relevant source-record pairs; aggregate includes record-mode cases only.",
            "work_recall@k": "Relevant stable works retrieved in top K divided by all relevant stable works; aggregate includes work-mode cases only.",
            "precision@k": "Primary precision at the case's declared evidence_mode: record-level or work-level.",
            "record_precision@k": "Record-level precision; aggregate includes record-mode cases only.",
            "work_precision@k": "Work-level precision; aggregate includes work-mode cases only.",
            "hit_rate@k": "Fraction of answerable queries with at least one relevant result in top K at the case's evidence_mode.",
            "record_hit_rate@k": "Record-mode query hit rate; work-mode cases are excluded from the aggregate.",
            "work_hit_rate@k": "Work-mode query hit rate; record-mode cases are excluded from the aggregate.",
            "top1_hit_rate": "Fraction of answerable queries whose first result is relevant at the case's evidence_mode (record or work).",
            "record_mrr": "Mean reciprocal rank of the first relevant ID+source-path record, aggregated over record-mode cases only.",
            "work_mrr": "Mean reciprocal rank of the first relevant stable work, aggregated over work-mode cases only.",
            "mrr": "Mean reciprocal rank at the case's declared evidence_mode.",
            "exact_id_accuracy_at_1": "Exact record-ID accuracy for record-mode cases only.",
            "source_path_accuracy_at_1": "Exact source-path accuracy for record-mode cases only.",
        },
    }
