import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import MocLocalAgent
from moc.agent.tool_gateway import ToolGateway


class FakeStore:
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute(
            "CREATE TABLE knowledge (id TEXT PRIMARY KEY,title TEXT,author TEXT,"
            "body TEXT,text_status TEXT,raw_json TEXT,record_kind TEXT)"
        )


class FakeAgent:
    def __init__(self):
        self.store = FakeStore()
        self.search_calls = []

    def unified_search(self, query):
        self.search_calls.append(query)
        valid = {
            "id": "van/tac-pham/van-ban/thi-ca/a.json#a",
            "title": "Bài A",
            "author": "Tác giả A",
            "body": "Toàn văn A",
            "raw_json": json.dumps({
                "_moc_source_id": "a",
                "_moc_source_path": "van/tac-pham/van-ban/thi-ca/a.json",
                "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/a.json",
            }, ensure_ascii=False),
        }
        invalid = {
            "id": "van/tac-pham/van-ban/thi-ca/b.json#wrong",
            "title": "Bài B",
            "author": "Tác giả B",
            "raw_json": json.dumps({
                "_moc_source_id": "b",
                "_moc_source_path": "van/tac-pham/van-ban/thi-ca/b.json",
                "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/b.json",
            }, ensure_ascii=False),
        }
        return {
            "literary_evidence": [
                {"record": valid, "score": 4.2, "tier": 1},
                {"record": invalid, "score": 3.8, "tier": 2},
            ],
            "internal_files": [{"path": "README.md", "content": "not literary"}],
        }


class ToolGatewayTests(unittest.TestCase):
    def setUp(self):
        self.agent = FakeAgent()
        self.gateway = ToolGateway(self.agent)

    def tearDown(self):
        self.agent.store.db.close()

    def test_registry_exposes_only_two_local_read_tools(self):
        names = {item["name"] for item in self.gateway.list_tools()}
        self.assertEqual(names, {"search_literary_corpus", "read_literary_record"})
        self.assertTrue(all(item["impact"] == "read" for item in self.gateway.list_tools()))

    def test_search_returns_only_records_with_verified_id_path_identity(self):
        result = self.gateway.invoke(
            "search_literary_corpus", {"query": "Bài A", "limit": 4}
        )
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["data"]["count"], 1)
        item = result["data"]["results"][0]
        self.assertEqual(item["source_id"], "a")
        self.assertEqual(item["source_path"], "van/tac-pham/van-ban/thi-ca/a.json")
        self.assertEqual(item["repo_path"], "data/van/tac-pham/van-ban/thi-ca/a.json")
        self.assertEqual(self.agent.search_calls, ["Bài A"])
        self.assertNotIn("internal_files", result["data"])

    def test_search_rejects_empty_long_and_extra_arguments(self):
        self.assertEqual(
            self.gateway.invoke("search_literary_corpus", {"query": " "})["error"]["code"],
            "invalid_query",
        )
        self.assertEqual(
            self.gateway.invoke(
                "search_literary_corpus", {"query": "x" * 501}
            )["error"]["code"],
            "invalid_query",
        )
        self.assertEqual(
            self.gateway.invoke(
                "search_literary_corpus", {"query": "Bài A", "unexpected": True}
            )["error"]["code"],
            "invalid_arguments",
        )

    def test_read_requires_exact_source_id_and_path_pair(self):
        raw = {
            "_moc_source_id": "a",
            "_moc_source_path": "van/tac-pham/van-ban/thi-ca/a.json",
            "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/a.json",
            "authorshipStatus": "traditional_attribution",
            "_moc_content_sha256": "abc123",
        }
        self.agent.store.db.execute(
            "INSERT INTO knowledge VALUES(?,?,?,?,?,?,?)",
            (
                "van/tac-pham/van-ban/thi-ca/a.json#a",
                "Bài A", "Tác giả A (tác phẩm được gán)", "Toàn văn A",
                "complete", json.dumps(raw, ensure_ascii=False), "poem",
            ),
        )
        self.agent.store.db.commit()
        result = self.gateway.invoke(
            "read_literary_record",
            {
                "source_id": "a",
                "source_path": "van/tac-pham/van-ban/thi-ca/a.json",
            },
        )
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["data"]["id"], "van/tac-pham/van-ban/thi-ca/a.json#a")
        self.assertEqual(result["data"]["author"], "Tác giả A (tác phẩm được gán)")
        self.assertEqual(result["data"]["attribution_status"], "traditional_attribution")
        self.assertEqual(result["data"]["content_sha256"], "abc123")

    def test_read_rejects_mismatched_identity_and_path_traversal(self):
        mismatch = self.gateway.invoke(
            "read_literary_record",
            {"source_id": "wrong", "source_path": "van/tac-pham/van-ban/thi-ca/a.json"},
        )
        self.assertEqual(mismatch["error"]["code"], "record_not_found")
        traversal = self.gateway.invoke(
            "read_literary_record",
            {"source_id": "a", "source_path": "../outside/file.json"},
        )
        self.assertEqual(traversal["error"]["code"], "invalid_source_identity")

    def test_local_agent_routes_its_retrieval_through_the_gateway(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data_root = root / "data"
            source = data_root / "van" / "tac-pham" / "van-ban" / "thi-ca" / "bai-a.json"
            source.parent.mkdir(parents=True)
            source.write_text(json.dumps({
                "id": "bai-a",
                "title": "Bài A",
                "author": "Tác giả A",
                "body": "Toàn văn Bài A.",
                "textStatus": "complete",
            }, ensure_ascii=False), encoding="utf-8")
            agent = MocLocalAgent(db_path=root / "agent.sqlite3")
            try:
                stats = agent.ingest_all(data_root)
                self.assertEqual(stats["records_in_store"], 1)
                result = agent.ask("Bài A")
                self.assertTrue(result.evidence_ids)
                self.assertEqual(
                    result.evidence_sources[0]["source_id"], "bai-a"
                )
                self.assertEqual(
                    result.reasoning_trace["retrieval"]["literary_matches"][0]["source_path"],
                    "van/tac-pham/van-ban/thi-ca/bai-a.json",
                )
                retrieval_step = next(
                    step for step in result.reasoning_trace["steps"]
                    if step.get("stage") == "unified_retrieval"
                )
                self.assertEqual(
                    retrieval_step["gateway"],
                    "search_literary_corpus",
                )
            finally:
                agent.close()

    def test_unknown_and_write_tools_are_denied(self):
        self.assertEqual(
            self.gateway.invoke("shell", {"command": "echo hi"})["error"]["code"],
            "unknown_tool",
        )
        self.assertEqual(
            self.gateway.invoke(
                "read_literary_record",
                {"source_id": "a", "source_path": "van/a.json"},
                impact="write",
            )["error"]["code"],
            "tool_not_authorized",
        )


if __name__ == "__main__":
    unittest.main()
