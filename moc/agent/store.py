"""Mộc Store v1.1 — deterministic retrieval mathematics and evidence ranking.

Python 3.12 standard library + SQLite only. No LLM, GPU, learned weights,
network calls, or mutation of canonical literary records.
"""
from __future__ import annotations

import json
import math
from collections import Counter
from typing import Any, Iterable, Mapping, Sequence

from .language import (
    expand_en_vi,
    levenshtein_similarity,
    normalize_text,
    query_features,
    tokenize_text,
)

BM25_K1 = 1.5
BM25_B = 0.75
W_FIELD_TITLE = 3.0
W_FIELD_AUTHOR = 2.0
W_FIELD_BODY = 1.0
EXACT_ID_TITLE = 5.0
PARTIAL_TITLE = 2.0
LEV_THRESHOLD = 0.80
ALPHA_RESONANCE = 0.5
W_EXACT = 1.0
W_BM25 = 1.0
W_GRAPH = 2.0
W_ENERGY = 0.5
Q_VERIFIED = 1.0
Q_UNVERIFIED = 0.6
Q_DISPUTED = 0.3
C_COMPLETE = 1.0
C_INCOMPLETE = 0.3
C_UNKNOWN = 0.1
FEEDBACK_CAP = 3.0
FEEDBACK_TAU = 5.0
FEEDBACK_RAW_CLAMP = 20
EPS = 1e-9
TIME_HALF_LIFE_DAYS = 30.0
MAX_PRIMARY_RECORDS = 8
MAX_GRAPH_SEEDS = 5
GRAPH_MAX_SEEDS = MAX_GRAPH_SEEDS  # retrieval.py compatibility alias
GRAPH_MAX_RELATED = MAX_RELATED_RECORDS
SHORTEST_PATH_MAX_HOPS = GRAPH_SHORTEST_MAX_HOPS
MAX_RELATED_RECORDS = 6
GRAPH_MAX_HOPS = 2
GRAPH_SHORTEST_MAX_HOPS = 3
GRAPH_TOP_K_PATHS = 3
GRAPH_GAMMA = 0.7
JACCARD_MIN = 0.12
SHARED_INTER_MIN = 2
ALLOWED_NODE_TYPES = frozenset({"record", "author", "genre", "edition", "status"})
ALLOWED_EDGE_TYPES = frozenset({
    "author_of", "written_by", "in_genre", "has_edition", "variant_of",
    "next_poem", "prev_poem", "has_status", "shared_terms",
})
NO_VERIFIED_RELATIONSHIP = "chưa tìm thấy quan hệ được kiểm chứng"


def clip(value: float, lower: float = 0.0, upper: float = 1.0) -> float:
    if lower > upper:
        raise ValueError("lower bound must not exceed upper bound")
    return max(lower, min(upper, float(value)))


def inverse_document_frequency(n_docs: int, df: int) -> float:
    n = max(0, int(n_docs))
    frequency = min(n, max(0, int(df)))
    if n == 0:
        return 0.0
    return math.log(1.0 + (n - frequency + 0.5) / (frequency + 0.5))


def normalize_minmax(values: Sequence[float], epsilon: float = EPS) -> list[float]:
    """v1.1 min-max: flat positive range -> 1; all values <= epsilon -> 0."""
    if not values:
        return []
    finite = [float(value) for value in values]
    if not all(math.isfinite(value) for value in finite):
        raise ValueError("min-max inputs must be finite")
    minimum, maximum = min(finite), max(finite)
    span = maximum - minimum
    if span > epsilon:
        return [(value - minimum) / span for value in finite]
    if maximum == minimum and maximum > epsilon:
        return [1.0] * len(finite)
    if maximum <= epsilon:
        return [0.0] * len(finite)
    return [0.0] * len(finite)


def feedback_tanh(good: int, bad: int) -> float:
    raw = max(-FEEDBACK_RAW_CLAMP, min(
        FEEDBACK_RAW_CLAMP, int(good) - int(bad)
    ))
    return FEEDBACK_CAP * math.tanh(raw / FEEDBACK_TAU)


