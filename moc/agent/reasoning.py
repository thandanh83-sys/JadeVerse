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
        collected_paths = []
        for hit in graph_hits:
            if hit.record_id not in allowed:
                continue
            paths_for_hit = hit.rel_paths or ([hit.rel_path] if hit.rel_path else [])
            for path in paths_for_hit:
                if path and all(src in allowed or dst in allowed
                                for src, _rel, dst in path):
                    collected_paths.append(tuple(tuple(edge) for edge in path))
        paths = tuple(collected_paths)
        steps = (
            "Chuẩn hóa Unicode, loại dấu, lọc stopwords và mở rộng một chiều Anh→Việt.",
            "Tính exact ID/nhan đề, BM25-MML bão hòa riêng title/author/body; FTS5 chỉ lọc ứng viên.",
            "Tính Jaccard title+author+aliases; Levenshtein chỉ chạy khi exact=0, BM25=0 và Q khác rỗng.",
            "Chọn 5 seeds bằng score_0 chuẩn hóa trên C1; BFS visited tối đa 2 hops hoặc 3 ở path-mode; S_graph cộng tối đa 3 đường tốt nhất.",
            "Tính M=source_quality×D_time (không nhân Q_verify), E_rel=M×R²; S_ret chỉ chẩn đoán; S_final áp Q_verify×C đúng một lần, exact neo ngoài Q×C.",
            "Giữ nguyên văn bản gốc và các bài khuyết; điểm truy xuất không phải điểm chất lượng văn học.",
        )
        return cls(query=query, intent=intent, steps=steps,
                   evidence_ids=tuple(evidence_ids), graph_paths=paths,
                   score_breakdown=score_breakdown)
