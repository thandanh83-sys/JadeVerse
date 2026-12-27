"""Inspectable cognitive functions for Mộc's deterministic local runtime.

This module models bounded cognitive operations, not consciousness. It never
creates literary evidence, mutates source text, or approves Graph relationships.
"""
from __future__ import annotations
import hashlib
import json
import re
import sqlite3
import unicodedata
from typing import Any, Mapping, Sequence

from .store import completeness_quality, verification_quality


def _norm(value: Any) -> str:
    text=str(value or "").replace("đ","d").replace("Đ","D")
    text=unicodedata.normalize("NFD",text).lower()
    text="".join(ch for ch in text if unicodedata.category(ch)!="Mn")
    return re.sub(r"[^a-z0-9\s]+"," ",text).strip()


class PerceptionEngine:
    """Record the modality and observable discourse cues of an input."""
    @staticmethod
    def observe(query: str) -> dict[str,Any]:
        raw=str(query or "")
        q=_norm(raw)
        vi=bool(re.search(r"[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]",raw,re.I))
        return {
            "version":"moc.perception.v1","modality":"text",
            "language_hint":"vi" if vi else ("und" if not raw else "latin_or_unresolved"),
            "language_hint_is_probabilistic":True,"character_count":len(raw),
            "query_sha256":hashlib.sha256(raw.encode("utf-8")).hexdigest(),
            "discourse_cues":{
                "question_form":"?" in raw or q.startswith(("tai sao ","vi sao ","what ","why ")),
                "comparison":any(x in q for x in ("so sanh","doi chieu","khac nhau")),
                "analysis":any(x in q for x in ("phan tich","binh giang","cam nhan")),
                "summary":any(x in q for x in ("tom tat","dai y","noi dung chinh")),
                "context_reference":bool(re.search(r"\b(tac pham nay|bai tho nay|van ban nay|no|ong ay|ba ay)\b",q)),
            },
            "supported_modalities":["text"],"unsupported_modalities":["image","audio","video"],
        }


class AmbiguityDetector:
    """Deterministic reference-resolution gate over explicit and episodic entities."""
    _PATTERNS = (
        ("work", re.compile(r"\b(tac pham nay|bai tho nay|van ban nay|tac pham do|bai tho do|bai tho vua hoi|tac pham vua hoi|bai tho vua noi|tac pham vua noi|bai tho vua nhac|tac pham vua nhac|bai tho luc nay)\b")),
        ("author", re.compile(r"\b(tac gia nay|ong ay|ba ay)\b")),
        ("generic", re.compile(r"\b(no|nguoi ay|nhan vat nay)\b")),
    )
    _WORK_TYPES = {"work", "poem", "literary work", "record", "poetry work", "poetry collection"}
    _AUTHOR_TYPES = {"author", "tac gia"}

    @classmethod
    def assess(cls, query: str, entities=None, context_entities=None,
               declared_status: str = "not_evaluated") -> dict[str, Any]:
        """Resolve a reference only when exactly one typed candidate remains."""
        normalized = _norm(query)
        reference_kind = next((kind for kind, pattern in cls._PATTERNS
                               if pattern.search(normalized)), None)
        declared = str(declared_status or "not_evaluated")
        if declared not in {"clear", "detected", "not_evaluated"}:
            declared = "not_evaluated"
        if reference_kind is None:
            status = "detected" if declared == "detected" else declared
            return {
                "version": "moc.ambiguity-audit.v1", "status": status,
                "reference_present": False, "reference_kind": None,
                "candidate_count": 0, "resolution_source": None,
                "reason": "preclassified_detected" if status == "detected" else "no_reference_present",
            }

        candidates: dict[tuple[str, str], set[str]] = {}
        for source_name, collection in (("explicit_entity", entities),
                                        ("conversation_memory", context_entities)):
            if not isinstance(collection, (list, tuple)):
                continue
            for item in collection:
                if not isinstance(item, Mapping):
                    continue
                entity_type = _norm(item.get("type"))
                if reference_kind == "work" and entity_type and entity_type not in cls._WORK_TYPES:
                    continue
                if reference_kind == "author" and entity_type and entity_type not in cls._AUTHOR_TYPES:
                    continue
                entity_id = str(item.get("id") or "").strip()
                entity_name = _norm(item.get("name"))
                if not entity_id and not entity_name:
                    continue
                key = (entity_id.casefold() or entity_name, reference_kind)
                candidates.setdefault(key, set()).add(source_name)

        if declared == "detected":
            status, reason = "detected", "preclassified_detected"
        elif len(candidates) == 1:
            status, reason = "clear", "single_unique_candidate"
        else:
            status = "detected"
            reason = "no_candidate" if not candidates else "multiple_candidates"

        sources = set().union(*candidates.values()) if candidates else set()
        resolution_source = (
            "conversation_memory" if "conversation_memory" in sources
            else "explicit_entity" if "explicit_entity" in sources
            else None
        )
        return {
            "version": "moc.ambiguity-audit.v1", "status": status,
            "reference_present": True, "reference_kind": reference_kind,
            "candidate_count": len(candidates), "resolution_source": resolution_source,
            "reason": reason,
        }


