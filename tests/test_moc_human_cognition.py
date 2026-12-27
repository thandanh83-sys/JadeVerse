import sqlite3
import unittest
from moc.agent.human_cognition import (
    AmbiguityDetector, CognitiveCycle, ControlledLearner, CuriosityEngine, DiscourseManager,
    MemoryModel, Metacognition, NaturalLanguageEngine, PerceptionEngine,
    SelfModel, SemanticUnderstanding,
)

class FakeStore:
    def __init__(self):
        self.db=sqlite3.connect(":memory:")
        self.db.row_factory=sqlite3.Row
        self.db.executescript("""
          CREATE TABLE feedback(rating TEXT);
          CREATE TABLE feedback_targets(record_id TEXT);
          INSERT INTO feedback(rating) VALUES('good'),('bad');
          INSERT INTO feedback_targets(record_id) VALUES('work-1');
        """)
    def recent_turns(self,limit=5):
        return [{"turn_id":7,"intent":"analysis","evidence_ids":["work-1"]}][:limit]
    def latest_context_entities(self,limit=5):
        return [{"id":"work-1","name":"Tác phẩm A","type":"work"}][:limit]
    def stats(self):
        return {"conversation_turns":7,"preferences":1}

class HumanCognitionTests(unittest.TestCase):
    def setUp(self): self.store=FakeStore()

    def test_self_model_declares_one_moc_identity(self):
        identity=SelfModel.describe()["identity"]
        self.assertEqual(identity["persona_count"],1)
        self.assertEqual(identity["self_reference"],"Mộc")
        self.assertEqual(identity["identity_id"],"moc.single-childlike.v2")
        speech=identity["speech_development"]
        self.assertEqual(speech["initial_stage"],"babble")
        self.assertEqual(speech["progression"],"human_review_required")
        self.assertEqual(speech["practice_modality"],"text_only")

    def test_perception_is_text_only_and_does_not_echo_query(self):
        report=PerceptionEngine.observe("Vì sao tác phẩm này có nhiều cách hiểu?")
        self.assertEqual(report["modality"],"text")
        self.assertIn("image",report["unsupported_modalities"])
        self.assertNotIn("query",report)
        self.assertTrue(report["discourse_cues"]["question_form"])

    def test_semantic_frame_resolves_follow_up_from_memory_context(self):
        frame=SemanticUnderstanding.interpret({
          "original_query":"Phân tích tác phẩm này","intent":"analyze",
          "subject_query":"Tác phẩm A","ambiguity_status":"clear","entities":[],
          "context_entities":[{"id":"work-1","name":"Tác phẩm A","type":"work"}],
        })
        self.assertEqual(frame["reference_resolution"],"resolved_from_conversation_memory")
        self.assertEqual(frame["speech_act"],"request_analysis")

    def test_memory_never_promotes_dialogue_to_literary_evidence(self):
        snapshot=MemoryModel.snapshot(self.store)
        self.assertEqual(snapshot["recent_turn_count"],1)
        self.assertTrue(snapshot["reference_context_available"])
        self.assertFalse(snapshot["memory_is_literary_evidence"])
        self.assertFalse(snapshot["answers_reused_as_facts"])

    def test_curiosity_generates_questions_from_missing_evidence(self):
        frame={"ambiguity_status":"detected","entities":[{"name":"Tác phẩm A"}]}
        result=CuriosityEngine.explore(frame,{"status":"empty"},[])
        self.assertTrue(result["triggered"])
        self.assertIn("subject_ambiguity",result["knowledge_gaps"])
        self.assertFalse(result["may_change_source_data"])
        self.assertTrue(result["research_questions"])

    def test_curiosity_detects_requested_structural_facets_missing_from_sources(self):
        result = CuriosityEngine.explore(
            {"requested_facets": ["author", "historical_context", "theme"]},
            {"status": "structurally_ready"},
            [{"id": "work-1", "body": "Nội dung văn bản."}],
        )
        self.assertEqual(result["version"], "moc.curiosity.v2")
        self.assertEqual(result["facet_assessment"]["author"]["status"], "missing_metadata")
        self.assertEqual(
            result["facet_assessment"]["historical_context"]["status"],
            "missing_metadata",
        )
        self.assertEqual(
            result["facet_assessment"]["theme"]["status"],
            "not_semantically_assessed",
        )
        self.assertIn("requested_facet_missing:author", result["knowledge_gaps"])
        self.assertIn("requested_facet_missing:historical_context", result["knowledge_gaps"])
        self.assertTrue(result["semantic_facets_are_not_auto_verified"])

    def test_curiosity_reads_explicit_source_metadata_without_inventing_semantics(self):
        result = CuriosityEngine.explore(
            {"requested_facets": ["author", "form", "text_status"]},
            {"status": "structurally_ready"},
            [{
                "id": "work-1", "body": "Toàn văn.",
                "raw_json": '{"authorName":"Nguyễn Trãi","verseForm":"lục bát","textStatus":"complete"}',
            }],
        )
        self.assertEqual(result["facet_assessment"]["author"]["status"], "observed")
        self.assertEqual(result["facet_assessment"]["form"]["status"], "observed")
        self.assertEqual(result["facet_assessment"]["text_status"]["status"], "observed")
        self.assertNotIn("requested_facet_missing:author", result["knowledge_gaps"])
        self.assertNotIn("requested_facet_missing:form", result["knowledge_gaps"])

    def test_curiosity_requires_two_distinct_records_for_comparison(self):
        one = CuriosityEngine.explore(
            {"requested_facets": ["comparison"]}, {"status": "ready"},
            [{"id": "record-a", "work_id": "work-1"}, {"id": "record-b", "work_id": "work-1"}],
        )
        self.assertEqual(
            one["facet_assessment"]["comparison"]["status"],
            "insufficient_subject_count",
        )
        two = CuriosityEngine.explore(
            {"requested_facets": ["comparison"]}, {"status": "ready"},
            [{"id": "record-a", "work_id": "work-1"}, {"id": "record-b", "work_id": "work-2"}],
        )
        self.assertEqual(
            two["facet_assessment"]["comparison"]["status"],
            "sufficient_subject_count",
        )

    def test_curiosity_does_not_treat_body_presence_as_complete_text_status(self):
        result = CuriosityEngine.explore(
            {"requested_facets": ["text_status", "author"]},
            {"status": "structurally_ready"},
            [{"id": "work-1", "body": "Có nội dung nhưng chưa có trạng thái toàn văn." ,
              "author": "unknown"}],
        )
        self.assertEqual(
            result["facet_assessment"]["text_status"]["status"],
            "status_unstated_body_present",
        )
        self.assertEqual(result["facet_assessment"]["author"]["status"], "missing_metadata")
        self.assertIn("requested_facet_missing:text_status", result["knowledge_gaps"])
        self.assertIn("requested_facet_missing:author", result["knowledge_gaps"])

    def test_metacognition_blocks_unknown_evidence_and_never_claims_truth(self):
        result=Metacognition.reflect("Answer",["missing"],[{"id":"work-1"}],
          {"status":"structurally_ready"},{"status":"valid"},
          {"status":"complete","unmapped_count":0},{"conflicts":[]})
        self.assertEqual(result["status"],"blocked")
        self.assertEqual(result["unmatched_evidence_ids"],["missing"])
        self.assertEqual(result["semantic_entailment"],"not_proven")

    def test_controlled_learning_is_audit_only(self):
        result=ControlledLearner.audit(self.store)
        self.assertEqual(result["feedback_counts"]["good"],1)
        self.assertEqual(result["feedback_counts"]["bad"],1)
        self.assertFalse(result["learning_changes_source_text"])
        self.assertFalse(result["automatic_rule_updates"])

    def test_discourse_manager_tracks_follow_up_without_reusing_facts(self):
        result=DiscourseManager.plan("analysis",
          {"reference_resolution":"resolved_from_conversation_memory"},
          {"reference_context_available":True},"detailed")
        self.assertEqual(result["continuity"],"follow_up")
        self.assertFalse(result["facts_from_dialogue_memory"])
        self.assertIn("interpretation",result["rhetorical_order"])

    def test_language_renderer_preserves_claims_and_normalizes_spacing(self):
        source="Mộc.\n\nCó bằng chứng.\n\n\nGiới hạn."
        self.assertEqual(NaturalLanguageEngine.render(source),"Mộc.\n\nCó bằng chứng.\n\nGiới hạn.")

    def test_self_model_declares_limits(self):
        model=SelfModel.describe()
        self.assertEqual(model["modalities"]["supported"],["text"])
        self.assertIn("does_not_establish_semantic_entailment_or_external_truth_by_self_review",model["limitations"])
        self.assertIn("source_text_and_verified_graph_edges_are_read_only",model["safety_invariants"])

    def test_cognitive_cycle_is_inspectable(self):
        report=CognitiveCycle.trace(
          {"modality":"text"},{"intent":"analysis","ambiguity_status":"clear"},
          {"recent_turn_count":1},{"version":"moc.cognitive-plan.v1"},
          {"status":"structurally_ready"},{"triggered":False},
          {"status":"structural_checks_passed"},"Answer")
        self.assertEqual(len(report["stages"]),8)
        self.assertIn("reflect",report["loop"])
        self.assertEqual(report["decision"],"compose_from_validated_evidence")

    def test_ambiguity_detector_requires_one_unique_context_candidate(self):
        unresolved=AmbiguityDetector.assess("Phân tích tác phẩm này")
        self.assertEqual(unresolved["status"],"detected")
        self.assertEqual(unresolved["reason"],"no_candidate")

        resolved=AmbiguityDetector.assess(
            "Phân tích tác phẩm này",context_entities=[
                {"id":"work-a","name":"Tác phẩm A","type":"work"}
            ]
        )
        self.assertEqual(resolved["status"],"clear")
        self.assertEqual(resolved["resolution_source"],"conversation_memory")
        recent_reference=AmbiguityDetector.assess(
            "Tiếp tục phân tích bài thơ vừa hỏi",
            context_entities=[{"id":"work-a","name":"Tác phẩm A","type":"work"}],
        )
        self.assertEqual(recent_reference["status"],"clear")

        ambiguous=AmbiguityDetector.assess(
            "Phân tích tác phẩm này",context_entities=[
                {"id":"work-a","name":"Tác phẩm A","type":"work"},
                {"id":"work-b","name":"Tác phẩm B","type":"work"},
            ]
        )
        self.assertEqual(ambiguous["status"],"detected")
        self.assertEqual(ambiguous["candidate_count"],2)

    def test_ambiguity_detector_never_downgrades_a_detected_input(self):
        result=AmbiguityDetector.assess(
            "Phân tích tác phẩm này",
            context_entities=[{"id":"work-a","name":"Tác phẩm A","type":"work"}],
            declared_status="detected",
        )
        self.assertEqual(result["status"],"detected")
        self.assertEqual(result["reason"],"preclassified_detected")

    def test_episodic_summary_contains_metadata_only(self):
        snapshot=MemoryModel.snapshot(self.store)
        summary=snapshot["episodic_summary"]
        self.assertEqual(summary["focus_entities"],["Tác phẩm A"])
        self.assertEqual(summary["recent_intents"],["analysis"])
        self.assertIn("Tác phẩm A",summary["summary_text"])
        self.assertEqual(summary["source"],"conversation_metadata_only")
        self.assertFalse(summary["eligible_as_literary_evidence"])

    def test_metacognition_assigns_verified_sources_only_after_all_structural_gates(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản đã xác minh.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","authorshipStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Một kết luận có căn cứ.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":1,"unmapped_claim_count":0,"claim_support_coverage":1.0},
            {"conflict_count":0,"conflicts":[]},
        )
        assessment=result["confidence_assessment"]
        self.assertEqual(assessment["tier"],"verified_sources")
        self.assertEqual(assessment["Q_verify"],1.0)
        self.assertEqual(assessment["C"],1.0)
        self.assertEqual(assessment["claim_support_coverage"],1.0)
        self.assertEqual(assessment["semantic_entailment"],"not_proven")

    def test_metacognition_qualifies_unverified_or_incomplete_sources(self):
        row={
            "id":"works/a.json#work-a","body":"Một phần văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"unverified","contentReferenceStatus":"incomplete","textStatus":"incomplete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Một kết luận cần đối chiếu.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":1,"unmapped_claim_count":0,"claim_support_coverage":1.0},
            {"conflict_count":0,"conflicts":[]},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"qualified_review")
        self.assertIn("source_verification_incomplete",result["confidence_assessment"]["reason_codes"])
        self.assertIn("content_completeness_not_confirmed",result["confidence_assessment"]["reason_codes"])

    def test_metacognition_abstains_on_ambiguous_subject(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Một kết luận.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":0,
             "mapped_factual_claim_count":0,"unmapped_claim_count":0,"claim_support_coverage":None},
            {"conflict_count":0,"conflicts":[]},
            {"ambiguity_status":"detected","reference_resolution":"unresolved"},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"insufficient_evidence")
        answer,action=Metacognition.apply_response_policy(
            "Draft",result,{"ambiguity_status":"detected","reference_resolution":"unresolved"},"analysis"
        )
        self.assertEqual(action,"ask_clarifying_question")
        self.assertIn("nêu rõ nhan đề hoặc tác giả",answer)

    def test_author_question_requires_explicit_authorship_verification(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản đã xác minh.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Nguồn ghi tác giả A.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":1,"unmapped_claim_count":0,"claim_support_coverage":1.0},
            {"conflict_count":0,"conflicts":[]},
            {"requested_facets":["author"],"ambiguity_status":"not_evaluated"},
        )
        assessment=result["confidence_assessment"]
        self.assertEqual(assessment["tier"],"qualified_review")
        self.assertEqual(assessment["unverified_authorship_record_count"],1)
        self.assertIn("authorship_attribution_not_verified",assessment["reason_codes"])

    def test_metacognition_abstains_when_factual_claims_have_no_source_support(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","authorshipStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete"}',
        }
        result=Metacognition.reflect(
            "Một kết luận không có nguồn.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":0,"unmapped_claim_count":1,"claim_support_coverage":0.0},
            {"conflict_count":0,"conflicts":[]},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"insufficient_evidence")
        answer,action=Metacognition.apply_response_policy("Kết luận nháp.",result,{}, "analysis")
        self.assertEqual(action,"abstain")
        self.assertNotIn("Kết luận nháp.",answer)

    def test_unverified_authorship_does_not_repeat_a_candidate_author_as_fact(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete"}',
        }
        result=Metacognition.reflect(
            "Bản ghi nêu Tác giả A.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":1,"unmapped_claim_count":0,"claim_support_coverage":1.0},
            {"conflict_count":0,"conflicts":[]},
            {"requested_facets":["author"]},
        )
        answer,action=Metacognition.apply_response_policy("Tác giả A.",result,{"requested_facets":["author"]},"lookup")
        self.assertEqual(action,"answer_with_caveat")
        self.assertNotIn("Tác giả A.",answer)
        self.assertIn("chưa được xác minh",answer)

    def test_degraded_evidence_qualifies_without_erasing_a_supported_answer(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Kết luận có nguồn.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"degraded","valid":True,"errors":[],"warnings":[{"code":"missing_provenance"}]},
            {"status":"valid","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":1,"unmapped_claim_count":0,"claim_support_coverage":1.0},
            {"conflict_count":0,"conflicts":[]},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"qualified_review")
        answer,action=Metacognition.apply_response_policy("Kết luận có nguồn.",result,{},"analysis")
        self.assertEqual(action,"answer_with_caveat")
        self.assertIn("Kết luận có nguồn.",answer)

    def test_partially_supported_claims_are_qualified_not_replaced_by_abstention(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Một số nhận định có nguồn.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"partial","valid":True,"errors":[],"factual_claim_count":2,
             "mapped_factual_claim_count":1,"unmapped_claim_count":1,"claim_support_coverage":0.5},
            {"conflict_count":0,"conflicts":[]},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"qualified_review")
        answer,action=Metacognition.apply_response_policy("Một số nhận định có nguồn.",result,{},"analysis")
        self.assertEqual(action,"answer_with_caveat")
        self.assertIn("Một số nhận định có nguồn.",answer)

    def test_all_unmapped_factual_claims_still_require_abstention(self):
        row={
            "id":"works/a.json#work-a","body":"Dòng văn bản.",
            "raw_json":'{"_moc_source_path":"works/a.json","_moc_source_id":"work-a","_moc_repo_path":"data/works/a.json","verificationStatus":"verified","contentReferenceStatus":"verified","textStatus":"complete","rightsStatus":"public_domain"}',
        }
        result=Metacognition.reflect(
            "Kết luận không có nguồn.",[row["id"]],[row],
            {"status":"structurally_ready"},
            {"status":"valid","valid":True,"errors":[]},
            {"status":"partial","valid":True,"errors":[],"factual_claim_count":1,
             "mapped_factual_claim_count":0,"unmapped_claim_count":1,"claim_support_coverage":0.0},
            {"conflict_count":0,"conflicts":[]},
        )
        self.assertEqual(result["confidence_assessment"]["tier"],"insufficient_evidence")
        answer,action=Metacognition.apply_response_policy("Kết luận không có nguồn.",result,{},"analysis")
        self.assertEqual(action,"abstain")
        self.assertNotIn("Kết luận không có nguồn.",answer)

if __name__=="__main__": unittest.main()
