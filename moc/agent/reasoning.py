"""Auditable reasoning traces for bounded retrieval; no generative model."""
from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Any


@dataclass(frozen=True)
class ReasoningTrace:
    query: str
    intent: str
    steps: tuple[str, ...]
    evidence_ids: tuple[str, ...]
    graph_paths: tuple[tuple[tuple[str, str, str], ...], ...]
    score_breakdown: dict[str, dict[str, float]]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def create(cls, query: str, intent: str, evidence_ids: list[str],
               graph_hits: list[Any], score_breakdown: dict[str, dict[str, float]]) -> "ReasoningTrace":
        allowed = set(evidence_ids)
        paths = tuple(
            tuple(tuple(edge) for edge in hit.rel_path)
            for hit in graph_hits
            if hit.record_id in allowed and hit.rel_path
            and all(src in allowed or dst in allowed for src, _rel, dst in hit.rel_path)
        )
        steps = (
            "Chuẩn hóa truy vấn tiếng Việt và phân loại ý định.",
            "Truy xuất tối đa 8 bằng chứng chính bằng BM25; ưu tiên ID/nhan đề khớp chính xác.",
            "Mở rộng đồ thị tối đa 5 seeds, 6 bản ghi liên quan và 3 hops.",
            "Tính điểm định danh, BM25, đồ thị, trạng thái xác minh và phản hồi có giới hạn.",
            "Giữ nguyên ID bằng chứng; không suy diễn nội dung cho bản ghi khuyết.",
        )
        return cls(query=query, intent=intent, steps=steps,
                   evidence_ids=tuple(evidence_ids), graph_paths=paths,
                   score_breakdown=score_breakdown)
