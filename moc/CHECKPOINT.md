# CHECKPOINT ADDENDUM — DEDICATED RAGTRUTH / MEMORYBENCH / IFSTRUCT EVALUATORS (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`

## Direct-main implementation

- Added RAGTruth response-grounding/abstention evaluator using pinned public `flowaicom/RAGTruth_test` revision `325973ebb4778f85557635e865811c1f2d6ba837` across `qa`, `summarization`, and `data2txt`.
  - Runs Mộc's actual answer path on out-of-domain prompts.
  - Reports Mộc abstention and lexical-overlap support proxy separately from official response-level reference labels.
  - Explicit limitation: public test data has binary response-level labels, not character-span labels. Lexical overlap is not semantic entailment or official span F1.
- Added MemoryBench LOCOMO evidence-retrieval evaluator using pinned `THUIR/MemoryBench` revision `3acd60a4bd35b43b408f0e6db4c5f1e88df5e96d`, configs `Locomo-0` through `Locomo-9`, test split.
  - Seeds dialogue turns through Mộc's existing `remember_turn()` API in one temporary SQLite database per case.
  - Queries Mộc's existing `unified_search()` conversation-memory lane and scores annotated evidence-turn Recall@5/MRR.
  - Explicit limitation: this is the LOCOMO evidence retrieval slice, not full MemoryBench answer quality, feedback learning, temporal update or forget evaluation.
- Added IFStruct v1.0 evaluator using pinned `LiquidAI/ifstruct-v1.0` revision `2e342ca5f2673fb1287411fdbadcdfde82b35682`, default/test split.
  - Runs the actual Mộc answer path and validates JSON/YAML parsing, schema types/enums/required fields/numeric and array bounds, extra keys, wrapper shape, item count, code fences and commentary constraints.
  - Explicit limitation: structural compliance only; not content correctness, reasoning or general-purpose generation.
- Added offline unit tests for all three evaluator contracts, including response abstention, evidence-turn recall, JSON Schema, YAML parsing and presentation constraints.
- Updated the manifest with immutable public dataset revisions and separate `evaluation_adapters`; active inventory is now **11 supported evaluator adapters / 0 deferred / 0 not applicable**.
- Updated the Mộc Local Agent CI workflow to install `datasets` and `PyYAML`, execute all 11 adapters, require all to complete, and assert each evaluator's scope plus DataHub mandatory ON.
- All benchmark memory/corpus state is isolated in temporary SQLite; production literary data and persistent user memory are not mutated. No model training or external AI inference is introduced.

## Verification boundary

Implementation and unit tests are committed; the new push-triggered CI run must complete before declaring the three live evaluators successful. Do not report benchmark scores until the Actions artifact is inspected. Evaluator coverage is not an acceptance pass, and the independent human-reviewed 1,000-case gate remains separate.

---

# CHECKPOINT ADDENDUM — RETIRE MMLU-PRO / ADD BEIR NFCORPUS + FIQA (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`

## Direct-main changes

- Retired MMLU-Pro from the active benchmark suite because its closed-book model-knowledge target is incompatible with Mộc's model-free, evidence-first retrieval scope. Removed its active classification and private mirror entry.
- Added BEIR NFCorpus and FiQA with immutable source revisions and separately pinned official test-qrels revisions:
  - NFCorpus: `BeIR/nfcorpus` at `b5026a0e96e8a7ac4f95f482a596389289d46269`; qrels at `a451b3b26d3ae1358f259c1a3a4dd61fcea35a65`.
  - FiQA: `BeIR/fiqa` at `979c07a7cb5ccc6ca009792241fa1250b98055dd`; qrels at `252958f2d646e22cab6d0c72dd3f0d5de6d0655a`.
- Both datasets use corpus/query split configs plus official `default/test` qrels. NFCorpus extends biomedical/nutrition evidence retrieval; FiQA extends financial question-to-document retrieval.
- Reused the existing BEIR qrels builder, Local Agent `unified_search()`, evaluator and frozen Store v1.2 scoring. No second ranker or scoring formula was introduced.
- DataHub remains mandatory ON; each corpus is isolated in temporary SQLite. No production DataHub or literary-data writes, model-weight training or external AI inference.
- Added offline tests for positive qrels, zero-score exclusion, string/numeric ID normalization and dataset-specific query groups.
- Updated the Mộc Local Agent workflow inventory assertions to require 8 supported adapters, 3 dedicated-evaluator tasks and 11 total inventory rows.

## Active suite

**8 supported / 3 require dedicated evaluators / 0 not applicable.**

Supported: ViFactCheck, FastViLR, RAGBench/HotpotQA, HotpotQA, SciFact, NFCorpus, FiQA and GSM8K.

Requires dedicated evaluators: RAGTruth, MemoryBench and IFStruct. These remain unscored; no retrieval metrics are substituted for response-span grounding, episodic memory or schema compliance.

## Verification boundary

The source revisions, schemas and qrels splits were inspected. Offline adapter tests and live CI still need to complete on this change. Do not claim the new datasets have passed retrieval until the Actions report is successful and its aggregate metrics are inspected. The previous benchmark scores remain historical and are not transferred to NFCorpus or FiQA.

---

# CHECKPOINT ADDENDUM — DATAHUB POLICY + BENCHMARK CLASSIFICATION RECONCILIATION (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Latest status-document commit:** `2289e259dfa69a994545ab77780c5157691c7c1b`

## Confirmed state

- Normal Python `UnifiedRetrieval` construction keeps DataHub metadata ON. The only OFF path is the explicit `datahub_ablation=True` instance reserved for paired CI ablation; the runtime property is read-only.
- Hugging Face benchmark runs use mandatory DataHub ON, temporary SQLite stores, no production literary-data writes, no model-weight training and no external AI inference.
- JavaScript RAG resolves and hydrates through DataHub. Critical source hydration / graph failures stop synthesis; missing evidence is not replaced with invented content.
- Store v1.2 ranking and weights remain frozen.

## Reconciled full-suite classification

- **6 supported:** ViFactCheck, FastViLR / UIT-ViQuAD2.0, RAGBench HotpotQA, HotpotQA, SciFact, GSM8K.
- **3 require dedicated evaluators:** RAGTruth (response-span hallucination), MemoryBench (episodic/temporal memory), IFStruct (JSON/YAML schema and presentation constraints).
- **1 not applicable:** MMLU-Pro (closed-book model knowledge is not a valid target for this model-free evidence-first runtime).

GSM8K is supported only as a deterministic computation exact-match / abstention diagnostic using the existing dispatcher. It is not evidence that Mộc solves all multi-step natural-language word problems.

## Latest completed retrieval diagnostic

