"""Mộc Store v1.2-FINAL-MASTER.

Offline, deterministic retrieval mathematics for Python 3.12 + SQLite/FTS5.
FTS5 is candidate generation only; all lexical scores are computed here in
Python. No LLM, GPU, learned weights, network access, or text generation.
"""
from __future__ import annotations

import hashlib
import json
import math
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Mapping, Sequence

from .language import levenshtein_similarity, normalize_text, query_features, tokenize_text

BM25_K1 = 1.5
BM25_B = 0.75
W_FIELD_TITLE = 3.0
W_FIELD_AUTHOR = 2.0
W_FIELD_BODY = 1.0
EXACT_ID_TITLE = 5.0
PARTIAL_TITLE = 2.0
LEV_THRESHOLD = 0.80
LEV_BONUS_SCALE = 2.0
W_LEV = 1.0
W_EXACT = 1.0
W_BM25 = 1.0
W_GRAPH = 2.0
W_ENERGY = 0.5
ALPHA_RESONANCE = 0.5
Q_VERIFIED = 1.0
Q_UNVERIFIED = 0.6
Q_DISPUTED = 0.3
C_COMPLETE = 1.0
C_INCOMPLETE = 0.3
C_UNKNOWN = 0.1
FEEDBACK_CAP = 3.0
FEEDBACK_TAU = 5.0
FEEDBACK_RAW_CLAMP = 20
MAX_PRIMARY_RECORDS = 8
MAX_GRAPH_SEEDS = 5
GRAPH_MAX_SEEDS = MAX_GRAPH_SEEDS  # compatibility alias for typed retrieval
MAX_RELATED_RECORDS = 6
GRAPH_MAX_HOPS = 2
GRAPH_SHORTEST_MAX_HOPS = 3
GRAPH_TOP_K_PATHS = 3
GRAPH_GAMMA = 0.7
JACCARD_MIN = 0.12
SHARED_INTER_MIN = 2
B_TOTAL_DEFAULT = 800
EPS = 1e-9
TIME_HALF_LIFE_DAYS = 30.0
SQ_CANONICAL = 1.0
SQ_VERIFIED_SECONDARY = 0.85
SQ_MANUSCRIPT = 0.6
SQ_UNCERTAIN = 0.4
SQ_DEFAULT = 0.7
QUANT_K_INTERNAL = 6
QUANT_K_DISPLAY = 2
MASK_EVIDENCE = 120
MASK_EXACT_BM25_GRAPH = 56
MASK_LEV_ONLY = 64

FLAG_VERIFIED = 1
FLAG_COMPLETE = 2
FLAG_INCOMPLETE = 4
FLAG_EXACT_HIT = 8
FLAG_BM25_HIT = 16
FLAG_GRAPH_HIT = 32
FLAG_LEV_FALLBACK = 64
FLAG_HAS_FEEDBACK = 128

ALLOWED_NODE_TYPES = frozenset({"record", "author", "genre", "edition", "status"})
ALLOWED_EDGE_TYPES = frozenset({
    "author_of", "written_by", "in_genre", "has_edition", "variant_of",
    "next_poem", "prev_poem", "has_status", "shared_terms",
})
EDGE_WEIGHTS = {
    "author_of": 1.0, "written_by": 1.0, "variant_of": 0.9,
    "has_edition": 0.8, "in_genre": 0.7, "has_status": 0.6,
    "next_poem": 0.4, "prev_poem": 0.4,
}
NO_VERIFIED_RELATIONSHIP = "chưa tìm thấy quan hệ được kiểm chứng"
BIGRAM_SEPARATOR = "\x1f"
SOURCE_QUALITY_LEVELS = {
    "canonical": SQ_CANONICAL,
    "verified_secondary": SQ_VERIFIED_SECONDARY,
    "manuscript": SQ_MANUSCRIPT,
    "uncertain": SQ_UNCERTAIN,
}