def time_decay(elapsed_days: float, half_life_days: float = TIME_HALF_LIFE_DAYS) -> float:
    elapsed, half_life = float(elapsed_days), float(half_life_days)
    if elapsed < 0 or half_life <= 0 or not math.isfinite(elapsed + half_life):
        raise ValueError("elapsed days must be >= 0 and half-life must be > 0")
    return math.pow(2.0, -elapsed / half_life)


def stable_softmax(scores: Sequence[float]) -> list[float]:
    values = [float(value) for value in scores]
    if not values:
        return []
    if not all(math.isfinite(value) for value in values):
        raise ValueError("softmax inputs must be finite")
    maximum = max(values)
    exponents = [math.exp(value - maximum) for value in values]
    denominator = sum(exponents)
    if denominator <= 0 or not math.isfinite(denominator):
        return [1.0 / len(values)] * len(values)
    return [value / denominator for value in exponents]


def softmax_evidence_budget(scores: Sequence[float], total_budget: int) -> list[int]:
    """Literal v1.1 allocation: max(1, floor(B_total * p_i)) for each top-K item."""
    if len(scores) > MAX_PRIMARY_RECORDS:
        raise ValueError("EvidencePack accepts at most 8 records")
    probabilities = stable_softmax(scores)
    budget = max(0, int(total_budget))
    return [max(1, math.floor(budget * probability)) for probability in probabilities]


def _counter_for_field(value: Any) -> tuple[Counter[str], int]:
    tokens = tokenize_text(str(value or ""))
    terms = list(tokens)
    terms.extend("\x1f".join((tokens[i], tokens[i + 1]))
                 for i in range(len(tokens) - 1))
    return Counter(terms), len(tokens)


def _row_raw(row: Mapping[str, Any]) -> dict[str, Any]:
    raw = row["raw_json"] if "raw_json" in row.keys() else "{}"
    try:
        value = json.loads(raw or "{}") if isinstance(raw, str) else raw
    except (TypeError, ValueError, json.JSONDecodeError):
        value = {}
    return value if isinstance(value, dict) else {}


def metadata_terms(row: Mapping[str, Any]) -> set[str]:
    raw = _row_raw(row)
    aliases = raw.get("aliases", raw.get("alias", []))
    if isinstance(aliases, str):
        aliases = [aliases]
    if not isinstance(aliases, list):
        aliases = []
    values = [str(row["title"] or ""), str(row["author"] or "")]
    values.extend(str(value) for value in aliases if isinstance(value, str))
    return {token for value in values for token in tokenize_text(value)}


def metadata_jaccard(query_tokens: Iterable[str], row: Mapping[str, Any]) -> float:
    """Query-vs-title/author/aliases overlap; body is intentionally excluded."""
    query = set(query_tokens)
    metadata = metadata_terms(row)
    union = query | metadata
    return len(query & metadata) / len(union) if union else 0.0


def exact_match_score(query: str, row: Mapping[str, Any]) -> float:
    normalized_query = normalize_text(query)
    if not normalized_query:
        return 0.0
    identifier = normalize_text(str(row["id"] or "").replace("-", " ").replace("_", " "))
    title = normalize_text(str(row["title"] or ""))
    if normalized_query == identifier or normalized_query == title:
        return EXACT_ID_TITLE
    if len(normalized_query) >= 2 and title and (
        normalized_query in title or title in normalized_query
    ):
        return PARTIAL_TITLE
    return 0.0


