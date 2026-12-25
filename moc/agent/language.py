"""Deterministic Vietnamese-English query normalization and expansion."""
from __future__ import annotations

import re
import unicodedata

STOPWORDS_VI = frozenset({
    "va", "la", "cua", "cho", "trong", "mot", "nhung", "cac", "toi",
    "ban", "gi", "nao", "hay", "ve", "voi", "tu", "duoc", "den", "nay",
    "do", "co", "khong", "thi", "ma", "nhu", "khi", "tai", "tren", "duoi",
    "cung", "nhieu", "boi", "vi", "neu",
})
STOPWORDS_EN = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but",
    "by", "for", "from", "had", "has", "have", "he", "her", "hers",
    "him", "his", "i", "if", "in", "into", "is", "it", "its", "me",
    "my", "of", "on", "or", "our", "ours", "she", "that", "the",
    "their", "theirs", "them", "then", "there", "these", "they", "this",
    "those", "to", "was", "we", "were", "what", "when", "where", "which",
    "who", "why", "will", "with", "you", "your", "yours",
})
STOPWORDS = STOPWORDS_VI | STOPWORDS_EN

# Frozen concept vocabulary: token expansion is deterministic and offline.
EN_VI = {
    "author": ("tac", "gia"),
    "poem": ("tho",),
    "incomplete": ("khuyet", "cau"),
    "complete": ("day", "du"),
    "genre": ("the", "loai"),
    "edition": ("phien", "ban"),
    "status": ("trang", "thai"),
}
VI_EN = {
    ("tac", "gia"): ("author",),
    ("tho",): ("poem",),
    ("khuyet", "cau"): ("incomplete",),
    ("day", "du"): ("complete",),
    ("the", "loai"): ("genre",),
    ("phien", "ban"): ("edition",),
    ("trang", "thai"): ("status",),
}


def normalize_text(text: str) -> str:
    value = str(text or "").replace("đ", "d").replace("Đ", "D")
    value = unicodedata.normalize("NFD", value).lower()
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9\s]+", " ", value).strip()


def tokenize_text(text: str) -> list[str]:
    return [
        token for token in normalize_text(text).split()
        if len(token) >= 2 and token not in STOPWORDS
    ]


def expand_en_vi(tokens: list[str] | tuple[str, ...]) -> list[str]:
    original = list(tokens)
    expanded = list(original)
    for token in original:
        expanded.extend(EN_VI.get(token, ()))
    for phrase, translations in VI_EN.items():
        width = len(phrase)
        for index in range(0, len(original) - width + 1):
            if tuple(original[index:index + width]) == phrase:
                expanded.extend(translations)
    return list(dict.fromkeys(expanded))


def query_features(query: str) -> tuple[list[str], list[tuple[str, str]], list[str]]:
    original = tokenize_text(query)
    expanded = expand_en_vi(original)
    bigrams = [
        (original[index], original[index + 1])
        for index in range(len(original) - 1)
    ]
    return expanded, bigrams, original


def levenshtein_distance(left: str, right: str) -> int:
    a, b = str(left), str(right)
    if len(a) < len(b):
        a, b = b, a
    if not b:
        return len(a)
    previous = list(range(len(b) + 1))
    for i, char_a in enumerate(a, 1):
        current = [i]
        for j, char_b in enumerate(b, 1):
            current.append(min(
                current[j - 1] + 1,
                previous[j] + 1,
                previous[j - 1] + (char_a != char_b),
            ))
        previous = current
    return previous[-1]


def levenshtein_similarity(left: str, right: str) -> float:
    a, b = normalize_text(left), normalize_text(right)
    denominator = max(len(a), len(b), 1)
    return 1.0 - levenshtein_distance(a, b) / denominator