class SemanticUnderstanding:
    """Bounded semantic frame derived from the canonical input contract."""
    FACETS={
        "author":("tac gia","quy thuoc","cua ai","ai viet","ai sang tac","tac gia cua","author","written by","who wrote","authored by"),
        "historical_context":("boi canh","lich su","thoi dai"),
        "form":("the tho","hinh thuc","ket cau","nhip dieu","van"),
        "imagery":("hinh anh","bieu tuong","an du","tu ngu"),
        "theme":("chu de","tu tuong","noi dung"),
        "text_status":("toan van","van ban","ban khuyet","dau khuyet"),
        "comparison":("so sanh","doi chieu","khac nhau"),
    }
    @classmethod
    def interpret(cls,contract:Mapping[str,Any]|None)->dict[str,Any]:
        s=contract if isinstance(contract,Mapping) else {}
        raw=str(s.get("original_query") or "")
        q=_norm(raw)
        entities=s.get("entities") if isinstance(s.get("entities"),list) else []
        context=s.get("context_entities") if isinstance(s.get("context_entities"),list) else []
        clean=[{"id":e.get("id"),"name":e.get("name"),"type":e.get("type")}
               for e in entities+context if isinstance(e,Mapping)][:64]
        declared_ambiguity=str(s.get("ambiguity_status") or "not_evaluated")
        ambiguity_audit=AmbiguityDetector.assess(raw,entities,context,declared_ambiguity)
        ref=bool(ambiguity_audit["reference_present"])
        ambiguity=str(ambiguity_audit["status"])
        if ref and ambiguity!="detected" and ambiguity_audit.get("resolution_source")=="conversation_memory":
            resolution="resolved_from_conversation_memory"
        elif ref and ambiguity!="detected" and ambiguity_audit.get("resolution_source")=="explicit_entity":
            resolution="resolved_from_explicit_entity"
        else:
            resolution="unresolved" if ref else "not_applicable"
        intent=str(s.get("intent") or "search")
        speech={"analyze":"request_analysis","analysis":"request_analysis","summary":"request_summary",
                "compare":"request_comparison","comparison":"request_comparison","list":"request_list",
                "search":"request_lookup","lookup":"request_lookup"}.get(intent,"request_lookup")
        return {
            "version":"moc.semantic-frame.v1","speech_act":speech,"intent":intent,
            "subject":str(s.get("subject_query") or s.get("retrieval_query") or "").strip(),
            "ambiguity_status":ambiguity,"ambiguity_audit":ambiguity_audit,"entities":clean,"entity_count":len(clean),
            "reference_present":ref,"reference_resolution":resolution,
            "requested_facets":[k for k,v in cls.FACETS.items() if any(x in q for x in v)],
            "semantic_scope":"bounded_by_input_contract_and_explicit_lexical_cues",
        }


