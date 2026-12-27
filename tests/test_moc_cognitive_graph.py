"""Tests for Mộc's universal provenance-aware cognitive graph."""
import json
import sqlite3
import unittest

from moc.agent.cognitive_graph import MocCognitiveGraph


class CurriculumFixture:
    def preschool_stages(self):
        return [{"id": "stage-1", "name": "Bập bẹ"}]

    def preschool_areas(self):
        return [{"id": "language", "name": "Ngôn ngữ"}]

    def preschool_lessons(self):
        return [{"id": "lesson-1", "title": "Âm tiết đầu tiên",
                 "stage": "stage-1", "area": "language"}]


class MocCognitiveGraphTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("""CREATE TABLE knowledge(
            id TEXT PRIMARY KEY,title TEXT,author TEXT,body TEXT,raw_json TEXT,
            status TEXT,completeness TEXT,record_kind TEXT,sha256 TEXT)""")
        self.db.execute(
            "INSERT INTO knowledge VALUES(?,?,?,?,?,?,?,?,?)",
            ("work-1", "Tác phẩm thử", "Tác giả thử", "Nội dung", "{}",
             "verified", "complete", "literary_work", "abc"),
        )
        self.db.commit()
        self.graph = MocCognitiveGraph(self.db)

    def tearDown(self):
        self.db.close()

    def test_rebuild_imports_curriculum_and_literary_lane(self):
        report = self.graph.rebuild(CurriculumFixture())
        self.assertGreaterEqual(report["node_count"], 6)
        self.assertIn("learning_unit", report["nodes_by_type"])
        self.assertIn("literary_record", report["nodes_by_type"])
        unit = self.db.execute(
            "SELECT node_id,epistemic_status,provenance_json FROM moc_cognitive_nodes "
            "WHERE node_id='curriculum:preschool:unit:lesson-1'"
        ).fetchone()
        self.assertEqual(unit["epistemic_status"], "verified")
        self.assertIn("preschool_lessons", unit["provenance_json"])
        relations = {r["relation"] for r in self.db.execute(
            "SELECT relation FROM moc_cognitive_edges")}
        self.assertIn("stage_contains_unit", relations)
        self.assertIn("domain_contains_unit", relations)
        self.assertFalse(report["store_v12_modified"])

    def test_unverified_authorship_edge_is_not_traversed_by_default(self):
        self.graph.rebuild()
        default = self.graph.retrieve_subgraph("Tác giả thử", domains=["literature"])
        expanded = self.graph.retrieve_subgraph(
            "Tác giả thử", domains=["literature"], include_unverified=True)
        default_relations = {e["relation"] for e in default["edges"]}
        expanded_relations = {e["relation"] for e in expanded["edges"]}
        self.assertNotIn("authored_by", default_relations)
        self.assertIn("authored_by", expanded_relations)

    def test_query_empty_and_export(self):
        self.graph.rebuild(CurriculumFixture())
        self.assertEqual(self.graph.retrieve_subgraph("   ")["status"], "empty_query")
        summary = self.graph.summary()
        self.assertGreater(summary["node_count"], 0)
        self.assertGreater(summary["edge_count"], 0)


if __name__ == "__main__":
    unittest.main()
