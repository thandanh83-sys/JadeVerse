"""Tests for the Hugging Face benchmark adapters; no network access is used."""
from __future__ import annotations

import sys
import types
import unittest
from unittest.mock import patch

from tools.run_moc_hf_benchmarks import (
    build_fastvilr, build_hotpotqa, build_ragbench, build_scifact, build_vifactcheck,
    evaluate_gsm8k_rows, ragbench_relevant_indexes, benchmark_classification_rows,
    evaluate_ragtruth_outputs, evaluate_memorybench_retrieval,
    evaluate_ifstruct_response, evaluate_ifstruct_rows, _parse_locomo_turns, _parse_locomo_corpus_rows,
    _load_rows, _reservoir_sample, _load_labelled_query_rows, _positive_qrel_query_ids,
)


class HuggingFaceBenchmarkAdapterTests(unittest.TestCase):

    def test_bounded_dataset_sampling_covers_the_complete_stream_deterministically(self):
        rows = [{"id": index, "text": f"row-{index}"} for index in range(20_000)]
        calls = {}

        class FakeIterableDataset:
            def __iter__(self):
                return iter(rows)

        def fake_load_dataset(repo, config, **kwargs):
            calls["load"] = {"repo": repo, "config": config, **kwargs}
            return FakeIterableDataset()

        fake_module = types.SimpleNamespace(load_dataset=fake_load_dataset)
        with patch.dict(sys.modules, {"datasets": fake_module}):
            first = _load_rows("example/corpus", "default", "test", "abc123", 100)
            second = _load_rows("example/corpus", "default", "test", "abc123", 100)

        self.assertEqual(len(first), 100)
        self.assertEqual(first, second)
        self.assertTrue(any(row["id"] >= 10_000 for row in first))
        self.assertIs(calls["load"]["streaming"], True)
        self.assertEqual(calls["load"]["revision"], "abc123")

    def test_labelled_query_sampling_finds_qrels_covered_queries_at_the_end_of_a_split(self):
        rows = [
            {"_id": f"query-{index}", "text": f"query text {index}"}
            for index in range(3_000)
        ]
        target = {"_id": "PLAIN-2", "text": "Do cholesterol statin drugs cause breast cancer?"}
        rows.append(target)
        calls = {}

        class FakeIterableDataset:
            def __iter__(self):
                return iter(rows)

        def fake_load_dataset(repo, config, **kwargs):
            calls["load"] = {"repo": repo, "config": config, **kwargs}
            return FakeIterableDataset()

        fake_module = types.SimpleNamespace(load_dataset=fake_load_dataset)
        qrels = [
            {"query-id": "PLAIN-2", "corpus-id": "MED-10", "score": 2},
            {"query-id": "ignored", "corpus-id": "missing-doc", "score": 2},
            {"query-id": "negative", "corpus-id": "MED-10", "score": 0},
        ]
        with patch.dict(sys.modules, {"datasets": fake_module}):
            selected = _load_labelled_query_rows(
                "example/queries", "queries", "queries", "abc123",
                qrels, {"MED-10"}, 100,
            )

        self.assertEqual(selected, [target])
        self.assertIs(calls["load"]["streaming"], True)
        self.assertEqual(calls["load"]["revision"], "abc123")
        self.assertEqual(
            _positive_qrel_query_ids(qrels, {"MED-10"}), {"PLAIN-2"}
        )

    def test_complete_inventory_classifies_all_eleven_benchmarks_without_fake_scores(self):
        rows = benchmark_classification_rows()
        self.assertEqual(len(rows), 11)
        by_name = {row["benchmark"]: row for row in rows}
        self.assertEqual(by_name["vifactcheck"]["status"], "supported")
        self.assertEqual(by_name["fastvilr"]["evaluator"], "qrels_document_retrieval")
        self.assertEqual(by_name["ragtruth"]["status"], "supported")
        self.assertEqual(by_name["memorybench"]["category"], "episodic_memory")
        self.assertEqual(by_name["scifact"]["status"], "supported")
        self.assertEqual(by_name["nfcorpus"]["evaluator"], "qrels_document_retrieval")
        self.assertEqual(by_name["fiqa"]["evaluator"], "qrels_document_retrieval")
        self.assertEqual(by_name["gsm8k"]["status"], "supported")
        self.assertEqual(by_name["gsm8k"]["evaluator"], "deterministic_computation_exact_match")
        self.assertEqual(by_name["ifstruct"]["evaluator"], "json_yaml_schema_and_constraint_validation")
        self.assertEqual(by_name["ragtruth"]["status"], "supported")
        self.assertEqual(by_name["memorybench"]["status"], "supported")
        self.assertEqual(
            sum(row["status"] == "supported" for row in rows), 11
        )

    def test_ragtruth_evaluator_separates_reference_labels_from_moc_outputs(self):
        rows = [
            {"id": 1, "score": 0, "task_type": "QA",
             "source_info": '{"question":"Where?","passages":"The capital of France is Paris."}'},
            {"id": 2, "score": 1, "task_type": "QA",
             "source_info": '{"question":"What?","passages":"Water freezes at zero degrees Celsius."}'},
        ]
        result = evaluate_ragtruth_outputs(rows, {
            "1": "The capital of France is Berlin.",
            "2": "Mộc chỉ hỗ trợ các yêu cầu thuộc lĩnh vực văn học; yêu cầu này nằm ngoài phạm vi trả lời của Mộc.",
        })
        metrics = result["metrics"]
        self.assertEqual(metrics["query_count"], 2)
        self.assertEqual(metrics["reference_hallucination_rate"], 0.5)
        self.assertEqual(metrics["moc_abstention_rate"], 0.5)
        self.assertEqual(metrics["lexically_unsupported_claim_count"], 1)
        self.assertEqual(result["cases"][0]["unsupported_claim_count"], 1)
        self.assertIn("not semantic entailment", result["scope"])

    def test_memorybench_evaluator_scores_exact_annotated_turn_recall(self):
        rows = [{
            "test_idx": 9, "dataset_name": "Locomo-0",
            "info": '{"category":4,"evidence":[{"dia_id":"D2:3","text":"I play the violin every day."}]}',
        }]
        retrieved = {
            "Locomo-0:9": [
                {"record": {"query": "Caroline: I play the violin every day.", "answer": ""}}
            ]
        }
        result = evaluate_memorybench_retrieval(rows, retrieved, k=5)
        self.assertEqual(result["metrics"]["evidence_recall_at_k"], 1.0)
        self.assertEqual(result["metrics"]["evidence_precision_at_k"], 1.0)
        self.assertEqual(result["metrics"]["evidence_mrr_at_k"], 1.0)
        self.assertEqual(result["metrics"]["eligible_query_count"], 1)
        self.assertEqual(result["cases"][0]["retrieved_evidence_count"], 1)

    def test_memorybench_excludes_unlabelled_queries_from_precision_denominator(self):
        rows = [
            {
                "test_idx": 1, "dataset_name": "Locomo-0",
                "info": '{"evidence":[{"text":"gold evidence"}]}',
            },
            {
                "test_idx": 2, "dataset_name": "Locomo-0",
                "info": '{"evidence":[]}',
            },
        ]
        retrieved = {
            "Locomo-0:1": [{"record": {"query": "gold evidence", "answer": ""}}],
            "Locomo-0:2": [{"record": {"query": "unlabelled distractor", "answer": ""}}],
        }
        result = evaluate_memorybench_retrieval(rows, retrieved, k=5)
        self.assertEqual(result["metrics"]["evidence_precision_at_k"], 1.0)
        self.assertEqual(result["metrics"]["eligible_query_count"], 1)
        self.assertEqual(result["metrics"]["no_gold_evidence_query_count"], 1)

    def test_locomo_turn_parser_extracts_speaker_messages(self):
        prompt = "\n".join((
            "Conversation:",
            "Speaker Caroline says : I paint every week.",
            "Speaker Melanie says : I read books.",
            "Question: What does Caroline do?",
        ))
        turns = _parse_locomo_turns(prompt)
        self.assertEqual(len(turns), 2)
        self.assertEqual(turns[0]["speaker"], "Caroline")
        self.assertEqual(turns[1]["text"], "I read books.")

    def test_memorybench_corpus_parser_reads_sessions_and_dia_ids(self):
        payload = {
            "conversation": {
                "speaker_a": "Caroline",
                "speaker_b": "Melanie",
                "session_1": [
                    {"speaker": "Caroline", "dia_id": "D1:1", "text": "I paint every week."},
                    {"speaker": "Melanie", "dia_id": "D1:2", "text": "I read books."},
                ],
                "session_2": [
                    {"speaker": "Caroline", "dia_id": "D2:1", "text": "I play the violin."},
                ],
            }
        }
        rows = [{"text": __import__("json").dumps(payload)}]
        turns = _parse_locomo_corpus_rows(rows)
        self.assertEqual(len(turns), 3)
        self.assertEqual(turns[0]["dia_id"], "D1:1")
        self.assertEqual(turns[1]["speaker"], "Melanie")
        self.assertEqual(turns[2]["text"], "I play the violin.")

    def test_ifstruct_validator_checks_schema_wrapper_count_and_extra_keys(self):
        schema = {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"name": {"type": "string"}},
                "required": ["name"],
                "additionalProperties": False,
            },
        }
        row = {
            "doc_id": 7, "output_format": "json",
            "top_level_count": "[1, 2]", "top_level_key": "items",
            "require_wrapper_key": True, "require_code_block": False,
            "require_no_commentary": True, "json_schema": schema,
        }
        passed = evaluate_ifstruct_response('{"items":[{"name":"Mộc"}]}', row)
        failed = evaluate_ifstruct_response('{"items":[{"name":"Mộc","extra":true}]}', row)
        self.assertTrue(passed["passed"], passed)
        self.assertFalse(failed["passed"])
        self.assertTrue(any("unexpected property" in error for error in failed["errors"]))

    def test_ifstruct_allows_additional_properties_when_schema_does_not_forbid_them(self):
        from tools.run_moc_hf_benchmarks import _schema_errors
        schema = {"type": "object", "properties": {"name": {"type": "string"}}}
        self.assertEqual(_schema_errors({"name": "Mộc", "extra": True}, schema), [])

    def test_ifstruct_enforces_explicit_additional_properties_false(self):
        from tools.run_moc_hf_benchmarks import _schema_errors
        schema = {
            "type": "object",
            "properties": {"name": {"type": "string"}},
            "additionalProperties": False,
        }
        self.assertTrue(any(
            "unexpected property extra" in error
            for error in _schema_errors({"name": "Mộc", "extra": True}, schema)
        ))

    def test_ifstruct_reports_unsupported_schema_keywords_instead_of_silently_passing(self):
        from tools.run_moc_hf_benchmarks import _schema_errors
        errors = _schema_errors(["a"], {
            "type": "array",
            "contains": {"type": "string"},
        })
        self.assertTrue(any("unsupported JSON Schema keyword contains" in error for error in errors))

    def test_ifstruct_yaml_code_block_is_parsed_and_validated(self):
        row = {
            "doc_id": 4, "output_format": "yaml", "top_level_count": "1",
            "top_level_key": "", "require_wrapper_key": False,
            "require_code_block": True, "require_no_commentary": True,
            "json_schema": '{"type":"array","items":{"type":"string"}}',
        }
        result = evaluate_ifstruct_response(chr(10).join(("```yaml", "- valid", "```")), row)
        self.assertTrue(result["passed"], result)

    def test_ifstruct_rejects_unrequested_code_fences(self):
        row = {
            "doc_id": 5, "output_format": "json", "top_level_count": "1",
            "top_level_key": "", "require_wrapper_key": False,
            "require_code_block": False, "require_no_commentary": False,
            "json_schema": '{"type":"array","items":{"type":"string"}}',
        }
        result = evaluate_ifstruct_response(chr(10).join(("```json", '["ok"]', "```")), row)
        self.assertFalse(result["passed"])
        self.assertIn("unexpected_code_block", result["errors"])

    def test_ifstruct_rows_report_binary_pass_rate(self):
        rows = [{
            "doc_id": 3, "output_format": "json", "top_level_count": "1",
            "top_level_key": "", "require_wrapper_key": False,
            "require_code_block": False, "require_no_commentary": True,
            "json_schema": '{"type":"array","items":{"type":"string"}}',
        }]
        result = evaluate_ifstruct_rows(rows, {"3": '["ok"]'})
        self.assertEqual(result["metrics"]["binary_pass_rate"], 1.0)

    def test_gsm8k_scores_dispatcher_answers_and_abstentions_separately(self):
        rows = [
            {"id": "supported", "question": "What is 6+4?", "answer": "6+4=10\\n#### 10"},
            {"id": "unsupported", "question": "A word problem with several steps.", "answer": "#### 21"},
        ]
        result = evaluate_gsm8k_rows(rows)
        metrics = result["metrics"]
        self.assertEqual(metrics["query_count"], 2)
        self.assertEqual(metrics["answered_count"], 1)
        self.assertEqual(metrics["abstained_count"], 1)
        self.assertEqual(metrics["exact_match_count"], 1)
        self.assertEqual(metrics["exact_match_accuracy"], 0.5)
        self.assertEqual(metrics["answer_parse_rate"], 0.5)
        self.assertEqual(result["cases"][1]["dispatch_status"], "no_computation_intent")

    def test_gsm8k_gold_parser_handles_commas_and_fractions(self):
        result = evaluate_gsm8k_rows([
            {"question": "Calculate 1/2", "answer": "#### 0.5"},
            {"question": "What is 1+1?", "answer": "#### 2"},
        ])
        self.assertEqual(result["metrics"]["query_count"], 2)
        self.assertEqual(result["metrics"]["exact_match_count"], 2)

    def test_vifactcheck_deduplicates_source_articles(self):
        rows = [
            {"annotation_id": 10, "Url": "https://example.org/a",
             "Statement": "Claim one", "Context": "Article body A"},
            {"annotation_id": 11, "Url": "https://example.org/a",
             "Statement": "Claim two", "Context": "Article body A continued"},
        ]
        docs, cases = build_vifactcheck(rows, "https://huggingface.co/datasets/example")
        self.assertEqual(len(docs), 1)
        self.assertEqual(len(cases), 2)
        self.assertEqual(cases[0]["relevant_records"][0]["id"],
                         cases[1]["relevant_records"][0]["id"])
        self.assertIn("Article body A continued", docs[0]["text"])
        self.assertEqual(docs[0]["sourceUrl"], "https://example.org/a")

    def test_fastvilr_uses_positive_qrels(self):
        corpus = [
            {"_id": "doc-1", "title": "One", "text": "First article"},
            {"_id": "doc-2", "title": "Two", "text": "Second article"},
        ]
        queries = [
            {"_id": "q-1", "text": "What is in the first article?"},
            {"_id": "q-2", "text": "No positive label"},
        ]
        qrels = [
            {"query-id": "q-1", "corpus-id": "doc-1", "score": 1},
            {"query-id": "q-1", "corpus-id": "doc-2", "score": 0},
        ]
        docs, cases = build_fastvilr(corpus, queries, qrels, "https://example.org", 2)
        self.assertEqual({item["id"] for item in docs}, {"doc-1", "doc-2"})
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["relevant_records"][0]["id"], "doc-1")


    def test_scifact_uses_official_positive_test_qrels(self):
        corpus = [
            {"_id": "101", "title": "Paper A", "text": "Abstract A"},
            {"_id": "102", "title": "Paper B", "text": "Abstract B"},
        ]
        queries = [
            {"_id": "7", "text": "Claim about paper A"},
            {"_id": "8", "text": "Claim about paper B"},
        ]
        qrels = [
            {"query-id": 7, "corpus-id": 101, "score": 1},
            {"query-id": 7, "corpus-id": 102, "score": 0},
            {"query-id": 8, "corpus-id": 102, "score": 1},
        ]
        docs, cases = build_scifact(
            corpus, queries, qrels, "https://example.org/corpus",
            "https://example.org/qrels", 1,
        )
        self.assertEqual(len(docs), 2)
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["relevant_records"][0]["id"], "101")
        self.assertEqual(docs[0]["rightsNote"], "Evaluation-only snapshot; upstream license: CC-BY-SA-4.0")


    def test_beir_nfcorpus_uses_official_test_qrels_and_string_ids(self):
        corpus = [
            {"_id": "MED-1", "title": "Nutrition paper", "text": "Nutritional evidence"},
            {"_id": "MED-2", "title": "Other paper", "text": "Unrelated evidence"},
        ]
        queries = [{"_id": "PLAIN-2", "text": "What is the nutrition evidence?"}]
        qrels = [
            {"query-id": "PLAIN-2", "corpus-id": "MED-1", "score": 2},
            {"query-id": "PLAIN-2", "corpus-id": "MED-2", "score": 0},
        ]
        docs, cases = build_scifact(
            corpus, queries, qrels, "https://example.org/nfcorpus",
            "https://example.org/nfcorpus-qrels", 1, group="nfcorpus-official-test-qrels",
        )
        self.assertEqual(len(docs), 2)
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["group"], "nfcorpus-official-test-qrels")
        self.assertEqual(cases[0]["relevant_records"][0]["id"], "MED-1")

    def test_beir_fiqa_normalizes_numeric_qrels_ids(self):
        corpus = [
            {"_id": 566392, "title": "Finance article", "text": "Financial document"},
            {"_id": 65404, "title": "Other article", "text": "Unrelated document"},
        ]
        queries = [{"_id": 8, "text": "A financial question"}]
        qrels = [
            {"query-id": 8, "corpus-id": 566392, "score": 1},
            {"query-id": 8, "corpus-id": 65404, "score": 0},
        ]
        docs, cases = build_scifact(
            corpus, queries, qrels, "https://example.org/fiqa",
            "https://example.org/fiqa-qrels", 1, group="fiqa-official-test-qrels",
        )
        self.assertEqual(len(docs), 2)
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["group"], "fiqa-official-test-qrels")
        self.assertEqual(cases[0]["relevant_records"][0]["id"], "566392")

    def test_ragbench_sentence_keys_resolve_to_document_indexes(self):
        row = {
            "all_relevant_sentence_keys": ["0a", "2b", "10c", "99a", "bad"],
            "sentence_support_information": [
                {"supporting_sentence_keys": ["1a", "2c"]}
            ],
        }
        self.assertEqual(ragbench_relevant_indexes(row, 11), {0, 1, 2, 10})

    def test_ragbench_builds_labels_from_supporting_sentence_keys(self):
        rows = [{
            "id": "rag-1",
            "question": "Which source supports the answer?",
            "documents": ["irrelevant document", "supporting document"],
            "all_relevant_sentence_keys": ["1a"],
        }]
        docs, cases = build_ragbench(rows, "https://example.org/ragbench")
        self.assertEqual(len(docs), 2)
        self.assertEqual(len(cases), 1)
        self.assertEqual(cases[0]["relevant_records"][0]["id"], docs[1]["id"])

    def test_hotpotqa_maps_supporting_titles_to_context_documents(self):
        rows = [{
            "id": "hop-1",
            "question": "A multi-hop query?",
            "context": {
                "title": ["Distractor", "First support", "Second support"],
                "sentences": [["noise"], ["fact one"], ["fact two"]],
            },
            "supporting_facts": {
                "title": ["First support", "Second support"],
                "sent_id": [0, 0],
            },
        }]
        docs, cases = build_hotpotqa(rows, "https://example.org/hotpotqa")
        self.assertEqual(len(docs), 3)
        self.assertEqual(len(cases), 1)
        self.assertEqual(
            {item["id"] for item in cases[0]["relevant_records"]},
            {docs[1]["id"], docs[2]["id"]},
        )

    def test_labels_match_the_temporary_corpus_identity_path(self):
        docs, cases = build_vifactcheck([{
            "annotation_id": 1, "Url": "https://example.org/a",
            "Statement": "Claim", "Context": "Evidence",
        }], "https://example.org")
        self.assertTrue(docs)
        self.assertEqual(cases[0]["relevant_records"][0]["paths"], ["corpus.jsonl"])


if __name__ == "__main__":
    unittest.main()
