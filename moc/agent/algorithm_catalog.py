"""Machine-readable inventory of Mộc's pre-core algorithm capabilities."""
from __future__ import annotations

ALGORITHM_CATALOG_VERSION = "moc.algorithm-foundation.v2"
RUNTIME_REQUIREMENTS = {
    "python": "3.10+",
    "dependencies": "standard-library-only",
    "llm": False,
    "gpu": False,
    "pretrained_weights": False,
}

CAPABILITIES = (
    {"id": "probability.bayesian_update", "module": "probabilistic_algorithms", "stage": "primitive"},
    {"id": "probability.beta_binomial", "module": "probabilistic_algorithms", "stage": "primitive"},
    {"id": "classification.multinomial_naive_bayes", "module": "probabilistic_algorithms", "stage": "primitive"},
    {"id": "calibration.platt_logistic", "module": "probabilistic_algorithms", "stage": "primitive"},
    {"id": "evidence.likelihood_fusion", "module": "evidence_algorithms", "stage": "primitive"},
    {"id": "ranking.reciprocal_rank_fusion", "module": "evidence_algorithms", "stage": "primitive"},
    {"id": "uncertainty.entropy", "module": "uncertainty_algorithms", "stage": "primitive"},
    {"id": "uncertainty.monte_carlo_summary", "module": "uncertainty_algorithms", "stage": "primitive"},
    {"id": "retrieval.bm25f", "module": "retrieval_algorithms", "stage": "primitive"},
    {"id": "retrieval.tfidf_cosine", "module": "retrieval_algorithms", "stage": "primitive"},
    {"id": "retrieval.fuzzy_text", "module": "retrieval_algorithms", "stage": "primitive"},
    {"id": "graph.shortest_path", "module": "graph_algorithms", "stage": "primitive"},
    {"id": "graph.connected_components", "module": "graph_algorithms", "stage": "primitive"},
    {"id": "graph.pagerank", "module": "graph_algorithms", "stage": "primitive"},
    {"id": "reasoning.three_valued_logic", "module": "reasoning_algorithms", "stage": "primitive"},
    {"id": "reasoning.forward_chaining", "module": "reasoning_algorithms", "stage": "primitive"},
    {"id": "reasoning.claim_evidence_mapping", "module": "reasoning_algorithms", "stage": "primitive"},
    {"id": "learning.deterministic_split", "module": "learning_algorithms", "stage": "primitive"},
    {"id": "evaluation.calibration_metrics", "module": "learning_algorithms", "stage": "primitive"},
    {"id": "evaluation.ranking_metrics", "module": "learning_algorithms", "stage": "primitive"},
    {"id": "learning.drift_detection", "module": "learning_algorithms", "stage": "primitive"},
    {"id": "data.canonical_fingerprint", "module": "data_quality_algorithms", "stage": "primitive"},
    {"id": "data.path_safety", "module": "data_quality_algorithms", "stage": "primitive"},
    {"id": "data.duplicate_detection", "module": "data_quality_algorithms", "stage": "primitive"},
    {"id": "data.schema_validation", "module": "data_quality_algorithms", "stage": "primitive"},
)

def capability_catalog():
    """Return detached copies so callers cannot mutate the canonical inventory."""
    return {
        "version": ALGORITHM_CATALOG_VERSION,
        "runtime": dict(RUNTIME_REQUIREMENTS),
        "capability_count": len(CAPABILITIES),
        "capabilities": [dict(item) for item in CAPABILITIES],
        "promotion_status": "pre_core_algorithm_foundation",
        "production_integrated": False,
    }
