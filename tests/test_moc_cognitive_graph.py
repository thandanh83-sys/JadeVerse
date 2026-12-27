"""Tests for Mộc's universal provenance-aware cognitive graph."""
import hashlib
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
        return [
            {"id": "lesson-2", "title": "Ghép âm tiết",
             "stage": "stage-1", "area": "language",
             "prerequisite_ids": ["lesson-1"],
             "concepts": ["Ghép âm tiết"]},
            {"id": "lesson-1", "title": "Âm tiết đầu tiên",
             "stage": "stage-1", "area": "language",
             "concepts": ["Mẫu âm tiết", "Nhận diện ký tự"],
             "learning_outcomes": ["Nhận biết mẫu lặp"],
             "example": "a – ba – ma",
             "practice": "Nhóm chuỗi theo mẫu"},
        ]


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
        self.assertIn("concept", report["nodes_by_type"])
        self.assertIn("learning_outcome", report["nodes_by_type"])
        self.assertIn("example", report["nodes_by_type"])
        self.assertIn("learning_activity", report["nodes_by_type"])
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
        self.assertIn("unit_covers_concept", relations)
        self.assertIn("unit_declares_outcome", relations)
        prerequisite = self.db.execute(
            "SELECT src_id,dst_id,verification_status FROM moc_cognitive_edges "
            "WHERE relation='prerequisite_of'"
        ).fetchone()
        self.assertEqual(prerequisite["src_id"], "curriculum:preschool:unit:lesson-1")
        self.assertEqual(prerequisite["dst_id"], "curriculum:preschool:unit:lesson-2")
        self.assertEqual(prerequisite["verification_status"], "verified")
        self.assertFalse(report["store_v12_modified"])

    def test_typed_graph_record_is_bridged_by_exact_canonical_id(self):
        self.db.executescript("""
            CREATE TABLE graph_nodes(node_id TEXT,node_type TEXT,display_name TEXT);
            CREATE TABLE graph_edges(
                src_type TEXT,src_id TEXT,dst_type TEXT,dst_id TEXT,
                rel_type TEXT,verified INTEGER,evidence_note TEXT);
            INSERT INTO graph_nodes VALUES('work-1','record','Tác phẩm thử');
            INSERT INTO graph_nodes VALUES('author-1','author','Tác giả thử');
            INSERT INTO graph_edges VALUES('record','work-1','author','author-1','written_by',1,'source-backed');
        """)
        self.graph.rebuild()
        edge = self.db.execute(
            "SELECT verification_status FROM moc_cognitive_edges "
            "WHERE src_id='literary:record:work-1' "
            "AND dst_id='typed:record:work-1' AND relation='typed_graph_projection'"
        ).fetchone()
        self.assertIsNotNone(edge)
        self.assertEqual(edge["verification_status"], "verified")
        copied = self.db.execute(
            "SELECT verification_status FROM moc_cognitive_edges "
            "WHERE relation='literary_written_by'"
        ).fetchone()
        self.assertEqual(copied["verification_status"], "verified")

    def test_unverified_authorship_edge_is_not_traversed_by_default(self):
        self.graph.rebuild()
        default = self.graph.retrieve_subgraph("Tác giả thử", domains=["literature"])
        expanded = self.graph.retrieve_subgraph(
            "Tác giả thử", domains=["literature"], include_unverified=True)
        default_relations = {e["relation"] for e in default["edges"]}
        expanded_relations = {e["relation"] for e in expanded["edges"]}
        self.assertNotIn("authored_by", default_relations)
        self.assertIn("authored_by", expanded_relations)

    def test_store_snapshot_detects_canonical_knowledge_changes(self):
        report = self.graph.rebuild()
        self.assertEqual(report["store_record_count"], 1)
        self.assertTrue(self.graph.is_store_snapshot_current())
        self.db.execute(
            "UPDATE knowledge SET body=? WHERE id=?",
            ("Nội dung đã thay đổi", "work-1"),
        )
        self.db.commit()
        self.assertFalse(self.graph.is_store_snapshot_current())
        rebuilt = self.graph.rebuild()
        self.assertTrue(rebuilt["store_v12_modified"] is False)
        self.assertTrue(self.graph.is_store_snapshot_current())
        self.db.executescript("""
            CREATE TABLE graph_nodes(node_id TEXT,node_type TEXT,display_name TEXT);
            CREATE TABLE graph_edges(
                src_type TEXT,src_id TEXT,dst_type TEXT,dst_id TEXT,
                rel_type TEXT,verified INTEGER,evidence_note TEXT);
            INSERT INTO graph_nodes VALUES('work-1','record','Tác phẩm thử');
        """)
        self.db.commit()
        self.assertFalse(self.graph.is_store_snapshot_current())
        self.graph.rebuild()
        self.assertTrue(self.graph.is_store_snapshot_current())

    def test_exact_store_seed_expansion_is_verified_and_domain_scoped(self):
        self.graph.rebuild()
        extra_nodes = [
            ("literary:author:verified", "author", "Tác giả đã xác minh", "literature"),
            ("literary:concept:unverified", "concept", "Khái niệm chưa xác minh", "literature"),
            ("system:internal", "system_file", "Tệp nội bộ", "internal_system"),
        ]
        self.db.executemany(
            """INSERT INTO moc_cognitive_nodes
               (node_id,node_type,label,domain,stage,epistemic_status,
                content_json,provenance_json,source_sha256)
               VALUES(?,?,?,?,?,?,?,?,?)""",
            [
                (node_id, node_type, label, domain, None, "unknown",
                 "{}", '{"source":"test_fixture"}', "")
                for node_id, node_type, label, domain in extra_nodes
            ],
        )
        edges = [
            ("literary:record:work-1", "literary:author:verified",
             "authored_by", "verified", "verified-edge"),
            ("literary:author:verified", "literary:concept:unverified",
             "related_to", "unverified", "unverified-edge"),
            ("literary:record:work-1", "system:internal",
             "references_internal", "verified", "cross-domain-edge"),
        ]
        self.db.executemany(
            """INSERT INTO moc_cognitive_edges
               (src_id,dst_id,relation,verification_status,provenance_json,source_key)
               VALUES(?,?,?,?,?,?)""",
            [
                (src, dst, relation, status,
                 '{"source":"test_fixture"}', source_key)
                for src, dst, relation, status, source_key in edges
            ],
        )
        self.db.commit()

        result = self.graph.expand_from_seed_ids(
            ["literary:record:work-1", "literary:record:missing"],
            max_hops=2, domains=["literature"],
        )
        node_ids = {item["node_id"] for item in result["nodes"]}
        self.assertEqual(result["status"], "matched")
        self.assertEqual(result["seeds"], ["literary:record:work-1"])
        self.assertEqual(result["missing_seed_ids"], ["literary:record:missing"])
        self.assertIn("literary:author:verified", node_ids)
        self.assertNotIn("literary:concept:unverified", node_ids)
        self.assertNotIn("system:internal", node_ids)
        self.assertEqual(
            {edge["verification_status"] for edge in result["edges"]},
            {"verified"},
        )
        self.assertEqual(result["ranking_authority"], "store_v1.2")

        expanded = self.graph.expand_from_seed_ids(
            ["literary:record:work-1"], max_hops=2,
            include_unverified=True, domains=["literature"],
        )
        expanded_ids = {item["node_id"] for item in expanded["nodes"]}
        self.assertIn("literary:concept:unverified", expanded_ids)

    def test_episodic_memory_keeps_only_feature_metadata_and_hash_chain(self):
        self.db.execute("""CREATE TABLE moc_life_events(
            event_id INTEGER PRIMARY KEY,event_type TEXT,payload_json TEXT,
            previous_hash TEXT,event_hash TEXT,created_at TEXT)""")
        payload = json.dumps({
            "turn_id": 7, "query_sha256": "digest-only", "intent": "lookup",
            "decision": "evidence_bounded", "raw_dialogue_stored": False,
            "literary_evidence": False, "query_text": "must not be stored",
        }, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        created_at = "2026-12-27T00:00:00Z"
        event_body = json.dumps({
            "event_type": "turn_metadata", "payload_json": payload,
            "previous_hash": "MOC-DEVELOPMENTAL-GENESIS", "created_at": created_at,
        }, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        event_hash = hashlib.sha256(event_body.encode("utf-8")).hexdigest()
        self.db.execute("INSERT INTO moc_life_events VALUES(?,?,?,?,?,?)", (
            1, "turn_metadata", payload, "MOC-DEVELOPMENTAL-GENESIS",
            event_hash, created_at,
        ))
        self.db.commit()
        report = self.graph.rebuild()
        self.assertEqual(report["episodic_events"], 1)
        row = self.db.execute(
            "SELECT content_json,epistemic_status FROM moc_cognitive_nodes "
            "WHERE node_id='memory:episode:1'"
        ).fetchone()
        self.assertEqual(row["epistemic_status"], "recorded")
        self.assertIn("digest-only", row["content_json"])
        self.assertNotIn("must not be stored", row["content_json"])
        self.assertEqual(self.graph.sync_latest_episode()["event_integrity_valid"], True)

    def test_query_empty_and_export(self):
        self.graph.rebuild(CurriculumFixture())
        self.assertEqual(self.graph.retrieve_subgraph("   ")["status"], "empty_query")
        summary = self.graph.summary()
        self.assertGreater(summary["node_count"], 0)
        self.assertGreater(summary["edge_count"], 0)


if __name__ == "__main__":
    unittest.main()
