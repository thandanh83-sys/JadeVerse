"""Shared JS/Python moc.input.v2 contract regression fixture."""
import json,unittest
from pathlib import Path
from moc.agent.local_agent import IntentEngine
FIXTURE=Path(__file__).parent/"fixtures"/"moc-input-contract-parity.json"
class InputContractParityTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls): cls.data=json.loads(FIXTURE.read_text(encoding="utf-8"))
 def test_fixture_is_not_misrepresented_as_reviewed(self): self.assertEqual(self.data["review_status"],"regression_only_not_independently_human_reviewed")
 def test_python_matches_shared_golden_fields(self):
  for case in self.data["scenarios"]:
   with self.subTest(case=case["id"]):
    c=IntentEngine.prepare(case["query"],options=case.get("options") or {})["request_contract"]
    for f in self.data["shared_fields"]: self.assertEqual(c.get(f),case["expected"].get(f),f"{case['id']}: {f}")
    if "exclude_ids" in case["expected"]:
     self.assertEqual(c["exclude_ids"],case["expected"]["exclude_ids"]); self.assertEqual(c["context_entities"],case["expected"]["context_entities"])
    self.assertEqual(c["version"],"moc.input.v2"); self.assertIsInstance(c["entities"],list); self.assertIsInstance(c["query_variants"],list)
if __name__=="__main__": unittest.main()
