import unittest

from moc.agent.evaluation import evaluate_retrieval


class RetrievalEvaluationTests(unittest.TestCase):

    def test_work_mode_uses_work_identity_for_mrr_and_query_hit_rate(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "work-a-text",
                    "record": {
                        "id": "work-a-text",
                        "raw_json": '{"work_id":"work-a","sourcePath":"data/works/a-text.json"}',
                    },
                }],
            },
            [{
                "query": "find work a",
                "evidence_mode": "work",
                "relevant_records": [{
                    "id": "work-a-catalog",
                    "work_id": "work-a",
                    "path": "data/works/catalog.json",
                }],
            }],
            k_values=(1, 3),
        )
        metrics = report["metrics"]
        self.assertEqual(metrics["mrr"], 1.0)
        self.assertEqual(metrics["work_mrr"], 1.0)
        self.assertIsNone(metrics["record_mrr"])
        self.assertEqual(metrics["hit_rate@1"], 1.0)
        self.assertIsNone(metrics["record_hit_rate@1"])
        self.assertEqual(metrics["work_hit_rate@1"], 1.0)
        self.assertEqual(metrics["work_recall@1"], 1.0)
        self.assertEqual(metrics["recall@1"], 1.0)
        self.assertIsNone(metrics["record_recall@1"])
        self.assertEqual(metrics["precision@1"], 1.0)
        self.assertEqual(metrics["work_precision@1"], 1.0)
        self.assertEqual(report["cases"][0]["first_relevant_work_rank"], 1)


    def test_mixed_suite_aggregates_record_and_work_metrics_only_in_their_modes(self):
        responses = {
            "work query": {
                "literary_evidence": [{
                    "canonical_id": "work-a-text",
                    "record": {
                        "id": "work-a-text",
                        "raw_json": '{"work_id":"work-a","sourcePath":"data/works/a-text.json"}',
                    },
                }],
            },
            "record query": {
                "literary_evidence": [{
                    "canonical_id": "work-b",
                    "record": {
                        "id": "work-b",
                        "raw_json": '{"sourcePath":"data/works/b.json"}',
                    },
                }],
            },
        }
        report = evaluate_retrieval(
            lambda query: responses[query],
            [
                {
                    "query": "work query",
                    "evidence_mode": "work",
                    "relevant_records": [{
                        "id": "work-a-catalog", "work_id": "work-a",
                        "path": "data/works/catalog.json",
                    }],
                },
                {
                    "query": "record query",
                    "evidence_mode": "record",
                    "relevant_records": [{
                        "id": "work-b", "path": "data/works/b.json",
                    }],
                },
            ],
            k_values=(1, 3),
        )
        metrics = report["metrics"]
        self.assertEqual(metrics["recall@1"], 1.0)
        self.assertEqual(metrics["precision@1"], 1.0)
        self.assertEqual(metrics["record_recall@1"], 1.0)
        self.assertEqual(metrics["work_recall@1"], 1.0)
        self.assertEqual(metrics["record_mode_answerable_case_count"], 1)
        self.assertEqual(metrics["work_mode_answerable_case_count"], 1)

    def test_multi_record_recall_is_distinct_from_query_hit_rate_and_mrr(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [
                    {
                        "canonical_id": "work-a",
                        "record": {"id": "work-a", "raw_json": '{"sourcePath":"data/works/a.json"}'},
                    },
                ],
            },
            [{
                "query": "find all source records for work a",
                "relevant_records": [
                    {"id": "work-a", "path": "data/works/a.json"},
                    {"id": "work-a", "path": "data/works/a-text.json"},
                ],
            }],
            k_values=(1, 3),
        )
        metrics = report["metrics"]
        self.assertEqual(metrics["recall@1"], 0.5)
        self.assertEqual(metrics["hit_rate@1"], 1.0)
        self.assertEqual(metrics["hit@1"], 1.0)
        self.assertEqual(metrics["mrr"], 1.0)
        self.assertEqual(metrics["top1_hit_rate"], 1.0)
        self.assertEqual(report["cases"][0]["first_relevant_rank"], 1)
        self.assertTrue(report["cases"][0]["top1_relevant"])
        self.assertEqual(metrics["recall@3"], 0.5)
        self.assertIn("hit_rate@k", report["metric_definitions"])

    def test_labelled_metrics_and_latency_are_reported_without_reranking(self):
        responses = {
            "query one": {
                "literary_evidence": [
                    {"canonical_id": "work-a"},
                    {"canonical_id": "work-c"},
                ],
                "results": [],
            },
            "query two": {
                "results": [
                    {"canonical_id": "internal.py", "evidence_type": "internal_file"},
                ],
            },
        }
        ticks = iter((0.0, 0.002, 1.0, 1.004))
        report = evaluate_retrieval(
            lambda query: responses[query],
            [
                {"query": "query one", "relevant_ids": ["work-a", "work-b"]},
                {"query": "query two", "relevant_ids": ["work-z"]},
            ],
            k_values=(1, 2),
            clock=lambda: next(ticks),
        )

        self.assertEqual(report["case_count"], 2)
        self.assertEqual(report["metrics"]["mrr"], 0.5)
        self.assertEqual(report["metrics"]["coverage"], 0.5)
        self.assertEqual(report["metrics"]["zero_evidence_rate"], 0.5)
        self.assertEqual(report["metrics"]["recall@1"], 0.25)
        self.assertEqual(report["metrics"]["precision@1"], 0.5)
        self.assertEqual(report["metrics"]["ndcg@1"], 0.5)
        self.assertAlmostEqual(report["metrics"]["mean_latency_ms"], 3.0)
        self.assertTrue(report["ground_truth_required"])
        self.assertFalse(report["ranking_modified"])
        self.assertEqual(report["datahub_policy"], "unreported")
        self.assertEqual(report["datahub_unreported_case_count"], 2)

    def test_reports_controlled_datahub_disabled_policy_from_diagnostics(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [],
                "diagnostics": {"datahub_enabled": False},
            },
            [{"query": "no evidence", "expect_abstain": True}],
            k_values=(1,),
        )
        self.assertEqual(report["datahub_policy"], "controlled_off")
        self.assertEqual(report["datahub_disabled_case_count"], 1)
        self.assertEqual(report["datahub_enabled_case_count"], 0)

    def test_uses_only_literary_items_from_unified_stream(self):
        report = evaluate_retrieval(
            lambda _query: {
                "results": [
                    {"canonical_id": "internal.py", "evidence_type": "internal_file"},
                    {"canonical_id": "work-a", "evidence_type": "literary"},
                    {"canonical_id": "turn-1", "evidence_type": "conversation"},
                ],
            },
            [{"query": "find work", "relevant_ids": ["work-a"]}],
            k_values=(1,),
        )
        self.assertEqual(report["cases"][0]["retrieved_literary_ids"], ["work-a"])
        self.assertEqual(report["metrics"]["recall@1"], 1.0)

    def test_id_and_path_must_match_on_same_literary_record(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [
                    {
                        "canonical_id": "work-a",
                        "record": {
                            "id": "work-a",
                            "raw_json": '{"sourcePath":"data/works/a.json"}',
                        },
                    },
                    {
                        "canonical_id": "work-b",
                        "record": {
                            "id": "work-b",
                            "raw_json": '{"sourcePath":"data/works/b.json"}',
                        },
                    },
                ],
            },
            [{
                "query": "find work a",
                "relevant_records": [{
                    "id": "work-a",
                    "paths": ["data/works/a.json"],
                }],
            }],
            k_values=(1, 2),
        )
        self.assertEqual(report["metrics"]["recall@1"], 1.0)
        self.assertEqual(report["metrics"]["mrr"], 1.0)
        self.assertEqual(
            report["identity_policy"],
            "same_literary_record_must_match_id_and_at_least_one_path",
        )

    def test_id_only_or_wrong_path_does_not_count(self):
        responses = {
            "id-only": {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {"id": "work-a", "raw_json": "{}"},
                }],
            },
            "wrong-path": {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {
                        "id": "work-a",
                        "raw_json": '{"sourcePath":"data/works/other.json"}',
                    },
                }],
            },
        }
        labels = [{
            "id": "work-a",
            "paths": ["data/works/a.json"],
        }]
        for query in ("id-only", "wrong-path"):
            with self.subTest(query=query):
                report = evaluate_retrieval(
                    lambda value: responses[value],
                    [{"query": query, "relevant_records": labels}],
                    k_values=(1,),
                )
                self.assertEqual(report["metrics"]["recall@1"], 0.0)

    def test_same_id_is_disambiguated_by_each_source_path(self):
        result = {
            "literary_evidence": [
                {"canonical_id": "catalog.json#work-a", "record": {
                    "id": "catalog.json#work-a",
                    "raw_json": '{"id":"work-a","_moc_source_path":"data/catalog.json"}',
                }},
                {"canonical_id": "text.json#work-a", "record": {
                    "id": "text.json#work-a",
                    "raw_json": '{"id":"work-a","_moc_source_path":"data/text.json"}',
                }},
                {"canonical_id": "other.json#work-a", "record": {
                    "id": "other.json#work-a",
                    "raw_json": '{"id":"work-a","_moc_source_path":"data/other.json"}',
                }},
            ],
        }
        report = evaluate_retrieval(
            lambda _query: result,
            [{
                "query": "work A",
                "relevant_records": [
                    {"id": "work-a", "path": "data/catalog.json"},
                    {"id": "work-a", "path": "data/text.json"},
                ],
            }],
            k_values=(1, 2, 3),
        )
        self.assertEqual(report["metrics"]["recall@1"], 0.5)
        self.assertEqual(report["metrics"]["recall@2"], 1.0)
        self.assertAlmostEqual(report["metrics"]["precision@3"], 2 / 3)

    def test_precision_at_k_uses_actual_result_count_when_fewer_than_k(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [
                    {"canonical_id": "catalog#work-a", "record": {
                        "id": "catalog#work-a",
                        "raw_json": '{"id":"work-a","_moc_source_path":"data/catalog.json"}',
                    }},
                    {"canonical_id": "review#work-a", "record": {
                        "id": "review#work-a",
                        "raw_json": '{"id":"work-a","_moc_source_path":"data/review.json"}',
                    }},
                ],
            },
            [{
                "query": "work A",
                "relevant_records": [
                    {"id": "work-a", "path": "data/catalog.json"},
                    {"id": "work-a", "path": "data/review.json"},
                ],
            }],
            k_values=(1, 3),
        )
        self.assertEqual(report["metrics"]["precision@3"], 1.0)
        self.assertEqual(report["metrics"]["recall@1"], 0.5)
        self.assertIsNone(report["metrics"]["work_recall@1"])
        self.assertIsNone(report["metrics"]["work_precision@1"])
        self.assertEqual(report["metrics"]["record_recall@1"], 0.5)
        self.assertEqual(report["metrics"]["record_precision@1"], 1.0)

    def test_cli_loads_jsonl_ground_truth_and_runs_benchmark(self):
        import contextlib
        import io
        import json
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        import moc.agent.__main__ as moc_cli

        class FakeAgent:
            def __init__(self, db_path=None):
                self.db_path = db_path
            def unified_search(self, query):
                return {"literary_evidence": [{"canonical_id": "work-a"}]}
            def close(self):
                return None

        with tempfile.TemporaryDirectory() as temp:
            benchmark = Path(temp) / "labels.jsonl"
            benchmark.write_text(
                json.dumps({"query": "find work", "relevant_ids": ["work-a"]}) + "\n",
                encoding="utf-8",
            )
            output = io.StringIO()
            with patch("moc.agent.__main__.MocLocalAgent", FakeAgent):
                with patch("sys.argv", ["moc-agent", "--evaluate-retrieval", "--benchmark", str(benchmark)]):
                    with contextlib.redirect_stdout(output):
                        status = moc_cli.main()

        report = json.loads(output.getvalue())
        self.assertEqual(status, 0)
        self.assertEqual(report["case_count"], 1)
        self.assertEqual(report["metrics"]["recall@1"], 1.0)
        self.assertEqual(report["metrics"]["mrr"], 1.0)

    def test_requires_labelled_cases_and_both_identity_fields(self):
        with self.assertRaises(ValueError):
            evaluate_retrieval(lambda _query: {}, [])
        with self.assertRaises(ValueError):
            evaluate_retrieval(
                lambda _query: {},
                [{"query": "unlabelled", "relevant_ids": []}],
            )
        with self.assertRaises(ValueError):
            evaluate_retrieval(
                lambda _query: {},
                [{"query": "missing path", "relevant_records": [{"id": "work-a"}]}],
            )

    def test_normalized_recall_and_legacy_metrics_are_reported_together(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {"id": "work-a", "raw_json": '{"_moc_source_path":"works/a.json"}'},
                }],
            },
            [{
                "query": "natural question", "group": "natural",
                "relevant_records": [
                    {"id": "work-a", "path": "data/works/a.json"},
                    {"id": "work-a", "path": "data/works/b.json"},
                    {"id": "work-b", "path": "data/works/c.json"},
                ],
            }],
            k_values=(1, 3, 5),
        )
        metrics = report["metrics"]
        self.assertAlmostEqual(metrics["recall@1"], 1 / 3)
        self.assertEqual(metrics["norm_recall@1"], 1.0)
        self.assertEqual(metrics["hit@1"], 1.0)
        self.assertEqual(metrics["precision@3"], 1.0)
        self.assertAlmostEqual(metrics["precision_strict_k@3"], 1 / 3)
        self.assertEqual(metrics["exact_id_accuracy_at_1"], 1.0)
        self.assertEqual(metrics["source_path_accuracy_at_1"], 1.0)
        self.assertEqual(metrics["answer_evidence_accuracy@1"], 1.0)
        self.assertEqual(metrics["by_group"]["natural"]["query_count"], 1)
        self.assertEqual(metrics["by_group"]["natural"]["norm_recall@1"], 1.0)

    def test_wrong_path_is_not_a_pair_hit_but_id_and_path_diagnostics_are_independent(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {"id": "work-a", "raw_json": '{"_moc_source_path":"works/wrong.json"}'},
                }],
            },
            [{"query": "wrong path", "relevant_records": [
                {"id": "work-a", "path": "data/works/right.json"},
            ]}],
            k_values=(1,),
        )
        metrics = report["metrics"]
        self.assertEqual(metrics["recall@1"], 0.0)
        self.assertEqual(metrics["norm_recall@1"], 0.0)
        self.assertEqual(metrics["exact_id_accuracy_at_1"], 1.0)
        self.assertEqual(metrics["source_path_accuracy_at_1"], 0.0)
        self.assertEqual(metrics["false_positive_rate"], 1.0)
        self.assertEqual(metrics["mrr"], 0.0)

    def test_abstention_accuracy_and_empty_ground_truth(self):
        report = evaluate_retrieval(
            lambda _query: {"literary_evidence": [], "results": []},
            [{"query": "not in corpus", "expect_abstain": True}],
            k_values=(1, 3),
        )
        self.assertEqual(report["metrics"]["abstention_accuracy"], 1.0)
        self.assertEqual(report["metrics"]["abstention_case_count"], 1)
        self.assertEqual(report["metrics"]["answerable_case_count"], 0)

    def test_multi_turn_context_is_measured_separately_from_literary_hits(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [],
                "conversation_context": [{"canonical_id": "turn-previous"}],
            },
            [{
                "query": "what about the next one?",
                "requires_context": True,
                "relevant_context_ids": ["turn-previous"],
                "expect_abstain": True,
            }],
            k_values=(1,),
        )
        self.assertEqual(report["metrics"]["context_retrieval_accuracy"], 1.0)
        self.assertEqual(report["cases"][0]["context_hit"], True)
        self.assertEqual(report["metrics"]["abstention_accuracy"], 1.0)

    def test_work_recall_uses_explicit_work_id_even_when_record_id_differs(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "parent-work",
                    "record": {
                        "id": "parent-work",
                        "raw_json": '{"workId":"work-a","_moc_source_path":"works/parent.json"}',
                    },
                }],
            },
            [{
                "query": "find any file for work a",
                "evidence_mode": "work",
                "relevant_records": [{
                    "id": "text-file-record",
                    "work_id": "work-a",
                    "path": "data/works/text-file.json",
                }],
            }],
            k_values=(1,),
        )
        self.assertIsNone(report["metrics"]["record_recall@1"])
        self.assertEqual(report["metrics"]["work_recall@1"], 1.0)
        self.assertEqual(report["metrics"]["work_precision@1"], 1.0)

    def test_linked_content_and_metadata_paths_do_not_impersonate_source_record(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {
                        "id": "work-a",
                        "raw_json": '{"_moc_repo_path":"data/catalog.json","contentFile":"data/text.json","metadataFile":"data/review.json"}',
                    },
                }],
            },
            [{"query": "find text file", "relevant_records": [
                {"id": "work-a", "path": "data/text.json"},
            ]}],
            k_values=(1,),
        )
        self.assertEqual(report["metrics"]["record_recall@1"], 0.0)
        self.assertEqual(report["metrics"]["mrr"], 0.0)

    def test_answer_evidence_accuracy_respects_work_level_query_intent(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [{
                    "canonical_id": "work-a",
                    "record": {
                        "id": "work-a",
                        "raw_json": '{"workId":"work-a","_moc_source_path":"works/other-file.json"}',
                    },
                }],
            },
            [{
                "query": "identify the work",
                "evidence_mode": "work",
                "relevant_records": [{
                    "id": "text-file",
                    "work_id": "work-a",
                    "path": "data/works/text-file.json",
                }],
            }],
            k_values=(1,),
        )
        metrics = report["metrics"]
        self.assertIsNone(metrics["record_recall@1"])
        self.assertEqual(metrics["work_recall@1"], 1.0)
        self.assertEqual(metrics["answer_evidence_accuracy@1"], 1.0)

    def test_false_positive_rate_uses_declared_work_granularity(self):
        report = evaluate_retrieval(
            lambda _query: {
                "literary_evidence": [
                    {"canonical_id": "work-a", "record": {
                        "id": "work-a", "raw_json": '{"_moc_source_path":"works/a-review.json"}',
                    }},
                    {"canonical_id": "work-a", "record": {
                        "id": "work-a", "raw_json": '{"_moc_source_path":"works/a-text.json"}',
                    }},
                ],
            },
            [{
                "query": "identify work a",
                "evidence_mode": "work",
                "relevant_records": [{
                    "id": "work-a", "work_id": "work-a", "path": "data/works/a-catalog.json",
                }],
            }],
            k_values=(1, 3),
        )
        metrics = report["metrics"]
        self.assertIsNone(metrics["false_positive_rate_record"])
        self.assertEqual(metrics["false_positive_rate_work"], 0.0)
        self.assertEqual(metrics["false_positive_rate"], 0.0)
        self.assertEqual(
            report["cases"][0]["metrics"]["false_positive_rate_record"], 1.0
        )

    def test_duplicate_retrieved_pairs_are_counted_once(self):
        duplicate = {
            "canonical_id": "work-a",
            "record": {"id": "work-a", "raw_json": '{"_moc_source_path":"works/a.json"}'},
        }
        report = evaluate_retrieval(
            lambda _query: {"literary_evidence": [duplicate, dict(duplicate)]},
            [{"query": "duplicate result", "relevant_records": [
                {"id": "work-a", "path": "data/works/a.json"},
            ]}],
            k_values=(1, 3),
        )
        metrics = report["metrics"]
        self.assertEqual(metrics["record_recall@1"], 1.0)
        self.assertEqual(metrics["precision@3"], 1.0)
        self.assertAlmostEqual(metrics["precision_strict_k@3"], 1 / 3)


if __name__ == "__main__":
    unittest.main()
