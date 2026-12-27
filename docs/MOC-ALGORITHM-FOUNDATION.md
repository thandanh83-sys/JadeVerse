# Mộc Algorithm Foundation — Pre-Core Stage

## Architectural decision

Build and validate a broad, reusable algorithm and capability library first. Do not promote modules into cognitive cores, wire them into the production orchestrator, or connect these primitives to production answer generation until the foundation passes correctness, performance, provenance, and regression gates.

Store is a data/index adapter, not the architectural boundary or owner of Mộc's capabilities. Foundation algorithms must be callable with plain Python values and must not import Store, SQLite, the local agent, or the orchestrator.

## Algorithm families

| Module | Algorithms and capabilities |
|---|---|
| `probabilistic_algorithms.py` | Bayes update, Beta-Binomial posterior, Multinomial Naive Bayes, Platt logistic calibration |
| `evidence_algorithms.py` | Dependence-group likelihood fusion, evidence-ID deduplication, weighted Reciprocal Rank Fusion |
| `uncertainty_algorithms.py` | Shannon entropy, Brier score, Wilson interval, Monte Carlo sample summaries |
| `retrieval_algorithms.py` | Corpus-level BM25F and TF-IDF vector construction, reusing shared text primitives |
| `learning_algorithms.py` | Classification metrics, deterministic train/test split, PSI drift indicator, feedback rate and calibration diagnostics |
| `algorithm_catalog.py` | Versioned machine-readable capability inventory and runtime constraints |
| `text_algorithms.py` | Unicode normalization, tokenization, character n-grams, Jaccard, weighted Jaccard, cosine similarity, explicit alias expansion |
| `query_algorithms.py` | Exact-phrase extraction, conservative query-shape classification, deterministic query plans |
| `ranking_algorithms.py` | Min-max normalization, weighted feature scoring, Maximal Marginal Relevance, Rank-Biased Overlap |
| `graph_algorithms.py` | Bounded BFS, shortest path, connected components, deterministic PageRank |
| `reasoning_algorithms.py` | Three-valued logic, explicit Horn-rule forward chaining, claim/evidence mapping |
| `validation_algorithms.py` | SHA-256, Unicode diagnostics, relative-path safety, duplicate-ID audit, source-identity audit, completeness ratio |
| `source_algorithms.py` | Normalized content fingerprints, source-family keys, duplicate-content and source-family collision reports |
| `feedback_algorithms.py` | Beta posterior from feedback, UCB1 exploration score, bounded deterministic preference update |
| `benchmark_algorithms.py` | Precision@K, Recall@K, MRR, nDCG@K, Expected Calibration Error |\n| `deterministic_algorithms.py` | Binary/interpolation/jump search, sparse table, Fenwick tree, KMP/Z algorithms, bit operations, exact binomial probability |\n| `algorithm_catalog.py` | Versioned machine-readable inventory of algorithms, capabilities and runtime constraints |
| `tests/test_moc_probability_algorithms.py` | Regression tests for probability and evidence primitives |
| `tests/test_moc_algorithm_foundation.py` | Tests for text, ranking, graph, symbolic reasoning and data validation |
| `tests/test_moc_extended_algorithms.py` | Tests for query planning, feedback, source identity and benchmark metrics |\n| `tests/test_moc_algorithm_families.py` | Tests for BM25F, TF-IDF, classification and learning/evaluation primitives |
| `tests/test_moc_algorithm_families.py` | Tests for BM25F, TF-IDF and learning/evaluation primitives |

## Capability boundaries

- Query planning proposes deterministic retrieval strategies; it does not claim to understand intent with statistical certainty.
- Ranking algorithms compare candidates; their scores are not probabilities or evidence.
- Graph algorithms describe connectivity and centrality; PageRank is not source quality or truth.
- Symbolic reasoning only derives conclusions from explicit caller-supplied rules and preserves rule provenance.
- Source fingerprints identify exact normalized-content duplicates; they never merge, delete, or certify records.
- Feedback models user interaction, not ground-truth relevance.
- Benchmark metrics measure against supplied labels; they do not certify the labels themselves.
- Validation reports diagnose data and provenance; they do not silently repair or overwrite records.

## Non-negotiable safeguards

- This algorithm-only phase does not modify Store internals. Store is treated as a legacy data/index adapter, not the architecture boundary; future replacement or migration is evaluated independently with data-integrity and regression tests.
- Foundation modules do not import Store, SQLite, or the production agent.
- A posterior, classifier output, centrality value, rank score or feedback signal is never promoted into evidence of truth.
- Duplicate records and mirrored editions do not count as independent sources.
- Bayesian fusion requires caller-declared dependence groups; the algorithm cannot infer independence.
- Naive Bayes outputs are not calibrated truth probabilities.
- Platt calibration requires a calibration set and separate held-out evaluation.
- Monte Carlo summaries do not imply a valid sampling model; callers must supply justified draws.
- All algorithms are deterministic for identical inputs, except when a future explicitly specified sampler is introduced.
- No LLM, external AI API, GPU, model weights, or third-party Python dependency is required.

## Promotion gates before any core is created

1. Unit and boundary tests for every algorithm family.
2. Property tests for invariants: normalized probabilities, ranking determinism, graph reachability, Unicode preservation, and stable hashes.
3. Cross-module contract tests and reproducibility checks.
4. Performance benchmarks on representative repository corpus sizes.
5. Independent calibration and held-out evaluation wherever statistical claims are made.
6. Security and provenance review for source IDs, paths, duplicate source families and prompt-like text.
7. Regression proof that the isolated foundation has no side effects on the current production agent; this is a temporary safety check, not a commitment to preserve legacy Store behavior after a separately validated migration.
8. Capability overlap and dependency analysis to determine natural core boundaries.

Only after all gates pass should stable capabilities be grouped into cognitive cores. Core design must follow measured capability boundaries, not preselected Store modules.
