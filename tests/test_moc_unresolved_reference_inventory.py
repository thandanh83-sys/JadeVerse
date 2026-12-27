import json
import unittest
from collections import Counter
from pathlib import Path


class UnresolvedReferenceInventoryTests(unittest.TestCase):
    def test_system_map_keeps_unverified_references_explicit(self):
        root=Path(__file__).resolve().parents[1]
        payload=json.loads((root/"data/manifests/system-map.json").read_text(encoding="utf-8"))
        unresolved=payload["unresolvedReferences"]
        self.assertEqual(len(unresolved),97)
        types=Counter(item.get("type") for item in unresolved)
        self.assertEqual(types,{
            "blocked-work-reference":3,
            "non-verified-author-attribution":94,
        })
        blocked=[item for item in unresolved if item.get("type")=="blocked-work-reference"]
        self.assertTrue(all("category-id-conflict" in item.get("issues",[]) for item in blocked))
        authors=[item for item in unresolved if item.get("type")=="non-verified-author-attribution"]
        states=Counter(item.get("status") for item in authors)
        self.assertEqual(states,{
            "missing-or-invalid":67,
            "anonymous":20,
            "disputed":3,
            "co-authored":3,
            "unverified":1,
        })
        self.assertTrue(all(
            "authorshipStatus" in item.get("resolution","") for item in authors
        ))


if __name__=="__main__":
    unittest.main()