def fuzzy_metadata_similarity(query: str, row: Mapping[str, Any]) -> float:
    """Typo candidate similarity on id/title/author/aliases only."""
    needle = normalize_text(query)
    if not needle or len(needle) > 100:
        return 0.0
    raw = _row_raw(row)
    aliases = raw.get("aliases", raw.get("alias", []))
    if isinstance(aliases, str):
        aliases = [aliases]
    if not isinstance(aliases, list):
        aliases = []
    values = [
        str(row["id"] or "").replace("-", " ").replace("_", " "),
        str(row["title"] or ""),
        str(row["author"] or ""),
        *(str(value) for value in aliases if isinstance(value, str)),
    ]
    return max(
        (levenshtein_similarity(needle, value)
         for value in values if value and len(value) <= 256),
        default=0.0,
    )


def bm25_mml_scores(
    rows: Sequence[Mapping[str, Any]], query: str,
    candidate_ids: set[str] | None = None,
) -> dict[str, float]:
    """Per-field Michaelis–Menten TF saturation with one shared positive IDF.

    Document frequency is the number of documents containing the query feature
    in at least one field. Field lengths and average lengths are independent.
    """
    q_tokens, q_bigrams, _expanded = query_features(query)
    query_features_set = list(dict.fromkeys(
        q_tokens + ["\x1f".join(pair) for pair in q_bigrams]
    ))
    if not rows or not query_features_set:
        return {}

    fields = ("title", "author", "body")
    weights = {
        "title": W_FIELD_TITLE, "author": W_FIELD_AUTHOR, "body": W_FIELD_BODY
    }
    documents: dict[str, dict[str, tuple[Counter[str], int]]] = {}
    df: Counter[str] = Counter()
    length_totals = {name: 0 for name in fields}

    for row in rows:
        record_id = str(row["id"])
        field_data: dict[str, tuple[Counter[str], int]] = {}
        present: set[str] = set()
        for name in fields:
            counter, length = _counter_for_field(row[name] if name in row.keys() else "")
            field_data[name] = (counter, length)
            length_totals[name] += length
            present.update(term for term in query_features_set if counter.get(term, 0) > 0)
        documents[record_id] = field_data
        for term in present:
            df[term] += 1

    n_docs = len(rows)
    average_lengths = {
        name: max(length_totals[name] / max(n_docs, 1), 1.0)
        for name in fields
    }
    results: dict[str, float] = {}
    for row in rows:
        record_id = str(row["id"])
        if candidate_ids is not None and record_id not in candidate_ids:
            continue
        doc_fields = documents[record_id]
        score = 0.0
        for term in query_features_set:
            term_df = df.get(term, 0)
            if term_df <= 0:
                continue
            idf = inverse_document_frequency(n_docs, term_df)
            field_signal = 0.0
            for name in fields:
                counter, length = doc_fields[name]
                tf = counter.get(term, 0)
                if tf <= 0:
                    continue
                km = BM25_K1 * (
                    1.0 - BM25_B
                    + BM25_B * length / average_lengths[name]
                )
                saturation = (BM25_K1 + 1.0) * tf / (km + tf)
                field_signal += weights[name] * saturation
            score += idf * field_signal
        if score > 0.0:
            results[record_id] = score
    return results


def source_quality(row: Mapping[str, Any]) -> float:
    """Read only an explicit numeric sourceQuality; absent means neutral 1.0."""
    raw = _row_raw(row)
    value = raw.get("sourceQuality", raw.get("source_quality"))
    if value is None:
        return 1.0
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 1.0
    if not math.isfinite(number):
        return 1.0
    return clip(number)


def verification_quality(row: Mapping[str, Any]) -> float:
    raw = _row_raw(row)
    values = [
        str(raw.get(key, "") or "").strip().lower()
        for key in (
            "referenceStatus", "verificationStatus", "recordStatus",
            "attributionStatus", "authorshipStatus",
        )
    ]
    if any("disputed" in value for value in values):
        return Q_DISPUTED
    if any(value == "verified" or value.startswith("verified_") for value in values):
        return Q_VERIFIED
    return Q_UNVERIFIED