class MemoryModel:
    """SQLite episodic context only; dialogue history is not literary evidence."""
    @staticmethod
    def snapshot(store:Any,limit:int=5)->dict[str,Any]:
        try:
            turns=store.recent_turns(limit=limit)
            entities=store.latest_context_entities(limit=5)
        except (AttributeError,sqlite3.Error,TypeError,ValueError):
            turns,entities=[],[]
        recent_intents=[str(x.get("intent") or "") for x in turns if isinstance(x,Mapping) and x.get("intent")]
        focus_entities=[]
        for item in entities:
            if not isinstance(item,Mapping):
                continue
            name=str(item.get("name") or "").strip()
            if name and name not in focus_entities:
                focus_entities.append(name)
        summary_parts=[]
        if focus_entities:
            summary_parts.append("đối tượng gần đây: "+", ".join(focus_entities[:5]))
        if recent_intents:
            summary_parts.append("thao tác gần đây: "+", ".join(recent_intents[:5]))
        episodic_summary={
            "summary_text":"; ".join(summary_parts),
            "focus_entities":focus_entities[:5],
            "recent_intents":recent_intents[:5],
            "source":"conversation_metadata_only",
            "eligible_as_literary_evidence":False,
        }
        return {
            "version":"moc.memory-context.v1","storage":"local_sqlite_persistent",
            "recent_turn_count":len(turns),
            "recent_intents":recent_intents,
            "active_entities":entities,"reference_context_available":bool(entities),
            "episodic_summary":episodic_summary,
            "memory_is_literary_evidence":False,"answers_reused_as_facts":False,
        }
    @staticmethod
    def audit(store:Any)->dict[str,Any]:
        stats=store.stats() if hasattr(store,"stats") else {}
        entities=store.latest_context_entities(limit=5) if hasattr(store,"latest_context_entities") else []
        return {
            "version":"moc.memory-audit.v1","storage":"local_sqlite_persistent",
            "conversation_turns":int(stats.get("conversation_turns",0)),
            "stored_preferences":int(stats.get("preferences",0)),
            "active_context_entities":len(entities),
            "source_corpus_mutated_by_memory":False,
            "conversation_used_as_literary_evidence":False,
        }


