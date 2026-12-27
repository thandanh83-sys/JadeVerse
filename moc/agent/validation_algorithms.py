"""Data, provenance and Unicode validation primitives for Mộc ingestion."""
from __future__ import annotations

import hashlib
import unicodedata
from collections import Counter
from pathlib import PurePosixPath
from typing import Iterable, Mapping, Sequence


def sha256_text(text: str) -> str:
    return hashlib.sha256(str(text).encode("utf-8")).hexdigest()


def inspect_unicode(text: str) -> dict[str, object]:
    value = str(text)
    suspicious_controls = [
        {"index": index, "codepoint": f"U+{ord(char):04X}"}
        for index, char in enumerate(value)
        if unicodedata.category(char) == "Cc" and char not in "\n\r\t"
    ]
    format_controls = [
        {
            "index": index,
            "codepoint": f"U+{ord(char):04X}",
            "name": unicodedata.name(char, "UNKNOWN"),
        }
        for index, char in enumerate(value)
        if unicodedata.category(char) == "Cf"
    ]
    return {
        "characters": len(value),
        "replacement_characters": value.count("\ufffd"),
        "nul_characters": value.count("\x00"),
        "suspicious_controls": suspicious_controls,
        "format_controls": format_controls,
        "valid_utf8_encoding": _encodable(value),
    }


def _encodable(text: str) -> bool:
    try:
        text.encode("utf-8", errors="strict")
        return True
    except UnicodeEncodeError:
        return False


def validate_relative_source_path(path: str) -> bool:
    value = str(path).replace("\\", "/")
    parsed = PurePosixPath(value)
    return (
        bool(value)
        and value not in {".", "./"}
        and not parsed.is_absolute()
        and not (len(value) >= 2 and value[1] == ":")
        and ".." not in parsed.parts
        and "\x00" not in value
    )


def audit_record_ids(records: Iterable[Mapping[str, object]]) -> dict[str, object]:
    ids = [str(record.get("id") or "").strip() for record in records]
    counts = Counter(ids)
    missing = sum(not item for item in ids)
    duplicates = sorted(item for item, count in counts.items() if item and count > 1)
    return {
        "record_count": len(ids),
        "unique_nonempty_ids": len({item for item in ids if item}),
        "missing_id_count": missing,
        "duplicate_ids": duplicates,
        "valid": missing == 0 and not duplicates,
    }


def audit_source_identity(
    record_id: str, source_path: str, source_id: str, repository_path: str
) -> dict[str, object]:
    normalized_source = str(source_path).replace("\\", "/")
    normalized_repo = str(repository_path).replace("\\", "/")
    safe = (
        validate_relative_source_path(normalized_source)
        and validate_relative_source_path(normalized_repo)
    )
    expected = f"{normalized_source}#{source_id}"
    composite = bool(str(source_id).strip()) and str(record_id) == expected
    same_path = normalized_repo == f"data/{normalized_source}"
    return {
        "status": "verified" if safe and composite and same_path else "mismatch",
        "safe_paths": safe,
        "composite_id_match": composite,
        "repository_path_match": same_path,
        "expected_id": expected,
    }


def completeness_ratio(
    required_fields: Sequence[str], record: Mapping[str, object]
) -> float:
    if not required_fields:
        return 1.0
    present = sum(
        record.get(field) is not None and bool(str(record.get(field)).strip())
        for field in required_fields
    )
    return present / len(required_fields)
