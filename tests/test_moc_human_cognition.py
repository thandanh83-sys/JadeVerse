import sqlite3
import unittest
from moc.agent.human_cognition import (
    CognitiveCycle, ControlledLearner, CuriosityEngine, DiscourseManager,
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

if __name__=="__main__": unittest.main()