class CuriosityEngine:
    """Create bounded research questions from observable evidence gaps.

    Facet checks are deliberately structural: theme and imagery are never
    marked present/absent by keyword matching because that would imply semantic
    understanding the deterministic runtime has not established.
    """
    FACET_FIELDS = {
        "author": ("author", "author_name", "authorName", "creator", "tac_gia"),
        "historical_context": (
            "historical_context", "historicalContext", "historical_period",
            "historicalPeriod", "period", "context",
        ),
        "form": ("form", "verse_form", "verseForm", "poetic_form", "poeticForm", "meter"),
    }
    FACET_LABELS = {
        "author": "tác giả",
        "historical_context": "bối cảnh lịch sử",
        "form": "thể thơ hoặc hình thức",
        "text_status": "tình trạng toàn văn",
        "comparison": "đối tượng so sánh",
    }

    @classmethod
    def _raw_fields(cls, record: Mapping[str, Any]) -> dict[str, Any]:
        raw = record.get("raw_json", {})
        if isinstance(raw, str):
            try:
                raw = json.loads(raw or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                raw = {}
        return {**raw, **record} if isinstance(raw, Mapping) else dict(record)

    @staticmethod
    def _has_explicit_value(value: Any) -> bool:
        if value is None or isinstance(value, (dict, list, tuple, set)):
            return False
        normalized = _norm(value)
        return bool(normalized) and normalized not in {
            "unknown", "unverified", "not known", "n a", "na", "none",
            "null", "chua ro", "khong ro", "dang cap nhat",
        }

    @classmethod
    def assess_requested_facets(
        cls, semantic_frame: Mapping[str, Any], records: Sequence[Mapping[str, Any]]
    ) -> dict[str, dict[str, Any]]:
        requested = semantic_frame.get("requested_facets", [])
        if not isinstance(requested, list):
            requested = []
        rows = [cls._raw_fields(row) for row in records if isinstance(row, Mapping)]
        assessment: dict[str, dict[str, Any]] = {}
        for facet in dict.fromkeys(str(item) for item in requested):
            if facet in cls.FACET_FIELDS:
                keys = cls.FACET_FIELDS[facet]
                observed = any(
                    any(cls._has_explicit_value(row.get(key)) for key in keys)
                    for row in rows
                )
                assessment[facet] = {
                    "status": "observed" if observed else "missing_metadata",
                    "basis": "explicit_structured_source_field",
                }
            elif facet == "text_status":
                explicit_status = any(
                    cls._has_explicit_value(row.get("text_status") or row.get("textStatus"))
                    for row in rows
                )
                body_present = any(str(row.get("body") or "").strip() for row in rows)
                status = (
                    "observed" if explicit_status else
                    "status_unstated_body_present" if body_present else
                    "missing_content_and_status_metadata"
                )
                assessment[facet] = {
                    "status": status,
                    "basis": "explicit_text_status_field" if explicit_status else "body_presence_does_not_prove_completeness",
                }
            elif facet == "comparison":
                subjects = {
                    str(
                        row.get("work_id") or row.get("workId")
                        or row.get("canonical_work_id") or row.get("canonicalWorkId") or ""
                    ).strip()
                    for row in rows
                }
                subjects.discard("")
                assessment[facet] = {
                    "status": "sufficient_subject_count" if len(subjects) >= 2 else "insufficient_subject_count",
                    "observed_subject_count": len(subjects),
                    "required_subject_count": 2,
                    "basis": "distinct_canonical_work_identity_only",
                }
            else:
                assessment[facet] = {
                    "status": "not_semantically_assessed",
                    "basis": "no_independent_semantic_validator",
                }
        return assessment

    @classmethod
    def explore(cls,semantic_frame:Mapping[str,Any]|None,evidence_state:Mapping[str,Any]|None,
                records:Sequence[Mapping[str,Any]],source_conflicts:Mapping[str,Any]|None=None)->dict[str,Any]:
        sem=semantic_frame if isinstance(semantic_frame,Mapping) else {}
        state=evidence_state if isinstance(evidence_state,Mapping) else {}
        conflicts=source_conflicts if isinstance(source_conflicts,Mapping) else {}
        questions=[]; gaps=[]
        if sem.get("ambiguity_status")=="detected":
            names=[str(x.get("name")) for x in sem.get("entities",[]) if isinstance(x,Mapping) and x.get("name")]
            questions.append("Cần xác định đối tượng đang được nhắc tới: "+"; ".join(names[:4])+"."
                             if names else "Cần làm rõ nhan đề, tác giả hoặc đối tượng văn học.")
            gaps.append("subject_ambiguity")
        elif sem.get("reference_resolution")=="unresolved":
            questions.append("Chưa xác định được đối tượng của từ tham chiếu; cần nêu lại nhan đề hoặc tên nhân vật.")
            gaps.append("unresolved_reference")
        if not records:
            questions.append("Chưa có bản ghi phù hợp; cần nhan đề chính xác hoặc nguồn có thể đối chiếu.")
            gaps.append("no_retrieved_evidence")
        else:
            if not any(str(r.get("body") or "").strip() for r in records):
                questions.append("Cần toàn văn hoặc nguồn văn bản đáng tin cậy; metadata chưa đủ để phân tích.")
                gaps.append("body_unavailable")
            if any(str(r.get("text_status") or "").lower().startswith("incomplete") for r in records):
                questions.append("Cần đối chiếu vị trí khuyết với ấn bản; không tự phục dựng phần thiếu.")
                gaps.append("incomplete_text")
            if int(state.get("records_with_unknown_rights",0) or 0):
                questions.append("Cần kiểm tra tình trạng quyền trước khi trích xuất hoặc công bố nguyên văn.")
                gaps.append("rights_unresolved")
            if int(state.get("records_without_provenance",0) or 0):
                questions.append("Cần bổ sung đường dẫn nguồn và định danh bản ghi có thể kiểm tra.")
                gaps.append("provenance_incomplete")

        facet_assessment = cls.assess_requested_facets(sem, records)
        for facet, result in facet_assessment.items():
            status = result.get("status")
            if status in {"missing_metadata", "status_unstated_body_present", "missing_content_and_status_metadata", "insufficient_subject_count"}:
                label = cls.FACET_LABELS.get(facet, facet)
                questions.append(f"Yêu cầu về {label} chưa đủ dữ liệu cấu trúc để đối chiếu.")
                gaps.append(f"requested_facet_missing:{facet}")
        items=conflicts.get("conflicts")
        conflict_count=len(items) if isinstance(items,list) else int(conflicts.get("conflict_count",0) or 0)
        if conflict_count:
            questions.append("Có dấu hiệu xung đột quy thuộc; cần người duyệt đối chiếu nguồn độc lập.")
            gaps.append("source_conflict_requires_human_review")
        return {"version":"moc.curiosity.v2","triggered":bool(gaps),
                "knowledge_gaps":list(dict.fromkeys(gaps)),
                "research_questions":list(dict.fromkeys(questions))[:5],
                "facet_assessment":facet_assessment,
                "semantic_facets_are_not_auto_verified":True,
                "autonomous_web_search":False,"may_change_source_data":False}


class DiscourseManager:
    """Select a response outline and track follow-up continuity."""
    OUTLINES={
        "lookup":["direct_response","identified_subject","source_state","limitations"],
        "analysis":["scope","observable_features","interpretation","limitations","open_questions"],
        "summary":["subject","available_content","coverage","limitations"],
        "comparison":["subjects","aligned_fields","supported_differences","limitations"],
        "list":["scope","deduplicated_items","source_state"],
    }
    @classmethod
    def plan(cls,intent:str,semantic_frame:Mapping[str,Any]|None,
             memory_snapshot:Mapping[str,Any]|None,response_style:str="balanced")->dict[str,Any]:
        sem=semantic_frame if isinstance(semantic_frame,Mapping) else {}
        mem=memory_snapshot if isinstance(memory_snapshot,Mapping) else {}
        return {
            "version":"moc.discourse-plan.v1","language":"vi","voice":"consistent_first_person_moc",
            "response_style":response_style if response_style in {"concise","balanced","detailed"} else "balanced",
            "continuity":"follow_up" if sem.get("reference_resolution")=="resolved_from_conversation_memory" else "new_topic",
            "rhetorical_order":list(cls.OUTLINES.get(intent,cls.OUTLINES["lookup"])),
            "memory_context_used":bool(mem.get("reference_context_available")),
            "facts_from_dialogue_memory":False,
        }


class NaturalLanguageEngine:
    """Presentation hygiene only; preserves claims and does not generate new facts."""
    @staticmethod
    def render(answer:str,*,intent:str="lookup",style:str="balanced")->str:
        del intent,style
        value=str(answer or "").replace("\r\n","\n").replace("\r","\n")
        return re.sub(r"\n{3,}","\n\n","\n".join(line.rstrip() for line in value.split("\n")).strip())


class ControlledLearner:
    """Audit bounded feedback ranking; never update source, graph or model weights."""
    @staticmethod
    def audit(store:Any)->dict[str,Any]:
        counts={"good":0,"bad":0,"neutral":0}; targets=0
        try:
            for row in store.db.execute("SELECT rating,COUNT(*) AS n FROM feedback GROUP BY rating").fetchall():
                if row["rating"] in counts: counts[str(row["rating"])]=int(row["n"])
            targets=int(store.db.execute("SELECT COUNT(*) FROM feedback_targets").fetchone()[0])
        except (AttributeError,sqlite3.Error,TypeError,KeyError):
            pass
        return {
            "version":"moc.controlled-learning.v1","mode":"audited_feedback_only",
            "feedback_counts":counts,"feedback_target_count":targets,
            "ranking_feedback_is_bounded":True,"learning_changes_source_text":False,
            "learning_changes_graph_verification":False,"learning_changes_code_or_model_weights":False,
            "automatic_rule_updates":False,
        }


class Metacognition:
    """Assess source structure and choose a conservative response tier; never prove semantics."""
    @staticmethod
    def reflect(answer:str,evidence_ids:Sequence[str],records:Sequence[Mapping[str,Any]],
                evidence_state:Mapping[str,Any]|None,evidence_validation:Mapping[str,Any]|None,
                claim_validation:Mapping[str,Any]|None,source_conflicts:Mapping[str,Any]|None,
                semantic_frame:Mapping[str,Any]|None=None)->dict[str,Any]:
        allowed={str(r.get("id")):r for r in records if isinstance(r,Mapping) and r.get("id")}
        selected=[str(x) for x in evidence_ids]
        unknown=[x for x in selected if x not in allowed]
        selected_records=[allowed[x] for x in dict.fromkeys(selected) if x in allowed]
        ev=evidence_validation if isinstance(evidence_validation,Mapping) else {}
        claims=claim_validation if isinstance(claim_validation,Mapping) else {}
        state=evidence_state if isinstance(evidence_state,Mapping) else {}
        conflicts=source_conflicts if isinstance(source_conflicts,Mapping) else {}
        semantic=semantic_frame if isinstance(semantic_frame,Mapping) else {}
        conflict_items=conflicts.get("conflicts")
        conflict_count=len(conflict_items) if isinstance(conflict_items,list) else int(conflicts.get("conflict_count",0) or 0)

        unmapped=int(claims.get("unmapped_claim_count",claims.get("unmapped_count",0)) or 0)
        supported=int(claims.get("supported_claim_count",claims.get("supported_count",0)) or 0)
        derived=int(claims.get("derived_claim_count",claims.get("derived_count",0)) or 0)
        factual_count=int(claims.get("factual_claim_count",supported+derived+unmapped) or 0)
        mapped_count=int(claims.get("mapped_factual_claim_count",supported+derived) or 0)
        claim_coverage=claims.get("claim_support_coverage")
        if not isinstance(claim_coverage,(int,float)):
            claim_coverage=(mapped_count/factual_count) if factual_count else None
        claim_coverage=round(float(claim_coverage),6) if claim_coverage is not None else None

        q_values=[verification_quality(record) for record in selected_records]
        c_values=[completeness_quality(record) for record in selected_records]
        q_verify=round(sum(q_values)/len(q_values),6) if q_values else None
        completeness=round(sum(c_values)/len(c_values),6) if c_values else None
        evidence_coverage=round(len(selected_records)/len(selected),6) if selected else 0.0
        evidence_status=str(ev.get("status") or "not_checked")
        claim_status=str(claims.get("status") or "not_checked")
        evidence_valid=(evidence_status in {"valid","degraded"} and ev.get("valid",True) is not False)
        claims_valid=(claim_status not in {"invalid","not_checked"} and claims.get("valid",True) is not False)
        ambiguity_blocked=(
            str(semantic.get("ambiguity_status") or "")=="detected"
            or str(semantic.get("reference_resolution") or "")=="unresolved"
        )

        author_requested="author" in semantic.get("requested_facets",[])
        unverified_authorship=[]
        if author_requested:
            for record in selected_records:
                raw=record.get("raw_json",{})
                if isinstance(raw,str):
                    try:
                        raw=json.loads(raw or "{}")
                    except (TypeError,ValueError,json.JSONDecodeError):
                        raw={}
                if not isinstance(raw,Mapping):
                    raw={}
                author_status=str(
                    raw.get("authorshipStatus") or raw.get("attributionStatus")
                    or record.get("authorship_status") or ""
                ).strip().lower()
                if not (author_status=="verified" or author_status.startswith("verified_")):
                    unverified_authorship.append(str(record.get("id") or ""))

        no_claims_supported=(factual_count>0 and mapped_count==0)
        reason_codes=[]
        if not selected:
            reason_codes.append("no_selected_evidence")
        if no_claims_supported:
            reason_codes.append("no_factual_claim_has_source_support")
        if unknown or evidence_coverage<1.0:
            reason_codes.append("evidence_id_not_resolved")
        if not evidence_valid:
            reason_codes.append("source_identity_or_evidence_contract_not_verified")
        elif evidence_status=="degraded":
            reason_codes.append("evidence_provenance_warning")
        if not claims_valid:
            reason_codes.append("claim_contract_invalid_or_unchecked")
        if ambiguity_blocked:
            reason_codes.append("subject_ambiguity_unresolved")
        if q_verify is not None and q_verify<1.0:
            reason_codes.append("source_verification_incomplete")
        if completeness is not None and completeness<1.0:
            reason_codes.append("content_completeness_not_confirmed")
        if conflict_count:
            reason_codes.append("source_or_attribution_conflict")
        if unverified_authorship:
            reason_codes.append("authorship_attribution_not_verified")
        if unmapped:
            reason_codes.append("some_factual_claims_unmapped")
        if factual_count and (claim_coverage is None or claim_coverage<1.0):
            reason_codes.append("claim_support_coverage_incomplete")

        hard_block=(
            not selected or bool(unknown) or evidence_coverage<1.0
            or not evidence_valid or not claims_valid or ambiguity_blocked
            or no_claims_supported
            or state.get("status")=="empty" or not str(answer or "").strip()
        )
        qualified=(
            (q_verify is not None and q_verify<1.0)
            or (completeness is not None and completeness<1.0)
            or bool(conflict_count) or bool(unverified_authorship) or bool(unmapped)
            or (claim_coverage is not None and claim_coverage<1.0)
            or evidence_status=="degraded"
        )
        if hard_block:
            tier,label="insufficient_evidence","Chưa đủ bằng chứng"
        elif qualified:
            tier,label="qualified_review","Cần đối chiếu dị bản/quy thuộc"
        else:
            tier,label="verified_sources","Đã xác minh nguồn"

        if unknown or evidence_status=="invalid":
            status="blocked"
        elif not selected or state.get("status")=="empty":
            status="abstain"
        elif conflict_count:
            status="human_review_required"
        elif unmapped or claims.get("status")=="partial" or evidence_status=="degraded":
            status="partial_review"
        else:
            status="structural_checks_passed"

        assessment={
            "version":"moc.confidence-assessment.v1","tier":tier,"label":label,
            "Q_verify":q_verify,"C":completeness,
            "evidence_coverage":evidence_coverage,
            "claim_support_coverage":claim_coverage,
            "selected_evidence_count":len(selected_records),
            "factual_claim_count":factual_count,"unmapped_claim_count":unmapped,
            "source_conflict_count":conflict_count,
            "unverified_authorship_record_count":len(unverified_authorship),
            "reason_codes":list(dict.fromkeys(reason_codes)),
            "calibration":"structural_not_semantic","semantic_entailment":"not_proven",
        }
        return {
            "version":"moc.metacognition.v2","status":status,
            "answer_present":bool(str(answer or "").strip()),"selected_evidence_count":len(selected),
            "unmatched_evidence_ids":unknown,"unmapped_claim_count":unmapped,
            "source_conflict_count":conflict_count,
            "evidence_contract_status":evidence_status,"claim_contract_status":claim_status,
            "confidence_assessment":assessment,
            "semantic_entailment":"not_proven","confidence_calibration":"structural_only_not_semantic",
            "self_consistency_is_not_truth":True,
        }

    @staticmethod
    def apply_response_policy(answer:str,reflection:Mapping[str,Any]|None,
                              semantic_frame:Mapping[str,Any]|None=None,
                              intent:str="lookup")->tuple[str,str]:
        """Attach a visible status or abstain; safety refusals remain untouched."""
        original=str(answer or "").strip()
        if intent=="blocked":
            return original,"blocked"
        report=reflection if isinstance(reflection,Mapping) else {}
        assessment=report.get("confidence_assessment",{})
        assessment=assessment if isinstance(assessment,Mapping) else {}
        tier=str(assessment.get("tier") or "")
        semantic=semantic_frame if isinstance(semantic_frame,Mapping) else {}
        label=str(assessment.get("label") or "Chưa đủ bằng chứng")
        if tier=="insufficient_evidence":
            if (semantic.get("ambiguity_status")=="detected"
                    or semantic.get("reference_resolution")=="unresolved"):
                body="Mộc chưa xác định được đối tượng cần tra cứu. Bạn hãy nêu rõ nhan đề hoặc tác giả."
                note="Nhận định của Mộc: cần làm rõ đối tượng trước khi truy xuất và kết luận."
                action="ask_clarifying_question"
            else:
                body="Mộc chưa tìm thấy bản ghi phù hợp có thể dùng làm căn cứ; chưa đủ bằng chứng để kết luận và Mộc không suy đoán hoặc tự phục dựng phần văn bản thiếu."
                note=""
                action="abstain"
            return (body+"\n\n**Mức độ kiểm chứng: "+label+".**"+("\n"+note if note else "")),action
        if tier=="qualified_review":
            reasons=assessment.get("reason_codes",[])
            if "authorship_attribution_not_verified" in reasons:
                body="Nhận định của Mộc: trạng thái quy thuộc tác giả chưa được xác minh. Vì vậy Mộc chưa thể khẳng định tên tác giả; cần đối chiếu nguồn sơ cấp hoặc hồ sơ dị bản."
                return (
                    body+"\\n\\n**Mức độ kiểm chứng: "+label+".**",
                    "answer_with_caveat",
                )
            notes=[]
            if any(x in reasons for x in (
                "source_verification_incomplete","source_or_attribution_conflict",
                "authorship_attribution_not_verified",
            )):
                notes.append("quy thuộc tác giả hoặc trạng thái xác minh nguồn")
            if "content_completeness_not_confirmed" in reasons:
                notes.append("tình trạng toàn văn và dị bản")
            if any(x in reasons for x in ("some_factual_claims_unmapped","claim_support_coverage_incomplete")):
                notes.append("một số nhận định chưa có điểm tựa nguồn trực tiếp")
            suffix=("; cần đối chiếu "+", ".join(notes)) if notes else ""
            note="Nhận định của Mộc: bằng chứng hiện có còn giới hạn"+suffix+"; chưa nên xem mọi kết luận là chắc chắn."
            action="answer_with_caveat"
        elif tier=="verified_sources":
            note="Nhận định của Mộc: định danh và cấu trúc nguồn đã qua kiểm tra; điều này không tự chứng minh ngữ nghĩa của mọi diễn giải."
            action="answer_with_citations"
        else:
            return original,"not_assessed"
        prefix=(original+"\n\n") if original else ""
        return prefix+"**Mức độ kiểm chứng: "+label+".**\n"+note,action


class SelfModel:
    """Conservative operational capabilities and known limitations."""
    @staticmethod
    def describe()->dict[str,Any]:
        return {
            "version":"moc.self-model.v2",
            "identity":{"name":"Mộc","identity_id":"moc.single-childlike.v2","persona_count":1,
                "self_reference":"Mộc","user_reference":"Bạn",
                "traits":["hồn nhiên","tò mò","ham học","chân thành","tinh nghịch nhẹ","có trách nhiệm"],
                "task_adaptation":"change_focus_not_personality",
                "speech_development":{"stages":["babble","first_words","two_word_phrases","simple_sentences","natural_dialogue"],
                    "initial_stage":"babble","progression":"human_review_required",
                    "practice_modality":"text_only","babble_scope":"practice_only"}},
            "runtime":"Python standard library + SQLite/FTS5",
            "inference":"deterministic_rules_and_retrieval_no_llm",
            "modalities":{"supported":["text"],"not_implemented":["image","audio","video"]},
            "capabilities":["bounded_query_understanding","intent_specific_planning",
                "local_persistent_conversation_memory","lexical_and_verified_graph_retrieval",
                "source_provenance_and_rights_checks","bounded_gap_question_generation",
                "requested_facet_gap_detection_from_structured_evidence",
                "structural_self_evaluation","audited_feedback_for_retrieval_ranking",
                "controlled_vietnamese_response_composition","staged_vietnamese_speech_practice",
                "staged_educational_curriculum_retrieval_across_11_domains"],
            "limitations":["not_general_human_level_language_understanding_or_generation",
                "does_not_establish_semantic_entailment_or_external_truth_by_self_review",
                "cannot_claim_consciousness_emotion_or_subjective_experience",
                "cannot_perceive_images_audio_or_video_in_this_runtime",
                "speech_curriculum_is_text_practice_not_audio_or_phoneme_learning",
                "does_not_autonomously_browse_or_verify_external_sources"],
            "safety_invariants":["literary_and_educational_evidence_lanes_are_separate",
                "educational_curriculum_is_not_external_fact_verification",
                "curriculum_inventory_is_not_exhaustive_human_knowledge",
                "source_text_and_verified_graph_edges_are_read_only",
                "feedback_never_trains_weights_or_rewrites_source_data",
                "unknown_rights_are_not_promoted_to_public_domain"],
        }


class CognitiveCycle:
    """Inspectable trace of the active stages for one agent turn."""
    @staticmethod
    def trace(perception:Mapping[str,Any],semantic_frame:Mapping[str,Any],memory:Mapping[str,Any],
              plan:Mapping[str,Any],evidence_state:Mapping[str,Any],curiosity:Mapping[str,Any],
              reflection:Mapping[str,Any],answer:str)->dict[str,Any]:
        state=str(evidence_state.get("status") or "empty")
        decision=("abstain_due_to_missing_evidence" if state=="empty" else
                  "answer_with_ambiguity_and_limitations" if semantic_frame.get("ambiguity_status")=="detected" else
                  "compose_from_validated_evidence")
        return {
            "version":"moc.human-cognitive-cycle.v1",
            "loop":["perceive","understand","recall_context","question_from_curiosity","plan","reason_and_form_questions",
                    "retrieve","verify","express","reflect"],
            "stages":[
                {"name":"perception","status":"completed","modality":perception.get("modality","text")},
                {"name":"language_understanding","status":"completed","intent":semantic_frame.get("intent")},
                {"name":"memory","status":"completed","recent_turn_count":memory.get("recent_turn_count",0)},
                {"name":"planning","status":"completed","plan_version":plan.get("version")},
                {"name":"curiosity","status":"active" if curiosity.get("triggered") else "no_gap_detected"},
                {"name":"retrieval_and_verification","status":state},
                {"name":"expression","status":"completed" if str(answer or "").strip() else "empty"},
                {"name":"reflection","status":reflection.get("status","not_checked")},
            ],
            "decision":decision,"semantic_truth_established":False,
            "automatic_source_or_graph_mutation":False,
        }
