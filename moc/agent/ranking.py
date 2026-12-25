"""Auditable ranking mathematics for Mộc's deterministic retrieval."""
from __future__ import annotations

import math
from dataclasses import dataclass, asdict

DEFAULT_CORPUS_SIZE = 254
EXACT_MATCH_BOOST = 50.0
BM25_K1 = 1.5
BM25_B = 0.75
BM25_DELTA = 0.0  # Locked spec: Okapi BM25; BM25+ lower-bound lift disabled.
FIELD_TITLE_WEIGHT = 3
FIELD_AUTHOR_WEIGHT = 2
FIELD_BODY_WEIGHT = 1
GRAPH_MAX_SEEDS = 5
GRAPH_MAX_RELATED = 6
GRAPH_MAX_HOPS = 2
SHORTEST_PATH_MAX_HOPS = 3
GRAPH_GAMMA = 0.7
SHARED_TERMS_JACCARD_MIN = 0.12
SHARED_TERMS_INTERSECTION_MIN = 2
W_EXACT = 1.0
W_BM25 = 1.0
W_MASS_GRAPH = 0.5
W_MASS_VERIFY = 0.25
W_GRAPH = 2.0
W_VERIFY = 0.25
FEEDBACK_ALPHA = 0.5
FEEDBACK_DELTA_MAX = 3.0
RRF_K = 60
LAPLACE_ALPHA = 1.0


def clip(value: float, lower: float, upper: float) -> float:
    if lower > upper:
        raise ValueError("lower must be <= upper")
    return max(lower, min(upper, float(value)))


def inverse_document_frequency(document_count: int, document_frequency: int) -> float:
    n_docs = max(0, int(document_count))
    n_hits = min(n_docs, max(0, int(document_frequency)))
    if n_docs == 0:
        return 0.0
    return math.log(1.0 + (n_docs - n_hits + 0.5) / (n_hits + 0.5))


def bm25_term_score(
    tf: int, df: int, n_docs: int, doc_length: int,
    average_doc_length: float, k1: float = BM25_K1,
    b: float = BM25_B, delta: float = BM25_DELTA,
) -> float:
    """One-term Okapi BM25 contribution; delta=0 preserves the locked score scale."""
    freq = max(0, int(tf))
    if freq == 0 or n_docs <= 0:
        return 0.0
    idf = inverse_document_frequency(n_docs, df)
    avgdl = max(float(average_doc_length), 1.0)
    length_ratio = max(0.0, float(doc_length)) / avgdl
    denominator = freq + k1 * (1.0 - b + b * length_ratio)
    if denominator <= 0:
        return 0.0
    tf_sat = (freq * (k1 + 1.0)) / denominator
    return idf * (tf_sat + max(0.0, float(delta)))


def bm25_saturation_ceiling(
    idf: float, k1: float = BM25_K1, delta: float = BM25_DELTA
) -> float:
    """Limit of the BM25 term contribution as tf approaches infinity."""
    return max(0.0, float(idf)) * (k1 + 1.0 + max(0.0, float(delta)))


def verification_weight(text_status: str | None) -> float:
    status = str(text_status or "").strip().lower()
    if (
        status in {"complete", "verified", "verified-original"}
        or status.startswith("complete_")
        or status.startswith("verified_")
        or status.startswith("verified-")
        or "cross_checked" in status
    ):
        return 1.0
    if "incomplete" in status or "pending" in status or "needs_review" in status:
        return 0.3
    return 0.0


def feedback_delta(
    good_count: int, bad_count: int,
    alpha: float = FEEDBACK_ALPHA, delta_max: float = FEEDBACK_DELTA_MAX,
) -> float:
    raw = alpha * (max(0, int(good_count)) - max(0, int(bad_count)))
    return clip(raw, -delta_max, delta_max)


def exponential_decay(elapsed: float, rate: float) -> float:
    """Bounded monotone time decay; elapsed and rate must be non-negative."""
    if elapsed < 0 or rate < 0:
        raise ValueError("elapsed and rate must be non-negative")
    return math.exp(-rate * elapsed)


def laplace_rate(successes: int, failures: int, alpha: float = LAPLACE_ALPHA) -> float:
    """Beta/Laplace-smoothed success rate in [0, 1]."""
    a = max(0.0, float(alpha))
    good, bad = max(0, int(successes)), max(0, int(failures))
    denominator = good + bad + 2.0 * a
    if denominator == 0:
        return 0.5
    return (good + a) / denominator


def tanh_feedback(raw_signal: float, delta_max: float = FEEDBACK_DELTA_MAX) -> float:
    """Optional smooth saturating feedback; not used by the locked linear rule."""
    return clip(math.tanh(float(raw_signal)) * delta_max, -delta_max, delta_max)


