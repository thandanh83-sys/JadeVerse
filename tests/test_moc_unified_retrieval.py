import io
import json
import sqlite3
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from moc.agent.local_agent import LocalStore
from moc.agent.unified_retrieval import (
    normalize_path, path_parts, UnifiedRetrieval, _collapse_literary_records,
    _literary_source_type, _requested_source_types,
)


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
                "_moc_source_path": "van/tac-pham/danh-gia/thi-ca/work-a.json",
                "_moc_repo_path": "data/van/tac-pham/danh-gia/thi-ca/work-a.json",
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

    def test_attributed_author_qualifier_is_not_a_confirmed_author_match(self):
        raw = {
            "id": "quoc-am-thi-tap",
            "authorId": "tac-gia-nguyen-trai",
            "_moc_source_id": "quoc-am-thi-tap",
            "_moc_source_path": "van/tac-pham/van-ban/thi-ca/quoc-am-thi-tap.json",
            "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/quoc-am-thi-tap.json",
        }
        self.db.execute(
            "INSERT INTO knowledge(id,title,author,body,text_status,raw_json) "
            "VALUES(?,?,?,?,?,?)",
            (
                "quoc-am-thi-tap", "Quốc Âm Thi Tập",
                "Nguyễn Trãi (tác phẩm được gán)", "Tập thơ", "incomplete",
                json.dumps(raw, ensure_ascii=False),
            ),
        )
        self.db.commit()
        engine = UnifiedRetrieval(self.db, object())
        hits = engine._datahub_metadata_lane(
            "Nguyễn Trãi", {"breakdowns": {}, "score_data": {"exact_scores": {}}}
        )
        attributed = [
            hit for hit in hits if hit["canonical_id"] == "quoc-am-thi-tap"
        ]
        self.assertTrue(attributed)
        for hit in attributed:
            self.assertIn("datahub_disputed_author", hit["matched_branches"])
            self.assertGreaterEqual(hit["tier"], 3)
            self.assertEqual(hit["attribution_status"], "disputed")
            self.assertEqual(
                hit["answer_qualification"],
                "traditional_attribution_disputed",
            )
            self.assertNotIn("datahub_author", hit["matched_branches"])

    def test_uncertainty_on_one_work_copy_blocks_confirmed_author_scope(self):
        # The catalogue copy (with authorId) is inserted before the qualified
        # text copy, matching repository ingestion order.
        catalogue_raw = json.loads(
            self.db.execute(
                "SELECT raw_json FROM knowledge WHERE id='work-a'"
            ).fetchone()["raw_json"]
        )
        catalogue_raw.update({
            "id": "work-a",
            "_moc_source_id": "work-a",
            "_moc_source_path": "van/tac-pham/danh-muc.json",
            "_moc_repo_path": "data/van/tac-pham/danh-muc.json",
            "author": "Nguyễn Trãi",
            "authorId": "tac-gia-nguyen-trai",
        })
        self.db.execute(
            "UPDATE knowledge SET raw_json=? WHERE id='work-a'",
            (json.dumps(catalogue_raw, ensure_ascii=False),),
        )
        text_raw = {
            "id": "work-a", "_moc_source_id": "work-a",
            "_moc_source_path": "van/tac-pham/van-ban/thi-ca/work-a.json",
            "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/work-a.json",
            "author": "Nguyễn Trãi (tác phẩm được gán)",
        }
        self.db.execute(
            "INSERT INTO knowledge(id,title,author,body,text_status,raw_json) "
            "VALUES(?,?,?,?,?,?)",
            (
                "van/tac-pham/van-ban/thi-ca/work-a.json#work-a",
                "Bài thơ A", "Nguyễn Trãi (tác phẩm được gán)",
                "Trăng sáng bên sông", "incomplete",
                json.dumps(text_raw, ensure_ascii=False),
            ),
        )
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {}, "bm25_scores": {},
                        "lev_scores": {}, "jaccard_scores": {}, "body_phrase_ids": set(),
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("Nguyễn Trãi")
        attributed = [
            item for item in result["literary_evidence"]
            if item["canonical_id"] in {
                "work-a", "van/tac-pham/van-ban/thi-ca/work-a.json#work-a"
            }
        ]
        # A qualified traditional attribution may remain discoverable, but it
        # must never be represented as a confirmed author match.
        for item in attributed:
            self.assertIn("datahub_disputed_author", item["matched_branches"])
            self.assertGreaterEqual(item["tier"], 3)
            self.assertEqual(item["attribution_status"], "disputed")
            self.assertEqual(
                item["answer_qualification"],
                "traditional_attribution_disputed",
            )
            self.assertNotIn("datahub_author", item["matched_branches"])

    def test_explicit_multi_source_query_keeps_each_requested_source_copy(self):
        def item(source_type, score):
            paths = {
                "text": "data/van/tac-pham/van-ban/thi-ca/tu-tinh.json",
                "assessment": "data/van/tac-pham/danh-gia/thi-ca/tu-tinh.json",
                "catalog": "data/van/tac-pham/danh-muc.json",
                "classification": "data/van/tac-pham/danh-gia/phan-loai/tac-pham-co-tac-gia.json",
            }
            path = paths[source_type]
            return {
                "canonical_id": f"{path}#tu-tinh",
                "source_path": path,
                "matched_branches": ["bm25_mml"],
                "tier": 1,
                "score": score,
            }

        items = [
            item("text", 1.0),
            item("assessment", 0.9),
            item("catalog", 0.8),
            item("classification", 5.0),
        ]
        query = "thông tin đánh giá và toàn văn Tự Tình (bài II)"
        requested = _requested_source_types(query)
        self.assertEqual(requested, ("assessment", "text"))
        result = _collapse_literary_records(
            items, lambda candidate: "work:tu-tinh", requested
        )
        self.assertEqual(
            {_literary_source_type(candidate) for candidate in result},
            {"assessment", "text", "catalog"},
        )
        self.assertEqual(len(result), 3)

    def test_generic_and_single_facet_queries_still_choose_one_source_per_work(self):
        items = [
            {
                "canonical_id": "data/van/tac-pham/van-ban/thi-ca/tu-tinh.json#tu-tinh",
                "source_path": "data/van/tac-pham/van-ban/thi-ca/tu-tinh.json",
                "matched_branches": ["bm25_mml"], "tier": 1, "score": 1.0,
            },
            {
                "canonical_id": "data/van/tac-pham/danh-gia/thi-ca/tu-tinh.json#tu-tinh",
                "source_path": "data/van/tac-pham/danh-gia/thi-ca/tu-tinh.json",
                "matched_branches": ["bm25_mml"], "tier": 1, "score": 0.9,
            },
        ]
        identity = lambda candidate: "work:tu-tinh"
        generic = _collapse_literary_records(items, identity, ())
        assessment = _collapse_literary_records(
            items, identity, _requested_source_types("đánh giá Tự Tình")
        )
        self.assertEqual(len(generic), 1)
        self.assertEqual(_literary_source_type(generic[0]), "text")
        self.assertEqual(len(assessment), 1)
        self.assertEqual(_literary_source_type(assessment[0]), "assessment")

    def test_path_normalization_and_parts(self):
        self.assertEqual(normalize_path(r".\\DATA\\Van///File.JSON"), "DATA/Van/File.JSON")
        self.assertEqual(path_parts("src/main.py")[1:], ("main.py", ".py", "src"))

    def test_path_normalization_preserves_case_sensitive_identity(self):
        upper = normalize_path("SRC/Readme.md")
        lower = normalize_path("src/Readme.md")
        self.assertNotEqual(upper, lower)
        self.assertEqual(upper, "SRC/Readme.md")
        self.assertEqual(lower, "src/Readme.md")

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

    def test_same_work_prefers_text_record_over_catalog_and_evaluation(self):
        class FakeIndex:
            def run_pipeline(self, query):
                ids = [
                    "van/tac-pham/danh-muc.json#shared-work",
                    "van/tac-pham/danh-gia/thi-ca/shared-work.json#shared-work",
                    "van/tac-pham/van-ban/thi-ca/shared-work.json#shared-work",
                ]
                return {
                    "score_data": {
                        "corpus_rows": [],
                        # The catalogue copy receives a better retrieval tier;
                        # generic work lookup must still prefer the text source.
                        "exact_scores": {ids[0]: 5.0},
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                        "body_phrase_ids": {ids[2]},
                    },
                    "breakdowns": {value: {"total": 5.0} for value in ids},
                    "graph_hits": [],
                }

        rows = [
            ("van/tac-pham/danh-muc.json#shared-work", "van/tac-pham/danh-muc.json", "data/van/tac-pham/danh-muc.json"),
            ("van/tac-pham/danh-gia/thi-ca/shared-work.json#shared-work", "van/tac-pham/danh-gia/thi-ca/shared-work.json", "data/van/tac-pham/danh-gia/thi-ca/shared-work.json"),
            ("van/tac-pham/van-ban/thi-ca/shared-work.json#shared-work", "van/tac-pham/van-ban/thi-ca/shared-work.json", "data/van/tac-pham/van-ban/thi-ca/shared-work.json"),
        ]
        for record_id, source_path, repo_path in rows:
            raw = {
                "id": "shared-work", "_moc_source_id": "shared-work",
                "_moc_source_path": source_path, "_moc_repo_path": repo_path,
            }
            self.db.execute(
                "INSERT INTO knowledge(id,title,author,body,text_status,raw_json) VALUES(?,?,?,?,?,?)",
                (record_id, "Tác phẩm kiểm thử", "Tác giả A",
                 "shared-work" if "/van-ban/" in source_path else "Nội dung",
                 "complete", json.dumps(raw, ensure_ascii=False)),
            )
        self.db.commit()

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("shared-work")
        self.assertEqual(len(result["literary_evidence"]), 1)
        self.assertEqual(
            result["literary_evidence"][0]["canonical_id"],
            "van/tac-pham/van-ban/thi-ca/shared-work.json#shared-work",
        )

    def test_exact_body_phrase_is_admitted_without_store_score_bonus(self):
        record_id = "van/tac-pham/van-ban/thi-ca/phrase-work.json#phrase-work"
        raw = {
            "id": "phrase-work", "_moc_source_id": "phrase-work",
            "_moc_source_path": "van/tac-pham/van-ban/thi-ca/phrase-work.json",
            "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/phrase-work.json",
        }
        self.db.execute(
            "INSERT INTO knowledge(id,title,author,body,text_status,raw_json) VALUES(?,?,?,?,?,?)",
            (record_id, "Bài thơ thử nghiệm", "Tác giả A",
             "Khách má hồng nhiều nỗi truân chuyên.", "complete",
             json.dumps(raw, ensure_ascii=False)),
        )
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {}, "bm25_scores": {},
                        "lev_scores": {}, "jaccard_scores": {},
                        "body_phrase_ids": {record_id},
                    },
                    "breakdowns": {record_id: {"total": 0.0}},
                    "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "khách má hồng nhiều nỗi truân chuyên"
        )
        self.assertEqual(len(result["literary_evidence"]), 1)
        hit = result["literary_evidence"][0]
        self.assertEqual(hit["canonical_id"], record_id)
        self.assertIn("body_phrase", hit["matched_branches"])
        self.assertEqual(hit["score"], 0.0)

    def test_internal_files_never_enter_literary_evidence(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("moc/agent/local_agent.py")
        self.assertEqual(result["literary_evidence"], [])
        self.assertEqual(result["internal_references"][0]["canonical_id"], "moc/agent/local_agent.py")
        self.assertEqual(result["internal_references"][0]["match_type"], "exact_path")
        self.assertEqual(result["diagnostics"]["zero_evidence_rate"], 0.0)
        self.assertEqual(result["diagnostics"]["zero_literary_evidence_rate"], 1.0)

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

    def test_conversation_lane_searches_older_turns_beyond_previous_100_row_window(self):
        # The relevant memory is oldest; newer unrelated turns must not hide it.
        self.db.execute(
            "INSERT INTO turns(id,query,answer,intent,created_at) VALUES(?,?,?,?,?)",
            (2, "Caroline remembers a yellow umbrella", "", "memory", "2026-12-20"),
        )
        for index in range(3, 183):
            self.db.execute(
                "INSERT INTO turns(id,query,answer,intent,created_at) VALUES(?,?,?,?,?)",
                (index, f"unrelated note {index} about ordinary daily activities",
                 "", "memory", "2026-12-21"),
            )
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {}, "bm25_scores": {},
                        "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("yellow umbrella")
        self.assertTrue(result["conversation_context"])
        self.assertIn(
            "yellow umbrella",
            result["conversation_context"][0]["record"]["query"],
        )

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
                self.assertEqual(result["results"][0]["evidence_type"], "literary")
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
                self.assertEqual(exact_internal["results"][0]["evidence_type"], "internal_file")
                self.assertIsInstance(result["internal_references"], list)
                self.assertIsInstance(result["conversation_context"], list)
            finally:
                agent.close()

    def test_one_unified_result_stream_contains_typed_evidence_from_all_sources(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"exact_scores": {"work-a": 5.0}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {"work-a": {"total": 5.0}}, "graph_hits": []}
        self.db.execute(
            "UPDATE internal_files SET content=? WHERE path=?",
            ("Bài thơ A được nhắc trong mã nguồn nội bộ", "moc/agent/local_agent.py"),
        )
        self.db.commit()
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("Bài thơ A")
        unified = result["results"]
        self.assertTrue(unified)
        self.assertEqual(
            len({(item["source_store"], item["canonical_id"]) for item in unified}),
            len(unified),
        )
        lane_order = {"literary": 0, "internal_file": 1, "conversation": 2}
        self.assertEqual(
            [lane_order[item["evidence_type"]] for item in unified],
            sorted(lane_order[item["evidence_type"]] for item in unified),
        )
        self.assertEqual(
            result["ranking_policy"],
            "evidence_lane_then_tier_then_q10_score_then_canonical_id",
        )
        self.assertTrue(any(item["evidence_type"] == "literary" for item in unified))
        self.assertTrue(any(item["evidence_type"] == "internal_file" for item in unified))
        self.assertTrue(any(item["evidence_type"] == "conversation" for item in unified))
        sort_keys = [
            (lane_order[item["evidence_type"]], item["tier"],
             -round(float(item["score"]), 6), item["canonical_id"])
            for item in unified
        ]
        self.assertEqual(sort_keys, sorted(sort_keys))

    def test_unified_pipeline_receives_feedback_and_fixed_query_timestamp(self):
        class FakeIndex:
            def __init__(self):
                self.received = []

            def run_pipeline(self, query, feedback_counts=None, now=None):
                self.received.append((query, feedback_counts, now))
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        index = FakeIndex()
        engine = UnifiedRetrieval(
            self.db, index,
            feedback_counts_provider=lambda: {"work-a": (2, 1)},
            now_provider=lambda: "fixed-evaluation-time",
        )
        engine.retrieve("Bài thơ A")
        self.assertEqual(len(index.received), 1)
        self.assertEqual(index.received[0][1], {"work-a": (2, 1)})
        self.assertEqual(index.received[0][2], "fixed-evaluation-time")

    def test_relationship_query_returns_exact_no_verified_graph_message(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "Quan hệ giữa hai đối tượng chưa rõ"
        )
        self.assertEqual(result["graph_status"], "no_verified_relationship")
        self.assertEqual(
            result["graph_message"], "chưa tìm thấy quan hệ được kiểm chứng"
        )

    def test_query_router_caps_variants_and_enables_relationship_path_mode(self):
        comparison = UnifiedRetrieval.route_query("So sánh Bài thơ A và Bài thơ B")
        self.assertEqual(len(comparison["query_variants"]), 3)
        self.assertEqual(comparison["max_query_variants"], 3)
        relationship = UnifiedRetrieval.route_query("Quan hệ giữa tác giả và tác phẩm")
        self.assertTrue(relationship["relationship_mode"])
        self.assertEqual(relationship["graph_hops"], 3)
        # Mentioning works/authors is a normal lookup, not a graph-path request.
        ordinary_lookup = UnifiedRetrieval.route_query("tác phẩm của Hồ Xuân Hương")
        self.assertFalse(ordinary_lookup["relationship_mode"])
        self.assertEqual(ordinary_lookup["graph_hops"], 2)

    def test_candidate_merger_uses_source_store_and_canonical_id_pair(self):
        from moc.agent.unified_retrieval import UnifiedCandidateMerger
        merged = UnifiedCandidateMerger.merge(
            [{
                "source_store": "literary", "canonical_id": "same-id",
                "tier": 2, "score": 1.0, "match_type": "bm25",
                "record": {"id": "same-id"},
                "matched_branches": ["bm25_mml"], "provenance": ["query:a"]
            }],
            [{
                "source_store": "literary", "canonical_id": "same-id",
                "tier": 1, "score": 5.0, "match_type": "exact_path",
                "record": {"id": "same-id"},
                "matched_branches": ["exact_path"], "provenance": ["query:b"]
            }],
            [{
                "source_store": "internal_files", "canonical_id": "same-id",
                "tier": 1, "score": 5.0, "match_type": "exact_path",
                "record": {"path": "same-id"},
                "matched_branches": ["exact_path"], "provenance": ["query:b"]
            }]
        )
        self.assertEqual(len(merged), 2)
        literary = next(item for item in merged if item["source_store"] == "literary")
        self.assertEqual(literary["tier"], 1)
        self.assertEqual(literary["match_type"], "exact_path")
        self.assertEqual(set(literary["matched_branches"]), {"bm25_mml", "exact_path"})
        self.assertEqual(set(literary["provenance"]), {"query:a", "query:b"})

    def test_cross_turn_retrieval_searches_prior_answer_and_intent(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("tra cứu")
        self.assertTrue(result["conversation_context"])
        self.assertEqual(result["conversation_context"][0]["canonical_id"], "1")
        self.assertIn("conversation_context", result["conversation_context"][0]["provenance"])

    def test_datahub_metadata_retrieval_covers_author_genre_edition_and_status(self):
        self.db.execute(
            "UPDATE knowledge SET raw_json=? WHERE id='work-a'",
            (json.dumps({
                "_moc_source_path": "van/tac-pham/danh-gia/thi-ca/work-a.json",
                "_moc_repo_path": "data/van/tac-pham/danh-gia/thi-ca/work-a.json",
                "contentFile": "van/tac-pham/van-ban/thi-ca/work-a.json",
                "metadataFile": "van/tac-pham/danh-gia/thi-ca/work-a.json",
                "aliases": ["Ức Trai thi tập"],
                "genreIds": ["thi-ca"],
                "edition": "ban-chuan",
                "referenceStatus": "verified",
            }, ensure_ascii=False),),
        )
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        engine = UnifiedRetrieval(self.db, FakeIndex())
        for query, branch in (
            ("Nguyễn Trãi", "datahub_author"),
            ("thi ca", "datahub_genre"),
            ("ban chuan", "datahub_edition"),
            ("verified", "datahub_status"),
        ):
            with self.subTest(query=query):
                result = engine.retrieve(query)
                hit = next(
                    item for item in result["literary_evidence"]
                    if item["canonical_id"] == "work-a"
                )
                self.assertIn(branch, hit["matched_branches"])
                self.assertTrue(any(
                    value.startswith("datahub_metadata:")
                    for value in hit["provenance"]
                ))
                self.assertTrue(result["diagnostics"]["branch_hits"]["datahub_metadata"])
                self.assertEqual(result["diagnostics"]["datahub_enriched_candidates"], 1)
                self.assertEqual(
                    hit["repository_path"],
                    "data/van/tac-pham/danh-gia/thi-ca/work-a.json",
                )
                self.assertGreaterEqual(result["diagnostics"]["latency_ms"], 0.0)
                self.assertGreaterEqual(
                    result["diagnostics"]["branch_latency_ms"]["datahub_metadata_ms"], 0.0
                )
                # Metadata lookup must not invent a Store v1.2 relevance bonus.
                self.assertEqual(hit["score"], 0.0)
                self.assertEqual(hit["tier"], 2)

    def test_datahub_metadata_snapshot_reuses_and_invalidates_by_knowledge_revision(self):
        engine = UnifiedRetrieval(self.db, object())
        pipeline = {"breakdowns": {}, "score_data": {"exact_scores": {}}}

        engine._datahub_metadata_lane("Nguyễn Trãi", pipeline)
        first_snapshot = engine._datahub_metadata_snapshot
        self.assertIsNotNone(first_snapshot)

        # Conversation writes must not invalidate the literary metadata snapshot.
        self.db.execute(
            "INSERT INTO turns(query,answer,intent,created_at) VALUES(?,?,?,?)",
            ("hỏi tiếp", "kết quả", "follow_up", "2026-12-28"),
        )
        engine._datahub_metadata_lane("Nguyễn Trãi", pipeline)
        self.assertIs(engine._datahub_metadata_snapshot, first_snapshot)

        # A knowledge mutation must invalidate the snapshot and become searchable.
        self.db.execute(
            "INSERT INTO knowledge(id,title,author,body,text_status,raw_json) "
            "VALUES(?,?,?,?,?,?)",
            (
                "work-b", "Bài thơ B", "Nguyễn Trãi", "Nội dung B", "complete",
                json.dumps({"_moc_source_id": "work-b"}, ensure_ascii=False),
            ),
        )
        self.db.commit()
        hits = engine._datahub_metadata_lane("Nguyễn Trãi", pipeline)
        self.assertIsNot(engine._datahub_metadata_snapshot, first_snapshot)
        self.assertIn("work-b", {item["canonical_id"] for item in hits})

    def test_datahub_metadata_lane_is_enabled_by_default(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        engine = UnifiedRetrieval(self.db, FakeIndex())
        self.assertTrue(engine.include_datahub_metadata)
        with self.assertRaises(AttributeError):
            engine.include_datahub_metadata = False
        result = engine.retrieve("Nguyễn Trãi")
        self.assertTrue(result["diagnostics"]["datahub_enabled"])

    def test_datahub_metadata_can_be_disabled_only_by_explicit_ablation_constructor(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        engine = UnifiedRetrieval(self.db, FakeIndex(), datahub_ablation=True)
        self.assertFalse(engine.include_datahub_metadata)
        with self.assertRaises(AttributeError):
            engine.include_datahub_metadata = True
        result = engine.retrieve("Nguyễn Trãi")
        self.assertFalse(result["diagnostics"]["datahub_enabled"])
        self.assertEqual(result["diagnostics"]["branch_latency_ms"]["datahub_metadata_ms"], 0.0)

    def test_datahub_normalized_exact_id_keeps_exact_anchor(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("WORK-A")
        hit = result["literary_evidence"][0]
        self.assertEqual(hit["canonical_id"], "work-a")
        self.assertEqual(hit["tier"], 1)
        self.assertEqual(hit["score"], 5.0)
        self.assertIn("datahub_exact_id", hit["matched_branches"])
        self.assertTrue(result["diagnostics"]["branch_hits"]["exact"])

    def test_simhash_results_are_suggestions_not_verified_relationships(self):
        from moc.agent.store import simhash64
        self.db.execute("ALTER TABLE knowledge ADD COLUMN simhash64 INTEGER")
        self.db.execute(
            "UPDATE knowledge SET simhash64=? WHERE id='work-a'",
            (simhash64("Bài thơ A"),)
        )
        self.db.commit()
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("Bài thơ A")
        suggestions = result["diagnostics"]["simhash_suggestions"]
        self.assertEqual(suggestions[0]["canonical_id"], "work-a")
        self.assertFalse(suggestions[0]["relationship_claimed"])

    def test_datahub_file_field_is_an_exact_literary_path(self):
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "work-file-path", "Tác phẩm có file metadata", "", "", "complete",
            json.dumps({"file": "data/van/tac-pham/danh-gia/thi-ca/work-file-path.json"})
        ))
        self.db.commit()
        class FakeIndex:
            def run_pipeline(self, query):
                return {"score_data": {"corpus_rows": [], "exact_scores": {}, "bm25_scores": {}, "lev_scores": {}},
                        "breakdowns": {}, "graph_hits": []}
        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "data/van/tac-pham/danh-gia/thi-ca/work-file-path.json"
        )
        self.assertEqual(result["literary_evidence"][0]["canonical_id"], "work-file-path")
        self.assertEqual(result["literary_evidence"][0]["match_type"], "exact_path")

    def test_cli_exposes_unified_search_json(self):
        import moc.agent.__main__ as moc_cli
        class FakeAgent:
            def __init__(self, db_path=None):
                self.db_path = db_path
            def unified_search(self, query):
                return {
                    "query": query,
                    "literary_evidence": [],
                    "internal_references": [],
                    "conversation_context": [],
                    "results": [],
                    "ranking_policy": "tier_then_q10_score_then_source_store_and_canonical_id",
                }
            def close(self):
                return None
        output = io.StringIO()
        with patch("moc.agent.__main__.MocLocalAgent", FakeAgent), \
             patch("sys.argv", [
                 "moc-agent", "--db", "unused.sqlite3",
                 "--data-root", "missing-data-root",
                 "--repository-root", "missing-repository-root",
                 "--unified-search", "find this path"
             ]), redirect_stdout(output):
            status = moc_cli.main()
        self.assertEqual(status, 0)
        payload = json.loads(output.getvalue())
        self.assertEqual(payload["query"], "find this path")
        self.assertIn("internal_references", payload)
        self.assertIn("results", payload)

    def test_graph_only_candidate_cannot_outrank_bm25_seed(self):
        from types import SimpleNamespace

        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("work-b", "Bài thơ B", "", "Nội dung liên quan", "complete", "{}"))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [],
                        "exact_scores": {},
                        "bm25_scores": {"work-a": 1.5},
                        "lev_scores": {},
                        "jaccard_scores": {},
                    },
                    "breakdowns": {
                        "work-a": {"total": 1.5},
                        "work-b": {"total": 2.0},
                    },
                    "graph_hits": [SimpleNamespace(record_id="work-b")],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve("trăng sáng")
        self.assertEqual(result["literary_evidence"][0]["canonical_id"], "work-a")
        tiers = {item["canonical_id"]: item["tier"] for item in result["literary_evidence"]}
        self.assertEqual(tiers["work-a"], 2)
        # A graph-only neighbour is not evidence for an ordinary lexical query.
        self.assertNotIn("work-b", tiers)

    def test_graph_only_candidates_require_explicit_relationship_mode(self):
        graph_only = {
            "matched_branches": ["verified_graph"],
            "record": {"title": "Bài thơ A", "author": "Nguyễn Trãi", "body": ""},
        }
        self.assertFalse(
            UnifiedRetrieval._passes_query_evidence_gate(
                graph_only, ["tìm tác phẩm"], relationship_mode=False
            )
        )
        self.assertTrue(
            UnifiedRetrieval._passes_query_evidence_gate(
                graph_only, ["quan hệ giữa tác giả và tác phẩm"],
                relationship_mode=True,
            )
        )

    def test_low_specificity_bm25_noise_is_rejected_without_changing_store_scores(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {"work-a": 1.0}, "lev_scores": {},
                        "jaccard_scores": {},
                    },
                    "breakdowns": {"work-a": {"total": 1.0, "has_evidence": 1.0}},
                    "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "quantum blockchain exoplanet 2099"
        )
        self.assertEqual(result["literary_evidence"], [])
        self.assertEqual(result["diagnostics"]["zero_literary_evidence_rate"], 1.0)

    def test_follow_up_query_uses_retrieved_conversation_context(self):
        self.db.execute("DELETE FROM turns")
        self.db.execute("ALTER TABLE turns ADD COLUMN evidence_ids TEXT NOT NULL DEFAULT '[]'")
        self.db.execute(
            "INSERT INTO turns(id,query,answer,intent,created_at) VALUES(?,?,?,?,?)",
            (1, "tác phẩm thơ Nôm của Nguyễn Trãi", "Quốc Âm Thi Tập là tác phẩm của Nguyễn Trãi.",
             "author_work_lookup", "2026-12-25"),
        )
        self.db.execute(
            "INSERT INTO turns(id,query,answer,intent,created_at) VALUES(?,?,?,?,?)",
            (2, "Hồ Xuân Hương", "Tự Tình đã được nhắc đến; Bánh trôi nước là một tác phẩm thơ của Hồ Xuân Hương.",
             "author_work_lookup", "2026-12-26"),
        )
        self.db.execute("UPDATE turns SET evidence_ids=? WHERE id=2", ('["work-a"]',))
        self.db.execute(
            "UPDATE knowledge SET title=?,author=?,body=? WHERE id=?",
            ("Tự Tình", "Hồ Xuân Hương", "Vầng trăng bóng xế khuyết chưa tròn", "work-a"),
        )
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("work-b", "Bánh trôi nước", "Hồ Xuân Hương",
              "Thân em vừa trắng lại vừa tròn", "complete", "{}"))
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("work-c", "Quốc Âm Thi Tập", "Nguyễn Trãi",
              "Có nhắc đến Tự Tình trong phần đối chiếu", "complete", "{}"))
        self.db.commit()

        seen_queries = []
        class FakeIndex:
            def run_pipeline(self, query):
                from moc.agent.language import normalize_text
                seen_queries.append(query)
                normalized = normalize_text(query)
                exact = {}
                bm25 = {"work-c": 1.0} if "tu tinh" in normalized else {}
                breakdowns = {"work-c": {"total": 1.0}} if bm25 else {}
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": exact,
                        "bm25_scores": bm25, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": breakdowns,
                    "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "còn tác phẩm nào khác của bà?"
        )
        self.assertTrue(result["diagnostics"]["contextual_query_used"])
        from moc.agent.language import normalize_text
        self.assertIn("ho xuan huong", [normalize_text(value) for value in seen_queries])
        self.assertFalse(any("da duoc nhac den" in normalize_text(value) for value in seen_queries))
        self.assertTrue(any("tu tinh" in normalize_text(value) for value in seen_queries), seen_queries)
        self.assertEqual(result["literary_evidence"][0]["canonical_id"], "work-b")
        self.assertNotIn("work-c", [item["canonical_id"] for item in result["literary_evidence"]])
        self.assertEqual(result["diagnostics"]["excluded_prior_work_ids"], ["work-a"])
        self.assertEqual(result["conversation_context"][0]["canonical_id"], "2")
        self.assertTrue(result["conversation_context"])

    def test_tone_aware_gate_distinguishes_trang_from_trang(self):
        from moc.agent.unified_retrieval import UnifiedRetrieval

        wrong_work = {
            "matched_branches": ["bm25_mml"],
            "record": {
                "title": "Tự Tình",
                "author": "Hồ Xuân Hương",
                "body": "Vầng trăng bóng xế khuyết chưa tròn.",
            },
        }
        right_work = {
            "matched_branches": ["bm25_mml"],
            "record": {
                "title": "Bánh Trôi Nước",
                "author": "Hồ Xuân Hương",
                "body": "Thân em vừa trắng lại vừa tròn.",
            },
        }
        query = "bài thơ có câu thân em vừa trắng lại vừa tròn"
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(wrong_work, [query]))
        self.assertTrue(UnifiedRetrieval._passes_query_evidence_gate(right_work, [query]))

    def test_exact_author_and_genre_constraints_intersect(self):
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("work-nom", "Quốc Âm Thi Tập", "Nguyễn Trãi", "Thơ Nôm",
              "complete", '{"id":"work-nom","the_loai":["Thơ Nôm"]}'))
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("catalog#work-nom", "Quốc Âm Thi Tập", "Nguyễn Trãi", "",
              "complete", '{"id":"work-nom","author":"Nguyễn Trãi"}'))
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("work-prose", "Bình Ngô Đại Cáo", "Nguyễn Trãi", "Văn chính luận",
              "complete", '{"genreIds":["van-chinh-luan"]}'))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "tác phẩm thơ Nôm của Nguyễn Trãi"
        )
        ids = {item["canonical_id"] for item in result["literary_evidence"]}
        self.assertIn("work-nom", ids)
        self.assertIn("catalog#work-nom", ids)
        self.assertNotIn("work-prose", ids)

    def test_comparison_router_removes_intent_prefix_from_each_title(self):
        route = UnifiedRetrieval.route_query(
            "so sánh Quốc Âm Thi Tập và Lưu Hương Ký"
        )
        self.assertEqual(route["query_variants"][1], "Quốc Âm Thi Tập")
        self.assertEqual(route["query_variants"][2], "Lưu Hương Ký")

    def test_work_query_does_not_return_author_profile_records(self):
        self.db.execute(
            "UPDATE knowledge SET title=?,author=?,body=? WHERE id=?",
            ("Bánh trôi nước", "Hồ Xuân Hương", "Thân em vừa trắng lại vừa tròn", "work-a"),
        )
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, ("van/tac-gia/tac-gia-xuan-quynh.json#tac-gia-xuan-quynh",
              "Tác giả Xuân Quỳnh", "Hồ Xuân Hương", "", "complete",
              '{"id":"tac-gia-xuan-quynh"}'))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "tác phẩm của Hồ Xuân Hương"
        )
        ids = [item["canonical_id"] for item in result["literary_evidence"]]
        self.assertIn("work-a", ids)
        self.assertFalse(any("tac-gia/" in value for value in ids))



    def test_collection_query_prefers_verified_collection_over_author_profile(self):
        collection_id = "van/tac-pham/danh-muc.json#quoc-am-thi-tap"
        author_id = "van/tac-gia/tac-gia-nguyen-trai.json#tac-gia-nguyen-trai"
        self.db.execute("""
            INSERT INTO knowledge(
                id,title,author,body,text_status,raw_json,record_kind
            ) VALUES(?,?,?,?,?,?,?)
        """, (
            collection_id,
            "Quốc Âm Thi Tập",
            "Nguyễn Trãi",
            "Tập thơ Nôm gồm các bài thơ được lưu truyền.",
            "complete",
            json.dumps({
                "_moc_source_path": "van/tac-pham/danh-muc.json",
                "_moc_repo_path": "data/van/tac-pham/danh-muc.json",
                "id": collection_id,
                "authorId": "tac-gia-nguyen-trai",
                "recordType": "collection",
                "workForm": "poetry_collection",
                "the_loai": ["Thơ Nôm"],
            }, ensure_ascii=False),
            "poetry_collection",
        ))
        self.db.execute("""
            INSERT INTO knowledge(
                id,title,author,body,text_status,raw_json,record_kind
            ) VALUES(?,?,?,?,?,?,?)
        """, (
            author_id,
            "Tác giả Nguyễn Trãi",
            "Nguyễn Trãi",
            "",
            "complete",
            json.dumps({
                "_moc_source_path": "van/tac-gia/tac-gia-nguyen-trai.json",
                "_moc_repo_path": "data/van/tac-gia/tac-gia-nguyen-trai.json",
                "_moc_source_id": "tac-gia-nguyen-trai",
            }, ensure_ascii=False),
            "author",
        ))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "tập thơ Nôm còn lưu truyền với quy mô đáng kể của Nguyễn Trãi"
        )
        ids = [item["canonical_id"] for item in result["literary_evidence"]]
        self.assertIn(collection_id, ids, msg=json.dumps(result, ensure_ascii=False))
        self.assertEqual(ids[0], collection_id, msg=json.dumps(result, ensure_ascii=False))
        self.assertNotIn(author_id, ids)



    def test_explicit_assessment_and_full_text_query_keeps_both_source_records(self):
        text_id = "van/tac-pham/van-ban/thi-ca/work-a.json#work-a"
        self.db.execute("""
            INSERT INTO knowledge(
                id,title,author,body,text_status,raw_json,record_kind
            ) VALUES(?,?,?,?,?,?,?)
        """, (
            text_id,
            "Bài thơ A",
            "Nguyễn Trãi",
            "Trăng sáng bên sông",
            "complete",
            json.dumps({
                "_moc_source_path": "van/tac-pham/van-ban/thi-ca/work-a.json",
                "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/work-a.json",
                "_moc_source_id": "work-a",
            }, ensure_ascii=False),
            "poem",
        ))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "thông tin đánh giá và toàn văn Bài thơ A"
        )
        paths = {
            str(item.get("source_path") or item.get("repository_path") or "")
            for item in result["literary_evidence"]
        }
        self.assertIn("van/tac-pham/danh-gia/thi-ca/work-a.json", paths)
        self.assertIn("van/tac-pham/van-ban/thi-ca/work-a.json", paths)


    def test_unified_lane_does_not_label_lev_when_bm25_is_positive(self):
        engine = UnifiedRetrieval(self.db, object())
        pipeline = {
            "score_data": {
                "corpus_rows": [],
                "exact_scores": {"work-a": 0.0},
                "bm25_scores": {"work-a": 1.0},
                "lev_scores": {},
                "jaccard_scores": {},
                "body_phrase_ids": set(),
            },
            "breakdowns": {"work-a": {"total": 1.0}},
            "graph_hits": [],
        }
        hits = engine._literary_lane("Bài thơ B", pipeline)
        hit = next(item for item in hits if item["canonical_id"] == "work-a")
        self.assertIn("bm25_mml", hit["matched_branches"])
        self.assertNotIn("levenshtein", hit["matched_branches"])


