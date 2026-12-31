"""Single deterministic orchestration boundary for Mộc's existing cognitive modules.

This module composes existing engines; it does not duplicate Store scoring, create
facts, infer semantic entailment, or claim biological consciousness.
"""
from __future__ import annotations

from typing import Any, Mapping, Sequence

from .brain import BrainEngine
from .cognitive_core import CognitiveCore
from .cognitive_reasoning import MocCognitiveReasoner
from .developmental_cognition import DevelopmentalCognitionEngine
from .human_cognition import (
    CognitiveCycle,
    ControlledLearner,
    CuriosityEngine,
    DiscourseManager,
    MemoryModel,
    Metacognition,
    PerceptionEngine,
    SelfModel,
    SemanticUnderstanding,
)


class CognitiveOrchestrator:
    """The single dispatcher for deterministic cognitive stages and graph context."""

    VERSION = "moc.cognitive-orchestrator.v1"
    MODEL_WEIGHTS = False
    EXTERNAL_INFERENCE = False

    def __init__(self, *, graph: Any, reasoner: MocCognitiveReasoner,
                 developmental: Any, development_ledger: Any, education_router: Any,
                 speech: Any, language_tutor: Any) -> None:
        self.graph = graph
        self.reasoner = reasoner
        self.developmental = developmental
        self.development_ledger = development_ledger
        self.education_router = education_router
        self.speech = speech
        self.language_tutor = language_tutor

    def development_snapshot(self) -> dict[str, Any]:
        return self.development_ledger.report()

    def developmental_audit(self) -> dict[str, Any]:
        return self.developmental.audit()

    def personality_profile(self) -> dict[str, Any]:
        return self.developmental.personality()

    def resolve_education(self, query: str) -> dict[str, Any] | None:
        return self.education_router.resolve(query)

    def education_profile(self) -> dict[str, Any]:
        return self.education_router.profile()

    def sync_latest_episode(self) -> dict[str, Any]:
        return self.graph.sync_latest_episode()


    def development_learning_plan(self) -> dict[str, Any]:
        return self.development_ledger.learning_plan()

    def review_development_milestone(self, milestone_id: str, decision: str, **kwargs: Any) -> dict[str, Any]:
        return self.development_ledger.review_milestone(
            milestone_id, decision, **kwargs
        )

    def set_personality_profile(self, changes: Mapping[str, str], *, reviewer: str) -> dict[str, Any]:
        return self.developmental.set_personality(dict(changes), reviewer=reviewer)

    def propose_learning_change(self, title: str, observation: str,
                                tests: Sequence[str], rollback: str) -> dict[str, Any]:
        return self.developmental.propose_learning(title, observation, list(tests), rollback)

    def review_learning_change(self, proposal_id: int, decision: str, *,
                               reviewer: str, note: str) -> dict[str, Any]:
        return self.developmental.review_learning(
            proposal_id, decision, reviewer=reviewer, note=note
        )

    def learning_proposals(self) -> list[dict[str, Any]]:
        return self.developmental.learning_proposals()


    def record_developmental_cycle(self, cycle: Mapping[str, Any],
                                   decision: str, cycles_completed: int) -> Any:
        return self.developmental.record_cognitive_cycle(
            cycle, decision, cycles_completed
        )

    def record_turn(self, query: str, intent: str, decision: str,
                    evidence_ids: Sequence[str], turn_id: int | None = None) -> Any:
        return self.developmental.record_turn(
            query, intent, decision, evidence_ids, turn_id
        )

    def research_plan(self, curiosity: Mapping[str, Any],
                      evidence_ids: Sequence[str]) -> dict[str, Any]:
        return self.developmental.research_plan(curiosity, evidence_ids)

    @staticmethod
    def perceive(query: str) -> dict[str, Any]:
        return PerceptionEngine.observe(query)

    @staticmethod
    def interpret(input_contract: Mapping[str, Any] | None) -> dict[str, Any]:
        return SemanticUnderstanding.interpret(input_contract)

    @staticmethod
    def memory_audit(store: Any) -> dict[str, Any]:
        return MemoryModel.audit(store)

    @staticmethod
    def learning_audit(store: Any) -> dict[str, Any]:
        return ControlledLearner.audit(store)

    @staticmethod
    def memory_snapshot(store: Any) -> dict[str, Any]:
        return MemoryModel.snapshot(store)

    @staticmethod
    def discourse_plan(intent: str, semantic_frame: Mapping[str, Any],
                       memory: Mapping[str, Any], response_style: str) -> dict[str, Any]:
        return DiscourseManager.plan(intent, semantic_frame, memory, response_style)

    @staticmethod
    def plan(query: str, intent: str, max_evidence: int = 8) -> dict[str, Any]:
        return CognitiveCore.plan(query, intent, max_evidence=max_evidence)

    @staticmethod
    def dispatch_query(query: str) -> dict[str, Any]:
        """Route explicit computation requests; leave other queries to retrieval."""
        return CognitiveCore.dispatch_query(query)

    @staticmethod
    def assess_evidence(records: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
        return CognitiveCore.assess_evidence(records)

    def route_request(self, query: str, *, blocked: bool = False) -> dict[str, Any]:
        """Choose exactly one Python request lane before any lane executes."""
        if blocked:
            return {"lane": "blocked", "route": None, "reason": "security_gate"}
        computation = self.dispatch_query(query)
        if computation is not None and computation.get("status") != "no_computation_intent":
            return {"lane": "computation", "route": computation, "reason": "explicit_computation_intent"}
        education = self.resolve_education(query)
        if education is not None:
            return {"lane": "education", "route": education, "reason": "curriculum_match"}
        return {"lane": "literary", "route": None, "reason": "default_evidence_lane"}

    @staticmethod
    def think_and_calculate(
        *, facts: Sequence[str] = (), rules: Sequence[Any] = (),
        calculations: Sequence[str] = (), equations: Sequence[str] = (),
        claim_ids: Sequence[str] = (),
        supported_by: Mapping[str, Sequence[str]] | None = None,
    ) -> dict[str, Any]:
        """Expose Mộc's deterministic deduction and exact-calculation pipeline."""
        return CognitiveCore.think_and_calculate(
            facts=facts, rules=rules, calculations=calculations,
            equations=equations, claim_ids=claim_ids,
            supported_by=supported_by,
        )

    @staticmethod
    def explore(semantic_frame: Mapping[str, Any], evidence_state: Mapping[str, Any],
                records: Sequence[Mapping[str, Any]],
                source_conflicts: Mapping[str, Any] | None = None) -> dict[str, Any]:
        return CuriosityEngine.explore(semantic_frame, evidence_state, records, source_conflicts)

    @staticmethod
    def reflect(answer: str, evidence_ids: Sequence[str],
                records: Sequence[Mapping[str, Any]], evidence_state: Mapping[str, Any],
                evidence_validation: Mapping[str, Any], claim_validation: Mapping[str, Any],
                source_conflicts: Mapping[str, Any], semantic_frame: Mapping[str, Any]) -> dict[str, Any]:
        return Metacognition.reflect(
            answer, evidence_ids, records, evidence_state, evidence_validation,
            claim_validation, source_conflicts, semantic_frame,
        )

    @staticmethod
    def apply_response_policy(answer: str, reflection: Mapping[str, Any],
                              semantic_frame: Mapping[str, Any], intent: str) -> tuple[str, str]:
        return Metacognition.apply_response_policy(answer, reflection, semantic_frame, intent)

    def developmental_cycle(self, *, query: str, intent: str,
                            perception: Mapping[str, Any], semantic_frame: Mapping[str, Any],
                            memory: Mapping[str, Any], records: Sequence[Mapping[str, Any]],
                            evidence_state: Mapping[str, Any], curiosity: Mapping[str, Any],
                            reflection: Mapping[str, Any], evidence_validation: Mapping[str, Any],
                            claim_validation: Mapping[str, Any],
                            source_conflicts: Mapping[str, Any]) -> dict[str, Any]:
        return DevelopmentalCognitionEngine.run(
            query=query, intent=intent, perception=perception, semantic_frame=semantic_frame,
            memory=memory, records=records, evidence_state=evidence_state,
            curiosity=curiosity, reflection=reflection,
            evidence_validation=evidence_validation, claim_validation=claim_validation,
            source_conflicts=source_conflicts,
        )

    def brain_state(self, *, intent: str, perception: Mapping[str, Any],
                    semantic_frame: Mapping[str, Any], memory: Mapping[str, Any],
                    plan: Mapping[str, Any], evidence_state: Mapping[str, Any],
                    evidence_validation: Mapping[str, Any], claim_validation: Mapping[str, Any],
                    source_conflicts: Mapping[str, Any], curiosity: Mapping[str, Any],
                    reflection: Mapping[str, Any], evidence_ids: Sequence[str]) -> dict[str, Any]:
        return BrainEngine.think(
            intent=intent, perception=perception, semantic_frame=semantic_frame,
            memory=memory, plan=plan, evidence_state=evidence_state,
            evidence_validation=evidence_validation, claim_validation=claim_validation,
            source_conflicts=source_conflicts, curiosity=curiosity, reflection=reflection,
            evidence_ids=evidence_ids, speech_profile=self.speech.profile(),
            language_profile=self.language_tutor.profile(),
        )

    @staticmethod
    def cycle_trace(perception: Mapping[str, Any], semantic_frame: Mapping[str, Any],
                    memory: Mapping[str, Any], plan: Mapping[str, Any],
                    evidence_state: Mapping[str, Any], curiosity: Mapping[str, Any],
                    reflection: Mapping[str, Any], answer: str) -> dict[str, Any]:
        return CognitiveCycle.trace(
            perception, semantic_frame, memory, plan, evidence_state,
            curiosity, reflection, answer,
        )

    @staticmethod
    def self_model() -> dict[str, Any]:
        return SelfModel.describe()

    def rebuild_graph(self, curriculum: Any = None) -> dict[str, Any]:
        return self.graph.rebuild(curriculum)

    def graph_snapshot_current(self) -> bool:
        return bool(self.graph.is_store_snapshot_current())

    def graph_summary(self) -> dict[str, Any]:
        return self.graph.summary()

    def export_graph(self, destination: str) -> dict[str, Any]:
        return self.graph.export(destination)

    def retrieve_graph(self, query: str, **kwargs: Any) -> dict[str, Any]:
        return self.graph.retrieve_subgraph(query, **kwargs)

    def expand_graph(self, seed_ids: Sequence[str], **kwargs: Any) -> dict[str, Any]:
        return self.graph.expand_from_seed_ids(list(seed_ids), **kwargs)

    def trace_paths(self, source_id: str, target_id: str, **kwargs: Any) -> dict[str, Any]:
        return self.reasoner.trace_paths(source_id, target_id, **kwargs)

    def prerequisite_plan(self, target_id: str) -> dict[str, Any]:
        return self.reasoner.prerequisite_plan(target_id)

    def graph_contradictions(self, *, include_unverified: bool = True) -> dict[str, Any]:
        return self.reasoner.contradictions(include_unverified=include_unverified)

    def graph_audit(self) -> dict[str, Any]:
        return self.reasoner.audit()

    @staticmethod
    def execute_capability(capability_id: str, inputs: Mapping[str, Any] | None = None) -> dict[str, Any]:
        """Run one allowlisted deterministic capability for its applicable domain.

        This explicit dispatch does not fan out every formula on every query and
        cannot alter Store v1.2 ranking or disable mandatory DataHub retrieval.
        """
        from .algorithm_catalog import run_capability

        return run_capability(capability_id, inputs)

    def manifest(self) -> dict[str, Any]:
        return {
            "version": self.VERSION,
            "mode": "single_deterministic_orchestrator",
            "model_weights": self.MODEL_WEIGHTS,
            "external_inference": self.EXTERNAL_INFERENCE,
            "algorithm_foundation": {
                "catalog": "algorithm_catalog.capability_catalog",
                "dispatch_policy": "explicit_on_demand_by_domain",
                "production_ranker": "Store v1.2 (unchanged)",
                "datahub_policy": "mandatory_on_for_normal_retrieval",
            },
            "components": {
                "input_perception": "human_cognition.PerceptionEngine",
                "semantic_interpretation": "human_cognition.SemanticUnderstanding",
                "episodic_memory": "human_cognition.MemoryModel",
                "planning": "cognitive_core.CognitiveCore",
                "deduction_and_exact_calculation": "cognitive_algorithms.run_cognitive_pipeline",
                "allowlisted_algorithm_dispatch": "CognitiveOrchestrator.execute_capability",
                "request_lane_dispatch": "CognitiveOrchestrator.route_request",
            "natural_language_computation_dispatch": "reasoning_dispatch.dispatch_computation",
                "multi_domain_solver_registry": "computation_engine.SOLVER_REGISTRY",
                "retrieval_context": "cognitive_graph.MocCognitiveGraph",
                "graph_reasoning": "cognitive_reasoning.MocCognitiveReasoner",
                "evidence_validation": "evidence_validation",
                "metacognition": "human_cognition.Metacognition",
                "curiosity_gap_detection": "human_cognition.CuriosityEngine.assess_requested_facets",
                "developmental_cycle": "developmental_cognition.DevelopmentalCognitionEngine",
                "expression_policy": "brain.BrainEngine",
                "learning_progress": "speech_development+language_development+curriculum",
                "development_governance": "development_ledger+developmental_system",
                "education_routing": "education_knowledge_router",
            },
            "authority": {
                "literary_content_and_ranking": "current_retrieval_adapter",
                "educational_content": "education_knowledge_router_and_curricula",
                "graph": "verified_context_and_explicit_relationships_only",
                "conversation_memory": "context_only_not_evidence",
                "semantic_entailment": "not_proven",
            },
            "invariants": [
                "one_dispatch_owner",
                "no_external_llm_or_model_weights",
                "retrieval_adapter_is_replaceable_and_not_a_core_boundary",
                "graph_never_promotes_context_to_evidence",
                "unverified_edges_are_not_traversed_by_default",
                "learning_progress_does_not_self_approve",
                "source_text_and_provenance_are_preserved",
            ],
        }
