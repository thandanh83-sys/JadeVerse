"""Regression tests for structural evidence provenance validation."""
import json, unittest
from moc.agent.evidence_validation import audit_claim_evidence_contract,audit_evidence_contract_v2,detect_source_conflicts

def record(path="van/tac-pham/van-ban/thi-ca/a.json",author="Tác giả A",body="Câu thơ nguyên văn"):
 return {"id":f"{path}#a","title":"Bài thơ A","author":author,"body":body,"poem_number":"","text_status":"complete","record_kind":"poem",
 "raw_json":json.dumps({"_moc_source_path":path,"_moc_source_id":"a","_moc_repo_path":"data/"+path,"_moc_identity_mode":"path_and_id",
 "contentReferenceStatus":"verified","authorshipStatus":"verified"},ensure_ascii=False)}
def contract(item):
 return {"version":"moc.evidence.v2","status":"available","selected_ids":[item["id"]],"items":[{"canonical_id":item["id"],"source_id":"a",
 "source_path":"van/tac-pham/van-ban/thi-ca/a.json","repository_path":"data/van/tac-pham/van-ban/thi-ca/a.json","identity_status":"verified",
 "evidence_lane":"literary_evidence","content_available":True,"content_verified":True,"content_reference_status":"verified","rights_status":"unknown"}]}
