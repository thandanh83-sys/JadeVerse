"""Deterministic query-shaping and planning helpers; no hidden semantic expansion."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Mapping, Sequence

from .text_algorithms import tokenize, expand_query_terms


_QUOTED = re.compile(r'"([^"]+)"|“([^”]+)”')


@dataclass(frozen=True)
class QueryPlan:
    raw_query: str
    normalized_terms: tuple[str, ...]
    exact_phrases: tuple[str, ...]
    requested_fields: tuple[str, ...]
    strategy_order: tuple[str, ...]
    intent_hint: str
    requires_evidence: bool = True


def extract_exact_phrases(query: str) -> tuple[str, ...]:
    return tuple(next(group for group in match if group is not None) for match in _QUOTED.findall(str(query)))


def classify_query_shape(query: str) -> str:
    """Conservative lexical shape hint, not a learned intent probability."""
    value = str(query or "").strip()
    if not value:
        return "empty"
    if '"' in value or "“" in value:
        return "exact_phrase"
    tokens = tokenize(value)
    if len(tokens) <= 2:
        return "short_lookup"
    lowered = value.casefold()
    if any(term in lowered for term in ("tác giả", "nhà thơ", "sáng tác")):
        return "author_lookup"
    if any(term in lowered for term in ("nội dung", "ý nghĩa", "chủ đề", "phân tích")):
        return "content_question"
    return "general_query"


def build_query_plan(
    query: str,
    *,
    aliases: Mapping[str, Sequence[str]] | None = None,
    requested_fields: Sequence[str] = ("title", "author", "body"),
) -> QueryPlan:
    terms = expand_query_terms(query, aliases or {})
    shape = classify_query_shape(query)
    strategies = {
        "empty": (),
        "exact_phrase": ("exact_match", "lexical"),
        "short_lookup": ("exact_match", "metadata", "lexical"),
        "author_lookup": ("metadata", "lexical", "graph"),
        "content_question": ("lexical", "phrase", "graph"),
        "general_query": ("exact_match", "lexical", "metadata", "graph"),
    }
    return QueryPlan(
        raw_query=str(query),
        normalized_terms=terms,
        exact_phrases=extract_exact_phrases(query),
        requested_fields=tuple(dict.fromkeys(str(field) for field in requested_fields)),
        strategy_order=strategies[shape],
        intent_hint=shape,
        requires_evidence=True,
    )
