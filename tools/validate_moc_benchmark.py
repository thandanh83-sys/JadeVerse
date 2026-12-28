"""Validate a frozen retrieval benchmark and its independent human review.

Mộc preflight checks schema and source provenance. It is not ground truth.
Only an explicit, content-bound human review can pass the acceptance gate.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any

EXPECTED_DISTRIBUTION = {
    "exact_id_path_title": 150,
    "bm25_content": 200,
    "metadata_author": 150,
    "graph_relationship": 150,
    "variants_composite": 100,
    "reasoning_analysis": 100,
    "ambiguous_missing": 100,
    "regression_language": 50,
}
EXPECTED_TOTAL = 1000

# These fields identify the deterministic source/structure preflight only.
PREFLIGHTER_ID = "moc-benchmark-critic"
PREFLIGHTER_VERSION = "1.1.0"
PREFLIGHT_CHECKS = [
    "schema",
    "source_path",
    "source_excerpt_hash",
    "source_excerpt_record_binding",
    "abstention_consistency",
    "acceptance_rule",
]
HUMAN_REVIEW_CHECKS = [
    "query_relevance",
    "source_evidence",
    "answerability",
    "forbidden_records",
    "acceptance_rule",
]


def review_payload(case: dict[str, Any]) -> dict[str, Any]:
    """Return the immutable benchmark payload covered by review digests."""
    keys = (
        "query_id",
        "query",
        "category",
        "evidence_mode",
        "relevant_records",
        "forbidden_record_ids",
        "expect_abstain",
        "acceptance",
        "generator",
    )
    return {key: case.get(key) for key in keys}


def review_digest(case: dict[str, Any]) -> str:
    """Hash the query and all labels so edits invalidate prior approvals."""
    encoded = json.dumps(
        review_payload(case),
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def human_review_digest(case: dict[str, Any]) -> str:
    """Bind a human review declaration to the exact benchmark payload."""
    payload = {
        "benchmark": review_payload(case),
        "human_review": case.get("human_review"),
    }
    encoded = json.dumps(
        payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _timestamp_has_timezone(value: Any) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return False
    return parsed.tzinfo is not None and parsed.utcoffset() is not None


def _record_contains_excerpt(document: Any, record_id: str, excerpt: str) -> bool:
    """Bind evidence to one record, excluding nested records with other IDs."""
    identity_keys = ("id", "recordId", "record_id")

    def own_content_contains(value: Any, *, is_root: bool = False) -> bool:
        if isinstance(value, dict):
            if not is_root:
                nested_ids = {str(value.get(key) or "").strip() for key in identity_keys}
                nested_ids.discard("")
                if nested_ids and record_id not in nested_ids:
                    return False
            return any(own_content_contains(child) for child in value.values())
        if isinstance(value, list):
            return any(own_content_contains(child) for child in value)
        return isinstance(value, str) and excerpt in value

    def walk(value: Any) -> bool:
        if isinstance(value, dict):
            if any(str(value.get(key) or "").strip() == record_id for key in identity_keys):
                if own_content_contains(value, is_root=True):
                    return True
            return any(walk(child) for child in value.values())
        if isinstance(value, list):
            return any(walk(child) for child in value)
        return False

    return walk(document)


def _validate_preflight(case: dict[str, Any], index: int, error) -> bool:
    preflight = case.get("moc_preflight")
    if not isinstance(preflight, dict):
        error(index, "missing_moc_preflight", "Run Mộc's source-integrity preflight first.")
        return False

    valid = True
    checks = (
        (preflight.get("version") == "moc.benchmark-preflight.v1",
         "invalid_preflight_version", "Unknown Mộc preflight version."),
        (preflight.get("status") == "passed",
         "preflight_not_passed", "Mộc preflight did not pass."),
        (preflight.get("reviewer") == PREFLIGHTER_ID,
         "invalid_preflighter", "The preflight identity is invalid."),
        (preflight.get("reviewer_version") == PREFLIGHTER_VERSION,
         "invalid_preflight_version", "The preflight version is invalid."),
        (preflight.get("checks") == PREFLIGHT_CHECKS,
         "preflight_checks_incomplete", "The required source-integrity checks are missing."),
        (preflight.get("payload_sha256") == review_digest(case),
         "preflight_payload_mismatch", "The benchmark payload changed after preflight."),
        (_timestamp_has_timezone(preflight.get("preflighted_at")),
         "invalid_preflight_timestamp", "Preflight timestamp must be ISO-8601 with timezone."),
    )
    for condition, code, detail in checks:
        if not condition:
            error(index, code, detail)
            valid = False
    return valid


def _validate_human_review(case: dict[str, Any], index: int, error) -> bool:
    human = case.get("human_review")
    if not isinstance(human, dict):
        error(index, "missing_human_review", "A human approval record is required.")
        return False

    valid = True
    reviewer = str(human.get("reviewer") or "").strip()
    generator = str(case.get("generator") or "").strip()
    rationale = human.get("rationale")
    checks = human.get("checks")

    if human.get("decision") != "approved":
        error(index, "human_review_not_approved", "Human review decision must be approved.")
        valid = False
    if not reviewer:
        error(index, "missing_human_reviewer", "A human reviewer identity is required.")
        valid = False
    elif reviewer == PREFLIGHTER_ID or reviewer == generator:
        error(index, "invalid_human_reviewer", "The preflight critic and case generator cannot approve their own labels.")
        valid = False
    if not _timestamp_has_timezone(human.get("reviewed_at")):
        error(index, "invalid_human_review_timestamp", "Human reviewed_at must be ISO-8601 with an explicit timezone.")
        valid = False
    if not isinstance(rationale, str) or len(rationale.strip()) < 20:
        error(index, "human_review_rationale_missing", "Human review needs a substantive rationale of at least 20 characters.")
        valid = False
    if checks != HUMAN_REVIEW_CHECKS:
        error(index, "human_review_checks_incomplete", "All required human review checks must be explicitly attested.")
        valid = False
    if case.get("human_review_attestation_sha256") != human_review_digest(case):
        error(index, "human_review_attestation_mismatch", "Human review does not bind to the current benchmark payload.")
        valid = False
    return valid


def validate_benchmark_rows(
    rows: list[dict[str, Any]],
    repo_root: str | Path,
    expected_total: int = EXPECTED_TOTAL,
    expected_distribution: dict[str, int] | None = None,
    *,
    require_human_review: bool = True,
) -> dict[str, Any]:
    """Validate source labels; optionally require explicit human approval.

    require_human_review=False is a technical preflight only. Its success
    must never be presented as independent ground truth or final acceptance.
    """
    root = Path(repo_root).resolve()
    distribution = EXPECTED_DISTRIBUTION if expected_distribution is None else expected_distribution
    errors: list[dict[str, Any]] = []
    query_ids: set[str] = set()
    counts: Counter[str] = Counter()
    source_checks = 0
    human_approved_cases = 0
    preflighted_cases = 0

    def error(index: int, code: str, detail: str) -> None:
        errors.append({"line": index, "code": code, "detail": detail})

    for index, case in enumerate(rows, 1):
        if not isinstance(case, dict):
            error(index, "case_not_object", "Each JSONL line must be an object.")
            continue

        query_id = str(case.get("query_id") or "").strip()
        query = str(case.get("query") or "").strip()
        category = str(case.get("category") or "").strip()
        evidence_mode = str(case.get("evidence_mode") or "").strip()
        if evidence_mode not in {"record", "work"}:
            error(index, "invalid_evidence_mode", "evidence_mode must be 'record' or 'work'.")
        if not query_id:
            error(index, "missing_query_id", "query_id is required.")
        elif query_id in query_ids:
            error(index, "duplicate_query_id", query_id)
        query_ids.add(query_id)
        if not query:
            error(index, "missing_query", "query must be non-empty.")
        if category not in distribution:
            error(index, "unknown_category", category or "(empty)")
        else:
            counts[category] += 1

        abstain = case.get("expect_abstain")
        if not isinstance(abstain, bool):
            error(index, "invalid_abstention_label", "expect_abstain must be boolean.")
        relevant = case.get("relevant_records")
        forbidden = case.get("forbidden_record_ids")
        if not isinstance(relevant, list):
            error(index, "invalid_relevant_records", "relevant_records must be an array.")
            relevant = []
        if not isinstance(forbidden, list) or any(not isinstance(x, str) or not x.strip() for x in forbidden):
            error(index, "invalid_forbidden_ids", "forbidden_record_ids must be an array of non-empty string IDs.")
            forbidden = []
        elif len(forbidden) != len(set(forbidden)):
            error(index, "duplicate_forbidden_ids", "forbidden_record_ids must not contain duplicates.")

        if abstain is True and relevant:
            error(index, "abstention_has_relevant_records", "An abstention case cannot label relevant records.")
        if abstain is False and not relevant:
            error(index, "missing_ground_truth", "A non-abstention case needs at least one relevant record.")
        if not isinstance(case.get("acceptance"), str) or not case["acceptance"].strip():
            error(index, "missing_acceptance_rule", "Each case needs an explicit acceptance rule.")
        generator = case.get("generator")
        if not isinstance(generator, str) or not generator.strip():
            error(index, "missing_generator", "Each case needs a generator identity.")

        seen_pairs: set[tuple[str, str]] = set()
        relevant_ids: set[str] = set()
        for record in relevant:
            if not isinstance(record, dict):
                error(index, "invalid_relevant_record", "Each relevant record must be an object.")
                continue
            record_id = str(record.get("id") or "").strip()
            work_id = str(record.get("work_id") or "").strip()
            rel_path = str(record.get("path") or "").strip()
            excerpt = str(record.get("source_excerpt") or "")
            excerpt_digest = str(record.get("source_excerpt_sha256") or "").strip().lower()
            if not record_id or not work_id or not rel_path:
                error(index, "missing_record_identity", "Each relevant record needs id, work_id and path.")
                continue
            relevant_ids.add(record_id)
            pair = (record_id, rel_path)
            if pair in seen_pairs:
                error(index, "duplicate_relevant_record", f"{record_id} @ {rel_path}")
            seen_pairs.add(pair)
            if not rel_path.startswith("data/"):
                error(index, "non_data_source_path", rel_path)
                continue
            source = (root / rel_path).resolve()
            if root not in source.parents or not source.is_file():
                error(index, "source_path_missing_or_unsafe", rel_path)
                continue
            if len(excerpt.strip()) < 12:
                error(index, "source_excerpt_too_short", f"{record_id} @ {rel_path}")
                continue
            actual_excerpt_digest = hashlib.sha256(excerpt.encode("utf-8")).hexdigest()
            if excerpt_digest != actual_excerpt_digest:
                error(index, "source_excerpt_hash_mismatch", f"{record_id} @ {rel_path}")
                continue
            try:
                source_text = source.read_text(encoding="utf-8")
            except (OSError, UnicodeError) as exc:
                error(index, "source_unreadable", f"{rel_path}: {exc}")
                continue
            if excerpt not in source_text:
                error(index, "source_excerpt_not_found", f"{record_id} @ {rel_path}")
                continue
            try:
                source_document = json.loads(source_text)
            except json.JSONDecodeError:
                error(index, "source_not_valid_json", rel_path)
                continue
            if not _record_contains_excerpt(source_document, record_id, excerpt):
                error(index, "source_excerpt_not_in_cited_record", f"{record_id} @ {rel_path}")
                continue
            source_checks += 1

        overlap = relevant_ids.intersection(forbidden)
        if overlap:
            error(index, "relevant_forbidden_overlap", ", ".join(sorted(overlap)))

        if require_human_review:
            preflight_valid = _validate_preflight(case, index, error)
            if preflight_valid:
                preflighted_cases += 1
            human_valid = _validate_human_review(case, index, error)
            if human_valid and preflight_valid:
                human_approved_cases += 1

    if len(rows) != expected_total:
        errors.append({
            "line": 0,
            "code": "wrong_case_count",
            "detail": f"Expected {expected_total}; found {len(rows)}.",
        })
    for category, expected in distribution.items():
        actual = counts.get(category, 0)
        if actual != expected:
            errors.append({
                "line": 0,
                "code": "wrong_category_count",
                "detail": f"{category}: expected {expected}; found {actual}.",
            })

    return {
        "ok": not errors,
        "case_count": len(rows),
        "expected_case_count": expected_total,
        "category_counts": dict(sorted(counts.items())),
        "expected_category_counts": distribution,
        "source_excerpt_checks": source_checks,
        "preflighted_case_count": preflighted_cases,
        "human_approved_case_count": human_approved_cases,
        "error_count": len(errors),
        "errors": errors,
        "ground_truth_policy": (
            "independently human-approved labels with content-bound review declarations"
            if require_human_review
            else "Mộc source-integrity preflight only; not human ground truth"
        ),
        "preflight_required": require_human_review,
        "human_review_required": require_human_review,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument(
        "--preflight-only",
        action="store_true",
        help="Check source integrity only; never count cases as human-approved.",
    )
    args = parser.parse_args()
    rows: list[dict[str, Any]] = []
    try:
        with args.benchmark.open("r", encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, 1):
                if not line.strip():
                    continue
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError as exc:
                    print(json.dumps({
                        "ok": False,
                        "error": "invalid_jsonl",
                        "line": line_no,
                        "detail": str(exc),
                    }, ensure_ascii=False))
                    return 2
    except OSError as exc:
        print(json.dumps({
            "ok": False,
            "error": "benchmark_unreadable",
            "detail": str(exc),
        }, ensure_ascii=False))
        return 2

    report = validate_benchmark_rows(
        rows,
        args.repo_root,
        require_human_review=not args.preflight_only,
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
