"""Functional, non-physical embodiment for Mộc.

MocBody is a thin coordination adapter over existing cognitive, retrieval,
security, memory and output components. It does not duplicate those systems,
create a second brain, or grant arbitrary execution privileges.
"""
from __future__ import annotations

from typing import Any, Mapping


class MocBody:
    """Expose Mộc's existing runtime as one coordinated functional body."""

    VERSION = "moc.functional-body.v1"
    PHYSICAL_BODY = False
    RENDERED_AVATAR = False
    HTML_BODY = False

    def __init__(self, agent: Any) -> None:
        self.agent = agent

    @staticmethod
    def _wired(*values: Any) -> bool:
        return all(value is not None for value in values)

    def sense(self, query: str) -> dict[str, Any]:
        """Use existing perception and untrusted-input inspection as the senses."""
        return {
            "perception": self.agent.cognition.perceive(query),
            "security": self.agent.untrusted_content_scanner.inspect(query),
            "raw_input_is_not_evidence": True,
        }

    def plan(self, query: str, intent: str, max_evidence: int = 8) -> dict[str, Any]:
        """Coordinate the legs through the canonical bounded planner."""
        return self.agent.cognition.plan(
            query, intent, max_evidence=max_evidence
        )

    def navigate(
        self, query: str, *, limit: int = 8, max_hops: int = 2,
        domains: list[str] | None = None,
    ) -> dict[str, Any]:
        """Navigate verified knowledge relationships without promoting them to evidence."""
        safe_limit = max(1, min(int(limit), 8))
        safe_hops = max(0, min(int(max_hops), 8))
        return self.agent.cognitive_graph_retrieve(
            query, limit=safe_limit, max_hops=safe_hops,
            domains=domains, include_unverified=False,
        )

    def reach(
        self, tool_name: str, arguments: Mapping[str, Any],
        impact: str = "read",
    ) -> dict[str, Any]:
        """Use the arms only through Mộc's deny-by-default tool gateway."""
        return self.agent.tool_gateway.invoke(tool_name, arguments, impact)

    def protect(
        self, skill_id: str, input: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Use the defensive arm through the reviewed local security registry."""
        return self.agent.run_security_skill(skill_id, dict(input or {}))

    def follow_records(
        self, record_ids: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        """Follow graph context from exact Store-selected record IDs."""
        return self.agent.cognitive_graph_expand_from_store_ids(
            list(record_ids), max_hops=max(0, min(int(max_hops), 8))
        )

    def follow_curriculum(
        self, unit_ids: list[str], domains: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        """Follow graph context from exact curriculum unit IDs."""
        return self.agent.cognitive_graph_expand_from_curriculum_ids(
            list(unit_ids), list(domains), max_hops=max(0, min(int(max_hops), 8))
        )

    def attest(
        self, answer: str, *, request_id: str,
        evidence_ids: list[str] | tuple[str, ...] = (),
        evidence_sources: list[dict[str, Any]] | tuple[dict[str, Any], ...] = (),
        claim_evidence_contract: dict[str, Any] | None = None,
    ) -> Any:
        """Use the hands/output layer to attest integrity, not factual truth."""
        return self.agent.output_attestor.issue_and_verify(
            answer,
            request_id=request_id,
            evidence_ids=evidence_ids,
            evidence_sources=evidence_sources,
            claim_evidence_contract=claim_evidence_contract,
        )

    def snapshot(self) -> dict[str, Any]:
        """Return the live wiring map and honest execution boundaries."""
        agent = self.agent
        gateway_tools = agent.tool_gateway.list_tools()
        security_skills = agent.security_skill_registry.list_capabilities()
        graph_methods = (
            getattr(agent, "cognitive_graph_retrieve", None),
            getattr(agent, "cognitive_graph_expand_from_store_ids", None),
            getattr(agent.cognition, "graph_audit", None),
        )
        regions = {
            "head": {
                "label": "Đầu và não",
                "role": "Điều phối nhận thức, suy luận, quyết định và tự kiểm tra.",
                "components": [
                    "CognitiveOrchestrator", "BrainEngine", "CognitiveCore",
                    "MocCognitiveReasoner", "MocBody.plan",
                ],
                "status": "wired" if self._wired(agent.cognition, agent.cognitive_reasoner) else "degraded",
            },
            "torso": {
                "label": "Thân và trục trung tâm",
                "role": "Giữ vòng đời yêu cầu, trạng thái phiên và phối hợp các cơ quan.",
                "components": ["MocLocalAgent", "LocalStore", "CognitiveOrchestrator"],
                "status": "wired" if self._wired(agent.store, agent.cognition) else "degraded",
            },
            "senses": {
                "label": "Hệ giác quan và tiếp nhận",
                "role": "Nhận đầu vào, nhận diện tín hiệu ngôn ngữ và kiểm tra nội dung không tin cậy.",
                "components": ["PerceptionEngine", "IntentEngine", "UntrustedContentScanner", "InputContract", "MocBody.sense"],
                "status": "wired" if self._wired(agent.untrusted_content_scanner) else "degraded",
                "modalities": ["text"],
                "unsupported_modalities": ["image", "audio", "video"],
            },
            "left_arm": {
                "label": "Tay trái — truy xuất và đọc",
                "role": "Đọc dữ liệu cục bộ thông qua công cụ được cho phép.",
                "components": ["ToolGateway", "MocBody.reach", "search_literary_corpus", "read_literary_record"],
                "status": "wired" if gateway_tools else "degraded",
                "allowed_impacts": sorted({str(item.get("impact")) for item in gateway_tools}),
                "tool_count": len(gateway_tools),
            },
            "right_arm": {
                "label": "Tay phải — kiểm tra và bảo vệ",
                "role": "Thực hiện các kiểm tra an toàn có giới hạn.",
                "components": ["SecuritySkillRegistry", "ToolInvocationPolicy", "MocBody.protect"],
                "status": "wired" if security_skills and agent.security_skills and agent.tool_invocation_policy else "degraded",
                "skill_count": len(agent.security_skills),
                "registered_capability_count": len(security_skills),
            },
            "left_leg": {
                "label": "Chân trái — định hướng tri thức",
                "role": "Đi theo quan hệ đồ thị đã xác minh và đúng phạm vi.",
                "components": ["MocCognitiveGraph", "MocCognitiveReasoner", "MocBody.navigate", "MocBody.follow_records", "MocBody.follow_curriculum"],
                "status": "wired" if all(callable(item) for item in graph_methods) else "degraded",
                "unverified_edges_traversed": False,
            },
            "right_leg": {
                "label": "Chân phải — lập kế hoạch và tiến trình",
                "role": "Chia yêu cầu thành các thao tác có giới hạn, theo đúng miền dữ liệu.",
                "components": ["CognitiveCore.plan", "EducationKnowledgeRouter"],
                "status": "wired" if self._wired(agent.cognition, agent.education_router) else "degraded",
            },
            "hands": {
                "label": "Hai bàn tay — biểu đạt và bàn giao",
                "role": "Soạn câu trả lời, bảo toàn chữ viết và xác thực tính toàn vẹn đầu ra.",
                "components": ["TextComposer", "VietnameseWritingEngine", "OutputAttestor", "MocBody.attest"],
                "status": "wired" if self._wired(agent.vietnamese_writer, agent.output_attestor) else "degraded",
            },
            "organs": {
                "label": "Các cơ quan bên trong",
                "role": "Duy trì trí nhớ, tri thức giáo dục, học tập và tiến trình phát triển.",
                "components": [
                    "MemoryModel", "DevelopmentLedger", "DevelopmentalSystem",
                    "EducationKnowledgeRouter", "SpeechDevelopmentEngine",
                    "VietnameseAlphabetTutor",
                ],
                "status": "wired" if self._wired(
                    agent.store, agent.development, agent.developmental,
                    agent.education_router, agent.speech_development,
                    agent.language_tutor,
                ) else "degraded",
                "conversation_memory_is_evidence": False,
            },
            "skin": {
                "label": "Lớp bảo vệ",
                "role": "Áp dụng chính sách truy vấn, quyền văn bản, kiểm tra nguồn và cổng công cụ.",
                "components": [
                    "LiteraryOnlyPolicy", "rights_policy", "evidence_validation",
                    "UntrustedContentScanner",
                ],
                "status": "wired" if self._wired(
                    agent.security_policy, agent.untrusted_content_scanner,
                    agent.tool_invocation_policy,
                ) else "degraded",
            },
            "nervous_system": {
                "label": "Hệ thần kinh và truyền tín hiệu",
                "role": "Chuyển hợp đồng đầu vào, bằng chứng, trạng thái và kết quả giữa các tầng.",
                "components": ["moc.input.v2", "moc.evidence.v2", "moc.attestation.v1"],
                "status": "shared_contracts",
                "runtime_boundary": "Browser/PWA and Python remain separate adapters; loopback bridge is explicit opt-in.",
            },
        }
        critical = ("head", "torso", "senses", "left_arm", "right_arm", "left_leg", "right_leg", "hands", "organs", "skin")
        state = "integrated" if all(regions[name]["status"] == "wired" for name in critical) else "degraded"
        return {
            "version": self.VERSION,
            "kind": "functional_software_body",
            "state": state,
            "physical_body": self.PHYSICAL_BODY,
            "rendered_avatar": self.RENDERED_AVATAR,
            "html_body": self.HTML_BODY,
            "brain_is_central_controller": True,
            "regions": regions,
            "coordination_loop": [
                "sense", "interpret", "remember_context", "plan", "navigate",
                "retrieve", "verify", "reach", "protect", "express", "attest", "reflect",
            ],
            "safety_boundaries": {
                "tool_access_is_gateway_only": True,
                "arbitrary_shell_or_code_execution": False,
                "arbitrary_filesystem_write": False,
                "external_ai_inference": False,
                "unverified_graph_edges_as_evidence": False,
                "conversation_memory_as_literary_evidence": False,
                "semantic_entailment_claimed": False,
            },
        }
