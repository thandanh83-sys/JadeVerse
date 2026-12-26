"""Inspectable cognitive functions for Mộc's deterministic local runtime.

This module models bounded cognitive operations, not consciousness. It never
creates literary evidence, mutates source text, or approves Graph relationships.
"""
from __future__ import annotations
import hashlib
import re
import sqlite3
import unicodedata
from typing import Any, Mapping, Sequence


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


class SemanticUnderstanding:
    """Bounded semantic frame derived from the canonical input contract."""
    FACETS={
        "author":("tac gia","quy thuoc"),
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
        ref=bool(re.search(r"\b(tac pham nay|bai tho nay|van ban nay|tac pham do|bai tho do|no|ong ay|ba ay)\b",q))
        ambiguity=str(s.get("ambiguity_status") or "not_evaluated")
        resolution=("resolved_from_conversation_memory" if ref and context and ambiguity!="detected"
                    else "unresolved" if ref else "not_applicable")
        intent=str(s.get("intent") or "search")
        speech={"analyze":"request_analysis","analysis":"request_analysis","summary":"request_summary",
                "compare":"request_comparison","comparison":"request_comparison","list":"request_list",
                "search":"request_lookup","lookup":"request_lookup"}.get(intent,"request_lookup")
        return {
            "version":"moc.semantic-frame.v1","speech_act":speech,"intent":intent,
            "subject":str(s.get("subject_query") or s.get("retrieval_query") or "").strip(),
            "ambiguity_status":ambiguity,"entities":clean,"entity_count":len(clean),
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
        return {
            "version":"moc.memory-context.v1","storage":"local_sqlite_persistent",
            "recent_turn_count":len(turns),
            "recent_intents":[str(x.get("intent") or "") for x in turns],
            "active_entities":entities,"reference_context_available":bool(entities),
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
    """Create at most five research questions from gaps in observed evidence."""
    @staticmethod
    def explore(semantic_frame:Mapping[str,Any]|None,evidence_state:Mapping[str,Any]|None,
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
        items=conflicts.get("conflicts")
        conflict_count=len(items) if isinstance(items,list) else int(conflicts.get("conflict_count",0) or 0)
        if conflict_count:
            questions.append("Có dấu hiệu xung đột quy thuộc; cần người duyệt đối chiếu nguồn độc lập.")
            gaps.append("source_conflict_requires_human_review")
        return {"version":"moc.curiosity.v1","triggered":bool(gaps),
                "knowledge_gaps":list(dict.fromkeys(gaps)),
                "research_questions":list(dict.fromkeys(questions))[:5],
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
    """Check structural support; semantic truth remains unproven."""
    @staticmethod
    def reflect(answer:str,evidence_ids:Sequence[str],records:Sequence[Mapping[str,Any]],
                evidence_state:Mapping[str,Any]|None,evidence_validation:Mapping[str,Any]|None,
                claim_validation:Mapping[str,Any]|None,source_conflicts:Mapping[str,Any]|None)->dict[str,Any]:
        allowed={str(r.get("id")) for r in records if isinstance(r,Mapping) and r.get("id")}
        selected=[str(x) for x in evidence_ids]; unknown=[x for x in selected if x not in allowed]
        ev=evidence_validation if isinstance(evidence_validation,Mapping) else {}
        claims=claim_validation if isinstance(claim_validation,Mapping) else {}
        state=evidence_state if isinstance(evidence_state,Mapping) else {}
        conflicts=source_conflicts if isinstance(source_conflicts,Mapping) else {}
        items=conflicts.get("conflicts")
        conflict_count=len(items) if isinstance(items,list) else int(conflicts.get("conflict_count",0) or 0)
        unmapped=int(claims.get("unmapped_count",0) or 0)
        if unknown or ev.get("status")=="invalid": status="blocked"
        elif not selected or state.get("status")=="empty": status="abstain"
        elif conflict_count: status="human_review_required"
        elif unmapped or claims.get("status")=="partial": status="partial_review"
        else: status="structural_checks_passed"
        return {
            "version":"moc.metacognition.v1","status":status,
            "answer_present":bool(str(answer or "").strip()),"selected_evidence_count":len(selected),
            "unmatched_evidence_ids":unknown,"unmapped_claim_count":unmapped,
            "source_conflict_count":conflict_count,
            "evidence_contract_status":ev.get("status","not_checked"),
            "claim_contract_status":claims.get("status","not_checked"),
            "semantic_entailment":"not_proven","confidence_calibration":"structural_only_not_semantic",
            "self_consistency_is_not_truth":True,
        }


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
                "structural_self_evaluation","audited_feedback_for_retrieval_ranking",
                "controlled_vietnamese_response_composition","staged_vietnamese_speech_practice"],
            "limitations":["not_general_human_level_language_understanding_or_generation",
                "does_not_establish_semantic_entailment_or_external_truth_by_self_review",
                "cannot_claim_consciousness_emotion_or_subjective_experience",
                "cannot_perceive_images_audio_or_video_in_this_runtime",
                "speech_curriculum_is_text_practice_not_audio_or_phoneme_learning",
                "does_not_autonomously_browse_or_verify_external_sources"],
            "safety_invariants":["literary_evidence_lane_only_for_public_answers",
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
