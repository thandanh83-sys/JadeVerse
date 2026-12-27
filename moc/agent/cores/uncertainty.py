"""Uncertainty analysis core; consumes explicit probabilities and simulation draws."""
from __future__ import annotations

from typing import Iterable, Sequence

from ..uncertainty_algorithms import binary_entropy, brier_score, monte_carlo_summary
from .contracts import CoreResult, stable_digest


class UncertaintyCore:
    CORE_ID = "moc.core.uncertainty"
    VERSION = "1.0.0"

    def assess(
        self,
        probability: float,
        *,
        simulation_draws: Iterable[float] | None = None,
        outcomes: Sequence[int] | None = None,
    ) -> CoreResult:
        p = float(probability)
        entropy = binary_entropy(p)
        draws = tuple(float(value) for value in simulation_draws) if simulation_draws is not None else None
        summary = monte_carlo_summary(draws) if draws is not None else None
        brier = brier_score([p] * len(outcomes), outcomes) if outcomes is not None else None
        payload = {
            "probability": p,
            "binary_entropy_bits": entropy,
            "maximum_binary_entropy_bits": 1.0,
            "simulation_summary": summary,
            "brier_score": brier,
            "calibrated": False,
            "interpretation": "uncertainty_measure_not_evidence_validation",
        }
        digest = stable_digest({
            "probability": p,
            "simulation_draws": draws,
            "outcomes": list(outcomes) if outcomes is not None else None,
        })
        return CoreResult(
            self.CORE_ID, self.VERSION, "uncertainty_assessment",
            digest, payload, calibrated=False,
        )

    @staticmethod
    def audit() -> dict[str, object]:
        return {
            "core_id": UncertaintyCore.CORE_ID,
            "version": UncertaintyCore.VERSION,
            "capabilities": ["binary_entropy", "monte_carlo_summary", "brier_evaluation"],
            "store_dependency": False,
            "calibration_claim": False,
        }