class UnifiedRetrievalT1FocusRegressionTests(unittest.TestCase):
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

    def tearDown(self):
        self.db.close()

    def _add_work_records(self, work_id, title):
        for folder in ("danh-muc", "danh-gia/thi-ca", "van-ban/thi-ca"):
            path = f"van/tac-pham/{folder}/{work_id}.json"
            raw = {
                "id": work_id,
                "title": title,
                "author": "Tác giả A",
                "_moc_source_id": work_id,
                "_moc_source_path": path,
                "_moc_repo_path": "data/" + path,
            }
            self.db.execute("""
                INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
                VALUES(?,?,?,?,?,?)
            """, (
                path + "#" + work_id, title, "Tác giả A",
                title + " có nội dung văn bản", "complete",
                json.dumps(raw, ensure_ascii=False),
            ))
        self.db.commit()

    def test_direct_title_and_id_keep_one_preferred_text_record(self):
        self._add_work_records("banh-troi-nuoc", "Bánh Trôi Nước")

        class FakeIndex:
            def run_pipeline(self, query):
                rows = self.db_rows
                exact = {row["id"]: 5.0 for row in rows if row["title"] == "Bánh Trôi Nước"}
                return {
                    "score_data": {
                        "corpus_rows": rows, "exact_scores": exact,
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {key: {"total": 5.0} for key in exact},
                    "graph_hits": [],
                }

        rows = self.db.execute("SELECT * FROM knowledge ORDER BY id").fetchall()
        index = FakeIndex()
        index.db_rows = rows
        engine = UnifiedRetrieval(self.db, index)

        title_result = engine.retrieve("Bánh Trôi Nước")
        self.assertEqual(len(title_result["literary_evidence"]), 1)
        self.assertIn("/van-ban/", title_result["literary_evidence"][0]["source_path"])

        id_result = engine.retrieve("banh-troi-nuoc")
        self.assertEqual(len(id_result["literary_evidence"]), 1)
        self.assertIn("/van-ban/", id_result["literary_evidence"][0]["source_path"])

    def test_comparison_keeps_one_exact_record_for_each_work(self):
        self._add_work_records("banh-troi-nuoc", "Bánh Trôi Nước")
        self._add_work_records("tu-tinh", "Tự Tình")

        class FakeIndex:
            def __init__(self, rows):
                self.rows = rows

            def run_pipeline(self, query):
                exact = {
                    row["id"]: 5.0 for row in self.rows
                    if row["title"] == query
                }
                return {
                    "score_data": {
                        "corpus_rows": self.rows, "exact_scores": exact,
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {key: {"total": 5.0} for key in exact},
                    "graph_hits": [],
                }

        rows = self.db.execute("SELECT * FROM knowledge ORDER BY id").fetchall()
        result = UnifiedRetrieval(self.db, FakeIndex(rows)).retrieve(
            "so sánh Bánh Trôi Nước và Tự Tình"
        )
        self.assertEqual(
            {item["canonical_id"].rsplit("#", 1)[-1] for item in result["literary_evidence"]},
            {"banh-troi-nuoc", "tu-tinh"},
        )
        self.assertEqual(len(result["literary_evidence"]), 2)
        self.assertTrue(all("/van-ban/" in item["source_path"] for item in result["literary_evidence"]))

    def test_comparison_router_supports_or_and_hoac(self):
        from moc.agent.unified_retrieval import UnifiedRetrieval
        for query in ("A or B", "A hoặc B"):
            with self.subTest(query=query):
                route = UnifiedRetrieval.route_query("so sánh " + query)
                self.assertEqual(route["query_variants"][1], "A")
                self.assertEqual(route["query_variants"][2], "B")


class UnifiedRetrievalCanonicalWorkRegressionTests(unittest.TestCase):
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

    def tearDown(self):
        self.db.close()

    def test_bm25_duplicates_collapse_to_one_text_record_per_work(self):
        paths = (
            "van/tac-pham/danh-muc.json",
            "van/tac-pham/danh-gia/thi-ca/banh-troi-nuoc.json",
            "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json",
        )
        for path in paths:
            raw = {
                "id": "banh-troi-nuoc", "_moc_source_id": "banh-troi-nuoc",
                "_moc_source_path": path, "_moc_repo_path": "data/" + path,
            }
            self.db.execute("""
                INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
                VALUES(?,?,?,?,?,?)
            """, (
                path + "#banh-troi-nuoc", "Bánh Trôi Nước", "Hồ Xuân Hương",
                "Bảy nổi ba chìm với nước non", "complete",
                json.dumps(raw, ensure_ascii=False),
            ))
        self.db.commit()

        class FakeIndex:
            def __init__(self, rows):
                self.rows = rows

            def run_pipeline(self, query):
                scores = {row["id"]: 1.0 for row in self.rows}
                return {
                    "score_data": {
                        "corpus_rows": self.rows, "exact_scores": {},
                        "bm25_scores": scores, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {key: {"total": 1.0} for key in scores},
                    "graph_hits": [],
                }

        rows = self.db.execute("SELECT * FROM knowledge ORDER BY id").fetchall()
        result = UnifiedRetrieval(self.db, FakeIndex(rows)).retrieve("Bảy nổi ba chìm")
        self.assertEqual(len(result["literary_evidence"]), 1)
        self.assertIn("/van-ban/", result["literary_evidence"][0]["source_path"])

    def test_linked_content_path_is_not_a_record_source_path_hit(self):
        raw = {
            "_moc_source_path": "van/tac-pham/danh-gia/thi-ca/work-a.json",
            "_moc_repo_path": "data/van/tac-pham/danh-gia/thi-ca/work-a.json",
            "textRecordFile": "van/tac-pham/van-ban/thi-ca/work-a.json",
        }
        self.db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "van/tac-pham/danh-gia/thi-ca/work-a.json#work-a",
            "Tác phẩm A", "Tác giả A", "Nội dung", "complete",
            json.dumps(raw, ensure_ascii=False),
        ))
        self.db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        result = UnifiedRetrieval(self.db, FakeIndex()).retrieve(
            "data/van/tac-pham/van-ban/thi-ca/work-a.json"
        )
        self.assertEqual(result["literary_evidence"], [])

    def test_dictionary_record_cannot_answer_a_long_literary_verse_query(self):
        from moc.agent.unified_retrieval import UnifiedRetrieval
        item = {
            "source_store": "literary",
            "canonical_id": "van/tu-dien/symbols.json#record-1",
            "source_path": "van/tu-dien/symbols.json",
            "matched_branches": ["bm25_mml"],
            "record": {"title": "Từ điển biểu tượng", "author": "", "body": "ánh trắng soi mặt nước"},
        }
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["ánh trắng soi mặt nước"]
        ))


