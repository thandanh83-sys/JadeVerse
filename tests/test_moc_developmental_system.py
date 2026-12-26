import sqlite3, unittest
from moc.agent.developmental_system import DevelopmentalSystem
class DevelopmentalSystemTests(unittest.TestCase):
 def setUp(self):
  self.db=sqlite3.connect(":memory:"); self.db.row_factory=sqlite3.Row; self.s=DevelopmentalSystem(self.db)
 def tearDown(self): self.db.close()
 def test_autobiography_stores_digest_not_raw_dialogue(self):
  self.s.record_turn("câu hỏi bí mật","analysis","answer",["poem-1"],4)
  p=self.db.execute("SELECT payload_json FROM moc_life_events").fetchone()[0]
  self.assertNotIn("câu hỏi bí mật",p); self.assertFalse(self.s.audit()["privacy"]["conversation_is_literary_evidence"])
 def test_personality_requires_explicit_allowed_values(self):
  profile=self.s.set_personality({"detail":"detailed"},reviewer="mentor")
  self.assertEqual(profile["detail"],"detailed")
  self.assertEqual(profile["persona_count"],1)
  self.assertEqual(profile["self_reference"],"Mộc")
  self.assertEqual(profile["identity_id"],"moc.single-childlike.v2")
  with self.assertRaisesRegex(ValueError,"MOC_PERSONALITY_VALUE_INVALID"): self.s.set_personality({"caution":"reckless"},reviewer="mentor")
 def test_legacy_or_corrupted_profile_cannot_create_another_persona(self):
  self.db.execute("UPDATE moc_personality_profile SET profile_json=? WHERE profile_id=1",('{"version":"moc.personality.v1","self_reference":"Tôi","persona_count":7,"voice":"calm"}',))
  profile=self.s.personality()
  self.assertEqual(profile["self_reference"],"Mộc")
  self.assertEqual(profile["persona_count"],1)
  self.assertEqual(profile["voice"],"natural")
 def test_research_is_proposal_only(self):
  p=self.s.research_plan({"knowledge_gaps":["missing_source"],"research_questions":["Find source"]},["poem-1"])
  self.assertEqual(p["status"],"proposed"); self.assertFalse(p["autonomous_web_search"]); self.assertEqual(p["tasks"][0]["status"],"proposed")
 def test_learning_requires_review_and_never_executes_code(self):
  p=self.s.propose_learning("Improve source checks","A gap was found in source checking.",["tests/test_moc_developmental_system.py"],"Revert the commit if regression tests fail.")
  r=self.s.review_learning(p["proposal_id"],"approve",reviewer="mentor",note="Reviewed the scope and rollback plan.")
  self.assertEqual(r["status"],"approved"); self.assertTrue(r["approval_executes_no_code"])
 def test_cognitive_cycle_persists_only_bounded_features(self):
  result=self.s.record_cognitive_cycle({"intent_pattern":"analysis","evidence_state":"empty","entity_types":["work"],"requested_facet_count":1,"prediction_error_codes":["analysis_requested_but_no_source_body"]},"seek_more_evidence",3)
  row=self.db.execute("SELECT payload_json FROM moc_life_events WHERE event_type='cognitive_cycle'").fetchone()
  self.assertNotIn("raw user phrase",row[0]); self.assertFalse(result["raw_dialogue_stored"])
  report=self.s.audit()["cognitive_experience"]
  self.assertEqual(report["recorded_cycles"],1)
  self.assertEqual(report["prediction_error_counts"]["analysis_requested_but_no_source_body"],1)
 def test_proposal_cannot_be_reviewed_twice(self):
  p=self.s.propose_learning("Improve source checks","A gap was found in source checking.",["tests/test_moc_developmental_system.py"],"Revert the commit if regression tests fail.")
  self.s.review_learning(p["proposal_id"],"reject",reviewer="mentor",note="Insufficient regression coverage.")
  with self.assertRaisesRegex(ValueError,"MOC_LEARNING_PROPOSAL_ALREADY_REVIEWED"): self.s.review_learning(p["proposal_id"],"approve",reviewer="mentor",note="Attempt second review.")
if __name__=="__main__": unittest.main()
