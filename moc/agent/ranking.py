"""Compatibility facade for Mộc Store v1.2-FINAL-MASTER ranking utilities.

The canonical v1.2 BM25-MML, min-max, quality, energy, bitmask, time, feedback
and EvidencePack equations live in store.py. This module exposes stable helper names for integrations.
"""
from __future__ import annotations

import math

from .store import (
    ALPHA_RESONANCE, BM25_B, BM25_K1, B_TOTAL_DEFAULT,
    C_COMPLETE, C_INCOMPLETE, C_UNKNOWN,
    EPS, EXACT_ID_TITLE, FEEDBACK_CAP, FEEDBACK_RAW_CLAMP, FEEDBACK_TAU,
    GRAPH_GAMMA, GRAPH_MAX_HOPS, GRAPH_MAX_SEEDS, GRAPH_SHORTEST_MAX_HOPS,
    GRAPH_TOP_K_PATHS, JACCARD_MIN, LEV_THRESHOLD, MAX_PRIMARY_RECORDS,
    MAX_RELATED_RECORDS, Q_DISPUTED, Q_UNVERIFIED, Q_VERIFIED,
    SHARED_INTER_MIN, TIME_HALF_LIFE_DAYS, W_BM25, W_ENERGY, W_EXACT,
    W_FIELD_AUTHOR, W_FIELD_BODY, W_FIELD_TITLE, W_GRAPH, W_LEV,
    MASK_EVIDENCE, MASK_EXACT_BM25_GRAPH, MASK_LEV_ONLY,
    SQ_CANONICAL, SQ_VERIFIED_SECONDARY, SQ_MANUSCRIPT, SQ_UNCERTAIN, SQ_DEFAULT,
    QUANT_K_INTERNAL, QUANT_K_DISPLAY, FLAG_VERIFIED, FLAG_COMPLETE,
    FLAG_INCOMPLETE, FLAG_EXACT_HIT, FLAG_BM25_HIT, FLAG_GRAPH_HIT,
    FLAG_LEV_FALLBACK, FLAG_HAS_FEEDBACK,
    feedback_tanh, inverse_document_frequency, information_content_bits,
    information_content_hartleys, normalize_minmax, q10, Q10,
    compute_flags_static, compute_flags_dynamic, has_evidence,
    sha256_record, simhash64, simhash_similarity, path_score, path_id,
    score0_seeds, rank_candidates, rank_breakdowns, source_quality,
    verification_status, completeness_status, compute_D_time,
    softmax_evidence_budget, stable_softmax, time_decay,
    decimal_to_binary, binary_to_decimal, twos_complement_encode,
    twos_complement_decode, bloom_parameters, kl_divergence,
    variant_title_jaccard, is_variant_title_candidate,
)

DEFAULT_CORPUS_SIZE = 254
EXACT_MATCH_BOOST = EXACT_ID_TITLE
BM25_DELTA = 0.0
FIELD_TITLE_WEIGHT = W_FIELD_TITLE
FIELD_AUTHOR_WEIGHT = W_FIELD_AUTHOR
FIELD_BODY_WEIGHT = W_FIELD_BODY
RRF_K = 60
LAPLACE_ALPHA = 1.0


def clip(value: float, lower: float, upper: float) -> float:
    if lower > upper:
        raise ValueError("lower must be <= upper")
    return max(lower, min(upper, float(value)))


def bm25_term_score(
    tf: int, df: int, n_docs: int, doc_length: int,
    average_doc_length: float, k1: float = BM25_K1,
    b: float = BM25_B, delta: float = BM25_DELTA,
) -> float:
    """Single-field MML saturation primitive; full ranking uses per-field BM25-MML."""
    freq = max(0, int(tf))
    if freq == 0:
        return 0.0
    avgdl = max(float(average_doc_length), 1.0)
    km = k1 * (1.0 - b + b * max(0, doc_length) / avgdl)
    tf_sat = (k1 + 1.0) * freq / (km + freq)
    return inverse_document_frequency(n_docs, df) * (tf_sat + max(0.0, delta))


def bm25_saturation_ceiling(idf: float, k1: float = BM25_K1, delta: float = BM25_DELTA) -> float:
    return max(0.0, float(idf)) * (k1 + 1.0 + max(0.0, delta))


def verification_weight(status: str | None) -> float:
    normalized = str(status or "").strip().lower()
    if "disputed" in normalized:
        return Q_DISPUTED
    if normalized == "verified" or normalized.startswith("verified_"):
        return Q_VERIFIED
    return Q_UNVERIFIED


def feedback_delta(good_count: int, bad_count: int,
                   alpha: float | None = None, delta_max: float = FEEDBACK_CAP) -> float:
    # alpha is retained only for call compatibility; v1.2 fixes tanh(cap=3,tau=5).
    return clip(feedback_tanh(good_count, bad_count), -delta_max, delta_max)


def exponential_decay(elapsed: float, rate: float) -> float:
    if elapsed < 0 or rate < 0:
        raise ValueError("elapsed and rate must be non-negative")
    return math.exp(-rate * elapsed)


def laplace_rate(successes: int, failures: int, alpha: float = LAPLACE_ALPHA) -> float:
    a = max(0.0, float(alpha))
    good, bad = max(0, int(successes)), max(0, int(failures))
    denominator = good + bad + 2.0 * a
    return 0.5 if denominator == 0 else (good + a) / denominator


def tanh_feedback(raw_signal: float, delta_max: float = FEEDBACK_CAP) -> float:
    raw = max(-FEEDBACK_RAW_CLAMP, min(FEEDBACK_RAW_CLAMP, float(raw_signal)))
    return clip(delta_max * math.tanh(raw / FEEDBACK_TAU), -delta_max, delta_max)


def minmax_normalize(values: list[float], epsilon: float = EPS) -> list[float]:
    return normalize_minmax(values, epsilon)


def allocate_evidence_budget(scores: list[float], total_chars: int) -> list[int]:
    return softmax_evidence_budget(scores, total_chars)


def half_life_decay(elapsed_days: float, half_life_days: float = TIME_HALF_LIFE_DAYS) -> float:
    return time_decay(elapsed_days, half_life_days)


def reciprocal_rank_fusion(rankings: list[list[str]], k: int = RRF_K) -> dict[str, float]:
    offset = max(1, int(k))
    scores: dict[str, float] = {}
    for ranking in rankings:
        seen: set[str] = set()
        for rank, item_id in enumerate(ranking, 1):
            if item_id in seen:
                continue
            seen.add(item_id)
            scores[item_id] = scores.get(item_id, 0.0) + 1.0 / (offset + rank)
    return scores
