"""Probability algorithms for Mộc's pre-core algorithm foundation.

Pure Python, deterministic, dependency-free primitives. Outputs are estimates,
not facts; calibration quality must be measured on independent held-out labels.
"""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence


_EPS = 1e-12


def _probability(value: float, name: str) -> float:
    value = float(value)
    if not math.isfinite(value) or not 0.0 <= value <= 1.0:
        raise ValueError(f"{name} must be finite and in [0, 1]")
    return value


def _sigmoid(value: float) -> float:
    if value >= 0:
        z = math.exp(-min(value, 709.0))
        return 1.0 / (1.0 + z)
    z = math.exp(max(value, -709.0))
    return z / (1.0 + z)


def bayesian_update(prior: float, likelihood_true: float,
                    likelihood_false: float) -> float:
    """P(H|E) from P(H), P(E|H), P(E|not-H), with stable boundary handling."""
    prior = _probability(prior, "prior")
    likelihood_true = _probability(likelihood_true, "likelihood_true")
    likelihood_false = _probability(likelihood_false, "likelihood_false")
    numerator = prior * likelihood_true
    denominator = numerator + (1.0 - prior) * likelihood_false
    if denominator == 0.0:
        raise ValueError("evidence has zero probability under both hypotheses")
    return numerator / denominator


@dataclass(frozen=True)
class BetaPosterior:
    alpha: float
    beta: float
    mean: float
    variance: float
    observations: int


def beta_binomial_posterior(successes: int, failures: int, *,
                            alpha: float = 1.0, beta: float = 1.0) -> BetaPosterior:
    """Conjugate Beta-Binomial update for a Bernoulli reliability parameter."""
    for value, name in ((successes, "successes"), (failures, "failures")):
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ValueError(f"{name} must be a non-negative integer")
    alpha, beta = float(alpha), float(beta)
    if not math.isfinite(alpha) or not math.isfinite(beta) or alpha <= 0 or beta <= 0:
        raise ValueError("alpha and beta must be finite and positive")
    a, b = alpha + successes, beta + failures
    total = a + b
    return BetaPosterior(a, b, a / total,
                         (a * b) / (total * total * (total + 1.0)),
                         successes + failures)


class MultinomialNaiveBayes:
    """Small text classifier with Laplace smoothing and stable log-space scores."""

    TOKEN_RE = re.compile(r"[^\\W_]+", re.UNICODE)

    def __init__(self, alpha: float = 1.0) -> None:
        self.alpha = float(alpha)
        if not math.isfinite(self.alpha) or self.alpha <= 0:
            raise ValueError("alpha must be finite and positive")
        self.classes_: tuple[str, ...] = ()
        self.vocabulary_: tuple[str, ...] = ()
        self._class_docs: Counter[str] = Counter()
        self._token_counts: dict[str, Counter[str]] = {}
        self._token_totals: Counter[str] = Counter()
        self._fitted = False

    @classmethod
    def tokenize(cls, text: str) -> list[str]:
        return [token.casefold() for token in cls.TOKEN_RE.findall(str(text or ""))]

    def fit(self, documents: Sequence[str], labels: Sequence[str]) -> "MultinomialNaiveBayes":
        if len(documents) != len(labels) or not documents:
            raise ValueError("documents and labels must have equal non-zero length")
        self._class_docs = Counter()
        self._token_counts = defaultdict(Counter)
        self._token_totals = Counter()
        vocabulary: set[str] = set()
        for document, label in zip(documents, labels):
            label = str(label).strip()
            if not label:
                raise ValueError("labels must be non-empty")
            tokens = self.tokenize(document)
            self._class_docs[label] += 1
            self._token_counts[label].update(tokens)
            self._token_totals[label] += len(tokens)
            vocabulary.update(tokens)
        self.classes_ = tuple(sorted(self._class_docs))
        self.vocabulary_ = tuple(sorted(vocabulary))
        self._fitted = True
        return self

    def predict_log_scores(self, document: str) -> dict[str, float]:
        if not self._fitted:
            raise RuntimeError("classifier is not fitted")
        tokens = Counter(self.tokenize(document))
        vocab_size = max(1, len(self.vocabulary_))
        total_docs = sum(self._class_docs.values())
        scores: dict[str, float] = {}
        for label in self.classes_:
            score = math.log(self._class_docs[label] / total_docs)
            denominator = self._token_totals[label] + self.alpha * vocab_size
            counts = self._token_counts[label]
            for token, count in tokens.items():
                probability = (counts[token] + self.alpha) / denominator
                score += count * math.log(probability)
            scores[label] = score
        return scores

    def predict_proba(self, document: str) -> dict[str, float]:
        scores = self.predict_log_scores(document)
        maximum = max(scores.values())
        weights = {label: math.exp(score - maximum) for label, score in scores.items()}
        total = sum(weights.values())
        return {label: weights[label] / total for label in self.classes_}

    def predict(self, document: str) -> str:
        scores = self.predict_log_scores(document)
        return min(scores, key=lambda label: (-scores[label], label))


@dataclass(frozen=True)
class PlattCalibrator:
    """One-dimensional logistic calibration: sigmoid(slope * score + intercept)."""
    slope: float
    intercept: float
    fitted: bool = False

    def predict(self, score: float) -> float:
        if not math.isfinite(float(score)):
            raise ValueError("score must be finite")
        return _sigmoid(self.slope * float(score) + self.intercept)

    @classmethod
    def fit(cls, scores: Sequence[float], labels: Sequence[int], *,
            l2: float = 1e-4, max_iter: int = 100, tolerance: float = 1e-9) -> "PlattCalibrator":
        if len(scores) != len(labels) or len(scores) < 4:
            raise ValueError("at least four paired score/label observations are required")
        xs = [float(x) for x in scores]
        ys = [int(y) for y in labels]
        if any(not math.isfinite(x) for x in xs) or any(y not in (0, 1) for y in ys):
            raise ValueError("scores must be finite and labels must be binary")
        if len(set(ys)) != 2:
            raise ValueError("calibration requires both positive and negative labels")
        l2 = float(l2)
        if not math.isfinite(l2) or l2 < 0:
            raise ValueError("l2 must be finite and non-negative")
        mean_x = sum(xs) / len(xs)
        scale = math.sqrt(sum((x - mean_x) ** 2 for x in xs) / len(xs)) or 1.0
        z = [(x - mean_x) / scale for x in xs]
        slope, intercept = 0.0, math.log((sum(ys) + 1.0) / (len(ys) - sum(ys) + 1.0))
        for _ in range(max(1, int(max_iter))):
            p = [_sigmoid(slope * x + intercept) for x in z]
            g0 = sum((pi - yi) * xi for pi, yi, xi in zip(p, ys, z)) + l2 * slope
            g1 = sum(pi - yi for pi, yi in zip(p, ys))
            h00 = sum(pi * (1 - pi) * xi * xi for pi, xi in zip(p, z)) + l2
            h01 = sum(pi * (1 - pi) * xi for pi, xi in zip(p, z))
            h11 = sum(pi * (1 - pi) for pi in p)
            determinant = h00 * h11 - h01 * h01
            if determinant <= 1e-15:
                break
            step0 = (h11 * g0 - h01 * g1) / determinant
            step1 = (-h01 * g0 + h00 * g1) / determinant
            slope -= step0
            intercept -= step1
            if max(abs(step0), abs(step1)) < tolerance:
                break
        # Convert standardized input back to the caller's score scale.
        return cls(slope / scale, intercept - slope * mean_x / scale, True)
