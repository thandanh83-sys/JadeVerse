"""Versioned inventory and allowlisted dispatcher for Mộc's deterministic algorithms.

Dispatch is explicit and domain-scoped. A callable capability is not automatically
part of the production retrieval ranker: Store v1.2 remains the sole literary
ranking authority, and evaluation/learning utilities remain offline diagnostics.
"""
from __future__ import annotations

from dataclasses import asdict, is_dataclass
from fractions import Fraction
from typing import Any, Mapping

ALGORITHM_CATALOG_VERSION = "moc.algorithm-foundation.v2.5"
RUNTIME_REQUIREMENTS = {
    "python": "3.10+",
    "dependencies": "standard-library-only",
    "llm": False,
    "gpu": False,
    "pretrained_weights": False,
}

CAPABILITIES = (
    {"id":"probability.bayesian_update","module":"probabilistic_algorithms","stage":"diagnostic"},
    {"id":"probability.beta_binomial","module":"probabilistic_algorithms","stage":"diagnostic"},
    {"id":"classification.multinomial_naive_bayes","module":"probabilistic_algorithms","stage":"offline_classification"},
    {"id":"calibration.platt_logistic","module":"probabilistic_algorithms","stage":"offline_calibration"},
    {"id":"evidence.likelihood_fusion","module":"evidence_algorithms","stage":"evidence_diagnostic"},
    {"id":"evidence.claim_coverage","module":"evidence_algorithms","stage":"evidence_audit"},
    {"id":"evidence.polarity_conflict_detection","module":"evidence_algorithms","stage":"evidence_audit"},
    {"id":"ranking.reciprocal_rank_fusion","module":"evidence_algorithms","stage":"candidate_diagnostic"},
    {"id":"uncertainty.entropy","module":"uncertainty_algorithms","stage":"diagnostic"},
    {"id":"uncertainty.brier_score","module":"uncertainty_algorithms","stage":"offline_evaluation"},
    {"id":"uncertainty.wilson_interval","module":"uncertainty_algorithms","stage":"offline_evaluation"},
    {"id":"uncertainty.monte_carlo_summary","module":"uncertainty_algorithms","stage":"offline_evaluation"},
    {"id":"text.unicode_normalization","module":"text_algorithms","stage":"input_utility"},
    {"id":"text.search_normalization","module":"text_algorithms","stage":"input_utility"},
    {"id":"text.tokenization","module":"text_algorithms","stage":"query_utility"},
    {"id":"text.character_ngrams","module":"text_algorithms","stage":"query_utility"},
    {"id":"text.jaccard_similarity","module":"text_algorithms","stage":"candidate_diagnostic"},
    {"id":"text.weighted_jaccard","module":"text_algorithms","stage":"candidate_diagnostic"},
    {"id":"text.term_frequency","module":"text_algorithms","stage":"query_utility"},
    {"id":"text.cosine_similarity","module":"text_algorithms","stage":"candidate_diagnostic"},
    {"id":"text.alias_expansion","module":"text_algorithms","stage":"query_utility"},
    {"id":"query.deterministic_planning","module":"query_algorithms","stage":"query_utility"},
    {"id":"query.classify_shape","module":"query_algorithms","stage":"query_utility"},
    {"id":"query.extract_exact_phrases","module":"query_algorithms","stage":"query_utility"},
    {"id":"retrieval.bm25f","module":"retrieval_algorithms","stage":"candidate_diagnostic"},
    {"id":"retrieval.tfidf","module":"retrieval_algorithms","stage":"candidate_diagnostic"},
    {"id":"ranking.minmax_normalization","module":"ranking_algorithms","stage":"candidate_diagnostic"},
    {"id":"ranking.weighted_feature_score","module":"ranking_algorithms","stage":"candidate_diagnostic"},
    {"id":"ranking.maximal_marginal_relevance","module":"ranking_algorithms","stage":"candidate_diagnostic"},
    {"id":"ranking.rank_biased_overlap","module":"ranking_algorithms","stage":"offline_evaluation"},
    {"id":"graph.adjacency","module":"graph_algorithms","stage":"graph_utility"},
    {"id":"graph.breadth_first_distances","module":"graph_algorithms","stage":"graph_utility"},
    {"id":"graph.shortest_path","module":"graph_algorithms","stage":"graph_utility"},
    {"id":"graph.connected_components","module":"graph_algorithms","stage":"graph_diagnostic"},
    {"id":"graph.pagerank","module":"graph_algorithms","stage":"graph_diagnostic"},
    {"id":"reasoning.three_valued_logic","module":"reasoning_algorithms","stage":"reasoning_utility"},
    {"id":"reasoning.forward_chaining","module":"reasoning_algorithms","stage":"reasoning_utility"},
    {"id":"reasoning.multi_rule_provenance","module":"reasoning_algorithms","stage":"reasoning_audit"},
    {"id":"reasoning.bounded_completion_status","module":"reasoning_algorithms","stage":"reasoning_audit"},
    {"id":"reasoning.claim_evidence_mapping","module":"reasoning_algorithms","stage":"evidence_audit"},
    {"id":"thinking.explicit_deduction_pipeline","module":"cognitive_algorithms","stage":"computation_utility"},
    {"id":"thinking.claim_evidence_audit","module":"cognitive_algorithms","stage":"evidence_audit"},
    {"id":"calculation.exact_fraction_arithmetic","module":"cognitive_algorithms","stage":"computation"},
    {"id":"calculation.linear_equation_solver","module":"cognitive_algorithms","stage":"computation"},
    {"id":"calculation.safe_expression_parser","module":"cognitive_algorithms","stage":"computation"},
    {"id":"validation.sha256","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"validation.unicode_integrity","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"validation.safe_relative_path","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"validation.record_ids","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"validation.source_identity","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"validation.completeness","module":"validation_algorithms","stage":"ingestion_audit"},
    {"id":"source.content_fingerprint","module":"source_algorithms","stage":"ingestion_audit"},
    {"id":"source.family_key","module":"source_algorithms","stage":"ingestion_audit"},
    {"id":"source.duplicate_content_groups","module":"source_algorithms","stage":"ingestion_audit"},
    {"id":"source.family_collision_detection","module":"source_algorithms","stage":"ingestion_audit"},
    {"id":"feedback.beta_posterior","module":"feedback_algorithms","stage":"offline_diagnostic"},
    {"id":"feedback.ucb1","module":"feedback_algorithms","stage":"offline_diagnostic"},
    {"id":"feedback.preference_update","module":"feedback_algorithms","stage":"offline_diagnostic"},
    {"id":"evaluation.precision_recall_mrr_ndcg","module":"benchmark_algorithms","stage":"offline_evaluation"},
    {"id":"evaluation.expected_calibration_error","module":"benchmark_algorithms","stage":"offline_evaluation"},
    {"id":"learning.classification_metrics","module":"learning_algorithms","stage":"offline_evaluation"},
    {"id":"learning.deterministic_split","module":"learning_algorithms","stage":"offline_evaluation"},
    {"id":"learning.drift_detection","module":"learning_algorithms","stage":"offline_diagnostic"},
    {"id":"learning.feedback_rate","module":"learning_algorithms","stage":"offline_diagnostic"},
    {"id":"algorithm.search_and_range_queries","module":"deterministic_algorithms","stage":"computation_utility"},
)

DISPATCHABLE_CAPABILITIES = frozenset(item["id"] for item in CAPABILITIES)


def _json_safe(value: Any) -> Any:
    """Convert algorithm outputs to deterministic JSON-compatible values."""
    if is_dataclass(value) and not isinstance(value, type):
        return _json_safe(asdict(value))
    if isinstance(value, Fraction):
        return {
            "numerator": value.numerator,
            "denominator": value.denominator,
            "exact": str(value.numerator) if value.denominator == 1
                     else f"{value.numerator}/{value.denominator}",
        }
    if isinstance(value, Mapping):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (tuple, list)):
        return [_json_safe(item) for item in value]
    if isinstance(value, (set, frozenset)):
        return [_json_safe(item) for item in sorted(value, key=str)]
    return value


