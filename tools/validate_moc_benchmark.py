"""Validate a frozen, Mộc self-reviewed retrieval benchmark.

The validator checks the benchmark contract and every cited source excerpt. It validates deterministic critic attestations and exact source provenance.
Self-review is not independent ground truth.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime
from collections import Counter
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
REVIEWER_ID = "moc-benchmark-critic"
REVIEWER_VERSION = "1.0.0"
REVIEW_CHECKS = ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"]

def review_payload(case: dict[str, Any]) -> dict[str, Any]:
    return {key: case.get(key) for key in ("query_id", "query", "category", "evidence_mode", "relevant_records", "forbidden_record_ids", "expect_abstain", "acceptance", "generator")}

def review_digest(case: dict[str, Any]) -> str:
    encoded = json.dumps(review_payload(case), ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()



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

    def walk(value: Any):
        if isinstance(value, dict):
            if any(str(value.get(key) or "").strip() == record_id for key in identity_keys):
                if own_content_contains(value, is_root=True):
                    return True
            return any(walk(child) for child in value.values())
        if isinstance(value, list):
            return any(walk(child) for child in value)
        return False

    return walk(document)

def validate_benchmark_rows(
    rows: list[dict[str, Any]],
    repo_root: str | Path,
    expected_total: int = EXPECTED_TOTAL,
    expected_distribution: dict[str, int] | None = None,
) -> dict[str, Any]:
    root = Path(repo_root).resolve()
    distribution = expected_distribution or EXPECTED_DISTRIBUTION
    errors: list[dict[str, Any]] = []
    query_ids: set[str] = set()
    counts: Counter[str] = Counter()
    source_checks = 0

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
        if not isinstance(forbidden, list) or any(not str(x).strip() for x in forbidden):
            error(index, "invalid_forbidden_ids", "forbidden_record_ids must be an array of non-empty IDs.")
            forbidden = []
        if abstain is True and relevant:
            error(index, "abstention_has_relevant_records", "An abstention case cannot label relevant records.")
        if abstain is False and not relevant:
            error(index, "missing_ground_truth", "A non-abstention case needs at least one relevant record.")
        if not isinstance(case.get("acceptance"), str) or not case["acceptance"].strip():
            error(index, "missing_acceptance_rule", "Each case needs an explicit acceptance rule.")
        if case.get("review_status") != "moc_approved":
            error(index, "ground_truth_not_reviewed", "Only Mộc-critic-approved cases are accepted.")
        generator = case.get("generator")
        reviewer = case.get("reviewer")
        if not isinstance(generator, str) or not generator.strip():
            error(index, "missing_generator", "Each case needs a generator identity.")
        if reviewer != REVIEWER_ID:
            error(index, "invalid_reviewer", f"reviewer must be {REVIEWER_ID!r}.")
        if generator and reviewer and generator == reviewer:
            error(index, "generator_reviewer_not_separated", "Generator and critic identities must differ.")
        if case.get("reviewer_version") != REVIEWER_VERSION:
            error(index, "invalid_reviewer_version", f"reviewer_version must be {REVIEWER_VERSION}.")
        if case.get("review_checks") != REVIEW_CHECKS:
            error(index, "review_checks_incomplete", "The critic must record every required check.")
        if case.get("review_attestation_sha256") != review_digest(case):
            error(index, "review_attestation_mismatch", "Critic attestation does not match the case payload.")
        if not isinstance(case.get("review_reason"), str) or not case["review_reason"].strip():
            error(index, "missing_review_reason", "Each approved case needs a review reason.")
        reviewed_at = case.get("reviewed_at")
        if not isinstance(reviewed_at, str) or not reviewed_at.strip():
            error(index, "missing_review_timestamp", "Each approved case needs reviewed_at.")
        else:
            try:
                parsed_review_time = datetime.fromisoformat(reviewed_at.strip().replace("Z", "+00:00"))
                if parsed_review_time.tzinfo is None or parsed_review_time.utcoffset() is None:
                    error(index, "review_timestamp_missing_timezone", "reviewed_at must include an explicit timezone.")
            except ValueError:
                error(index, "invalid_review_timestamp", "reviewed_at must be a valid ISO-8601 timestamp.")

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
        overlap = relevant_ids.intersection(str(x) for x in forbidden)
        if overlap:
            error(index, "relevant_forbidden_overlap", ", ".join(sorted(overlap)))

    if len(rows) != expected_total:
        errors.append({
            "line": 0, "code": "wrong_case_count",
            "detail": f"Expected {expected_total}; found {len(rows)}.",
        })
    for category, expected in distribution.items():
        actual = counts.get(category, 0)
        if actual != expected:
            errors.append({
                "line": 0, "code": "wrong_category_count",
                "detail": f"{category}: expected {expected}; found {actual}.",
            })
    return {
        "ok": not errors,
        "case_count": len(rows),
        "expected_case_count": expected_total,
        "category_counts": dict(sorted(counts.items())),
        "expected_category_counts": distribution,
        "source_excerpt_checks": source_checks,
        "error_count": len(errors),
        "errors": errors,
        "ground_truth_policy": "Mộc deterministic critic-reviewed labels; not independent human ground truth",
        "reviewer": REVIEWER_ID,
        "reviewer_version": REVIEWER_VERSION,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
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
                        "ok": False, "error": "invalid_jsonl",
                        "line": line_no, "detail": str(exc),
                    }, ensure_ascii=False))
                    return 2
    except OSError as exc:
        print(json.dumps({"ok": False, "error": "benchmark_unreadable", "detail": str(exc)}))
        return 2
    report = validate_benchmark_rows(rows, args.repo_root)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
