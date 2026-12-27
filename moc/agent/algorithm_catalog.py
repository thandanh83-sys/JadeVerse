"""Versioned machine-readable inventory of Mộc's pre-core algorithm capabilities."""
from __future__ import annotations

ALGORITHM_CATALOG_VERSION = "moc.algorithm-foundation.v2.4"
RUNTIME_REQUIREMENTS = {
    "python": "3.10+",
    "dependencies": "standard-library-only",
    "llm": False,
    "gpu": False,
    "pretrained_weights": False,
}

CAPABILITIES = (
    {"id":"probability.bayesian_update","module":"probabilistic_algorithms","stage":"primitive"},
    {"id":"probability.beta_binomial","module":"probabilistic_algorithms","stage":"primitive"},
    {"id":"classification.multinomial_naive_bayes","module":"probabilistic_algorithms","stage":"primitive"},
    {"id":"calibration.platt_logistic","module":"probabilistic_algorithms","stage":"primitive"},
    {"id":"evidence.likelihood_fusion","module":"evidence_algorithms","stage":"primitive"},
    {"id":"evidence.claim_coverage","module":"evidence_algorithms","stage":"primitive"},
    {"id":"evidence.polarity_conflict_detection","module":"evidence_algorithms","stage":"primitive"},
    {"id":"ranking.reciprocal_rank_fusion","module":"evidence_algorithms","stage":"primitive"},
    {"id":"uncertainty.entropy","module":"uncertainty_algorithms","stage":"primitive"},
    {"id":"uncertainty.brier_score","module":"uncertainty_algorithms","stage":"primitive"},
    {"id":"uncertainty.wilson_interval","module":"uncertainty_algorithms","stage":"primitive"},
    {"id":"uncertainty.monte_carlo_summary","module":"uncertainty_algorithms","stage":"primitive"},
    {"id":"text.unicode_normalization","module":"text_algorithms","stage":"primitive"},
    {"id":"text.alias_expansion","module":"text_algorithms","stage":"primitive"},
    {"id":"query.deterministic_planning","module":"query_algorithms","stage":"primitive"},
    {"id":"retrieval.bm25f","module":"retrieval_algorithms","stage":"primitive"},
    {"id":"retrieval.tfidf","module":"retrieval_algorithms","stage":"primitive"},
    {"id":"ranking.maximal_marginal_relevance","module":"ranking_algorithms","stage":"primitive"},
    {"id":"ranking.rank_biased_overlap","module":"ranking_algorithms","stage":"primitive"},
    {"id":"graph.shortest_path","module":"graph_algorithms","stage":"primitive"},
    {"id":"graph.connected_components","module":"graph_algorithms","stage":"primitive"},
    {"id":"graph.pagerank","module":"graph_algorithms","stage":"primitive"},
    {"id":"reasoning.three_valued_logic","module":"reasoning_algorithms","stage":"primitive"},
    {"id":"reasoning.forward_chaining","module":"reasoning_algorithms","stage":"primitive"},
    {"id":"reasoning.multi_rule_provenance","module":"reasoning_algorithms","stage":"primitive"},
    {"id":"reasoning.bounded_completion_status","module":"reasoning_algorithms","stage":"primitive"},
    {"id":"reasoning.claim_evidence_mapping","module":"reasoning_algorithms","stage":"primitive"},
    {"id":"thinking.explicit_deduction_pipeline","module":"cognitive_algorithms","stage":"composition"},
    {"id":"thinking.claim_evidence_audit","module":"cognitive_algorithms","stage":"composition"},
    {"id":"calculation.exact_fraction_arithmetic","module":"cognitive_algorithms","stage":"primitive"},
    {"id":"calculation.linear_equation_solver","module":"cognitive_algorithms","stage":"primitive"},
    {"id":"calculation.safe_expression_parser","module":"cognitive_algorithms","stage":"primitive"},
    {"id":"validation.source_identity","module":"validation_algorithms","stage":"primitive"},
    {"id":"validation.completeness","module":"validation_algorithms","stage":"primitive"},
    {"id":"source.content_fingerprint","module":"source_algorithms","stage":"primitive"},
    {"id":"source.family_collision_detection","module":"source_algorithms","stage":"primitive"},
    {"id":"feedback.beta_posterior","module":"feedback_algorithms","stage":"primitive"},
    {"id":"feedback.ucb1","module":"feedback_algorithms","stage":"primitive"},
    {"id":"evaluation.precision_recall_mrr_ndcg","module":"benchmark_algorithms","stage":"primitive"},
    {"id":"evaluation.expected_calibration_error","module":"benchmark_algorithms","stage":"primitive"},
    {"id":"learning.classification_metrics","module":"learning_algorithms","stage":"primitive"},
    {"id":"learning.deterministic_split","module":"learning_algorithms","stage":"primitive"},
    {"id":"learning.drift_detection","module":"learning_algorithms","stage":"primitive"},
    {"id":"algorithm.search_and_range_queries","module":"deterministic_algorithms","stage":"primitive"},
)

def capability_catalog():
    return {
        "version": ALGORITHM_CATALOG_VERSION,
        "runtime": dict(RUNTIME_REQUIREMENTS),
        "capability_count": len(CAPABILITIES),
        "capabilities": [dict(item) for item in CAPABILITIES],
        "promotion_status": "pre_core_algorithm_foundation",
        "production_integrated": False,
    }
