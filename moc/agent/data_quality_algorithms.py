"""Pure data-integrity algorithms for Mộc's future Knowledge and Storage cores."""
from __future__ import annotations
import hashlib, json, posixpath, unicodedata
from collections import defaultdict
from typing import Any, Iterable, Mapping, Sequence

def canonical_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False)

def canonical_sha256(value: Any) -> str:
    return hashlib.sha256(canonical_json(value).encode("utf-8")).hexdigest()

def normalize_source_path(path: str) -> str:
    """Normalize a repository-relative POSIX path and reject traversal/absolute paths."""
    raw = unicodedata.normalize("NFC", str(path)).replace("\\", "/")
    if not raw or raw.startswith("/") or (len(raw) > 1 and raw[1] == ":"):
        raise ValueError("source path must be non-empty and relative")
    normalized = posixpath.normpath(raw)
    if normalized in (".", "..") or normalized.startswith("../"):
        raise ValueError("source path escapes repository root")
    return normalized

def find_duplicate_digests(records: Iterable[Mapping[str, Any]], *,
                           content_field: str = "content") -> dict[str, tuple[str, ...]]:
    groups = defaultdict(list)
    for index, record in enumerate(records):
        record_id = str(record.get("id", index))
        digest = hashlib.sha256(str(record.get(content_field, "")).encode("utf-8")).hexdigest()
        groups[digest].append(record_id)
    return {digest: tuple(ids) for digest, ids in sorted(groups.items()) if len(ids) > 1}

def validate_record_schema(record: Mapping[str, Any], *,
                           required_fields: Sequence[str]) -> list[dict[str, str]]:
    failures = []
    for field in required_fields:
        if field not in record:
            failures.append({"field": field, "reason": "missing"})
        elif record[field] is None or record[field] == "":
            failures.append({"field": field, "reason": "empty"})
    return failures

def reconcile_counts(expected: int, observed: int) -> dict[str, int | bool]:
    if any(isinstance(value, bool) or not isinstance(value, int) or value < 0
           for value in (expected, observed)):
        raise ValueError("counts must be non-negative integers")
    return {"expected": expected, "observed": observed,
            "difference": observed - expected, "matches": expected == observed}
