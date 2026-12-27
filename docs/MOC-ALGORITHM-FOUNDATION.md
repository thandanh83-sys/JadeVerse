# Mộc Algorithm Foundation

## Objective
Build and validate algorithmic capabilities before promoting stable groups into
independent cognitive cores. These are primitives, not cores, and are not wired
into production answer generation in this phase.

## Algorithm families
| Module | Capabilities |
|---|---|
| probabilistic_algorithms.py | Bayesian update, Beta-Binomial posterior, Multinomial Naive Bayes, Platt logistic calibration |
| evidence_algorithms.py | Dependence-aware likelihood fusion, evidence-ID deduplication, weighted Reciprocal Rank Fusion |
| uncertainty_algorithms.py | Shannon entropy, Brier score, Wilson interval, explicit Monte Carlo draw summaries |
| retrieval_algorithms.py | Vietnamese Unicode tokenization, BM25F, TF-IDF, cosine, Jaccard, character n-grams, Levenshtein |
| graph_algorithms.py | Bounded BFS, shortest path, connected components, PageRank |
| reasoning_algorithms.py | Three-valued logic, explicit Horn-rule forward chaining, claim-evidence mapping |
| learning_algorithms.py | Classification metrics, expected calibration error, deterministic split, PSI, feedback rates |
| deterministic_algorithms.py | Existing search, range-query, string, bit, exact combinatorial and indexing utilities |

## Capability boundaries
- BM25F and TF-IDF are lexical algorithms, not semantic understanding.
- PageRank measures graph structure, never evidence truth or source reliability.
- Forward chaining derives only from explicit facts and rules supplied by a caller.
- Claim-evidence mapping checks linkage, not semantic entailment.
- Likelihood fusion requires canonical evidence IDs and dependence groups; it retains the strongest signal per declared group.
- Naive Bayes and Platt outputs are estimates. Calibration requires calibration data and independent held-out evaluation.
- ECE, Brier score and classification metrics evaluate supplied predictions against supplied labels; they do not validate label quality.
- Group related works, editions, duplicate sources and author variants before splitting to avoid benchmark leakage.
- PSI is a drift indicator for bounded [0,1] scores, not proof that drift is harmful.
- No algorithm autonomously creates or approves literary facts.

## Engineering constraints
Python standard library only. No LLM, external inference API, GPU or pretrained weights.
Algorithms must be deterministic for identical inputs. Future integrations must retain
evidence identifiers, model/config versions and data provenance.

## Promotion gates
1. Unit tests and static checks pass.
2. Complexity and performance are measured on representative corpus sizes.
3. Calibration and ranking are evaluated on separate, leakage-controlled datasets.
4. Provenance, versioning, audit and failure behavior are specified.
5. Stable primitives may then be grouped into Probabilistic, Retrieval, Graph,
   Reasoning, Evidence, Uncertainty and Learning/Evaluation cores.
6. Core integration requires explicit contracts and regression tests; it must not
   silently rewrite source records or reinterpret graph centrality as truth.
