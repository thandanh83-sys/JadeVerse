"""Strict validator for the cross-runtime moc.input.v2 boundary."""
from __future__ import annotations

from typing import Any

_REQUIRED = {
    "version", "original_query", "analysis_query", "retrieval_query",
    "request_query", "subject_query", "intent", "entities",
    "ambiguity_status", "exclude_ids", "context_entities",
    "core_keyword", "facet_query", "query_variants",
}
_ALIASES = {
    "originalQuery", "normalizedQuery", "retrievalQuery", "requestQuery",
    "subjectQuery", "coreKeyword", "facetQuery", "queryVariants",
}
_ALLOWED = _REQUIRED | _ALIASES
_AMBIGUITY = {"clear", "detected", "not_evaluated"}


class InputContractError(ValueError):
    """Raised when a cross-runtime input contract is malformed or inconsistent."""


def _string(value: Any, field: str, *, required: bool = False, limit: int = 5000) -> str:
    if value is None and not required:
        return ""
    if not isinstance(value, str):
        raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field} must be a string")
    if len(value) > limit:
        raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field} exceeds its size limit")
    if required and not value.strip():
        raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field} is required")
    return value


def _entity_list(value: Any, field: str) -> list[dict[str, str | None]]:
    if not isinstance(value, list) or len(value) > 64:
        raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field} must be a bounded array")
    result = []
    for index, entity in enumerate(value):
        if not isinstance(entity, dict) or set(entity) - {"id", "name", "type"}:
            raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field}[{index}] has an invalid shape")
        item: dict[str, str | None] = {}
        for key, limit in (("id", 500), ("name", 500), ("type", 64)):
            raw = entity.get(key)
            if raw is not None and not isinstance(raw, str):
                raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field}[{index}].{key} must be a string or null")
            if isinstance(raw, str) and len(raw) > limit:
                raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field}[{index}].{key} is too long")
            item[key] = raw
        result.append(item)
    return result


def _string_list(value: Any, field: str, *, max_items: int, max_length: int) -> list[str]:
    if not isinstance(value, list) or len(value) > max_items:
        raise InputContractError(f"MOC_INPUT_CONTRACT_INVALID: {field} must be a bounded array")
    result = []
    for index, item in enumerate(value):
        result.append(_string(item, f"{field}[{index}]", required=True, limit=max_length))
    return result


def validate_input_contract(
    value: Any,
    *,
    expected_query: str | None = None,
) -> dict[str, Any]:
    """Validate and return a defensive copy of a moc.input.v2 payload."""
    if not isinstance(value, dict):
        raise InputContractError("MOC_INPUT_CONTRACT_INVALID: contract must be an object")
    unknown = set(value) - _ALLOWED
    missing = _REQUIRED - set(value)
    if unknown:
        raise InputContractError("MOC_INPUT_CONTRACT_INVALID: unexpected contract fields")
    if missing:
        raise InputContractError("MOC_INPUT_CONTRACT_INVALID: required contract fields are missing")
    if value.get("version") != "moc.input.v2":
        raise InputContractError("MOC_INPUT_CONTRACT_INVALID: unsupported version")

    result = {
        "version": "moc.input.v2",
        "original_query": _string(value["original_query"], "original_query", required=True),
        "analysis_query": _string(value["analysis_query"], "analysis_query"),
        "retrieval_query": _string(value["retrieval_query"], "retrieval_query"),
        "request_query": _string(value["request_query"], "request_query"),
        "subject_query": _string(value["subject_query"], "subject_query"),
        "intent": _string(value["intent"], "intent", required=True, limit=100),
        "entities": _entity_list(value["entities"], "entities"),
        "ambiguity_status": value["ambiguity_status"],
        "exclude_ids": _string_list(value["exclude_ids"], "exclude_ids", max_items=128, max_length=500),
        "context_entities": _entity_list(value["context_entities"], "context_entities"),
        "core_keyword": _string(value["core_keyword"], "core_keyword"),
        "facet_query": _string(value["facet_query"], "facet_query"),
        "query_variants": _string_list(value["query_variants"], "query_variants", max_items=8, max_length=1000),
    }
    if result["ambiguity_status"] not in _AMBIGUITY:
        raise InputContractError("MOC_INPUT_CONTRACT_INVALID: ambiguity_status is invalid")
    if expected_query is not None and result["original_query"] != expected_query:
        raise InputContractError("MOC_INPUT_CONTRACT_MISMATCH: original_query does not match the request")
    for canonical, alias in (
        ("original_query", "originalQuery"),
        ("analysis_query", "normalizedQuery"),
        ("retrieval_query", "retrievalQuery"),
        ("request_query", "requestQuery"),
        ("subject_query", "subjectQuery"),
        ("core_keyword", "coreKeyword"),
        ("facet_query", "facetQuery"),
    ):
        if alias in value and value[alias] != result[canonical]:
            raise InputContractError(f"MOC_INPUT_CONTRACT_MISMATCH: {alias} disagrees with {canonical}")
    if "queryVariants" in value:
        aliases = _string_list(value["queryVariants"], "queryVariants", max_items=8, max_length=1000)
        if aliases != result["query_variants"]:
            raise InputContractError("MOC_INPUT_CONTRACT_MISMATCH: queryVariants disagrees with query_variants")
    return result
