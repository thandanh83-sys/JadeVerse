# MỘC UNIFIED RETRIEVAL — IMPLEMENTATION STATUS

Updated: 2026-12-29
Repository: `thandanh83-sys/JadeVerse`
Target branch: `main`

## Benchmark suite expansion — 2026-12-29

- Retired MMLU-Pro from the active benchmark inventory because closed-book model-knowledge scoring does not test this model-free, evidence-first retrieval runtime. Its old archive mirror is no longer referenced by the active manifest.
- Added pinned BEIR NFCorpus and FiQA datasets, each with separate pinned corpus/query and official test-qrels revisions. NFCorpus expands biomedical/nutrition retrieval coverage; FiQA adds financial question-to-article retrieval.
- Both adapters reuse the existing qrels builder, Local Agent unified retrieval, Store v1.2 scorer and evaluator. No new ranker or score formula was added.
- NFCorpus and FiQA use isolated temporary SQLite corpora with DataHub mandatory ON. Their domain scores measure document retrieval only, not medical or financial advice correctness.
- At this earlier checkpoint the inventory was 8 supported / 3 requiring dedicated evaluators. The later dedicated-evaluator section below supersedes this intermediate status.
- The NFCorpus/FiQA additions did not constitute a benchmark pass until their live reports completed.

## Dedicated evaluator implementation — 2026-12-29

Three previously deferred task families now have separate deterministic evaluators and pinned public test sources:

- **RAGTruth:** `flowaicom/RAGTruth_test` revision `325973ebb4778f85557635e865811c1f2d6ba837`, test splits `qa`, `summarization`, `data2txt`. The runner calls Mộc's actual answer path on the out-of-domain query and measures abstention plus a lexical-overlap support proxy. Official binary labels for the dataset's reference responses are reported separately. The public mirror does not expose annotated character spans; no semantic-entailment or span-F1 claim is made.
- **MemoryBench:** `THUIR/MemoryBench` revision `3acd60a4bd35b43b408f0e6db4c5f1e88df5e96d`, LOCOMO-0 through LOCOMO-9 test configs. Each case seeds dialogue turns through `remember_turn()` in its own temporary SQLite database, then uses `unified_search()` to measure annotated evidence-turn Recall@5 and MRR. This tests the current episodic retrieval lane, not the full continual-feedback or answer-generation suite.
- **IFStruct:** `LiquidAI/ifstruct-v1.0` revision `2e342ca5f2673fb1287411fdbadcdfde82b35682`, default/test. The runner calls Mộc's actual answer path and checks JSON/YAML parsing, JSON Schema types/enums/required fields/numeric and array bounds, exact top-level wrapper/count, code fences and commentary constraints. It measures structural compliance only.

All three use the ordinary Local Agent constructor with DataHub mandatory ON. Their data and memory are isolated in disposable SQLite stores; no benchmark dialogue enters production memory or literary evidence. The YAML parser is installed in CI with PyYAML. No model weights or external AI inference are used.

## Current verified policy and benchmark classification

### DataHub policy — mandatory ON

- Python `UnifiedRetrieval` defaults to `include_datahub_metadata=True`; its public property is read-only.
- The only OFF path is the explicit `datahub_ablation=True` instance used by the paired CI ablation. It is not a production or normal benchmark option.
- Hugging Face benchmark adapters use the normal Local Agent constructor and assert `datahub_policy=mandatory_on`; benchmark corpora remain isolated in temporary SQLite stores.
- The JavaScript RAG path retrieves through the DataHub facade / Mộc capability gateway. Critical DataHub hydration or graph failures stop answer synthesis; retrieval infrastructure failure is not treated as a valid empty result.
- Store v1.2 ranking weights remain frozen. DataHub enriches/constraints candidates; it does not create a second literary ranker.

### Full benchmark inventory

| Benchmark | Capability | Status | Evaluator contract |
|---|---|---|---|
| ViFactCheck | Vietnamese claim-to-source article retrieval | Supported | Article retrieval; not truth classification |
| FastViLR / UIT-ViQuAD2.0 | Labelled document retrieval | Supported | Official qrels: MRR, Recall@K, nDCG |
| RAGBench / HotpotQA | Grounded supporting-document retrieval | Supported | Annotated supporting-document ranking |
| HotpotQA | Multi-hop supporting-document retrieval | Supported | Supporting-fact document ranking on labelled validation |
| SciFact | Scientific evidence retrieval | Supported | Official BEIR test qrels |
| NFCorpus | Biomedical / nutrition evidence retrieval | Supported | Official BEIR test qrels; not medical advice evaluation |
| FiQA | Financial question-to-article retrieval | Supported | Official BEIR test qrels; not financial advice evaluation |
| GSM8K | Deterministic computation | Supported | Exact-match, parse rate and abstention using existing dispatcher; not full natural-language reasoning |
| RAGTruth | Response grounding / abstention | Supported | Actual Mộc answer path, reference response-level labels and lexical-support proxy; not semantic span F1 |
| MemoryBench | Episodic conversation memory | Supported | LOCOMO test-slice evidence-turn Recall@5 and MRR through remember_turn + unified_search |
| IFStruct | Structured-output instruction following | Supported | Actual Mộc output validated against JSON Schema, JSON/YAML and presentation constraints |

**Classification: 11 supported evaluator adapters / 0 deferred / 0 not applicable.** Evaluator coverage does not imply benchmark quality or acceptance; see the explicit scope limits below.

### Latest completed Hugging Face retrieval diagnostic

