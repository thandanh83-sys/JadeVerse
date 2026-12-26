"""Bounded developmental cognition; symbolic simulation, not consciousness."""
from __future__ import annotations
from typing import Any, Mapping, Sequence


class DevelopmentalCognitionEngine:
    VERSION = "moc.developmental-cognition.v1"
    MAX_CYCLES = 3

    @staticmethod
    def _m(value: Any) -> Mapping[str, Any]:
        return value if isinstance(value, Mapping) else {}

    @classmethod
    def run(cls, *, query: str, intent: str, perception: Mapping[str, Any] | None,
            semantic_frame: Mapping[str, Any] | None, memory: Mapping[str, Any] | None,
            records: Sequence[Mapping[str, Any]], evidence_state: Mapping[str, Any] | None,
            curiosity: Mapping[str, Any] | None, reflection: Mapping[str, Any] | None,
            evidence_validation: Mapping[str, Any] | None,
            claim_validation: Mapping[str, Any] | None,
            source_conflicts: Mapping[str, Any] | None) -> dict[str, Any]:
        sem, ev = cls._m(semantic_frame), cls._m(evidence_state)
        curious, review = cls._m(curiosity), cls._m(reflection)
        ev_check, claim_check = cls._m(evidence_validation), cls._m(claim_validation)
        conflicts = cls._m(source_conflicts)
        rows = [r for r in records if isinstance(r, Mapping)]
        facets = sem.get("requested_facets", [])
        facets = [str(x) for x in facets if isinstance(x, str)] if isinstance(facets, list) else []
        entities = sem.get("entities", [])
        entities = [x for x in entities if isinstance(x, Mapping)] if isinstance(entities, list) else []
        gaps = curious.get("knowledge_gaps", [])
        gaps = [str(x) for x in gaps if isinstance(x, str)][:5] if isinstance(gaps, list) else []
        conflict_items = conflicts.get("conflicts", [])
        conflict_count = len(conflict_items) if isinstance(conflict_items, list) else int(conflicts.get("conflict_count", 0) or 0)
        body_count = sum(bool(str(r.get("body") or "").strip()) for r in rows)
        errors = []
        if intent in {"analysis", "summary"} and rows and not body_count:
            errors.append(f"{intent}_requested_but_no_source_body")
        if not rows:
            errors.append("expected_retrievable_record_not_observed")
        if sem.get("ambiguity_status") == "detected":
            errors.append("subject_resolution_not_unique")
        if conflict_count:
            errors.append("source_conflict_detected")
        if ev_check.get("status") == "invalid" or claim_check.get("status") == "invalid":
            errors.append("validation_contract_failed")

        attention = []
        if entities: attention.append({"focus":"named_entities","count":len(entities),"basis":"input_contract"})
        if facets: attention.append({"focus":"requested_facets","items":facets[:7],"basis":"explicit_query_cues"})
        if sem.get("ambiguity_status") == "detected": attention.append({"focus":"ambiguity","priority":"blocking"})
        if not rows: attention.append({"focus":"evidence_gap","priority":"high"})
        if conflict_count: attention.append({"focus":"source_disagreement","priority":"high"})
        if not attention: attention.append({"focus":"query_intent","basis":"input_contract"})

        interpretations = [{
            "speech_act":str(sem.get("speech_act") or "request_lookup"),
            "subject":str(sem.get("subject") or "").strip() or None,
            "ambiguity":str(sem.get("ambiguity_status") or "not_evaluated"),
            "basis":"semantic_frame",
        }]
        if sem.get("ambiguity_status") == "detected":
            interpretations.append({"speech_act":"alternative_subject_interpretation","subject":None,"ambiguity":"unresolved","basis":"ambiguity_signal"})

        hypotheses = [
            {"id":"H1","statement":"Retrieved records are candidates, not proof of a requested claim.","status":"methodological_guardrail","basis":"retrieval_policy"},
            {"id":"H2","statement":"Retrieved records contain text usable for textual analysis.","status":"observed" if body_count else "not_observed","basis":"body_presence","observed_count":body_count,"record_count":len(rows)},
        ]
        if sem.get("ambiguity_status") == "detected":
            hypotheses.append({"id":"H3","statement":"The intended subject is not uniquely resolved.","status":"unresolved","basis":"input_contract"})
        if conflict_count:
            hypotheses.append({"id":"H4","statement":"Some source claims disagree and need qualification.","status":"conflict_detected","basis":"conflict_audit","count":conflict_count})

        cycles = []
        for n in range(1, cls.MAX_CYCLES + 1):
            if n == 1: operation, outcome, nxt = "interpret", "interpretation_built", "test_against_observed_evidence"
            elif n == 2: operation, outcome, nxt = "evidence_test", "mismatch_recorded" if errors else "no_structural_mismatch_detected", "reflect_on_validation"
            else:
                operation, outcome = "reflection", "reviewed"
                nxt = ("clarify_subject" if sem.get("ambiguity_status") == "detected" else
                       "retrieve_more_evidence" if not rows or gaps else
                       "qualify_and_request_review" if conflict_count or review.get("status") == "human_review_required" else
                       "withhold_unvalidated_claims" if ev_check.get("errors") or claim_check.get("errors") or review.get("status") == "blocked" else
                       "compose_with_evidence_boundaries")
            cycles.append({"cycle":n,"operation":operation,"outcome":outcome,"next_operation":nxt})

        decision = ("clarify_subject" if sem.get("ambiguity_status") == "detected" else
                    "seek_more_evidence" if not rows or gaps else
                    "qualify_and_escalate" if conflict_count or review.get("status") == "human_review_required" else
                    "withhold_unvalidated_claims" if ev_check.get("errors") or claim_check.get("errors") or review.get("status") == "blocked" else
                    "compose_with_bounded_claims")
        return {
            "version":cls.VERSION,"architecture":"bounded_iterative_symbolic_cognition",
            "cycles_completed":len(cycles),"attention":attention[:8],
            "interpretations":interpretations[:3],"hypotheses":hypotheses[:5],
            "hypotheses_are_facts":False,"prediction_errors":errors[:8],
            "experience_signature":{
                "intent_pattern":str(intent)[:32],"requested_facet_count":len(facets),
                "entity_types":sorted({str(x.get("type")) for x in entities if x.get("type")})[:6],
                "evidence_state":str(ev.get("status") or "unknown")[:32],
                "prediction_error_codes":errors[:8],
                "learning_mode":"proposal_only_no_automatic_rule_update",
            },
            "decision":decision,"next_action":cycles[-1]["next_operation"],"cycles":cycles,
            "development_policy":{
                "conversation_is_not_literary_evidence":True,"internal_code_is_not_literary_evidence":True,
                "autonomous_web_search":False,"automatic_personality_drift":False,
                "automatic_rule_learning":False,"automatic_corpus_or_graph_mutation":False,
                "model_weight_training":False,"human_review_for_learning_changes":True,
            },
            "private_chain_of_thought_exposed":False,
        }
