import sqlite3
import unittest

from moc.agent.retrieval import MocKnowledgeIndex, normalize_vi


class RetrievalTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("""CREATE TABLE knowledge(
            id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT,poem_number TEXT,
            body TEXT,text_status TEXT,source_url TEXT,source_edition TEXT,
            rights_note TEXT,raw_json TEXT NOT NULL)""")
        rows = [
            ("bai-tho-a", "Bài thơ A", "Nguyễn Trãi", "1", "Câu trăng sáng bên sông", "complete", "", "", "", "{}"),
            ("bai-tho-b", "Bài thơ B", "Nguyễn Trãi", "2", "Dòng sông và trăng", "complete", "", "", "", "{}"),
            ("truyen-c", "Truyện C", "Tác giả khác", "", "Một câu chuyện", "complete", "", "", "", "{}"),
        ]
        self.db.executemany("INSERT INTO knowledge VALUES(?,?,?,?,?,?,?,?,?,?)", rows)
        self.index = MocKnowledgeIndex(self.db)
        self.index.rebuild_fts_index()
        self.index.rebuild_relations_from_corpus()

    def tearDown(self):
        self.db.close()

    def test_normalize_vietnamese(self):
        self.assertEqual(normalize_vi("Đặng Thái Sơn"), "dang thai son")

    def test_exact_title_is_first(self):
        hits = self.index.search_bm25("Bài thơ A")
        self.assertTrue(hits)
        self.assertEqual(hits[0].record_id, "bai-tho-a")

    def test_python_fallback_returns_hits(self):
        self.index.fts5_enabled = False
        hits = self.index.search_bm25("trăng sáng")
        self.assertTrue(hits)
        self.assertEqual(hits[0].method, "python-bm25")

    def test_author_graph_has_bounded_paths(self):
        hits = self.index.expand_graph(["bai-tho-a"], max_hops=3)
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0].record_id, "bai-tho-b")
        self.assertEqual(hits[0].rel_path[0], ("bai-tho-a", "same_author", "bai-tho-b"))

    def test_exact_short_id_bypasses_tokenization(self):
        hits = self.index.search_bm25("bai-tho-a")
        self.assertEqual(hits[0].record_id, "bai-tho-a")
        self.assertEqual(hits[0].method, "exact-match")

    def test_graph_never_links_only_by_shared_terms(self):
        self.db.execute("UPDATE knowledge SET body='trăng sáng bên sông' WHERE id='truyen-c'")
        self.index.rebuild_relations_from_corpus()
        hits = self.index.expand_graph(["bai-tho-a"])
        self.assertNotIn("truyen-c", [hit.record_id for hit in hits])

    def test_seed_and_result_limits(self):
        seeds = ["bai-tho-a", "bai-tho-b"] * 10
        hits = self.index.expand_graph(seeds, max_seeds=1, max_related=1)
        self.assertLessEqual(len(hits), 1)


if __name__ == "__main__":
    unittest.main()
