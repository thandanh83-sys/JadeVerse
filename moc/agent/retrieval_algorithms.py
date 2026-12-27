"""Deterministic lexical retrieval and text similarity algorithms for Mộc."""
from __future__ import annotations
import math, re, unicodedata
from collections import Counter
from typing import Mapping, Sequence

_TOKEN_RE = re.compile(r"[^\W_]+", re.UNICODE)

def normalize_text(text: str) -> str:
    return unicodedata.normalize("NFC", str(text or "")).casefold()

def tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(normalize_text(text))

def term_frequency(text: str) -> Counter[str]:
    return Counter(tokenize(text))

def jaccard_similarity(left: str | Sequence[str], right: str | Sequence[str]) -> float:
    a = set(tokenize(left) if isinstance(left, str) else left)
    b = set(tokenize(right) if isinstance(right, str) else right)
    union = a | b
    return len(a & b) / len(union) if union else 1.0

def levenshtein_distance(left: str, right: str) -> int:
    a, b = str(left), str(right)
    if len(a) < len(b): a, b = b, a
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1):
            current.append(min(current[-1] + 1, previous[j] + 1,
                               previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]

def edit_similarity(left: str, right: str) -> float:
    a, b = normalize_text(left), normalize_text(right)
    size = max(len(a), len(b))
    return 1.0 if size == 0 else 1.0 - levenshtein_distance(a, b) / size

def character_ngrams(text: str, n: int = 3) -> Counter[str]:
    if isinstance(n, bool) or not isinstance(n, int) or n <= 0:
        raise ValueError("n must be a positive integer")
    value = " " + normalize_text(text) + " "
    if not value.strip(): return Counter()
    if len(value) < n: return Counter([value])
    return Counter(value[i:i+n] for i in range(len(value) - n + 1))

def cosine_similarity(left: Mapping[str, float], right: Mapping[str, float]) -> float:
    keys = set(left) | set(right)
    dot = sum(float(left.get(k, 0.0)) * float(right.get(k, 0.0)) for k in keys)
    na = math.sqrt(sum(float(v) ** 2 for v in left.values()))
    nb = math.sqrt(sum(float(v) ** 2 for v in right.values()))
    return dot / (na * nb) if na and nb else 0.0

def tfidf_vectors(documents: Sequence[str]) -> list[dict[str, float]]:
    counts = [Counter(tokenize(doc)) for doc in documents]
    df = Counter()
    for row in counts: df.update(row.keys())
    size, vectors = len(documents), []
    for row in counts:
        vector = {}
        for token, count in row.items():
            idf = math.log((1 + size) / (1 + df[token])) + 1.0
            vector[token] = (1.0 + math.log(count)) * idf
        vectors.append(vector)
    return vectors

def bm25f(query: str, documents: Sequence[Mapping[str, str]], *,
          fields: Mapping[str, float] | None = None,
          k1: float = 1.5, b: float = 0.75) -> list[tuple[str, float]]:
    """BM25F over fields; documents must contain a stable id."""
    if not math.isfinite(k1) or k1 <= 0 or not math.isfinite(b) or not 0 <= b <= 1:
        raise ValueError("k1 must be positive and b must be in [0, 1]")
    terms = list(dict.fromkeys(tokenize(query)))
    if not terms or not documents: return []
    weights = dict(fields or {"title": 3.0, "author": 2.0, "body": 1.0})
    if any(not math.isfinite(float(w)) or float(w) < 0 for w in weights.values()):
        raise ValueError("field weights must be finite and non-negative")
    prepared, lengths, df = [], {f: [] for f in weights}, Counter()
    for doc in documents:
        if "id" not in doc: raise ValueError("every document requires an id")
        field_counts, present = {}, set()
        for field in weights:
            counts = Counter(tokenize(str(doc.get(field, ""))))
            field_counts[field] = counts
            lengths[field].append(sum(counts.values()))
            present.update(counts)
        df.update(present)
        prepared.append((str(doc["id"]), field_counts))
    averages = {f: sum(v) / len(v) if v else 0.0 for f, v in lengths.items()}
    scores, total = [], len(prepared)
    for doc_id, field_counts in prepared:
        score = 0.0
        for term in terms:
            tf = 0.0
            for field, weight in weights.items():
                avg = averages[field]
                length = sum(field_counts[field].values())
                norm = 1.0 - b + b * length / avg if avg else 1.0
                tf += float(weight) * field_counts[field][term] / norm
            if tf:
                idf = math.log(1.0 + (total - df[term] + 0.5) / (df[term] + 0.5))
                score += idf * tf * (k1 + 1.0) / (tf + k1)
        scores.append((doc_id, score))
    return sorted(scores, key=lambda item: (-item[1], item[0]))