def _get(row: Mapping[str, Any], key: str, default: Any = None) -> Any:
    try:
        return row[key] if key in row.keys() else default
    except (AttributeError, KeyError, TypeError):
        try:
            return row.get(key, default)
        except AttributeError:
            return default


def _raw_record(row: Mapping[str, Any]) -> dict[str, Any]:
    value = _get(row, "raw_json", {})
    if isinstance(value, str):
        try:
            value = json.loads(value or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            value = {}
    return value if isinstance(value, dict) else {}


def clip(value: float, lower: float = 0.0, upper: float = 1.0) -> float:
    if lower > upper:
        raise ValueError("lower bound must not exceed upper bound")
    number = float(value)
    if not math.isfinite(number):
        return lower
    return max(lower, min(upper, number))


def q10(value: float, k: int = QUANT_K_INTERNAL) -> float:
    """Decimal quantization with round-half-even; NaN/Inf map to zero."""
    number = float(value)
    if not math.isfinite(number):
        return 0.0
    if not isinstance(k, int) or k < 0 or k > 12:
        raise ValueError("k must be an integer between 0 and 12")
    scaled = number * (10 ** k)
    if not math.isfinite(scaled):
        return 0.0
    return round(scaled) / (10 ** k)


Q10 = q10


def inverse_document_frequency(n_docs: int, df: int) -> float:
    n = max(0, int(n_docs))
    frequency = min(n, max(0, int(df)))
    if n == 0:
        return 0.0
    return math.log(1.0 + (n - frequency + 0.5) / (frequency + 0.5))


def information_content_bits(n_docs: int, df: int) -> float:
    """Bit form equals BM25 IDF divided by ln(2)."""
    n = max(0, int(n_docs))
    frequency = min(n, max(0, int(df)))
    if n == 0:
        return 0.0
    return -math.log2((frequency + 0.5) / (n + 1.0))


def information_content_hartleys(n_docs: int, df: int) -> float:
    return information_content_bits(n_docs, df) / math.log2(10.0)


def normalize_minmax(values: Sequence[float], epsilon: float = EPS) -> list[float]:
    if not values:
        return []
    numbers = [float(value) for value in values]
    numbers = [value if math.isfinite(value) else 0.0 for value in numbers]
    minimum, maximum = min(numbers), max(numbers)
    span = maximum - minimum
    if span > epsilon:
        return [(value - minimum) / span for value in numbers]
    if maximum == minimum and maximum > epsilon:
        return [1.0] * len(numbers)
    if maximum <= epsilon:
        return [0.0] * len(numbers)
    return [0.0] * len(numbers)


def normalize_minmax_map(
    values: Mapping[str, float], candidate_ids: Sequence[str], epsilon: float = EPS
) -> dict[str, float]:
    ids = list(candidate_ids)
    normalized = normalize_minmax(
        [float(values.get(key, 0.0)) for key in ids], epsilon
    )
    return dict(zip(ids, normalized))


def stable_softmax(scores: Sequence[float]) -> list[float]:
    values = [float(value) for value in scores]
    if not values:
        return []
    values = [value if math.isfinite(value) else 0.0 for value in values]
    maximum = max(values)
    exponents = [math.exp(value - maximum) for value in values]
    denominator = math.fsum(exponents)
    if denominator <= 0.0 or not math.isfinite(denominator):
        return [1.0 / len(values)] * len(values)
    return [value / denominator for value in exponents]


def softmax_evidence_budget(
    scores: Sequence[float], total_budget: int = B_TOTAL_DEFAULT
) -> list[int]:
    if len(scores) > MAX_PRIMARY_RECORDS:
        raise ValueError(f"EvidencePack top-K must be <= {MAX_PRIMARY_RECORDS}")
    probabilities = stable_softmax(scores)
    budget = max(0, int(total_budget))
    return [max(1, math.floor(budget * p)) for p in probabilities]


def feedback_tanh(good: int, bad: int) -> float:
    raw = max(-FEEDBACK_RAW_CLAMP, min(
        FEEDBACK_RAW_CLAMP, int(good) - int(bad)
    ))
    return FEEDBACK_CAP * math.tanh(raw / FEEDBACK_TAU)


def time_decay(elapsed_days: float, half_life_days: float = TIME_HALF_LIFE_DAYS) -> float:
    elapsed = max(0.0, float(elapsed_days))
    half_life = float(half_life_days)
    if not math.isfinite(elapsed) or not math.isfinite(half_life) or half_life <= 0:
        return 1.0
    return math.pow(2.0, -elapsed / half_life)


def _parse_datetime(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    try:
        parsed = value if isinstance(value, datetime) else datetime.fromisoformat(
            str(value).strip().replace("Z", "+00:00")
        )
    except (TypeError, ValueError, OverflowError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def compute_D_time(updated_at: Any, now: Any = None) -> float:
    """Invalid/None timestamps and future timestamps both decay by 1.0."""
    updated = _parse_datetime(updated_at)
    if updated is None:
        return 1.0
    current = _parse_datetime(now) if now is not None else datetime.now(timezone.utc)
    if current is None:
        return 1.0
    delta_days = max(0.0, (current - updated).total_seconds() / 86400.0)
    return time_decay(delta_days, TIME_HALF_LIFE_DAYS)


def _field_terms(value: Any) -> tuple[Counter[str], int]:
    tokens = tokenize_text(str(value or ""))
    terms = Counter(tokens)
    for index in range(len(tokens) - 1):
        terms[BIGRAM_SEPARATOR.join(tokens[index:index + 2])] += 1
    return terms, len(tokens)


def prepare_bm25_corpus(
    rows: Sequence[Mapping[str, Any]],
) -> tuple[dict[str, dict[str, tuple[Counter[str], int]]], dict[str, float]]:
    """Pre-tokenize the corpus once and derive the exact v1.2 BM25 corpus stats.

    This is a cacheable preparation step only. It does not calculate scores or
    change Store v1.2 weights, term frequency, document frequency, or IDF.
    """
    fields = ("title", "author", "body")
    documents: dict[str, dict[str, tuple[Counter[str], int]]] = {}
    totals = {field: 0 for field in fields}
    document_frequency: Counter[str] = Counter()

    for row in rows:
        record_id = str(_get(row, "id", ""))
        per_field: dict[str, tuple[Counter[str], int]] = {}
        present: set[str] = set()
        for field in fields:
            tokens = tokenize_text(str(_get(row, field, "") or ""))
            terms = Counter(tokens)
            for index in range(len(tokens) - 1):
                terms[BIGRAM_SEPARATOR.join(tokens[index:index + 2])] += 1
            per_field[field] = (terms, len(tokens))
            totals[field] += len(tokens)
            present.update(tokens)
        documents[record_id] = per_field
        document_frequency.update(present)

    n_docs = len(rows)
    stats: dict[str, float] = {"N": float(n_docs)}
    for field in fields:
        stats[f"avgdl_{field}"] = max(totals[field] / max(n_docs, 1), 1.0)
    stats.update({
        f"df:{term}": float(count)
        for term, count in document_frequency.items()
    })
    return documents, stats


def bm25_mml_scores(
    rows: Sequence[Mapping[str, Any]],
    query: str,
    candidate_ids: set[str] | None = None,
    corpus_stats: Mapping[str, float] | None = None,
    prepared_documents: Mapping[str, Mapping[str, tuple[Counter[str], int]]] | None = None,
) -> dict[str, float]:
    """Per-field BM25-MML with corpus-wide N, df and average field lengths."""
    if not rows:
        return {}
    q_tokens, q_bigrams, _original = query_features(query)
    # v1.2 formula (8) sums lexical query tokens Q only.
    # Q_bigram is reserved for FTS5 phrase candidate generation.
    query_terms = list(dict.fromkeys(q_tokens))
    if not query_terms:
        return {}

    fields = ("title", "author", "body")
    weights = {"title": W_FIELD_TITLE, "author": W_FIELD_AUTHOR, "body": W_FIELD_BODY}
    df: Counter[str] = Counter()
    lengths = {field: 0 for field in fields}

    if prepared_documents is not None and corpus_stats is not None:
        # The caller owns the revision-checked cache lifecycle. Use immutable
        # prepared term counters while retaining the exact scoring loop below.
        documents = prepared_documents
    else:
        documents: dict[str, dict[str, tuple[Counter[str], int]]] = {}
        for row in rows:
            record_id = str(_get(row, "id", ""))
            per_field = {}
            present: set[str] = set()
            for field in fields:
                counts, length = _field_terms(_get(row, field, ""))
                per_field[field] = (counts, length)
                lengths[field] += length
                present.update(term for term in query_terms if counts.get(term, 0) > 0)
            documents[record_id] = per_field
            for term in present:
                df[term] += 1

    n_docs = int((corpus_stats or {}).get("N", len(rows)))
    average_lengths = {
        field: max(
            float((corpus_stats or {}).get(
                f"avgdl_{field}", lengths[field] / max(len(rows), 1)
            )),
            1.0,
        )
        for field in fields
    }
    cached_df = corpus_stats or {}
    output: dict[str, float] = {}
    for row in rows:
        record_id = str(_get(row, "id", ""))
        if candidate_ids is not None and record_id not in candidate_ids:
            continue
        per_field = documents[record_id]
        score = 0.0
        for term in query_terms:
            term_df = int(cached_df.get(f"df:{term}", df.get(term, 0)))
            idf = inverse_document_frequency(n_docs, term_df)
            if idf <= 0:
                continue
            weighted = 0.0
            for field in fields:
                counts, dl = per_field[field]
                tf = counts.get(term, 0)
                if tf <= 0:
                    continue
                km = BM25_K1 * (1.0 - BM25_B + BM25_B * dl / average_lengths[field])
                saturation = (BM25_K1 + 1.0) * tf / (km + tf)
                weighted += weights[field] * saturation
            score += idf * weighted
        if score > 0 and math.isfinite(score):
            output[record_id] = score
    return output


def metadata_terms(row: Mapping[str, Any]) -> set[str]:
    raw = _raw_record(row)
    aliases = raw.get("aliases", raw.get("alias", []))
    if isinstance(aliases, str):
        aliases = aliases.split("|")
    if not isinstance(aliases, list):
        aliases = []
    values = [
        str(_get(row, "title", "") or ""),
        str(_get(row, "author", "") or ""),
        *(str(alias) for alias in aliases if isinstance(alias, str)),
    ]
    return {token for value in values for token in tokenize_text(value)}


def metadata_jaccard(query_tokens: Sequence[str], row: Mapping[str, Any]) -> float:
    left, right = set(query_tokens), metadata_terms(row)
    return len(left & right) / max(len(left | right), 1)


def exact_match_score(query: str, row: Mapping[str, Any]) -> float:
    q_norm = normalize_text(query)
    if not q_norm:
        return 0.0
    id_norm = normalize_text(str(_get(row, "id", "") or ""))
    title_norm = normalize_text(str(_get(row, "title", "") or ""))
    if q_norm == id_norm or q_norm == title_norm:
        return EXACT_ID_TITLE
    if title_norm and q_norm in title_norm:
        return PARTIAL_TITLE
    return 0.0


def fuzzy_metadata_similarity(query: str, row: Mapping[str, Any]) -> float:
    """Levenshtein max over non-empty id/title/author and each alias separately."""
    q_norm = normalize_text(query)
    if not q_norm:
        return 0.0
    raw = _raw_record(row)
    aliases = raw.get("aliases", raw.get("alias", []))
    if isinstance(aliases, str):
        aliases = aliases.split("|")
    if not isinstance(aliases, list):
        aliases = []
    candidates = [
        normalize_text(str(_get(row, "id", "") or "")),
        normalize_text(str(_get(row, "title", "") or "")),
        normalize_text(str(_get(row, "author", "") or "")),
    ]
    candidates.extend(
        normalize_text(alias) for alias in aliases if isinstance(alias, str)
    )
    candidates = [value for value in candidates if value]
    if not candidates:
        return 0.0
    return max(levenshtein_similarity(q_norm, value) for value in candidates)


def levenshtein_score(query: str, row: Mapping[str, Any]) -> float:
    similarity = fuzzy_metadata_similarity(query, row)
    return LEV_BONUS_SCALE * similarity if similarity >= LEV_THRESHOLD else 0.0


def source_quality(row: Mapping[str, Any]) -> float:
    raw = _raw_record(row)
    stored = _get(row, "source_quality", None)
    candidates = [stored, raw.get("sourceQuality", raw.get("source_quality"))]
    for candidate in candidates:
        if candidate is None:
            continue
        try:
            number = float(candidate)
            if math.isfinite(number) and 0 < number <= 1:
                return number
        except (TypeError, ValueError):
            pass
    level = str(
        raw.get("sourceQualityLevel") or raw.get("source_quality_level")
        or raw.get("sourceQualityClass") or raw.get("source_quality_class") or ""
    ).strip().lower()
    return SOURCE_QUALITY_LEVELS.get(level, SQ_DEFAULT)


def verification_status(row: Mapping[str, Any]) -> str:
    raw = _raw_record(row)
    values = [
        str(_get(row, "status", "") or "").strip().lower(),
        str(raw.get("status") or "").strip().lower(),
        str(raw.get("referenceStatus") or "").strip().lower(),
        str(raw.get("verificationStatus") or "").strip().lower(),
        str(raw.get("recordStatus") or "").strip().lower(),
        str(raw.get("authorshipStatus") or "").strip().lower(),
        str(raw.get("attributionStatus") or "").strip().lower(),
    ]
    if any("disputed" in value for value in values):
        return "disputed"
    if any(value == "verified" or value.startswith("verified_") for value in values):
        return "verified"
    return "unverified"


def verification_quality(row: Mapping[str, Any]) -> float:
    return {
        "verified": Q_VERIFIED,
        "unverified": Q_UNVERIFIED,
        "disputed": Q_DISPUTED,
    }[verification_status(row)]


def completeness_status(row: Mapping[str, Any]) -> str:
    raw = _raw_record(row)
    values = [
        str(_get(row, "completeness", "") or "").strip().lower(),
        str(raw.get("completeness") or "").strip().lower(),
        str(raw.get("contentReferenceStatus") or "").strip().lower(),
        str(raw.get("textStatus") or raw.get("text_status") or "").strip().lower(),
        str(raw.get("completenessStatus") or "").strip().lower(),
        str(_get(row, "text_status", "") or "").strip().lower(),
    ]
    if any(
        value in {"complete", "complete_text", "complete_transcription"}
        or value.startswith("complete_") for value in values
    ):
        return "complete"
    if any(any(marker in value for marker in (
        "incomplete", "partial", "pending", "needs_review", "needs_source",
        "metadata-only", "metadata_only", "source_gap",
    )) for value in values):
        return "incomplete"
    return "unknown"


def completeness_quality(row: Mapping[str, Any]) -> float:
    return {
        "complete": C_COMPLETE,
        "incomplete": C_INCOMPLETE,
        "unknown": C_UNKNOWN,
    }[completeness_status(row)]


def compute_flags_static(status: str, completeness: str, has_feedback: bool | int) -> int:
    flags = 0
    if str(status).lower() == "verified":
        flags |= FLAG_VERIFIED
    if str(completeness).lower() == "complete":
        flags |= FLAG_COMPLETE
    elif str(completeness).lower() == "incomplete":
        flags |= FLAG_INCOMPLETE
    if bool(has_feedback):
        flags |= FLAG_HAS_FEEDBACK
    return flags & 0xFF


def compute_flags_dynamic(exact: float, bm25: float, graph: float, lev: float) -> int:
    flags = 0
    if exact > 0:
        flags |= FLAG_EXACT_HIT
    if bm25 > 0:
        flags |= FLAG_BM25_HIT
    if graph > 0:
        flags |= FLAG_GRAPH_HIT
    if lev > 0:
        flags |= FLAG_LEV_FALLBACK
    return flags


def has_evidence(flags_dynamic: int) -> bool:
    return (int(flags_dynamic) & MASK_EVIDENCE) != 0


def sha256_record(record_id: Any, title: Any, author: Any = "", body: Any = "") -> str:
    def escape(value: Any) -> str:
        return str(value or "").replace("|", r"\|")
    payload = "|".join(escape(value) for value in (record_id, title, author, body))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def simhash64(text: str) -> int:
    """Stable SHA-256-seeded SimHash; SQLite INTEGER stores signed int64."""
    counts = Counter(tokenize_text(text))
    if not counts:
        return 0
    vector = [0] * 64
    for token, weight in counts.items():
        fingerprint = int.from_bytes(
            hashlib.sha256(token.encode("utf-8")).digest()[:8], "big"
        )
        for bit in range(64):
            vector[bit] += weight if (fingerprint >> bit) & 1 else -weight
    unsigned = sum(1 << bit for bit, value in enumerate(vector) if value >= 0)
    return unsigned - (1 << 64) if unsigned >= (1 << 63) else unsigned


def simhash_similarity(left: int, right: int) -> float:
    mask = (1 << 64) - 1
    distance = ((int(left) & mask) ^ (int(right) & mask)).bit_count()
    return 1.0 - distance / 64.0


def decimal_to_binary(value: int) -> str:
    number = int(value)
    if number < 0:
        raise ValueError("decimal_to_binary accepts non-negative integers")
    return format(number, "b")


def binary_to_decimal(bits: str) -> int:
    token = str(bits).strip()
    if not token or any(char not in "01" for char in token):
        raise ValueError("binary string must contain only 0 and 1")
    return int(token, 2)


def twos_complement_encode(value: int, width: int) -> int:
    size, number = int(width), int(value)
    if size <= 0 or number < -(1 << (size - 1)) or number >= (1 << (size - 1)):
        raise ValueError("value does not fit signed width")
    return number & ((1 << size) - 1)


def twos_complement_decode(value: int, width: int) -> int:
    size = int(width)
    if size <= 0:
        raise ValueError("width must be positive")
    mask = (1 << size) - 1
    unsigned = int(value) & mask
    sign = 1 << (size - 1)
    return unsigned - (1 << size) if unsigned & sign else unsigned


def variant_title_jaccard(left_title_norm: str, right_title_norm: str) -> float:
    """G10 diagnostic only: Jaccard on normalized title tokens, without expansion."""
    left = set(tokenize_text(left_title_norm))
    right = set(tokenize_text(right_title_norm))
    return len(left & right) / max(len(left | right), 1)


def is_variant_title_candidate(
    left_title_norm: str, right_title_norm: str, threshold: float = 0.5
) -> bool:
    # A candidate is not a verified variant edge; provenance is still required.
    return variant_title_jaccard(left_title_norm, right_title_norm) >= threshold


def bloom_parameters(expected_items: int, false_positive_rate: float = 0.01) -> tuple[int, int]:
    """G14 sizing helper; Bloom filters are explicitly outside the hot path."""
    n = max(0, int(expected_items))
    p = float(false_positive_rate)
    if n == 0:
        return 0, 0
    if not math.isfinite(p) or not 0.0 < p < 1.0:
        raise ValueError("false_positive_rate must be between 0 and 1")
    m = max(1, math.ceil(-n * math.log(p) / (math.log(2.0) ** 2)))
    k = max(1, round((m / n) * math.log(2.0)))
    return m, k


def kl_divergence(
    p: Mapping[str, float], q: Mapping[str, float], vocabulary: Iterable[str]
) -> float:
    """Standard D_KL(P||Q) over an explicitly supplied union vocabulary.

    Inputs must already be normalized probability distributions. Zero p terms
    contribute zero; a positive p with zero q has infinite divergence.
    """
    total = 0.0
    for term in set(vocabulary):
        p_value = float(p.get(term, 0.0))
        q_value = float(q.get(term, 0.0))
        if p_value < 0.0 or q_value < 0.0:
            raise ValueError("probabilities must be non-negative")
        if p_value == 0.0:
            continue
        if q_value == 0.0:
            return math.inf
        total += p_value * math.log(p_value / q_value)
    return max(0.0, total)


def path_score(weights: Sequence[float]) -> float:
    if not weights:
        return 0.0
    product = 1.0
    for weight in weights:
        number = float(weight)
        if not math.isfinite(number) or number < 0:
            return 0.0
        product *= number
    return (GRAPH_GAMMA ** (len(weights) - 1)) * product


def path_id(edge_ids: Sequence[int]) -> tuple[int, ...]:
    return tuple(int(value) for value in edge_ids)


def sum_top3_paths(paths: Sequence[tuple[float, Sequence[int]]]) -> float:
    ordered = sorted(paths, key=lambda item: (-float(item[0]), path_id(item[1])))
    return math.fsum(float(item[0]) for item in ordered[:GRAPH_TOP_K_PATHS])


def score0_seeds(
    candidate_ids: Sequence[str],
    exact_scores: Mapping[str, float],
    bm25_scores: Mapping[str, float],
    lev_scores: Mapping[str, float],
    limit: int = MAX_GRAPH_SEEDS,
) -> list[str]:
    ids = list(dict.fromkeys(candidate_ids))
    exact_norm = normalize_minmax_map(exact_scores, ids)
    bm25_norm = normalize_minmax_map(bm25_scores, ids)
    lev_norm = normalize_minmax_map(lev_scores, ids)
    scores = {
        key: exact_norm.get(key, 0.0) + bm25_norm.get(key, 0.0) + lev_norm.get(key, 0.0)
        for key in ids
    }
    return sorted(ids, key=lambda key: (-q10(scores[key], 6), key))[:max(0, limit)]


def rank_candidates(
    rows: Sequence[Mapping[str, Any]],
    exact_scores: Mapping[str, float],
    bm25_scores: Mapping[str, float],
    graph_scores: Mapping[str, float],
    feedback_counts: Mapping[str, tuple[int, int]],
    lev_scores: Mapping[str, float] | None = None,
    now: Any = None,
) -> dict[str, dict[str, float]]:
    """Apply v1.2 energy, diagnostic S_ret, evidence gate and final ranking."""
    if not rows:
        return {}
    ids = [str(_get(row, "id", "")) for row in rows]
    exact = [max(0.0, float(exact_scores.get(key, 0.0))) for key in ids]
    bm25 = [max(0.0, float(bm25_scores.get(key, 0.0))) for key in ids]
    graph = [max(0.0, float(graph_scores.get(key, 0.0))) for key in ids]
    lev = [max(0.0, float((lev_scores or {}).get(key, 0.0))) for key in ids]

    norm_bm25 = normalize_minmax(bm25)
    norm_graph = normalize_minmax(graph)
    norm_lev = normalize_minmax(lev)
    resonance_raw = [
        bm25[index] + ALPHA_RESONANCE * graph[index]
        for index in range(len(ids))
    ]
    resonance = normalize_minmax(resonance_raw)

    quality: dict[str, float] = {}
    verify: dict[str, float] = {}
    completeness: dict[str, float] = {}
    decay: dict[str, float] = {}
    mass: dict[str, float] = {}
    energy: list[float] = []
    for row, record_id, r_value in zip(rows, ids, resonance):
        source_q = source_quality(row)
        q_verify = verification_quality(row)
        complete = completeness_quality(row)
        timestamp = _get(row, "updated_at", None)
        if timestamp is None:
            timestamp = _raw_record(row).get("updated_at")
        d_time = compute_D_time(timestamp, now)
        m_value = source_q * d_time  # B3: do not include Q_verify here.
        energy.append(m_value * r_value * r_value)
        quality[record_id] = source_q
        verify[record_id] = q_verify
        completeness[record_id] = complete
        decay[record_id] = d_time
        mass[record_id] = m_value

    norm_energy = normalize_minmax(energy)
    norm_exact = normalize_minmax(exact)
    output: dict[str, dict[str, float]] = {}
    for index, (row, record_id) in enumerate(zip(rows, ids)):
        good, bad = feedback_counts.get(record_id, (0, 0))
        delta_fb = feedback_tanh(good, bad)
        feedback_present = _get(row, "has_feedback", None)
        if feedback_present is None:
            feedback_present = good > 0 or bad > 0
        flags_static = compute_flags_static(
            verification_status(row), completeness_status(row), feedback_present
        )
        flags_dynamic = compute_flags_dynamic(
            exact[index], bm25[index], graph[index], lev[index]
        )
        evidence = has_evidence(flags_dynamic)
        non_exact = (
            W_BM25 * norm_bm25[index]
            + W_GRAPH * norm_graph[index]
            + W_ENERGY * norm_energy[index]
            + W_LEV * norm_lev[index]
        )
        s_ret = W_EXACT * exact[index] + non_exact
        raw_final = (
            W_EXACT * exact[index]
            + non_exact * verify[record_id] * completeness[record_id]
            + delta_fb
        )
        final = max(0.0, raw_final) if evidence else 0.0
        output[record_id] = {
            "exact": exact[index],
            "bm25": bm25[index],
            "jaccard": 0.0,
            "lev": lev[index],
            "graph": graph[index],
            "norm_exact": norm_exact[index],
            "norm_bm25": norm_bm25[index],
            "norm_graph": norm_graph[index],
            "norm_lev": norm_lev[index],
            "source_quality": quality[record_id],
            "verification_quality": verify[record_id],
            "completeness": completeness[record_id],
            "time_decay": decay[record_id],
            "mass": mass[record_id],
            "resonance_raw": resonance_raw[index],
            "resonance": resonance[index],
            "energy": energy[index],
            "norm_energy": norm_energy[index],
            "non_exact": non_exact,
            "s_ret": s_ret,
            "feedback": delta_fb if evidence else 0.0,
            "flags_static": float(flags_static),
            "flags_dynamic": float(flags_dynamic),
            "has_evidence": 1.0 if evidence else 0.0,
            "raw_final": raw_final if evidence else 0.0,
            "total": q10(final, QUANT_K_INTERNAL),
        }
    return output


def rank_breakdowns(
    rows: Sequence[Mapping[str, Any]],
    query: str,
    exact_scores: Mapping[str, float],
    bm25_scores: Mapping[str, float],
    graph_scores: Mapping[str, float],
    feedback_counts: Mapping[str, tuple[int, int]],
    lev_scores: Mapping[str, float] | None = None,
    now: Any = None,
) -> dict[str, dict[str, float]]:
    if lev_scores is None:
        q_norm = normalize_text(query)
        q_tokens, _bigrams, _original = query_features(query)
        lev_scores = {}
        if q_norm and q_tokens:
            for row in rows:
                record_id = str(_get(row, "id", ""))
                if (
                    float(exact_scores.get(record_id, 0.0)) <= 0.0
                    and float(bm25_scores.get(record_id, 0.0)) < EPS
                ):
                    lev_scores[record_id] = levenshtein_score(query, row)
    result = rank_candidates(
        rows, exact_scores, bm25_scores, graph_scores, feedback_counts,
        lev_scores=lev_scores, now=now,
    )
    q_tokens, _bigrams, _original = query_features(query)
    for row in rows:
        record_id = str(_get(row, "id", ""))
        if record_id in result:
            result[record_id]["jaccard"] = metadata_jaccard(q_tokens, row)
    return result
