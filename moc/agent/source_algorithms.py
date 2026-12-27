"""Source identity and duplicate-detection helpers; no source is trusted by similarity alone."""
from __future__ import annotations

import hashlib
import re
from typing import Iterable, Mapping, Sequence

from .text_algorithms import normalize_search_text


_SPACE = re.compile(r"\s+")


def content_fingerprint(text: str) -> str:
    normalized = _SPACE.sub(" ", normalize_search_text(text)).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def source_family_key(*, source_id: str = "", source_path: str = "", publisher: str = "") -> str:
    """Prefer explicit stable source identifiers; path/publisher are fallback metadata."""
    values = [str(source_id).strip(), str(source_path).replace("\\", "/").strip(),
              str(publisher).strip().casefold()]
    for value in values:
        if value:
            return value
    return ""


def group_duplicate_content(records: Iterable[Mapping[str, object]]) -> dict[str, tuple[str, ...]]:
    """Group exact normalized-content duplicates; never merge or delete records."""
    groups: dict[str, list[str]] = {}
    for record in records:
        record_id = str(record.get("id", "")).strip()
        body = str(record.get("body", "") or "")
        if not record_id or not body.strip():
            continue
        groups.setdefault(content_fingerprint(body), []).append(record_id)
    return {
        digest: tuple(sorted(ids))
        for digest, ids in sorted(groups.items())
        if len(ids) > 1
    }


def detect_source_family_collisions(
    records: Sequence[Mapping[str, object]]
) -> dict[str, tuple[str, ...]]:
    groups: dict[str, list[str]] = {}
    for record in records:
        key = source_family_key(
            source_id=str(record.get("source_id", "") or ""),
            source_path=str(record.get("source_path", "") or ""),
            publisher=str(record.get("publisher", "") or ""),
        )
        record_id = str(record.get("id", "")).strip()
        if key and record_id:
            groups.setdefault(key, []).append(record_id)
    return {
        key: tuple(sorted(ids))
        for key, ids in sorted(groups.items())
        if len(ids) > 1
    }