class UnifiedRetrievalAttributionRegressionTests(unittest.TestCase):
    def test_disputed_author_attribution_is_retrievable_but_explicitly_qualified(self):
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        db.executescript("""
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
        db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json#banh-troi-nuoc",
            "Bánh Trôi Nước", "Hồ Xuân Hương", "Thân em vừa trắng lại vừa tròn",
            "complete", json.dumps({
                "id": "banh-troi-nuoc",
                "_moc_source_id": "banh-troi-nuoc",
                "_moc_source_path": "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json",
                "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json",
                "author": "Hồ Xuân Hương",
                "authorId": "tac-gia-ho-xuan-huong",
                "loai_hinh": "thi-ca",
            }, ensure_ascii=False),
        ))
        db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "van/tac-pham/van-ban/thi-ca/luu-huong-ky.json#luu-huong-ky",
            "Lưu Hương Ký",
            "Tác giả được quy thuộc Hồ Xuân Hương; tác quyền còn tranh luận",
            "", "research_source_only",
            json.dumps({
                "id": "luu-huong-ky",
                "_moc_source_id": "luu-huong-ky",
                "_moc_source_path": "van/tac-pham/van-ban/thi-ca/luu-huong-ky.json",
                "_moc_repo_path": "data/van/tac-pham/van-ban/thi-ca/luu-huong-ky.json",
                "author": "Tác giả được quy thuộc Hồ Xuân Hương; tác quyền còn tranh luận",
                "traditionalAttributionId": "tac-gia-ho-xuan-huong",
                "authorshipStatus": "disputed",
                "verificationStatus": "research_source_only",
                "loai_hinh": "thi-ca",
            }, ensure_ascii=False),
        ))
        db.commit()

        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        try:
            result = UnifiedRetrieval(db, FakeIndex()).retrieve("Hồ Xuân Hương")
            disputed = next(
                item for item in result["literary_evidence"]
                if item["canonical_id"].endswith("#luu-huong-ky")
            )
            self.assertIn("datahub_disputed_author", disputed["matched_branches"])
            self.assertEqual(disputed["attribution_status"], "disputed")
            self.assertEqual(
                disputed["answer_qualification"], "traditional_attribution_disputed"
            )
            self.assertGreaterEqual(disputed["tier"], 3)
        finally:
            db.close()


class UnifiedRetrievalFollowupAnchorRegressionTests(unittest.TestCase):
    def test_author_question_stays_anchored_to_the_referenced_work(self):
        db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        db.executescript("""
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
                id INTEGER PRIMARY KEY,query TEXT,answer TEXT,intent TEXT,
                evidence_ids TEXT NOT NULL DEFAULT '[]',created_at TEXT
            );
        """)
        raw = {
            "id": "banh-troi-nuoc", "_moc_source_id": "banh-troi-nuoc",
            "_moc_source_path": "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json",
            "author": "Hồ Xuân Hương",
        }
        db.execute("""
            INSERT INTO knowledge(id,title,author,body,text_status,raw_json)
            VALUES(?,?,?,?,?,?)
        """, (
            "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json#banh-troi-nuoc",
            "Bánh Trôi Nước", "Hồ Xuân Hương", "Thân em vừa trắng lại vừa tròn",
            "complete", json.dumps(raw, ensure_ascii=False),
        ))
        db.execute(
            "INSERT INTO turns(id,query,answer,intent,evidence_ids,created_at) VALUES(?,?,?,?,?,?)",
            (1, "Tìm Bánh Trôi Nước", "Bánh Trôi Nước của Hồ Xuân Hương",
             "literary_lookup", '["banh-troi-nuoc"]', "2026-12-26"),
        )
        db.commit()

        seen = []
        class FakeIndex:
            def run_pipeline(self, query):
                seen.append(query)
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        try:
            result = UnifiedRetrieval(db, FakeIndex()).retrieve("bài đó của ai viết?")
            from moc.agent.language import normalize_text
            normalized = [normalize_text(value) for value in seen]
            self.assertTrue(any("banh troi nuoc" in value for value in normalized))
            self.assertFalse(any("ho xuan huong" in value for value in normalized))
            self.assertTrue(result["diagnostics"]["contextual_query_used"])
        finally:
            db.close()


class UnifiedRetrievalBodyPhraseAccentRegressionTests(unittest.TestCase):
    def test_body_phrase_branch_cannot_merge_trang_with_trang(self):
        from moc.agent.unified_retrieval import UnifiedRetrieval
        item = {
            "source_path": "van/tac-pham/van-ban/thi-ca/banh-troi-nuoc.json",
            "canonical_id": "banh-troi-nuoc",
            "matched_branches": ["body_phrase"],
            "record": {
                "title": "Bánh Trôi Nước",
                "author": "Hồ Xuân Hương",
                "body": "Thân em vừa trắng lại vừa tròn",
            },
        }
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["thân em vừa trăng lại vừa tròn"]
        ))
        self.assertTrue(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["than em vua trang lai vua tron"]
        ))

if __name__ == "__main__":
    unittest.main()


class UnifiedRetrievalEvidenceGateRegressionTests(unittest.TestCase):
    def _item(self, body, *, branches=("bm25_mml",), canonical_id="work-a", title=""):
        return {
            "source_store": "literary",
            "canonical_id": canonical_id,
            "match_type": "bm25",
            "matched_branches": list(branches),
            "record": {"title": title, "author": "", "body": body},
        }

    def test_bm25_title_typo_candidates_are_admitted_without_lev_score(self):
        cases = (
            ("banh troi nuocq", "Bánh Trôi Nước"),
            ("hoang hac lao", "Hoàng Hạc Lâu"),
            ("truyen kiue", "Truyện Kiều"),
        )
        for query, title in cases:
            with self.subTest(query=query):
                item = self._item(
                    "", branches=("bm25_mml",), canonical_id="work-typo",
                    title=title,
                )
                self.assertTrue(UnifiedRetrieval._passes_query_evidence_gate(
                    item, [query]
                ))

    def test_bm25_title_typo_gate_rejects_unrelated_title(self):
        item = self._item(
            "", branches=("bm25_mml",), canonical_id="work-unrelated",
            title="Quốc Âm Thi Tập",
        )
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["hoang hac lao"]
        ))

    def test_vietnamese_tone_collision_is_rejected(self):
        item = self._item("Thân em vừa trắng lại vừa tròn")
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["thân em vừa trăng lại vừa tròn"]
        ))
        self.assertTrue(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["thân em vừa trắng lại vừa tròn"]
        ))

    def test_datahub_metadata_candidate_must_pass_evidence_gate(self):
        item = self._item(
            "Bánh trôi nước của Hồ Xuân Hương",
            branches=("datahub_metadata",),
        )
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["quicksort algorithm in Python"]
        ))

    def test_long_query_cannot_use_embedded_title_as_exact_anchor(self):
        item = self._item(
            "", branches=("exact",), canonical_id="path#truyen-kieu",
            title="Truyện Kiều",
        )
        self.assertFalse(UnifiedRetrieval._passes_query_evidence_gate(
            item, ["Truyện Kiều tập 99 phiên bản khoa học viễn tưởng"]
        ))

    def test_relative_source_path_and_data_root_path_both_resolve(self):
        class FakeIndex:
            def run_pipeline(self, query):
                return {
                    "score_data": {
                        "corpus_rows": [], "exact_scores": {},
                        "bm25_scores": {}, "lev_scores": {},
                    },
                    "breakdowns": {}, "graph_hits": [],
                }

        fixture = UnifiedRetrievalTests()
        fixture.setUp()
        self.addCleanup(fixture.tearDown)
        db = fixture.db
        engine = UnifiedRetrieval(db, FakeIndex())
        raw = json.loads(db.execute(
            "SELECT raw_json FROM knowledge WHERE id='work-a'"
        ).fetchone()["raw_json"])
        raw["_moc_source_path"] = "van/tac-pham/danh-gia/thi-ca/work-a.json"
        raw["_moc_repo_path"] = "data/van/tac-pham/danh-gia/thi-ca/work-a.json"
        db.execute(
            "UPDATE knowledge SET raw_json=? WHERE id='work-a'",
            (json.dumps(raw, ensure_ascii=False),),
        )
        db.commit()
        relative = engine.retrieve("van/tac-pham/danh-gia/thi-ca/work-a.json")
        rooted = engine.retrieve("data/van/tac-pham/danh-gia/thi-ca/work-a.json")
        self.assertEqual(relative["literary_evidence"][0]["match_type"], "exact_path")
        self.assertEqual(rooted["literary_evidence"][0]["match_type"], "exact_path")
