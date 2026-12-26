"""Rights-aware output policy for Mộc's protected literary vault."""
from __future__ import annotations
import json
import re
import unicodedata
from typing import Any, Mapping

RIGHTS_STATUSES = frozenset({"public_domain", "licensed", "authorized", "restricted", "unknown"})
EXPORTABLE_STATUSES = frozenset({"public_domain", "licensed", "authorized"})
_ALIASES = {
    "permission_granted": "authorized",
    "public-domain": "public_domain",
    "public domain": "public_domain",
    "copyright_restricted": "restricted",
    "copyright-restricted": "restricted",
    "full_text_not_mirrored_without_permission": "restricted",
    "reading_reference_only_copyright_restricted": "restricted",
    "restricted_read_only": "restricted",
}

def _get(value: Any, key: str, default: Any = None) -> Any:
    try:
        return value[key]
    except (KeyError, IndexError, TypeError):
        return getattr(value, key, default)

def _raw_record(record: Mapping[str, Any] | Any) -> dict[str, Any]:
    raw = _get(record, "raw_json", {})
    if isinstance(raw, str):
        try:
            raw = json.loads(raw or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            raw = {}
    return raw if isinstance(raw, dict) else {}

def normalize_rights_status(value: Any) -> str:
    if not isinstance(value, str):
        return "unknown"
    key = value.strip().casefold()
    return key if key in RIGHTS_STATUSES else _ALIASES.get(key, "unknown")

def classify_record_rights(record: Mapping[str, Any] | Any) -> str:
    raw = _raw_record(record)
    explicit = (raw.get("rightsStatus") or raw.get("rights_status")
                or _get(record, "rights_status") or _get(record, "rightsStatus"))
    normalized = normalize_rights_status(explicit)
    if normalized != "unknown":
        return normalized
    status_values = " ".join(
        str(raw.get(key) or "").casefold()
        for key in ("sourceStatus", "source_status", "recordStatus", "record_status",
                    "externalTextStatus", "external_text_status",
                    "contentReferenceStatus", "content_reference_status",
                    "textStatus", "text_status")
    )
    marker_values = " ".join((status_values, str(explicit or "").casefold()))
    if any(marker in marker_values for marker in (
        "copyright_restricted", "copyright-restricted",
        "full_text_not_mirrored_without_permission",
        "reading_reference_only_copyright_restricted",
    )):
        return "restricted"
    return "unknown"

def permits_full_text_output(record_or_status: Mapping[str, Any] | Any) -> bool:
    status = (classify_record_rights(record_or_status)
              if not isinstance(record_or_status, str)
              else normalize_rights_status(record_or_status))
    return status in EXPORTABLE_STATUSES

def _normalize_for_match(value: str) -> str:
    text = unicodedata.normalize("NFD", str(value or "").casefold().replace("đ", "d"))
    text = "".join(char for char in text if unicodedata.category(char) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()

def protected_source_text_leaks(answer: str, records: list[Mapping[str, Any]]) -> bool:
    """Detect long verbatim source-line echoes from records lacking export rights."""
    normalized_answer = _normalize_for_match(answer)
    if not normalized_answer:
        return False
    padded_answer = f" {normalized_answer} "
    for record in records:
        if permits_full_text_output(record):
            continue
        body = _get(record, "body", "")
        if not isinstance(body, str) or not body.strip():
            continue
        normalized_body = _normalize_for_match(body)
        if len(normalized_body) >= 32 and normalized_body in normalized_answer:
            return True
        for line in body.splitlines():
            normalized_line = _normalize_for_match(line)
            if len(normalized_line) >= 20 and f" {normalized_line} " in padded_answer:
                return True
    return False
