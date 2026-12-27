"""Evidence organization core; it ranks supplied IDs but never validates truth."""
from __future__ import annotations

from typing import Sequence

from ..evidence_algorithms import reciprocal_rank_fusion
from .contracts import CoreResult, stable_digest


class EvidenceCore:
    CORE_ID = "moc.core.evidence"
    VERSION = "1.0.0"

    def fuse_rankings(
        self,
        rankings: Sequence[Sequence[str]],
        *,
        weights: Sequence[float] | None = None,
        rrf_k: int = 60,
    ) -> CoreResult:
        normalized = tuple(tuple(str(item) for item in ranking) for ranking in rankings)
        fused = reciprocal_rank_fusion(normalized, k=rrf_k, weights=weights)
        payload = {
            "ranked_evidence": [
                {"evidence_id": evidence_id, "score": score}
                for evidence_id, score in fused
            ],
            "method": "weighted_reciprocal_rank_fusion",
            "rrf_k": rrf_k,
            "input_lists": len(normalized),
            "unique_evidence": len(fused),
            "truth_verified": False,
        }
        digest = stable_digest({
            "rankings": normalized,
            "weights": list(weights) if weights is not None else None,
            "rrf_k": rrf_k,
        })
        return CoreResult(
            self.CORE_ID, self.VERSION, "evidence_rank_fusion",
            digest, payload, calibrated=False,
        )

    @staticmethod
    def audit() -> dict[str, object]:
        return {
            "core_id": EvidenceCore.CORE_ID,
            "version": EvidenceCore.VERSION,
            "capabilities": ["evidence_id_deduplication", "weighted_rank_fusion"],
            "store_dependency": False,
            "claims_truth_verification": False,
        }
