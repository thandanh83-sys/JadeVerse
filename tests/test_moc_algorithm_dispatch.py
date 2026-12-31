from __future__ import annotations

import json
import unittest

from moc.agent.algorithm_catalog import (
    CAPABILITIES,
    capability_catalog,
    run_capability,
)
from moc.agent.cognitive_orchestrator import CognitiveOrchestrator


class AlgorithmDispatchTests(unittest.TestCase):
    def test_every_catalogued_capability_has_an_executable_allowlisted_path(self):
        payloads = {
            "probability.bayesian_update": {
                "prior": 0.5, "likelihood_true": 0.8, "likelihood_false": 0.2,
            },
            "probability.beta_binomial": {"successes": 3, "failures": 1},
            "classification.multinomial_naive_bayes": {
                "documents": ["hoa sen dep", "con meo"], "labels": ["poetry", "animal"],
                "document": "hoa sen",
            },
            "calibration.platt_logistic": {
                "scores": [-2.0, -1.0, 1.0, 2.0], "labels": [0, 0, 1, 1],
            },
            "evidence.likelihood_fusion": {"prior": 0.5, "signals": []},
            "evidence.claim_coverage": {
                "claim_ids": ["c1"], "evidence_by_claim": {"c1": ["e1"]},
            },
            "evidence.polarity_conflict_detection": {"observations": []},
            "ranking.reciprocal_rank_fusion": {"rankings": [["a", "b"], ["b", "a"]]},
            "uncertainty.entropy": {"probability": 0.5},
            "uncertainty.brier_score": {"probabilities": [0.8], "outcomes": [1]},
            "uncertainty.wilson_interval": {"successes": 8, "trials": 10},
            "uncertainty.monte_carlo_summary": {"samples": [1.0, 2.0, 3.0]},
            "text.unicode_normalization": {"text": "Đại Việt"},
            "text.search_normalization": {"text": "Đại Việt"},
            "text.tokenization": {"text": "Đại Việt 2026"},
            "text.character_ngrams": {"text": "moc local", "n": 3},
            "text.jaccard_similarity": {"left": ["a", "b"], "right": ["b", "c"]},
            "text.weighted_jaccard": {"left": {"a": 1.0}, "right": {"a": 0.5}},
            "text.term_frequency": {"text": "hoa sen hoa"},
            "text.cosine_similarity": {"left": {"a": 1.0}, "right": {"a": 0.5}},
            "text.alias_expansion": {"query": "poem", "aliases": {"poem": ["poetry"]}},
            "query.deterministic_planning": {"query": "phân tích bài thơ Đồng chí"},
            "query.classify_shape": {"query": "tác giả Nguyễn Trãi là ai"},
            "query.extract_exact_phrases": {"query": 'Tìm "Nam quốc sơn hà" trong kho'},
            "retrieval.bm25f": {
                "query": "hoa sen", "documents": [
                    {"id": "w1", "title": "Hoa sen", "author": "A", "body": "hoa sen"},
                    {"id": "w2", "title": "Con mèo", "author": "B", "body": "con mèo"},
                ],
            },
            "retrieval.tfidf": {"documents": ["hoa sen", "con meo"]},
            "ranking.minmax_normalization": {"values": [0.2, 0.6, 1.0]},
            "ranking.weighted_feature_score": {
                "features": {"title": 1.0, "body": 0.5},
                "weights": {"title": 3.0, "body": 1.0},
            },
            "ranking.maximal_marginal_relevance": {
                "candidates": ["a", "b"], "relevance": {"a": 1.0, "b": 0.5},
                "terms": {"a": ["hoa"], "b": ["meo"]},
            },
            "ranking.rank_biased_overlap": {"left": ["a", "b"], "right": ["a", "c"]},
            "graph.adjacency": {"edges": [["a", "b"], ["b", "c"]], "directed": True},
            "graph.breadth_first_distances": {
                "graph": {"a": ["b"], "b": ["c"], "c": []}, "start": "a",
            },
            "graph.shortest_path": {
                "graph": {"a": ["b"], "b": ["c"], "c": []}, "start": "a", "target": "c",
            },
            "graph.connected_components": {"graph": {"a": ["b"], "b": [], "c": []}},
            "graph.pagerank": {"graph": {"a": ["b"], "b": ["a", "c"], "c": []}},
            "reasoning.three_valued_logic": {"operation": "and", "values": ["true", "unknown"]},
            "reasoning.forward_chaining": {
                "facts": ["a"], "rules": [{"rule_id": "r1", "requires": ["a"], "produces": "b"}],
            },
            "reasoning.multi_rule_provenance": {
                "facts": ["a"], "rules": [{"rule_id": "r1", "requires": ["a"], "produces": "b"}],
            },
            "reasoning.bounded_completion_status": {"facts": ["a"], "rules": []},
            "reasoning.claim_evidence_mapping": {
                "claim_ids": ["c1"], "supported_by": {"c1": ["e1"]},
            },
            "thinking.explicit_deduction_pipeline": {
                "facts": ["a"], "rules": [{"rule_id": "r1", "requires": ["a"], "produces": "b"}],
                "calculations": ["1/3 + 1/6"], "equations": ["2*x = 10"],
            },
            "thinking.claim_evidence_audit": {
                "claim_ids": ["c1"], "evidence_by_claim": {"c1": ["e1"]},
            },
            "calculation.exact_fraction_arithmetic": {"expression": "1/3 + 1/6"},
            "calculation.linear_equation_solver": {"equation": "2*x = 10"},
            "calculation.safe_expression_parser": {"expression": "(2 + 3) * 4"},
            "validation.sha256": {"text": "source"},
            "validation.unicode_integrity": {"text": "Văn bản Việt Nam."},
            "validation.safe_relative_path": {"path": "data/works/item.json"},
            "validation.record_ids": {"records": [{"id": "one"}, {"id": "two"}]},
            "validation.source_identity": {
                "record_id": "works.json#one", "source_path": "works.json",
                "source_id": "one", "repository_path": "data/works.json",
            },
            "validation.completeness": {
                "required_fields": ["title", "author"], "record": {"title": "Hoa sen", "author": "A"},
            },
            "source.content_fingerprint": {"text": "Một văn bản nguồn."},
            "source.family_key": {"source_id": "source-1"},
            "source.duplicate_content_groups": {
                "records": [
                    {"id": "one", "body": "same text"},
                    {"id": "two", "body": "same text"},
                ],
            },
            "source.family_collision_detection": {"records": []},
            "feedback.beta_posterior": {"positive": 3, "negative": 1},
            "feedback.preference_update": {
                "current": {"short": 0.0}, "positive": ["short"], "negative": ["long"],
            },
            "feedback.ucb1": {"counts": {"a": 2}, "rewards": {"a": 1.5}},
            "evaluation.precision_recall_mrr_ndcg": {
                "ranked": ["a", "b"], "relevant": ["a"], "k": 2,
            },
            "evaluation.expected_calibration_error": {
                "probabilities": [0.9, 0.1], "outcomes": [1, 0],
            },
            "learning.classification_metrics": {"labels": [1, 0], "predictions": [1, 0]},
            "learning.deterministic_split": {"items": ["a", "b", "c"], "test_fraction": 0.3},
            "learning.drift_detection": {"reference": [0.1, 0.2, 0.3], "current": [0.2, 0.3, 0.4]},
            "learning.feedback_rate": {"successes": 4, "failures": 1},
            "algorithm.search_and_range_queries": {
                "action": "binary_search", "values": [1, 3, 5, 7], "target": 5,
            },
        }

        catalog_ids = {item["id"] for item in CAPABILITIES}
        self.assertEqual(set(payloads), catalog_ids)
        for capability_id, payload in payloads.items():
            with self.subTest(capability=capability_id):
                result = run_capability(capability_id, payload)
                self.assertEqual(result["status"], "completed")
                self.assertEqual(result["capability_id"], capability_id)
                self.assertFalse(result["production_ranker_modified"])
                json.dumps(result, ensure_ascii=False)

    def test_catalog_reports_dispatch_readiness_without_claiming_production_ranker_promotion(self):
        report = capability_catalog()
        self.assertEqual(report["dispatchable_capability_count"], report["capability_count"])
        self.assertTrue(report["all_capabilities_dispatchable"])
        self.assertEqual(report["dispatch_status"], "all_catalogued_capabilities_have_allowlisted_handlers")
        self.assertEqual(report["execution_policy"], "explicit_on_demand_by_domain")
        self.assertFalse(report["production_integrated"])

    def test_unknown_capability_and_invalid_input_are_rejected(self):
        with self.assertRaises(KeyError):
            run_capability("not.a.real.capability", {})
        with self.assertRaises(TypeError):
            run_capability("calculation.safe_expression_parser", ["1+1"])

    def test_store_ranker_boundary_is_explicit(self):
        result = run_capability(
            "ranking.maximal_marginal_relevance",
            {"candidates": ["a"], "relevance": {"a": 1.0}, "terms": {"a": []}},
        )
        self.assertEqual(result["execution_policy"], "explicit_on_demand")
        self.assertFalse(result["production_ranker_modified"])

    def test_orchestrator_exposes_the_allowlisted_dispatch(self):
        result = CognitiveOrchestrator.execute_capability(
            "calculation.exact_fraction_arithmetic", {"expression": "2/3 + 1/3"}
        )
        self.assertEqual(result["result"]["exact"], "1")


if __name__ == "__main__":
    unittest.main()