Runs [#52447101794](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52447101794) and [#52447263411](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52447263411) completed SUCCESS. Measured results are recorded in `benchmarks/huggingface/README.md` and `moc/agent/UNIFIED_RETRIEVAL_STATUS.md`: ViFactCheck MRR 0.7717; SciFact 0.2000; FastViLR 0.1211; RAGBench/HotpotQA 0.2663; HotpotQA 0.3987. These are capped retrieval diagnostics, not answer-correctness results or independent acceptance.

## Remaining work — not marked complete

1. Implement/test RAGTruth response-span evaluation against actual Mộc outputs.
2. Implement/test isolated MemoryBench episodic and temporal evaluation with privacy/consent boundaries.
3. Implement/test IFStruct's actual-output JSON/YAML validator; do not generate synthetic responses or use external AI inference.
4. Diagnose FastViLR latency/recall and SciFact/RAGBench/HotpotQA zero-evidence behavior before altering the frozen ranker.
5. Re-run and inspect all supported benchmark reports with DataHub ON.
6. Keep the independent human-reviewed 1,000-case acceptance gate, 1,016 unverified graph edges, six disputed-attribution markers and known poem-text gaps open until separately verified.

The documentation reconciliation itself is not a code-runtime verification. Do not claim new CI success until the push-triggered workflows finish and their reports are inspected.

---

# BENCHMARK CLASSIFICATION UPDATE — 2026-12-29

## GSM8K deterministic evaluator added

- Added a pinned public source adapter for `openai/gsm8k`, config `main`, split `test`, revision `740312add88f781978c0658806c59bc2815b9866`, MIT license.
- The evaluator calls the existing `moc.agent.reasoning_dispatch.dispatch_computation()`; it does not add a new solver, use model weights, call external AI inference, or infer missing steps.
- It extracts the official final numeric label after `####`, compares exact rational values, and reports exact-match accuracy, answer-parse rate and abstention rate separately.
- Unsupported natural-language word problems are counted as abstentions. This is an honest measurement of the current deterministic computation lane, not a claim that Mộc solves the full multi-step GSM8K task.
- Added offline tests for exact answers, fraction/decimal equivalence and abstention accounting.
- Updated the benchmark manifest, README and CI assertions to expect six supported evaluators.

## Current classification

| Benchmark | Status |
|---|---|
| ViFactCheck | Supported — source-article retrieval |
| FastViLR / UIT-ViQuAD2.0 | Supported — qrels document retrieval |
| RAGBench HotpotQA | Supported — annotated supporting-document retrieval |
| HotpotQA | Supported — multi-hop supporting-document retrieval |
| SciFact | Supported — official BEIR qrels retrieval |
| GSM8K | Supported — deterministic computation exact-match / abstention |
| RAGTruth | Requires response-span hallucination evaluator |
| MemoryBench | Requires isolated episodic/temporal-memory evaluator |
| IFStruct | Requires schema/constraint evaluator |
| MMLU-Pro | Not applicable to model-free closed-book knowledge evaluation |

Current target: **6 supported / 3 require dedicated evaluators / 1 not applicable**.

## Verification trail

- Implementation commits: `bcf6dc496f580ac1755b39c2101613943ccbc006`, `38b18a20c7fda2a7949b1868d7a59e9b5ed29bd8`, `500545d2eee9b7759e1dab90a634c00575908616`, `a3f06d6d64ec4f05b46c159ff7d1657960def2ba`, `f209740e7d201d821ab19e954633c316bb50b424`.
- The first full CI attempt found one stale unit-test expectation that still expected the old GSM8K evaluator identifier. The classification and new evaluator logic were not the cause of that failure.
- Corrected the stale assertion in commit `bd99b8480e5a18cd83b0366bc827f6e35b6e5f60`.
- The correction commit did not produce a push-triggered Actions run immediately; this checkpoint update is intended to trigger the full verification against the corrected test file. Do not mark the new evaluator CI-verified until the run finishes and its report is inspected.

## Unchanged constraints

- Store v1.2 and its ranking weights remain frozen.
- DataHub remains mandatory ON for retrieval; the deterministic computation lane bypasses retrieval.
- Benchmark data stays outside production literary data and persistent memory.
- RAGTruth, MemoryBench and IFStruct remain unscored until their own matching evaluators are implemented.
- MMLU-Pro remains not applicable; do not train weights or introduce external AI inference.
- The independent human-reviewed 1,000-case acceptance gate remains open.

---

# VERIFIED BENCHMARK UPDATE — 2026-12-29

## Latest completed CI evidence

- Repository: `thandanh83-sys/JadeVerse`, branch `main`.
- Mộc Local Agent run **#52447101794** completed **SUCCESS**. Its benchmark, report-upload and full-data audit steps all completed successfully.
- Follow-up run **#52447263411** also completed **SUCCESS** after documentation synchronization.
- Retrieval report artifact: `moc-retrieval-benchmark-reports`, artifact ID `18116695022`, generated from source commit `eff0a2eb89d7f1afff686ab9cad344ac5bacf833`.
- The runner is explicitly diagnostic (`diagnostic_sample_not_independent_acceptance`), with a 100-query cap per applicable adapter, DataHub mandatory ON, temporary SQLite only, no production DataHub mutation, no model-weight training and no external AI inference.

## Latest measured retrieval results

| Benchmark | Queries | Corpus docs | MRR | Recall@1 | Recall@3 | Coverage | Zero-evidence | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ViFactCheck | 100 | 93 | 0.7717 | 0.7600 | 0.7800 | 0.79 | 0.21 | 232 ms |
| SciFact | 30 | 5,183 | 0.2000 | 0.2000 | 0.2000 | 0.20 | 0.80 | 3,546 ms |
| FastViLR | 100 | 7,301 | 0.1211 | 0.0500 | 0.1600 | 0.28 | 0.72 | 17,631 ms |
| RAGBench / HotpotQA | 100 | 399 | 0.2663 | 0.1208 | 0.1592 | 0.29 | 0.71 | 868 ms |
| HotpotQA | 100 | 985 | 0.3987 | 0.1750 | 0.2750 | 0.46 | 0.54 | 360 ms |

Interpretation and next priorities:
- FastViLR has the weakest measured retrieval and highest latency; investigate candidate-generation cost and corpus/query normalization before changing any rank formula.
- SciFact has only 30 labelled queries in this sampled run and 80% zero-evidence rate; inspect its query/corpus ingestion and retrieval compatibility before drawing conclusions from its score.
- RAGBench and HotpotQA also have high zero-evidence rates. Preserve the distinction between missing retrieval evidence and answer truth.
- ViFactCheck remains source-article retrieval only; its score does not classify claims as true or false.
- These measurements are sampled retrieval diagnostics, not full-corpus acceptance, semantic entailment, answer correctness or hallucination-refusal results.

## Full suite classification — current

| Benchmark | Capability | Status | Evaluator / next action |
|---|---|---|---|
| ViFactCheck | Vietnamese claim-to-source retrieval | Supported | Document retrieval |
| FastViLR / UIT-ViQuAD2.0 | Labelled document retrieval | Supported | Official qrels ranking |
| RAGBench HotpotQA | Grounded supporting-document retrieval | Supported | Annotated supporting-document ranking |
| HotpotQA | Multi-hop supporting-document retrieval | Supported | Supporting-fact document ranking |
| SciFact | Scientific evidence retrieval | Supported | Official BEIR qrels ranking |
| RAGTruth | Response hallucination / grounding | Requires adapter | Evaluate Mộc's actual composed responses against annotated response spans; retrieval metrics are invalid |
| MemoryBench | Episodic and temporal personal memory | Requires adapter | Isolated multi-session memory tasks, temporal updates, privacy and consent checks; never import dialogue as literary evidence |
| GSM8K | Multi-step arithmetic reasoning | Requires adapter | Must test the existing deterministic computation route; current explicit-expression and bounded solver coverage is not equivalent to GSM8K word-problem solving |
| MMLU-Pro | Closed-book model knowledge | Not applicable | No valid closed-book score for a model-free, evidence-first runtime |
| IFStruct | Structured instruction following | Requires adapter | Validate actual Mộc outputs against schemas and constraints; retrieval scores are invalid |

The supported adapters are 5/10. The remaining four evaluator adapters are not silently treated as supported; MMLU-Pro remains not applicable. Do not report the suite as fully implemented until each applicable evaluator has a matching adapter, tests and a completed CI report.

## DataHub ablation interpretation

The paired DataHub ablation report contains 40 diagnostic fixture cases and reports perfect fixture metrics with DataHub ON. Its label policy explicitly says the seed fixture is not independently human-reviewed. This result validates the paired test harness and fixture behavior only; it is not evidence of corpus-wide 100% retrieval quality or a reason to alter Store v1.2.

## Preserved constraints

- Store v1.2 scoring and ranking weights remain frozen.
- DataHub remains mandatory ON in normal runtime.
- Benchmark corpora remain isolated from production literary data and persistent memory.
- No external AI inference, model-weight training, fabricated labels, or automatic literary attribution decisions.
- The independent human-reviewed 1,000-case acceptance gate remains open.
- Existing human-review gates remain open: 1,016 unverified graph edges and six disputed-attribution markers; known poem-text gaps remain unfilled unless supported by a source.

---

# CURRENT VERIFIED CHECKPOINT — COMPLETE BENCHMARK INVENTORY + SCIFACT ADAPTER (2026-12-29)

**This section supersedes the 2026-12-28 benchmark checkpoint below.** It records implementation facts separately from pending live benchmark results.

## 1. Direct-main changes

- Repository: `thandanh83-sys/JadeVerse`; branch: `main`; no PR was opened.
- `443155b`: added capability-specific classification metadata for the complete 10-benchmark suite.
- `6e1ab14`: documented evaluator classes and unscored statuses.
- `d75662c`: runner now supports `--benchmarks all`, executes every valid retrieval adapter, and reports other suite entries explicitly as unscored rather than assigning invalid retrieval scores.
- `8964e5a`: added the official BEIR SciFact adapter using a separately pinned corpus/query dataset and official test qrels.
- `009f603`: pinned SciFact corpus and qrels revisions in the manifest.
- `b497f31`: added SciFact adapter regression tests.
- `e3287cd`: CI now invokes `--benchmarks all` and checks inventory counts.
- `eff0a2e`: fixed a Python syntax error in the report interpretation string; subsequent Validate Data run succeeded.
- `e518298`: synchronized README's supported-adapter table and status text.
- The generated manifest refresh was observed as commit `10fa2d133c4815786cea42581dcaefa032051727`.

## 2. Full benchmark classification

| Benchmark | Category | Status | Evaluation contract |
|---|---|---|---|
| ViFactCheck | Vietnamese source retrieval | Supported | Retrieve source article; not claim-truth classification |
| FastViLR / UIT-ViQuAD2.0 | qrels document retrieval | Supported | MRR, Recall@K, nDCG |
| RAGBench / HotpotQA config | Grounded retrieval | Supported | Annotated supporting-document ranking |
| HotpotQA | Multi-hop retrieval | Supported | Supporting-document ranking on labelled validation |
| SciFact | Scientific evidence retrieval | Supported | Official BEIR test qrels |
| RAGTruth | Hallucination/grounded response | Requires response-span evaluator | Not scored as retrieval |
| MemoryBench | Episodic/temporal personal memory | Requires multi-session memory evaluator | No dialogue imported as literary evidence |
| GSM8K | Deterministic arithmetic reasoning | Requires computation evaluator | Not scored as LLM generation |
| MMLU-Pro | Closed-book model knowledge | Not applicable | Invalid target for model-free evidence-first runtime |
| IFStruct | Instruction/structured output | Requires schema validator | Not scored as retrieval |

The `all` option executes the five supported retrieval adapters and includes five explicitly unscored classification rows. It does not claim that the other five datasets have been evaluated.

## 3. SciFact source pinning and adapter

- Corpus/query repository: `BeIR/scifact`, revision `b3b5335604bf5ee3c4447671af975ea25143d4f5`; configs/splits `corpus/corpus` and `queries/queries`.
- Official qrels repository: `BeIR/scifact-qrels`, revision `2938d17dc3b09882fdb8c12bbbe2e2dc0e75a029`; config/split `default/test`.
- License metadata: CC-BY-SA-4.0.
- Adapter uses positive qrels, validates relevant corpus IDs, and delegates ranking to the existing `MocLocalAgent.unified_search()` and `evaluate_retrieval()`.
- No new ranker, Store v1.2 scoring formula, model weights, remote AI inference, production DataHub write, or persistent-memory write was added.

## 4. Verification status at checkpoint write

- Validate Data run `52447101750`: **SUCCESS** after the report syntax correction.
- Auto Update Manifests run `52447101728`: **SUCCESS**; generated commit `10fa2d1...`.
- Mộc Local Agent run `52447101794`: **IN PROGRESS**, no failed steps observed at last poll; active at `Run pinned Hugging Face retrieval benchmarks in isolated temporary stores`. No aggregate HF report artifact was available at the last poll.
- A second Mộc Local Agent run `52447263411` was triggered by the README update and was still running at `Test Mộc local agent`; no failed steps observed at last poll.
- Focused RAG/DataHub validation succeeded on the preceding workflow event. Pages deployment run `52446968552` failed at GitHub Pages configuration because the repository Pages site returned Not Found; this is separate from the benchmark runner.
- The earlier failed syntax run is historical and superseded by the successful Validate Data run above.

**Do not publish new SciFact or aggregate benchmark metrics until the Mộc Local Agent run finishes and the report artifact is inspected.** The five unsupported/not-applicable datasets remain unscored pending matching evaluators and verified labels. The independent human-reviewed 1,000-case acceptance gate and all existing human-review gates remain open.

---

# CHECKPOINT — Mộc Native Cognitive Agent (nguồn sự thật hiện hành)

---

# CURRENT VERIFIED CHECKPOINT — MAIN DIRECT-INTEGRATION + FULL REPOSITORY AUDIT (2026-12-28)

**This section supersedes the historical checkpoint immediately below.** It records the newest verified main-branch state, separates completed evidence from pending reruns, and preserves unresolved human-review gates.

## 1. GitHub state and direct-main changes

- Repository: `thandanh83-sys/JadeVerse`; target branch: `main`.
- Latest generated-manifest HEAD observed: `f6d4eea8df32a60e5d708b83c6a7cfdac1c6bc1e` — `chore: auto-update Mộc capability and repository manifests`.
- Direct-main implementation commit: `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`; benchmark runner/test and manifest integration were already committed directly to `main`.
- Latest direct-main provenance hardening: `a5792274414b373eadbff2bacb12ae0fb1fc5be7` — ViFactCheck documents now preserve the source article's own `Url` in `sourceUrl`, falling back to the dataset URL only when the row has no article URL.
- Regression assertion: `76d800636236bfc59b59e457e4d70dcc62732edf` — verifies that ViFactCheck keeps the article URL.
- Generated manifest commit `f6d4eea8...` refreshed repository file hashes after the runner/test edits. Repository-map blob SHA: `48dd66d6ad8a6e20857be0e3b1e1ed758eedff05`.
- Current map summary: **793 tracked files**, **110 directories**, **2,311 static reference edges**, **0 unresolved static references**, **2 optional references**; all 793 tracked files have a declared Mộc footprint.
- PR #23 (`feat/moc-huggingface-benchmark-suite`) remains **closed and not merged**; the work was implemented directly on `main`. No new PR was created for this update.

## 2. Benchmark implementation and boundaries

- Runner: `tools/run_moc_hf_benchmarks.py`; offline adapter tests: `tests/test_moc_hf_benchmark_runner.py`; source pins and scope: `benchmarks/huggingface/manifest.json`; usage: `benchmarks/huggingface/README.md`.
- Runner reuses `MocLocalAgent.unified_search()` and `moc.agent.evaluation.evaluate_retrieval()`. No second retriever, ranker or scoring formula was added.
- Four supported retrieval adapters: ViFactCheck (article retrieval for Vietnamese claims, not truth classification), FastViLR/UIT-ViQuAD2.0 (corpus/query/qrels), RAGBench HotpotQA config (supporting-document retrieval), and HotpotQA (labelled distractor/validation split).
- Each adapter uses an isolated temporary SQLite database and temporary corpus. DataHub is mandatory ON. The production `data/` tree and persistent Mộc store are not mutated. No model-weight training or external AI inference is used.
- The 100-query cap is a diagnostic sample, not independent acceptance. Deferred rather than mis-scored: RAGTruth, MemoryBench, SciFact, GSM8K, MMLU-Pro and IFStruct; their required evaluation targets are outside the current retrieval evaluator or lack verified labels.

## 3. Latest completed main-branch Hugging Face diagnostic

Completed Mộc Local Agent run: [#52307674113](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52307674113), conclusion **SUCCESS**. Report artifact ID: `18059700885`; reflection artifact ID: `18054723878`. The report was generated on 2026-12-28 and completed all four adapters with zero adapter failures.

| Adapter | Queries | Corpus documents | MRR | Recall@1 | Recall@3 | Coverage | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|
| ViFactCheck | 100 | 93 | 0.7717 | 0.7600 | 0.7800 | 0.79 | 488 ms |
| FastViLR | 100 | 7,301 | 0.1211 | 0.0500 | 0.1600 | 0.28 | 23,965 ms |
| RAGBench / HotpotQA | 100 | 399 | 0.2663 | 0.1208 | 0.1592 | 0.29 | 1,164 ms |
| HotpotQA | 100 | 985 | 0.3987 | 0.1750 | 0.2750 | 0.46 | 708 ms |

Interpretation:
- FastViLR is the clearest retrieval-quality and latency weakness in this sample: low top-k recall, low coverage and materially higher mean latency. RAGBench and HotpotQA also show substantial zero-evidence rates (71% and 54% respectively); inspect adapter/corpus retrieval behavior before claiming broad retrieval quality.
- ViFactCheck is stronger in this sample but still has 21% zero-evidence rate.
- These are source-split, 100-query diagnostics. They do not certify answer truth, answer generation, hallucination refusal, memory, JavaScript runtime parity or corpus-wide performance. They do not close the independent human-reviewed 1,000-case acceptance gate.
- The runner's report explicitly records DataHub mandatory ON, temporary SQLite only, no production DataHub mutation, no training and no external AI inference.

## 4. Repository-wide read/index/reflection checkpoint

Latest completed reflection artifact: `moc-repository-reflection-summary`, artifact ID `18054723878`, produced by successful main run #52307674113.

- Repository map coverage: **793/793 tracked files** represented; one Git submodule link is tracked separately.
- Internal repository indexing: **794/794 components indexed**, 10 binary files, 0 unreadable files, 0 skipped files; four secret values were redacted by the indexing pipeline.
- Reflection: **794/794 files/components accounted for**, 0 unreadable files, 10 binary files; passes: observe, understand, connect, critique. Policy is read-only: no source execution, no learning and no mutation.
- Manifest coverage audit: 793 manifest entries match 793 tracked files; no missing/extra entries, no missing-on-disk files, no hash mismatches or unsafe paths. Coverage ratio 1.0; 792 content hashes are verified because the remaining tracked entry is a Git submodule link.
- System graph snapshot: 1,273 nodes, 8,187 edges, 2,311 repository references, 362 data files, 235 data records, 1 runtime graph snapshot and 1 submodule. It reports 97 unresolved data-reference nodes; this is distinct from the repository file map's 0 unresolved static references.
- Reflection file-map content hash: `7c549973c259d0af12a5f55199fe0fc6e238dab231186313cc68484bd8e97a89`; data-map hash: `9c8e722d5df4170f7b981cd3ea8b6fc0defd2bb2728e8e14d461b017f0364746`.
- Structural reflection is not semantic proof of every file's meaning, correctness or runtime behavior.

## 5. Full literary data, graph and integrity checkpoint

Latest completed audit bundle from main run #52307674113:

- Source inventory: **944/944 source identities in sync**, 301 files scanned, 62 internal files skipped by source-inventory policy, 0 missing identities, 0 stale identities, 0 parse errors, 0 source-integrity errors. Reconciliation is read-only with zero proposed actions and no database mutation.
- Data integrity: 944 records checked across 298 source files; 943 body records checked and one collection-metadata body check skipped by policy; 0 errors.
- Typed Graph: 1,167 nodes, 31,591 edges, 944/944 record-node coverage, 0 structural violations. **1,016 edges remain unverified** and must not be auto-promoted.
- Source conflict scan: 944 records checked; status `review_required`; **6 disputed-attribution markers remain unresolved**. The scan is read-only and never selects an author/version winner.
- Feedback audit: 0 audit entries and 0 record targets; no live feedback-learning gain is claimed.
- Architecture audit: 59 Python files, 6 JavaScript files, 760 Python functions, 130 complexity hotspots above the review threshold, 0 security-pattern matches and 0 parse errors. Complexity hotspots are review findings, not automatic failures.
- Existing literary checkpoint: 254 Quốc Âm Thi Tập poem IDs; three known source-text gaps remain `nhan-tran` (line 7), `tru` (line 6) and `nghien-trung-nguu` (final two lines). Do not reconstruct these missing lines.

## 6. Current Actions state on the newest direct-main code

The following run was triggered by the provenance hardening/test commits, source SHA `76d800636236bfc59b59e457e4d70dcc62732edf`:

| Workflow | Run | State at this checkpoint |
|---|---:|---|
| Mộc Local Agent | `52332386178` | **IN PROGRESS** — 30 steps completed; pinned Hugging Face benchmark step active; 0 failures observed. The adapter unit tests and optional `datasets` install have passed. |
| Live Browser E2E — GitHub Pages | `52332386077` | **FAILURE** — Pages returned HTTP 404 on repeated requests to the base URL; exact deployed source could not be verified and the Chromium journey was skipped. |
| Browser E2E — Mộc and public UI | `52332385904` | **SUCCESS** |
| Focused RAG and DataHub validation | `52332386040` | **SUCCESS** |
| Deploy to GitHub Pages | `52332386026` | **SUCCESS** |
| Validate Data | `52332386025` | **SUCCESS** |
| Auto Update Manifests | `52332385985` | **SUCCESS**; generated manifest HEAD `f6d4eea8df32a60e5d708b83c6a7cfdac1c6bc1e` |

The prior completed benchmark run #52307674113 and its report above are valid completed-main evidence, but they predate the latest ViFactCheck source-URL provenance fix. The newer run #52332386178 is the acceptance rerun for that fix; do not mark it successful until the full job finishes.

## 7. Human acceptance gates remain open

- 1,016 Typed Graph edges still require source-backed human decisions.
- Six attribution conflict markers remain unresolved; no automated authorship adjudication is allowed.
- The independent 1,000-case human-reviewed benchmark remains unpopulated/uncertified. The four Hugging Face samples do not substitute for it.
- Semantic entailment, cross-source contradiction adjudication, independent security review and broad human-reviewed retrieval quality remain unproven.
- Store v1.2 and its ranking weights/formulas remain frozen. DataHub stays mandatory ON in production retrieval.
- No missing poem text, source excerpt, authorship or rights status is to be reconstructed or promoted without evidence and required human review.

**Checkpoint policy:** this section is the current main-branch state. Keep pending workflow states pending, keep historical run evidence separate from newer source SHAs, and never convert structural coverage or retrieval metrics into claims of semantic correctness.

---

# HISTORICAL CHECKPOINT — DIRECT MAIN HUGGING FACE RETRIEVAL INTEGRATION (2026-12-28)

This earlier section is retained for traceability. The CURRENT VERIFIED CHECKPOINT above supersedes its branch, HEAD, map and CI-status observations.

## 1. Repository and direct-main state

- Repository: `thandanh83-sys/JadeVerse`; active/default branch: `main`.
- Latest functional integration commit: `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`.
- Latest generated-manifest HEAD observed after that integration: `c73f2191864115de5fd7771d82d418667fcec5a7` (2026-12-28 13:38 UTC).
- Manifest commit message: `chore: auto-update Mộc capability and repository manifests`. It updates the generated `docs/repository-file-map.json`; it does not modify the benchmark runner, benchmark adapters or Store v1.2.
- Repository-map blob at that HEAD: `6f9b3f4986e44b6db94d176afc2765081b854500`.
- Latest map summary: **793 tracked files**, **110 directories**, **2,311 static reference edges**, **0 unresolved static references**, **2 optional references**; all 793 tracked files have a Mộc footprint. This is a repository map, not a claim that 793 files were semantically read or decoded.
- PR #23 (`feat/moc-huggingface-benchmark-suite`) is **CLOSED and NOT MERGED**. It was superseded by explicit direct commits to `main`; no open PR is required for this work. Historical PR URL: https://github.com/thandanh83-sys/JadeVerse/pull/23.
- The PR's earlier workflow run is historical branch evidence only, not acceptance evidence for `main`.

## 2. Direct-main commits and files

The following files were committed directly to `main`:

| Commit | File | Purpose |
|---|---|---|
| `6521ffedfd24cd23ddd90623653642b956c30474` | `tools/run_moc_hf_benchmarks.py` | Runner for the existing Python Local Agent retrieval/evaluation path |
| `97f7aeba710ecd78eebdac6461419363236a1d5c` | `tests/test_moc_hf_benchmark_runner.py` | Offline unit tests for the four adapters |
| `47bcf2e3cd68827e46f249807008bea5b642f005` | `benchmarks/huggingface/README.md` | Run instructions, benchmark scope and limits |
| `645edb65808ff35ba38d279fa6fbd3e39aa8139f` | `benchmarks/huggingface/manifest.json` | Initial upstream source pins and evaluation policy; private mirror revisions subsequently added in commit `5afe63b1b846af25bde5e9c4caceb55b88fdc716` |
| `5afe63b1b846af25bde5e9c4caceb55b88fdc716` | `benchmarks/huggingface/manifest.json` | Verified private mirror revisions, visibility and licenses |
| `d2cc16d05eb506f9ff8498ddcafb5fb5f37c545f` | `benchmarks/huggingface/README.md` | Distinguishes private archive mirrors from public upstream CI sources |
| `30974760488ddd8d629b52eb6c2f6f6e6219f9bf` | `.github/workflows/moc-local-agent.yml` | Adapter tests, optional dataset-reader install and benchmark execution in CI |

No second retrieval engine, ranker or scoring formula was added. The runner calls `MocLocalAgent.unified_search()` and the existing `moc.agent.evaluation.evaluate_retrieval()`. `moc/agent/store.py` and Store v1.2 ranking weights/formulas were not changed.

## 3. Upstream benchmark sources checked and pinned

The four Hugging Face repositories were checked against their dataset metadata, source revision SHA, license and actual Dataset Viewer split/schema before being pinned.

| Adapter | Repository / pinned revision | Split and available labels | License |
|---|---|---|---|
| ViFactCheck | `tranthaihoa/vifactcheck` @ `2df623632299a3459ad95feeff9ac67d7205a42a` | `default/test`; 1,447 rows | MIT |
| FastViLR / UIT-ViQuAD2.0 | `noname002/taidng-UIT-ViQuAD2.0` @ `a1111c64264d2561fbd67293ad6db9d6f335c10a` | `corpus/test`, `queries/test`, `qrels/test`; 7,301 rows in each config | Apache-2.0 |
| RAGBench HotpotQA config | `galileo-ai/ragbench` @ `97808f3e5fd16ede40bbff6c2949af8139b2eb7b` | `hotpotqa/test`; 390 rows, sentence-support annotations | CC-BY-4.0 |
| HotpotQA | `hotpotqa/hotpot_qa` @ `1908d6afbbead072334abe2965f91bd2709910ab` | `distractor/validation`; 7,405 rows with supporting facts | CC-BY-SA-4.0 |

### Private Hugging Face archive mirrors — metadata verified 2026-12-28

The private archive index and its 11 dataset repositories were checked through Hugging Face repository metadata. All 12 are marked `private`. Their commit revisions and license labels are pinned in `benchmarks/huggingface/manifest.json`; GitHub stores the metadata only, not private dataset payloads.

| Private repository | Verified revision | License |
|---|---|---|
| `dhains/moc-benchmark-suite` (index) | `ea38857967a08b8b54f3e894a507a4a27bf02b8d` | Index |
| `dhains/moc-bench-vifactcheck` | `0ae2c6ec2919591c9cfbc43db54a924f46e6349e` | MIT |
| `dhains/moc-bench-fastvilr-uit-viquad` | `6d2867288e2605ae8efcf1660c866fd142bdec27` | Apache-2.0 |
| `dhains/moc-bench-ragtruth` | `9783bfb50fb816b27ed65b00a4ee367f64cd4125` | Apache-2.0 |
| `dhains/moc-bench-ragbench` | `a06bfe171caadcba09594687b5de822507cb9816` | CC-BY-4.0 |
| `dhains/moc-bench-memorybench` | `d40a894314d99929924f15761031e295237ac06c` | MIT |
| `dhains/moc-bench-hotpotqa` | `4b0972f622ce84fed3b7df245d032e425576022d` | CC-BY-SA-4.0 |
| `dhains/moc-bench-scifact` | `33de47f2dd00d084f6b8e820c93a110b706779d8` | CC-BY-SA-4.0 |
| `dhains/moc-bench-scifact-qrels` | `fe9e380b5b65427ca1219ceed291d498f07c9e26` | CC-BY-SA-4.0 |
| `dhains/moc-bench-gsm8k` | `d0004083f0553eb27bc386de2bf4557f427810c5` | MIT |
| `dhains/moc-bench-mmlu-pro` | `239eeedc784788399d30491c4c1ed846cb2626d9` | MIT |
| `dhains/moc-bench-ifstruct` | `2d3f224b14414fa0a4a6a40729a7b31e9748ba74` | Apache-2.0 |

The default CI runner deliberately loads the separately pinned public upstream repositories from `retrieval_adapters`, not these private mirrors. It therefore does not require an HF private-repository token and does not silently substitute mirror contents for the public upstream benchmark sources.

Adapter semantics are intentionally distinct:
- ViFactCheck measures retrieval of the article associated with each Vietnamese claim; it does **not** measure whether the claim is true or false.
- FastViLR uses the dataset's corpus, query and positive qrels.
- RAGBench derives relevant document IDs from supporting sentence keys.
- HotpotQA maps gold supporting-fact titles to context documents. The labelled validation split is used because the public test split does not expose the gold supporting-fact labels used by this adapter.

## 4. Isolation, sampling and evaluation boundary

- Default CI sample: up to **100 queries per adapter**, deterministically shuffled with a fixed seed. FastViLR loads the full test corpus and qrels while selecting a bounded query sample.
- Each adapter uses a fresh temporary SQLite database and a temporary JSONL corpus; the temporary directory is discarded after evaluation.
- The runner does not write to the production `data/` tree or persistent `~/.moc` database.
- DataHub policy is `mandatory_on`; no ordinary DataHub-off production path is introduced.
- No model-weight training, remote AI inference, or raw benchmark-data upload as a CI artifact is added.
- The report explicitly labels the result `diagnostic_sample_not_independent_acceptance`. A capped sample is not the independently reviewed 1,000-case acceptance benchmark.
- Deferred rather than mis-scored: RAGTruth (generated-response hallucination spans), MemoryBench (episodic/cross-session temporal memory), SciFact (verified qrels not established for the mirrored suite), GSM8K (open-ended word-problem evaluation), MMLU-Pro (model-knowledge/generation evaluation), and IFStruct (structured generation evaluation).

## 5. Verified main-branch Actions state at this checkpoint

All statuses below refer to the push-triggered workflow runs associated with integration SHA `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`, not PR #23's earlier branch run.

| Workflow | Run | State at last inspection | Evidence / note |
|---|---:|---|---|
| Focused RAG and DataHub validation | #4285 / `52307429479` | **SUCCESS** | 9/9 job steps on follow-up metadata/docs commit |
| Validate Data | #6395 / `52307429467` | **SUCCESS** | 15/15 job steps on follow-up metadata/docs commit |
| Deploy to GitHub Pages | #5598 / `52307429575` | **SUCCESS** | 9/9 steps on follow-up metadata/docs commit |
| Auto Update Manifests | #4344 / `52307700094` | **SUCCESS** | Generated manifest commit `c73f219...`; latest repository-map blob `6f9b3f4...` |
| Mộc Local Agent | #1153 / `52306531108` | **IN PROGRESS** | 30 steps completed; live pinned Hugging Face retrieval step active; no failed steps observed. Existing baseline, six adapter unit tests and `datasets` installation passed |
| Mộc Local Agent (follow-up after private mirror metadata) | #1159 / `52307700168` | **IN PROGRESS** | 25 steps completed; Chinh Phụ Ngâm body/candidate diagnostic active; no failed steps observed. Hugging Face benchmark step is later in this workflow |
| Browser E2E | #1793 / `52307429456` | **SUCCESS** | 16/16 job steps on follow-up metadata/docs commit |
| Live Browser E2E — GitHub Pages | #785 / `52307429354` | **FAILURE** | Exact deployed `index.html`, `js/main.js` and `sw.js` hashes passed; Chromium timed out after 15 s waiting for `#encyclopedia-container summary.ency-card-summary`. Artifact `18055835686`; one job rerun was requested and its outcome is tracked separately |

At the latest inspection, the Mộc workflow #1153 had completed 30 steps successfully, including the existing labelled retrieval baseline, all six new offline adapter tests and installation of the optional `datasets` reader. The active step was the live pinned Hugging Face dataset execution. A second Mộc workflow #1159, triggered by the subsequent private-mirror metadata/README update, had completed 25 steps and was running the Chinh Phụ Ngâm diagnostic; the live Hugging Face step is later in that workflow. Neither run had a failed step at the latest poll.

The follow-up Actions on the newer metadata/docs commit reported Validate Data #6395, Focused RAG/DataHub #4285, Pages Deploy #5598 and Browser E2E #1793 as SUCCESS. Live Browser E2E #785 did fail after the remote Pages core-file hashes matched the checked-out source: its Chromium journey timed out waiting for `#encyclopedia-container summary.ency-card-summary`. Artifact `18055835686` was uploaded and a rerun of the failed job was requested. The earlier Live Browser E2E #781 on the functional integration SHA had passed; the later failure is not suppressed or treated as success.

**No Hugging Face retrieval score is recorded here** because the main-branch benchmark report had not been produced at the last inspection. Do not copy a score from the old PR branch run into this main checkpoint.

## 6. Existing Mộc state and acceptance gates preserved

- DataHub remains mandatory ON in normal retrieval. The DataHub-OFF path remains controlled CI ablation only.
- Python Local Agent and browser JavaScript remain distinct runtimes; the local bridge is opt-in and localhost-only.
- Literary evidence, internal repository references and conversation context remain isolated lanes.
- Store v1.2-FINAL-MASTER remains frozen. No ranking weight, scoring formula or source corpus was changed by this benchmark integration.
- The current data checkpoint records 254 Quốc Âm Thi Tập poem IDs. Three known transcription gaps remain source gaps: `nhan-tran` (poem 249, line 7), `tru` (poem 252, line 6), and `nghien-trung-nguu` (poem 254, final two lines). They must not be reconstructed.
- Earlier functional full-store audit baseline: 944 source records, 1,167 Typed Graph nodes, 31,591 edges, 944/944 record-node coverage and 0 structural violations. **1,016 edges remain unverified** and six disputed-attribution markers remain unresolved; no automated approval is permitted.
- Feedback audit baseline: 0 real feedback entries and 0 targets. No live feedback learning gain is claimed.
- Semantic entailment, cross-source contradiction adjudication, human review of disputed authorship, independent security review and complete same-SHA acceptance remain open.
- The independent human-reviewed 1,000-case benchmark remains unpopulated. The new four-source Hugging Face diagnostic does not close that gate.

## 7. Next evidence required before full acceptance

1. Finish Mộc Local Agent run #1153 and inspect the Hugging Face report. Record per-adapter query count, corpus count, MRR, Recall@1/@3, latency, failure details and DataHub policy exactly as emitted.
2. Inspect the benchmark artifact and review any adapter/data/schema errors before calling the diagnostic usable.
3. Confirm Browser E2E and Live Browser E2E outcomes on the integration SHA.
4. Re-run or inspect complete acceptance workflows on one exact code SHA; generated manifest commits must be recorded as separate derived-map heads.
5. Keep the 1,016 Graph-edge reviews, six attribution decisions, 1,000-case independent benchmark, semantic entailment, feedback evidence and security acceptance open until actual reviewer-backed evidence exists.

**Checkpoint policy:** historical entries below are retained for traceability. This section is the latest verified integration snapshot and must be refreshed when the currently running main-branch workflows finish. No pending check is treated as success, no missing score is inferred, and no human-review gate is closed by automation.

## Verified update — 2026-12-26, source conflict scan and latest CI

- Current branch HEAD at documentation refresh: `4cfd3084efa91175124b473c5527d40d6fdde4a9` (manifest-generated commit).
- Full-store source attribution audit is wired into `moc/agent/__main__.py` as `--source-conflict-audit`, after full ingestion. Its workflow step is `Audit source attribution conflicts across the full literary store`; output is uploaded as `moc-source-conflicts-report.json`.
- On 944 ingested records, this read-only scan returned `review_required` with six explicit disputed-attribution markers (including records for Lưu Hương Ký, Nam Quốc Sơn Hà and Tây Du Ký). All entries remain `unresolved_requires_review`; no author or version is selected automatically. These are source-metadata flags, not adjudicated authorship conclusions.
- The conflict detector groups records only by explicit `workId/canonicalWorkId`. Without such a key, it reports a record-level marker, not a work-level disagreement. The audit is read-only and does not mutate source records, graph edges or rights.
- Manual review protocol: `moc/agent/REVIEW_PROTOCOL.md` defines the evidence ledger and reviewer gates for all 1,016 unverified Graph edges and the 1,000-case acceptance benchmark. The protocol itself does not approve any edge or label.
- Latest fully successful Mộc Local Agent run at this point: [#51969973604](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973604), source SHA `13a3305fc6d02c639b0ad8f7706e68458316d297`; 225 Python Mộc tests, 9 defensive-skill tests and 9 benchmark/data-validator tests passed. The run also completed full ingestion/integrity, catalogue, graph, feedback, source-conflict audit, retrieval benchmark, paired DataHub ablation, artifact upload and Nguyễn Trãi unified-search smoke test.
- Artifact: [moc-retrieval-benchmark-reports #17920850757](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973604/artifacts/17920850757).
- Browser E2E [#51969973531](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973531), Live Pages E2E [#51969973540](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973540), Focused RAG/DataHub [#51969973551](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973551) and deploy [#51969973508](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973508) passed on the same source commit `13a3305...`.
- Latest manifest SHA is newer than the fully tested source SHA. A single-SHA end-to-end acceptance gate is still open.
- Remaining human gates: 1,016 Graph edges require source-backed decisions; 1,000 independently reviewed benchmark cases are not populated; feedback store had zero real audit events/targets; semantic claim entailment and contradiction adjudication remain unproven. Keep Store v1.2 and ranking weights frozen.

## Latest implementation and acceptance update — 2026-12-26

### Repository state
- Current `main` HEAD at this refresh: `4cfd3084efa91175124b473c5527d40d6fdde4a9` (automated manifest update).
- Latest functional source change: `a2f04054ae476c99ad9d9d75880db64505951dd8` (browser memory migration and ambiguous-context guard); regression commit: `7b0ed5469b4046041a698f57873005293ff2a3b9`.
- Evidence validation source hardening: `7f541cf3cc8cc6b47c59f2bce3a8c16f21047b47`; regression coverage: `c1ac7d37703b1d5a9043aed949899f30a9292f0e`.
- Earlier integration commit `2ef83b4a131923019f724b89a6b6e9bcc359cbc0` added runtime integration of evidence/claim audits and persistence assertions. This is the latest full Mộc Local Agent run in this audit set that is confirmed green; later hardening and browser-memory commits have newer runs in progress and must be checked independently.

### Newly integrated implementation
- Python `MocLocalAgent.ask()` now runs Evidence Contract v2 structural/provenance checks, Claim–Evidence pointer checks and retrieved-source conflict detection before output attestation. The audit bundle is embedded in the claim-evidence contract before HMAC issuance and persisted in the turn snapshot.
- Evidence checks cover selected IDs, source ID/path/repository path, evidence lane, content-reference status, content availability/verification prerequisites and rights-status consistency. Exact body spans reject malformed objects, boolean offsets, mismatched slices and out-of-range offsets.
- Rights metadata remains conservative: unknown rights are never promoted to Public Domain. Source-level declared rights may not be overridden by the output contract.
- Claim validator checks allowed source fields, record identity/path pointers, exact body spans and a bounded set of deterministic derivations. It explicitly reports `semantic_entailment: not_proven`; this is mechanical traceability validation, not semantic truth verification.
- Query-time conflict detection uses retrieved evidence; a separate `--source-conflict-audit` scans the full literary SQLite store. Both require explicit stable `workId/canonicalWorkId` to compare records, report record-only markers separately, and never select an attribution. Only explicit disputed/conflict/uncertain markers are flagged; ordinary “attributed” is not a dispute.
- JS and Python now share `tests/fixtures/moc-input-contract-parity.json`: eight golden regression cases for empty input, accented/unaccented text, intent prefixes, comparison, preserved original whitespace and context/exclusion passthrough. Fixture status is explicitly `regression_only_not_independently_human_reviewed`; this is not full semantic parity.
- Browser memory now migrates legacy array storage `vandao_ai_memory` into `vandao_memory_v2`. The legacy key is deleted only after successful v2 persistence; migration preserves history if storage writes fail. Context resolution no longer falls back to the first result when multiple entities exist and no unique target was stored.
- Memory migration tests cover legacy conversion, ambiguous multi-result non-resolution and failed-write preservation. Existing Python tests cover SQLite restart persistence, feedback migration/rollback, injection quarantine, zero-width normalization, empty-corpus abstention and corrupt-ingestion rollback.

### CI evidence and data status
- Full Mộc Local Agent run `51968201683` on code commit `2ef83b4a131923019f724b89a6b6e9bcc359cbc0`: SUCCESS. It ran 216 Python Local Agent tests, 9 defensive-skill tests and 9 catalogue/data validator tests; ingestion, strict source audit, catalogue audit, graph audit, unverified-edge export, feedback audit, internal repository indexing, retrieval benchmark, DataHub paired ablation and Nguyễn Trãi unified-search smoke test all completed successfully.
- Browser E2E `51968201671`, Live Browser E2E `51968201755`, Focused RAG/DataHub `51968201738` and Pages deployment `51968201674` all completed successfully on `2ef83b4...`. Live E2E verified the deployed Pages blobs match the checked-out source before Chromium journeys.
- Evidence-hardening batch `7f541cf...` passed Focused RAG/DataHub `51968747957` and Browser E2E `51968747942` and Live Browser E2E `51968747986`. On `c1ac7...`, Focused RAG/DataHub `51968772128`, Pages deploy `51968772124` and Live Browser E2E `51968772148` passed; Mộc Local Agent `51968772202` and Browser E2E `51968772149` were still in progress at the time of the last poll.
- Browser memory implementation `a2f0405...` triggered Mộc Local Agent `51969091174`, Browser E2E `51969091180` and Live Browser E2E `51969091148`; these were still running at last poll. Do not mark this final browser-memory batch accepted until their outcomes are checked.
- Latest successful full data audit from run `51968201683`: 944 records, 298 source files, 943 body-bearing records, 1 collection metadata-only record excluded from body comparison, zero ID/path/body errors. Catalogue: 94 works, 82 authors, 24 genres and 18 theory volumes, zero errors/warnings.
- Graph: 1,167 nodes, 31,591 edges, 944/944 record-node coverage, zero structural violations. **1,016 edges remain unverified** and are exported for review; the queue asserts all remain `unverified` with `decision=null`. This is not completed semantic graph verification.
- Feedback audit: zero real audit entries, zero targets and zero orphan targets. This proves structural cleanliness only; no real feedback cycle or ranking gain has yet been measured.
- DataHub 40-case paired delta on the diagnostic fixture: recall@1 +0.015625, recall@3 +0.04166667; work_recall@1 +0.07142857, work_recall@3 +0.19047619; record_recall@1/@3 unchanged at 0; precision@1 +0.03125, precision@3 +0.09375; false-positive rate delta −0.0703125; mean latency increased about 385.95 ms. The report explicitly limits interpretation to paired diagnostics.
- Artifact `moc-retrieval-benchmark-reports`: [run 51968201683 artifact 17919903096](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51968201683/artifacts/17919903096). SHA-256 of ZIP: `1b66e9170389658f08644cfd0dfcdb5df87f9cc68f6115b4600b05f59d1a86a2`.

### Remaining acceptance blockers — not waived
1. Human review of all 1,016 unverified Graph edges, with a documented source-backed decision for each edge. Until then, keep them out of verified factual traversal.
2. Populate and independently review the 1,000-case benchmark with immutable labels, source excerpts and fixture hash. The conditional workflow step succeeding while the benchmark file is absent does not mean 1,000 cases ran.
3. Independently review the shared JS/Python input matrix and expand it to dialect, abbreviations, correction, ambiguous entities, follow-up references, abstention and adversarial input. Eight golden cases are only a regression subset.
4. Semantic claim entailment, cross-source contradiction resolution and disputed authorship review still need independently adjudicated examples. Structural pointers and lexical matches are not semantic proof.
5. Run the complete acceptance workflows on a single final source SHA after the latest hardening and browser-memory commits; current CI evidence is split across commits and automation-generated manifest HEADs.
6. Feed real user feedback through a measured cycle (event → audit snapshot → retrieval delta → rollback → rank restoration) before claiming the system learns from usage.
7. Extend cross-runtime timeout/cancellation/corrupt-store/restart/recovery and browser-memory persistence acceptance. The current memory migration code has dedicated tests, but its newest end-to-end runs must finish successfully.

Do not award final system acceptance while any of these blockers remains open. Store v1.2-FINAL-MASTER and its ranking weights remain frozen.


## Latest implementation and acceptance update — 2026-12-26

### Repository and verified source snapshot

- Repository: `thandanh83-sys/JadeVerse`; branch: `main`.
- Latest main HEAD when this checkpoint was refreshed: `4a97f7b2ac48161114b88699a43b06df94211176` (automated manifest update after review-protocol commit).
- Latest fully green **code + CI source SHA**: `96cc549fc655d4834668e0fc8013f883cb142c02`.
- Full Mộc Local Agent run: [51969542772](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542772).
- On the same source SHA, Browser E2E [51969542746](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542746), Live Browser E2E [51969542749](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542749), Focused RAG/DataHub [51969542793](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542793), Pages deploy [51969542750](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542750) and Auto Update Manifests [51969542727](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542727) all completed SUCCESS.
- Review protocol documentation was added at `moc/agent/REVIEW_PROTOCOL.md` (commit `13a3305fc6d02c639b0ad8f7706e68458316d297`). Its own full test/E2E acceptance run [51969973604](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973604) plus Browser E2E [51969973531](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973531) and Live E2E [51969973540](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973540) was still running at this refresh; focused RAG/DataHub [51969973551](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973551) and Pages deployment [51969973508](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969973508) passed. Do not conflate the green `96cc549` run with completion of the later doc-only commit's in-progress runs.

### Implemented changes now covered by automated tests

- JS `SmartInputParser` accepts canonical snake_case and legacy camelCase option names, sanitizes context entities/exclusion IDs consistently with Python, and handles null options.
- The Mộc workflow runs five Node suites: Agentic RAG, Memory/Dialogue, semantic InputUnderstanding matrix, Language Adaptation, and ledger/cancellation. It also runs Python Local Agent, defensive skills, data validators, ingestion and strict audits.
- Directory ingestion uses a SQLite savepoint: malformed later input rolls back the whole directory-ingest invocation. Tests cover a non-object JSON array member, a later corrupt JSON file and empty-corpus abstention.
- Graph review export enumerates the unverified edges read-only; CI checks queue count against Graph audit and requires every decision to remain null/unverified.
- Evidence Contract v2 and Claim–Evidence structural validators are integrated into the Python response pipeline and persisted before HMAC output attestation. Checks cover canonical source identity/path, content-reference parity, content availability/verification, rights consistency and safe body spans.
- Source-conflict detection flags retrieved-record author disagreement and explicit disputed/conflict/uncertain markers; it does not choose a winner. The contract deliberately reports `semantic_entailment: not_proven`.
- Browser memory migrates the legacy array key `vandao_ai_memory` into `vandao_memory_v2` only after a successful write. Multi-entity legacy turns do not select the first result when no focal entity is known.
- `moc/agent/REVIEW_PROTOCOL.md` now defines the human review process and exact distribution/evidence requirements for the 1,000-case benchmark.

### Exact results from Mộc run 51969542772

- JS runtime regression suites: **88 passed, 0 failed**.
- Python Mộc Local Agent suite: **224 passed**.
- Defensive security skills: **9 passed**.
- Catalogue/data validator tests: **9 passed**.
- All workflow steps completed SUCCESS, including full ingestion, strict source audit, catalogue integrity, Graph audit, unverified-edge export, feedback audit, repository internal-file index, benchmark, DataHub paired ablation and Nguyễn Trãi unified retrieval smoke test.
- Source integrity report: **944 records**, **298 source files**, **943 body-bearing records**, 1 collection metadata-only record excluded from body comparison; **0 ID/path/body errors**.
- Catalogue: **94 works, 82 authors, 24 genres, 18 theory volumes**, **0 errors, 0 warnings**.
- Internal repo index: **666/666 tracked files**, 0 read errors. Binary entries are indexed using the supported binary metadata/hash handling; this does not assert that binary payloads were decoded as text.
- Graph: **1,167 nodes**, **31,591 edges**, **944/944 record-node coverage**, 0 structural violations; **1,016 edges remain unverified**.
- The complete 1,016-edge queue was included in the artifact. Counts by relationship: `author_of=155`, `has_edition=280`, `has_status=418`, `in_genre=8`, `written_by=155`. No unverified edge was automatically promoted.
- Feedback audit: 0 entries, 0 targets and 0 orphan targets. Store is structurally clean; there is no live feedback sample to measure learning or ranking impact.

### Retrieval diagnostic and artifact

- DataHub paired ablation uses the same 40-case diagnostic fixture and same corpus snapshot. DataHub ON: MRR/top-1 hit 1.0, false-positive rate 0%, mean latency approximately **1,177.998 ms**. DataHub OFF: MRR/top-1 hit 0.96875, work top-1 hit 0.85714, false-positive rate 7.03125%, mean latency approximately **833.537 ms**.
- ON minus OFF: Recall@1 **+0.015625**, Recall@3 **+0.04166667**, work Recall@1 **+0.07142857**, work Recall@3 **+0.19047619**, Precision@1 **+0.03125**, Precision@3 **+0.09375**, false-positive rate **−0.0703125**, mean latency **+344.460776 ms**. Record Recall@1/@3 unchanged.
- These are paired **diagnostic** results only. The 40-case fixture is not independently human-reviewed and cannot support a corpus-wide quality claim.
- The separate 8-case regression benchmark in the same artifact reported false-positive rate **3.125%**; the small regression fixtures remain test seeds, not independent ground truth.
- Artifact: [moc-retrieval-benchmark-reports — run 51969542772](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542772/artifacts/17920915335). SHA-256: `2e58417cb3b43243812b2f1c46780c6e6dd10b059476494c4d61b4c4e5a367b1`.

### Acceptance gates that remain OPEN

1. Human review of all 1,016 Graph edges, with per-edge evidence, reviewer, timestamp and decision. Until then, all remain unverified and excluded from verified factual traversal.
2. Populate and independently review the 1,000-case benchmark with the exact category distribution and source excerpts/hashes. The conditional CI validator may pass when the file is absent; this does not mean 1,000 cases ran.
3. Extend JS/Python parity beyond the eight shared regression cases to dialect, abbreviations, correction, ambiguity, follow-up references, abstention and adversarial inputs; independently review labels.
4. Implement and evaluate semantic claim entailment, cross-source contradiction resolution and disputed authorship decisions. Current structural validation/HMAC does not prove factual truth.
5. Memory contradiction and cross-session recovery semantics remain open. Migration and ambiguity guards are covered; they do not yet reconcile contradictory remembered facts.
6. Exercise a real feedback cycle and measure ranking effect; current audit has zero events.
7. Complete the full adversarial/recovery matrix across both runtimes (timeout, cancellation, corrupted files/database, empty corpus, restart and recovery).
8. Run the entire acceptance set against one final SHA after the review-protocol documentation update; its Mộc and browser runs were still in progress at this refresh.

Store v1.2-FINAL-MASTER, its ranking weights/formulas and the literary corpus were not changed in this implementation batch. No benchmark labels or Graph decisions were fabricated.


> Cập nhật 2026-12-26. Phần lịch sử bên dưới để truy vết; khi mâu thuẫn, mục hiện hành này được ưu tiên.

## Trạng thái triển khai đã kiểm chứng — 2026-12-26

- Repository: `thandanh83-sys/JadeVerse`; branch `main`; current `main` HEAD at the latest documentation refresh: `dece5abdae0a230e58fce30ff0740e1ceeba3a79` (auto-update manifests). Latest fully green full Mộc implementation run in this audit set: `2ef83b4a131923019f724b89a6b6e9bcc359cbc0`; later hardening and browser-memory commits remain under separate CI verification.
- Giữ nguyên `moc/agent/store.py` và công thức Store v1.2-FINAL-MASTER; không đổi trọng số, ranking hoặc corpus để ép parity.
- Python Input Contract v2 tra entity từ Knowledge Store hiện hữu; contract phát ra intent chuẩn `analyze/compare/search`, subject có dấu và normalized variants, `context_entities`, `exclude_ids`, ambiguity status. Follow-up reference chỉ tái sử dụng exact evidence IDs của lượt trước, không trích câu trả lời cũ làm bằng chứng.
- Python Evidence Contract v2 và Claim–Evidence v1 gắn answer lines với source fields hoặc exact body spans, hoặc ghi rõ derived/non-factual/unmapped. HMAC attestation bao phủ answer, evidence IDs, source refs và claim-evidence contract. Đây là audit projection, không phải semantic entailment proof.
- Strict source audit đã kiểm tra 944 records từ 298 source files; 943 records có body; 0 lỗi ID/path/body. Poetry collection metadata-only không bị ép thành full-text record.
- Catalogue validator read-only kiểm tra duplicate IDs/titles, author references/reverse links, genre IDs/parent, detail paths, text/content files và manifests; workflow Mộc xuất báo cáo JSON có schema, counts, errors và warnings.
- Repository internal index kiểm kê 666/666 Git-tracked files trong lần chạy được kiểm tra, 0 lỗi đọc; file nhạy cảm được redaction. `internal_files` vẫn tách khỏi literary evidence.
- Typed Graph audit: 1.167 nodes, 31.591 edges, 944/944 record-node coverage, 0 structural violations. Kết quả này không thay thế việc duyệt ngữ nghĩa từng quan hệ.
- Feedback audit: 0 orphan targets trong lần chạy được xác minh; feedback snapshot giữ provenance, hệ số tác động vẫn theo Store v1.2.
- DataHub ablation chỉ là benchmark control CI: cùng SQLite snapshot và cùng 40-case diagnostic fixture, một lần ON và một lần OFF. Fixture chưa có nhãn human-review độc lập; không dùng delta để tuyên bố chất lượng toàn corpus.
- Trên cùng code SHA `6e569db9fe1e2b34ca30b89da4c89ca59a03edce`: Mộc Local Agent run `51966957024`, Focused RAG/DataHub `51966957032`, Browser E2E `51966957109`, Live Browser E2E `51966957040`, Deploy Pages `51966957039` đều SUCCESS. Auto Update Manifests `51966957132` tạo HEAD tài liệu `f86122c100ea5ce54f4b53e6b131419b5318d3dd`. Live check đối chiếu Git blob `index.html`, `js/main.js`, `sw.js` với Pages trước Chromium journeys. Service Worker revision gần nhất được kiểm tra là `v0.0.12`.
- Không công bố Mộc có suy luận ngữ nghĩa tổng quát, tự học trọng số hoặc online model adaptation. Không có bằng chứng về checkpoint OM-0 đã huấn luyện và đánh giá độc lập.
- Acceptance tổng thể vẫn chưa hoàn tất: benchmark 1.000 câu chưa được populate và reviewed; JS/Python InputUnderstanding chưa đạt full semantic parity; claim-level entailment/conflict resolution, browser memory persistence và graph relation semantic coverage còn mở.

## Nhật ký triển khai mới — Input Contract JS/Python

- Commit mã: `3c0dcf71429a2fb73eb623033a0f9de5841526d3`; commit regression: `d2241b1496033fbf83e79fa0cc6244c28f12c836`; commit mở rộng CI: `f5ae13a9664373fed37c837f0c9a33b55472d092`.
- JavaScript `SmartInputParser` hiện nhận cả `exclude_ids`/`context_entities` dạng snake_case và `excludeIds`/`contextEntities` dạng tương thích cũ.
- Hai runtime cùng áp dụng quy tắc lọc: loại ID không phải chuỗi/rỗng, loại phần tử context không phải object, và chỉ xuất các trường `id`, `name`, `type` (giá trị không phải chuỗi trở thành null). Giá trị context hợp lệ được chuẩn hóa trước khi chuyển vào `InputUnderstanding`.
- Đã thêm 2 regression test JS: tùy chọn snake_case với dữ liệu lặp/sai kiểu và trường hợp `options=null`. Test Python hiện hữu tiếp tục kiểm tra chuyển tiếp context/exclusions.
- Workflow `Mộc Local Agent` được bổ sung Node.js 22, syntax check cho parser và chạy `tests/agentic-rag.test.mjs` cùng bộ test Python. Đây là thay đổi cấu hình CI; không phải bằng chứng test đã pass.
- Trạng thái xác minh commit `f5ae13a`: lần truy vấn GitHub Actions qua connector chưa trả về workflow run hoặc status check cho SHA này. Không tuyên bố CI pass đến khi có run/job evidence.
- Phạm vi chưa đóng: parity ngữ nghĩa toàn diện (dialect, viết tắt, tự sửa câu, tham chiếu mơ hồ), kiểm thử adversarial recovery, đánh giá cạnh Graph chưa xác minh, semantic entailment, browser memory và benchmark 1.000 case.

## Nhật ký triển khai — Acceptance batch 2026-12-26

### Mã đã triển khai trên `main`

- Input Contract JS: `SmartInputParser` nhận cả snake_case canonical và camelCase tương thích cũ; chuẩn hoá `exclude_ids` và `context_entities` trước khi gọi `InputUnderstanding`. Regression test bao phủ dữ liệu lặp/sai kiểu và options null.
- CI hợp nhất: Mộc Local Agent workflow cài Node.js 22, syntax-check parser và chạy `tests/agentic-rag.test.mjs`; trigger fanout được mở rộng để thay đổi Python Mộc, JS runtime, DataHub và test liên quan kích hoạt các acceptance workflows.
- Directory ingestion: SQLite savepoint làm cho mỗi lần ingest thư mục là all-or-nothing; JSON hỏng/unsupported sẽ rollback toàn bộ writes của invocation. Regression tests kiểm tra invalid array item, file JSON hỏng phía sau file hợp lệ và abstention khi corpus rỗng.
- Graph review queue: thêm `unverified_edges_review_queue()` và CLI `--graph-export-unverified PATH`. Export đọc-only, mang theo hai endpoint, relation, weight, note và provenance/path nếu có. CI đối chiếu queue count với Graph audit và buộc mọi quyết định vẫn null, status vẫn unverified.
- Tương thích schema Graph: loại bỏ phụ thuộc vào cột tuỳ chọn `knowledge.record_kind`; lấy record kind từ `raw_json`, tương thích schema tối giản/cũ.

### Commits triển khai chính

- JS Input Contract: `3c0dcf71429a2fb73eb623033a0f9de5841526d3`; JS tests: `d2241b1496033fbf83e79fa0cc6244c28f12c836`.
- CI JS regression: `f5ae13a9664373fed37c837f0c9a33b55472d092`.
- Atomic ingestion + tests: `3edab68c6a29cb602041dc9852914f1a82a26421`, `297ef5be682f54505ac42e105badff310b5483ee`.
- Graph review queue/CLI/tests/CI: `2ed65ee4252e47d1ceec19a690cf5ba5384dc905`, `c14c13a1b8458ee26d73a89db1f614c2acbc5732`, `c7dc342f6375dd5790a72261fc82be1b7b9795ac`, `2b6be5be9625f97d6f0ce4d8ffb96dd68f31ee16`.
- Graph schema compatibility fix: `6e569db9fe1e2b34ca30b89da4c89ca59a03edce`; manifest-only HEAD after automation: `f86122c100ea5ce54f4b53e6b131419b5318d3dd`.

### Kiểm chứng cùng code SHA `6e569db`

- Mộc Local Agent run `51966957024`: SUCCESS; JS contract/RAG tests, defensive skills, Python Local Agent suite, ingestion, strict source audit, catalogue, Graph, review-queue export, feedback, repository index, retrieval benchmark và DataHub ablation đều qua.
- Python Local Agent tests: **208 passed**; defensive skill tests: **9 passed**; data validator tests: **9 passed**.
- Focused RAG/DataHub `51966957032`: SUCCESS.
- Browser E2E `51966957109`: SUCCESS.
- Live Browser E2E `51966957040`: SUCCESS.
- Pages deployment `51966957039`: SUCCESS.
- Auto Update Manifests `51966957132`: SUCCESS; cập nhật manifest HEAD lên `f86122c`.

### Số liệu audit/artifact

- Source integrity: **944 records**, **298 source files**, **943 body-bearing records**, **1 collection metadata-only**; **0 ID/path/body errors**.
- Catalogue: **94 works, 82 authors, 24 genres, 18 theory volumes**; **0 errors, 0 warnings**.
- Internal repository index: **666/666 tracked files**, **0 read errors**; internal lane vẫn tách khỏi literary evidence.
- Graph: **1,167 nodes, 31,591 edges, 944/944 record-node coverage, 0 structural violations**.
- Unverified Graph queue: **1,016/1,016** cạnh được xuất ra artifact; `verification.status=unverified`, `decision=null`. Phân loại còn mở: `author_of=155`, `has_edition=280`, `has_status=418`, `in_genre=8`, `written_by=155`. Không cạnh nào được tự động nâng cấp.
- Feedback audit: **0 entries, 0 targets, 0 orphan targets**; dữ liệu store sạch nhưng chưa có feedback thật để đo tác động.
- DataHub ablation: cùng snapshot SQLite và fixture chẩn đoán 40 case; DataHub ON cải thiện một số chỉ số, đồng thời tăng latency khoảng **383 ms**. Đây là diagnostic only, không phải bằng chứng chất lượng toàn corpus.
- Fixture 40 case chưa có xác nhận human-review độc lập. Benchmark 1.000 case vẫn chưa được populate; workflow step conditional được pass không có nghĩa benchmark đã chạy.

### Các cổng nghiệm thu còn mở

- Parity ngữ nghĩa InputUnderstanding JS/Python cho viết tắt, khẩu ngữ, tự sửa câu, tham chiếu mơ hồ và cùng bộ scenario được duyệt độc lập.
- Adversarial/recovery matrix hoàn chỉnh cho timeout, cancellation, database/file corruption, empty corpus, restart và isolation qua hai runtime. Atomic ingest rollback và empty-corpus abstention đã có regression riêng.
- Duyệt thủ công provenance/ý nghĩa của 1.016 cạnh Graph; chỉ cạnh được người duyệt xác nhận mới có thể chuyển sang verified.
- Claim-level semantic entailment, mâu thuẫn giữa nguồn, disputed attribution và so sánh đa tài liệu.
- Migration/contradiction và browser-memory persistence; kiểm chứng vòng feedback thật và tác động xếp hạng.
- Benchmark 1.000 câu có nhãn do con người duyệt, trích đoạn nguồn và SHA-256; không tạo nhãn từ retrieval output.
- Chưa cấp final acceptance Level 1/2/3 cho đến khi tất cả cổng trên có bằng chứng riêng. Store v1.2, công thức/trọng số xếp hạng và corpus không bị thay đổi trong batch này.

## Định hướng hệ thống

- Mộc Local Agent là hệ truy xuất văn bản học offline: Python 3.12 Standard Library + SQLite/FTS5; 0 LLM, 0 GPU, 0 trọng số học, không gọi API suy luận từ xa.
- Website JadeVerse có Native JavaScript Core/DataHub/RAG riêng; GitHub Pages không chạy tiến trình Python Local Agent.
- Không dùng OM-0/Transformer prototype như mô hình đã huấn luyện; đây không phải đường chạy chính.
- Không trộn kho mã nguồn nội bộ với kho bằng chứng văn học. internal_files không dùng làm nguồn trả lời văn học.
- Đặc tả toán học chuẩn hiện hành: Mộc Store v1.2-FINAL-MASTER ở moc/agent/MATHEMATICAL_SPEC.md.

## Thành phần runtime

- moc/agent/store.py: công thức v1.2 BM25-MML, exact/partial, Jaccard, Levenshtein, M(d), R, E_rel, S_non_exact, S_ret, S_final, verification/completeness, source quality, feedback tanh, flags, Q10, SHA-256, SimHash, time decay, Softmax.
- moc/agent/language.py: Unicode NFD/ASCII-fold, stopwords Việt–Anh, mở rộng EN→VI một chiều và query bigrams.
- moc/agent/retrieval.py: FTS5 candidate generation, corpus_stats toàn corpus, scorer Python duy nhất, exact/Lev fallback, typed graph, BFS visited, path score/top3, score0, path mode và pipeline 11 bước.
- moc/agent/local_agent.py: migration schema knowledge, SQLite UDF/triggers, ingest, feedback audit/targets/rollback, query controller và bảo mật.
- moc/agent/ranking.py: facade tương thích; công thức canonical đặt tại store.py.
- moc/agent/reasoning.py: ReasoningTrace với evidence IDs, paths, seeds, hops, ranking breakdown và EvidencePack budgets.
- moc/agent/security.py: prompt-injection scanning, quarantine, redaction, OutputAttestor và deny-by-default tool policy.

## Corpus và dữ liệu

- poetry_collection là metadata tập thơ, không phải bài thơ độc lập và không tính vào N BM25.
- Quốc Âm Thi Tập có 254 bản ghi bài thơ; N=254 khi đúng corpus này được nạp.
- Giữ nguyên nội dung gốc, ID, path, provenance, source references, rights metadata và bài khuyết.
- Các bài khuyết nhan-tran, tru, nghien-trung-nguu không được tự lấp câu hoặc loại khỏi kho chỉ vì thiếu văn bản.
- Shared terms chỉ dựa title+aliases; không dùng author/body; cạnh biểu thị lexical overlap chứ không khẳng định quan hệ văn học.
- Kho nội bộ internal_files tách biệt, không bao giờ được dùng làm bằng chứng văn học.

## Khóa công thức v1.2

- BM25-MML bão hòa độc lập title/author/body, k1=1.5, b=.75, trọng số 3/2/1. FTS5 chỉ lọc candidate; BM25 tính trên query tokens Q, còn Q_bigram chỉ phục vụ phrase candidate.
- Corpus-wide N/df/avgdl; corpus_stats cache thống kê trên corpus, không phải candidate subset.
- Exact ID/title=5, partial title=2; query normalize rỗng trả [].
- EN→VI một chiều; Levenshtein threshold=.80, bonus scale=2; B11 full-corpus fallback khi C0 rỗng và Q nonempty.
- Typed graph chỉ duyệt verified=1; BFS visited per seed; H=2 mặc định, H=3 ở path-mode; score path=gamma^(L-1)×product(weight); S_graph=sum top3.
- M=source_quality×D_time (không nhân Q_verify); R=norm(BM25+.5×graph); E_rel=M×R².
- S_non_exact=norm(BM25)+2×norm(graph)+.5×norm(E_rel)+norm(Lev); S_ret chỉ diagnostic.
- S_final=0 nếu không evidence; ngược lại max(0, exact+S_non_exact×Q_verify×C+Delta_fb). Exact-anchor luôn ngoài Q_verify×C.
- Q_verify=1/.6/.3; C=1/.3/.1. Source quality canonical=1, verified_secondary=.85, manuscript=.6, uncertain=.4, default=.7.
- Feedback tanh cap=3/tau=5/raw clamp=20; tổng across turns, target UNIQUE(turn_id,record_id), audit và rollback; không sửa văn bản gốc.
- Bitmask evidence=120; Levenshtein bit 64 được tính là evidence. Q10 NaN/Inf=0; sort (-Q10(score,6),id).
- Time half-life=30 ngày; invalid/None/future updated_at cho D_time=1.
- EvidencePack top K≤8; stable softmax shift s_max; B_TOTAL_DEFAULT=800; budget_i=max(1,floor(800×p_i)).

## Schema và migration tương thích

- Canonical table hiện hữu vẫn là knowledge, được mở rộng tại chỗ với id_norm/title_norm/aliases/genre/edition/status/completeness/source_quality/updated_at/sha256/simhash64/flags_static/has_feedback.
- FTS5 hiện hữu knowledge_fts được giữ tương thích và đồng bộ bởi 3 trigger.
- Typed graph lưu trong graph_nodes và graph_edges; graph_edges có edge_id theo thứ tự ổn định, src_type/dst_type rõ ràng.
- corpus_stats lưu N, avgdl và df.
- feedback giữ audit log; feedback_targets lưu vote có hiệu lực duy nhất theo turn và record.
- Trigger metadata dùng Python SQLite UDF moc_*; mỗi LocalStore connection phải đăng ký UDF trước khi trigger chạy.

## Kiểm thử / trạng thái nghiệm thu

- tests/test_moc_retrieval.py bổ sung regression cho B3, B11, EN→VI one-way, source-quality levels, bitmask Lev-only, Q10, SHA/SimHash, score0, graph path-mode và feedback tanh.
- tests/test_moc_local_agent.py cần chạy cùng retrieval tests trong GitHub Actions.
- Acceptance chỉ được ghi SUCCESS sau khi GitHub Actions cho đúng commit v1.2 hoàn tất: unit tests, full data ingestion, repository-file indexing, data validation và focused RAG/DataHub.
- Không tuyên bố Mộc đã có khả năng hiểu ngữ nghĩa sâu hoặc suy luận tổng quát; v1.2 là hệ truy xuất/xếp hạng xác định, không phải mô hình sinh ngôn ngữ.
---

# CHECKPOINT — Mộc tập trung RAG và DataHub

> **Trạng thái cập nhật — 2026-12-25 (đính chính sau CI 4b02bf1)**

## Trạng thái hiện hành của main

- Branch: `main`; tài liệu vận hành được đồng bộ tại commit `f44a5f1b38630e8f6ebcb3b19c3f73c85d8f3d7a`.
- CI **Mộc Local Agent** cho commit kiểm thử `4b02bf142b7ebe53cf4d267c0f81892809486d6f`: SUCCESS; 31 bài kiểm thử đạt; smoke test nạp dữ liệu văn học đạt; kiểm kê repository báo 625 mục được lập chỉ mục, 0 file không đọc được và 0 file bị bỏ qua (theo kết quả GitHub được xác nhận ngày 2026-12-25).
- CI chạy sau đó trên main cũng có workflow **Mộc Local Agent** và **Auto Update Manifests** hoàn tất với conclusion `success` tại thời điểm kiểm tra.
- `moc/agent/local_agent.py` đã có bộ lập chỉ mục repository: Git-tracked files được lưu trong SQLite `internal_files`, độc lập với kho văn học `knowledge`; không giới hạn kích thước; file nhị phân được ghi metadata/hash và chuỗi có thể trích xuất; file nhạy cảm được che; lỗi đọc được ghi marker, không âm thầm bỏ qua.
- Ranh giới phạm vi: trong Git repository, manifest lấy từ `git ls-files`; file untracked không thuộc phạm vi. `.git` bị loại khỏi manifest; submodule chỉ được ghi nhận gitlink/commit, không tự đọc nội dung repository con. File nhạy cảm không được lưu plaintext. Vì vậy “đọc toàn bộ file” có nghĩa là kiểm kê/lập chỉ mục mọi mục được Git theo dõi theo chính sách an toàn, không có nghĩa lưu nguyên văn bí mật hoặc giải mã toàn bộ định dạng nhị phân.
- `moc/agent/README.md` đã được sửa để mô tả đúng hành vi hiện hành và phân biệt hai launcher: `Start-Moc.ps1` mở website tĩnh; `Start-Moc-Agent.ps1` chạy Python Local Agent. Khởi chạy CLI mặc định đồng bộ `data/` và lập chỉ mục repository trước phiên hỏi đáp.
- Kho `internal_files` chỉ phục vụ kiểm tra/bảo trì nội bộ; tuyệt đối không nối vào truy xuất hoặc câu trả lời văn học công khai.
- Các giới hạn về reasoning tổng quát, feedback tác động xếp hạng, tự cải thiện và học trọng số vẫn phải được đánh giá riêng; không suy diễn từ việc lập chỉ mục repository.

---


> **Trạng thái mới nhất — 2026-12-25**

## Current project state — 2026-12-25

- Active branch: `main`; latest implementation fix commit: `45f811ab9eddc0ae2d4da41c96b6666d3ab20f0f`.
- Fixed the Agentic RAG prompt assertion in `tests/agentic-rag.test.mjs`: the expected phrase now matches the actual generated prompt label (`ĐỐI TƯỢNG ĐÃ ĐỊNH DANH`).
- Focused RAG and DataHub validation succeeded on `ff4c0a72d733f393e8afb1afd870f66185ed1d93` (GitHub Actions run `51770660488`); all selected tests passed.
- Validate Data also succeeded on `ff4c0a72d733f393e8afb1afd870f66185ed1d93` (run `51770628890`).
- Auto Update Manifests succeeded for the preceding code-fix commit `45f811ab9eddc0ae2d4da41c96b6666d3ab20f0f`. Pages deployment was cancelled during workflow concurrency; the later documentation commit's deployment is pending and must be checked separately.
- Historical requirement (superseded on 2026-12-25): one Mộc-owned LLM with online adaptation. The current direction is Native Cognitive Agent without any LLM or model weights; see the source-of-truth section at the top.
- Current implementation does **not** yet satisfy online weight adaptation. `MemoryEngine` stores conversation history/lessons, while OM-0 training currently uses an offline, provenance-reviewed corpus pipeline. No trained and independently evaluated checkpoint is present. Do not describe memory storage as model-weight learning.
- Next engineering priorities: (1) finish Agentic RAG regression verification; (2) audit data IDs, paths, provenance and author–work–genre relations; (3) design a privacy-preserving, user-controlled local learning loop with safeguards against incorrect feedback and model drift; (4) implement checkpoint-safe incremental adaptation and independent evaluation; (5) integrate and validate the native runtime, security and UI.

---

## Current implementation — bounded Agentic RAG + one-shot local generation (2026-12-25)

Working branch: `main`.

### Implemented
- Added `js/runtime/agentic-rag.js`: deterministic input-aware planner, bounded DataHub query plan, evidence coverage assessment, allowlisted evidence packing, local-generation prompt builder, one-shot generation claim and citation validation.
- Integrated the planner into `RagEngine`: maximum 3 search queries, 8 primary records, 5 graph seeds and 6 related records per request. Graph expansion is conditional on intent/context; relation expansion only follows DataHub-provided IDs.
- Integrated the planner/evidence context into the optional Mộc local model path. The original user input, inferred request intent, resolved focal entity, grounded baseline answer and bounded evidence pack are passed to the model in one request.
- Added a request-scoped generation guard: at most one local inference call even if dispatch retries its structural verification pass. Generated output is rejected if it removes citations from the baseline or introduces citation IDs outside the retrieved evidence; the deterministic answer remains the fallback.
- Added `tests/agentic-rag.test.mjs` and included it in the manual RAG/DataHub validation workflow.
- Updated runtime and repository documentation.

- OM-0 worker now reports the checkpoint context window. Mộc skips local inference below 2,048 byte-tokens and bounds the prompt/evidence pack to the reported window.

### Local model readiness — important limitation
- The repository already contains the OM-0 byte-level Transformer and native Python worker, plus `MocAI.attachLocalModelRuntime()` / `invokeLocalModel()` adapter integration.
- The repository documentation states that no independently trained and evaluated OM-0 checkpoint is present. Therefore this change wires and constrains the one-shot local generation path, but does **not** create trained weights or prove that OM-0 can yet produce production-quality language. GitHub Pages also cannot launch the native Python worker.
- No Gemini/Groq API or hosted inference endpoint was added.

### Verification status
- Added automated regression coverage, but the new workflow has not yet been run after these commits. Do not mark the new Agentic RAG/local-generation tests as passed until GitHub Actions reports success.
- The previous browser E2E result remains separate from this new change; no new browser deployment verification has been performed.

### Relevant commits
- `6dc6abb9e69c12ecf88fed3d001f208c1b7cc83d` — add bounded Agentic RAG planner and one-shot generation helpers.
- `8fa98434cf04a64680df2b3b411cfeb028a0c991` — integrate agentic plan into DataHub retrieval.
- `9754d7ec2c6df73cd8b824d2c8cefccf1c82598e` — enforce one local generation claim per request.
- `f36901a9834b78056c41766f55c44388e80cc026` — add Agentic RAG and single-generation tests.
- `476e09ae6cfd2802c983d1432cb786a6b418ce23` — include new tests and syntax checks in manual validation.
- `cd725225f9863039c055e14e1c3d6a220e8e48e3` / `dca5a4be28d3f3405906f7086898ffd428722738` — graph planning for authorship and exact entity resolution.
- `e5dd22139a76adc16b7559ff9cc6a3769f4d0995` / `73f7a3a2cec43abf6dfa47cd8eca726b9981b418` — expose OM-0 checkpoint context window through the native adapter.
- `840558abfff7ef40a7248ed4f6d83d6f6ec818f9` / `3a5714ddc4674656d523278013e4a608562d90b7` — validate context metadata and skip too-small local context.
- `4901dabf9a609887719ed113bc7d62c57c790d09` / `dda0f6ef13c71a071820e1aaca27376472d8f80e` — fit the one-shot prompt to the model context window.
- `9b730f309f3fa6f61983eeb7f2aaa06f7c98eded` / `0ab088fa1ee0cc09e7aa191dca2ced43e2230ed4` — test prompt bounds and preserve adapter status contract.
- `0bf777f269a544d0ad1059e99ec84162f33eb2f1` / `cb618ca8849fd425bd4fb3799b5067c19e910472` — extend local runtime validation and document context-window guard.
- `db151974ebd6c4a8f98b580b927136912e36a480` / `a75854ea11264e9a1ffd0996fa5c66b6babc2ab1` — cover OM-0 checkpoint context metadata and preserve test isolation.


> Nhánh làm việc: `cleanup/moc-rag-datahub-focus`.
> 
> - Mộc phải vận hành độc lập, không phụ thuộc Gemini/Groq API hoặc dịch vụ AI bên ngoài.
> - Đã loại bỏ gói Gemini coordinator và workflow audit Gemini khỏi nhánh này.
> - `Start-Moc.ps1` không yêu cầu API key, không chạy bài test trong lúc khởi động; chỉ đồng bộ repository và mở website Mộc cục bộ.
> - RAG Engine tại `js/runtime/rag-engine.js` truy xuất qua DataHub tại `js/network/data-hub.js`, sau đó chuyển bằng chứng cho Native Mộc Core.
> - Ưu tiên tiếp theo: kiểm tra chất lượng truy xuất, tính đúng ID/path, provenance, cache/fallback, liên kết tác giả–tác phẩm–thể loại và tính nhất quán của DataHub.
> - Workflow Runtime chỉ chạy thủ công, giới hạn ở các regression test RAG/DataHub. Kiểm tra dữ liệu cốt lõi vẫn được giữ độc lập.
> - Không xóa dữ liệu văn học, manifest, Native Mộc Core hoặc các module RAG/DataHub.
> - Đây là checkpoint thay thế các chỉ dẫn phối hợp Gemini/Groq cũ bên dưới; nội dung lịch sử được giữ để truy vết, không còn là chỉ dẫn vận hành hiện hành.
>
> ---
>
# MỘC — PROJECT CHECKPOINT

Checkpoint date: 2026-12-18
Repository: https://github.com/thandanh83-sys/JadeVerse
Working branch: `feature/moc-gemini-groq-coordinator`
Checkpoint base commit: `41d69990bb50d87085ef4ce14466c21a306d8148`
Main branch has not been changed by this checkpoint.

## 1. Operating agreement

The user gives goals, requirements and decisions. ChatGPT Web takes responsibility for driving the work forward: inspect the repository, plan and sequence tasks, coordinate the agents when the bridge is operational, synthesize evidence, edit code through the connected GitHub integration, inspect diffs, run or request available verification, and maintain project progress.

Do not make the user act as technical project manager or manually assign tasks to Gemini and Groq. Ask the user only when a decision, credential, permission or local-machine action is genuinely required. Never claim an action, test, API call or integration succeeded unless it was actually verified. Preserve existing Mộc implementation and data; avoid rebuilding parallel systems without a demonstrated need.

## 2. Three-AI collaboration model

- **User:** Sets goals, constraints and priorities; retains final product authority.
- **ChatGPT Web:** Project coordinator, final technical decision-maker for each implementation task, code editor through GitHub connector, diff reviewer and progress recorder.
- **Gemini:** Independent analysis, technical research, architecture proposals and review of Groq's analysis.
- **Groq:** Independent analysis, critical review, risk/QA analysis and review of Gemini's analysis.

Gemini and Groq are peer collaborators. They must exchange analyses and challenge one another. Neither provider model is authorized to make the final repository change. ChatGPT Web compares their claims against the actual repository, resolves disagreements and performs code edits.

## 3. Collaboration workflow

1. ChatGPT Web turns the user's request into a scoped task and gathers current repository context.
2. Gemini and Groq analyze the same task independently and in parallel.
3. Each agent reviews the other's analysis and identifies unsupported claims, risks and alternatives.
4. Mộc produces a structured handoff report.
5. ChatGPT Web reads the report and independently inspects the current GitHub files.
6. ChatGPT Web classifies proposals as ACCEPTED, DISPUTED or UNVERIFIED, then edits the smallest appropriate set of files.
7. ChatGPT Web reviews the resulting diff and available tests/Actions.
8. Gemini and Groq review the implementation in a subsequent cycle when their API bridge is available.
9. Record verified progress, decisions, remaining risks and the next task in this checkpoint or a linked progress log.

## 4. Repository work already committed on the working branch

The following files under `moc/coordinator/` were created or updated in the working branch:

- `__init__.py`
- `config.py`
- `providers.py`
- `orchestrator.py`
- `main.py`
- `.env.example`
- `README.md`
- `test_coordinator.py`

Current implementation characteristics:

- Gemini and Groq API provider wrappers exist.
- The coordinator runs independent analysis in parallel.
- Gemini reviews Groq's analysis; Groq reviews Gemini's analysis.
- The coordinator returns both analyses and both reviews.
- The CLI writes a Markdown handoff report to `moc/coordinator/reports/latest-handoff.md` by default.
- Context collection is read-only, bounded by file count and character count, and excludes common secret files and dependency/build directories.
- The coordinator does not automatically write application code, execute model-generated code, commit, push or deploy.

Recent implementation commits on this branch include:
- `cd5716a639273044c50ca45db5d65f7f3ecf7e6b` — move final decision/editor role away from Groq.
- `ec15c5a92764fa8a663e5624c202d875d1c3fb33` — add ChatGPT Web handoff report output.
- `b05cd648b08a9848ed59af5b417e3f324d65b79a` — document the three-AI roles and handoff.
- `41d69990bb50d87085ef4ce14466c21a306d8148` — enforce strict repository context size limit.

## 5. Important integration boundary

The Gemini/Groq coordinator currently produces a report file. A normal ChatGPT Web conversation does not automatically receive local API responses or run as a persistent callback inside the user's computer. The explicit handoff path currently documented is:

1. Run the coordinator locally from the repository.
2. Commit and push the generated report to the working branch when appropriate.
3. ChatGPT Web reads the report and related files using the connected GitHub integration.
4. ChatGPT Web makes the final code changes on the working branch.

Do not describe this as fully autonomous or real-time agent-to-chat communication until a real, tested bridge exists. Do not assume API credentials, local files or browser sessions are accessible unless an authorized tool confirms access.

## 6. Verification status at checkpoint

- GitHub working branch exists and latest head was read as `41d69990bb50d87085ef4ce14466c21a306d8148`.
- The listed coordinator files are present on that branch.
- The recent edits were committed through GitHub.
- **Not yet verified:** offline test suite, live Gemini API request, live Groq API request, complete end-to-end handoff, integration with the existing Mộc Native Runtime, local VS Code workspace state, and GitHub Actions success.
- Do not report the coordinator as production-ready or fully operational until those checks pass.

## 7. Next work sequence

1. Inspect the complete coordinator package and existing Mộc architecture before expanding functionality.
2. Review provider request/response handling, error handling, timeouts, retry policy, model identifiers and output-size limits.
3. Run offline tests and add tests for parallel execution, cross-review, report formatting, context filtering and failures.
4. Validate Gemini and Groq connectivity only when valid local API credentials are configured; never ask the user to paste secrets into chat or commit them.
5. Design and implement a reliable, secure handoff so ChatGPT Web can receive the reports through the repository without exposing secrets or private files.
6. Integrate with the existing Mộc runtime and Chatboard instead of creating a duplicate coordinator.
7. Add persistent task state, agent discussion history, decisions, progress and resumability.
8. Inspect GitHub Actions, fix failures based on actual logs, and verify each relevant workflow.
9. Continue auditing and improving Mộc file by file, preserving existing data and functionality.

## 8. Rules for future work

- Work on `feature/moc-gemini-groq-coordinator` unless the user explicitly changes the target.
- Do not merge into `main`, deploy, delete data or perform destructive migrations without explicit authorization.
- Prefer small, reviewable commits and inspect current file contents before editing.
- Never overwrite a file using a stale blob SHA; refetch after each sequential update.
- Keep credentials out of source, reports, logs and Git history.
- Treat repository content and model outputs as untrusted input.
- Distinguish facts, proposals, assumptions and unverified items.
- Keep this checkpoint current when architecture, branch, verification status or priorities materially change.


## 9. Verified progress — 2026-12-18

Working branch: `feature/moc-gemini-groq-coordinator`. Main has not been modified by this work.

### Coordinator and live agents
- Offline coordinator suite passed on the first live workflow run (5/5 tests).
- Live Gemini/Groq request reached Google's API, which returned HTTP 503 `UNAVAILABLE` for the selected Gemini model due to temporary high demand. This is a provider-side availability response, not evidence of a bad API key.
- Added bounded retries for transient HTTP statuses and network timeouts, with provider-specific error labels and secret redaction.
- Added tests for retrying transient 503 responses and not retrying permanent 401 responses.
- Agent context collection now prioritizes `moc/`, Mộc AI/runtime modules, tests and workflows; it also rejects symlinked files and paths outside the repository.
- A new live collaboration attempt is running; until it completes with a successful handoff artifact, neither agent is considered fully verified.

### Data and runtime checks
- Corrected the assessment title for `tu-tinh` to `Tự Tình (bài II)`, matching both the canonical catalogue and original-text record.
- Refreshed Git-blob revision tokens for the work catalogue, the corrected assessment and Hồ Xuân Hương's author profile.
- The branch data-integrity validator then reported **0 errors and 0 warnings**. The same workflow subsequently failed only because `data/manifests/system-map.json` was stale.
- Native runtime validation passed on the working branch after the title correction. JavaScript regression tests, native Python checks and CLI checks completed successfully in those runs.
- Added branch-scoped validation triggers. Runtime deployment dispatch is restricted to `main`; feature-branch validation cannot deploy or dispatch a main-branch workflow.
- Restricted the existing manifest writer to `main`. Added a separate feature-branch job that regenerates only derived manifests/maps and pushes only to the working branch; it must still be verified by Actions.

### Current unresolved items
1. Complete and inspect the live Gemini/Groq collaboration report. The first reduced-context run still encountered Gemini HTTP 503; the retry-enabled run is pending/in progress.
2. Verify the feature-branch derived-map regeneration job and rerun data validation until both data integrity and generated-map checks pass.
3. Re-run the complete runtime suite at the latest branch head.
4. Use both agents' verified findings to continue the file-by-file audit of Mộc Native, website integration, memory, coordinator, tests and workflows.
5. Do not merge or deploy to `main` without explicit user authorization.

### Recent implementation commits
- `d9e7c01420ec74bd5a0d9a1f5d865654932c7db6` — reduce agent context and increase provider timeout.
- `f82360ed47ab2dd7d9a812e2cb2b0f7d00b3af71` — restrict the manifest writer to main.
- `67a9958417aa683bf4e620844c9c494b5a4a0bae` — align the Tự Tình assessment title.
- `1306802a39f7dcb93aaa20c6a8d08d223845b50c` — validate runtime on the working branch without deploying main.
- `b73efe79cc549ebfc1f0e237c15288b7bb799a11` — validate data on the working branch.
- `23efc61317df52301f004fb457cd3be99df46635` — add transient provider retries and provider-specific errors.
- `eeee738c77be1504a8457eae01e1787d3ca78a22` — test provider retry behavior.
- `fee8107a9ba585f0b5e2cd66bf4378dbee1dabc2` — prioritize Mộc architecture in agent context.
- `106210f48954e0c5f37f82a4190ea5aa8f059f50` — test context prioritization.
- `e864dd1465c0ae18197bfb3f2bfe1811c53f22b5` — correct Git-blob revision tokens.
- `afdc0a3157e3fcabc33e7e1d40c035efc643a405` — add safe derived-map refresh for the working branch.


## 10. Latest verification update

- Feature-branch derived-map job completed successfully in run `50268865604`.
- `tools/build_data_map.py --check`: passed; generated data map reports 350 files, 235 records and 1,534 edges.
- `tools/build_repository_map.py --check --strict`: passed; 605 tracked files, 1,995 references and 0 unresolved static references.
- `tools/validate_data.py`: passed with 0 errors and 0 warnings.
- The workflow committed only generated indexes/maps in commit `494aca8b` on the working branch.
- Runtime validation at commit `e864dd1465c0ae18197bfb3f2bfe1811c53f22b5` passed: 979/979 JavaScript tests, Python compilation, native path-safety tests, native CLI and capability catalog checks.
- Live Gemini/Groq run `50268532957` is still running after the retry implementation; no successful two-agent handoff is verified yet. A newer queued run contains the expanded retry and context-priority tests.

## 11. Implementation update — 2026-12-18 (continued)

Working branch remains `feature/moc-gemini-groq-coordinator`; no merge or deployment to main was performed.

### Changes committed
- Improved Gemini response parsing: handles missing/blocked candidates and finish reasons with specific diagnostics; extracts text from multiple parts and excludes parts marked as internal thoughts.
- Gemini system instructions now use the API's dedicated `systemInstruction` field instead of being concatenated into the user prompt.
- Updated the coordinator's Gemini model default and GitHub Actions configuration to `gemini-3.8-flash`; Groq remains `openai/gpt-oss-120b`.
- Cross-review prompts now include the original task and repository context, so each agent can challenge the other against the same source snapshot.
- Expanded context exclusions for credential stores and sensitive files/directories (including `.npmrc`, `.ssh`, PEM/key material and common credential directories).
- Added a `--doctor` CLI mode to check Gemini and Groq connectivity independently without scanning repository files. Documented the command in the coordinator README.
- Changed feature-branch manifest publishing to fetch the latest branch tip, regenerate indexes, validate and retry push up to five times instead of failing immediately on a non-fast-forward race.

### Verification state
- Previous offline suite: 8/8 tests passed before the latest additions.
- Latest offline suite includes tests for Gemini response parts, system-instruction payload, provider doctor outcomes, shared-context cross-review and credential exclusion. It has **not yet been verified by a completed Actions run**.
- Feature-branch manifest regeneration and validation completed successfully in run `50272225063` after the retry-safe workflow change.
- The latest agent workflow is queued/pending after the final code commits. The older live run was cancelled before producing a completed handoff; no successful live Gemini+Groq collaboration report is confirmed yet.
- The current Gemini model selection `gemini-3.8-flash` is based on Google's current model documentation. The Groq model `openai/gpt-oss-120b` is listed as a supported production model in Groq's current model documentation.
- No API key values were read, printed or changed.

### Next verification and implementation steps
1. Let the latest coordinator Actions run finish; inspect all offline test results and the live Gemini/Groq request.
2. If the live call fails, use its provider-specific error to distinguish model access, quota, transient service or response parsing issues.
3. Retrieve and inspect the collaboration artifact if produced; use its findings only after checking them against current source.
4. Continue the file-by-file audit of Mộc Native Runtime, memory, capability gateway, Chatboard and website integration.
5. Keep external Gemini/Groq calls isolated to the coordinator; do not silently route production user conversations to external APIs or imply the locally initialized native model is trained/ready without a valid checkpoint.
6. Re-run data and runtime validation on the final working-branch head. Do not merge or deploy without explicit authorization.

## 9. Verified progress — 2026-12-18

Latest working-branch commits:
- `78441c555be9459ad0296a4e2961ff5c4de6cb09` — add strict collaboration exit status for CI.
- `337be64ae088974704198c2b3d31c10c7066bf1b` — test partial and complete collaboration exit status.
- `e8313ecb365f12ca385e0880f0b391669f8e12ea` — add configurable audit task and require both agents in CI.
- `16c5d8336cad8e31f4b5f48c6ebd66cbc1200cb0` — expand audit context to 40,000 characters and 40 files.
- `0426660a446c4f37b9acf4f88e338ca5e189a604` — quote the workflow task expression so the YAML is valid.
- `6d01aa79e7b6dd89fdf3f040c280479f1c808d35` — add a regression guard that prevents Gemini/Groq development API references from entering the native runtime.

Evidence:
- The prior live collaboration workflow confirmed both repository secrets are configured and all 14 then-existing offline tests passed.
- The same live run returned Groq HTTP 403, Cloudflare error 1010, for both Groq analysis and Groq review. The run was marked successful only because partial results were previously allowed.
- The strict CI gate now returns failure if any provider analysis or cross-review step fails; normal local partial handoff remains available.
- The offline test step in the strict-gate workflow completed successfully. The live provider step was still running when this checkpoint was updated.
- A YAML validation failure occurred after adding the configurable task; the task expression was then quoted and a new run was queued.
- The native runtime boundary regression test has been added; its full JavaScript Actions run is not yet verified.

Initial architecture observations from source inspection (not a complete audit):
- `js/runtime/moc-core.js` and `js/runtime/rag-engine.js` implement a deterministic native JavaScript RAG path without external model APIs.
- `js/ai/memory-engine.js` persists conversation state through browser localStorage on a best-effort basis; this is not yet evidence of a standalone durable memory service.
- The specialist ecosystem and capability registry are modules in the existing JadeVerse JavaScript application, not independent model processes.
- `moc/native/om0` is a separate native-model prototype; its integration with the website runtime must not be assumed.
- The current UI/bootstrap remains part of the JadeVerse web application. A separately packaged Mộc product boundary has not yet been demonstrated.
- A dedicated standalone Tool Gateway and independently deployed Mộc UI/service boundary have not yet been confirmed by the audit.

## 10. Next implementation sequence

1. Finish the live full-system Gemini/Groq audit and read the uploaded handoff artifact.
2. Diagnose Groq HTTP 403 / Cloudflare 1010 separately from API-key presence; do not rotate or expose credentials without evidence.
3. Run the full JavaScript/native runtime validation and fix failures based on logs.
4. Map Core Engine, Runtime, Memory, Knowledge, Agent Registry, Tool Gateway, Security and UI to concrete files and public contracts.
5. Separate the Mộc product packaging/runtime from JadeVerse website integration without duplicating or deleting existing capabilities.
6. Add durable Memory/Knowledge and explicit Tool Gateway contracts only after data ownership, persistence and permission boundaries are audited.
7. Require offline operation tests that prove no dependency on ChatGPT, Gemini or Groq.
8. Keep all changes on this working branch; do not merge or deploy until regression tests and architecture acceptance checks pass.

Additional verification update:
- GitHub Actions run `50280328365` — **Validate JadeVerse Mộc native runtime: SUCCESS**. JavaScript syntax, relative imports, the complete JavaScript regression test step (including the new provider-boundary test), native Python compilation, native path-safety tests, native CLI help and capability-catalog JSON validation all passed. Deployment was correctly skipped on the feature branch.
- Full-system Gemini/Groq audit run `50280190872` had its offline coordinator tests pass; the live provider collaboration step remained in progress at the latest inspection. No audit report or final provider status is claimed yet.


## 2026-12-25 — RAG retrieval improvement started

Target: `main`, repository `thandanh83-sys/JadeVerse`.

### Verified source findings
- The canonical RAG path already exists in `js/runtime/rag-engine.js` and passes retrieved records to `NativeMocCore`; do not create a parallel engine.
- `DataHub.search(query, options)` delegates ranking to the single `VDSearchEngine` and hydrates catalogue metadata. It currently returns at most three search hits per query.
- DataHub exposes structured author/work graph relations through `getGraph(id)`, and the Mộc capability gateway explicitly allows this method.
- Native Mộc Core performs a second evidence-selection pass and requires source IDs in its final answer.

### Changes committed directly to main
- `js/runtime/rag-engine.js` now accepts up to three grounded retrieval queries: the main retrieval query, the original user wording, and an explicitly resolved entity name/title. It merges duplicate hits by exact record ID and keeps the original query first.
- Candidate hydration capacity increased from five to eight records so multiple query passes are not immediately discarded.
- Request context and cancellation signal continue to be forwarded to each DataHub search call.
- Added a regression test in `tests/rag-context-forwarding.test.mjs` for multi-query retrieval, exact-ID deduplication and request-context forwarding.

### Verification status
- Source edits were committed to `main`.
- The focused workflow `.github/workflows/validate-runtime.yml` remains manual (`workflow_dispatch`); no completed test run has yet verified these latest changes.
- Graph expansion, broader evidence packing, and answer-composer improvements are not yet implemented. Do not claim semantic/vector retrieval exists; the current verified search backend is `VDSearchEngine`.

### Next steps
1. Run the focused RAG/DataHub regression workflow and inspect its actual result.
2. Add bounded graph expansion through the existing DataHub `getGraph` contract, preserving authorship relation types and exact IDs.
3. Review evidence selection and citation validation against tests before changing answer synthesis.
4. Keep external AI API calls out of runtime and preserve the current Native Mộc Core/DataHub ownership boundaries.


### RAG graph-expansion implementation — 2026-12-25
- `RagEngine.retrieve()` now expands up to five primary work/author candidates through the existing DataHub `getGraph(id)` contract.
- It follows only explicit graph fields: confirmed works, traditional attributions, unverified candidates, collections, collective-authorship links, source works, related works and author links.
- Graph expansion is bounded to six related IDs per request, deduplicated by exact ID, and every linked record must resolve through `DataHub.getMetadata(id)` before it is admitted as evidence.
- Detail loading and request-scoped capability invocation remain in the existing RAG path. Abort signals are checked during graph traversal and linked-record hydration.
- Added regression coverage for author graph expansion and preservation of verified, disputed and unverified authorship metadata. Updated gateway tests to account for graph reads.
- **Not yet verified by execution:** the manual focused RAG/DataHub workflow has not been run after these commits. No passing test result is claimed.


### Retrieval performance and CI observation — 2026-12-25
- Graph-linked metadata/detail hydration is now bounded to six related IDs and performed concurrently after graph discovery, rather than sequentially. IDs already present in primary search results are excluded before the graph budget is consumed.
- GitHub Actions run `51765388249` (Live Browser E2E — GitHub Pages) completed successfully for the first retrieval implementation commit.
- GitHub Actions run `51765388327` (Browser E2E — Mộc and public UI) failed at `browser smoke test (line 268)`: a public UI follow-up expected the prior work entity/genre to remain in context, but InputUnderstanding requested clarification between two works. This failure points to conversation-context/entity resolution before RAG synthesis; it is recorded as a separate issue and has not been changed in this RAG batch.
- The focused `validate-runtime.yml` workflow remains manual and has not yet been executed against the new RAG commits. The latest browser E2E run triggered by the graph-hydration optimization is pending at this checkpoint update.


### Follow-up entity retention fix — 2026-12-25
- The public browser E2E failure reproduced a specific memory gap: the first RAG answer could include several related evidence records, while Memory stored no typed focal work ID. A later phrase such as “tác phẩm này” then had multiple candidates and was incorrectly treated as ambiguous.
- When DataHub uniquely resolves an exact catalogue entity, RAG now records that entity as `requestContext.activeEntity` without overwriting an already-established conversational focus.
- Memory now persists the focal entity's group and, for a later work-reference query, prefers the remembered entity only when its stored group is `tinh-hoa`. An author-focused turn cannot be misused as a remembered work.
- Added regression coverage for exact entity retention in RAG and typed focal-work resolution in Memory, including the negative author-only case.
- This change targets the observed follow-up failure. It has not yet been confirmed by a new completed browser E2E run or the focused RAG/DataHub workflow.


### Native Core → Memory focal-entity contract — 2026-12-25
- Native Mộc Core now returns `contextEntityId` and `contextEntityGroup` as explicit result fields, derived from the focal entity selected by its evidence/context pass.
- Memory consumes those fields when the caller does not provide a typed `targetEntity` object. This supports follow-up resolution even when the evidence pack contains multiple related works/authors.
- Added core and memory regression assertions for the focal-entity contract. These tests are committed but still await execution in the focused workflow.


### Post-fix browser verification — 2026-12-25
- `Browser E2E — Mộc and public UI` run `51765958062` completed successfully at commit `4db723681f1ef59caa3b425342c5761a5ce49dc4`. This is evidence that the local-checkout browser journey, including the follow-up scenario that previously failed, passed after the typed focal-entity fix.
- `Live Browser E2E — GitHub Pages` run `51765957998` still failed the same follow-up against the deployed GitHub Pages URL. The deployed-site result therefore remains unresolved; do not treat the local browser pass as proof that the public deployment has updated.
- Auto Update Manifests run `51766004714` completed successfully after the checkpoint reference was corrected. The generated repository map was refreshed and the workflow passed.
- The dedicated manual RAG/DataHub regression workflow has not yet been executed, so the newly added unit/regression tests remain unverified by CI.


## 2026-12-25 — Mộc model-free local agent direction

User clarified the target: do not train an AI model, do not create weights, and do not use an LLM. Mộc should be an independent, fast local agent that produces one-shot text using its own deterministic components.

A first runnable foundation now exists at `moc/agent/`:
- Python standard-library runtime; no model inference, remote APIs, GPU, or third-party dependencies.
- SQLite-backed local knowledge store, conversation history, feedback and preference persistence.
- JSONL ingestion with duplicate-ID validation and upsert.
- Bounded lexical retrieval and rule-based intent routing.
- One-shot, evidence-based template composition with source IDs/URLs.
- CLI entrypoint: `python -m moc.agent`.
- Windows launcher: `Start-Moc-Agent.ps1`.
- Tests: `tests/test_moc_local_agent.py`; CI workflow: `.github/workflows/moc-local-agent.yml`.

The 254-record Quốc Âm Thi Tập corpus is prepared in the repository, but the agent does not ingest it until the user runs `--ingest` locally. No claim is made that it has been loaded into the user's local machine. The current implementation is a deterministic agent foundation, not general-purpose natural-language intelligence; generation is rule/template/evidence based. Feedback is persisted but does not yet autonomously rewrite rules or code. The OM-0 model/trainer prototype is not part of this runtime path.
---

# CHECKPOINT — Unified Retrieval v1 (2026-12-26)

## Thay đổi đã ghi lên main

- Thêm moc/agent/unified_retrieval.py: bộ hợp nhất ba lane literary_evidence, internal_references, conversation_context.
- Nối LocalStore.unified_search() và MocLocalAgent.unified_search() vào lớp mới; không thay đổi công thức trong moc/agent/store.py.
- Giữ knowledge là kho văn học canonical; bổ sung chỉ mục đường dẫn chuẩn hóa tại chỗ, không tạo bảng knowledge thứ hai.
- source_path_norm, content_path_norm, metadata_path_norm được backfill từ metadata JSON; internal_files được bổ sung path_norm, filename_norm, directory_norm cùng các index.
- Literary exact path ánh xạ về exact anchor 5.0 và chỉ áp dụng với đường dẫn chính thức đã gắn vào bản ghi văn học. Internal file có lane/xếp hạng riêng, không tham gia S_final văn học.
- Candidate giữ source_store, canonical_id, tier, match_type, score, matched_branches, provenance và bản ghi nguồn. Thứ tự hiển thị theo tier trước, sau đó (-Q10(score,6), canonical_id).
- Thêm router xác định: query có slash/backslash đánh dấu internal-file intent; query quan hệ đánh dấu path mode/H=3. Pipeline graph v1.2 vẫn là nơi thực thi BFS và kiểm soát cạnh verified.
- DataHub search result được làm giàu metadata đường dẫn, URL, record kind, aliases và SHA-256; không thêm ranker/BM25 thứ hai.
- Diagnostics gồm branch hit rate, branch hit map, dedup ratio, DataHub enrichment count, recall gain (0 khi chỉ hydrate metadata), zero-evidence rate và số candidate mỗi lane.
- Thêm tests/test_moc_unified_retrieval.py và mở rộng tests/data-hub-rag-search.test.mjs.
- CI ban đầu bắt được hai lỗi kiểm thử mới (alias fixture và conversation provenance). Conversation provenance đã được sửa; lần chạy Mộc Local Agent trên commit 4ca4808daebf372e5d05e7640e48fcb0e2877af7 báo test, smoke ingest và repository indexing đều SUCCESS. Một test tích hợp API công khai được bổ sung sau đó; phải chờ CI của commit mới nhất để xác nhận.
- Trạng thái nghiệm thu tại checkpoint này: IMPLEMENTED — 87/87 unit tests Mộc, full ingest, repository indexing, Validate Data, Focused RAG/DataHub và Pages build/deploy đều SUCCESS theo các run được liệt kê bên dưới.

## Ranh giới không được phá vỡ

1. store.py v1.2-FINAL-MASTER là công thức xếp hạng văn học đóng băng.
2. Dedup key là (source_store, canonical_id), không dedup chỉ bằng ID toàn cục.
3. Internal files và conversation context không được đưa vào literary_evidence.
4. Exact path anchor 5.0 chỉ dành cho official literary source/content/metadata path; không dùng cho file nội bộ.
5. DataHub chỉ enrich metadata; không tạo ranker hoặc BM25 riêng.
6. Feedback không sửa văn bản nguồn và không thay đổi E_rel/R².
7. Không tự suy đoán đường dẫn, nguồn, quan hệ hoặc nội dung văn học còn khuyết.
## Bổ sung sau vòng kiểm thử 2026-12-26

- UnifiedCandidateMerger hợp nhất kết quả nhiều nhánh theo đúng cặp (source_store, canonical_id); giữ matched_branches/provenance, không gộp nhầm cùng ID ở hai kho khác nhau.
- Query router hỗ trợ tối đa 3 biến thể xác định cho truy vấn so sánh hoặc truy vấn phân tách; route quan hệ đánh dấu H=3, còn việc BFS vẫn do retrieval.py v1.2 thực thi.
- Metadata Jaccard và alias được ghi nhận ở tier/provenance mà không tự thêm bonus điểm vào công thức v1.2. SimHash64 chỉ tạo tối đa 3 gợi ý lexical, không tự xác nhận quan hệ variant_of.
- Path index có SQLite triggers cho insert/update knowledge.raw_json và internal_files.path; nhận diện thêm trường DataHub file như đường dẫn chính thức.
- GitHub Actions Mộc Local Agent run 51883660331 trên commit kiểm thử 51c18ffb1203004077b352ff7cbfea7c91e2b7d5: 86/86 tests SUCCESS; full data ingest 363 files found, 314 read, 49 empty placeholders, 618 records; repository indexing 646/646 tracked files, 10 binary, 0 read errors, 0 skipped, 2 secret values redacted.
- Focused RAG and DataHub validation run 51883633945: SUCCESS trên commit 459502d5934df4d4259125a0ae47b9cfcb8f8039; Data validation run 51883574269: SUCCESS trên cùng commit.
- Browser E2E — Mộc and public UI run 51883336340: SUCCESS. Live Browser E2E run 51883336345: FAILED ở bước user journey do timeout tại tests/browser-smoke.mjs:66; Pages đã được xác minh đang phục vụ đúng commit. Đây là kiểm thử trình duyệt công khai riêng, không phải lỗi unit test Mộc retrieval.
- CI Mộc xác nhận trên commit mới nhất đã kiểm tra. Sau thay đổi tài liệu, workflow sẽ chạy lại vì README nằm trong moc/agent/; cần đối chiếu kết quả workflow sau cùng trước khi đóng checkpoint.
## CLI và kiểm thử API

- Thêm --unified-search và lệnh tương tác /unified-search (alias /search-all) để gọi EvidencePack trực tiếp. --once vẫn là luồng hỏi đáp văn học và không dùng chung với --unified-search.
- Kiểm thử 86/86 trên commit 51c18ffb1203004077b352ff7cbfea7c91e2b7d5 đã thành công; sau đó bổ sung CLI entrypoint và kiểm thử riêng. Kết quả CI cho commit mới phải được xác nhận trước khi đóng checkpoint.
## Kết quả nghiệm thu cuối — 2026-12-26

- HEAD main đã xác minh: 87b39f0120862048dcde149156cfc690891dc621 (auto-update manifests, kế thừa toàn bộ mã triển khai đã kiểm thử).
- Mộc Local Agent run 51883857107 trên commit 5e38964de7f53199cadc5ced62935c2fe0a5e0dc: 87/87 tests SUCCESS; smoke ingest 618 records; internal repository index 646/646 files; 0 read errors, 0 skipped, 2 secret values redacted.
- Validate Data run 51883878892 trên HEAD 87b39f0120862048dcde149156cfc690891dc621: SUCCESS.
- Focused RAG and DataHub validation run 51883933256 trên HEAD 87b39f0120862048dcde149156cfc690891dc621: SUCCESS.
- GitHub Pages build/deployment run 51883878625 trên HEAD 87b39f0120862048dcde149156cfc690891dc621: SUCCESS.
- Browser E2E — Mộc and public UI run 51883336340: SUCCESS. Live Browser E2E run 51883336345 trước đó bị timeout tại tests/browser-smoke.mjs:66 sau khi đã xác minh Pages phục vụ đúng source commit; lỗi này thuộc public browser journey, không thuộc retrieval unit/RAG tests và chưa được sửa trong phạm vi triển khai này.
- Không sửa store.py, retrieval.py hoặc công thức BM25-MML v1.2-FINAL-MASTER. Unified Retrieval chỉ tích hợp kết quả và provenance bên ngoài scorer canonical.
- Có thể gọi bằng Python API MocLocalAgent.unified_search(query), CLI --unified-search hoặc lệnh tương tác /unified-search. Lệnh hỏi đáp --once vẫn giữ LiteraryOnlyPolicy.
- Trạng thái: **UNIFIED RETRIEVAL IMPLEMENTED AND CI-VALIDATED**. Live Browser E2E timeout được giữ lại như một lỗi kiểm thử trình duyệt độc lập.

## 2026-12-26 — Unified Retrieval single-stream consolidation

- Chuẩn hóa API `MocLocalAgent.unified_search(query)` để trả về `results` như luồng kết quả chuẩn duy nhất.
- Một pipeline điều phối các phương pháp exact ID/title/path, FTS5 candidate generation, BM25-MML, alias, metadata Jaccard, verified Graph, Levenshtein, internal-file retrieval và conversation-context retrieval.
- Tất cả candidate bằng chứng được hợp nhất bằng `UnifiedCandidateMerger` theo khóa `(source_store, canonical_id)`; mỗi item có `evidence_type`, `matched_branches` và `provenance`.
- Thứ tự thống nhất: tier tăng dần, Q10(score, 6) giảm dần, source_store và canonical_id tăng dần. Đây là chính sách điều phối hiển thị, không sửa công thức Store v1.2-FINAL-MASTER hoặc coi điểm các nguồn là xác suất cùng thang.
- Giữ `literary_evidence`, `internal_references`, `conversation_context` làm projection tương thích ngược. Tệp nội bộ/hội thoại không được nâng thành bằng chứng văn học; `ask()` vẫn chịu LiteraryOnlyPolicy.
- SimHash vẫn là gợi ý trong diagnostics, không phải candidate evidence hoặc quan hệ đã xác minh.
- Bổ sung kiểm thử luồng kết quả hợp nhất, nhãn nguồn, thứ tự, API công khai và CLI.
- GitHub Actions run 51889937445 trên commit 239cb0b84de9d43c18d46fa0251006769e296292: 88/88 tests SUCCESS; full ingest 618 records từ 314 file đọc được (49 placeholder rỗng); repository index 646/646 tracked files, 0 read errors; truy vấn smoke `Nguyễn Trãi` SUCCESS.
- Bước CI tiếp theo được mở rộng để xác minh trực tiếp `results` thay vì chỉ in lane văn học. Cần chờ workflow mới sau cập nhật YAML để xác nhận kiểm thử end-to-end trên API một luồng.

### Kiểm chứng luồng chuẩn sau cùng — 2026-12-26

- Mộc Local Agent run 51890107160: **SUCCESS** trên commit `b930ccb75a8615c9a19416116628980d28879994`.
- 88/88 unit tests SUCCESS; test hợp nhất xác nhận một `results` stream có đủ ba loại `literary`, `internal_file`, `conversation`, giữ ID nguồn và thứ tự ổn định.
- Smoke test truy vấn `Nguyễn Trãi` đã chuyển sang đọc trực tiếp `result["results"]`, kiểm tra có bằng chứng văn học và xuất danh sách thống nhất kèm `source_store`, `evidence_type`, ID, nhánh match, tier, score, title, author và source path.
- Full ingest: 618 records từ 314 file đọc được; 49 empty placeholders được phân loại riêng.
- Internal repository index: 646/646 tracked files; 0 read errors; 0 skipped.
- Kết quả: API một luồng và smoke query thực tế đều SUCCESS. Không thay đổi Store v1.2-FINAL-MASTER; các projection cũ chỉ giữ để tương thích ngược.


---

## CHECKPOINT MỚI — ĐỐI SOÁT TOÀN BỘ ID, ĐƯỜNG DẪN VÀ FILE REPOSITORY (2026-12-26)

### Phạm vi và commit

- Repository: `thandanh83-sys/JadeVerse`
- Branch: `main`
- Main HEAD đã xác minh: `4016a5656d70fa55af00374993b552a906092080`.
- Python Local Agent workflow: run `51928241650`, job SUCCESS, chạy trên snapshot ngay trước commit manifest `4016a565` (commit triển khai Mộc được kiểm thử là `6f6817e6e9f48961ebf4a3554b50f3c28cfbc118`).
- Auto Update Manifests workflow: run `51928241732`, SUCCESS; đã tạo commit manifest `4016a565` trực tiếp trên `main`.

### Đọc và lập chỉ mục repository

- Git-tracked files được Python Local Agent kiểm kê: **657/657**.
- `internal_files` đã lập chỉ mục: **657/657**; text và binary đều có mục chỉ mục; 10 file binary được xử lý theo dạng metadata/hash phù hợp, không khẳng định đã giải mã nội dung nhị phân.
- File không đọc được: **0**; file bị bỏ qua: **0**.
- Có **2 giá trị nhạy cảm được redaction**; không ghi bí mật plaintext vào kho nội bộ.
- Phạm vi là Git-tracked files tại snapshot workflow; file untracked, nội dung repository con của submodule và bí mật đã che không được xem là văn bản đã đọc.

### Nạp toàn bộ dữ liệu văn học và xác minh ID/path

Kết quả ingest từ `data/` của cùng workflow:

| Hạng mục | Kết quả |
|---|---:|
| File dữ liệu tìm thấy | 363 |
| File được đọc | 314 |
| Placeholder rỗng được bỏ qua có chủ đích | 49 |
| Bản ghi nạp | 618 |
| Bản ghi trong Store | 618 |
| Bản ghi có ID + path provenance được xác minh | 618 |

Quy tắc identity đã được kiểm tra cho từng bản ghi:

- `_moc_source_id` phải tồn tại.
- `_moc_source_path` phải tồn tại.
- `_moc_repo_path == "data/" + _moc_source_path`.
- Khóa lưu trong Store phải đúng dạng `_moc_source_path + "#" + _moc_source_id`.
- Repository path tương ứng phải trỏ tới file tồn tại.

Do đó 618/618 bản ghi đã nạp có identity/path provenance hợp lệ trong smoke test. 49 placeholder rỗng không bị tính là bản ghi có nội dung và không được tự điền.

### Đối soát catalogue và liên kết dữ liệu

Workflow Auto Update Manifests chạy các bước build map, strict repository map và `python tools/validate_data.py` trước khi cập nhật manifest. Kết quả validator:

- 94 works.
- 82 authors.
- 24 genres.
- 18 theory volumes.
- **0 errors, 0 warnings**.

Validator kiểm tra ID duy nhất và cross-domain ID, path hồ sơ tác giả theo ID, path đánh giá theo category ID + work ID, text-record/content path theo work ID, đối chiếu ID/title giữa catalogue và detail, author references và các quan hệ tác giả được phân biệt theo trường ID riêng; đồng thời kiểm tra liên kết từ hồ sơ tác giả ngược về đúng work ID, assessment path, catalogue path, text path và content path.

Repository map trong cùng lần cập nhật manifest báo cáo **656 tracked files, 2,090 references, 0 unresolved static references**. Con số 656 thuộc snapshot của tiến trình tạo map; Local Agent indexing chạy trên snapshot workflow riêng và ghi nhận 657/657. Không gộp hai số thành một thống kê cùng snapshot.

### Kiểm thử Mộc và DataHub

- Python unit tests: **146 tests, OK**.
- Full data ingestion: SUCCESS.
- Graph audit: 766 nodes, 24,899 edges, 618 knowledge records, 618 record nodes, coverage 100%, 0 structural violations; 372 edges vẫn unverified và không được nâng thành quan hệ đã xác minh.
- Feedback audit: workflow SUCCESS; số liệu feedback rỗng không được diễn giải thành bằng chứng hệ thống đã học từ phản hồi thật.
- Unified retrieval smoke test cho “Nguyễn Trãi”: SUCCESS; DataHub bật; trả về các evidence có canonical ID và source path, bao gồm Quốc Âm Thi Tập và Bình Ngô Đại Cáo.
- Benchmark workflow yêu cầu `datahub_policy=mandatory_on`, số case DataHub enabled phải bằng tổng số case và disabled count bằng 0.
- Benchmark artifact: `moc-retrieval-benchmark-reports`, artifact ID `17903459143`.

### Trạng thái và giới hạn

- Đã hoàn tất kiểm kê/index toàn bộ Git-tracked files trong snapshot Local Agent, nạp toàn bộ tập dữ liệu mà ingest nhận diện, và kiểm tra ID/path cho 618 bản ghi.
- Đã chạy data validator với 0 errors/0 warnings trên snapshot Auto Update Manifests.
- Đây là bằng chứng cho snapshot và các kiểm tra cụ thể nêu trên; không có nghĩa mọi file binary đã được giải mã, mọi placeholder có nội dung, mọi văn bản gốc đều đã được xác thực học thuật, hay toàn bộ Mộc đã nghiệm thu.
- Không tự sửa hoặc tái tạo nội dung thơ/văn bị thiếu; không tự kết luận tác giả ở hồ sơ có attribution disputed.
- Giữ DataHub ON trong kiểm thử và vận hành bình thường. Không thay đổi Store v1.2-FINAL-MASTER.
- Tiếp tục kiểm tra các trường hợp có nhiều record cho một work, bản văn gốc thiếu/khác nhau, attribution tranh luận, và các cạnh Graph chưa xác minh.


---

## CHECKPOINT TRIỂN KHAI — LEVENSHTEIN GATE, REGRESSION VÀ BENCHMARK (2026-12-26)

### Commit và thay đổi đã xác minh

- Repository: `thandanh83-sys/JadeVerse`; branch triển khai: `main`.
- Fix Levenshtein fallback gate: commit `0e4f2c59c4c8170779dd020f1d8df3c16794b80b`.
- Regression test cho điều kiện fallback: commit `6a881b7bb45d7ab9a209613e6445166e24f818c8`.
- Main đã tiếp tục nhận các cập nhật sau đó; CI thành công trên commit `f0302829360def1f8b9420e000697fdf45142177`, và manifest auto-update tiếp tục chạy sau đó.
- Thay đổi chỉ thêm điều kiện `bm25_score < EPS` trước khi Unified Retrieval tự gọi `levenshtein_score`; không thay Store v1.2, không thay trọng số hoặc công thức xếp hạng.

### Nguyên nhân và kiểm chứng regression

- Trong `moc/agent/unified_retrieval.py`, nhánh tự tính Levenshtein trước đó chỉ kiểm tra `lev_score <= 0` và `exact_score <= 0`, nên có thể tự mở fallback dù BM25 đã có điểm dương.
- Đã thêm điều kiện `bm25_score < EPS` để thống nhất với fallback gate của Store v1.2.
- Regression test `test_unified_lane_does_not_label_lev_when_bm25_is_positive` được thêm để khóa hành vi: khi BM25 dương, Unified lane không tự gắn nhánh `levenshtein`.
- Lần workflow chạy trên commit chỉ có test mới nhưng chưa có fix code báo FAIL đúng tại assertion này (147 tests, 1 failure). Đây là lỗi thứ tự commit khi kiểm tra, không được ghi nhận là pass.
- Sau khi fix code được đưa vào main, Mộc Local Agent workflow run `51929651406` trên commit `f0302829360def1f8b9420e000697fdf45142177` chạy **SUCCESS**, gồm **149/149 unit tests** và toàn bộ các bước smoke/ingest/audit/benchmark.

### Kết quả workflow mới nhất đã kiểm tra

- Mộc Local Agent run: `51929651406`, job `160555526494`, SUCCESS.
- Auto Update Manifests trên commit fix: run `51929651432`, SUCCESS.
- Full repository internal index: **657/657 tracked files**, 0 read errors.
- Full data ingest: **618 knowledge records**.
- Graph audit: **766 nodes**, **24,899 edges**, **618/618 record nodes**, coverage **100%**, **0 structural violations**; vẫn còn **372 unverified edges**, không được nâng thành verified.
- Feedback audit: SUCCESS về cấu trúc, nhưng **0 audit entries**, **0 record targets**, **0 orphan targets**. Chưa có dữ liệu feedback thực tế để chứng minh ranking đã học/cải thiện.
- Chinh Phụ Ngâm diagnostic và unified retrieval smoke test Nguyễn Trãi: SUCCESS.

### Benchmark regression 40 case

- Bộ benchmark hiện chạy có **40 case**, không phải 1.000 case.
- DataHub: **40/40 enabled**, **0 disabled**.
- MRR: **1.000**; Top-1 Hit Rate: **1.000**; record/work Top-1 Hit Rate: **1.000**.
- Coverage: **1.000**; zero-evidence rate: **0.000**.
- Exact ID accuracy@1: **1.000**; source path accuracy@1: **1.000**.
- Abstention accuracy: **1.000** (8 abstention cases).
- False-positive rate: **0.03125** (3.125%) — còn lỗi cần xử lý, không được che đi.
- Mean latency: **910.712 ms**; median: **839.709 ms**; max: **2685.658 ms**.
- Benchmark có 32 answerable cases, 8 abstention cases và 3 context-required cases. Kết quả 40 case chỉ là regression seed, không chứng minh độ bao phủ phổ quát hoặc thay thế benchmark 1.000 câu.
- Strict precision@K dùng mẫu số K, do đó khác precision trên số kết quả thực tế; không gộp hai định nghĩa.

### Trạng thái triển khai

- Đã sửa và khóa regression cho việc tự kích hoạt Levenshtein trong Unified Retrieval khi BM25 đã dương.
- Store v1.2-FINAL-MASTER không bị sửa; DataHub được bật trong toàn bộ 40 benchmark cases.
- Chưa nghiệm thu cuối cùng: cần điều tra false-positive rate 3.125%, kiểm tra benchmark holdout mở rộng, xác minh feedback bằng dữ liệu thực, rà soát các nhánh retrieval còn lại và đối chiếu JS runtime với Python runtime.
- Không tuyên bố benchmark 1.000 câu đã chạy; không tuyên bố feedback đã học khi audit chưa có entries.


---

# VERIFIED CHECKPOINT REFRESH — 2026-12-28
**This section supersedes earlier checkpoint status where dates, commits, counts or CI states conflict.** Historical entries below are retained for traceability and must not be treated as the current state.

## 1. Repository snapshot and audit scope

- Repository: `thandanh83-sys/JadeVerse`; default branch: `main`.
- Exact main HEAD observed during this refresh: `3662ade81f7c2cc7573dc2117d2d4755ef50fd4c` (2026-12-28 13:16:32 UTC), automated manifest/capability refresh.
- Recursive Git tree for that SHA was not truncated: **789 tracked files**.
- `docs/repository-file-map.json` at blob `39665c32dd409bb30bbf57cd085b3959d0bc59d2`: 789 files, 108 directories, 2,304 static references, 0 unresolved references and 2 optional references.
- `data/manifests/system-map.json` at blob `b59b702f1289115ea8f1345cfcae561ee9846a1c`: 362 data files, 235 mapped records, 1,570 edges and 97 unresolved references. This data-map scope is distinct from the Python Local Agent's full-ingestion Graph audit below.
- The repository tree and all tracked paths were inventoried. Relevant architecture, checkpoint, data-manifest, retrieval, Store, Local Agent, bridge, workflow and benchmark files were inspected. Binary assets were inventoried by path/metadata; this does not claim that binary payloads were decoded as text.

## 2. Main-branch implementation updates after the older checkpoint

- `4307f6fc8869f0042faeb0f5f34f698bd3e8c137` — incremental DataHub ingestion on `main`. The ingestion ledger stores source-file hashes and owned record IDs; unchanged files are hash-checked but not reparsed/upserted; changed/deleted files are reconciled transactionally; stale record removal is limited to records whose source path and ingestion ownership metadata match; retrieval/Graph rebuild is conditional on actual changes. Store v1.2 ranking remains unchanged.
- `0a48eadd38e66ed2146d21f742e4af4b3fe41d98` — read-only source reconciliation plans. The plan is deterministic and explicitly sets `mutation: none`, `automatic_actions_allowed: false` and `human_approval_required: true`. It proposes candidate ingestion/quarantine/review only; it does not mutate SQLite, source records, rights or Graph decisions.
- `3662ade81f7c2cc7573dc2117d2d4755ef50fd4c` — automated repository/capability manifest refresh after the preceding implementation commits.
- Earlier verified functional commit: `ebc678f8710a7cf20d6c60f0cf11b4eee9673f3f`. Its source-inventory audit and optional durable HMAC configuration are described in `moc/agent/SYSTEM_COMPLETION_PLAN.md`.
- Optional durable HMAC mode uses `MOC_ATTESTATION_KEY_HEX` with a file-backed SQLite nonce registry. Without configuration, the ephemeral process-key behavior remains the default. Key rotation and OS-keystore integration are not established.

## 3. Current runtime and non-negotiable architecture

- Python Local Agent is documented and implemented as a standard-library, SQLite/FTS5, deterministic, model-free runtime. Its answer path does not require model weights, GPU, external AI inference or remote AI APIs.
- Browser/PWA JavaScript and Python Local Agent remain separate runtimes. The loopback bridge is opt-in, localhost-only and exact-Origin allowlisted; GitHub Pages cannot launch a Python process on a visitor's device.
- Unified Retrieval exposes one canonical result stream with isolated `literary_evidence`, `internal_references` and `conversation_context` lanes. Internal files and conversation turns are not literary proof.
- DataHub remains mandatory ON in production retrieval. DataHub-OFF exists only for controlled paired CI ablation.
- `moc/agent/store.py` remains Store v1.2-FINAL-MASTER; its ranking constants/formulas are frozen. Metadata enriches candidate retrieval but does not create a second ranker.
- Typed Graph traversal remains verified-edge-only. No edge is promoted by score, presence or automated audit alone.
- Evidence/claim structural validation and HMAC attest integrity/provenance structure; they do **not** prove semantic entailment or factual truth.
- OM-0 training/model files exist as a separate research/prototype area, but the knowledge-corpus manifest explicitly sets `modelTrainingAllowed: false`. Their presence is not evidence of a trained or production-ready model. Do not activate training or model-weight dependencies under the model-free product direction.

## 4. Data and provenance snapshot

- `moc/knowledge/corpora/quoc-am-thi-tap.jsonl`: 254 records and 254 unique poem IDs, mirrored from the canonical source JSON. Manifest blob: `eae977fd23fb59a11aa57165630f29024d34a21e`.
- Corpus blob SHA-1: `a481d03557c8d64b99df7a24ab06141b53a489c8`; source JSON blob SHA-1 recorded in the manifest: `01e14dbdf510fbd392877b88b2cb5c29428b159f`.
- Three transcription gaps remain source gaps and must not be reconstructed: `nhan-tran` (poem 249, line 7), `tru` (poem 252, line 6), `nghien-trung-nguu` (poem 254, final two lines).
- Corpus status is `prepared-not-yet-loaded-into-running-moc`; retrieval is allowed; model training is not allowed. Preparing a corpus is not proof that a running agent has ingested or memorized it.
- Latest full source-inventory result documented for functional commit `ebc678f`: 301 supported source files scanned, 62 internal/manifest files skipped, 944 expected source identities and 944 stored identities, 0 missing, 0 stale and 0 parse errors. The source-integrity audit separately covered 944 records across 298 source files with 0 ID/path/body errors. These are distinct audit scopes and counts.
- Catalogue audit on that snapshot: 94 works, 82 authors, 24 genres and 18 theory volumes; 0 errors and 0 warnings.

## 5. Graph, attribution and feedback — unresolved gates

- Functional-source Graph audit: 1,167 nodes, 31,591 edges, 944/944 record-node coverage and 0 structural violations.
- **1,016 Graph edges remain unverified.** They must not be traversed as verified facts until individually reviewed with source excerpts, reviewer, timestamp and decision in the required ledger.
- Source-attribution audit reported six explicit disputed-attribution markers. They remain unresolved; no author/version is selected automatically.
- Feedback audit reported 0 real audit entries, 0 targets and 0 orphan targets. Structural cleanliness is not evidence of a real feedback-learning cycle or ranking improvement.
- The system map's 97 unresolved references are a separate map-level category (including category-ID conflicts and non-verified author attributions); do not conflate them with the 1,016 unverified runtime Graph edges.

## 6. Verified CI evidence and its exact scope

- Mộc Local Agent workflow run [#52289553067](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52289553067) completed SUCCESS, 35/35 steps, on functional source commit `ebc678f...`.
- That run reports 625 Python Local Agent tests, 9 defensive-skill tests and 9 data/catalogue validator tests passing, plus JavaScript input/memory/RAG regression suites and full ingestion, Graph, feedback, source-conflict, retrieval and paired DataHub checks.
- Focused RAG/DataHub, Browser E2E, Live Browser E2E, data validation, Pages deployment and manifest update were reported successful on that functional source commit.
- These results do **not** prove that all subsequent main commits (`4307f6f`, `0a48ead`, `3662ade`) have passed the complete end-to-end acceptance suite on one identical SHA. Keep single-SHA acceptance open until it is explicitly demonstrated.

## 7. Hugging Face benchmark PR #23 — current status

- PR: [#23 — pinned Hugging Face retrieval benchmarks](https://github.com/thandanh83-sys/JadeVerse/pull/23).
- State observed: OPEN, not merged. Base SHA: `3662ade81f7c2cc7573dc2117d2d4755ef50fd4c`; head SHA: `73e4b516b51af1c9f2d86f8f1346f0f6af8d03cf`.
- Six changed files: `.github/workflows/moc-local-agent.yml`, `benchmarks/huggingface/README.md`, `benchmarks/huggingface/manifest.json`, `docs/repository-file-map.json`, `tests/test_moc_hf_benchmark_runner.py`, `tools/run_moc_hf_benchmarks.py`.
- Four retrieval adapters: ViFactCheck source-article retrieval, FastViLR corpus/query/qrels retrieval, RAGBench HotpotQA supporting-document retrieval and HotpotQA multi-hop supporting-document retrieval.
- The runner uses temporary SQLite stores, calls the existing `MocLocalAgent.unified_search()` and `evaluate_retrieval()`, keeps DataHub mandatory ON and does not mutate production DataHub or train model weights. The workflow uses a deterministic 100-query sample per benchmark where supported.
- Explicitly deferred: RAGTruth, MemoryBench, SciFact, GSM8K, MMLU-Pro and IFStruct because their evaluation contracts do not match the current model-free retrieval evaluator.
- Latest observed workflow run for this PR head: Validate Data run #52304089450 SUCCESS; Mộc Local Agent run #52304089418 IN_PROGRESS. In the latter, source/map rebuild, repository-body coverage audit, JS regression, defensive skills, Python Local Agent tests, architecture audit, full ingestion/integrity, catalogue, Graph, feedback, source-conflict audit, internal repository index and benchmark-adapter tests had completed. Pinned Hugging Face dataset execution was IN_PROGRESS; paired DataHub ablation, report upload and Nguyễn Trãi unified-search smoke test were still PENDING at the last poll.
- This PR's capped diagnostic sample is not the independent human-reviewed 1,000-case acceptance benchmark. It does not establish answer generation quality, semantic entailment, hallucination detection, temporal memory quality or JS/Python semantic parity.

## 8. Acceptance blockers — remain OPEN

1. Human review and evidence-ledger decisions for all 1,016 unverified Graph edges.
2. Populate and independently review the 1,000-case benchmark with immutable labels, source excerpts and fixture hash.
3. Human review of the six disputed source-attribution markers.
4. Semantic claim entailment, contradiction resolution and literary/authorship adjudication remain unproven.
5. A real feedback cycle and measured held-out retrieval delta remain absent.
6. Full JS/Python parity and adversarial/recovery coverage (timeouts, cancellation, corrupt stores, restart and recovery) remain incomplete.
7. Independent security review remains pending; the architecture audit in the latest completion-plan checkpoint reported 128 high-complexity Python functions for staged maintainability work.
8. Run complete acceptance workflows on one final source SHA after the latest ingestion/reconciliation changes.
9. Do not mark the benchmark PR accepted or merge it while its workflow is still running or its results have not been reviewed.

## 9. Rules for the next work

- Preserve source data, poem IDs, paths, provenance and rights metadata.
- Never fabricate missing literary text, source citations, author decisions, Graph approvals, feedback events or benchmark labels.
- Keep Store v1.2 frozen and DataHub ON.
- Keep reconciliation proposals read-only until a human approves a separately scoped mutation.
- Do not train weights, activate OM-0 or add external AI APIs under the current model-free requirement.
- Prefer extending existing modules and contracts; do not create duplicate frameworks or ranking engines.
- Treat this section as the latest verified snapshot. Update it only after reading current GitHub files, commit SHAs and completed workflow results; retain older checkpoint entries as history.


---

## VERIFIED CHECKPOINT ADDENDUM — HF EVALUATOR HARDENING (2026-12-29)

- Updated directly on `main`; no PR created.
- RAGTruth: aligned per-case unsupported-claim counts with the aggregate lexical-support threshold (0.75). Kept the original dataset's response-level label distribution separate from Mộc's outputs; this is not a semantic hallucination detector.
- MemoryBench / LOCOMO: added evidence Precision@5, eligible-query count, no-gold-evidence count and retrieved-turn count. A retrieved turn can match at most one gold evidence item, duplicate gold text is deduplicated, and query-level MRR / hit-rate denominators exclude queries without gold evidence.
- IFStruct: corrected JSON Schema object semantics so additional properties are permitted by default and rejected only when `additionalProperties: false` is explicit. Added support for `const`, `multipleOf`, `uniqueItems`, object property bounds, `patternProperties`, tuple-style `items`, and `not`. Explicitly reports unsupported validation keywords and `$ref` rather than silently treating them as valid.
- Added regression tests for the metric changes, default/explicit additional-property behavior and unsupported schema keywords.
- DataHub remains mandatory ON for the benchmark runtime; all evaluation stores are temporary SQLite; no production data, Store v1.2 ranking formula, model weights or external AI APIs are modified.
- CI and live dataset execution are pending; do not mark the evaluator suite accepted until the new workflow runs complete and reports are inspected.


---

# FULL REPOSITORY STORE DEPLOYMENT — 2026-12-29

- Added \`MocLocalAgent.deploy_store(data_root, repository_root)\` and CLI \`--deploy-store\`.
- The deployment builds one SQLite database containing the existing separate lanes: canonical literary Store v1.2, internal Git-tracked file index, Repository Reflection, System Graph, Cognitive Graph and the existing memory/audit tables.
- Completion is fail-closed: source-file accounting must reconcile; Repository Reflection must account for every tracked file with zero unreadable files; internal index count must equal reflection count; System Graph integrity must pass.
- Store v1.2 ranking remains unchanged; DataHub ablation remains disabled in the deployment path. Benchmarks continue to use separate temporary stores and are not ingested into the production knowledge lane.
- Added CLI/API regression tests for successful deployment and incomplete-index/body rejection.
- Added a CI build step that creates \`build/moc-store/moc-store.sqlite3\`, runs SQLite integrity checks, records table counts and SHA-256, then uploads \`moc-full-store-main\` as a 90-day GitHub Actions artifact after successful workflow completion.
- **Verification boundary:** code and workflow updates are committed; full CI, generated database integrity and artifact upload remain pending until the new main-branch workflow completes successfully.


# 2026-12-29 — Mộc-only control plane consolidation

- Direct production changes on `main`: `ce79520f68459ed85fabbe05b65a4ea0f27af54b` disables model inference in the browser `MocAI.dispatch()` path. The canonical browser answer route is model-free; OM-0 adapter APIs remain isolated experimental interfaces and cannot modify production answers.
- Direct production changes on `main`: `6ed710f36c94efb2b76d7dc2640c72014b1d23f6` adds `CognitiveOrchestrator.route_request()` as the one Python lane selector. `MocLocalAgent.ask()` delegates the blocked/computation/education/literary decision to it exactly once.
- Browser route remains `ask-dao.js → MocAI.processQuery() → MocAI.dispatch()`; Python route remains `HTTP/CLI → MocLocalAgent.ask() → CognitiveOrchestrator.route_request()`. Legacy Hybrid is forward-only. The browser and Python runtimes are still separate processes; this checkpoint does not claim a single executable or ranking parity.
- Model weights and external AI inference are disabled in the canonical Mộc production answer path. OM-0 source files remain research-only and are not a production answer fallback.
- Data lanes remain isolated. Store v1.2 ranking formula is unchanged; DataHub remains mandatory ON; repository/internal files and conversation context are not literary evidence.
- Added regression coverage for the browser no-model dispatch and Python single-lane precedence, plus control-plane route contracts.
- Verification status at checkpoint: GitHub Actions for commit `6ed710f36c94efb2b76d7dc2640c72014b1d23f6` were created but remain queued/pending at the latest inspection. No new full-store artifact has been verified. Do not mark this consolidation or Store deployment CI-complete until the corresponding tests, repository reflection, graph checks, SQLite integrity check and `moc-full-store-main` artifact all complete successfully.

---

# 2026-12-29 — RAG abstention integrity and workflow correction

- Direct-main commits: `c34a5b4` and `e7c8faa` prevent catalog metadata reconciliation from replacing terminal RAG outcomes (`moc-rag-empty`, `moc-rag-error`, `moc-rag-degraded`, invalid input, empty and generic error). In particular, a critical DataHub failure must remain an abstention; a title-only catalogue record cannot be used to upgrade it into a factual answer.
- `moc-rag-degraded` is now non-persistable and is treated by `DialogueEngine` as a knowledge gap with no suggested follow-up. The output layer labels degraded, cancelled and invalid-input states consistently as Mộc.
- Added regression coverage in `tests/moc-ledger-and-cancellation.test.mjs` for preserving terminal RAG outcomes, preventing a second catalogue lookup and avoiding persistence; added coverage for degraded-source knowledge-gap handling.
- Fixed the malformed Node regex in `tests/agentic-rag.test.mjs` and corrected the Graph-review shell line continuations in `.github/workflows/moc-local-agent.yml`. A scan of all 13 workflow YAML files found no other multi-backslash line endings.
- Latest code/test checkpoint: `6ad8fee7ab2122123bcfe13a4b4bd0a87e0bd57e`. The source edits are on `main`; no PR was created.
- **CI verification remains blocked:** same-head workflow jobs are completing as failure with zero executed steps and `runner_id=0`; workflow logs are unavailable because no runner executed the job. The Mộc Local Agent run `52519119818` has been re-run (attempt 2) and is queued. No test pass, deployment pass or Store artifact is claimed until a runner executes the workflows.
- The latest available Hugging Face diagnostic artifact was produced on earlier commit `446927dde711d58436fde5c4beb707db6519e51c`, not this checkpoint. It is not same-SHA acceptance evidence. Store v1.2 ranking remains frozen; low external-corpus retrieval metrics remain diagnostic work and must not be "fixed" by changing the v1.2 formula or inventing semantic evidence.

### Follow-up verification — 2026-12-29

- The regression test was hardened to ignore legitimate DataHub lookups that occur during input understanding and to detect only lookups/persistence attempted **after** a terminal RAG result. This makes the test target the dispatch reconciliation bug rather than incidental parser work.
- Latest source/test commit before this checkpoint: `faa533e5e74e5925bf96e46e13306d1fa3e756bf`.
- Same-SHA Mộc Local Agent workflow run `52519367735` completed with failure before any job step ran: `runner_id=0`, no step records, no logs and no artifacts. The cause is not established; do not classify this as a test assertion failure or a passing verification.
- The public GitHub status page reported Actions operational and no incident for 2026-12-29. The repository-level runner/job failure therefore remains unresolved and must be investigated separately from source-code correctness.
- No `moc-full-store-main` SQLite artifact was produced by this run. Deployment is not verified.


---

# PRE-WORK CHECKPOINT — DANH215 DIRECT-MAIN IMPLEMENTATION PLAN (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Authenticated GitHub identity:** `thandanh215-sourse`  
**Account ID:** `375223132`  
**Repository permissions observed through this connection:** `push=true`, `admin=false`  
**Base commit SHA:** `6b8d4ccad2ef0e39998d7b699265450353d83689`  
**Checkpoint note purpose:** record the current source of truth and implementation scope before changing application code.

## 1. Current verified architecture

- Python Local Agent and static Browser Runtime are separate executables. They share input, identity, evidence and provenance contracts, but do not share one executable ranker.
- Python `moc/agent/store.py` is the canonical Store v1.2-FINAL-MASTER scorer. It is frozen; FTS5 generates candidates only, Python computes BM25-MML, exact/Levenshtein/graph signals, quality, energy, verification/completeness, bounded feedback and final ranking.
- Browser retrieval uses `VDSearchEngine`; DataHub is a lookup/hydration/provenance facade, not a second ranking engine.
- The Mộc-only Python control-plane consolidation and RAG terminal-state integrity fixes are present on `main` at the base SHA. They must be reviewed as current code, not re-created.
- The repository tree at the base snapshot contains 906 Git tree entries and 13 workflow files. The previous quick inventory of 794 referred to blob files, not all tree entries.
- The full Store v1.2 SQLite deployment workflow exists, but the checkpoint does not contain a verified `moc-full-store-main` artifact for the latest code.

## 2. Current CI blocker — facts, not inferred cause

- Latest main SHA is `6b8d4ccad2ef0e39998d7b699265450353d83689`.
- Recent Validate Data, Mộc Local Agent, Focused RAG/DataHub, Browser E2E, Deploy and Auto Update Manifests runs on nearby same-head commits report failure with jobs assigned `runner_id=0`, no executed steps, no step logs and no artifacts.
- Example: Validate Data run `52519089947`; Auto Update Manifests run `52519510392`.
- The latest Graph Update workflow run `52557265825` completed successfully, but it is not evidence that the main-branch test/deploy workflows executed.
- Public Actions status was reported operational in the prior checkpoint. The repository-level failure cause remains unestablished. Do not mislabel this as a test assertion failure or pass.

## 3. Known open acceptance gates

These remain open unless new, source-backed evidence closes them:

1. Human review of 1,016 unverified Graph edges using the versioned review queue and review ledger.
2. Independent human review of the 1,000-case retrieval benchmark with immutable labels, source excerpts, reviewer attestations and fixture hash.
3. Six disputed attribution markers and other unresolved author/work references; no automatic winner selection.
4. Semantic claim entailment and contradiction validation; lexical overlap or structural source mapping is not proof of entailment.
5. Real feedback efficacy on a held-out human-labelled set.
6. Python/Browser semantic and ranking parity plus timeout, cancellation, corrupted-store, restart and recovery parity.
7. Independent security review and staged reduction of high-complexity functions.
8. Same-SHA acceptance for Local Agent, RAG/DataHub, data validation, Browser E2E, Pages deployment/live E2E and the full Store artifact.

Human review, missing source texts, legal rights decisions and independent ground-truth labels cannot be fabricated or closed by code changes alone.

## 4. Implementation order for this work session

- Re-audit the latest main code and open checkpointed findings before editing.
- Diagnose Actions job provisioning at the workflow/repository boundary using available run metadata and logs; change workflow YAML only when a concrete, reproducible defect is found. Do not change workflow permissions or weaken validation merely to force green.
- Review the RAG terminal-state guard, DataHub hydration/error semantics, request context, evidence provenance and cancellation behavior; repair only demonstrated defects and add focused regression tests.
- Review Python Store/retrieval/evaluation integration without changing frozen Store v1.2 equations, corpus records, author attributions or graph verification state.
- Review the Browser DataHub/RAG pipeline and close safe contract gaps without claiming scorer parity unless a shared deterministic specification and tests prove it.
- Check benchmark adapters and reporting against the current pinned inventory; keep each evaluator's scope and limitations explicit.
- Run all locally executable, read-only and focused tests available in this environment; use GitHub Actions only for remote checks, and report runner provisioning failures separately.
- Update manifests/checkpoint only after their inputs are stable; verify exact commit, commit identity, changed paths, workflow results and generated artifacts.

## 5. Non-negotiable constraints

- Use the connected `thandanh215-sourse` identity for all commits and writes to `main`.
- No external AI inference/API, no model-weight training, no invented sources, no synthetic human approvals, no changes to Store v1.2 weights, no silent changes to production literary data.
- Preserve provenance, IDs, paths, rights metadata, source text and incomplete-text markers.
- Do not delete or disable regression gates to make CI pass.
- Any acceptance statement must be scoped to the exact commit and the tests/artifacts actually observed.

**Status at note creation:** pre-work inventory recorded; no application-code change has been made by this work session. This checkpoint note itself is the first intended write.


---

# PRE-WORK CHECKPOINT — DANH215 FOLLOW-UP / PRIVATE-DEPLOYMENT AND HF CI AUDIT (2026-12-30)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Authenticated write identity:** `thandanh215-sourse` (profile ID `375223132`)  
**Repository permission observed:** `push=true`, `admin=false`  
**Main SHA before this work:** `9069b8043fb774282d06ef01da3ab66842f4a970`  
**Checkpoint source blob SHA before this work:** `676967333ebb6fbf2056bc189d309c8036b66117`

## 1. Visibility and Pages facts observed

- The connected GitHub repository metadata API currently returns `visibility=public` for `thandanh83-sys/JadeVerse`; this is the source-backed state visible to the connected account at checkpoint time.
- The same API returns `admin=false` for `thandanh215-sourse`. Do not change repository visibility or Pages settings without admin authority.
- Prior Deploy run `52563670856` failed at `Configure GitHub Pages` with a Pages site `Not Found` response. This is consistent with a missing/unconfigured Pages site; it is not evidence that this GitHub repository is private.
- Private Hugging Face benchmark mirrors listed in `benchmarks/huggingface/manifest.json` are separate from GitHub repository visibility and must not be conflated.

## 2. Newly established full Local Agent failure

- Mộc Local Agent run `52563670928` on source SHA `8fc72c44db0364223076adbb9b98c50bb4fec36a` executed its benchmark step and then failed with an `AssertionError` in the workflow's inline report-contract check, not because the 11 adapters reported failed execution.
- The uploaded artifact `moc-retrieval-benchmark-reports`, artifact ID `18167550502`, contains `moc-retrieval-hf-report.json`.
- Report facts: `completed_count=11`, `not_run_count=0`, `failed_count=0`; every adapter completed.
- Exact contract mismatch: the workflow currently asserts `evaluation_scope.datahub_policy == "mandatory_on"` for every completed adapter. GSM8K is the deterministic computation lane, not a retrieval adapter, and correctly reports `not_applicable_computation_lane`. The blanket assertion is therefore too broad.
- This is a workflow contract bug. Do not change GSM8K's correct lane classification, falsify its report, or disable benchmark checks.

## 3. Planned implementation after this note

1. Narrow the DataHub mandatory-on assertion to retrieval/evidence/memory adapters whose evaluation scope requires DataHub; separately assert GSM8K uses the computation lane and does not touch production DataHub.
2. Add an offline regression test for the mixed evaluator contract if the existing test structure can cover the workflow invariant without duplicating adapter logic.
3. Inspect the deployment workflow and current visibility metadata; preserve build/artifact verification and do not attempt permission escalation or public/private toggling.
4. Re-run focused Local Agent and workflow checks on the resulting exact main SHA; inspect the full Store artifact and all same-SHA run results.
5. Refresh status/checkpoint with exact evidence. Keep Graph, attribution, independent benchmark, semantic entailment, real feedback and security review gates open.

**Non-negotiable:** Store v1.2 equations/weights frozen; DataHub ON in production retrieval; no external AI inference, weight training, synthetic labels, human approvals or fabricated source data. No changes to poem records or Graph verification status.

**Status at note creation:** checkpoint written before the follow-up workflow/code change; no application code changed yet.


---

# PRE-WORK CHECKPOINT — DANH215 FOLLOW-UP / GENERATED DATA REVISION TOKENS (2026-12-30)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Identity:** `thandanh215-sourse`  
**Main SHA before this change:** `9dc04cf2184cd0ee12b66ec88e8595b090b5d2b9`

## Newly verified failure

- Mộc Local Agent run `52646445890` checked out source SHA `5efc198d16387e01c2eee8462df00ea688788fb9`.
- Its early map rebuild step ran `tools/build_data_map.py` and passed the map check.
- Later `tools/validate_data.py --json` failed with exactly one error: `Stale offline revision token: ./data/manifests/system-map.json`.
- `build_data_map.py` writes the current date into `system-map.json`; `tools/update_manifests.py` is responsible for refreshing the Git-blob SHA-1 tokens in `data/manifests/data-version.json`. The Mộc Local Agent map-rebuild step omitted this second operation. On a date rollover, it could therefore create a fresh system map while retaining the prior system-map revision token.
- The subsequent Auto Update Manifests commit `9dc04cf2184cd0ee12b66ec88e8595b090b5d2b9` refreshed manifests, and Validate Data on that exact SHA completed successfully. This supports the generated-token ordering diagnosis.

## Planned workflow correction

1. In the Mộc Local Agent map-rebuild step, run `python tools/update_manifests.py` after `python tools/build_data_map.py` and before the final map/repository checks. This refreshes the offline revision token after the date-sensitive system map is rebuilt.
2. Preserve `build_data_map.py --check`, `build_repository_map.py --check --strict` and the downstream catalogue validation; do not weaken them.
3. Replace the hard-coded deployment log text claiming repository visibility is private with the actual GitHub event repository visibility. Direct GitHub repository metadata observed by the connected account currently reports `private=false`, `visibility=public`, and `has_pages=false`. Do not change visibility or enable public publishing from this account.
4. Re-run the full Mộc Local Agent workflow and inspect the full SQLite Store artifact, plus all same-SHA checks.

**Status before this follow-up fix:** no new application data or ranking logic is changed. The next edits are workflow-only and preserve Store v1.2, DataHub policy and all human-review gates.


---

# PRE-WORK CHECKPOINT — DANH215 CONTINUATION / PRIVATE REPOSITORY CLAIM AND REMAINING ACCEPTANCE (2026-12-30)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Authenticated write identity:** `thandanh215-sourse` (GitHub account ID `375223132`)  
**Observed repository permission:** `push=true`, `admin=false`  
**Main SHA before this work:** `226cfb06bddb06c43cb703794fd51a03f47096c9`  
**Checkpoint source blob SHA before this work:** `83d588528a73754d600068d08f0edaff58b1f60e`

## 1. Freshly verified repository and visibility facts

- GitHub REST repository metadata, fetched directly with the connected account on 2026-12-30, reports `private=false`, `visibility=public`, `has_pages=false` for `thandanh83-sys/JadeVerse`.
- The user's statement that the repo is private conflicts with the current API response. Do not change visibility or Pages settings; this connected account has `admin=false`.
- The Hugging Face benchmark mirror repositories enumerated in `benchmarks/huggingface/manifest.json` are private, but they are distinct repositories from JadeVerse. Do not conflate their visibility with GitHub JadeVerse.
- GitHub Pages deployment is still unavailable because no Pages site is enabled/configured (`has_pages=false`); the previous deploy failure at `Configure GitHub Pages` is not a reason to make the repository public or to weaken deployment checks.

## 2. Main branch and current Actions snapshot

- Main currently points to `226cfb06bddb06c43cb703794fd51a03f47096c9`, authored/committed by `github-actions[bot]` as an automatic capability/manifest update.
- Only `main` and `gh-pages` branches were returned; no open pull requests were returned.
- On `3f30d1427a9a63ec05686d61cb9a60a4db2bc1c8`: Validate Data run `52646841357` SUCCESS; Browser E2E run `52646841358` SUCCESS; Focused RAG/DataHub run `52646841344` SUCCESS; Auto Update Manifests run `52646841374` SUCCESS; Deploy run `52646841350` FAILURE; Mộc Local Agent run `52646841339` was in progress at pre-work inspection.
- On the generated main SHA `226cfb06bddb06c43cb703794fd51a03f47096c9`: Validate Data run `52646856016` SUCCESS; Focused RAG/DataHub runs `52646888925` and `52646922105` SUCCESS; Live Browser E2E was SKIPPED because Pages is unavailable.
- The latest observed full Local Agent run had completed 31 steps with no failed step and was executing pinned Hugging Face evaluator adapters in isolated temporary SQLite stores. Its final outcome and full Store artifact must be inspected before acceptance.

## 3. Prior failures already corrected on main

- Hugging Face evaluator report contract: the previous blanket DataHub mandatory-on assertion incorrectly included GSM8K, which is the deterministic computation lane. The workflow now checks retrieval adapters for mandatory-on and checks GSM8K separately for `not_applicable_computation_lane` and no production DataHub mutation.
- Date-sensitive map revision token: the workflow now runs `tools/update_manifests.py` after `tools/build_data_map.py` and before strict downstream map/catalogue validation.
- Deployment visibility log: the workflow now reports the actual GitHub event repository visibility instead of a hard-coded `private` label.
- These are already present in current main history; do not re-implement them. The evaluator contract fix and generated revision token fix must be verified on their exact workflow source SHAs.

## 4. Scope for this continuation after this note

1. Inspect the completion/failure and artifacts for full Local Agent run `52646841339`; if a new failure is found, obtain the exact failing step and log before changing code.
2. Inspect all same-SHA run results and the full Store artifact. Keep Pages deploy failure separate from code/test acceptance because Pages is disabled.
3. Audit remaining implementation and test gaps from the current source, focusing on DataHub hydration/provenance, RAG terminal-state behavior, memory contradictions, cross-runtime input contract parity, recovery and benchmark report quality.
4. Fix only reproducible code/workflow defects, with a focused regression test. Do not create parallel architecture or duplicate already implemented supervisor, evaluator, migration, Store or RAG modules.
5. Keep the Store v1.2 ranking equations/weights frozen; DataHub mandatory ON for production retrieval; no external AI inference/API, no model-weight training, no synthetic feedback, no invented sources, no automatic human approvals and no unsupported literary-data edits.
6. Keep Graph-edge review, disputed attribution, independently reviewed 1,000-case benchmark, semantic entailment/contradiction adjudication, real feedback efficacy and independent security review open until actual evidence exists.
7. Write a fresh checkpoint entry before each new application/workflow-code batch, commit only to `main` as `thandanh215-sourse`, and verify exact commit and test evidence after push.

**Status at note creation:** repository/branch/checkpoint and latest workflow state re-read; no application or workflow code changed in this continuation. This note is the first write for this work session.


---

# PRE-IMPLEMENTATION NOTE — BROWSER MEMORY CLEAR AND LEGACY RECOVERY (2026-12-30)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Identity:** `thandanh215-sourse`  
**Current source SHA inspected:** `f000d89faea17824b6c78f65aa4610770f5b4dfd`  
**Files inspected:** `js/ai/memory-engine.js`, `tests/memory-dialogue-literary.test.mjs`

## Reproducible source-level defect

1. `MemoryEngine.clear()` removes only `vandao_memory_v2`, while the legacy migration path still recognizes `vandao_ai_memory`. If both keys coexist (for example, a crash after v2 persistence but before legacy-key deletion), clearing v2 leaves the legacy copy available; the next `getData()` can migrate and restore the supposedly cleared history.
2. `_loadData()` wraps v2 JSON parsing and legacy migration in one outer try/catch. A malformed v2 value returns empty memory immediately, so a still-present legacy backup is never consulted, even though migration deliberately retains that backup when a v2 write fails.
3. Existing tests cover successful migration and preservation when a migration write fails, but do not cover clearing both storage keys or recovery from a corrupt v2 value while a legacy backup remains.

## Narrow implementation plan

- Make `clear()` attempt removal of both v2 and legacy keys and return false if either removal fails.
- Make malformed/invalid v2 data fall through to the existing legacy migration path; preserve the legacy key unless the v2 write succeeds.
- Add regression tests for legacy-key resurrection after clear and recovery from malformed v2 with a valid legacy backup.
- Do not change entity resolution, memory fact semantics, the SQLite schema, Store v1.2, DataHub, literary records or ranking weights. Conversation history remains context only, not evidence or durable facts.

**Status at note creation:** defect and missing regression coverage identified; no application code changed in this batch. This note is the first write for the memory-recovery batch.


# CHECKPOINT ADDENDUM — STORAGE BACKEND CANDIDATE REGISTRY

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`

- Added dependency-free registry `moc/agent/storage_backends.py` for SQLite/FTS5 plus six requested candidates: Lux DB, ZapDB, LanceDB, Qdrant, SQLite-vec and Chroma.
- Added `docs/MOC-STORAGE-BACKEND-REGISTRY.md` documenting the adapter contract, activation policy, data-lane isolation, benchmark gates and Hugging Face research candidates.
- Hugging Face discovery identified multilingual-e5-small/base, BGE-M3 and Transformers.js/ONNX variants as optional local embedding research candidates. No weights were downloaded, no hosted inference was called, and no model was enabled. This preserves the current model-free runtime.
- **Important boundary:** the six storage entries are registry descriptors only; no third-party driver, adapter, dual-write, migration, or retrieval path has been implemented. SQLite/FTS5 remains the only production backend. Store v1.2 ranking and DataHub policy are unchanged.
- No CI or runtime test result is claimed for this documentation/registry-only change. Adapter implementation requires API/version/license review and contract/parity/failure-recovery tests before activation.

# CHECKPOINT — FULL-CAPABILITY DIAGNOSIS AND REPAIR BATCH (2026-12-31)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Baseline inspected:** `88cdab92686763c79d94b91f429547f148c8c9e8`  
**Policy:** diagnosis before repair; no feature expansion; no fabricated benchmark labels.

## Verified before this repair batch

- `Validate Data` run `52965183456` and `Focused RAG and DataHub validation` run `52965226811` succeeded on the baseline SHA.
- Browser E2E run `52964930611` succeeded on code-equivalent commit `2af446d`: HTTP 200, zero page errors, zero console errors, zero accessibility violations; 29 accessibility passes and 2 incomplete checks.
- Mộc repository reflection showed 800/800 tracked components indexed/reflected, zero unreadable files, 1,279 graph nodes, 8,222 edges and zero dangling edges. The graph also surfaced 97 unresolved data-reference nodes; these remain an audit queue, not verified references.
- Full Local Agent runs `52964930690` and `52965126232` were still in progress at the Hugging Face benchmark step after 31 successful steps. Neither had produced a final benchmark report or deployable SQLite Store artifact at inspection time.
- The independent 1,000-case benchmark remains `planned_not_populated`; do not synthesize cases, labels or reviewer attestations.
- Live Pages E2E was skipped because its deployment prerequisite was not met. It is not a browser-runtime pass.

## Repairs in this batch

- Bounded Hugging Face query/evaluation samples use the streaming API with a fixed seed and bounded shuffle buffer. Full corpus and qrels remain exhaustive where retrieval evaluation requires them.
- MemoryBench uses a deterministic, balanced sample from each of its ten LOCOMO configurations instead of loading every test row before truncation.
- The benchmark runner writes atomic progress reports before and after each adapter and flushes per-adapter progress to CI logs. A timed-out run can retain its most recent completed benchmark checkpoint.
- Mộc Local Agent CI now has a 120-minute job ceiling, a 75-minute benchmark-step ceiling, and runs all discovered Python `test_*.py` suites and JavaScript `*.test.mjs` / `*.test.js` suites. Browser smoke remains a separate Playwright journey.

## Acceptance still open

1. Inspect the same-SHA full Local Agent result, per-adapter report, paired DataHub ablation and deployable SQLite Store artifact.
2. Inspect failures from the expanded Python and JavaScript suites and repair only reproducible causes.
3. Classify the 97 unresolved graph references by source and relationship; do not promote them to verified edges automatically.
4. Keep the independent human-reviewed 1,000-case benchmark open until real source-backed labels and reviewer attestations exist.
5. Keep live Pages E2E open until the repository owner enables/configures Pages and the exact deployed SHA is verified.
6. Preserve Store v1.2, DataHub mandatory ON, source provenance, rights policy and the no-external-AI/no-weight-training boundary.

**No acceptance score is claimed by this checkpoint.**

## Follow-up correction — full JavaScript test discovery (2026-12-31)

- Mộc Local Agent run `52969839965` failed at the new complete JavaScript test step before any unit test ran. The failure was shell syntax from an over-escaped grouped `find` expression; all later steps were skipped, so no Python, benchmark or Store result is implied.
- Corrected discovery to collect `*.test.mjs` and `*.test.js` with two separate null-delimited `find` commands, then pass the combined array to Node's test runner. This avoids shell grouping escapes and preserves filenames safely.
- The failure was in the workflow command introduced in this repair batch, not evidence of a Mộc runtime regression. The corrected workflow must rerun on a new exact `main` SHA before any full-suite conclusion.
- Data validation, focused RAG/DataHub and browser E2E statuses are tracked separately; the Pages deploy failure remains an account/site configuration gate.

# CHECKPOINT UPDATE — NATIVE RUNTIME, FULL TEST DISCOVERY AND PWA REPAIRS (2026-12-31)

**Current repair baseline before this update:** `7d076cb22e03a6bc05a0fb0949d84fcdef22b6ac`  
**Repair commits on main:** `ab7880c`, `19acf9c`, `1303e9a`, `ebd8ea7`, `83e16c8`.

## Verified diagnostics

- The first expanded JavaScript run executed 1,053 tests: 1,035 passed, 18 failed. The failures comprised real runtime-boundary defects and outdated test expectations; no failed test file was excluded.
- The findings were grouped into stale Service Worker version assertions, native evidence/right-to-export assumptions, disputed attribution hidden by collection classification, oversized input escaping as an exception, a stale capability-count assertion, contradictory runtime documentation, a Pages validation-trigger mismatch, and calculator identifier error classification.
- The first CI discovery command itself had a shell-escaping defect; it was corrected separately. That first attempt never ran product tests and is not counted as a product regression.
- Data validation and Native Runtime validation have passed on recent commits, but each later code change still requires a full same-SHA suite run.
- Live Pages E2E remains skipped because Pages is not enabled/configured by a repository administrator.

## Code repairs on main

1. HF query samples use deterministic streaming with a bounded shuffle buffer; full corpus/qrels remain exhaustive. MemoryBench samples evenly across its ten configs. The runner writes atomic per-adapter progress reports. Job and benchmark timeouts are bounded.
2. CI discovers all checked-in JavaScript tests and Python `test_*.py` suites; it now triggers on any `tests/**` change.
3. Disputed authorship is surfaced before collection labels. Traditional attribution, attribution notes and source references remain metadata, not quotable source text.
4. Native parse/analyze APIs return structured rejection for inputs over 5,000 Unicode code points.
5. Calculator variable validation blocks dangerous runtime names and distinguishes unknown identifiers from malformed expressions.
6. Service Worker cache version and page registration URL are synchronized at `0.0.16`.
7. Pages deployment is gated on a successful completed Native Runtime validation and checks out the exact validated SHA.
8. Runtime documentation now describes the canonical model-free request path; OM-0 remains isolated research/compatibility code, not production inference.

## Test contract adjustments

- Fixtures requiring full text explicitly set an exportable rights status. Unknown/restricted text remains fail-closed.
- Citation IDs are asserted in metadata/evidence IDs, not injected into user-facing answer prose.
- Disputed attribution is asserted through provenance metadata, not exported as source quotation.
- Test changes preserve the underlying rights, evidence and attribution safeguards.

## Acceptance gates still open

1. Re-run complete Python and JavaScript suites on latest main and inspect every remaining failure.
2. Complete the full Local Agent path: real HF benchmark adapters, paired DataHub ablation, Nguyễn Trãi retrieval smoke, SQLite Store integrity and uploaded deployable artifact.
3. Inspect live benchmark outputs and progress checkpoints; partial report or timeout is not a pass.
4. Review 97 unresolved graph-reference entries by source/relationship; do not auto-verify category conflicts or non-verified authorship.
5. The independent 1,000-case human-reviewed retrieval benchmark remains unpopulated; do not fabricate cases, labels or reviewer attestations.
6. Live Pages verification requires administrator-side Pages enablement, deployment and exact-SHA browser verification.
7. Cross-runtime ranking parity and independent security review remain uncertified.

**This checkpoint records repairs and evidence; it does not claim whole-repository acceptance.**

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
