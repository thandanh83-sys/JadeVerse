# Mộc Algorithm Foundation — Pre-Core Stage

## Architectural decision

Build and validate a broad, reusable algorithm and capability library first. Do not promote modules into cognitive cores, connect primitives to production answer generation, or make Store the architectural boundary until the foundation passes correctness, performance, provenance, and regression gates.

Store is a data/index adapter, not the owner of Mộc's capabilities. Foundation algorithms must be callable with plain Python values and must not import Store, SQLite, the local agent, or the orchestrator.

## Algorithm families

| Module | Algorithms and capabilities |
|---|---|
| `probabilistic_algorithms.py` | Bayes update, Beta-Binomial posterior, Multinomial Naive Bayes, Platt logistic calibration |
| `evidence_algorithms.py` | Dependence-group likelihood fusion, evidence-ID deduplication, weighted Reciprocal Rank Fusion, claim-evidence coverage and explicit polarity-conflict detection |
| `uncertainty_algorithms.py` | Shannon entropy, Brier score, Wilson interval, Monte Carlo sample summaries |
| `retrieval_algorithms.py` | Corpus-level BM25F and TF-IDF vector construction |
| `learning_algorithms.py` | Classification metrics, deterministic train/test split, PSI drift indicator, feedback rate and calibration diagnostics |
| `algorithm_catalog.py` | Versioned machine-readable capability inventory and runtime constraints |
| `text_algorithms.py` | Unicode normalization, tokenization, character n-grams, Jaccard, weighted Jaccard, cosine similarity, explicit alias expansion |
| `query_algorithms.py` | Exact-phrase extraction, conservative query-shape classification, deterministic query plans |
| `ranking_algorithms.py` | Min-max normalization, weighted feature scoring, Maximal Marginal Relevance, Rank-Biased Overlap |
| `graph_algorithms.py` | Bounded BFS, shortest path, connected components, deterministic PageRank |
| `reasoning_algorithms.py` | Three-valued logic, explicit Horn-rule forward chaining, claim/evidence mapping |
| `cognitive_algorithms.py` | Explicit deduction pipeline, exact rational arithmetic, safe arithmetic-expression parser, one-variable linear-equation solver, claim/evidence audit |
| `validation_algorithms.py` | SHA-256, Unicode diagnostics, relative-path safety, duplicate-ID audit, source-identity audit, completeness ratio |
| `source_algorithms.py` | Normalized content fingerprints, source-family keys, duplicate-content and source-family collision reports |
| `feedback_algorithms.py` | Beta posterior from feedback, UCB1 exploration score, bounded deterministic preference update |
| `benchmark_algorithms.py` | Precision@K, Recall@K, MRR, nDCG@K, Expected Calibration Error |
| `deterministic_algorithms.py` | Binary/interpolation/jump search, sparse table, Fenwick tree, KMP/Z algorithms, bit operations, exact binomial probability |

## Thinking and calculation pipeline

The new `cognitive_algorithms.py` composes independent primitives in a fixed, inspectable order:

1. Accept caller-supplied facts, explicit rules, claims, evidence mappings and calculation expressions.
2. Apply bounded positive-Horn forward chaining; preserve the legacy primary-rule mapping while exposing every supporting rule, an ordered derivation trace, and an explicit fixed-point / resource-limit termination state.
3. Evaluate arithmetic using exact `Fraction` values; never call `eval` or execute user code.
4. Solve one-variable linear equations and explicitly report unique, identity or inconsistent cases.
5. Map claims to evidence IDs and report structural coverage without asserting semantic entailment.
6. Return stages, intermediate outputs and limitations as a machine-readable trace. Calculation batches and deduction facts/rules are bounded; reaching a configured deduction limit is reported as partial rather than complete.

This is a deterministic reasoning-and-calculation capability, not free-form human-like thought. The natural-language computation dispatcher is reachable from LocalAgent for explicit arithmetic and supported equation/domain requests; the general fact/rule/evidence pipeline remains an explicit orchestrator capability and is not automatically applied to literary prose. It does not invent premises, infer semantic truth from keyword overlap, or silently convert a numerical score into confidence in a claim.

## Capability boundaries

- Query planning proposes deterministic retrieval strategies; it does not claim to understand intent with statistical certainty.
- Ranking algorithms compare candidates; their scores are not probabilities or evidence.
- Graph algorithms describe connectivity and centrality; PageRank is not source quality or truth.
- Symbolic reasoning only derives conclusions from explicit caller-supplied rules. It preserves all rule provenance and never treats a resource-limited partial pass as a fixed point.
- The exact arithmetic projection may omit a floating-point decimal when the rational result exceeds finite float range; the exact numerator/denominator remains authoritative.
- The calculation parser accepts numeric literals and a bounded arithmetic grammar only; names, function calls, imports and arbitrary code are rejected.
- The linear solver handles affine one-variable equations only; nonlinear systems are outside its declared scope.
- Exact arithmetic validates the calculation over supplied inputs, not the real-world correctness or meaning of those inputs.
- Claim/evidence mapping measures structural coverage; it does not establish that a source entails a claim.
- Source fingerprints identify normalized-content duplicates; they never merge, delete, or certify records.
- Feedback models user interaction, not ground-truth relevance.
- Evidence polarity conflicts are structural reports from explicit labels and source-family IDs; they do not determine which source is correct.
- Benchmark metrics measure against supplied labels; they do not certify the labels themselves.
- Validation reports diagnose data and provenance; they do not silently repair or overwrite records.

## Non-negotiable safeguards

- This algorithm-only phase does not modify Store internals or ranking.
- Foundation modules do not import Store, SQLite, or the production agent.
- A posterior, classifier output, centrality value, rank score or feedback signal is never promoted into evidence of truth.
- Duplicate records and mirrored editions do not count as independent sources.
- Bayesian fusion requires caller-declared dependence groups; the algorithm cannot infer independence.
- Naive Bayes outputs are not calibrated truth probabilities.
- Platt calibration requires a calibration set and separate held-out evaluation.
- Monte Carlo summaries do not imply a valid sampling model; callers must supply justified draws.
- No LLM, external AI API, GPU, model weights, or third-party Python dependency is required.

## Promotion gates before any core is created

1. Unit and boundary tests for every algorithm family.
2. Property tests for invariants: normalized probabilities, ranking determinism, graph reachability, Unicode preservation, and stable hashes.
3. Cross-module contract tests and reproducibility checks.
4. Performance benchmarks on representative repository corpus sizes.
5. Independent calibration and held-out evaluation wherever statistical claims are made.
6. Security and provenance review for source IDs, paths, duplicate source families and prompt-like text.
7. Regression proof that the isolated foundation does not alter production-agent behavior.
8. Capability overlap and dependency analysis to determine natural core boundaries.

Only after all gates pass should stable capabilities be grouped into cognitive cores. Core design must follow measured capability boundaries, not preselected Store modules.