def completeness_quality(row: Mapping[str, Any]) -> float:
    raw = _row_raw(row)
    values = [
        str(raw.get(key, "") or "").strip().lower()
        for key in ("contentReferenceStatus", "textStatus", "text_status",
                    "contentStatus", "completenessStatus")
    ]
    for value in values:
        if value in {"complete", "complete_text", "complete_transcription"} or value.startswith("complete_"):
            return C_COMPLETE
    for value in values:
        if any(word in value for word in (
            "incomplete", "pending", "needs_review", "needs_source",
            "metadata-only", "source_gap", "partial", "not-present",
        )):
            return C_INCOMPLETE
    return C_UNKNOWN


def rank_candidates(
    rows: Sequence[Mapping[str, Any]],
    exact_scores: Mapping[str, float],
    bm25_scores: Mapping[str, float],
    graph_scores: Mapping[str, float],
    feedback_counts: Mapping[str, tuple[int, int]],
) -> dict[str, dict[str, float]]:
    """Apply v1.1 min-max, relevance energy, verification and tanh feedback."""
    if not rows:
        return {}
    ids = [str(row["id"]) for row in rows]
    bm25 = [max(0.0, float(bm25_scores.get(record_id, 0.0))) for record_id in ids]
    graph = [max(0.0, float(graph_scores.get(record_id, 0.0))) for record_id in ids]
    normalized_bm25 = normalize_minmax(bm25)
    normalized_graph = normalize_minmax(graph)
    resonance = [bm25[i] + ALPHA_RESONANCE * graph[i] for i in range(len(ids))]
    normalized_resonance = normalize_minmax(resonance)

    energy: list[float] = []
    qualities: dict[str, tuple[float, float, float]] = {}
    for row, record_id, r_norm in zip(rows, ids, normalized_resonance):
        quality = source_quality(row)
        verify = verification_quality(row)
        complete = completeness_quality(row)
        mass = quality * verify
        energy.append(mass * r_norm * r_norm)
        qualities[record_id] = (quality, verify, complete)

    normalized_energy = normalize_minmax(energy)
    output: dict[str, dict[str, float]] = {}
    for index, (row, record_id) in enumerate(zip(rows, ids)):
        exact = max(0.0, float(exact_scores.get(record_id, 0.0)))
        raw_bm25 = bm25[index]
        raw_graph = graph[index]
        quality, verify, complete = qualities[record_id]
        good, bad = feedback_counts.get(record_id, (0, 0))
        feedback = feedback_tanh(good, bad)
        evidence = exact > 0.0 or raw_bm25 > EPS or raw_graph > EPS
        non_exact = (
            W_BM25 * normalized_bm25[index]
            + W_GRAPH * normalized_graph[index]
            + W_ENERGY * normalized_energy[index]
        )
        total = (
            exact + non_exact * verify * complete + feedback
            if evidence else 0.0
        )
        output[record_id] = {
            "exact": exact,
            "bm25": raw_bm25,
            "jaccard": 0.0,
            "graph": raw_graph,
            "norm_bm25": normalized_bm25[index],
            "norm_graph": normalized_graph[index],
            "source_quality": quality,
            "verification_quality": verify,
            "completeness": complete,
            "resonance": resonance[index],
            "norm_resonance": normalized_resonance[index],
            "energy": energy[index],
            "norm_energy": normalized_energy[index],
            "non_exact": non_exact,
            "feedback": feedback if evidence else 0.0,
            "total": total,
        }
    return output


def rank_breakdowns(
    rows: Sequence[Mapping[str, Any]],
    query: str,
    exact_scores: Mapping[str, float],
    bm25_scores: Mapping[str, float],
    graph_scores: Mapping[str, float],
    feedback_counts: Mapping[str, tuple[int, int]],
) -> dict[str, dict[str, float]]:
    result = rank_candidates(rows, exact_scores, bm25_scores, graph_scores, feedback_counts)
    tokens, _bigrams, _expanded = query_features(query)
    for row in rows:
        record_id = str(row["id"])
        if record_id in result:
            result[record_id]["jaccard"] = metadata_jaccard(tokens, row)
    return result
