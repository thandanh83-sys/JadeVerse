# Mộc Ideal Retrieval — implementation and acceptance contract

Status: implementation contract; quality targets are not yet accepted results.
DataHub policy: mandatory ON in runtime, CI, benchmark, regression and acceptance.
Store policy: Store v1.2 remains frozen and is the only literary scoring formula.

## Design principles

1. DataHub metadata enrichment is mandatory. There is no CLI flag or constructor
   option to disable it. Retrieval diagnostics expose `datahub_enabled=true`.
2. Exact ID and exact repository source path are identity constraints, not
   arbitrary weighted features. A query containing an exact ID/path must resolve
   against the corresponding stored identity and retain provenance.
3. Candidate generation and ranking are evaluated separately. A relevant
   record absent from the candidate set is a candidate-generation miss; a
   relevant record present below rank one is a ranking miss.
4. Store v1.2 continues to calculate literary scores. DataHub adds structured
   candidates and metadata constraints; it does not manufacture a relevance
   score. No uncalibrated ID/PATH/META/BM25/GRAPH/SEM weighted sum is introduced.
5. Only verified Graph edges may support relationship evidence. Unverified
   edges remain audit work and cannot be promoted into confirmed facts.
6. Internal repository files and conversation turns remain separate evidence
   lanes and cannot satisfy literary retrieval labels.
7. Missing or contradictory evidence must lead to an explicit abstention or
   qualified result, not a fabricated answer.

## Metric contract

The evaluator reports distinct measures because a query may legitimately have
multiple relevant source records for one literary work.

- `recall@k` / `record_recall@k`: relevant source-record ID+path pairs found
  in the first K records divided by all labelled relevant source-record pairs.
- `record_hit_rate@k`: fraction of answerable queries with a relevant strict
  ID+source-path record in the first K results.
- `work_hit_rate@k`: fraction of answerable queries with a relevant stable
  work in the first K results.
- `hit_rate@k` (also `hit@k`): query-level success at the case's declared
  `evidence_mode` (record or work).
- `top1_hit_rate`: fraction of answerable queries whose first result is
  relevant at the declared evidence mode.
- `record_mrr` and `work_mrr`: reciprocal rank at strict record and stable
  work level, respectively. `mrr` follows the case's evidence mode.
- `work_recall@k`: relevant stable works found in the first K results divided
  by all labelled relevant works.
- `precision@k`: relevant results divided by the number actually returned
  (adaptive denominator); `precision_strict_k@k` uses fixed K.
- Exact ID and source-path accuracy are reported separately; strict record
  relevance requires ID and the record's own source path to match together.

For a work-level query, the result may be a different source file for the same
stable work. In that case work-level MRR/hit rate can be 1 while strict
ID+path record recall is lower. For a multi-record query, record recall@1 can
also be below 1 even when the first result is relevant. These are distinct
measurement levels, not contradictions. Use work-level metrics for work
discovery and record-level metrics for source-file completeness.

## Optimization sequence

1. Establish the same-commit baseline on the full ingested corpus with DataHub
   ON and preserve the per-query candidate list, first relevant rank, IDs,
   source paths, evidence branches and timings.
2. Classify each miss as ingestion/identity, candidate-generation, evidence
   gate, deduplication, work-collapse, ranking, or evaluator-label error.
3. Fix the earliest failing stage. Do not tune ranking when the correct record
   was never generated as a candidate.
4. Add each reproduced failure as a regression case with independently
   reviewed ID, source path, work ID and answerability labels.
5. Run unit tests, full ingestion, Graph integrity, Feedback audit, all labelled
   retrieval fixtures and real unified-search smoke tests on the same commit.
6. Promote a configuration only when it improves the reviewed holdout set
   without reducing precision, ID/path correctness or abstention accuracy.

## Acceptance gates

The 40-query fixture is a regression seed, not a corpus-wide quality claim.
Expand the reviewed set across exact ID, exact path, title, author, genre,
content phrase, paraphrase, typo, multi-work, multi-file, ambiguous and
unanswerable queries. Keep tuning and holdout labels separate.

Targets on the reviewed acceptance set:

- top1_hit_rate: 100% for answerable single-target queries.
- MRR: 100% only if every answerable query has a relevant first result.
- work_recall@k: 100% at the declared retrieval depth for labelled work sets.
- record_recall@k: 100% only when all labelled source records fit within K.
- exact ID accuracy and source-path accuracy: 100% for their applicable query
  classes.
- precision: 100% for returned evidence in the strict acceptance set.
- false-positive rate: 0%; abstention accuracy: 100% on unanswerable cases.

A target is not a result. Every acceptance claim must include the workflow run,
commit SHA, fixture version, case counts, per-group metrics and failed-case
details. No score is accepted from a different commit or a different label set.

## Current implementation boundary

This change makes DataHub mandatory and clarifies the evaluator's query-level
hit metrics and first relevant rank. It does not claim that Recall@1 has
reached 100%, does not alter Store v1.2, does not create synthetic semantic
embeddings, and does not certify unverified Graph relationships.
