"""Deterministic text-analysis primitives for the pre-core Mộc foundation."""
from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from typing import Iterable, Mapping, Sequence

_WORD = re.compile(r"[^\W_]+", re.UNICODE)


def normalize_unicode(text: str, *, form: str = "NFC") -> str:
    if form not in {"NFC", "NFKC", "NFD", "NFKD"}:
        raise ValueError("unsupported Unicode normalization form")
    return unicodedata.normalize(form, str(text or ""))


def normalize_search_text(text: str) -> str:
    value = normalize_unicode(text, form="NFKC").casefold()
    return " ".join(value.split())


def tokenize(text: str, *, keep_numbers: bool = True) -> list[str]:
    tokens = [item.casefold() for item in _WORD.findall(normalize_unicode(text))]
    return tokens if keep_numbers else [item for item in tokens if not item.isdecimal()]


def character_ngrams(text: str, n: int = 3) -> tuple[str, ...]:
    if isinstance(n, bool) or not isinstance(n, int) or n <= 0:
        raise ValueError("n must be a positive integer")
    value = normalize_search_text(text)
    if not value:
        return ()
    if len(value) < n:
        return (value,)
    return tuple(value[index:index+n] for index in range(len(value)-n+1))


def jaccard_similarity(left: Iterable[str], right: Iterable[str]) -> float:
    a, b = set(left), set(right)
    union = a | b
    return len(a & b) / len(union) if union else 0.0


def weighted_jaccard(left: Mapping[str, float], right: Mapping[str, float]) -> float:
    keys = set(left) | set(right)
    left_values = {key: float(left.get(key, 0)) for key in keys}
    right_values = {key: float(right.get(key, 0)) for key in keys}
    if any(not math.isfinite(value) or value < 0 for value in (*left_values.values(), *right_values.values())):
        raise ValueError("weights must be finite and non-negative")
    denominator = sum(max(left_values[key], right_values[key]) for key in keys)
    numerator = sum(min(left_values[key], right_values[key]) for key in keys)
    return numerator / denominator if denominator else 0.0


def expand_query_terms(query: str, aliases: Mapping[str, Sequence[str]]) -> tuple[str, ...]:
    """Expand only explicit caller-supplied aliases; never invent semantic synonyms."""
    output = list(dict.fromkeys(tokenize(query)))
    known = set(output)
    for term in tuple(output):
        for alias in aliases.get(term, ()):
            for candidate in tokenize(alias):
                if candidate not in known:
                    known.add(candidate)
                    output.append(candidate)
    return tuple(output)


def term_frequency(text: str) -> dict[str, int]:
    return dict(Counter(tokenize(text)))


def cosine_similarity(left: Mapping[str, float], right: Mapping[str, float]) -> float:
    keys = set(left) | set(right)
    dot = sum(float(left.get(k, 0)) * float(right.get(k, 0)) for k in keys)
    norm_a = sum(float(v) ** 2 for v in left.values()) ** 0.5
    norm_b = sum(float(v) ** 2 for v in right.values()) ** 0.5
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)
