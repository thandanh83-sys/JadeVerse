"""Deterministic cognitive planning and evidence-state assessment for Mộc.

This module is deliberately model-free. It plans bounded reasoning operations and
reports observable evidence conditions; it never claims semantic truth or learns
facts from its own generated answers.
"""
from __future__ import annotations

from typing import Any, Iterable, Mapping
import json


_PLAN_VERSION = "moc.cognitive-plan.v1"
_EVIDENCE_VERSION = "moc.cognitive-evidence-state.v1"

_INTENT_OPERATIONS = {
    "lookup": ("identify_subject", "retrieve_records", "verify_provenance", "compose_factual_response"),
    "list": ("define_list_scope", "retrieve_records", "deduplicate_entities", "verify_provenance"),
    "summary": ("identify_subject", "retrieve_text", "check_content_completeness", "summarize_only_observed_content"),
    "analysis": ("identify_subject", "retrieve_text", "extract_observable_features", "separate_observation_from_interpretation"),
    "comparison": ("resolve_comparison_subjects", "retrieve_each_subject", "align_comparable_fields", "report_only_supported_differences"),
}

_REQUIRED_CHECKS = (
    "source_identity",
    "evidence_lane",
    "content_availability",
    "rights_status",
    "source_conflicts",
    "semantic_entailment",
)


class CognitiveCore:
    """Small deterministic controller for Mộc's inspectable reasoning plan."""

    @staticmethod
    def plan(query: str, intent: str, max_evidence: int = 8) -> dict[str, Any]:
        clean_query = str(query or "").strip()
        clean_intent = str(intent or "lookup").strip().lower()
        if clean_intent not in _INTENT_OPERATIONS:
            clean_intent = "lookup"
        limit = max(1, min(int(max_evidence), 8))
        operations = list(_INTENT_OPERATIONS[clean_intent])
        return {
            "version": _PLAN_VERSION,
            "mode": "deterministic_bounded_reasoning",
            "query_present": bool(clean_query),
            "intent": clean_intent,
            "max_evidence": limit,
            "operations": operations,
            "required_checks": list(_REQUIRED_CHECKS),
            "stop_conditions": [
                "no_verified_evidence",
                "source_identity_mismatch",
                "evidence_lane_violation",
                "rights_policy_denies_output",
                "unresolved_subject_ambiguity",
            ],
            "invariants": [
                "never_invent_source_or_citation",
                "never_treat_retrieval_rank_as_truth",
                "never_treat_self_consistency_as_semantic_proof",
                "never_modify_source_text_or_verified_graph_edges",
                "never_emit_restricted_text",
            ],
        }

    @staticmethod
    def think_and_calculate(
        *, facts: Iterable[str] = (), rules: Iterable[Any] = (),
        calculations: Iterable[str] = (), equations: Iterable[str] = (),
        claim_ids: Iterable[str] = (),
        supported_by: Mapping[str, Iterable[str]] | None = None,
    ) -> dict[str, Any]:
        """Run explicit deduction, exact arithmetic and evidence-coverage checks.

        This is deterministic capability composition, not free-form semantic
        reasoning. It accepts only caller-supplied facts, rules and expressions.
        """
        from .cognitive_algorithms import run_cognitive_pipeline

        return run_cognitive_pipeline(
            facts=facts,
            rules=tuple(rules),
            calculations=tuple(calculations),
            equations=tuple(equations),
            claim_ids=tuple(claim_ids),
            supported_by=supported_by or {},
        )

    @staticmethod
    def dispatch_query(query: str) -> dict[str, Any]:
        """Route explicit natural-language math requests without guessing intent."""
        from .reasoning_dispatch import dispatch_computation

        return dispatch_computation(query)

    @staticmethod
    def assess_evidence(records: Iterable[Mapping[str, Any]]) -> dict[str, Any]:
        """Summarize observable evidence quality without judging claim truth."""
        items = [item for item in records if isinstance(item, Mapping)]
        missing_id = 0
        missing_provenance = 0
        empty_body = 0
        lane_violations = 0
        unknown_rights = 0
        for item in items:
            if not str(item.get("id") or "").strip():
                missing_id += 1
            raw = item.get("raw_json")
            if isinstance(raw, str):
                try:
                    raw = json.loads(raw)
                except (TypeError, ValueError, json.JSONDecodeError):
                    raw = {}
            if not isinstance(raw, Mapping):
                raw = {}
            provenance_present = bool(
                item.get("source_path") or item.get("repository_path")
                or item.get("source_id") or raw.get("_moc_source_path")
                or raw.get("_moc_repo_path") or raw.get("_moc_source_id")
                or raw.get("sourcePath") or raw.get("source_path")
            )
            if not provenance_present:
                missing_provenance += 1
            if not str(item.get("body") or "").strip():
                empty_body += 1
            lane = str(item.get("evidence_lane") or "literary_evidence").strip()
            if lane != "literary_evidence":
                lane_violations += 1
            rights = str(item.get("rights_status") or "").strip().lower()
            if rights in {"", "unknown", "unverified", "not_checked"}:
                unknown_rights += 1

        count = len(items)
        blockers = []
        if not count:
            blockers.append("no_evidence")
        if missing_id:
            blockers.append("missing_canonical_identity")
        if lane_violations:
            blockers.append("evidence_lane_violation")
        if missing_provenance:
            blockers.append("incomplete_provenance")
        status = "empty" if not count else ("blocked" if lane_violations else ("degraded" if blockers else "structurally_ready"))
        return {
            "version": _EVIDENCE_VERSION,
            "status": status,
            "record_count": count,
            "records_without_id": missing_id,
            "records_without_provenance": missing_provenance,
            "records_without_body": empty_body,
            "records_with_unknown_rights": unknown_rights,
            "evidence_lane_violations": lane_violations,
            "blockers": blockers,
            "checks": {
                "source_identity": "incomplete" if missing_provenance or missing_id else "present",
                "evidence_lane": "invalid" if lane_violations else "isolated",
                "content_availability": "mixed_or_missing" if empty_body else ("available" if count else "empty"),
                "rights_status": "requires_policy_gate" if unknown_rights else "declared_or_not_unknown",
                "source_conflicts": "delegated_to_conflict_audit",
                "semantic_entailment": "not_proven",
            },
            "truth_status": "not_established_by_self_evaluation",
            "ranking_used_as_truth": False,
        }
