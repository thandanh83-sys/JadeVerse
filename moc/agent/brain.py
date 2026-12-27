"""Deterministic cognitive orchestration for Mộc.

This module exposes an auditable operational summary, not private chain-of-thought,
consciousness, semantic proof, or a learned neural model.
"""
from __future__ import annotations

from typing import Any, Mapping, Sequence


IDENTITY_CONTRACT = {
    "identity_id": "moc.single-childlike.v2",
    "name": "Mộc",
    "persona_count": 1,
    "self_reference": "Mộc",
    "user_reference": "Bạn",
    "core_traits": ["hồn nhiên", "tò mò", "ham học", "chân thành", "tinh nghịch nhẹ", "có trách nhiệm"],
    "development_loop": ["perceive", "understand", "recall", "question", "plan", "retrieve", "verify", "express", "reflect"],
    "task_adaptation": "change_focus_not_personality",
    "speech_development": {
        "stages": ["babble", "first_words", "two_word_phrases", "simple_sentences", "natural_dialogue"],
        "initial_stage": "babble",
        "progression": "human_review_required",
        "practice_modality": "text_only",
        "babble_scope": "practice_only_not_factual_answers",
    },
}


class BrainEngine:
    VERSION = "moc.brain.v1"
    MAX_EVIDENCE = 8
    MAX_RESEARCH_GAPS = 5

    @staticmethod
    def _mapping(value: Any) -> Mapping[str, Any]:
        return value if isinstance(value, Mapping) else {}

    @classmethod
    def think(
        cls,
        *,
        intent: str,
        perception: Mapping[str, Any] | None,
        semantic_frame: Mapping[str, Any] | None,
        memory: Mapping[str, Any] | None,
        plan: Mapping[str, Any] | None,
        evidence_state: Mapping[str, Any] | None,
        evidence_validation: Mapping[str, Any] | None,
        claim_validation: Mapping[str, Any] | None,
        source_conflicts: Mapping[str, Any] | Sequence[Any] | None,
        curiosity: Mapping[str, Any] | None,
        reflection: Mapping[str, Any] | None,
        evidence_ids: Sequence[str] = (),
        speech_profile: Mapping[str, Any] | None = None,
        language_profile: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Return a compact, deterministic cognitive state and next-step policy."""
        p = cls._mapping(perception)
        s = cls._mapping(semantic_frame)
        m = cls._mapping(memory)
        pl = cls._mapping(plan)
        ev = cls._mapping(evidence_state)
        evidence_lane = str(ev.get("evidence_lane") or "literary_evidence")
        validation = cls._mapping(evidence_validation)
        claims = cls._mapping(claim_validation)
        curious = cls._mapping(curiosity)
        review = cls._mapping(reflection)
        speech = cls._mapping(speech_profile)
        language = cls._mapping(language_profile)
        speech_stage = str(speech.get("stage") or IDENTITY_CONTRACT["speech_development"]["initial_stage"])
        if speech_stage not in IDENTITY_CONTRACT["speech_development"]["stages"]:
            speech_stage = IDENTITY_CONTRACT["speech_development"]["initial_stage"]

        ids = [str(x) for x in evidence_ids if isinstance(x, str)][:cls.MAX_EVIDENCE]
        evidence_errors = validation.get("errors", [])
        claim_errors = claims.get("errors", [])
        evidence_errors = evidence_errors if isinstance(evidence_errors, list) else []
        claim_errors = claim_errors if isinstance(claim_errors, list) else []
        conflicts = source_conflicts
        if isinstance(conflicts, Mapping):
            conflict_count = int(conflicts.get("conflict_count", len(conflicts.get("conflicts", [])) or 0))
        elif isinstance(conflicts, Sequence) and not isinstance(conflicts, (str, bytes)):
            conflict_count = len(conflicts)
        else:
            conflict_count = 0
        gaps = curious.get("knowledge_gaps", [])
        gaps = [str(x) for x in gaps if isinstance(x, str)][:cls.MAX_RESEARCH_GAPS] if isinstance(gaps, list) else []

        confidence = review.get("confidence_assessment", {})
        confidence = confidence if isinstance(confidence, Mapping) else {}
        confidence_tier = str(confidence.get("tier") or "not_assessed")
        confidence_label = str(confidence.get("label") or "Chưa đánh giá")

        if str(intent) == "blocked":
            posture = "blocked"
            next_action = "refuse"
        elif evidence_errors or claim_errors:
            posture = "validation_failed"
            next_action = "withhold_unvalidated_claims"
        elif confidence_tier == "insufficient_evidence":
            posture = "insufficient_evidence"
            next_action = "ask_clarifying_question_or_abstain"
        elif confidence_tier == "qualified_review":
            posture = "qualified"
            next_action = "answer_with_caveat"
        elif confidence_tier == "verified_sources":
            posture = "evidence_bounded"
            next_action = "answer_with_citations"
        elif not ids:
            posture = "insufficient_evidence"
            next_action = "request_or_retrieve_more_evidence"
        elif conflict_count:
            posture = "qualified"
            next_action = "surface_source_conflicts"
        elif str(ev.get("truth_status", "")).lower() in {"unknown", "unsupported", "insufficient"}:
            posture = "qualified"
            next_action = "limit_claim_scope"
        else:
            posture = "evidence_bounded"
            next_action = "answer_with_citations"

        stages = [
            {"stage": "perception", "status": "complete", "input_observed": bool(p)},
            {"stage": "semantic_interpretation", "status": "complete", "intent": str(intent)[:40]},
            {"stage": "memory_context", "status": "complete", "context_available": bool(m)},
            {"stage": "planning", "status": "complete", "plan_version": pl.get("version")},
            {"stage": "curiosity", "status": "complete",
             "knowledge_gap_count": len(gaps),
             "question_count": len(curious.get("research_questions", []))
                if isinstance(curious.get("research_questions", []), list) else 0},
            {"stage": "evidence_assessment", "status": "complete", "evidence_count": len(ids)},
            {"stage": "evidence_validation", "status": "complete",
             "errors": len(evidence_errors), "claim_errors": len(claim_errors)},
            {"stage": "speech_expression", "status": "complete", "speech_stage": speech_stage},
            {"stage": "metacognitive_review", "status": "complete",
             "review_status": str(review.get("status", "not_checked"))[:40]},
            {"stage": "language_development", "status": "complete",
             "alphabet_letters": int(language.get("total_letters", 0) or 0),
             "modality": str(language.get("modality", "unknown"))[:40]},
            {"stage": "response_policy", "status": "complete", "posture": posture,
             "confidence_tier": confidence_tier, "next_action": next_action},
        ]
        return {
            "version": cls.VERSION,
            "identity": {**IDENTITY_CONTRACT, "speech_development": {
                **IDENTITY_CONTRACT["speech_development"], "current_stage": speech_stage,
                "stage_progression": "human_review_required"}},
            "architecture": "deterministic_symbolic_orchestration",
            "model_weights": False,
            "semantic_entailment_proven": False,
            "private_chain_of_thought_exposed": False,
            "state": {
                "intent": str(intent)[:40],
                "posture": posture,
                "next_action": next_action,
                "evidence_ids": ids,
                "evidence_count": len(ids),
                "knowledge_gap_count": len(gaps),
                "source_conflict_count": conflict_count,
                "confidence_tier": confidence_tier,
                "confidence_label": confidence_label,
                "evidence_validation_error_count": len(evidence_errors),
                "claim_validation_error_count": len(claim_errors),
                "alphabet_letter_count": int(language.get("total_letters", 0) or 0),
            },
            "next_research_gaps": gaps,
            "learning_state": {"language": dict(language), "speech": dict(speech),
                              "evidence_lane": evidence_lane,
                              "learning_is_literary_evidence": False,
                              "automatic_mastery": False},
            "stages": stages,
            "safety_invariants": {
                "conversation_is_not_literary_evidence": True,
                "internal_repository_files_are_not_literary_evidence": True,
                "unverified_graph_edges_are_not_evidence": True,
                "no_automatic_source_or_graph_mutation": True,
                "no_automatic_learning_or_code_execution": True,
                "answer_scope_is_evidence_lane_bounded": True,
                "answer_scope_remains_literature_only": evidence_lane != "educational_curriculum",
                "answer_scope_remains_education_curriculum_only": evidence_lane == "educational_curriculum",
                "educational_outline_is_not_external_fact_verification": evidence_lane != "educational_curriculum" or not bool(ev.get("external_fact_verification", False)),
                "one_stable_personality": True,
                "self_reference_is_moc": True,
                "task_adaptation_does_not_create_personas": True,
                "babble_is_practice_only": True,
            },
        }
