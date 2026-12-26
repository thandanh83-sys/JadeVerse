"""Validate human decisions for the read-only Mộc unverified Graph review queue.

This tool verifies reviewer metadata, endpoint identity and cited source excerpts.
It never writes to the Graph or promotes an edge to verified.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Mapping

QUEUE_VERSION = "moc.graph-unverified-review.v1"
LEDGER_VERSION = "moc.graph-review.v1"
VALID_DECISIONS = {"verified", "rejected", "uncertain"}
VALID_CONFLICT_STATES = {"none", "unresolved"}


def _text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _timestamp_error(value: Any) -> str | None:
    if not isinstance(value, str) or not value.strip():
        return "missing_review_timestamp"
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return "invalid_review_timestamp"
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        return "review_timestamp_missing_timezone"
    return None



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


def _parse_field_path(spec: str) -> tuple[list[str], tuple[int, int] | None] | None:
    """Parse a JSON field path, optionally with a string character slice."""
    value = spec.strip()
    if not value:
        return None
    span = None
    match = re.fullmatch(r"(.+)\[(\d+):(\d+)\]", value)
    if match:
        value = match.group(1)
        span = (int(match.group(2)), int(match.group(3)))
    if value.startswith("$."):
        value = value[2:]
    tokens: list[str] = []
    index = 0
    while index < len(value):
        char = value[index]
        if char in "./":
            index += 1
            continue
        if char == "[":
            close = value.find("]", index + 1)
            if close < 0:
                return None
            token = value[index + 1:close]
            if not token.isdigit():
                return None
            tokens.append(token)
            index = close + 1
            continue
        end = index
        while end < len(value) and value[end] not in "./[]":
            end += 1
        token = value[index:end]
        if not token or any(ch.isspace() for ch in token):
            return None
        tokens.append(token)
        index = end
    return (tokens, span) if tokens else None


def _resolve_field_path(record: Any, spec: str) -> Any:
    parsed = _parse_field_path(spec)
    if parsed is None:
        return None
    tokens, span = parsed
    value = record
    for token in tokens:
        if isinstance(value, dict) and token in value:
            value = value[token]
        elif isinstance(value, list) and token.isdigit() and int(token) < len(value):
            value = value[int(token)]
        else:
            return None
    if span is not None:
        start, end = span
        if not isinstance(value, str) or end < start or end > len(value):
            return None
        value = value[start:end]
    return value


def _field_value_contains_excerpt(value: Any, record_id: str, excerpt: str, *, is_root: bool = True) -> bool:
    if isinstance(value, dict):
        if not is_root:
            nested_ids = {str(value.get(key) or "").strip() for key in ("id", "recordId", "record_id")}
            nested_ids.discard("")
            if nested_ids and record_id not in nested_ids:
                return False
        return any(
            _field_value_contains_excerpt(child, record_id, excerpt, is_root=False)
            for child in value.values()
        )
    if isinstance(value, list):
        return any(
            _field_value_contains_excerpt(child, record_id, excerpt, is_root=False)
            for child in value
        )
    return isinstance(value, str) and excerpt in value


def _record_field_excerpt_status(
    document: Any, record_id: str, field_or_span: str, excerpt: str
) -> str:
    outcomes: set[str] = set()
    identity_keys = ("id", "recordId", "record_id")

    def walk(value: Any) -> None:
        if isinstance(value, dict):
            if any(str(value.get(key) or "").strip() == record_id for key in identity_keys):
                field_value = _resolve_field_path(value, field_or_span)
                if field_value is None:
                    outcomes.add("field_not_found")
                elif _field_value_contains_excerpt(field_value, record_id, excerpt):
                    outcomes.add("valid")
                else:
                    outcomes.add("excerpt_not_in_field")
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(document)
    if "valid" in outcomes:
        return "valid"
    if "excerpt_not_in_field" in outcomes:
        return "excerpt_not_in_field"
    return "field_not_found"

def validate_graph_review_ledger(
    queue: Mapping[str, Any],
    ledger_rows: list[dict[str, Any]],
    repo_root: str | Path,
    *,
    require_complete: bool = False,
) -> dict[str, Any]:
    """Validate decisions against a frozen queue and exact source excerpts."""
    root = Path(repo_root).resolve()
    errors: list[dict[str, Any]] = []

    def error(index: int, code: str, detail: str) -> None:
        errors.append({"line": index, "code": code, "detail": detail})

    if not isinstance(queue, Mapping) or queue.get("version") != QUEUE_VERSION:
        return {
            "ok": False,
            "queue_count": 0,
            "review_count": len(ledger_rows),
            "reviewed_edge_count": 0,
            "missing_edge_count": 0,
            "errors": [{"line": 0, "code": "invalid_queue_version", "detail": QUEUE_VERSION}],
            "policy": "read_only_validate_never_promote",
        }

    queue_items = queue.get("items")
    if not isinstance(queue_items, list):
        queue_items = []
        error(0, "invalid_queue_items", "Queue items must be an array.")

    declared_count = queue.get("review_queue_count")
    if not isinstance(declared_count, int) or isinstance(declared_count, bool):
        error(0, "invalid_queue_count", "review_queue_count must be an integer.")
    elif declared_count != len(queue_items):
        error(0, "queue_count_mismatch", f"Declared {declared_count}; found {len(queue_items)}.")

    queue_by_id: dict[str, dict[str, Any]] = {}
    for index, item in enumerate(queue_items, 1):
        if not isinstance(item, dict):
            error(index, "invalid_queue_item", "Each queue item must be an object.")
            continue
        edge_id = str(item.get("edge_id") or "").strip()
        if not edge_id:
            error(index, "missing_queue_edge_id", "Queue item has no edge_id.")
            continue
        if edge_id in queue_by_id:
            error(index, "duplicate_queue_edge_id", edge_id)
            continue
        queue_by_id[edge_id] = item
        verification = item.get("verification")
        if not isinstance(verification, Mapping) or verification.get("status") != "unverified":
            error(index, "queue_edge_not_unverified", edge_id)
        elif verification.get("decision") is not None:
            error(index, "queue_has_preexisting_decision", edge_id)

    reviewed_ids: set[str] = set()
    for index, row in enumerate(ledger_rows, 1):
        if not isinstance(row, dict):
            error(index, "review_not_object", "Each JSONL row must be an object.")
            continue
        if row.get("review_schema") != LEDGER_VERSION:
            error(index, "invalid_review_schema", LEDGER_VERSION)
        edge_id = str(row.get("edge_id") or "").strip()
        if not edge_id:
            error(index, "missing_edge_id", "edge_id is required.")
            continue
        if edge_id in reviewed_ids:
            error(index, "duplicate_edge_decision", edge_id)
            continue
        reviewed_ids.add(edge_id)
        item = queue_by_id.get(edge_id)
        if item is None:
            error(index, "edge_not_in_queue", edge_id)
            continue

        source = item.get("source") if isinstance(item.get("source"), dict) else {}
        target = item.get("target") if isinstance(item.get("target"), dict) else {}
        expected_identity = {
            "source_node_id": _text(source.get("node_id")),
            "relationship": _text(item.get("relationship")),
            "target_node_id": _text(target.get("node_id")),
        }
        for field, expected in expected_identity.items():
            if _text(row.get(field)) != expected:
                error(index, "edge_identity_mismatch", f"{field}: expected {expected!r}.")

        record_endpoints = {}
        for endpoint in (source, target):
            if _text(endpoint.get("node_type")) == "record":
                endpoint_id = _text(endpoint.get("node_id"))
                if endpoint_id:
                    record_endpoints[endpoint_id] = _text(endpoint.get("repository_path"))

        decision = _text(row.get("decision"))
        if decision not in VALID_DECISIONS:
            error(index, "invalid_decision", decision or "(empty)")
        reviewer = _text(row.get("reviewer"))
        if not reviewer:
            error(index, "missing_reviewer", "Each decision needs a named reviewer identity.")
        ts_error = _timestamp_error(row.get("reviewed_at"))
        if ts_error:
            error(index, ts_error, "reviewed_at must be a valid ISO-8601 timestamp with timezone.")
        if not _text(row.get("rationale")):
            error(index, "missing_rationale", "Each decision needs a source-grounded rationale.")

        conflict_status = _text(row.get("conflict_status")) or "none"
        if conflict_status not in VALID_CONFLICT_STATES:
            error(index, "invalid_conflict_status", conflict_status)
        if decision == "verified" and conflict_status == "unresolved":
            error(index, "unresolved_conflict_cannot_verify", edge_id)

        source_refs = row.get("source_refs")
        if not isinstance(source_refs, list) or not source_refs:
            error(index, "missing_source_refs", "Each decision must cite at least one source reference.")
            continue
        for ref_index, source_ref in enumerate(source_refs, 1):
            if not isinstance(source_ref, dict):
                error(index, "invalid_source_ref", f"Source ref {ref_index} must be an object.")
                continue
            rel_path = _text(source_ref.get("path"))
            record_id = _text(source_ref.get("record_id"))
            field_or_span = _text(source_ref.get("field_or_span"))
            excerpt = source_ref.get("excerpt")
            digest = _text(source_ref.get("excerpt_sha256")).lower()
            if not record_endpoints:
                error(index, "edge_has_no_record_endpoint", edge_id)
                continue
            if record_id not in record_endpoints:
                error(index, "source_record_not_edge_endpoint", record_id)
                continue
            expected_path = record_endpoints[record_id]
            if expected_path and rel_path != expected_path:
                error(index, "source_path_not_edge_endpoint", f"{rel_path} != {expected_path}")
                continue
            if not rel_path.startswith("data/"):
                error(index, "unsafe_source_path", rel_path or "(empty)")
                continue
            source_path = (root / rel_path).resolve()
            if root not in source_path.parents or not source_path.is_file():
                error(index, "source_path_missing_or_unsafe", rel_path)
                continue
            if not record_id or not field_or_span:
                error(index, "missing_source_identity", f"{rel_path} needs record_id and field_or_span.")
            if not isinstance(excerpt, str) or len(excerpt.strip()) < 12 or len(excerpt) > 500:
                error(index, "invalid_source_excerpt", f"{rel_path}: excerpt must contain 12..500 characters.")
                continue
            actual_digest = hashlib.sha256(excerpt.encode("utf-8")).hexdigest()
            if digest != actual_digest:
                error(index, "source_excerpt_hash_mismatch", rel_path)
                continue
            try:
                source_text = source_path.read_text(encoding="utf-8")
            except (OSError, UnicodeError) as exc:
                error(index, "source_unreadable", f"{rel_path}: {exc}")
                continue
            if excerpt not in source_text:
                error(index, "source_excerpt_not_found", rel_path)
                continue
            try:
                source_document = json.loads(source_text)
            except json.JSONDecodeError:
                error(index, "source_not_valid_json", rel_path)
                continue
            if not _record_contains_excerpt(source_document, record_id, excerpt):
                error(index, "source_excerpt_not_in_cited_record", f"{record_id} @ {rel_path}")
            else:
                field_status = _record_field_excerpt_status(
                    source_document, record_id, field_or_span, excerpt
                )
                if field_status == "field_not_found":
                    error(index, "source_field_not_found", f"{field_or_span!r} in {record_id}")
                elif field_status == "excerpt_not_in_field":
                    error(index, "source_excerpt_not_in_cited_field", f"{field_or_span!r} in {record_id}")

    missing_ids = sorted(set(queue_by_id) - reviewed_ids)
    if require_complete and missing_ids:
        error(0, "incomplete_review_coverage", f"{len(missing_ids)} queue edges have no decision.")

    return {
        "ok": not errors,
        "queue_count": len(queue_by_id),
        "review_count": len(ledger_rows),
        "reviewed_edge_count": len(reviewed_ids.intersection(queue_by_id)),
        "missing_edge_count": len(missing_ids),
        "missing_edge_ids": missing_ids,
        "errors": errors,
        "policy": "read_only_validate_never_promote",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--queue", required=True, type=Path)
    parser.add_argument("--ledger", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--require-complete", action="store_true")
    args = parser.parse_args()
    try:
        queue = json.loads(args.queue.read_text(encoding="utf-8"))
        rows = []
        with args.ledger.open("r", encoding="utf-8") as handle:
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
                        "policy": "read_only_validate_never_promote",
                    }, ensure_ascii=False))
                    return 2
        report = validate_graph_review_ledger(
            queue, rows, args.repo_root, require_complete=args.require_complete
        )
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        print(json.dumps({
            "ok": False, "error": "input_unreadable", "detail": str(exc),
            "policy": "read_only_validate_never_promote",
        }, ensure_ascii=False))
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
