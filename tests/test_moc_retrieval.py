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
            {"id": "bai-tho-b", "title": "Bài thơ B", "author": "Nguyễn Trãi",
             "number": "2", "text": ["Dòng sông và trăng"],
             "textStatus": "incomplete_transcription_source_gap"},
        ]
        self.corpus.write_text(
            "\n".join(json.dumps(row, ensure_ascii=False) for row in corpus_rows) + "\n",
            encoding="utf-8")
        self.agent = MocLocalAgent(self.root / "agent.sqlite3")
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
        self.agent.close()
        self.temp.cleanup()

    def test_normalize_vietnamese(self):
        self.assertEqual(normalize_vi("Đặng Thái Sơn"), "dang thai son")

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
        self.assertLessEqual(abs(self.agent.store.last_ranking_breakdown.get(
            "bai-tho-a", {}).get("feedback", 0)), 3.0)

    def test_reasoning_trace_preserves_exact_evidence_ids(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.assertIn("bai-tho-a", result.reasoning_trace["evidence_ids"])
        self.assertTrue(result.reasoning_trace["steps"])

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

    def test_shared_terms_edge_is_explicitly_labelled_as_similarity(self):
        self.db.execute("UPDATE knowledge SET body='trăng sáng bên sông' WHERE id='truyen-c'")
        self.index.rebuild_fts_index()
        self.index.rebuild_relations_from_corpus()
        edge = self.db.execute(
            "SELECT rel_type,weight,evidence_note,verified FROM relations "
            "WHERE src_id='bai-tho-a' AND dst_id='truyen-c' AND rel_type='shared_terms'"
        ).fetchone()
        self.assertIsNotNone(edge)
        self.assertEqual(edge["verified"], 1)
        self.assertGreaterEqual(edge["weight"], 0.12)
        self.assertIn("similarity only", edge["evidence_note"].lower())

    def test_seed_and_result_limits(self):
        seeds = ["bai-tho-a", "bai-tho-b"] * 10
        hits = self.index.expand_graph(seeds, max_seeds=1, max_related=1)
        self.assertLessEqual(len(hits), 1)



    def test_bm25_formula_and_saturation_ceiling(self):
        from moc.agent.ranking import (inverse_document_frequency, bm25_term_score,
                                       bm25_saturation_ceiling, verification_weight)
        idf = inverse_document_frequency(254, 10)
        self.assertAlmostEqual(idf, 3.19, places=2)
        self.assertAlmostEqual(bm25_term_score(1, 10, 254, 100, 100), idf * 1.0, places=6)
        self.assertAlmostEqual(bm25_term_score(3, 10, 254, 100, 100), idf * (7.5 / 4.5), places=6)
        self.assertAlmostEqual(bm25_saturation_ceiling(idf), idf * 2.5, places=6)
        # The tf -> infinity ceiling is independent of document length.
        self.assertAlmostEqual(bm25_saturation_ceiling(idf), idf * 3.5, places=6)
        self.assertEqual(verification_weight("complete_poem_transcribed_source_cross_checked"), 1.0)

    def test_combined_score_matches_supplied_example_and_feedback_is_additive(self):
        from moc.agent.ranking import combined_score
        score = combined_score(exact=0, bm25=3, graph=0.7, verification=1, feedback=0)
        self.assertAlmostEqual(score.energy, 14.4, places=6)
        self.assertAlmostEqual(score.total, 16.05, places=6)
        with_feedback = combined_score(0, 3, 0.7, 1, feedback=0.5)
        self.assertAlmostEqual(with_feedback.total - score.total, 0.5, places=6)

    def test_zero_evidence_has_zero_score_and_incomplete_is_retained(self):
        from moc.agent.ranking import combined_score, verification_weight
        self.assertEqual(combined_score(0, 0, 0, 1, 3).total, 0)
        self.assertEqual(verification_weight("incomplete_transcription_source_gap"), 0.3)



    def test_feedback_reset_rolls_back_adaptation(self):
        self.agent.ingest(self.corpus)
        result = self.agent.ask("Bài thơ A")
        self.agent.feedback(result.turn_id, "good", "useful")
        self.assertEqual(self.agent.stats()["feedback_records"], 1)
        deleted = self.agent.reset_feedback()
        self.assertEqual(deleted, 1)
        self.assertEqual(self.agent.stats()["feedback_records"], 0)

    def test_response_style_preference_is_applied(self):
        self.agent.ingest(self.corpus)
        self.agent.set_preference("response_style", "concise")
        result = self.agent.ask("Phân tích Bài thơ A")
        self.assertEqual(result.intent, "analysis")
        self.assertTrue(result.reasoning_trace)

    def test_fts5_and_python_fallback_have_identical_scores(self):
        fts_hits = self.index.search_bm25("trăng sáng")
        self.index.fts5_enabled = False
        fallback_hits = self.index.search_bm25("trăng sáng")
        self.assertEqual(
            [(h.record_id, h.score) for h in fts_hits],
            [(h.record_id, h.score) for h in fallback_hits],
        )

    def test_unknown_verification_is_zero_and_incomplete_is_tiebreaker(self):
        from moc.agent.ranking import verification_weight
        self.assertEqual(verification_weight(""), 0.0)
        self.assertEqual(verification_weight("unknown"), 0.0)
        self.assertEqual(verification_weight("incomplete_transcription_source_gap"), 0.3)
        self.assertEqual(verification_weight("complete"), 1.0)

    def test_dynamic_mass_and_locked_energy_sample(self):
        from moc.agent.ranking import combined_score
        sample = combined_score(0, 3, 0.7, 1, 0)
        self.assertAlmostEqual(sample.mass, 1.6, places=8)
        self.assertAlmostEqual(sample.energy, 14.4, places=8)
        self.assertAlmostEqual(sample.total, 16.05, places=8)
        with_feedback = combined_score(0, 3, 0.7, 1, 0.5)
        self.assertAlmostEqual(with_feedback.total, 16.55, places=8)
        no_evidence = combined_score(0, 0, 0, 0, 3)
        self.assertEqual(no_evidence.total, 0.0)
        self.assertEqual(no_evidence.feedback, 0.0)

    def test_graph_ignores_unverified_edges_and_shortest_path_is_bounded(self):
        self.db.execute(
            "INSERT OR REPLACE INTO relations(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("bai-tho-a", "unverified_link", "truyen-c", 1.0, "unverified", 0),
        )
        self.assertEqual(
            self.index.expand_graph(["bai-tho-a"], allowed_rel_types={"unverified_link"}),
            [],
        )
        self.assertIsNone(
            self.index.find_shortest_path("bai-tho-a", "truyen-c", max_hops=3)
        )
        self.db.execute(
            "UPDATE relations SET verified=1 WHERE src_id=? AND dst_id=?",
            ("bai-tho-a", "truyen-c"),
        )
        self.assertEqual(
            self.index.find_shortest_path("bai-tho-a", "truyen-c", max_hops=3),
            [("bai-tho-a", "unverified_link", "truyen-c")],
        )

    def test_graph_two_hop_decay_is_point_seven(self):
        self.db.execute(
            "INSERT OR REPLACE INTO relations(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("bai-tho-a", "test_edge", "bai-tho-b", 1.0, "verified fixture", 1),
        )
        self.db.execute(
            "INSERT OR REPLACE INTO relations(src_id,rel_type,dst_id,weight,evidence_note,verified) "
            "VALUES(?,?,?,?,?,?)",
            ("bai-tho-b", "test_edge", "truyen-c", 1.0, "verified fixture", 1),
        )
        hits = self.index.expand_graph(
            ["bai-tho-a"], max_hops=2, allowed_rel_types={"test_edge"}
        )
        self.assertEqual(len(hits), 2)
        two_hop = next(hit for hit in hits if hit.record_id == "truyen-c")
        self.assertEqual(two_hop.hop, 2)
        self.assertAlmostEqual(two_hop.score, 0.7, places=6)

    def test_stability_utilities_are_bounded(self):
        from moc.agent.ranking import (
            exponential_decay, laplace_rate, minmax_normalize,
            reciprocal_rank_fusion, tanh_feedback,
        )
        self.assertGreaterEqual(exponential_decay(30, 0.1), 0.0)
        self.assertLessEqual(exponential_decay(30, 0.1), 1.0)
        self.assertAlmostEqual(laplace_rate(0, 0), 0.5)
        self.assertGreater(laplace_rate(2, 0), 0.5)
        self.assertEqual(minmax_normalize([4, 4, 4]), [0.0, 0.0, 0.0])
        self.assertLessEqual(abs(tanh_feedback(10000)), 3.0)
        fused = reciprocal_rank_fusion([["a", "b"], ["b", "a"]])
        self.assertGreater(fused["a"], 0.0)
        self.assertAlmostEqual(fused["a"], fused["b"])

    def test_existing_relations_schema_is_migrated_safely(self):
        legacy = sqlite3.connect(":memory:")
        legacy.execute("""CREATE TABLE relations(
            src_id TEXT NOT NULL, rel_type TEXT NOT NULL, dst_id TEXT NOT NULL,
            weight REAL NOT NULL DEFAULT 1.0, evidence_note TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(src_id, rel_type, dst_id))""")
        MocKnowledgeIndex(legacy)
        columns = {
            row[1] for row in legacy.execute("PRAGMA table_info(relations)")
        }
        self.assertIn("verified", columns)
        legacy.close()

    def test_jaccard_is_bounded_and_empty_safe(self):
        from moc.agent.retrieval import jaccard_similarity
        self.assertEqual(jaccard_similarity(set(), set()), 0.0)
        self.assertEqual(jaccard_similarity({"a", "b"}, {"a", "b"}), 1.0)
        self.assertAlmostEqual(jaccard_similarity({"a", "b"}, {"b", "c"}), 1 / 3)

    def test_bilingual_expansion_and_levenshtein_fallback(self):
        from moc.agent.language import expand_bilingual_tokens, levenshtein_similarity
        self.assertIn("tho", expand_bilingual_tokens("poem"))
        self.assertIn("author", expand_bilingual_tokens("tác giả"))
        self.assertGreaterEqual(levenshtein_similarity("nguyen trai", "nguyen tria"), 0.80)
        fuzzy = self.index.search_bm25("Nguyenn Traii")
        self.assertTrue(fuzzy)
        self.assertEqual(fuzzy[0].method, "fuzzy-match")
        self.assertEqual(fuzzy[0].record_id, "bai-tho-a")

    def test_slug_prefix_is_deterministic(self):
        hits = self.index.search_bm25("bai-th")
        self.assertTrue(hits)
        self.assertEqual(hits[0].method, "slug-prefix")

    def test_softmax_budget_and_half_life_are_stable(self):
        from moc.agent.ranking import allocate_evidence_budget, half_life_decay, stable_softmax
        probs = stable_softmax([10000.0, 9999.0, -10000.0])
        self.assertAlmostEqual(sum(probs), 1.0, places=12)
        self.assertTrue(all(math.isfinite(value) for value in probs))
        budget = allocate_evidence_budget([2.0, 1.0, 0.0], 100, min_chars=1)
        self.assertEqual(sum(budget), 100)
        self.assertTrue(all(value >= 1 for value in budget))
        self.assertAlmostEqual(half_life_decay(30, 30), 0.5, places=12)

    def test_unverified_status_is_not_mistaken_for_verified(self):
        from moc.agent.ranking import verification_weight
        self.assertEqual(verification_weight("unverified"), 0.0)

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
        self.assertEqual([h.record_id for h in fts_hits], ["work-09999"])
        self.assertEqual(
            [(h.record_id, h.score) for h in fts_hits],
            [(h.record_id, h.score) for h in fallback_hits],
        )
        self.assertTrue(all(h.score > 0 and math.isfinite(h.score) for h in fts_hits))
        conn.close()


if __name__ == "__main__":
    unittest.main()
