import unittest
from moc.agent.data_quality_algorithms import (
    canonical_json, canonical_sha256, find_duplicate_digests,
    normalize_source_path, reconcile_counts, validate_record_schema,
)
from moc.agent.algorithm_catalog import CAPABILITIES, capability_catalog

class DataQualityTests(unittest.TestCase):
    def test_canonical_digest_is_order_independent(self):
        self.assertEqual(canonical_json({"b":2,"a":1}),canonical_json({"a":1,"b":2}))
        self.assertEqual(canonical_sha256({"b":2,"a":1}),canonical_sha256({"a":1,"b":2}))
    def test_path_normalization_and_traversal_rejection(self):
        self.assertEqual(normalize_source_path("data\\poems\\work.json"),"data/poems/work.json")
        with self.assertRaises(ValueError): normalize_source_path("../../outside.txt")
        with self.assertRaises(ValueError): normalize_source_path("/absolute/path")
    def test_duplicates_schema_and_count_reconciliation(self):
        duplicates=find_duplicate_digests([{"id":"a","content":"same"},{"id":"b","content":"same"}])
        self.assertEqual(len(duplicates),1)
        self.assertEqual(validate_record_schema({"id":"x"},required_fields=["id","title"])[0]["field"],"title")
        self.assertTrue(reconcile_counts(5,5)["matches"])
        self.assertFalse(reconcile_counts(5,4)["matches"])
    def test_catalog_is_unique_and_detached(self):
        ids=[item["id"] for item in CAPABILITIES]
        self.assertEqual(len(ids),len(set(ids)))
        catalog=capability_catalog()
        self.assertEqual(catalog["capability_count"],len(CAPABILITIES))
        catalog["capabilities"][0]["id"]="mutated"
        self.assertNotEqual(CAPABILITIES[0]["id"],"mutated")

if __name__=="__main__": unittest.main()