def run_capability(capability_id: str, inputs: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Execute one allowlisted algorithm with explicit, caller-supplied inputs.

    This is not a fan-out pipeline. The caller selects a capability whose domain
    matches the task. Candidate and diagnostic rankers do not replace Store v1.2;
    calibration/learning/evaluation operations require supplied labelled samples.
    """
    if not isinstance(capability_id, str) or not capability_id.strip():
        raise ValueError("capability_id must be a non-empty string")
    if inputs is None:
        payload: dict[str, Any] = {}
    elif isinstance(inputs, Mapping):
        payload = dict(inputs)
    else:
        raise TypeError("inputs must be a mapping")

    from . import (
        benchmark_algorithms, cognitive_algorithms, deterministic_algorithms,
        evidence_algorithms, feedback_algorithms, graph_algorithms,
        learning_algorithms, probabilistic_algorithms, query_algorithms,
        ranking_algorithms, reasoning_algorithms, retrieval_algorithms,
        source_algorithms, text_algorithms, uncertainty_algorithms,
        validation_algorithms,
    )

    def rules_from(rows: Any) -> list[reasoning_algorithms.Rule]:
        if not isinstance(rows, (list, tuple)):
            raise TypeError("rules must be a list of rule mappings")
        result = []
        for row in rows:
            if isinstance(row, reasoning_algorithms.Rule):
                result.append(row)
            elif isinstance(row, Mapping):
                result.append(reasoning_algorithms.Rule(
                    str(row.get("rule_id", "")),
                    tuple(str(item) for item in row.get("requires", ())),
                    str(row.get("produces", "")),
                ))
            else:
                raise TypeError("each rule must be a mapping or Rule")
        return result

    def search_and_ranges(data: dict[str, Any]) -> Any:
        action = str(data.pop("action", "")).strip().lower()
        if action in {"binary_search", "interpolation_search", "jump_search"}:
            function = {
                "binary_search": deterministic_algorithms.binary_search,
                "interpolation_search": deterministic_algorithms.interpolation_search,
                "jump_search": deterministic_algorithms.jump_search,
            }[action]
            return function(data["values"], data["target"])
        if action == "sparse_table":
            table = deterministic_algorithms.SparseTable(
                data["values"], mode=str(data.get("mode", "min"))
            )
            return table.query(int(data["left"]), int(data["right"]))
        if action == "fenwick_range_sum":
            tree = deterministic_algorithms.FenwickTree(data["values"])
            return tree.range_sum(int(data["start"]), int(data["end"]))
        if action == "lowest_set_bit32":
            return deterministic_algorithms.lowest_set_bit_index_32(int(data["value"]))
        if action == "popcount32":
            return deterministic_algorithms.popcount32(int(data["value"]))
        if action == "z_algorithm":
            return deterministic_algorithms.z_algorithm(str(data["text"]))
        if action == "kmp_prefix_function":
            return deterministic_algorithms.kmp_prefix_function(str(data["pattern"]))
        if action == "row_major_offset":
            return deterministic_algorithms.row_major_offset(data["indices"], data["dimensions"])
        if action == "exact_binomial_probability":
            return deterministic_algorithms.exact_binomial_probability(
                int(data["n"]), int(data["k"]), data["p"]
            )
        raise ValueError(f"unsupported search/range action: {action or 'missing'}")

    def forward(data: dict[str, Any]) -> dict[str, Any]:
        return reasoning_algorithms.forward_chain(
            data.get("facts", ()), rules_from(data.get("rules", ())),
            max_rounds=int(data.get("max_rounds", 20)),
            max_facts=int(data.get("max_facts", 10000)),
        )

    def naive_bayes(data: dict[str, Any]) -> dict[str, Any]:
        model = probabilistic_algorithms.MultinomialNaiveBayes(
            alpha=float(data.get("alpha", 1.0))
        )
        model.fit(data["documents"], data["labels"])
        document = str(data["document"])
        return {
            "prediction": model.predict(document),
            "probabilities": model.predict_proba(document),
            "classes": list(model.classes_),
            "training_document_count": len(data["documents"]),
            "persistence": "none",
        }

    def platt(data: dict[str, Any]) -> dict[str, Any]:
        model = probabilistic_algorithms.PlattCalibrator.fit(
            data["scores"], data["labels"],
            l2=float(data.get("l2", 1e-4)),
            max_iter=int(data.get("max_iter", 100)),
            tolerance=float(data.get("tolerance", 1e-9)),
        )
        result = {"slope": model.slope, "intercept": model.intercept,
                  "fitted": model.fitted, "persistence": "none"}
        if "predict_scores" in data:
            result["predictions"] = [model.predict(item) for item in data["predict_scores"]]
        return result

    def likelihood_fusion(data: dict[str, Any]) -> dict[str, Any]:
        signals = [
            item if isinstance(item, evidence_algorithms.LikelihoodSignal)
            else evidence_algorithms.LikelihoodSignal(
                evidence_id=str(item["evidence_id"]),
                likelihood_ratio=float(item["likelihood_ratio"]),
                dependence_group=str(item["dependence_group"]),
                source_family=str(item.get("source_family", "")),
            )
            for item in data.get("signals", ())
        ]
        return evidence_algorithms.fuse_likelihood_signals(float(data["prior"]), signals)

    def three_valued(data: dict[str, Any]) -> str:
        operation = str(data.get("operation", "and")).lower()
        values = data.get("values", ())
        if operation == "and":
            return reasoning_algorithms.three_valued_and(values)
        if operation == "or":
            return reasoning_algorithms.three_valued_or(values)
        raise ValueError("operation must be 'and' or 'or'")

    def evaluation_metrics(data: dict[str, Any]) -> dict[str, Any]:
        ranked = [str(item) for item in data["ranked"]]
        relevant = {str(item) for item in data["relevant"]}
        k = int(data.get("k", 5))
        grades = data.get("relevance")
        if grades is None:
            grades = {item: 1.0 for item in relevant}
        return {
            "precision_at_k": benchmark_algorithms.precision_at_k(ranked, relevant, k),
            "recall_at_k": benchmark_algorithms.recall_at_k(ranked, relevant, k),
            "reciprocal_rank": benchmark_algorithms.reciprocal_rank(ranked, relevant),
            "ndcg_at_k": benchmark_algorithms.ndcg_at_k(ranked, grades, k),
            "metric_scope": "offline_labelled_evaluation",
        }

    handlers = {
        "probability.bayesian_update": lambda d: probabilistic_algorithms.bayesian_update(
            d["prior"], d["likelihood_true"], d["likelihood_false"]),
        "probability.beta_binomial": lambda d: probabilistic_algorithms.beta_binomial_posterior(
            d["successes"], d["failures"], alpha=d.get("alpha", 1.0), beta=d.get("beta", 1.0)),
        "classification.multinomial_naive_bayes": naive_bayes,
        "calibration.platt_logistic": platt,
        "evidence.likelihood_fusion": likelihood_fusion,
        "evidence.claim_coverage": lambda d: evidence_algorithms.assess_evidence_coverage(
            d["claim_ids"], d["evidence_by_claim"]),
        "evidence.polarity_conflict_detection": lambda d: evidence_algorithms.detect_claim_polarity_conflicts(
            d.get("observations", ())),
        "ranking.reciprocal_rank_fusion": lambda d: evidence_algorithms.reciprocal_rank_fusion(
            d["rankings"], k=int(d.get("k", 60)), weights=d.get("weights")),
        "uncertainty.entropy": lambda d: uncertainty_algorithms.binary_entropy(
            d["probability"], base=d.get("base", 2.0)),
        "uncertainty.brier_score": lambda d: uncertainty_algorithms.brier_score(
            d["probabilities"], d["outcomes"]),
        "uncertainty.wilson_interval": lambda d: uncertainty_algorithms.wilson_interval(
            d["successes"], d["trials"], z=d.get("z", 1.959963984540054)),
        "uncertainty.monte_carlo_summary": lambda d: uncertainty_algorithms.monte_carlo_summary(
            d["samples"]),
        "text.unicode_normalization": lambda d: text_algorithms.normalize_unicode(
            d["text"], form=str(d.get("form", "NFC"))),
        "text.search_normalization": lambda d: text_algorithms.normalize_search_text(d["text"]),
        "text.tokenization": lambda d: text_algorithms.tokenize(
            d["text"], keep_numbers=bool(d.get("keep_numbers", True))),
        "text.character_ngrams": lambda d: text_algorithms.character_ngrams(
            d["text"], n=int(d.get("n", 3))),
        "text.jaccard_similarity": lambda d: text_algorithms.jaccard_similarity(
            d["left"], d["right"]),
        "text.weighted_jaccard": lambda d: text_algorithms.weighted_jaccard(
            d["left"], d["right"]),
        "text.term_frequency": lambda d: text_algorithms.term_frequency(d["text"]),
        "text.cosine_similarity": lambda d: text_algorithms.cosine_similarity(
            d["left"], d["right"]),
        "text.alias_expansion": lambda d: text_algorithms.expand_query_terms(
            d["query"], d.get("aliases", {})),
        "query.deterministic_planning": lambda d: asdict(query_algorithms.build_query_plan(
            d["query"], aliases=d.get("aliases"),
            requested_fields=d.get("requested_fields", ("title", "author", "body")))),
        "query.classify_shape": lambda d: query_algorithms.classify_query_shape(d["query"]),
        "query.extract_exact_phrases": lambda d: query_algorithms.extract_exact_phrases(d["query"]),
        "retrieval.bm25f": lambda d: retrieval_algorithms.bm25f(
            d["query"], d["documents"], fields=d.get("fields"),
            k1=d.get("k1", 1.5), b=d.get("b", 0.75)),
        "retrieval.tfidf": lambda d: retrieval_algorithms.tfidf_vectors(d["documents"]),
        "ranking.minmax_normalization": lambda d: ranking_algorithms.minmax_normalize(d["values"]),
        "ranking.weighted_feature_score": lambda d: ranking_algorithms.weighted_score(
            d["features"], d["weights"]),
        "ranking.maximal_marginal_relevance": lambda d: ranking_algorithms.maximal_marginal_relevance(
            d["candidates"], d["relevance"], d["terms"],
            lambda_relevance=d.get("lambda_relevance", 0.7), limit=d.get("limit")),
        "ranking.rank_biased_overlap": lambda d: ranking_algorithms.rank_biased_overlap(
            d["left"], d["right"], persistence=d.get("persistence", 0.9)),
        "graph.adjacency": lambda d: graph_algorithms.adjacency_from_edges(
            d["edges"], directed=bool(d.get("directed", True))),
        "graph.breadth_first_distances": lambda d: graph_algorithms.breadth_first_distances(
            d["graph"], d["start"], max_depth=d.get("max_depth", 3)),
        "graph.shortest_path": lambda d: graph_algorithms.shortest_path(
            d["graph"], d["start"], d["target"], max_depth=d.get("max_depth", 6)),
        "graph.connected_components": lambda d: graph_algorithms.connected_components(d["graph"]),
        "graph.pagerank": lambda d: graph_algorithms.pagerank(
            d["graph"], damping=d.get("damping", 0.85),
            iterations=d.get("iterations", 50), tolerance=d.get("tolerance", 1e-10)),
        "reasoning.three_valued_logic": three_valued,
        "reasoning.forward_chaining": forward,
        "reasoning.multi_rule_provenance": lambda d: forward(d)["derivation_sources"],
        "reasoning.bounded_completion_status": lambda d: {
            key: forward(d)[key] for key in ("complete", "termination", "rounds", "facts")
        },
        "reasoning.claim_evidence_mapping": lambda d: reasoning_algorithms.compare_claims(
            d["claim_ids"], d["supported_by"]),
        "thinking.explicit_deduction_pipeline": lambda d: cognitive_algorithms.run_cognitive_pipeline(
            facts=d.get("facts", ()), rules=rules_from(d.get("rules", ())),
            calculations=d.get("calculations", ()), equations=d.get("equations", ()),
            claim_ids=d.get("claim_ids", ()), supported_by=d.get("supported_by"),
            max_rounds=d.get("max_rounds", 20), max_facts=d.get("max_facts", 10000)),
        "thinking.claim_evidence_audit": lambda d: evidence_algorithms.assess_evidence_coverage(
            d["claim_ids"], d["evidence_by_claim"]),
        "calculation.exact_fraction_arithmetic": lambda d: cognitive_algorithms.evaluate_expression(
            d["expression"]),
        "calculation.linear_equation_solver": lambda d: cognitive_algorithms.solve_linear_equation(
            d["equation"], variable=d.get("variable", "x")),
        "calculation.safe_expression_parser": lambda d: cognitive_algorithms.evaluate_expression(
            d["expression"]),
        "validation.sha256": lambda d: validation_algorithms.sha256_text(d["text"]),
        "validation.unicode_integrity": lambda d: validation_algorithms.inspect_unicode(d["text"]),
        "validation.safe_relative_path": lambda d: validation_algorithms.validate_relative_source_path(d["path"]),
        "validation.record_ids": lambda d: validation_algorithms.audit_record_ids(d["records"]),
        "validation.source_identity": lambda d: validation_algorithms.audit_source_identity(
            d["record_id"], d["source_path"], d["source_id"], d["repository_path"]),
        "validation.completeness": lambda d: validation_algorithms.completeness_ratio(
            d["required_fields"], d["record"]),
        "source.content_fingerprint": lambda d: source_algorithms.content_fingerprint(d["text"]),
        "source.family_key": lambda d: source_algorithms.source_family_key(
            source_id=d.get("source_id", ""), source_path=d.get("source_path", ""),
            publisher=d.get("publisher", "")),
        "source.duplicate_content_groups": lambda d: source_algorithms.group_duplicate_content(
            d["records"]),
        "source.family_collision_detection": lambda d: source_algorithms.detect_source_family_collisions(
            d["records"]),
        "feedback.beta_posterior": lambda d: feedback_algorithms.posterior_from_feedback(
            d["positive"], d["negative"],
            prior_alpha=d.get("prior_alpha", 1.0), prior_beta=d.get("prior_beta", 1.0)),
        "feedback.ucb1": lambda d: feedback_algorithms.upper_confidence_bound(
            d["counts"], d["rewards"], total_observations=d.get("total_observations"),
            exploration=d.get("exploration", 2.0)),
        "feedback.preference_update": lambda d: feedback_algorithms.deterministic_feedback_update(
            d.get("current", {}), d.get("positive", ()), d.get("negative", ()),
            step=d.get("step", 0.1), lower=d.get("lower", -1.0), upper=d.get("upper", 1.0)),
        "evaluation.precision_recall_mrr_ndcg": evaluation_metrics,
        "evaluation.expected_calibration_error": lambda d: benchmark_algorithms.expected_calibration_error(
            d["probabilities"], d["outcomes"], bins=d.get("bins", 10)),
        "learning.classification_metrics": lambda d: learning_algorithms.classification_metrics(
            d["labels"], d["predictions"]),
        "learning.deterministic_split": lambda d: learning_algorithms.deterministic_split(
            d["items"], test_fraction=d.get("test_fraction", 0.2), salt=d.get("salt", "moc-split-v1")),
        "learning.drift_detection": lambda d: learning_algorithms.population_stability_index(
            d["reference"], d["current"], bins=d.get("bins", 10), epsilon=d.get("epsilon", 1e-6)),
        "learning.feedback_rate": lambda d: learning_algorithms.feedback_rate(
            d["successes"], d["failures"]),
        "algorithm.search_and_range_queries": search_and_ranges,
    }

    handler = handlers.get(capability_id)
    if handler is None:
        raise KeyError(f"unknown or unavailable capability: {capability_id}")
    result = handler(payload)
    return {
        "version": ALGORITHM_CATALOG_VERSION,
        "capability_id": capability_id,
        "status": "completed",
        "result": _json_safe(result),
        "execution_policy": "explicit_on_demand",
        "production_ranker_modified": False,
    }


def capability_catalog():
    return {
        "version": ALGORITHM_CATALOG_VERSION,
        "runtime": dict(RUNTIME_REQUIREMENTS),
        "capability_count": len(CAPABILITIES),
        "dispatchable_capability_count": len(DISPATCHABLE_CAPABILITIES),
        "all_capabilities_dispatchable": len(DISPATCHABLE_CAPABILITIES) == len(CAPABILITIES),
        "capabilities": [
            {**dict(item), "dispatchable": item["id"] in DISPATCHABLE_CAPABILITIES}
            for item in CAPABILITIES
        ],
        "promotion_status": "pre_core_algorithm_foundation",
        "dispatch_status": "all_catalogued_capabilities_have_allowlisted_handlers",
        "execution_policy": "explicit_on_demand_by_domain",
        "production_integrated": False,
        "production_invariants": [
            "Store v1.2 remains the sole Python literary ranker",
            "DataHub remains mandatory ON in normal retrieval",
            "offline evaluation requires supplied labels",
            "feedback and calibration estimates are not ground truth",
            "no model weights or external inference are used",
        ],
    }