Mộc Local Agent run [#52447101794](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52447101794) and follow-up [#52447263411](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52447263411) completed successfully. These are capped diagnostic samples, not independent acceptance.

| Adapter | Queries | Corpus docs | MRR | Recall@1 | Recall@3 | Coverage | Zero-evidence | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ViFactCheck | 100 | 93 | 0.7717 | 0.7600 | 0.7800 | 0.79 | 0.21 | 232 ms |
| SciFact | 30 | 5,183 | 0.2000 | 0.2000 | 0.2000 | 0.20 | 0.80 | 3,546 ms |
| FastViLR | 100 | 7,301 | 0.1211 | 0.0500 | 0.1600 | 0.28 | 0.72 | 17,631 ms |
| RAGBench / HotpotQA | 100 | 399 | 0.2663 | 0.1208 | 0.1592 | 0.29 | 0.71 | 868 ms |
| HotpotQA | 100 | 985 | 0.3987 | 0.1750 | 0.2750 | 0.46 | 0.54 | 360 ms |

Priorities from measured evidence:
1. FastViLR: weakest retrieval metrics and highest latency; inspect candidate generation and corpus/query normalization before changing ranking.
2. SciFact: 30 labelled queries and 80% zero-evidence; inspect ingestion and query/corpus compatibility before interpreting its score.
3. RAGBench and HotpotQA: investigate high zero-evidence rates and preserve the distinction between retrieval evidence and answer correctness.
4. Add matching evaluators for RAGTruth, MemoryBench and IFStruct; do not assign retrieval scores to them.

The paired DataHub ablation's 40-case fixture is a harness diagnostic only; its seed labels are not independently human-reviewed. The independent human-reviewed 1,000-case acceptance gate remains open.

## Next implementation gates

- [ ] Implement and test the RAGTruth response-span evaluator against Mộc's actual deterministic answer composer.
- [ ] Implement and test isolated MemoryBench session/temporal-memory evaluation without mixing conversation data into literary evidence.
- [ ] Implement IFStruct's JSON/YAML structural validator and evaluate only actual Mộc outputs; report unsupported formats/outputs as failures or abstentions, never synthesize model responses.
- [ ] Re-run all six supported adapters with DataHub mandatory ON and inspect the generated aggregate report.
- [ ] Improve FastViLR/SciFact/RAGBench/HotpotQA only after reproducing their candidate-generation and zero-evidence diagnostics.
- [ ] Keep the independent 1,000-case human-reviewed acceptance gate and all provenance/graph review gates open until their own evidence passes.

No model-weight training, external AI inference, fabricated labels, automatic literary attribution decisions, or production benchmark-data writes are permitted.

---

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

## P2 — Real-world evaluation and retrieval corrections implemented

- moc/agent/evaluation.py preserves the legacy record metrics and adds normalized recall, hit rate, unique-work recall/precision, NDCG, exact-ID accuracy, source-path accuracy, answer-evidence accuracy, false-positive rates, abstention accuracy and latency.
- Ground truth accepts relevant_records entries with id, path and optional work_id. Legacy relevant_ids remains supported.
- Strict record relevance requires ID and the retrieved record's own primary source path to match together. Linked content_path and metadata_path cannot impersonate separate source records. data/ prefixes and Windows separators are normalized.
- Duplicate retrieved (id, path) pairs are counted once. Distinct source paths for the same work remain distinct record pairs.
- Each query declares evidence_mode: record|work. Answer Evidence Accuracy and the primary False Positive Rate use that intent; both record-level and work-level false-positive rates remain visible separately.
- Benchmark reports include per-group summaries. The JSONL fixture covers natural language, author, work, partial clue, multi-condition, comparison, no-evidence and multi-turn queries.
- The CLI accepts controlled context_seed data so multi-turn cases do not depend on a user's persisted chat history.
- moc/agent/unified_retrieval.py now applies a low-specificity evidence gate, preserves Vietnamese tone distinctions for evidence admission (for example, trắng versus trăng), intersects exact author/genre constraints, propagates work metadata across that work's catalogue/evaluation/text records, resolves follow-up references from prior context, excludes already-cited work IDs for “other work” requests, and suppresses author-profile records from work-list queries.
- Direct metadata matches constrain candidates; DataHub still does not calculate a second ranking score. The frozen store.py v1.2-FINAL-MASTER scoring formula remains unchanged.

The real-world fixture currently contains one reviewed seed query per group. It is an integration benchmark and a source of concrete regressions, not yet a statistically representative corpus-wide test set.

## GitHub benchmark — strict ID + file-path matching

Run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51893140482  
Commit under test: `8b18607918e5e1d3ea9bea8af13455d7dfd24853`  
Artifact: `moc-retrieval-benchmark-report` (30-day retention).

The evaluator now requires a retrieved literary evidence item to match both
the source record ID and at least one exact repository path on that same
record. Path comparison tolerates a repository data-root prefix and Windows
separators, but does not accept basename-only matches. The benchmark has 8
exact-title queries and 22 distinct ID/path pairs across catalog, metadata
and text files. Multiple source-file records for the same work remain distinct
relevant pairs; the ID alone cannot satisfy a path-specific label.

CI result: SUCCESS; 102 tests passed. Ingestion read 618 literary records
from 314 files (49 empty placeholders skipped); repository indexing and the
Nguyễn Trãi smoke query also succeeded.

Observed strict-ID/path seed metrics:

| Metric | Result |
|---|---:|
| MRR | 1.000 |
| Coverage | 1.000 |
| Zero-evidence rate | 0.000 |
| Record Recall@1 | 0.375 |
| Record Recall@3 / @5 / @8 | 1.000 |
| Work Recall@1 / @3 / @5 / @8 | 1.000 |
| Record Precision@1 / @3 / @5 / @8 | 1.000 |
| Work Precision@1 / @3 / @5 / @8 | 1.000 |
| NDCG@1 / @3 / @5 / @8 | 1.000 |
| Mean latency | 295.00 ms |
| Median latency | 323.91 ms |
| Maximum latency | 341.99 ms |

This remains an 8-query exact-title smoke baseline, not representative corpus
quality evidence. It does now verify the ID and source path together for every
labelled source record. It does not yet test paraphrase, typo, long-tail,
graph, cross-turn or adversarial queries. DataHub recall gain still requires
a paired no-DataHub baseline on the same reviewed labels.

## Latest full-repository ID/path verification

Run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51897563890  
Commit under test: `1a2c19439548bfbaf248eb6cf4fb90aa4433ce4b`  
Artifact: `moc-retrieval-benchmark-report` (artifact ID `17891913830`, expires 2027-01-25).

- Every ingested data record now retains its original source ID, data-root-relative source path, and explicit repository-root path prefixed by the data directory. The stable record key remains `source_path#source_id` for backwards compatibility.
- Both the legacy source path and repository-root path are indexed for path lookup; unified literary evidence exposes `repository_path` separately.
- CI validates all 618 ingested source records: source ID and source path compose the stored key, repository path equals `data/` + source path, and every repository path resolves to an existing file.
- Full data ingestion: 363 files found; 314 read; 49 empty placeholders skipped; 618 records read and 618 source records passed the ID/path check.
- Full repository index: 650/650 tracked files indexed; 0 read errors.
- Unit/regression tests: 102 passed. Full-repository ingestion, repository indexing, labelled benchmark, and Nguyễn Trãi unified-search smoke test all succeeded.

Latest corrected 8-query strict ID/path seed benchmark:

| Metric | Result |
|---|---:|
| MRR | 1.000 |
| Coverage | 1.000 |
| Zero-evidence rate | 0.000 |
| Record Recall@1 | 0.375 |
| Record Recall@3 / @5 / @8 | 1.000 |
| Work Recall@1 / @3 / @5 / @8 | 1.000 |
| Record Precision@1 / @3 / @5 / @8 | 1.000 |
| Work Precision@1 / @3 / @5 / @8 | 1.000 |
| NDCG@1 / @3 / @5 / @8 | 1.000 |
| Mean latency | 491.15 ms |
| Median latency | 551.05 ms |
| Maximum latency | 556.72 ms |

This is still a small exact-title seed set; it verifies record identity and path integrity, not broad semantic retrieval quality.
## Store v1.2 freeze

`moc/agent/store.py` remains the sole literary scoring implementation.
FTS5 generates candidates; Python Store v1.2 computes BM25-MML scores.
Exact anchors, verification/completeness multipliers, feedback, Q10 and
deterministic tie-breaks remain in the frozen scorer. Internal files and
conversation turns are not scored as literary records.

## Latest verified CI

Implementation commit: 9e4f1fa057698d2487543af4a73afba70123fc17  
Workflow run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51903801292  
Artifact: moc-retrieval-benchmark-reports (artifact ID 17894971334; expires 2027-01-25).

- CI result: SUCCESS.
- Unit/regression suite: 119 tests passed.
- Full repository data ingestion, repository indexing, legacy 8-query smoke benchmark and the 8-group real-world benchmark all completed successfully.
- The workflow uploads both benchmark JSON reports in one artifact.
- store.py was not modified by this retrieval-evaluation work.

## Remaining acceptance work

1. Expand the real-world fixture beyond one query per group; independently review more paraphrase, typo, ambiguous-author, incomplete-work and adversarial labels.
2. Run larger repeated samples and publish confidence intervals or per-group distributions before making corpus-wide quality claims.
3. Measure DataHub recall gain against a clearly defined no-DataHub baseline on the same reviewed queries.
4. Profile larger corpora and optimize metadata scans only when measurements show a bottleneck.
5. Validate the separate JavaScript website DataHub and Python Local Agent adapters against the same source records; they remain separate runtimes.

No corpus text is automatically repaired, no missing literary text is fabricated, and no retrieval score is a literary-quality judgment.

## Metric interpretation correction — 2026-12-26

The previous seed report used 22 labelled file-level records across 8 work-title
queries. Six queries label three files for one work and two queries label two
files. Every query retrieved every labelled file, with the first result already
relevant. Therefore record-level Recall@1 is correctly 0.375; it is not a
retrieval miss. Work-level Recall@1 is 1.000 because all eight work IDs are
retrieved at rank one.

The earlier Precision@3 value of 0.9167 was an evaluator denominator issue:
the Cô Tô and Hamlet queries returned only two candidates, both relevant, but
the evaluator divided by K=3. Precision@K now divides by the actual number of
returned candidates when fewer than K exist. The seed report consequently
reports record Precision@3 as 1.000. Both record-level and work-level metrics
are emitted separately to avoid conflating retrieval of a work with retrieval
of every file associated with that work.

This correction changes evaluation only; it does not modify Store v1.2,
candidate generation, ranking, or retrieval order. The eight exact-title
queries remain a smoke benchmark, not a corpus-wide quality claim.

## Real-world Retrieval Benchmark v2 — 2026-12-26

Run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51903801292  
Commit: 9e4f1fa057698d2487543af4a73afba70123fc17  
Artifact: moc-retrieval-benchmark-reports (ID 17894971334).

Eight query groups ran against the full ingested repository corpus: natural, author, work, partial clue, multi-condition, comparison, no-evidence and multi-turn. Seven were answerable; the out-of-corpus query was correctly abstained.

| Metric | @1 | @3 | @5 | @8 |
|---|---:|---:|---:|---:|
| Record Recall | 64.29% | 85.71% | 90.48% | 90.48% |
| Normalized Recall | 100.00% | 85.71% | 90.48% | 90.48% |
| Actual Record Precision | 100.00% | 61.90% | 57.14% | 52.98% |
| Unique Work Recall | 83.33% | 95.24% | 100.00% | 100.00% |
| Unique Work Precision | 100.00% | 100.00% | 100.00% | 100.00% |
| Answer Evidence Accuracy | 100.00% | 100.00% | 92.86% | 92.86% |

Additional results:

- MRR: 1.000; NDCG@3: 0.9286; NDCG@5/@8: 0.9524.
- Exact ID accuracy@1: 100%; source-path accuracy@1: 100%.
- False-positive rate at declared query granularity: 0%; record-level diagnostic FPR: 47.02%; work-level diagnostic FPR: 0%.
- Abstention accuracy: 100%; multi-turn context retrieval accuracy: 100%.
- Coverage on answerable queries: 100%; zero-evidence rate on answerable queries: 0%.
- Mean latency: 1,217.8 ms; median: 1,087.2 ms; maximum: 2,376.4 ms.

Interpretation:

- Normalized Recall@1 = 100% means each answerable query returned at least one relevant result at rank 1; it does not mean every relevant work or file was returned.
- Work Recall@1 = 83.33% and Work Recall@3 = 95.24% are the more informative indicators for author and comparison queries with multiple relevant works.
- Record Precision@3 = 61.90% is lower because a single work can legitimately produce separate catalogue, evaluation and text records. Work Precision@3 and intent-aware Answer Evidence Accuracy@3 are both 100%.
- The record-level diagnostic FPR remains higher because it treats a second file for an already-correct work as a different record. The work-level FPR is zero in this seed set.
- One query per group is too small to establish broad real-world quality. Expand and independently review the label set before acceptance.

The original 8-query exact-title smoke benchmark remains separate and unchanged; its Record Recall@1 = 37.5% is preserved as a legacy baseline. Neither benchmark changes the frozen Store v1.2 scoring formula.

## Retrieval hardening — 2026-12-26

The post-P2 practical fixes preserve Store v1.2 and the evaluator contract:

- Graph-only neighbours are admitted only for explicit relationship/path/graph
  requests. Ordinary mentions of an author, work, genre or edition no longer
  activate graph path mode.
- Metadata lookup remains a candidate constraint. Only exact ID/title anchors
  are Tier 1; other metadata-only candidates remain Tier 2 and do not receive
  an invented Store score.
- Follow-up subqueries are derived from structured prior evidence IDs and the
  referenced records' title/author fields. Prior assistant prose is not
  concatenated into BM25 queries.
- “Other work” follow-ups are scoped to an unambiguous author recovered from
  prior evidence. Qualified/disputed attributions are not used as hard author
  constraints.
- Pronoun-only follow-ups prefer the newest evidence-bearing turn. If no turn
  carries structured evidence IDs, the prior lexical context fallback remains
  available.
- Regression coverage includes graph-only admission, entity-vs-relationship
  routing, metadata tiering, author-scoped follow-ups and recent evidence-turn
  selection.

The frozen `moc/agent/store.py` and metric definitions in
`moc/agent/evaluation.py` were not changed.

Latest CI: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51905500569
Result: SUCCESS. Unit tests, full data ingestion, full repository indexing,
both labelled retrieval benchmarks and the Nguyễn Trãi unified-search smoke
test completed successfully.

Latest real-world 8-group seed report (one reviewed query per group):

| Metric | Result |
|---|---:|
| Record Recall@1 | 64.29% |
| Normalized Recall@1 | 100.00% |
| Work Recall@1 | 83.33% |
| Record Recall@3 | 85.71% |
| Work Recall@3 | 95.24% |
| Record Precision@3 | 61.90% |
| Work Precision@3 | 100.00% |
| NDCG@3 | 87.92% |
| MRR | 1.000 |
| Abstention accuracy | 100.00% |
| Context retrieval accuracy | 100.00% |
| False-positive rate (declared work granularity) | 0.00% |
| Mean latency | 1,242.95 ms |

The legacy 8-query exact-title smoke baseline remains unchanged: Record
Recall@1 = 37.50%, Normalized Recall@1 = 100%, Work Recall@1 = 100%,
Precision@3 = 100%, and MRR = 1.000. These are still seed benchmarks, not
statistically representative corpus-wide acceptance evidence.


## Real-corpus correction: source identity and Chinh Phụ Ngâm — 2026-12-26

Commit: `d7b10d46eee1fd2180d6b322e0f80fa056f2b662`  
CI: https://github.com/thandanh83-sys/JadeVerse/actions/runs/51910856409  
Artifact: `moc-retrieval-benchmark-reports` (ID `17897537664`).

Changes made without modifying `moc/agent/store.py`:

- Strengthened work grouping using the stable source ID suffix when repository
  metadata is incomplete, while preserving exact-path authority.
- Kept deterministic source-kind priority: `van-ban` before `danh-gia`
  before `danh-muc`. The preferred text record is selected once per work.
- Added an exact contiguous body-phrase candidate branch. It only admits a
  candidate; its score remains the unchanged Store v1.2 output and no relevance
  bonus is fabricated.
- Relaxed the phrase-admission bigram threshold from half of all query bigrams
  to one third (minimum two), while retaining the lexical-overlap requirement
  and diacritic collision checks. This admits the paraphrase
  `thuở trời đất nổi cơn gió bụi` against the stored opening line without
  treating tone-collision negatives as matches.
- Added CI diagnostics for Chinh Phụ Ngâm: source record body length, C0
  membership, final candidate membership, BM25 score, body-phrase membership,
  final tier and matched branches.

### Verified Chinh Phụ Ngâm diagnosis

The repository text record is present and was not overwritten by catalogue or
evaluation data:

- Text source path: `data/van/tac-pham/van-ban/thi-ca/chinh-phu-ngam-khuc.json`.
- Indexed body: 14,726 characters and 423 stored body lines (the JSON content
  itself is 412 poem entries; the larger body also includes indexed field
  labels/metadata).
- The exact phrase `Khách má hồng nhiều nỗi truân chuyên` is present in the
  text record.
- For `thuở trời đất nổi cơn gió bụi`: target is in C0 and the final candidate
  set; BM25 score is 25.5755; the unified result is the text record at Tier 2.
  The stored opening line is actually `Nhẽ trời đất thường khi gió bụi`,
  so the query is a paraphrase, not a verbatim quote.
- For `khách má hồng nhiều nỗi truân chuyên`: target is in C0 and the final
  candidate set; BM25 score is 9.4928; exact body-phrase evidence is present;
  the unified result is the text record at Tier 2.

### 40-query real-world benchmark after correction

| Metric | Result |
|---|---:|
| Cases | 40 |
| Answerable cases | 32 |
| Expected abstentions | 8 |
| Coverage | 100% |
| MRR | 1.000 |
| Exact ID accuracy@1 | 100% |
| Source-path accuracy@1 | 100% |
| Intent-aware false-positive rate | 0% |
| Record-level false-positive rate | 0% |
| Work-level false-positive rate | 0% |
| Abstention accuracy | 100% |
| Multi-turn context retrieval accuracy | 100% |
| Mean latency | 869.05 ms |
| Median latency | 756.15 ms |
| Maximum latency | 2,593.88 ms |

Both Chinh Phụ Ngâm queries now return the correct text source at rank 1.
The 40-case fixture is still a reviewed seed set, not statistically
representative of all JadeVerse data or unseen queries. Mean latency is higher
than the previous 691 ms run; do not claim a latency improvement from this
patch. Profile before further optimization.

All workflow steps passed: unit tests, full data ingestion, Chinh Phụ Ngâm
diagnostic, repository-file indexing, all three benchmark reports, artifact
upload, and the Nguyễn Trãi unified-search smoke test. The frozen Store v1.2
scoring implementation remains unchanged.

## Real-world hardening acceptance — 2026-12-26

Latest verified Mộc Local Agent run:
https://github.com/thandanh83-sys/JadeVerse/actions/runs/51910986793

Artifact: `moc-retrieval-benchmark-reports` (ID `17897752008`).

The latest run includes 136 passing tests, full repository ingestion,
Chinh Phụ Ngâm source diagnostics, full repository-file indexing, all
benchmark reports, and the Nguyễn Trãi unified-search smoke test.

### 40-query reviewed integration fixture

| Metric | Result |
|---|---:|
| Cases | 40 |
| Answerable cases | 32 |
| Expected abstentions | 8 |
| Coverage | 100.00% |
| MRR | 1.000 |
| Record Recall@1 | 92.19% |
| Record Recall@3 / @5 | 100.00% |
| Work Recall@3 / @5 | 100.00% |
| Exact ID accuracy@1 | 100.00% |
| Source Path accuracy@1 | 100.00% |
| Record / Work FPR | 0.00% |
| Abstention accuracy | 100.00% |
| Work Precision@3 / @5 | 100.00% |
| Answer Evidence Accuracy@1 / @3 | 100.00% |
| Mean latency | 884.4 ms |
| Median latency | 772.0 ms |
| Maximum latency | 2,626.9 ms |

Record Recall@1 is below 100% because some comparison/author cases require
multiple relevant works; all labelled relevant works are retrieved by @3.
This 40-case fixture is reviewed integration coverage, not a statistically
representative sample of every possible query.

### Final corrections in this run

- The schema adapter is implemented in the existing `local_agent.py`
  ingestion layer; no separate `schema_adapter.py` module was introduced.
- Nested object content is read without reconstructing missing text.
- Primary-author normalization removes editorial semicolon and trailing
  parenthetical qualifiers. Disputed author attributions are not treated as
  confirmed author constraints.
- Repository verification/completeness statuses are mapped without modifying
  source JSON or the Store v1.2 score formula.
- Query routing recognizes `and`, `và`, `or`, and `hoặc`.
- The pre-filter candidate window remains complete until evidence gates and
  source-kind selection run.
- Literary duplicates are grouped by stable work identity when repository
  source paths exist; the preferred source is `van-ban`, then `danh-gia`,
  then `danh-muc`. Exact path requests retain their own source record.
- Linked `content_path` and `metadata_path` values do not impersonate the
  record's primary source path.
- Multi-token verse evidence requires contiguous phrase support. Body-phrase
  admission preserves Vietnamese accents when the query contains diacritics,
  so `trăng` cannot be substituted for `trắng`; accentless queries may use
  folded-token matching.
- Typo fallback is anchored to a sufficiently similar title or stable ID;
  unrelated BM25 body mentions cannot ride along with a typo result.
- Pronoun follow-ups stay anchored to the referenced work. "Other work"
  follow-ups use the confirmed author and exclude already cited work IDs.
- The frozen `moc/agent/store.py` was not changed. DataHub remains a candidate
  and metadata adapter; Store v1.2 remains the only literary scorer.

Chinh Phụ Ngâm source diagnostics confirmed that the stored text contains
both `Nhẽ trời đất thường khi gió bụi` and
`Khách má hồng nhiều nỗi truân chuyên`. The query
`thuở trời đất nổi cơn gió bụi` is a paraphrase rather than the exact stored
opening line; it is retrieved through lexical evidence. The second query is
also supported by exact contiguous body-phrase evidence.


---

## Direct-main Hugging Face retrieval-suite integration — 2026-12-28

**Branch:** `main`  
**Functional integration SHA:** `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`  
**Generated map HEAD observed after integration:** `e8cd1277aee7fee4a166a85ead2299dccf614045`

- Added a benchmark runner that calls the existing Python `MocLocalAgent.unified_search()` API and this file's existing `moc/agent/evaluation.py` evaluator. No new scorer, ranker, retrieval engine or Store v1.2 change is introduced.
- Four adapters are pinned and schema-checked: ViFactCheck source-article retrieval; FastViLR with corpus/query/qrels; RAGBench HotpotQA supporting-document retrieval; and HotpotQA multi-hop supporting-document retrieval on its labelled validation split.
- The default CI run selects up to 100 queries per adapter with a fixed shuffle seed. FastViLR loads the full test corpus/qrels. All benchmark corpora are isolated in disposable temporary SQLite stores, not the canonical literary Store or persistent Mộc memory.
- DataHub remains mandatory ON; normal production retrieval is unchanged. The paired OFF mode remains exclusively the existing CI ablation.
- Upstream repository revisions and licenses are recorded in `benchmarks/huggingface/manifest.json`. Adapter tests are offline unit tests; CI separately installs the optional `datasets` reader before the live dataset benchmark step.
- Retrieval, response-grounding, episodic-memory, structured-output and deterministic-computation tasks use separate evaluator contracts. Current dedicated RAGTruth, LOCOMO MemoryBench and IFStruct implementations and their limitations are recorded above.

### Main CI status at the last verified poll

- Validate Data #6388: SUCCESS.
- Focused RAG/DataHub #4274: SUCCESS.
- Pages deployment #5594: SUCCESS.
- Mộc Local Agent #1153: IN_PROGRESS at the legacy labelled retrieval baseline; 27 earlier steps completed, zero failed steps observed. The new adapter tests and dataset evaluation had not yet been reached.
- Browser E2E #1789 and Live Browser E2E #781: IN_PROGRESS. Live Pages exact-source verification passed before browser journeys.
- No new external benchmark metric is accepted or recorded until the main-branch report artifact is generated and inspected.
- The 100-query sample is a diagnostic smoke/evaluation sample only. It is not independently human-reviewed ground truth and cannot close the 1,000-case acceptance gate.

This batch leaves the frozen Store v1.2 scoring contract, existing RAG/DataHub ranking and literary corpus unchanged. The 1,016 unverified Graph edges, six disputed-attribution markers, semantic entailment/contradiction gates, real feedback evaluation and full JS/Python parity remain open.

---

## Latest CI poll — main Hugging Face suite (2026-12-28)

- Main integration code SHA: `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`; latest generated repository map last verified at `6bde3d817231e10928f8fdf388640b615da651b3`.
- Mộc Local Agent #1153 (`52306531108`) is **IN_PROGRESS** at the live pinned Hugging Face benchmark step. 30 prior steps passed, including the old retrieval benchmark, the six new offline adapter tests and installation of `datasets`; no failures were reported.
- Browser E2E #1789 and Live Browser E2E #781 completed **SUCCESS** (16/16 and 12/12 steps respectively).
- Validate Data #6388, Focused RAG/DataHub #4274 and Pages Deploy #5594 also completed **SUCCESS**.
- Auto Update Manifests #4340 is **IN_PROGRESS** after the latest checkpoint/documentation write. Its eventual generated-map SHA is not assumed here.
- No score is published until the main-branch Hugging Face runner and report artifact complete. These capped retrieval diagnostics cannot close the independent 1,000-case human-review gate.

---

## Private mirror and final CI reconciliation — 2026-12-28

- Private archive index `dhains/moc-benchmark-suite` and all 11 `dhains/moc-bench-*` repositories were metadata-verified as private. Exact revision SHAs and license labels are pinned in the Hugging Face manifest. The live runner still uses the pinned public upstreams listed under `retrieval_adapters`; it does not access private mirrors.
- Latest verified repository-map commit: `c73f2191864115de5fd7771d82d418667fcec5a7`; 793 files, 110 directories, 2,311 static reference edges, zero unresolved, two optional.
- Mộc Local Agent #1153 is running the live four-source Hugging Face benchmark after 30 successful preceding steps. Follow-up run #1159 is running the legacy retrieval baseline after 27 successful steps. Neither has produced a final Hugging Face report yet.
- Validate Data #6395, Focused RAG/DataHub #4285, Browser E2E #1793 and Pages Deploy #5598 passed.
- Live Browser E2E #785 failed its Chromium journey after exact Pages source hashes passed; the failure was a 15-second timeout waiting for the first encyclopedia card. Artifact `18055835686` preserves the report. A job rerun is underway and is not yet accepted.

---

## Latest Actions poll — 2026-12-28

- Current verified repository-map snapshot: commit `75b3ed309e3a8d5948d3a8f639f693acd053c939`, map blob `fb56740c28a3f77e5a356928daeb2598eda7aa25`, with 793 files, 110 directories, 2,311 reference edges and zero unresolved references.
- One private HF benchmark index and 11 private data mirrors have been metadata-verified; revision SHA and license metadata are pinned. The CI runner deliberately loads the separately pinned public upstream dataset revisions.
- Mộc Local Agent #1153 and #1159 both remain IN_PROGRESS at the live Hugging Face benchmark step, each after 30 successful preceding steps and with no failures reported. No benchmark report/metric is available yet.
- Mộc #1161 is IN_PROGRESS at the Python Local Agent test step (9 steps completed).
- Browser E2E #1793 succeeded (16/16); Live Browser E2E #781 succeeded previously (12/12).
- Live Browser E2E #785 failed the first Chromium journey after exact Pages source hashes matched; the first encyclopedia card did not become visible within 15 seconds. Artifact `18055835686`. A retry is active at Pages source verification, and no pass is claimed until its conclusion is success.
- Validate Data #6395, Focused RAG/DataHub #4285 and Pages Deploy #5598 passed; newer runs #6400, #4292 and #5600 are active after documentation refresh.



## Full repository Store deployment — 2026-12-29

- The canonical deployment path is \`python -m moc.agent --deploy-store --db <path> --data-root data --repository-root .\`.
- It uses one SQLite file for the existing distinct lanes: literary knowledge, internal Git-tracked files, Repository Reflection, System Graph, Cognitive Graph and the existing memory/audit tables. It does not merge internal files or conversation turns into literary evidence.
- The command fails closed unless data-file accounting reconciles, all tracked files are reflected with zero unreadable files, the internal index count matches reflection, and System Graph integrity passes.
- CI now builds a deployable SQLite snapshot and publishes its database, deployment report and SHA-256 as \`moc-full-store-main\` (90-day retention) only after the workflow succeeds.
- Hugging Face benchmark corpora remain isolated in disposable benchmark databases and are not part of the production Store.
- The artifact is not considered released until the same-SHA Mộc Local Agent workflow succeeds and the SQLite integrity report/artifact are verified.


---

## Main-branch reconciliation — implementation inventory and current verification boundary (2026-12-29)

**Audit account:** `thandanh215-sourse`  
**Base main commit inspected:** `3bc731df1f13d9ee02b496e32af60d1b5c361d4b`  
**Scope:** source-backed review of Store v1.2, Python Unified Retrieval, Browser RAG/DataHub, evaluation adapters and current CI evidence.

### Dedicated evaluators — implementation now present

The earlier “Next implementation gates” that called for RAGTruth, MemoryBench and IFStruct adapters are superseded by the 2026-12-29 implementation:

- RAGTruth: actual Mộc answer-path abstention plus a lexical-support proxy and reference response-level labels. The pinned test mirror does not provide character-span annotation; semantic entailment/span-F1 is not claimed.
- MemoryBench: isolated LOCOMO test sessions seed turns through `remember_turn()`; the existing conversation-memory retrieval lane is measured with evidence-turn Recall@5/MRR. This is not full temporal-update, forget or answer-quality acceptance.
- IFStruct: actual Mộc outputs are checked for JSON/YAML parsing, schema types/enums/required fields/bounds, wrapper/count, code-fence and commentary constraints. This is structural compliance only.
- Together with the existing retrieval/computation adapters, the manifest and runner classify 11 supported evaluator adapters. The runner and offline tests exist; live benchmark quality and final acceptance remain dependent on a successful full Mộc workflow and inspection of its artifact.

### Latest verified Actions on the inspected main lineage

- Auto Update Manifests run `52563017705`: SUCCESS; it generated commit `3bc731df1f13d9ee02b496e32af60d1b5c361d4b`.
- Validate Data run `52563108322`: SUCCESS on `3bc731df1f13d9ee02b496e32af60d1b5c361d4b`.
- Focused RAG/DataHub run `52563178097`: SUCCESS on the same commit.
- The latest full Mộc Local Agent run, full Store artifact, Browser E2E, Pages deployment and Live Browser E2E have not yet been observed on that same SHA in this audit. Do not infer their success from the focused run.

### Reconciled implementation facts

- Store v1.2 remains the sole canonical Python literary scorer and its equations/weights remain frozen.
- DataHub is mandatory ON in normal production retrieval; its OFF mode is confined to the paired CI ablation.
- Python and Browser runtimes remain separate; input/evidence contracts exist, but semantic intent parity and ranking parity are not established.
- The optional local process supervisor, bounded restart/backoff, loopback health probe and PowerShell/CLI integration already exist and have tests. They remain an explicit user-launched local route.
- Browser memory migration from legacy `vandao_ai_memory` to `vandao_memory_v2` and the ambiguous-entity fallback guard already exist with regression tests. This does not resolve contradictions between remembered facts.
- Optional stable HMAC configuration exists outside source control; key rotation, OS-keystore integration and independently accepted cross-runtime verification remain open.

### Open gates — do not auto-close

1. Human review of the 1,016 unverified Graph edges and six disputed attribution markers.
2. The independent, human-reviewed 1,000-case retrieval benchmark with immutable source-backed labels and reviewer attestations.
3. Semantic claim entailment, cross-source contradiction adjudication and rights decisions; structural provenance, lexical overlap and HMAC are not semantic proof.
4. Real feedback efficacy; the feedback audit has no genuine target events to evaluate.
5. Full cross-runtime parity and adversarial/recovery acceptance, including restart, corrupt-store, timeout, cancellation and memory contradiction semantics.
6. Independent security review, DAST and key rotation/OS-keystore policy.
7. Same-SHA acceptance for Mộc Local Agent, Runtime, Data, Browser E2E, Pages deployment, Live Browser E2E and the full `moc-full-store-main` artifact.
8. FastViLR/SciFact/RAGBench/HotpotQA latency and zero-evidence diagnosis before any ranking change.

No new ranking formula, model weight, external AI API, synthetic feedback, human approval or literary source is introduced by this documentation reconciliation.

## Full-capability diagnosis and benchmark execution repair — 2026-12-31

- Baseline `88cdab92686763c79d94b91f429547f148c8c9e8`: Validate Data and Focused RAG/DataHub passed on the exact SHA. Browser E2E passed on the immediately preceding code-equivalent SHA; offline 503 events were recorded only during the deliberate offline phase and separately from page, console and first-party resource failures.
- Two full Local Agent runs were still at the Hugging Face benchmark step after 31 successful steps; no final metrics or deployable SQLite Store artifact was available.
- Bounded query samples now stream from pinned Hugging Face revisions with a deterministic seed and bounded shuffle buffer. Full corpus/qrels inputs remain exhaustive. MemoryBench sampling is balanced across all ten LOCOMO configurations.
- The runner writes atomic per-adapter progress snapshots and flushes start/completion/error messages to CI logs.
- The Local Agent workflow now has bounded job and benchmark-step timeouts and invokes all discovered Python and JavaScript unit-test files.
- Remaining gates: same-SHA full report and SQLite artifact; review any expanded-suite failures; classify 97 unresolved data-reference nodes; independently review the 1,000-case benchmark; enable and verify Pages before live E2E.
- The configured sample cap is a diagnostic limit, not an independent acceptance benchmark. Mộc does not create or approve relevance labels.

## Checkpoint update — Native Runtime and full-repository tests (2026-12-31)

- Initial expanded JS run: 1,053 tests, 1,035 passed, 18 failed. Findings were grouped and repaired across evidence/rights, disputed attribution, input length, calculator variable validation, PWA cache parity and deployment gating.
- Bounded HF query splits now stream deterministically; full corpus/qrels remain exhaustive. MemoryBench samples across ten LOCOMO configs. The runner preserves atomic per-adapter checkpoints.
- Local Agent CI runs all checked-in Python and JavaScript test files and is triggered by any `tests/**` change.
- Disputed attribution is preserved independently of collection classification; citation IDs stay in metadata; rights-unknown text remains blocked.
- Service Worker revision and page registration query are synchronized at `0.0.16`.
- Pages deploy is gated on successful Native Runtime validation and uses the exact validated SHA.
- Remaining gates: latest-SHA full suite, HF results, DataHub ablation, SQLite artifact, 97 unresolved-reference review, independent 1,000-case benchmark, Pages/live E2E, cross-runtime parity and security assessment.

# CHECKPOINT — FULL REPAIR STATUS (2026-12-31)

Current main SHA: 92c1a45797e5ea78ec6e04211b15f0dfed2bcdc4
Application-code baseline tested by Full Mộc: 9c0c037f10703ef5d446c5916648af7dc7b85f0f
Main-only change after that baseline: docs/repository-file-map.json generated by Auto Update Manifests; no application code changes.

## Verified on the tested code baseline

- Complete JavaScript unit suite: success.
- Complete Python unittest suite, including OM-0 protocol tests: success.
- Python syntax: success.
- Mộc architecture audit tests: success.
- Full repository-body synchronization: success.
- Repository body accounting/reflection: success.
- Data ingestion and provenance/path integrity: success.
- Read-only source inventory reconciliation: success.
- Full catalogue/author/genre/content-reference validation: success.
- Typed graph integrity audit: success.
- Unverified graph edges exported for human review: success.
- Human graph review ledger contract: success.
- Feedback-store integrity: success.
- Source-attribution conflict audit: success.
- Chinh Phụ Ngâm source/candidate diagnostic: success.
- Repository-wide internal file indexing: success.
- Labelled retrieval benchmark: success.
- Hugging Face benchmark-adapter tests: success.
- Optional dataset reader installation: success.

Full Local Agent run: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972706525. At the latest inspection it had passed 31 steps and was running the pinned Hugging Face retrieval benchmarks in isolated temporary stores. The paired DataHub ablation, final Nguyễn Trãi retrieval smoke, full SQLite Store build and upload had not yet run. No result is claimed for those steps.

Latest main validation:
- Validate Data: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972765065 — success on 92c1a45.
- Native Runtime validation: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972816149 — success on 92c1a45.
- Browser E2E: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972327083 — success on application-code-equivalent 9aa743d.
- Live Pages E2E remains skipped because Pages is not enabled/configured.
- Pages deployment: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52972360983 successfully prepared 439 curated frontend files but failed at Configure GitHub Pages with Get Pages site failed / Not Found. The connected repository permission is push but not admin; this setting requires an administrator.

## Fixes on main during this repair cycle

1. HF benchmark bounded query sampling uses deterministic streaming and a bounded shuffle buffer; full corpus and qrels remain exhaustive. MemoryBench samples evenly across ten configurations. The runner saves atomic per-adapter progress snapshots.
2. The complete CI suite discovers all checked-in .test.mjs, .test.js and Python test_*.py files; the workflow runs on any tests/** change and has bounded job/benchmark timeouts.
3. Disputed authorship takes precedence over generic collection classification in work lookup, character synthesis and NativeMocCore evidence. Traditional attribution remains explicitly qualified, never asserted as a confirmed author.
4. NativeMocCore citation IDs remain in metadata/evidence IDs; tests no longer expect IDs to be injected into prose. Rights-gated text stays fail-closed.
5. Oversized Native input returns a structured rejection; calculator input blocks dangerous variable names and reports unknown names explicitly.
6. Service Worker cache version is synchronized with page registration; fallback assets now contain the three JS Core runtime assets present in the static manifest.
7. Pages deployment is gated on successful Native Runtime validation and targets the exact validated SHA.
8. OM-0 worker startup handles an absent checkpoint explicitly, reports model_ready false, and refuses generation without a model. OM-0 remains an isolated prototype, not a production runtime.
9. Runtime documentation was corrected to describe the canonical model-free Native JavaScript + DataHub execution path.

## Open acceptance gates — do not mark complete

1. Complete the live HF benchmark run and inspect every adapter report, not just workflow exit status.
2. Complete paired DataHub ablation, Nguyễn Trãi retrieval smoke, and full deployable SQLite Store integrity/artifact checks.
3. Confirm the full Local Agent workflow on the current documentation-updated main SHA.
4. Classify the 97 unresolved graph-reference nodes by source and relation. Do not automatically promote unresolved, disputed or unreviewed links.
5. Keep the independently human-reviewed 1,000-case retrieval benchmark open while its fixture is planned_not_populated. Do not manufacture relevance labels or reviewer attestations.
6. Live Pages E2E requires repository-admin enablement/configuration of GitHub Pages, followed by deployment and exact-SHA browser validation.
7. Cross-runtime JavaScript/Python ranking parity and independent security review remain uncertified.

Conclusion: broad runtime, Python/JavaScript test, repository ingestion and data-integrity gates now pass on the tested code baseline. The complete HF/ablation/SQLite deployment path and external Pages configuration remain unverified. This is not whole-repository acceptance.


## 2026-12-31 follow-up — benchmark and episodic-retrieval repairs

This addendum supersedes earlier checkpoint statements about the HF bounded-sampling and MemoryBench adapter behavior. Tested code is on `main`; current repository HEAD at the time of this update is `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`. The immediately preceding application commits are:

- `b3f84a94bbcac81bc9708435734ca70ef56e52df`, `68192b0026e5b1149f60c75654e7539456fa3208`, `a6402779359cac73142371aff99c960d39a223ab`: replace finite-buffer query sampling with deterministic full-stream reservoir sampling; select BEIR/FastViLR queries from positive qrels whose corpus IDs exist; add regression coverage for late-split labels.
- `54cd6138a06fb8ef7c11139c6cf58cdb56ba010e`, `94135c4949ff92d965057ec71227658dd5b23b27`, `ef2a729cd52662eb060403f894d06187ccf17381`, `6d4d759092b7e9a362113f82b2965fe3074586b4`: load LOCOMO conversations from the benchmark's pinned `corpus/Locomo-N.jsonl` files (not the question-only `input_prompt`); parse session records, preserve dialogue IDs and sort sessions numerically.
- `2b56b79d28ca7f6b7b7f2a8f51281e4cefb5def3`, `d605f5fc329ae90452f0c1c28097037a70444dab`: expand the bounded conversation retrieval scan from the latest 100 turns to 1,000 while retaining the five-result cap and existing ranking; add a regression for a relevant older turn.
- `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: autogenerated repository-file map only; no application-code change.

### Newly verified

- Complete JavaScript unit-test suite: success.
- Complete Python unittest suite, including the new HF sampling, MemoryBench corpus parsing and old-conversation retrieval regressions: success.
- Python syntax, architecture audit, repository-body synchronization/reflection: success.
- Full data ingestion, source/path integrity, catalogue/content-reference validation, typed graph integrity, attribution conflict audit, Chinh Phụ Ngâm diagnostic and repository-wide internal file indexing: success.
- Labelled retrieval benchmark preflight: success.
- Hugging Face adapter unit tests: success.
- Optional Hugging Face dataset-reader installation: success.
- Validate Data on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979528316 — success.
- Native Runtime validation on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979573525 — success.
- Browser E2E: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979433380 — success on `d605f5fc329ae90452f0c1c28097037a70444dab`; later commits in this sequence affect only benchmark adapters and the bounded conversation scan, not browser UI assets.
- Live Pages E2E on `f09449f989c7117b7d5ef8149d5d23fef0ae62cc`: skipped because the Pages site is not enabled/configured.

### In progress — do not mark complete

Full Local Agent workflow: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979471841 (tested code SHA `6d4d759092b7e9a362113f82b2965fe3074586b4`; current `f09449f989c7117b7d5ef8149d5d23fef0ae62cc` adds only the generated repository-file map). Steps 1–31 succeeded. Step 32, the pinned full Hugging Face retrieval benchmark, is in progress. Paired DataHub ablation, Nguyễn Trãi retrieval smoke, and the full SQLite Store build/integrity/upload are pending. No post-fix benchmark metrics are asserted until the report artifact is inspected.

### Remaining hard gates

1. The 97 unresolved graph references remain fail-closed: 94 authorship uncertainties (including anonymous, disputed, co-authored and unverified cases) and three content-category conflicts. Do not invent author links or force category changes without source/schema review.
2. The independent 1,000-case human-labelled retrieval benchmark remains `planned_not_populated`; no synthetic labels or reviewer approvals are acceptable.
3. GitHub Pages deployment still fails at site configuration (latest failure: https://github.com/thandanh83-sys/JadeVerse/actions/runs/52979487903). Two connected GitHub identities were checked: repository owner `thandanh83-sys` has `admin:true`; collaborator `thandanh215-sourse` has `push:true` and `admin:false`. The available GitHub connector exposes repository/file/commit/ref operations but no Pages-site create/update action, and its fetch route does not expose the Pages settings endpoint. This session therefore cannot change that setting through the available tools. The owner/admin must enable/configure Pages in repository Settings > Pages, then rerun deployment and live E2E.
4. Cross-runtime ranking parity and independent security review remain uncertified.

Conclusion: the diagnosed benchmark-sampling, MemoryBench corpus-loading and bounded-history retrieval defects have code fixes and regression coverage, and their full unit suite passed. The full HF benchmark, paired ablation and deployable SQLite Store are still acceptance gates. This repository is not yet whole-system accepted.
