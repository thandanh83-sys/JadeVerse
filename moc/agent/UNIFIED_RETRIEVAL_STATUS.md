# MỘC UNIFIED RETRIEVAL — IMPLEMENTATION STATUS

Updated: 2026-12-26  
Repository: `thandanh83-sys/JadeVerse`  
Target branch: `main`

## Architecture

The Python Local Agent now exposes one canonical `results` stream. Existing
`literary_evidence`, `internal_references`, and `conversation_context`
fields remain typed compatibility projections, not independent ranking engines.

Candidate identity is `(source_store, canonical_id)`. Duplicate hits merge
`matched_branches` and `provenance`; score comparisons never cross evidence
lanes. Literary evidence remains separate from repository files and turns.

## P0 — Implemented and CI-verified

- Exact and normalized ID/title candidate retrieval.
- Exact official literary source/content/metadata path retrieval.
- Internal repository path and filename retrieval in an isolated lane.
- DataHub-backed metadata candidate lookup over the canonical local
  `knowledge` records: author, genre, edition, verification status and
  record kind. This adapter enriches candidates; it does not create a second
  corpus or ranker.
- Unified candidate merge and deterministic deduplication.
- Provenance and matched-branch preservation.
- Evidence lane isolation.
- Regression tests retain the frozen Store v1.2 scorer.

Metadata-only candidates do not receive an invented relevance bonus. Exact
ID/title keep the existing exact anchor; all other literary relevance scores
remain owned by Store v1.2.

## P1 — Implemented and CI-verified

- Query normalization and deterministic routing.
- At most three query variants.
- Vietnamese and English relationship/path intent vocabulary.
- Graph path mode uses up to three hops when requested by supported intent
  terms or multiple seeds.
- Graph traversal uses only `verified=1` edges and deterministic BFS visited
  handling.
- Cross-branch candidate deduplication and provenance.
- Per-branch latency and hit diagnostics.
- Store v1.2 receives the existing per-record feedback counts and one shared
  query timestamp; feedback and time decay are not bypassed by unified search.
- Cross-turn context indexes prior query, answer and intent while remaining in
  the isolated conversation evidence lane.

## P2 — Evaluation and observability foundation implemented

- Added `moc/agent/evaluation.py` for labelled offline Recall@K,
  Precision@K, MRR, NDCG@K, coverage, zero-evidence rate and latency.
- Added tests for the metric calculations and literary-lane filtering.
- Added per-branch and total retrieval latency diagnostics.
- Added CLI entry point: `python -m moc.agent --db <sqlite-path> --evaluate-retrieval --benchmark <labels.jsonl>`.
  Each non-empty JSONL line must contain `query` and non-empty `relevant_ids`.
  Evaluation does not auto-ingest data or modify ranking.

**Not yet measured:** corpus-level Recall@K, Precision@K, MRR, NDCG@K and
DataHub recall gain. These require a reviewed query-to-relevant-record
ground-truth dataset. The runtime reports DataHub recall gain as
`null / not_measured_without_ground_truth`; it must not fabricate a zero or
a positive gain.

## First GitHub benchmark run — seed set only

Run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51892796081  
Commit under test: `6bf12a673e20a003a96e644d9886444703c6682a`  
Artifact: `moc-retrieval-benchmark-report` (30-day retention).

The workflow ingested 618 literary records (314 files read; 49 empty
placeholders skipped) and evaluated 8 exact-title queries. The benchmark labels
use full source-specific canonical IDs (`path#id`), so multiple catalog,
analysis and text representations of the same work are separately relevant.

Observed seed metrics:

| Metric | Result |
|---|---:|
| MRR | 1.000 |
| Coverage | 1.000 |
| Zero-evidence rate | 0.000 |
| Recall@1 | 0.375 |
| Recall@3 / @5 / @8 | 1.000 |
| Precision@1 | 1.000 |
| Precision@3 | 0.917 |
| Precision@5 | 0.550 |
| Precision@8 | 0.344 |
| NDCG@1 / @3 / @5 / @8 | 1.000 |
| Mean latency | 308.29 ms |
| Median latency | 339.70 ms |
| Maximum latency | 371.03 ms |

These results are an exact-title smoke baseline, not a representative quality
claim. The labels are source-record-level and deliberately count each
source-specific representation; the 8 queries do not test paraphrase, typo,
long-tail, graph, cross-turn or adversarial retrieval. DataHub recall gain
remains unmeasured because a no-DataHub paired baseline has not yet been run.

## Store v1.2 freeze

`moc/agent/store.py` remains the sole literary scoring implementation.
FTS5 generates candidates; Python Store v1.2 computes BM25-MML scores.
Exact anchors, verification/completeness multipliers, feedback, Q10 and
deterministic tie-breaks remain in the frozen scorer. Internal files and
conversation turns are not scored as literary records.

## Latest verified CI

Implementation commit: `73f4291a3825d325f315452372e1fe1eb5aa66b6`  
Workflow run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51892251843

- Unit/regression tests: 99 passed.
- Literary ingestion: 618 records.
- Data files: 314 read; 49 empty placeholders correctly reported; 363 files found.
- Repository index: 649/649 tracked files indexed; 0 read errors.
- Focused unified query for Nguyễn Trãi: SUCCESS.
- That single CI smoke query reported 546.804 ms total: 523.211 ms literary
  pipeline, 22.862 ms DataHub metadata scan, 0.059 ms internal-file lane and
  0.032 ms conversation lane. This is one observation, not a latency benchmark
  or a percentile claim.
- Offline benchmark CLI test: SUCCESS; real corpus metrics remain unmeasured until
  a reviewed ground-truth label set is supplied.

Subsequent automated manifest commits may advance `main` without rerunning the
Python workflow. The code commit above is the latest implementation commit
with a fully successful Mộc Local Agent workflow at the time of this report.

## Remaining acceptance work

1. Build and review a representative labelled benchmark covering exact,
   metadata, typo, full-text, graph and cross-turn queries.
2. Run the evaluation harness against the complete corpus and publish
   Recall@K, Precision@K, MRR, NDCG@K, coverage and latency distributions.
3. Measure DataHub recall gain against a clearly defined no-DataHub baseline.
4. Profile larger corpora and optimize metadata scans only when measurements
   show a bottleneck.
5. Validate the separate JavaScript website DataHub and Python Local Agent
   data adapters against the same source records; they are separate runtimes,
   not one shared in-memory engine.

No corpus text is automatically repaired, no missing literary text is
fabricated, and no retrieval score is a literary-quality judgment.
