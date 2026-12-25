"""Transparent ranking mathematics for Mộc's deterministic retrieval."""
from __future__ import annotations

import math
from dataclasses import dataclass, asdict

DEFAULT_CORPUS_SIZE = 254
BM25_K1 = 1.5
BM25_B = 0.75
W_EXACT = 1.0
W_BM25 = 1.0
W_GRAPH = 2.0
W_VERIFY = 0.25
FEEDBACK_ALPHA = 0.5
FEEDBACK_DELTA_MAX = 3.0
ENERGY_MASS = 1.6
EXACT_MATCH_BOOST = 50.0


def inverse_document_frequency(document_count: int, document_frequency: int) -> float:
    """Smoothed Okapi IDF; N is measured from the active corpus."""
    n_docs = max(0, int(document_count))
    n_hits = min(n_docs, max(0, int(document_frequency)))
    if n_docs == 0:
        return 0.0
    return math.log(1.0 + (n_docs - n_hits + 0.5) / (n_hits + 0.5))


def bm25_term_score(tf: int, df: int, n_docs: int, doc_length: int,
                    average_doc_length: float, k1: float = BM25_K1,
                    b: float = BM25_B) -> float:
    """One-term Okapi BM25 contribution, with explicit length normalization."""
    freq = max(0, int(tf))
    if freq == 0 or n_docs <= 0:
        return 0.0
    idf = inverse_document_frequency(n_docs, df)
    avgdl = max(float(average_doc_length), 1e-12)
    length_ratio = max(0.0, float(doc_length)) / avgdl
    denominator = freq + k1 * (1.0 - b + b * length_ratio)
    if denominator <= 0:
        return 0.0
    return idf * (freq * (k1 + 1.0)) / denominator


def bm25_saturation_ceiling(idf: float, k1: float = BM25_K1,
                            b: float = BM25_B, length_ratio: float = 1.0) -> float:
    """BM25 term limit as tf→∞, including document-length normalization."""
    norm = 1.0 - b + b * max(0.0, float(length_ratio))
    return max(0.0, float(idf)) * (k1 + 1.0) / max(norm, 1e-12)


def verification_weight(text_status: str) -> float:
    status = str(text_status or "").strip().lower()
    if "incomplete" in status or "pending" in status or "needs_review" in status:
        return 0.3
    if status in {"complete", "verified", "verified-original"} or status.startswith("complete") or "verified" in status:
        return 1.0
    # Unknown/provisional records remain retrievable; verification is not a hard filter.
    return 0.3


def feedback_delta(good_count: int, bad_count: int,
                   alpha: float = FEEDBACK_ALPHA,
                   delta_max: float = FEEDBACK_DELTA_MAX) -> float:
    """Bounded additive feedback; intentionally outside the BM25 square."""
    raw = alpha * (max(0, good_count) - max(0, bad_count))
    return max(-delta_max, min(delta_max, raw))


@dataclass(frozen=True)
class RankingBreakdown:
    exact: float
    bm25: float
    graph: float
    verification: float
    feedback: float
    energy: float
    total: float

    def to_dict(self) -> dict[str, float]:
        return asdict(self)


def combined_score(exact: float, bm25: float, graph: float,
                   verification: float, feedback: float = 0.0) -> RankingBreakdown:
    """S = w_e*exact + m*(w_b*BM25)^2 + w_g*graph + w_v*verify + Δfb.

    ENERGY_MASS=1.6 is the explicit mass constant implied by the supplied
    numerical example (BM25=3, graph=.7, verified=1 -> S=16.05).
    """
    exact_signal = max(0.0, float(exact))
    bm25_signal = max(0.0, float(bm25))
    graph_signal = max(0.0, float(graph))
    verify_signal = max(0.0, min(1.0, float(verification)))
    feedback_signal = max(-FEEDBACK_DELTA_MAX, min(FEEDBACK_DELTA_MAX, float(feedback)))
    if exact_signal == 0.0 and bm25_signal == 0.0 and graph_signal == 0.0:
        return RankingBreakdown(exact_signal, bm25_signal, graph_signal,
                                verify_signal, feedback_signal, 0.0, 0.0)
    energy = ENERGY_MASS * (W_BM25 * bm25_signal) ** 2
    total = (W_EXACT * exact_signal + energy + W_GRAPH * graph_signal
             + W_VERIFY * verify_signal + feedback_signal)
    return RankingBreakdown(exact_signal, bm25_signal, graph_signal,
                            verify_signal, feedback_signal, energy, max(0.0, total))