class EvidenceValidationTests(unittest.TestCase):
 def test_valid_v2_contract(self):
  x=record(); result=audit_evidence_contract_v2(contract(x),[x]); self.assertTrue(result["valid"],result); self.assertEqual(result["semantic_entailment"],"not_proven")
 def test_unknown_rights_cannot_be_inferred(self):
  x=record(); c=contract(x); c["items"][0]["rights_status"]="public_domain"; r=audit_evidence_contract_v2(c,[x]); self.assertFalse(r["valid"]); self.assertIn("rights_inference",{v["code"] for v in r["errors"]})
 def test_content_verification_needs_verified_reference(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["contentReferenceStatus"]="unverified"; x["raw_json"]=json.dumps(raw); r=audit_evidence_contract_v2(contract(x),[x]); self.assertFalse(r["valid"]); self.assertIn("content_verification_overclaim",{v["code"] for v in r["errors"]})
 def test_forged_body_span_is_rejected(self):
  x=record(); c={"version":"moc.claim-evidence.v1","claims":[{"claim_id":"line-1","status":"supported","supports":[{"record_id":x["id"],"source_path":"van/tac-pham/van-ban/thi-ca/a.json","fields":[],"support_kind":"exact_source","body_span":{"start_char":0,"end_char":5,"text":"giả mạo"}}]}]}; r=audit_claim_evidence_contract(c,[x]); self.assertFalse(r["valid"]); self.assertIn("invalid_body_span",{v["code"] for v in r["errors"]})
 def test_declared_rights_status_cannot_be_overridden(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["rightsStatus"]="restricted"; x["raw_json"]=json.dumps(raw)
  c=contract(x); c["items"][0]["rights_status"]="public_domain"
  r=audit_evidence_contract_v2(c,[x]); self.assertFalse(r["valid"])
  self.assertIn("rights_status_mismatch",{v["code"] for v in r["errors"]})
 def test_content_availability_cannot_be_overclaimed(self):
  x=record(body=""); c=contract(x); c["items"][0]["content_verified"]=False
  r=audit_evidence_contract_v2(c,[x]); self.assertFalse(r["valid"])
  self.assertIn("content_availability_overclaim",{v["code"] for v in r["errors"]})
 def test_content_reference_status_must_match_source(self):
  x=record(); c=contract(x); c["items"][0]["content_reference_status"]="unverified"
  r=audit_evidence_contract_v2(c,[x]); self.assertFalse(r["valid"])
  self.assertIn("content_reference_mismatch",{v["code"] for v in r["errors"]})
 def test_malformed_body_span_is_rejected_without_exception(self):
  x=record(); c={"version":"moc.claim-evidence.v1","claims":[{"claim_id":"line-1","status":"supported","supports":[
   {"record_id":x["id"],"source_path":"van/tac-pham/van-ban/thi-ca/a.json","fields":[],"support_kind":"exact_source","body_span":"not-an-object"}
  ]}]}
  r=audit_claim_evidence_contract(c,[x]); self.assertFalse(r["valid"])
  self.assertIn("invalid_body_span",{v["code"] for v in r["errors"]})
 def test_boolean_body_span_indexes_are_rejected(self):
  x=record(); c={"version":"moc.claim-evidence.v1","claims":[{"claim_id":"line-1","status":"supported","supports":[
   {"record_id":x["id"],"source_path":"van/tac-pham/van-ban/thi-ca/a.json","fields":[],"support_kind":"exact_source","body_span":{"start_char":False,"end_char":5,"text":"Câu t"}}
  ]}]}
  r=audit_claim_evidence_contract(c,[x]); self.assertFalse(r["valid"])
  self.assertIn("invalid_body_span",{v["code"] for v in r["errors"]})
 def test_exact_span_is_valid_but_not_semantic_proof(self):
  x=record(); b=x["body"]; c={"version":"moc.claim-evidence.v1","claims":[{"claim_id":"line-1","status":"supported","supports":[{"record_id":x["id"],"source_path":"van/tac-pham/van-ban/thi-ca/a.json","fields":[],"support_kind":"exact_source","body_span":{"start_char":0,"end_char":len(b),"text":b}}]}]}; r=audit_claim_evidence_contract(c,[x]); self.assertTrue(r["valid"],r); self.assertEqual(r["semantic_entailment"],"not_proven")
 def test_author_disagreement_is_flagged_not_resolved(self):
  a=record(author="Tác giả A"); b=record(path="van/tac-pham/danh-gia/a.json",author="Tác giả B")
  for item in (a,b):
   raw=json.loads(item["raw_json"]); raw["canonicalWorkId"]="work-a"; item["raw_json"]=json.dumps(raw,ensure_ascii=False)
  r=detect_source_conflicts([a,b]); self.assertEqual(r["status"],"review_required"); self.assertEqual(r["conflicts"][0]["resolution"],"unresolved_requires_review")
 def test_record_rights_note_is_recognized_as_declared_metadata(self):
  x=record(); x["rights_note"]="Declared by source"; c=contract(x); c["items"][0]["rights_status"]="declared"
  r=audit_evidence_contract_v2(c,[x]); self.assertTrue(r["valid"],r)
 def test_disputed_marker_without_canonical_work_id_is_not_labelled_as_work_id(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["authorshipStatus"]="disputed"; x["raw_json"]=json.dumps(raw)
  result=detect_source_conflicts([x]); conflict=result["conflicts"][0]
  self.assertIsNone(conflict["work_id"]); self.assertEqual(conflict["record_id"],x["id"])
  self.assertEqual(conflict["grouping_basis"],"source_record_only")
 def test_verified_reference_status_does_not_contradict_disputed_authorship(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["authorshipStatus"]="disputed"; raw["referenceStatus"]="verified"; x["raw_json"]=json.dumps(raw)
  result=detect_source_conflicts([x]); conflict=result["conflicts"][0]; source=conflict["sources"][0]
  self.assertEqual(conflict["kind"],"disputed_attribution_marker")
  self.assertEqual(source["authorship_status"],"disputed")
  self.assertEqual(source["reference_status"],"verified")
  self.assertNotIn("status",source)
 def test_disputed_reference_status_is_separate_from_authorship(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["referenceStatus"]="disputed"; raw["authorshipStatus"]="verified"; x["raw_json"]=json.dumps(raw)
  result=detect_source_conflicts([x]); conflict=result["conflicts"][0]
  self.assertEqual(conflict["kind"],"disputed_reference_marker")
  self.assertEqual(conflict["sources"][0]["reference_status"],"disputed")
 def test_attributed_status_is_not_automatically_a_dispute(self):
  x=record(); raw=json.loads(x["raw_json"]); raw["attributionStatus"]="attributed_to"; x["raw_json"]=json.dumps(raw)
  r=detect_source_conflicts([x]); self.assertEqual(r["status"],"no_conflict_detected")
 def test_reused_local_source_ids_do_not_merge_unrelated_works(self):
  a=record(path="van/tac-pham/van-ban/a.json",author="Tác giả A")
  b=record(path="van/tac-pham/van-ban/b.json",author="Tác giả B")
  r=detect_source_conflicts([a,b]); self.assertEqual(r["status"],"no_conflict_detected")
 def test_claim_validation_reports_factual_coverage_counts(self):
  item=record()
  contract={
   "version":"moc.claim-evidence.v1",
   "claims":[
    {"claim_id":"c1","status":"supported","supports":[{
     "record_id":item["id"],"source_path":"van/tac-pham/van-ban/thi-ca/a.json",
     "fields":["title"],"support_kind":"exact_source",
    }]},
    {"claim_id":"c2","status":"unmapped","supports":[]},
    {"claim_id":"c3","status":"non_factual","supports":[]},
   ],
  }
  result=audit_claim_evidence_contract(contract,[item])
  self.assertTrue(result["valid"],result["errors"])
  self.assertEqual(result["supported_claim_count"],1)
  self.assertEqual(result["unmapped_claim_count"],1)
  self.assertEqual(result["non_factual_claim_count"],1)
  self.assertEqual(result["factual_claim_count"],2)
  self.assertEqual(result["mapped_factual_claim_count"],1)
  self.assertEqual(result["claim_support_coverage"],0.5)

if __name__=="__main__": unittest.main()