def minmax_normalize(values: list[float], epsilon: float = 1e-9) -> list[float]:
    """Normalize finite values to [0, 1]; flat ranges map safely to zeros."""
    if not values:
        return []
    finite = [float(v) for v in values]
    if not all(math.isfinite(value) for value in finite):
        raise ValueError("min-max inputs must be finite")
    low, high = min(finite), max(finite)
    span = high - low
    if span <= max(0.0, epsilon):
        return [0.0] * len(finite)
    return [clip((value - low) / max(span, epsilon), 0.0, 1.0)
            for value in finite]


def stable_softmax(scores: list[float], temperature: float = 1.0) -> list[float]:
    """Stable softmax for bounded evidence sets; subtract max before exp."""
    if temperature <= 0 or not math.isfinite(temperature):
        raise ValueError("temperature must be finite and > 0")
    if not scores:
        return []
    values = [float(value) for value in scores]
    finite = [value for value in values if math.isfinite(value)]
    if not finite:
        return [1.0 / len(values)] * len(values)
    maximum = max(finite)
    exponents = [math.exp((value - maximum) / temperature)
                 if math.isfinite(value) else 0.0 for value in values]
    total = sum(exponents)
    if total <= 0 or not math.isfinite(total):
        return [1.0 / len(values)] * len(values)
    return [value / total for value in exponents]


def allocate_evidence_budget(scores: list[float], total_chars: int,
                             min_chars: int = 0) -> list[int]:
    """Allocate character budget by softmax probability and largest remainders."""
    total, floor = max(0, int(total_chars)), max(0, int(min_chars))
    if not scores:
        return []
    if floor * len(scores) > total:
        raise ValueError("minimum evidence allocation exceeds total budget")
    probs = stable_softmax(scores)
    remaining = total - floor * len(scores)
    raw = [p * remaining for p in probs]
    allocations = [floor + int(value) for value in raw]
    left = total - sum(allocations)
    order = sorted(range(len(raw)), key=lambda i: (-(raw[i] - int(raw[i])), i))
    for index in order[:left]:
        allocations[index] += 1
    return allocations


def half_life_decay(elapsed_days: float, half_life_days: float = 30.0) -> float:
    """Decay mutable memory/feedback only; never age canonical literary facts."""
    elapsed, half_life = float(elapsed_days), float(half_life_days)
    if elapsed < 0 or half_life <= 0 or not math.isfinite(elapsed + half_life):
        raise ValueError("elapsed_days >= 0 and half_life_days > 0 are required")
    return math.pow(0.5, elapsed / half_life)


def reciprocal_rank_fusion(rankings: list[list[str]], k: int = RRF_K) -> dict[str, float]:
    """Optional RRF utility; intentionally not wired into the locked core score."""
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


@dataclass(frozen=True)
class RankingBreakdown:
    exact: float
    bm25: float
    graph: float
    verification: float
    feedback: float
    mass: float
    energy: float
    total: float

    def to_dict(self) -> dict[str, float]:
        return asdict(self)


def combined_score(
    exact: float, bm25: float, graph: float, verification: float,
    feedback: float = 0.0,
) -> RankingBreakdown:
    """S = m*(w_e*exact + w_b*BM25)^2 + w_g*graph + w_v*verify + Δfb.

    m(d)=1 + 0.5*graph + 0.25*verification. Feedback remains outside E.
    """
    exact_signal = max(0.0, float(exact))
    bm25_signal = max(0.0, float(bm25))
    graph_signal = clip(float(graph), 0.0, 1.0)
    verify_signal = clip(float(verification), 0.0, 1.0)
    has_retrieval_evidence = (
        exact_signal > 0.0 or bm25_signal > 0.0 or graph_signal > 0.0
    )
    if not has_retrieval_evidence:
        return RankingBreakdown(
            exact_signal, bm25_signal, graph_signal, verify_signal,
            0.0, 1.0 + W_MASS_GRAPH * graph_signal + W_MASS_VERIFY * verify_signal,
            0.0, 0.0,
        )
    feedback_signal = clip(float(feedback), -FEEDBACK_DELTA_MAX, FEEDBACK_DELTA_MAX)
    mass = 1.0 + W_MASS_GRAPH * graph_signal + W_MASS_VERIFY * verify_signal
    resonance = W_EXACT * exact_signal + W_BM25 * bm25_signal
    energy = mass * resonance ** 2
    total = (
        energy + W_GRAPH * graph_signal + W_VERIFY * verify_signal + feedback_signal
    )
    return RankingBreakdown(
        exact_signal, bm25_signal, graph_signal, verify_signal,
        feedback_signal, mass, energy, max(0.0, total),
    )
