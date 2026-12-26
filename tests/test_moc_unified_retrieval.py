import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import LocalStore
from moc.agent.unified_retrieval import normalize_path, path_parts, UnifiedRetrieval


class UnifiedRetrievalTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE knowledge(
                id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT,poem_number TEXT,
                body TEXT,text_status TEXT,source_url TEXT,source_edition TEXT,
                rights_note TEXT,raw_json TEXT NOT NULL,record_kind TEXT NOT NULL DEFAULT 'literary_work',
                aliases TEXT
            );
            CREATE TABLE internal_files(
                path TEXT PRIMARY KEY,extension TEXT NOT NULL,content TEXT NOT NULL,
                content_sha256 TEXT NOT NULL,byte_size INTEGER NOT NULL,
                redactions INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE turns(
                id INTEGER PRIMARY KEY,query TEXT,answer TEXT,intent TEXT,created_at TEXT
            );
        """)
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "work-a", "Bài thơ A", "Nguyễn Trãi", "Trăng sáng bên sông",
            "complete", json.dumps({
                "_moc_source_path": "data/van/tac-pham/danh-gia/thi-ca/work-a.json",
                "contentFile": "van/tac-pham/van-ban/thi-ca/work-a.json",
                "metadataFile": "van/tac-pham/danh-gia/thi-ca/work-a.json",
                "aliases": ["Ức Trai thi tập"]
            }, ensure_ascii=False)
        ))
        self.db.execute("""
            INSERT INTO internal_files(path,extension,content,content_sha256,byte_size,redactions)
            VALUES(?,?,?,?,?,?)
        """, ("moc/agent/local_agent.py", ".py", "class MocLocalAgent: retrieval pipeline", "abc", 40, 0))
        self.db.execute("INSERT INTO turns VALUES(1,?,?,?,?)", (
            "Bài thơ A", "Đã tra cứu tác phẩm A", "lookup", "2026-12-25"
        ))
        self.db.commit()

    def tearDown(self):
        self.db.close()

    def test_path_normalization_and_parts(self):
        self.assertEqual(normalize_path(r".\\DATA\\Van///File.JSON"), "data/van/file.json")
        self.assertEqual(path_parts("src/main.py")[1:], ("main.py", ".py", "src"))

    def test_exact_official_path_maps_to_literary_anchor(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        engine = UnifiedRetrieval(self.db, FakeIndex())
        result = engine.retrieve("data/van/tac-pham/danh-gia/thi-ca/work-a.json")
        self.assertEqual(result["literary_evidence"][0]["canonical_id"], "work-a")
        self.assertEqual(result["literary_evidence"][0]["tier"], 1)
        self.assertEqual(result["literary_evidence"][0]["score"], 5.0)
        self.assertEqual(result["literary_evidence"][0]["match_type"], "exact_path")

    def test_internal_files_never_enter_literary_evidence(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("moc/agent/local_agent.py")
        self.assertEqual(result["literary_evidence"], [])
        self.assertEqual(result["internal_references"][0]["canonical_id"], "moc/agent/local_agent.py")
        self.assertEqual(result["internal_references"][0]["match_type"], "exact_path")

    def test_filename_and_alias_branches(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        engine = UnifiedRetrieval(self.db, FakeIndex())
        filename = engine.retrieve("local_agent.py")
        self.assertEqual(filename["internal_references"][0]["match_type"], "exact_filename")
        alias = engine.retrieve("Ức Trai thi tập")
        self.assertEqual(alias["literary_evidence"][0]["match_type"], "exact_alias")

    def test_dedup_key_includes_source_store_and_provenance(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("Bài thơ A")
        keys = [(x["source_store"], x["canonical_id"]) for lane in
                ("literary_evidence", "internal_references", "conversation_context")
                for x in result[lane]]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertTrue(result["conversation_context"])
        self.assertIn("conversation_context", result["conversation_context"][0]["provenance"])

    def test_public_agent_api_returns_three_separate_evidence_lanes(self):
        from moc.agent.local_agent import MocLocalAgent
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            corpus = root / "corpus.jsonl"
            corpus.write_text(json.dumps({
                "id": "integration-work", "title": "Bài thơ tích hợp",
                "author": "Tác giả A", "text": ["Trăng sáng bên sông"],
                "textStatus": "complete",
                "sourcePath": "data/van/tac-pham/danh-gia/thi-ca/integration-work.json"
            }, ensure_ascii=False), encoding="utf-8")
            agent = MocLocalAgent(root / "agent.sqlite3")
            try:
                agent.ingest(corpus)
                agent.store.db.execute("""
                    INSERT INTO internal_files(path,extension,content,content_sha256,byte_size,redactions)
                    VALUES(?,?,?,?,?,?)
                """, ("moc/agent/local_agent.py", ".py", "class MocLocalAgent", "digest", 20, 0))
                agent.store.db.commit()
                result = agent.unified_search("Bài thơ tích hợp")
                self.assertEqual(result["literary_evidence"][0]["canonical_id"], "integration-work")
                self.assertNotIn("moc/agent/local_agent.py", [
                    item["canonical_id"] for item in result["literary_evidence"]
                ])
                exact_path = agent.unified_search(
                    "data/van/tac-pham/danh-gia/thi-ca/integration-work.json"
                )
                self.assertEqual(exact_path["literary_evidence"][0]["match_type"], "exact_path")
                exact_internal = agent.unified_search("moc/agent/local_agent.py")
                self.assertEqual(exact_internal["internal_references"][0]["match_type"], "exact_path")
                self.assertEqual(exact_internal["literary_evidence"], [])
                self.assertIsInstance(result["internal_references"], list)
                self.assertIsInstance(result["conversation_context"], list)
            finally:
                agent.close()


if __name__ == "__main__":
    unittest.main()
