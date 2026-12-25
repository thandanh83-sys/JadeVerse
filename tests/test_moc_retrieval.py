import json
import math
import sqlite3
import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import MocLocalAgent
from moc.agent.retrieval import MocKnowledgeIndex, normalize_vi


class RetrievalTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.corpus = self.root / "sample.jsonl"
        corpus_rows = [
            {"id": "bai-tho-a", "title": "Bài thơ A", "author": "Nguyễn Trãi",
             "number": "1", "text": ["Câu trăng sáng bên sông"],
             "textStatus": "complete"},
            {"id": "bai-tho-b", "title": "Dòng thơ B", "author": "Nguyễn Trãi",
             "number": "2", "text": ["Dòng sông và trăng"],
             "textStatus": "incomplete_transcription_source_gap"},
        ]
        self.corpus.write_text(
            "\n".join(json.dumps(row, ensure_ascii=False) for row in corpus_rows) + "\n",
            encoding="utf-8",
        )
        self.agent = MocLocalAgent(self.root / "agent.sqlite3")
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("""CREATE TABLE knowledge(
            id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT,poem_number TEXT,
            body TEXT,text_status TEXT,source_url TEXT,source_edition TEXT,
            rights_note TEXT,raw_json TEXT NOT NULL)""")
        rows = [
            ("bai-tho-a", "Bài thơ A", "Nguyễn Trãi", "1",
             "Câu trăng sáng bên sông", "complete", "", "", "",
             json.dumps({"authorId":"nguyen-trai","referenceStatus":"verified",
                         "contentReferenceStatus":"complete"})),
            ("bai-tho-b", "Dòng thơ B", "Nguyễn Trãi", "2",
             "Dòng sông và trăng", "incomplete", "", "", "",
             json.dumps({"authorId":"nguyen-trai","referenceStatus":"verified",
                         "contentReferenceStatus":"incomplete"})),
            ("truyen-c", "Truyện C", "Tác giả khác", "",
             "Một câu chuyện", "complete", "", "", "", "{}"),
        ]
        self.db.executemany("INSERT INTO knowledge VALUES(?,?,?,?,?,?,?,?,?,?)", rows)
        self.index = MocKnowledgeIndex(self.db)
        self.index.rebuild_fts_index()
        self.index.rebuild_relations_from_corpus()

    def tearDown(self):
        self.db.close()
        self.agent.close()
        self.temp.cleanup()

    def test_normalize_vietnamese(self):
        self.assertEqual(normalize_vi("Đặng Thái Sơn"), "dang thai son")

    def test_exact_title_and_id_scores_are_5(self):
        from moc.agent.store import exact_match_score
        row = self.db.execute("SELECT * FROM knowledge WHERE id='bai-tho-a'").fetchone()
        self.assertEqual(exact_match_score("Bài thơ A", row), 5.0)
        self.assertEqual(exact_match_score("bai-tho-a", row), 5.0)
        hits = self.index.search_bm25("bai-tho-a")
        self.assertEqual(hits[0].record_id, "bai-tho-a")
        self.assertEqual(hits[0].method, "exact-match")

    def test_partial_title_score_is_2(self):
        from moc.agent.store import exact_match_score
        row = self.db.execute("SELECT * FROM knowledge WHERE id='bai-tho-a'").fetchone()
        self.assertEqual(exact_match_score("thơ A", row), 2.0)

    def test_bm25_mml_saturates_each_field_independently(self):
        from moc.agent.store import bm25_mml_scores, inverse_document_frequency
        rows = [
            {"id":"a","title":"poem poem poem","author":"poem","body":"poem","raw_json":"{}"},
            {"id":"b","title":"other","author":"","body":"poem poem poem","raw_json":"{}"},
        ]
        scores = bm25_mml_scores(rows, "poem")
        idf = inverse_document_frequency(2, 2)
        title_km = 1.5 * (1.0 - 0.75 + 0.75 * (3 / 2))
        author_km = 1.5 * (1.0 - 0.75 + 0.75 * (1 / 1))
        body_km = 1.5 * (1.0 - 0.75 + 0.75 * (1 / 2))
        expected = idf * (
            3.0 * (2.5 * 3 / (title_km + 3))
            + 2.0 * (2.5 * 1 / (author_km + 1))
            + 1.0 * (2.5 * 1 / (body_km + 1))
        )
        self.assertAlmostEqual(scores["a"], expected, places=8)
        self.assertNotAlmostEqual(scores["a"], scores["b"], places=8)

    def test_fts5_and_python_fallback_have_identical_scores(self):
        fts_hits = self.index.search_bm25("trăng sáng")
        self.index.fts5_enabled = False
        fallback_hits = self.index.search_bm25("trăng sáng")
        self.assertEqual(
            [(hit.record_id, hit.score) for hit in fts_hits],
            [(hit.record_id, hit.score) for hit in fallback_hits],
        )

    def test_python_fallback_returns_bm25_mml_hits(self):
        self.index.fts5_enabled = False
        hits = self.index.search_bm25("trăng sáng")
        self.assertTrue(hits)
        self.assertEqual(hits[0].method, "bm25-mml")

    def test_bilingual_vocabulary_and_bigram_expansion(self):
        from moc.agent.language import expand_en_vi, query_features
        expanded = expand_en_vi(["author", "poem", "incomplete", "complete",
                                 "genre", "edition", "status"])
        for word in ("tac", "gia", "tho", "khuyet", "cau", "day", "du",
                     "the", "loai", "phien", "ban", "trang", "thai"):
            self.assertIn(word, expanded)
        tokens, bigrams, original = query_features("author poem")
        self.assertIn("gia", tokens)
        self.assertEqual(bigrams, [("author", "poem")])
        self.assertEqual(original, ["author", "poem"])

    def test_levenshtein_runs_only_as_fallback_and_is_a_suggestion(self):
        from moc.agent.store import exact_match_score, fuzzy_metadata_similarity
        row = self.db.execute("SELECT * FROM knowledge WHERE id='bai-tho-a'").fetchone()
        self.assertEqual(exact_match_score("Nguyenn Traii", row), 0.0)
        self.assertGreaterEqual(fuzzy_metadata_similarity("Nguyenn Traii", row), 0.80)
        hits = self.index.search_bm25("Nguyenn Traii")
        self.assertTrue(hits)
        self.assertEqual(hits[0].method, "fuzzy-suggestion")
        self.assertEqual(hits[0].record_id, "bai-tho-a")

    def test_metadata_jaccard_excludes_body(self):
        from moc.agent.store import metadata_jaccard
        row = {"id":"x","title":"Moon alpha","author":"Writer X",
               "body":"river river river","raw_json":"{}"}
        self.assertEqual(metadata_jaccard(["river"], row), 0.0)
        self.assertGreater(metadata_jaccard(["moon"], row), 0.0)

    def test_author_graph_uses_typed_author_node_and_two_hops(self):
        hits = self.index.expand_graph(
            ["bai-tho-a"], max_hops=2,
            allowed_rel_types={"written_by", "author_of"},
        )
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0].record_id, "bai-tho-b")
        self.assertEqual(hits[0].hop, 2)
        self.assertAlmostEqual(hits[0].score, 0.7, places=6)
        node = self.db.execute(
            "SELECT node_type FROM graph_nodes WHERE node_id='author:nguyen-trai'"
        ).fetchone()
        self.assertEqual(node["node_type"], "author")

    def test_shared_terms_uses_title_and_aliases_not_author_or_body(self):
        self.db.execute("UPDATE knowledge SET title='Bài thơ C' WHERE id='truyen-c'")
        self.index.rebuild_relations_from_corpus()
        edge = self.db.execute(
            "SELECT rel_type,weight,evidence_note,verified FROM graph_edges "
            "WHERE src_id='bai-tho-a' AND dst_id='truyen-c' AND rel_type='shared_terms'"
        ).fetchone()
        self.assertIsNotNone(edge)
        self.assertEqual(edge["verified"], 1)
        self.assertGreaterEqual(edge["weight"], 0.12)
        self.assertIn("title+aliases lexical overlap only", edge["evidence_note"].lower())

    def test_shared_terms_does_not_create_same_author_or_body_clique(self):
        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        conn.execute("""CREATE TABLE knowledge(
            id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT,body TEXT,raw_json TEXT)""")
        conn.executemany("INSERT INTO knowledge VALUES(?,?,?,?,?)", [
            ("a","Moon alpha","Same Author","shared body tokens","{}"),
            ("b","River beta","Same Author","shared body tokens","{}"),
        ])
        index = MocKnowledgeIndex(conn)
        index.rebuild_relations_from_corpus()
        count = conn.execute(
            "SELECT COUNT(*) FROM graph_edges WHERE rel_type='shared_terms'"
        ).fetchone()[0]
        self.assertEqual(count, 0)
        conn.close()

    def test_graph_top3_sum_aggregates_distinct_verified_paths(self):
        self.db.execute(
            "INSERT INTO knowledge VALUES(?,?,?,?,?,?,?,?,?,?)",
            ("bai-tho-c","Bài thơ C","Tác giả C","","","complete","","","","{}"),
        )
        self.db.execute(
            "INSERT INTO graph_nodes(node_id,node_type,display_name) VALUES(?,?,?)",
            ("bai-tho-c","record","Bài thơ C"),
        )
        for seed, weight in [
            ("bai-tho-a", 0.2), ("bai-tho-b", 0.3), ("truyen-c", 0.4),
        ]:
            self.db.execute(
                "INSERT OR REPLACE INTO graph_edges(src_id,rel_type,dst_id,weight,evidence_note,verified) "
                "VALUES(?,?,?,?,?,?)",
                (seed, "shared_terms", "bai-tho-c", weight, "verified lexical edge", 1),
            )
        hits = self.index.expand_graph(
            ["bai-tho-a","bai-tho-b","truyen-c"], max_hops=1,
            allowed_rel_types={"shared_terms"},
        )
        target = next(hit for hit in hits if hit.record_id == "bai-tho-c")
        self.assertAlmostEqual(target.score, 0.9, places=8)

    def test_graph_ignores_unverified_edges_and_shortest_path_is_bounded(self):
        self.db.execute(
            "INSERT OR REPLACE INTO graph_edges(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("bai-tho-a", "shared_terms", "truyen-c", 1.0, "unverified edge", 0),
        )
        self.assertEqual(
            self.index.expand_graph(["bai-tho-a"], allowed_rel_types={"shared_terms"}),
            [],
        )
        self.assertIsNone(
            self.index.find_shortest_path("bai-tho-a", "truyen-c", max_hops=3)
        )
        self.db.execute(
            "UPDATE graph_edges SET verified=1 WHERE src_id=? AND dst_id=?",
            ("bai-tho-a", "truyen-c"),
        )
        self.assertEqual(
            self.index.find_shortest_path("bai-tho-a", "truyen-c", max_hops=3),
            [("bai-tho-a", "shared_terms", "truyen-c")],
        )
        self.assertEqual(
            self.index.graph_no_path_message(),
            "chưa tìm thấy quan hệ được kiểm chứng",
        )

    def test_graph_two_hop_decay_is_point_seven(self):
        self.db.execute(
            "INSERT OR REPLACE INTO graph_edges(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("bai-tho-a", "variant_of", "truyen-c", 1.0, "verified fixture", 1),
        )
        self.db.execute(
            "INSERT OR REPLACE INTO graph_edges(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("truyen-c", "next_poem", "bai-tho-b", 1.0, "verified fixture", 1),
        )
        hits = self.index.expand_graph(
            ["bai-tho-a"], max_hops=2,
            allowed_rel_types={"variant_of", "next_poem"},
        )
        two_hop = next(hit for hit in hits if hit.record_id == "bai-tho-b")
        self.assertEqual(two_hop.hop, 2)
        self.assertAlmostEqual(two_hop.score, 0.7, places=6)

    def test_v11_minmax_softmax_and_half_life(self):
        from moc.agent.store import normalize_minmax, softmax_evidence_budget, stable_softmax, time_decay
        self.assertEqual(normalize_minmax([4,4,4]), [1.0,1.0,1.0])
        self.assertEqual(normalize_minmax([0,0,0]), [0.0,0.0,0.0])
        self.assertEqual(normalize_minmax([1,2,3]), [0.0,0.5,1.0])
        scores = [2.0, 1.0, 0.0]
        probs = stable_softmax(scores)
        self.assertAlmostEqual(sum(probs), 1.0, places=12)
        self.assertEqual(
            softmax_evidence_budget(scores, 100),
            [max(1, math.floor(100 * probability)) for probability in probs],
        )
        self.assertAlmostEqual(time_decay(30,30), 0.5, places=12)

    def test_source_verification_and_text_completeness_are_distinct(self):
        from moc.agent.store import verification_quality, completeness_quality
        verified = {"raw_json":json.dumps({"referenceStatus":"verified",
                                           "contentReferenceStatus":"complete"})}
        disputed = {"raw_json":json.dumps({"referenceStatus":"verified",
                                           "recordStatus":"disputed",
                                           "contentReferenceStatus":"incomplete"})}
        unknown = {"raw_json":"{}"}
        self.assertEqual(verification_quality(verified), 1.0)
        self.assertEqual(completeness_quality(verified), 1.0)
        self.assertEqual(verification_quality(disputed), 0.3)
        self.assertEqual(completeness_quality(disputed), 0.3)
        self.assertEqual(verification_quality(unknown), 0.6)
        self.assertEqual(completeness_quality(unknown), 0.1)

    def test_v11_rank_formula_exact_anchor_and_tanh_feedback(self):
        from moc.agent.store import rank_candidates, feedback_tanh
        rows = [
            {"id":"exact","title":"Bài thơ A","author":"","body":"",
             "raw_json":json.dumps({"referenceStatus":"disputed",
                                    "contentReferenceStatus":"unknown",
                                    "sourceQuality":0.8})},
            {"id":"other","title":"Bài thơ B","author":"","body":"",
             "raw_json":json.dumps({"referenceStatus":"verified",
                                    "contentReferenceStatus":"complete"})},
        ]
        base = rank_candidates(
            rows, {"exact":5.0}, {"other":4.0}, {"other":0.7},
            {"exact":(0,0),"other":(0,0)},
        )
        voted = rank_candidates(
            rows, {"exact":5.0}, {"other":4.0}, {"other":0.7},
            {"exact":(2,0),"other":(0,0)},
        )
        self.assertEqual(base["exact"]["total"], 5.0)
        self.assertAlmostEqual(
            voted["exact"]["total"] - base["exact"]["total"],
            feedback_tanh(2, 0), places=10,
        )
        self.assertEqual(base["exact"]["verification_quality"], 0.3)
        self.assertEqual(base["exact"]["completeness"], 0.1)
        no_evidence = rank_candidates(
            rows, {}, {}, {}, {"exact":(20,0),"other":(0,0)}
        )
        self.assertEqual(no_evidence["exact"]["total"], 0.0)
        self.assertEqual(no_evidence["exact"]["feedback"], 0.0)

    def test_feedback_changes_ranking_without_mutating_corpus(self):
        self.agent.ingest(self.corpus)
        self.agent.store.hybrid_search("trăng sáng")
        baseline = self.agent.store.last_ranking_breakdown["bai-tho-a"]["total"]
        first = self.agent.ask("Bài thơ A")
        before = self.agent.store.db.execute(
            "SELECT raw_json FROM knowledge WHERE id='bai-tho-a'").fetchone()[0]
        self.agent.feedback(first.turn_id, "bad", "Không đúng mục tiêu")
        self.agent.store.hybrid_search("trăng sáng")
        after = self.agent.store.db.execute(
            "SELECT raw_json FROM knowledge WHERE id='bai-tho-a'").fetchone()[0]
        changed = self.agent.store.last_ranking_breakdown["bai-tho-a"]["total"]
        self.assertEqual(before, after)
        self.assertLess(changed, baseline)
        self.assertLessEqual(abs(self.agent.store.last_ranking_breakdown[
            "bai-tho-a"]["feedback"]), 3.0)

    def test_feedback_is_unique_per_turn_and_record(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.agent.feedback(result.turn_id, "good")
        self.agent.feedback(result.turn_id, "good")
        rows = self.agent.store.db.execute(
            "SELECT COUNT(*) FROM feedback_targets WHERE turn_id=? AND record_id='bai-tho-a'",
            (result.turn_id,),
        ).fetchone()[0]
        self.assertEqual(rows, 1)
        self.assertEqual(self.agent.store._feedback_counts("bai-tho-a"), (1, 0))
        self.agent.feedback(result.turn_id, "bad")
        self.assertEqual(self.agent.store._feedback_counts("bai-tho-a"), (0, 1))

    def test_feedback_time_rollback_restores_previous_vote(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.agent.feedback(result.turn_id, "good", "initial positive vote")
        self.agent.feedback(result.turn_id, "bad", "later correction")
        audit = self.agent.store.db.execute(
            "SELECT id FROM feedback ORDER BY id"
        ).fetchall()
        self.agent.store.db.execute(
            "UPDATE feedback SET created_at='2026-01-01 00:00:00' WHERE id=?",
            (audit[0]["id"],),
        )
        self.agent.store.db.execute(
            "UPDATE feedback SET created_at='2026-01-02 00:00:00' WHERE id=?",
            (audit[1]["id"],),
        )
        self.agent.store.db.commit()
        deleted = self.agent.reset_feedback("2026-01-02 00:00:00")
        self.assertEqual(deleted, 1)
        self.assertEqual(self.agent.store._feedback_counts("bai-tho-a"), (1, 0))
        self.assertEqual(self.agent.stats()["feedback_records"], 1)

    def test_feedback_reset_rolls_back_adaptation(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.agent.feedback(result.turn_id, "good", "useful")
        self.assertEqual(self.agent.stats()["feedback_records"], 1)
        deleted = self.agent.reset_feedback()
        self.assertEqual(deleted, 1)
        self.assertEqual(self.agent.stats()["feedback_records"], 0)

    def test_reasoning_trace_preserves_exact_evidence_ids(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.assertIn("bai-tho-a", result.reasoning_trace["evidence_ids"])
        self.assertTrue(result.reasoning_trace["steps"])

    def test_response_style_preference_is_applied(self):
        self.agent.ingest(self.corpus)
        self.agent.set_preference("response_style", "concise")
        result = self.agent.ask("Phân tích Bài thơ A")
        self.assertEqual(result.intent, "analysis")
        self.assertTrue(result.reasoning_trace)

    def test_legacy_relations_schema_is_migrated_safely(self):
        legacy = sqlite3.connect(":memory:")
        legacy.execute("""CREATE TABLE relations(
            src_id TEXT NOT NULL, rel_type TEXT NOT NULL, dst_id TEXT NOT NULL,
            weight REAL NOT NULL DEFAULT 1.0, evidence_note TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(src_id, rel_type, dst_id))""")
        MocKnowledgeIndex(legacy)
        columns = {row[1] for row in legacy.execute("PRAGMA table_info(relations)")}
        self.assertIn("verified", columns)
        legacy.close()

    def test_jaccard_is_bounded_and_empty_safe(self):
        from moc.agent.retrieval import jaccard_similarity
        self.assertEqual(jaccard_similarity(set(), set()), 0.0)
        self.assertEqual(jaccard_similarity({"a", "b"}, {"a", "b"}), 1.0)
        self.assertAlmostEqual(jaccard_similarity({"a", "b"}, {"b", "c"}), 1 / 3)

    def test_ten_thousand_record_corpus_search_is_finite(self):
        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        conn.execute("""CREATE TABLE knowledge(
            id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT,body TEXT,raw_json TEXT)""")
        rows = [
            (f"work-{i:05d}", f"Tac pham {i}", "Tac gia chung",
             "van ban pho bien" + (" tu khoa dac biet" if i == 9999 else ""), "{}")
            for i in range(10000)
        ]
        conn.executemany("INSERT INTO knowledge VALUES(?,?,?,?,?)", rows)
        index = MocKnowledgeIndex(conn)
        index.rebuild_fts_index()
        fts_hits = index.search_bm25("đặc biệt", limit=5)
        index.fts5_enabled = False
        fallback_hits = index.search_bm25("đặc biệt", limit=5)
        self.assertEqual([hit.record_id for hit in fts_hits], ["work-09999"])
        self.assertEqual(
            [(hit.record_id, hit.score) for hit in fts_hits],
            [(hit.record_id, hit.score) for hit in fallback_hits],
        )
        self.assertTrue(all(hit.score > 0 and math.isfinite(hit.score) for hit in fts_hits))
        conn.close()


if __name__ == "__main__":
    unittest.main()
