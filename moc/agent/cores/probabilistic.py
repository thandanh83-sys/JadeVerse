"""Probabilistic reasoning core; independent of Store and retrieval ranking."""
from __future__ import annotations

from typing import Iterable

from ..evidence_algorithms import LikelihoodSignal, fuse_likelihood_signals
from ..probabilistic_algorithms import PlattCalibrator
from .contracts import CoreResult, stable_digest


class ProbabilisticCore:
    CORE_ID = "moc.core.probabilistic"
    VERSION = "1.0.0"

    def evaluate(
        self,
        prior: float,
        signals: Iterable[LikelihoodSignal],
        *,
        model_version: str = "bayes-lr-v1",
        calibrator: PlattCalibrator | None = None,
    ) -> CoreResult:
        items = tuple(signals)
        raw = fuse_likelihood_signals(prior, items)
        calibrated = False
        calibrated_probability = None
        if calibrator is not None:
            if not calibrator.fitted:
                raise ValueError("calibrator must be fitted before use")
            calibrated_probability = calibrator.predict(float(raw["posterior"]))
            calibrated = True
        payload = {
            "prior": float(prior),
            "posterior": float(raw["posterior"]),
            "calibrated_probability": calibrated_probability,
            "signal_audit": raw,
            "model_version": str(model_version),
        }
        digest = stable_digest({
            "prior": float(prior),
            "signals": [
                {
                    "evidence_id": item.evidence_id,
                    "likelihood_ratio": float(item.likelihood_ratio),
                    "dependence_group": item.dependence_group,
                    "source_family": item.source_family,
                }
                for item in items
            ],
            "model_version": str(model_version),
            "calibrator": (
                {"slope": calibrator.slope, "intercept": calibrator.intercept}
                if calibrated and calibrator is not None else None
            ),
        })
        return CoreResult(
            self.CORE_ID, self.VERSION, "bayesian_evidence_update",
            digest, payload, calibrated=calibrated,
        )

    @staticmethod
    def audit() -> dict[str, object]:
        return {
            "core_id": ProbabilisticCore.CORE_ID,
            "version": ProbabilisticCore.VERSION,
            "capabilities": ["bayesian_evidence_update", "optional_logistic_calibration"],
            "store_dependency": False,
            "ranking_mutation": False,
            "calibration_default": False,
        }
