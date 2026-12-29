"""Tests for the Hugging Face benchmark adapters; no network access is used."""
from __future__ import annotations

import unittest

from tools.run_moc_hf_benchmarks import (
    build_fastvilr, build_hotpotqa, build_ragbench, build_scifact, build_vifactcheck,
    evaluate_gsm8k_rows, ragbench_relevant_indexes, benchmark_classification_rows,
)


class HuggingFaceBenchmarkAdapterTests(unittest.TestCase):

    def test_complete_inventory_classifies_all_ten_benchmarks_without_fake_scores(self):
        rows = benchmark_classification_rows()
        self.assertEqual(len(rows), 10)
        by_name = {row["benchmark"]: row for row in rows}
        self.assertEqual(by_name["vifactcheck"]["status"], "supported")
        self.assertEqual(by_name["fastvilr"]["evaluator"], "qrels_document_retrieval")
        self.assertEqual(by_name["RAGTruth"]["status"], "requires_adapter")
        self.assertEqual(by_name["MemoryBench"]["category"], "personal_memory")
        self.assertEqual(by_name["scifact"]["status"], "supported")
        self.assertEqual(by_name["GSM8K"]["status"], "supported")
        self.assertEqual(by_name["GSM8K"]["evaluator"], "deterministic_computation_exact_match")
        self.assertEqual(by_name["GSM8K"]["evaluator"], "deterministic_computation_exact_match")
        self.assertEqual(by_name["MMLU-Pro"]["status"], "not_applicable")
        self.assertEqual(by_name["IFStruct"]["evaluator"], "schema_and_constraint_validation")
        self.assertEqual(
            sum(row["status"] == "supported" for row in rows), 6
        )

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
