"""Tests for deterministic Mộc cognitive graph reasoning."""
import json
import sqlite3
import unittest

from moc.agent.cognitive_reasoning import MocCognitiveReasoner


class MocCognitiveReasonerTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE moc_cognitive_nodes(
              node_id TEXT PRIMARY KEY,node_type TEXT,label TEXT,domain TEXT,
              stage TEXT,epistemic_status TEXT,content_json TEXT,
              provenance_json TEXT,source_sha256 TEXT);
            CREATE TABLE moc_cognitive_edges(
              edge_id INTEGER PRIMARY KEY,src_id TEXT,dst_id TEXT,relation TEXT,
              verification_status TEXT,provenance_json TEXT,source_key TEXT);
        """)
        for node_id in ("a", "b", "c", "d"):
            self.db.execute(
                "INSERT INTO moc_cognitive_nodes VALUES(?,?,?,?,?,?,?,?,?)",
                (node_id, "concept", node_id.upper(), "math", None, "catalogued",
                 "{}", json.dumps({"source": "fixture"}), ""),
            )
        rows = [
            ("a", "b", "prerequisite_of", "verified", '{"source":"fixture"}', "ab"),
            ("b", "c", "prerequisite_of", "verified", '{"source":"fixture"}', "bc"),
            ("a", "c", "supports", "unverified", '{"source":"fixture"}', "ac"),
            ("c", "d", "contradicts", "unverified", '{"source":"fixture"}', "cd"),
        ]
        self.db.executemany(
            "INSERT INTO moc_cognitive_edges(src_id,dst_id,relation,verification_status,provenance_json,source_key) VALUES(?,?,?,?,?,?)",
            rows,
        )
        self.db.commit()
        self.reasoner = MocCognitiveReasoner(self.db)

    def tearDown(self):
        self.db.close()

    def test_path_traversal_is_directed_and_verified_by_default(self):
        result = self.reasoner.trace_paths("a", "c")
        self.assertEqual(result["status"], "matched")
        self.assertEqual(result["paths"][0]["node_ids"], ["a", "b", "c"])
        blocked = self.reasoner.trace_paths("c", "a")
        self.assertEqual(blocked["status"], "no_path")
        expanded = self.reasoner.trace_paths("a", "c", include_unverified=True)
        self.assertEqual(len(expanded["paths"]), 2)

    def test_prerequisite_order_uses_only_explicit_verified_edges(self):
        result = self.reasoner.prerequisite_plan("c")
        self.assertEqual(result["status"], "matched")
        self.assertEqual(result["ordered_ids"], ["a", "b", "c"])
        self.assertEqual(result["relation_contract"].split(":")[0], "prerequisite_of")

    def test_conflicts_are_reported_not_inferred(self):
        result = self.reasoner.contradictions()
        self.assertEqual(result["count"], 1)
        self.assertEqual(result["conflicts"][0]["verification_status"], "unverified")
        verified_only = self.reasoner.contradictions(include_unverified=False)
        self.assertEqual(verified_only["count"], 0)

    def test_audit_reports_missing_provenance_and_orphans(self):
        self.db.execute(
            "INSERT INTO moc_cognitive_edges(src_id,dst_id,relation,verification_status,provenance_json,source_key) VALUES(?,?,?,?,?,?)",
            ("missing", "a", "broken", "unknown", "{}", "orphan"),
        )
        self.db.commit()
        result = self.reasoner.audit()
        self.assertEqual(result["status"], "review_required")
        self.assertEqual(result["orphan_edges"], 1)
        self.assertEqual(result["edges_without_provenance"], 1)
        self.assertEqual(result["invalid_edge_status"], 1)


if __name__ == "__main__":
    unittest.main()
