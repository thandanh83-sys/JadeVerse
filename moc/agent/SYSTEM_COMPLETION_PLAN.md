# Latest implementation — dedicated benchmark evaluator coverage (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`

- Added and pinned three dedicated evaluation adapters: RAGTruth response-grounding/abstention diagnostic, MemoryBench LOCOMO evidence-turn retrieval, and IFStruct JSON/YAML schema and presentation validation.
- Active evaluator inventory: **11 supported / 0 deferred / 0 not applicable**. The evaluator contracts and dataset revisions are documented in `benchmarks/huggingface/manifest.json` and `benchmarks/huggingface/README.md`.
- RAGTruth uses public binary response-level labels plus lexical overlap as a proxy; it does not claim semantic entailment or span-level F1.
- MemoryBench measures LOCOMO evidence-turn retrieval through `remember_turn()` and `unified_search()`; it is not the full continual-learning suite.
- IFStruct measures structural output compliance only; it does not establish general text-generation capability.
- The runner uses temporary SQLite and DataHub mandatory ON. No production literary data or persistent personal memory is modified; no model training or external AI inference is used.
- CI runs were triggered after the changes. Their final status and live evaluator metrics remain pending; no new benchmark pass is claimed until the report artifact is inspected.

---

# Latest Actions poll — benchmark and live-browser rerun (2026-12-28)

**Latest direct documentation commit:** `7db8379e0dbc835322621999a7fce64a6288b197`  
**Latest generated repository-map commit:** `75b3ed309e3a8d5948d3a8f639f693acd053c939`  
**Repository-map blob:** `fb56740c28a3f77e5a356928daeb2598eda7aa25` — 793 files, 110 dirs, 2,311 references, 0 unresolved.

- Private HF mirror metadata is pinned: one private index plus 11 private datasets. Default CI still reads pinned public upstream revisions.
- Mộc Local Agent #1153 (`52306531108`) and #1159 (`52307700168`) are both IN_PROGRESS at the live Hugging Face runner step; each has 30 preceding steps completed, including adapter tests and dataset-reader installation; no failures were observed.
- Mộc #1161 (`52308308251`) is IN_PROGRESS at the Python Local Agent test step (9 earlier steps completed).
- Validate Data #6400 (`52308308178`), Focused RAG/DataHub #4292 (`52308308396`) and Deploy Pages #5600 (`52308308291`) are IN_PROGRESS. Earlier follow-up runs Validate Data #6395, Focused RAG/DataHub #4285 and Deploy Pages #5598 completed SUCCESS.
- Browser E2E #1795 and Live Browser E2E #787 are pending. Browser E2E #1793 had already completed SUCCESS (16/16).
- Live Browser E2E #785's first Chromium journey failed after exact Pages core-file hashes matched, due a 15-second timeout waiting for the first encyclopedia card. Artifact `18055835686`. A job rerun is IN_PROGRESS at the Pages-source verification stage; its final outcome is still unknown. Earlier Live Browser E2E #781 completed SUCCESS on the functional integration SHA.
- Auto Update Manifests #4347 (`52308308366`) is pending for the newest direct documentation commit; the latest verified map is #75b3 until a newer generated map is confirmed.

The HF report is still pending; no per-adapter score is recorded. Keep the rerun failure visible until a rerun completes successfully, and keep every human-review acceptance gate open.

---

# Latest reconciliation — private HF mirrors and final CI follow-up (2026-12-28)

**Latest direct checkpoint commit:** `45c09a25628d2fa6cd4b3e6cb176574bf027059e`  
**Latest generated map verified:** `c73f2191864115de5fd7771d82d418667fcec5a7` (map blob `6f9b3f4986e44b6db94d176afc2765081b854500`)  
**Functional benchmark implementation:** `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`

- The private Hugging Face archive index and all 11 `dhains/moc-bench-*` dataset mirrors were checked using Hugging Face metadata. All 12 repositories are `private`; their commit revisions and license labels are now pinned in `benchmarks/huggingface/manifest.json` (manifest commit `5afe63b1b846af25bde5e9c4caceb55b88fdc716`). The README clarifies that CI loads the separately pinned public upstreams, not private mirrors.
- Auto Update Manifests #4344 succeeded and produced map commit `c73f219...`. Auto Update #4345 (`52308187544`) is IN_PROGRESS after the latest checkpoint write; its resulting map commit remains pending.
- Mộc Local Agent #1153 (`52306531108`) remains IN_PROGRESS at the live Hugging Face dataset benchmark step; 30 preceding steps passed, including six adapter tests and dependency installation. Mộc #1159 (`52307700168`) is IN_PROGRESS at the existing retrieval baseline; 27 preceding steps passed, including data ingest, provenance, graph and source audits.
- Validate Data #6395 and Focused RAG/DataHub #4285 succeeded (15/15 and 9/9). Browser E2E #1793 succeeded (16/16). Pages Deploy #5598 succeeded (9/9).
- Live Browser E2E #785 first failed after the exact deployed `index.html`, `js/main.js` and `sw.js` hashes matched, because Chromium timed out waiting for `#encyclopedia-container summary.ency-card-summary`. Artifact ID: `18055835686`. A rerun of that failed job has started; at the last poll it was re-verifying Pages source, with no rerun conclusion yet.

No score is inferred for the live HF benchmark until a report artifact exists. The failed Live Browser journey is not marked green; the rerun is tracked separately. All human-review and semantic acceptance gates remain unchanged.

---

# Latest CI poll — 2026-12-28 (main Hugging Face benchmark run)

**Code SHA under test:** `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`  
**Generated repository-map SHA last verified:** `6bde3d817231e10928f8fdf388640b615da651b3`  
**Latest user checkpoint commit:** `9045f9e468fac5669d2d6ac3922d00d2436ede97`

- Mộc Local Agent run #1153 (`52306531108`): **IN_PROGRESS**, with 30 steps completed and no failed steps. The active step is the live pinned Hugging Face retrieval runner. The pre-benchmark retrieval baseline, six adapter unit tests and `datasets` installation all passed.
- Browser E2E #1789 (`52306531149`): **SUCCESS**, 16/16 steps.
- Live Browser E2E #781 (`52306531208`): **SUCCESS**, 12/12 steps, including verification of the deployed Pages source.
- Validate Data #6388 (`52306531145`): **SUCCESS**, 15/15 steps.
- Focused RAG/DataHub #4274 (`52306531232`): **SUCCESS**, 9/9 steps.
- Pages Deploy #5594 (`52306531139`): **SUCCESS**, 9/9 steps.
- Auto Update Manifests #4340 (`52307325131`): **IN_PROGRESS** after the latest checkpoint update; its resulting map commit must be recorded when available.

No Hugging Face retrieval metrics are available until the active runner step finishes and the report is inspected. The current 100-query-per-adapter CI run is diagnostic, not independent 1,000-case acceptance. The PR #23 path remains closed/not merged; all integration files are on `main`.

---

# Latest execution addendum — direct-main Hugging Face retrieval suite (2026-12-28)

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Functional integration SHA:** `30974760488ddd8d629b52eb6c2f6f6e6219f9bf`  
**Generated repository-map SHA:** `e8cd1277aee7fee4a166a85ead2299dccf614045`  
**Checkpoint commit:** `02a52a0eb3d25a548c733fdc9cd9121ab6cef098`

## Implementation

- Added `tools/run_moc_hf_benchmarks.py`, `tests/test_moc_hf_benchmark_runner.py`, `benchmarks/huggingface/README.md`, and `benchmarks/huggingface/manifest.json` directly to `main`.
- Updated `.github/workflows/moc-local-agent.yml` to test the adapters, install the optional Hugging Face `datasets` reader, and run four pinned retrieval adapters.
- The runner delegates to the existing `MocLocalAgent.unified_search()` and `evaluate_retrieval()`; no second retrieval engine, ranking formula or scorer was introduced.
- Evaluation is isolated in temporary SQLite stores, DataHub stays mandatory ON, raw benchmark data is not written to production `data/` or persistent Mộc memory, and no model training or external AI inference is used.
- Default diagnostic sample is up to 100 queries per adapter. FastViLR uses its full test corpus and qrels with a bounded query sample.
- The pinned upstream revisions, licenses, split labels and schemas were checked against Hugging Face metadata. Source datasets:
  - ViFactCheck: `tranthaihoa/vifactcheck`, MIT, `default/test`, revision `2df623632299a3459ad95feeff9ac67d7205a42a`.
  - FastViLR: `noname002/taidng-UIT-ViQuAD2.0`, Apache-2.0, `corpus/test`, `queries/test`, `qrels/test`, revision `a1111c64264d2561fbd67293ad6db9d6f335c10a`.
  - RAGBench HotpotQA: `galileo-ai/ragbench`, CC-BY-4.0, `hotpotqa/test`, revision `97808f3e5fd16ede40bbff6c2949af8139b2eb7b`.
  - HotpotQA: `hotpotqa/hotpot_qa`, CC-BY-SA-4.0, `distractor/validation`, revision `1908d6afbbead072334abe2965f91bd2709910ab`.
- RAGTruth, MemoryBench, SciFact, GSM8K, MMLU-Pro and IFStruct remain deferred because their generation, temporal-memory, qrels or structured-output evaluation contracts are not interchangeable with this retrieval evaluator.

## Main-branch verification at checkpoint time

- Validate Data run #6388 (`52306531145`): SUCCESS.
- Focused RAG/DataHub run #4274 (`52306531232`): SUCCESS.
- Deploy to GitHub Pages run #5594 (`52306531139`): SUCCESS.
- Auto Update Manifests run #4336 (`52306531209`): SUCCESS; generated main HEAD `e8cd127...`.
- Mộc Local Agent run #1153 (`52306531108`): IN_PROGRESS at `Measure labelled retrieval benchmark`; 27 previous steps completed and no failures observed. The Hugging Face adapter tests and actual dataset evaluation were later steps and therefore not yet verified at this checkpoint.
- Browser E2E #1789 (`52306531149`): IN_PROGRESS at browser dependency installation; earlier input/RAG and Service Worker steps passed.
- Live Browser E2E #781 (`52306531208`): IN_PROGRESS at real Chromium journeys; exact deployed Pages source verification passed.
- The old PR #23 run is historical only. PR #23 has been closed, not merged; the user's request was implemented directly on `main`.

No Hugging Face benchmark score is reported until the main-branch runner produces and the report is inspected. The capped sample is diagnostic only and does not replace the independently human-reviewed 1,000-case acceptance benchmark.

## Acceptance gates preserved

All existing gates remain open unless supported by new evidence: 1,016 unverified Graph edges, six disputed source-attribution markers, the independently reviewed 1,000-case benchmark, semantic claim entailment and contradiction handling, real feedback efficacy, cross-runtime parity/recovery and independent security review. Store v1.2 remains frozen; unverified graph edges and disputed attributions are not promoted.

---

## Verified implementation update — 2026-12-28, source inventory reconciliation and durable HMAC option

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Functional implementation commit:** `ebc678f8710a7cf20d6c60f0cf11b4eee9673f3f`  
**Generated-manifest main HEAD:** `0fff925df73f960a9da61d21067252ea866461ab`

### Implemented in this update

- Added a read-only source-inventory audit to `tools/audit_moc_data_integrity.py`. It replays the supported ingestion identity rules, compares source path/ID pairs with SQLite provenance, reports missing and stale identities and parse failures, and never repairs, deletes or approves literary records.
- Added CI execution and retained `moc-source-inventory-report.json` as an artifact.
- Corrected a false-positive rule: collection references attached to selected poems are not counted as separately ingested source records unless the ingestion path actually creates such a record.
- Added regression tests for missing source records, stale store identities, internal manifest exclusions, malformed JSON, and selected-poem collection identity replay.
- Added optional stable HMAC-key loading through `MOC_ATTESTATION_KEY_HEX`. A configured key must be valid hexadecimal representing at least 32 bytes; malformed or empty configured values fail closed.
- When a stable key is configured and the Local Agent uses a file-backed SQLite database, one-use nonce markers are persisted in a dedicated SQLite table. `BEGIN IMMEDIATE` plus a unique nonce key prevents concurrent processes sharing the same key and database from accepting the same nonce twice.
- Preserved the previous ephemeral-key/in-memory nonce behavior when no environment key is configured. No key material is stored in the repository or browser.
- Documented the configuration and limitations in `moc/agent/README.md`.

### Verification on the functional source commit

Mộc Local Agent run [#52289553067](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52289553067) completed **SUCCESS, 35/35 steps**, on `ebc678f`. The run included 625 Python Local Agent tests, 9 defensive-skill tests, 9 data/catalogue validator tests, JavaScript input/memory/RAG regression suites, architecture audit, full ingestion, Graph, feedback, source-conflict, retrieval and paired DataHub checks.

The new read-only source-inventory report returned:
- 301 supported source files scanned; 62 internal/manifest files skipped.
- 944 expected source identities and 944 stored source identities.
- 0 missing identities, 0 stale identities and 0 parse errors.
- Read-only policy; no literary records were modified.

The existing source integrity audit on the same corpus checked 944 records across 298 source files with 0 errors. The typed Graph audit remains 1,167 nodes, 31,591 edges, 944/944 record-node coverage and 0 structural violations; 1,016 edges remain unverified and require human review.

Focused RAG/DataHub, Browser E2E, Live Browser E2E, Data validation, Pages deployment and manifest update also completed successfully on the functional source commit. The current main HEAD `0fff925` is a generated repository-manifest refresh after that source commit.

### Acceptance gates that remain OPEN

- The 1,016 unverified Graph edges still require source-backed human decisions.
- The independent human-reviewed 1,000-case benchmark remains unpopulated; diagnostic fixtures are not independent ground truth.
- Six disputed source-attribution markers still require accountable review.
- Feedback Store has no real feedback events/targets; feedback-driven ranking improvement is not measurable.
- Semantic entailment and cross-source contradiction handling remain unproven by structural integrity or HMAC.
- HMAC now has an optional stable-key/shared-SQLite mode, but automated key rotation and OS-keystore integration are not implemented or independently reviewed. Ephemeral mode remains the default without configuration.
- Independent security review remains pending; the architecture audit still reports 128 high-complexity Python functions for staged maintainability work.
- The hosted static website still cannot silently launch a Python process on a visitor's device.

**Acceptance status:** the new automated implementation and CI checks passed on the cited functional source commit. Human-review, independent benchmark and external security gates remain OPEN. No graph edge, attribution, feedback label or benchmark case was auto-approved or fabricated.

---

## Verified engineering checkpoint — 2026-12-28, attestation replay hardening

**Branch:** `main`  
**Main HEAD before this checkpoint:** `d631660504ad5652e8f6de19d466af01795ebe7e`  
**Security implementation commits:** [`26e1580`](https://github.com/thandanh83-sys/JadeVerse/commit/26e15808c902ceb0db1a38ac4eebd1f1275e30dc), [`213cc02`](https://github.com/thandanh83-sys/JadeVerse/commit/213cc022b135caf337aa1c8dff166876c41093a7)  
**Regression-test commits:** [`6b58d32`](https://github.com/thandanh83-sys/JadeVerse/commit/6b58d32620fd357f32921751dbf3a78584b47d38), [`412c2d5`](https://github.com/thandanh83-sys/JadeVerse/commit/412c2d513f28287aa814e3331ec43040682d1532), [`d631660`](https://github.com/thandanh83-sys/JadeVerse/commit/d631660504ad5652e8f6de19d466af01795ebe7e)

### Implemented
- Bound the HMAC replay cache to the attestation lifetime using a min-heap; expired nonce markers are pruned during verification instead of accumulating for the full process lifetime.
- Reject an explicitly empty/short or non-bytes HMAC key. Generate an ephemeral key only when the constructor receives `None`; validate that TTL is a positive integer and reject booleans/floats.
- Serialize replay verification with a lock so concurrent verification of the same nonce can only accept one request.
- Check that the attestation's embedded request ID and nonce prefix agree with the signed request context.
- Added regression coverage for nonce expiry, invalid key/TTL, metadata mismatch and concurrent replay. A first run exposed a missing test-only `ThreadPoolExecutor` import; the import correction is commit `d631660`. Revalidation on the corrected head is pending at the time of this checkpoint.

### Existing verified repository/data baseline
- Mộc Local Agent run [`#52234206990`](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52234206990) passed on implementation commit `75e8a79`; Browser E2E, Live Browser E2E, Focused RAG/DataHub, data validation, Pages deployment and manifest update also passed for that source sequence.
- On that run, data integrity was clean: 944 source records checked across 298 files, 0 errors; catalogue validation reported 94 works, 82 authors, 24 genres and 18 theory volumes, with 0 errors/warnings.
- Typed Graph audit: 1,167 nodes, 31,591 edges, 944/944 record-node coverage, 0 structural violations. **1,016 relationship edges remain unverified** and are excluded from verified factual traversal pending a real reviewer ledger.
- Diagnostic retrieval fixtures (8 and 40 cases) reported MRR 1.0 and top-1 hit rate 1.0. Paired DataHub ablation on the 40-case fixture showed MRR/top-1 1.0 with DataHub enabled versus 0.96875 disabled. These are diagnostic fixtures, not an independently reviewed acceptance benchmark.
- Feedback audit reported 0 real events/targets; six source-attribution conflict markers remain `unresolved_requires_review`.

### Acceptance gates still OPEN
- The independent, human-reviewed 1,000-case retrieval benchmark remains unpopulated. Diagnostic fixtures must not be relabelled as independent ground truth.
- The 1,016 unverified Graph edges and six disputed-attribution markers require source-backed human decisions; no automated promotion or author selection is allowed.
- Semantic entailment and cross-source contradiction handling are not proven by structural provenance checks or HMAC.
- Feedback-driven ranking efficacy is not measurable until real feedback events exist.
- HMAC remains process-local and ephemeral by default. Durable, cross-runtime key provisioning/rotation requires an explicit threat model and secure key-management design; do not place signing secrets in browser code or repository files.
- Independent security review remains pending. The repository architecture audit also identifies 128 high-complexity Python functions for staged, test-backed maintainability work.
- The GitHub Pages frontend cannot silently start a local Python process on a visitor's machine; the local bridge remains an explicit optional process with a user-launched supervisor.

**Acceptance status:** the above code changes are committed to `main`; the full Mộc CI run after the test-import correction has not yet been confirmed. No human-review gate is marked complete by automation.

---

## Verified update — 2026-12-28, Firecrawl-backed hardening and current main

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Main HEAD before this update:** `54f145fda69bc8a12930d52df7c4aac05ee1286d`  
**Last fully tested implementation commit:** `ae68b1cab6af5e64b108b09ccd0aebb49d799e3f`

### Firecrawl research and implementation decision

- Python's official `subprocess` documentation supports argument-vector process launch and warns about the security implications of `shell=True`: https://docs.python.org/3/library/subprocess.html
- FastAPI's official testing guide documents HTTPX-backed TestClient coverage for endpoint behavior: https://fastapi.tiangolo.com/tutorial/testing/
- OWASP's RAG Security Cheat Sheet prioritizes source provenance/integrity, fail-closed behavior, context isolation, output validation and pipeline observability: https://cheatsheetseries.owasp.org/cheatsheets/RAG_Security_Cheat_Sheet.html
- OWASP's Prompt Injection guidance calls for least privilege and clear separation of external/untrusted content: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- Review of the existing supervisor found that Python's default `urlopen` redirect handler could follow a redirect returned by a local health endpoint. The readiness probe now uses an explicit no-redirect opener and disables environment proxy routing, so the health check remains a direct loopback request. Added an integration test proving a redirect target is not requested, plus a positive READY-schema test.
- No third-party AI inference, model-weight training, external retrieval in Mộc runtime, or ranking-weight change is introduced. Firecrawl is used only as development research evidence.

### Verified prior implementation and CI

- Commit `ae68b1c` added the optional loopback supervisor, bounded restart/backoff, health-based recovery, CLI/PowerShell integration and lifecycle tests.
- Mộc Local Agent run [#52232710994](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710994) completed **SUCCESS** on `ae68b1c`; all 33 job steps passed, including Python Mộc tests, security/defensive tests, architecture audit, full data ingestion, graph audit/export, feedback/source-conflict audits, retrieval benchmark, paired DataHub ablation and unified-retrieval smoke test.
- Browser E2E [#52232710797](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710797), Live Browser E2E [#52232710840](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710840), Focused RAG/DataHub [#52232710841](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710841), Data validation [#52232710881](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710881) and Pages deployment [#52232710870](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232710870) completed **SUCCESS** on the same implementation commit.
- Main HEAD `54f145fda69bc8a12930d52df7c4aac05ee1286d` is a generated-manifest refresh after `ae68b1c`; Focused RAG/DataHub [#52232799284](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232799284), Data validation [#52232763014](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232763014) and Pages deployment [#52232762644](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52232762644) also completed **SUCCESS** on that HEAD.

### Acceptance gates that remain genuinely open

- 1,016 literary Graph edges still have no human decision ledger; they remain unverified and must not be auto-promoted.
- The independent 1,000-case relevance benchmark is absent. Diagnostic fixtures are not independent ground truth and must not be relabelled as such.
- Semantic entailment, source contradictions and disputed attributions require accountable source-based human adjudication.
- Feedback audit is structurally clean but has zero real feedback events/targets; no measured feedback-driven ranking improvement is claimed.
- Independent security review and durable cross-runtime HMAC key provisioning/rotation remain open. An in-process ephemeral HMAC key is not durable identity or cross-runtime trust.
- The website does not automatically start a local Python process; the supervisor remains an explicit local launch option. A static hosted website cannot silently start a process on a visitor's machine.

**Acceptance status:** automated implementation and CI are green for the cited commits. Full semantic/data/security acceptance remains OPEN until the independent human evidence above exists. Do not fabricate reviews, benchmark labels, feedback or source claims.

---

# Mộc — System Completion Plan

## Verified update — 2026-12-28, independent benchmark-review gate and full CI

**Current main HEAD:** `9d3b641dac8044400f38c2dee95d4f8229a70dcb`  
**Latest fully tested source/documentation commit:** `b91c21cb5cd02232591532184d0c53f375113909`  
**Benchmark review-gate implementation:** `d8e774316fd481117be4c8471513ba1f44d53495`

### Changes in this update

- The previous benchmark critic could write `review_status=moc_approved` and a reviewer timestamp after deterministic schema/provenance checks. This could be mistaken for relevance ground truth even though the documentation said self-review was not independent.
- Commit `d8e7743` separates Mộc's technical preflight from human approval. `tools/review_moc_benchmark.py` now writes only `moc_preflight`; it never approves a case.
- The default `tools/validate_moc_benchmark.py` gate requires source/path/excerpt checks, a successful content-bound preflight, and a separate `human_review` declaration with five explicit checks, reviewer, timezone-aware timestamp, rationale and a matching SHA-256 attestation. A changed query or label invalidates the attestation.
- The digest detects changes to the reviewed payload; it does **not** authenticate a person's identity. Human review still requires an actual independent review process.
- The manifest is now version 1.2.0. The workflow explicitly refuses to fabricate cases and only runs strict acceptance when the 1,000-case JSONL exists.

### Full same-source CI evidence

Mộc Local Agent [run #52231543826](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543826) completed **SUCCESS** on source/documentation SHA `b91c21cb5cd02232591532184d0c53f375113909`, which is a child of the benchmark-gate implementation commit. The completed job includes:

- 591 Python Mộc tests; 9 defensive-skill tests; 9 data/catalogue validator tests.
- JavaScript input, memory and RAG regression suites; Python tool syntax and architecture audit.
- Full repository body reflection: 785/785 tracked files accounted for, with 0 dangling body-graph edges in the reflection report. This is structural coverage, not proof of semantic understanding.
- Full literary ingestion: 363 data files found, 314 read, 49 empty placeholders skipped; 944 records read, 944 stored and 944 with verified ID/path identity.
- Catalogue/data validation, Graph structural audit and export of the unverified-edge queue; feedback and source-conflict audits.
- The 8-case and 40-case diagnostic retrieval runs, paired DataHub ablation and the Nguyễn Trãi unified-retrieval smoke test.

Other same-source workflows on `b91c21c` also passed: Browser E2E [#52231543792](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543792), Live Browser E2E [#52231543772](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543772), Focused RAG/DataHub [#52231549675](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231549675), Pages deployment [#52231543728](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543728), Data validation [#52231543697](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543697) and manifest update [#52231543713](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543713).

The current generated-manifest HEAD `9d3b641` has subsequent Focused RAG/DataHub runs [#52231597263](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231597263) and [#52231633377](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231633377), Data validation [#52231586110](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231586110) and Pages build/deployment [#52231581387](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231581387); all completed SUCCESS. The generated HEAD changes the repository file map, not the runtime source.

Artifacts from the full Mộc run: [retrieval and benchmark reports](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543826/artifacts/18022914624) and [repository reflection summary](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52231543826/artifacts/18023443875).

### Findings that remain open

- Literary Graph: 1,167 nodes, 31,591 edges, 944/944 record-node coverage and 0 structural violations. **1,016 edges remain unverified** and the exported queue has no human decision ledger. Their existence or graph weight is not evidence of the relationship.
- Benchmark: The dedicated 1,000-case JSONL benchmark file is absent. CI explicitly reported that the 1,000-case benchmark is not populated. The 8-case and 40-case fixtures are diagnostic regression seeds only, not independent human ground truth.
- Feedback: 0 audit entries, 0 record targets and 0 orphan targets. This is a clean store, not a real feedback-learning cycle or measured ranking gain.
- Semantic entailment, cross-source contradiction and disputed-attribution decisions still require independent case review. Structural pointers, source hashes and HMAC integrity do not establish semantic truth.
- The local HTTP bridge is still an optional separate process. There is no always-on lifecycle supervisor with health-driven restart/rotation; website startup does not automatically start the Python agent.
- Independent security review and durable cross-runtime HMAC key management/rotation remain open.

### Preserved constraints

Store v1.2 and ranking weights remain frozen; DataHub remains mandatory ON for normal retrieval; internal repository files and literary evidence remain separate; no unverified Graph edge, disputed attribution, missing poem text, source excerpt or benchmark label is auto-approved or fabricated. No model training or third-party AI inference API is introduced.

**Acceptance status:** implementation and automated regression gates on the tested source SHA passed. Final system acceptance remains OPEN until the 1,016 Graph decisions, the 1,000 independently reviewed benchmark cases, semantic adjudication and real feedback evidence are completed by accountable reviewers.

---



## Verified update — 2026-12-28, current main and CI

**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Main HEAD before this checkpoint:** `d5b96bf82a0d49facec6eb02a6d84b3bb81fe5dc`  
**Latest functional source parent:** `2e845f66b70ffa2d6823e7463539c9ff746938ba`

### Current source and workflow evidence

- The main HEAD commit above is an automated repository-map refresh. Its only changed file is `docs/repository-file-map.json` (2 additions, 2 deletions); it does not change runtime source code. The functional source parent is therefore the code snapshot exercised by the latest full Mộc Local Agent run.
- Mộc Local Agent [run #52230591894](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230591894): **SUCCESS** on source SHA `2e845f66b70ffa2d6823e7463539c9ff746938ba`. Its job completed the JavaScript input/memory/RAG regression set, Python Local Agent suite, defensive-skill tests, architecture audit, full repository-body synchronization/reflection, ingestion and data-integrity audits, catalogue validation, graph audit and unverified-edge export, feedback/source-conflict audits, internal repository indexing, retrieval benchmark, paired DataHub ablation and unified-retrieval smoke test.
- Focused RAG/DataHub [run #52230686856](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230686856): **SUCCESS** on main HEAD `d5b96bf82a0d49facec6eb02a6d84b3bb81fe5dc`.
- Data validation [run #52230645670](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230645670): **SUCCESS** on the same main HEAD.
- GitHub Pages build/deployment [run #52230645464](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230645464): **SUCCESS** on the same main HEAD.
- Browser E2E [run #52230591704](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230591704) and Live Browser E2E [run #52230591784](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230591784): **SUCCESS** on source SHA `2e845f66b70ffa2d6823e7463539c9ff746938ba`.
- Full-run artifacts are available: [retrieval/benchmark reports](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230591894/artifacts/18023632780) and [repository reflection summary](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52230591894/artifacts/18022569413).

### Acceptance status — still open where human evidence is required

- The graph review protocol still records **1,016 unverified edges** and no human decision ledger. The successful audit/export does not verify those edges.
- The **1,000-case independently reviewed benchmark is not populated/approved**. The workflow's conditional “when populated” validation can succeed without establishing that 1,000 human-reviewed cases ran. The existing 40-case fixture remains diagnostic, not independent ground truth.
- Structural evidence/claim validation and source pointers do not establish semantic entailment. Cross-source contradiction and disputed-attribution decisions still require independent adjudication.
- A successful feedback-store audit is not evidence of a live learning cycle; the prior audit baseline had no real feedback events/targets. No ranking improvement from user feedback is claimed.
- The latest full Mộc Local Agent run is on the functional parent SHA, while focused RAG/DataHub, data validation and Pages deployment are on the generated-map main HEAD. The source code is unchanged between those SHAs, but the strict final same-SHA acceptance gate remains open until the complete acceptance set is observed on one exact HEAD.
- Independent security assessment and durable cross-runtime HMAC key management/rotation remain outside the current automated acceptance evidence.

### Decisions preserved

- Store v1.2-FINAL-MASTER and all ranking weights/formulas remain frozen.
- DataHub remains mandatory ON in normal retrieval; OFF is limited to paired CI ablation.
- Literary evidence, internal repository files and conversation history remain separate lanes.
- No OM-0 checkpoint/model inference is enabled in the canonical Mộc runtime. No model training or third-party AI inference API is introduced.
- No unverified Graph edge, disputed attribution, missing poem text, benchmark label or source excerpt is auto-approved or fabricated.

This checkpoint refreshes the execution record; it does **not** waive any open human-review or final-acceptance gate.

---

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
- Current `main` HEAD at this refresh: `dece5abdae0a230e58fce30ff0740e1ceeba3a79` (automated manifest update).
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

### Main and verified source snapshot

- Current main documentation HEAD at refresh: `4a97f7b2ac48161114b88699a43b06df94211176`.
- Latest fully green implementation/CI source SHA: `96cc549fc655d4834668e0fc8013f883cb142c02`.
- Mộc Local Agent [51969542772](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542772): SUCCESS; JavaScript 88/88, Python Mộc 224, defensive skills 9, data-validator 9.
- Same-source-SHA acceptance: Browser E2E [51969542746](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542746), Live Browser [51969542749](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542749), Focused RAG/DataHub [51969542793](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542793), Pages deploy [51969542750](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542750), and manifest update [51969542727](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542727) all SUCCESS.
- Graph/benchmark human-review procedure: `moc/agent/REVIEW_PROTOCOL.md`, commit `13a3305fc6d02c639b0ad8f7706e68458316d297`. Full Mộc/Browser/Live runs on this doc commit were still in progress at the time of refresh; Focused RAG/DataHub and Pages deploy had passed. The final same-SHA gate remains open until these finish.

### Newly implemented and regression-tested

1. **Input contract:** JavaScript accepts canonical snake_case and legacy camelCase options, normalizes exclusions/context entities before InputUnderstanding, and covers null/malformed options.
2. **Unified CI:** the Mộc workflow runs Agentic RAG, Memory/Dialogue, semantic input matrix, language adaptation and ledger/cancellation JS suites alongside Python Mộc tests, defensive skills, catalogue validators, ingestion and audits. Path triggers fan changes into Browser E2E, Live Browser E2E, RAG/DataHub and Pages.
3. **Transactional ingestion:** a directory ingest runs under SQLite savepoint and rolls back all writes from that invocation on malformed/unsupported input. Tests cover invalid JSON array members, corrupt later file and empty corpus abstention.
4. **Graph queue:** read-only CLI export enumerates all unverified edges and their endpoints/source paths. CI verifies queue count equals Graph audit count and rejects any automatic promotion.
5. **Evidence/claim validator:** Evidence Contract v2, Claim–Evidence pointers and source conflict markers are checked before attestation. Validation rejects identity/path mismatches, content-reference/availability/rights overclaims, malformed or out-of-range body spans, and unknown fields/unsupported source pointers.
6. **Output attestation boundary:** the HMAC binds answer, evidence IDs, source references and claim-evidence contract. It proves integrity of the signed payload, not semantic entailment.
7. **Browser memory:** old `vandao_ai_memory` array storage migrates to `vandao_memory_v2`; legacy data is removed only after successful persistence. Ambiguous multi-entity turns no longer default to the first entity.
8. **Manual review protocol:** `moc/agent/REVIEW_PROTOCOL.md` documents Graph decisions and the 1,000-case reviewed benchmark contract, including source excerpt hashes and required category distribution.

### Full audit from run 51969542772

- 944 source records checked across 298 files; 943 have bodies and one collection metadata-only record is excluded from body comparison; zero ID/path/body errors.
- Catalogue: 94 works, 82 authors, 24 genres, 18 theory volumes; 0 errors/warnings.
- Repository internal index: 666/666 Git-tracked files, 0 read errors.
- Graph: 1,167 nodes, 31,591 edges, all 944 knowledge records represented as record nodes, zero structural violations. 1,016 unverified edges exported; all remain unverified.
- Feedback: 0 events, 0 targets and 0 orphan targets; no live learning-effect claim.
- 40-case DataHub paired ablation: ON minus OFF Recall@1 +0.015625; Recall@3 +0.04166667; work Recall@1 +0.07142857; work Recall@3 +0.19047619; Precision@1 +0.03125; Precision@3 +0.09375; FPR −0.0703125; mean latency +344.460776 ms. Diagnostic fixture only.
- Artifact: [run 51969542772](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51969542772/artifacts/17920915335), SHA-256 `2e58417cb3b43243812b2f1c46780c6e6dd10b059476494c4d61b4c4e5a367b1`.

### Remaining acceptance requirements — do not waive

1. Human review and traceable per-edge decisions for all 1,016 Graph edges.
2. Independently reviewed 1,000-case benchmark with exact category counts, source excerpts and excerpt SHA-256; no synthetic labels.
3. Full semantic InputUnderstanding parity across both runtimes beyond the eight-case regression seed.
4. Semantic entailment and cross-source contradiction/disputed attribution adjudication. Structural Claim–Evidence checks are not semantic proof.
5. Memory contradiction resolution and full cross-session/browser recovery acceptance.
6. Real feedback events with measured retrieval delta and rollback/rank-restoration evidence.
7. Cross-runtime adversarial/recovery matrix, including timeout, cancellation, corruption, empty corpus, restart and recovery.
8. Repeat the complete acceptance set on the final SHA after the current review-protocol documentation commit's workflows have completed.

Store v1.2-FINAL-MASTER and all ranking weights/formulas remain frozen. DataHub remains enabled by default; no corpus records, human labels or Graph review decisions were fabricated.


**Repository:** `thandanh83-sys/JadeVerse`  
**Branch:** `main`  
**Audit date:** 2026-12-26  
**Current main documentation HEAD at last verification:** `4cfd3084efa91175124b473c5527d40d6fdde4a9` (automated manifest update). **Latest full Mộc Local Agent run confirmed green in this audit set:** `51968201683` on implementation SHA `2ef83b4a131923019f724b89a6b6e9bcc359cbc0`. Later evidence-hardening and browser-memory commits are separately listed below and were still undergoing CI verification at the last poll.

This document is the execution checklist for completing Mộc. It records verified implementation separately from outstanding acceptance work. A green workflow is evidence only for the checks that workflow actually ran.

## Architecture invariants

1. Mộc remains an independent native system. ChatGPT, Gemini and Groq are development/review tools only, never Runtime dependencies.
2. Keep the existing Store v1.2-FINAL-MASTER frozen. Do not change its mathematical formula without a separately approved specification and regression baseline.
3. Keep one retrieval pipeline per runtime. Extend existing components; do not add a parallel Store, RAG engine, DataHub corpus or ranking implementation.
4. Preserve source identity and provenance end to end: canonical ID, primary source path, repository path, content path, metadata path, matched branch and source provenance.
5. Keep literary evidence, internal repository files and conversation context in isolated evidence lanes.
6. Keep the DataHub metadata candidate lane enabled by default in normal Mộc operation. The disabled mode is reserved exclusively for controlled CI ablation; do not use it as a production/runtime setting.
7. Do not fabricate missing source text, authorship, metadata or citations.
8. Browser JavaScript and Python Local Agent are independently executable runtimes. They share a logical data/evidence contract, not a falsely claimed identical ranking engine.

## Verified baseline

### Completed implementation

- Structured browser input handoff: SmartInputParser/InputUnderstanding → AgenticRagPlanner → RagEngine/DataHub → Native Mộc Core.
- Raw query preservation plus intent, focus, normalized query, core keyword, facet query, entities, reference and ambiguity forwarding.
- Entity-aware and focus-aware query variants with a bounded query budget.
- Python Local Agent unified result stream with isolated literary, internal-file and conversation lanes.
- Existing Store v1.2 remains the sole Python literary scoring implementation.
- Exact ID/title and exact source-path retrieval, metadata candidate lookup, candidate merging, deduplication and provenance preservation.
- Existing typed graph store and verified-edge traversal are integrated into the Python retrieval path.
- Retrieval evaluator reports record-level and work-level metrics, strict ID+path matching, evidence accuracy, false-positive rate, abstention and latency.
- Persistent SQLite conversation memory, feedback audit/rollback and security controls exist in the Python Local Agent; their complete cross-runtime and adversarial acceptance remains open.
- A 40-case integration fixture exists at `tests/fixtures/moc-retrieval-realworld-40.jsonl`; its independent human-review status is not established, so it remains a diagnostic/regression seed rather than a reviewed quality benchmark.

### Latest verified CI at audit time

- Main commit: `10109a2ddb1f76955ec5fccbc14c1ad88abacc29`.
- Browser E2E: run `51915054339`, success; integration tests, Service Worker cache contract and browser smoke all completed.
- Focused RAG/DataHub validation: run `51915123074`, success; module syntax and focused JavaScript regressions completed.
- Data validation: run `51915073085`, success.
- Pages build/deployment: run `51915072827`, success.
- Python Local Agent's latest documented full run: `51910986793`, 136 tests passed, full data ingestion, repository indexing, benchmark reports and unified-search smoke test succeeded. This run predates the current baseline commit and must be rerun after implementation changes.

### Retrieval benchmark interpretation

The documented 40-case reviewed integration fixture contains 32 answerable cases and 8 expected abstentions. Its latest documented report records 92.19% record Recall@1, 100% record Recall@3/@5, 100% exact-ID accuracy@1, 100% source-path accuracy@1, 0% record/work false-positive rates, 100% abstention accuracy and 100% answer-evidence accuracy@1/@3. These are results for this reviewed fixture only, not a statistical guarantee for all corpus queries.

Record Recall@1 below 100% is not automatically a bug: some labels require multiple relevant works, and record-level recall differs from work-level recall. Do not change metric definitions or ranking just to force 100%.

## Execution phases

### P0 — Input and retrieval integration
**Status: Shared contract implemented in both runtimes; full semantic parity remains open.**

- [x] Structured InputUnderstanding context reaches the browser RAG planner.
- [x] Preserve the original query for exact ID/path resolution.
- [x] Entity/focus/facet-aware variants remain bounded in the browser runtime.
- [x] Python resolves work/author/character names from ingested catalogue/profile records without inferring names from biography prose.
- [x] Python maps common intents to the shared contract labels and preserves both accent-bearing and normalized retrieval variants.
- [x] Python follow-up references use only evidence IDs persisted by the preceding turn; answer prose is not mined for literary facts.
- [x] Add tests for single/multiple entities, ambiguity, exclusions and evidence-backed follow-up references.
- [ ] Complete semantic InputUnderstanding parity for dialect, abbreviation, correction and ambiguous-reference handling.
- [ ] Compare browser/Python contract outputs on a reviewed, shared scenario matrix.

### P1 — Unified retrieval acceptance
**Status: Implemented baseline; broader acceptance remains open.**

- [x] Existing Python retrieval branches use the canonical unified result stream.
- [x] Literary/internal/conversation evidence lanes remain isolated.
- [x] ID and full source path are evaluated together.
- [x] Store v1.2 remains frozen and authoritative for Python literary scores.
- [ ] Expand independently reviewed labels beyond the current 40-case seed set.
- [ ] Add reviewed paraphrase, typo, ambiguous entity, incomplete source, multi-hop graph and adversarial query cases.
- [x] Implement and run paired DataHub-on/DataHub-off evaluation on an identical SQLite snapshot and the same 40-case diagnostic fixture; report per-group metrics, paired deltas and latency.
- [ ] Repeat the paired evaluation using independently reviewed labels before making retrieval-quality claims.
- [ ] Publish record-level and work-level metrics separately, with confidence intervals only when sample size and sampling design justify them.
- [ ] Profile retrieval latency before optimizing.

### P2 — Data and Knowledge integrity
**Status: Ingestion ID/path/body audit is strict and green; catalogue/reference validation is being added to the same Mộc acceptance workflow.**

- [x] Ingest every supported non-placeholder data source into the isolated SQLite literary Knowledge Store; retain source provenance.
- [x] Strictly compare ingested ID/path provenance and extracted body against source records; latest passing audit: 944 records, 298 source files, 943 body-bearing records, zero audit errors.
- [x] Index every Git-tracked repository file in a separate internal store; latest verified run indexed 666/666 tracked files with zero read errors.
- [x] Existing read-only catalogue validator checks duplicate IDs/titles, author references, category/genre references, detail paths, text-record/content-file IDs and author/work reverse links.
- [x] Add catalogue validator unit tests and syntax checks to the Mộc Local Agent workflow.
- [ ] Verify the integrated catalogue validator succeeds on the same commit as strict ingestion and graph audits.
- [ ] Add an explicit cross-store duplicate canonical-ID report and a dedicated count of orphan author/work/genre relations across all source records.
- [ ] Keep content and metadata path checks separate; do not treat a text metadata file as full text.
- [x] Never auto-fill missing literary text or infer disputed authorship.

### P3 — Graph acceptance
**Status: Typed graph integrity audit and additional traversal regression tests implemented; corpus-wide relationship acceptance remains open.**

- [x] Add a non-destructive graph integrity report for node coverage, orphan/missing endpoints, endpoint type mismatches, invalid relationship types/weights and missing provenance.
- [x] Report unverified edges separately; traversal continues to require verified edges.
- [x] Add regression tests for multi-hop traversal, cycles, missing endpoints and invalid edge provenance.
- [ ] Validate relationship coverage against the full canonical data corpus.
- [ ] Add reviewed ambiguous-entity and multi-hop benchmark cases.
- [ ] Ensure graph-derived candidates retain original source ID/path and never become unsupported literary facts.

### P4 — Reasoning and evidence validation
**Status: Claim-to-evidence audit projection implemented; semantic entailment validation remains open.**

- [x] Define the `moc.claim-evidence.v1` output schema with stable line IDs and supported/derived/non-factual/unmapped states.
- [x] Attach exact source-field references, verbatim body spans and deterministic transformation labels where available.
- [x] Bind the answer, evidence IDs, source references and claim-evidence contract into the HMAC output attestation.
- [x] Preserve explicit no-evidence and abstention responses; unsupported lines are not silently upgraded to verified claims.
- [ ] Validate semantic entailment of every factual claim; lexical/source-field matching is not a proof of interpretation.
- [ ] Detect conflicting sources and disputed attributions at claim level.
- [ ] Test multi-document comparison and analysis without introducing remote LLM dependencies.

### P5 — Memory and feedback
**Status: Python persistence and feedback audit/lifecycle tests implemented; full cross-runtime acceptance remains open.**

- [x] Test feedback correction semantics: audit log retains each rating while one latest target vote per turn/record drives ranking.
- [x] Test feedback persistence across SQLite process reopen and full rollback of audit, targets and feedback flags.
- [x] Add a privacy-safe feedback audit report with rating totals, target totals, orphan-target detection and ranking counts; notes are excluded.
- [x] Keep ranking feedback bounded by the frozen Store v1.2 `feedback_tanh` contract.
- [x] Resolve follow-up references from the immediately preceding turn's exact evidence IDs; the restart regression test verifies that the entity is recovered after reopening SQLite without mining prior answer prose.
- [x] Persist `moc.claim-evidence.v1` in the turn result snapshot so feedback snapshot hashes bind the line-to-source audit state.
- [ ] Test memory migrations, memory updates and contradiction handling across restarts.
- [ ] Define browser memory persistence separately; do not assume Python SQLite is available to GitHub Pages.

### P6 — Runtime, security and UI
**Status: Components exist; cross-runtime and adversarial acceptance remains open.**

- [ ] Test Browser and Python runtime contract parity for identity, paths, evidence and abstention.
- [ ] Keep ranking differences explicit; do not claim score parity without a dedicated parity suite.
- [x] Run Mộc-owned defensive-skill, prompt-injection/quarantine, secret-redaction, tool deny-by-default and evidence-lane isolation regression suites in the Mộc Local Agent workflow.
- [ ] Complete the full adversarial matrix for timeout, cancellation, corrupted files, empty corpus and recovery.
- [x] Run Browser E2E and Live Browser E2E; Live Pages checks the deployed `index.html`, `js/main.js` and `sw.js` Git blob hashes before Chromium journeys.
- [ ] Run browser E2E and local-agent integration against the same independently reviewed cross-runtime scenario set.

### P7 — Final acceptance
**Status: Not accepted.**

- [ ] Full Python test suite and full ingestion pass on the final main SHA.
- [ ] Focused JavaScript tests and Browser E2E pass on the final main SHA.
- [ ] Data audit has no unexplained identity/path violations.
- [ ] Benchmark reports include reviewed labels and failure analysis.
- [ ] Security, memory, graph, reasoning and runtime gates pass.
- [ ] Publish a final acceptance report listing exact commit, workflow IDs, metrics, known limitations and unresolved defects.

## DataHub operating decision

**Decision: DataHub metadata retrieval stays enabled by default.** Normal `MocLocalAgent` and `UnifiedRetrieval` construction always use the enabled metadata lane. There is no ordinary runtime switch to turn it off. The only OFF path is the explicit, immutable `datahub_ablation=True` instance used by `--evaluate-datahub-ablation` in CI. The paired command backs up the same SQLite snapshot, runs the same query/label order with the lane ON and OFF, validates case counts, records the snapshot SHA-256, and reports paired metric deltas. The current 40-case fixture is diagnostic and has no independent human-review status; its results are not a corpus-wide quality claim.

## Remaining implementation and acceptance work

1. Populate the 1,000-case benchmark only with independently reviewed queries, exact source paths and excerpts; never generate labels from current retrieval output.
2. Build a reviewed shared JS/Python Input Contract scenario matrix for entities, references, ambiguity, abbreviations, accents and abstention.
3. Complete claim-level semantic entailment and conflicting-source handling; the current line-to-source map is lexical/structural audit, not proof of interpretation.
4. Complete graph semantic coverage review for author/work/genre/variant relationships, including explicitly qualified or disputed attribution.
5. Complete memory migration and contradiction tests, plus a separate browser-memory persistence design and E2E.
6. Run the complete Python, JS, Browser and Live Browser acceptance set on one final source SHA and publish the final report.
7. Preserve Store v1.2 and DataHub-on-by-default; do not add speculative ranking parity or train weights without a separately reviewed specification.

## Execution record — 2026-12-26 (supersedes prior HEAD references)

### Source and implementation commits

- Current implementation/CI configuration snapshot before this document refresh: `f5ae13a9664373fed37c837f0c9a33b55472d092`.
- `3c0dcf71429a2fb73eb623033a0f9de5841526d3`: JavaScript SmartInputParser normalizes canonical snake_case and legacy camelCase option names before InputUnderstanding; invalid entity entries and empty exclusion IDs are filtered consistently with Python.
- `d2241b1496033fbf83e79fa0cc6244c28f12c836`: adds two JS regression cases for canonical snake_case values, malformed context entries and null options.
- `f5ae13a9664373fed37c837f0c9a33b55472d092`: Mộc Local Agent workflow adds Node.js 22 syntax and Agentic RAG tests to execute these JavaScript checks alongside the Python suite on the same workflow commit.
- `moc/CHECKPOINT.md` was refreshed to identify the actual HEAD and record this implementation batch.

### Verification status

- Implementation and test files were committed to `main`; no local execution claim is made.
- GitHub Actions query for `f5ae13a9664373fed37c837f0c9a33b55472d092` returned no workflow-run entries and no combined status entries at the time of this document update. This is treated as **not yet verified**, not as success or failure.
- The workflow definition now executes Python tests and the targeted JS Agentic RAG suite together. Separate Browser E2E, Live Browser E2E, Focused RAG/DataHub and Pages runs must still be inspected by exact SHA before final acceptance.

### Acceptance gates still open

1. Full semantic InputUnderstanding parity for correction, abbreviation, dialect, ambiguous references and reviewed JS/Python scenario comparisons. The current patch closes option-name and context-shape normalization only.
2. Full security adversarial matrix: timeout, cancellation, corrupted input/database, empty corpus and recovery in both runtimes.
3. Cross-store canonical ID/path audit, content-vs-metadata path accounting, and same-SHA strict data validation.
4. Semantic provenance review for the 1,016 unverified graph edges recorded by the prior full audit; only verified edges may be traversed.
5. Claim-level semantic entailment, conflicting-source and disputed-attribution tests; current Claim–Evidence is lexical/structural audit, not semantic proof.
6. Memory migration, contradiction and browser persistence acceptance; real feedback effectiveness remains unmeasured until actual events exist.
7. Independently reviewed 1,000-case benchmark; the 40-case set remains a regression seed unless its human-review evidence is supplied and audited.
8. One final SHA with Python, JS, Browser E2E, Live Browser E2E, data validation, Pages deployment and artifact checks all successful.

No ranking weights, scoring formula, Store v1.2 schema or corpus records were changed in this batch. DataHub remains enabled by default. No synthetic benchmark labels or source text were created.

## Acceptance execution record — 2026-12-26

### Implemented since the previous checkpoint

- Aligned the JavaScript parser's canonical input options with Python: snake_case and camelCase compatibility, stable filtering of exclusions/context entities, and two new JS regression tests.
- Added JavaScript syntax and Agentic RAG tests to the Python Local Agent workflow, then expanded path triggers so Mộc Python, JS runtime, DataHub, related tests and workflow changes fan out to the same acceptance set.
- Made directory ingestion transactional using a SQLite savepoint. A malformed/unsupported later file now rolls back all writes from the current directory-ingest invocation.
- Added tests for partial JSON-array rollback, malformed later-file rollback and empty-corpus abstention.
- Added a read-only complete Graph review queue and CLI export. The workflow asserts the exported count equals the Graph audit count, and asserts every review decision is null and every edge remains unverified.
- Corrected the exporter for older/minimal SQLite schemas by deriving record kind from `raw_json`, not an optional SQL column.

### Source commits and verification

- Main tested source SHA: `6e569db9fe1e2b34ca30b89da4c89ca59a03edce`.
- Mộc Local Agent run `51966957024`: SUCCESS; Python suite **208 passed**, defensive skill suite **9 passed**, data validator suite **9 passed**; JS parser syntax and Agentic RAG regression steps also succeeded.
- Focused RAG/DataHub run `51966957032`: SUCCESS.
- Browser E2E run `51966957109`: SUCCESS.
- Live Browser E2E run `51966957040`: SUCCESS.
- Pages deployment run `51966957039`: SUCCESS.
- Auto Update Manifests run `51966957132`: SUCCESS; documentation HEAD updated to `f86122c100ea5ce54f4b53e6b131419b5318d3dd`.
- Graph queue artifact: [Mộc benchmark/audit artifacts](https://github.com/thandanh83-sys/JadeVerse/actions/runs/51966957024/artifacts/17919836041).

### Audit facts and limits

- Source audit: 944 records / 298 source files; 943 body-bearing records; 1 collection metadata-only record; 0 ID/path/body errors.
- Catalogue audit: 94 works, 82 authors, 24 genres and 18 theory volumes; 0 errors and 0 warnings.
- Internal repo index: 666/666 tracked files, 0 read errors.
- Graph integrity: 1,167 nodes, 31,591 edges, 944/944 record-node coverage and 0 structural violations.
- All 1,016 unverified edges were exported to the review queue. They remain unverified; no automated promotion was performed.
- Feedback audit has zero feedback events/targets. This is not evidence of feedback-driven ranking improvement.
- DataHub paired ablation used the 40-case diagnostic fixture and one SQLite snapshot. Treat deltas and latency impact as diagnostic only.
- The 40-case fixture has no independently established human-review status. The 1,000-case benchmark remains unpopulated; the conditional workflow step may pass by skipping it.

### Remaining acceptance requirements

1. Human review of the complete 1,016-edge queue, with documented per-edge evidence and explicit decisions; keep non-confirmed edges unverified.
2. Full JS/Python semantic parity across independently reviewed scenarios: abbreviations, colloquial input, corrections, ambiguous/dangling references and follow-up resolution.
3. Cross-runtime adversarial and recovery tests covering timeout, cancellation, malformed/corrupt source/database, empty corpus, restart and isolation.
4. Claim-level semantic entailment, source conflict detection, disputed attribution and multi-document comparison; current Claim–Evidence is a lexical/structural audit projection, not semantic proof.
5. Memory migration/contradiction and browser persistence acceptance.
6. A real feedback-event cycle and measured ranking impact; zero audit events presently.
7. A manually reviewed 1,000-case benchmark with exact source excerpts and hashes; no synthetic or self-labelled ground truth.
8. Re-run the complete acceptance set on the final documentation/code SHA after any further implementation changes. Do not award Level 1/2/3 final acceptance before all gates pass.

Store v1.2-FINAL-MASTER, its formulas/weights and corpus were not changed in this implementation batch. DataHub remains enabled by default; ablation remains CI-only.

## Completion rule

A phase is complete only when implementation, tests, CI evidence and a documented failure/limitation review all exist on the same final commit. This plan is not a claim that all phases are already implemented or accepted.


---

## Live execution baseline — 2026-12-26 (commit 976a71c)

This addendum supersedes older baseline numbers above where they conflict. It records the same-commit GitHub Actions evidence inspected before the next implementation batch.

### Verified workflow evidence

- Repository: `thandanh83-sys/JadeVerse`
- Branch: `main`
- Commit: `976a71c058b2aa85dd54e8b6f6290b34fd25db32`
- Mộc Local Agent workflow run: `51926279795` — SUCCESS.
- Auto Update Manifests run: `51926279695` — SUCCESS.
- Completed Mộc job steps include unit tests, full data ingestion, typed Graph audit, Feedback audit, Chinh Phụ Ngâm source/candidate diagnosis, isolated Git-tracked repository indexing, three labelled retrieval benchmarks, benchmark artifact upload, and Nguyễn Trãi unified-search smoke test.
- Benchmark artifact: `moc-retrieval-benchmark-reports`, artifact ID `17904141400`, produced by the same commit.

### Historical same-commit 40-case diagnostic baseline (review status unverified)

DataHub was enabled for all 40 cases. The artifact reports:

| Metric | Result |
|---|---:|
| Top-1 Hit Rate | 100% |
| MRR | 100% |
| Record Recall@1 | 92.1875% |
| Record Recall@3 / @8 | 100% |
| Work Recall@1 | 92.1875% |
| Work Recall@3 / @8 | 100% |
| Precision@1 | 100% |
| Precision@3 / @8 | 98.9583% |
| Exact ID accuracy@1 | 100% |
| Source path accuracy@1 | 100% |
| False-positive rate | 1.0417% |
| Abstention accuracy | 100% |
| Answer-evidence accuracy@1 | 100% |
| Mean latency | 996.332 ms |
| Maximum latency | 2926.122 ms |

Interpretation: Top-1 success and MRR do not mean every relevant record was returned at rank 1. Multi-record author/comparison cases explain why record/work Recall@1 can be below 100% while the first result is relevant. Precision below 100% at larger K and the measured false-positive rate remain genuine review items; do not change evaluator definitions to conceal them.

### Current Graph and Feedback audit

- Graph: 766 nodes, 24,899 edges, 618 knowledge records, 618 record nodes, record-node coverage 100%, 0 structural violations.
- Unverified Graph edges: 372. They remain audit-only and are not promoted into verified relationship evidence.
- Feedback: 0 audit entries, 0 active targets, 0 orphan targets. The audit is structurally valid, but there is no live feedback sample from which to claim measured ranking improvement.

### Source-data diagnosis

The same-commit Chinh Phụ Ngâm diagnostic found three distinct records for the same work: catalogue/assessment/text source. The canonical text record has 14,726 body characters and 423 lines and contains the second queried source line; the assessment and catalogue records do not. For the query “khách má hồng nhiều nỗi truân chuyên”, the canonical text record enters C0 and the candidate set, and the contiguous body phrase branch admits it. For “thuở trời đất nổi cơn gió bụi”, the target enters C0/candidates with BM25 score 25.5755 but is not admitted by the body-phrase branch. This is an evidence-branch distinction, not proof that the source text is absent.

### Next execution gates

1. Inspect every per-case false positive and candidate-stage trace from the 40-case artifact; classify candidate generation, evidence gate, deduplication, or label defects before changing ranking.
2. Complete the full data audit across catalogue, assessment, text, author, genre, and cross-file references. Preserve missing/uncertain source text; never auto-reconstruct.
3. Review the 372 unverified Graph edges by provenance and relationship type; retain them as unverified until supported by source evidence.
4. Extend reviewed benchmark coverage for paraphrase, ambiguous identity, incomplete text, multi-hop relationship, multi-file works, and adversarial/hard-negative cases. Keep tuning and holdout labels separate.
5. Complete claim-to-source-span validation, memory restart/contradiction tests, and browser/Python runtime security acceptance.
6. Keep DataHub mandatory ON for all normal tests and acceptance. Any OFF run is an isolated ablation control only.
7. Keep Store v1.2 frozen. All changes must be justified by a reproduced defect and pass the existing frozen-formula regression suite.

No final acceptance is granted by this addendum. The 40-case fixture remains a reviewed regression seed, not proof of universal 100% retrieval.

---

## Independent source cross-check — 2026-12-26

Audit snapshot: `main` at `2c9325daf1454f23f438b6afbe318f4b6df3e2f0` (before the regression-test commit below).

The supplied external technical report was checked against the current source files and the frozen mathematical specification. Three reported P0 defects are **not reproduced** in this snapshot:

1. **Duplicate top-level functions in `moc/agent/store.py`:** AST inspection found one top-level definition per function name. The functions specifically named in the report (`bm25_mml_scores`, `metadata_jaccard`, `exact_match_score`, `levenshtein_score`, `source_quality`, `verification_status`) are not duplicated. A regression test now guards this invariant.
2. **Double application of verification/completeness in Energy:** `rank_candidates()` computes `M = source_quality × D_time` at lines 684–692, then applies `verification_quality × completeness` once in `raw_final` at lines 722–727. This matches `MATHEMATICAL_SPEC.md` and the v1.2 checkpoint. The report's claimed double multiplication is contradicted by the executable code.
3. **Levenshtein fallback condition:** `MocKnowledgeIndex.score_query()` only scores candidates with no exact hit and BM25 below `EPS`; `rank_breakdowns()` applies the same fallback condition when it must derive Levenshtein scores. The report's claim that retrieval computes it for every candidate with query tokens is incomplete.

The current tests already include dedicated checks for B3 (verification not double-counted), fallback-only Levenshtein, metadata Jaccard, and the frozen v1.2 scoring behavior. No Store formula or ranking behavior was changed in this audit batch.

### Changes in this audit batch

- Added `test_store_has_one_canonical_definition_per_top_level_function` to `tests/test_moc_retrieval.py`.
- The test parses `store.py` with Python AST and fails if a top-level function name is defined more than once.
- Store v1.2 remains unchanged. DataHub remains mandatory ON for normal ingestion and benchmark workflows.

### Remaining work — implementation and acceptance

- Inspect the current GitHub Actions result for the test commit and retain its exact SHA/run ID.
- Review the full retrieval benchmark artifact case-by-case; classify false positives and missed records before changing candidate or ranking logic.
- Audit all data files and record identity/path/provenance, including aggregate files and multiple records per work.
- Review unverified Graph edges without promoting them to verified.
- Add claim-to-source-span validation and contradiction-aware evidence handling.
- Complete persistent-memory restart/migration/contradiction and feedback ranking/rollback acceptance.
- Run Browser E2E and Python Local Agent regression/security checks against the same reviewed scenarios.
- Keep the 40-case suite as a regression seed; do not represent it as a 1,000-case benchmark or universal accuracy proof.

No final acceptance is granted by this audit. Any subsequent formula change requires a reproduced defect, an approved specification change, and same-commit regression evidence.
---

## Execution checkpoint — 2026-12-26 (provenance, graph, DataHub and benchmark gates)

### Implemented on `main`

- Store v1.2 mathematical specification and scoring formulas were not changed.
- `AgentResult` now carries structured `evidence_sources`: record ID, source ID, source path, repository path, identity status, extracted-body SHA-256 and character count. The same references are copied into `reasoning_trace`.
- When source ID/path metadata exists but does not satisfy `record_id == source_path + '#' + source_id` or `repository_path == 'data/' + source_path`, the retrieved record is quarantined and a security event is recorded. Missing provenance is marked as missing, not fabricated.
- Output attestation now signs a canonical digest of both evidence IDs and evidence-source references. A path/hash change invalidates the attestation.
- Browser RAG now returns explicit DataHub status/failure metadata. Critical detail/original-text/required-graph failures stop answer synthesis and return `moc-rag-degraded`; aborts remain aborts.
- Typed Graph construction now creates a record node for every knowledge row, including `poetry_collection` metadata. BM25 continues to exclude collection records; this change only repairs Graph identity coverage.
- Added a source-grounded 1,000-case benchmark contract manifest and validator. It requires unique query IDs, category counts, explicit abstention labels, forbidden IDs, acceptance rules, existing `data/` paths and exact source excerpts. It never generates ground truth from current retrieval output.
- The 1,000-case benchmark manifest is `planned_not_populated`; no 1,000-case JSONL or human-reviewed ground truth is claimed to exist yet.
- Feedback already had deterministic tests for ranking changes, one effective vote per turn/record, rollback and reset; those existing behaviors remain in place.

### Verified CI evidence

- Python Local Agent run `51931200665` (run #432): unit tests passed; benchmark-validator syntax/tests passed; full data ingestion passed; Graph integrity audit passed; feedback audit passed; Chinh Phụ Ngâm diagnostic passed; repository file indexing passed. Benchmark stage was still running at checkpoint time.
- In that run's full ingestion snapshot: 363 data files found, 314 read, 49 empty placeholders skipped; 1,192 records read and 1,192 record IDs/source paths checked. Do not treat empty placeholders as missing text to be auto-filled.
- Graph audit after collection-node fix passed. Prior failing snapshot had 1 missing record node for `quoc-am-thi-tap.json#quoc-am-thi-tap`; fix includes collection metadata nodes without adding them to BM25.
- Python Local Agent run `51931279681` (run #437): unit tests, benchmark contract checks, full data ingestion, Graph audit and feedback audit passed; remaining diagnostics/index/benchmark/smoke steps were still running at checkpoint time.
- Focused RAG/DataHub workflow run `51930975275` passed syntax and focused regression tests after the DataHub degradation handling change.
- A prior Local Agent run `51931061785` failed Graph audit with the missing collection record node; this was reproduced and corrected, not waived.
- A prior test run failed because a test expected an explicit uncertain-attribution qualifier to be stripped. The test was corrected to require that any returned attribution is explicitly `disputed` and never `datahub_author`.

### Remaining acceptance gates

- Wait for and inspect the final benchmark artifacts from current Local Agent runs. Existing 8-case and 40-case fixtures remain smoke/regression seeds, not the 1,000-case acceptance benchmark.
- Complete a manually reviewed 1,000-case JSONL with the exact category distribution in `tests/fixtures/moc-retrieval-1000.manifest.json`; each label must cite a real source excerpt.
- Re-run Auto Update Manifests after the benchmark workflow path reference was split into safe path components; the previous manifest run still scanned the earlier literal/prefix and failed.
- Run the new attestation-source test and all Python tests on the latest commit; verify the new runtime workflow on the same commit.
- Continue the 372/1,016 unverified-edge review by provenance; do not promote any edge to verified solely to raise coverage.
- Finish claim-to-source-span checks for answer sentences, Memory restart/contradiction acceptance, feedback rollback under ranking regressions, and corpus-expansion rank-stability tests.
- No final Level 1/2/3 acceptance is granted until all required gates pass on a single reviewed commit. DataHub remains mandatory ON in benchmark runs.
---

## Benchmark and Graph acceptance checkpoint — 2026-12-26

### Verified on run #472 (`51933515831`, commit `c4a7c54d51cdcd0adf150c9f6a83b7a55af12107`)

**40-case real-world regression seed** (DataHub enabled 40/40; disabled 0):
- MRR 1.000; top-1 hit rate 1.000.
- Primary Recall@1 91.67%; Recall@3 and Recall@8 100%.
- Primary Precision@1/@3/@8 100%; FPR 0%; abstention accuracy 100%.
- Record-mode answerable cases: 25; work-mode answerable cases: 7.
- Record Recall@1/@3/@8: 100% / 100% / 100%. Work Recall@1: 61.90%; Work Recall@3/@8: 100%. The lower work Recall@1 reflects multi-target author/comparison queries; it is not interchangeable with top-1 hit rate.
- Mean latency approximately 1.13 s; maximum approximately 3.48 s.

**8-case real-world scenario seed** (DataHub enabled 8/8; disabled 0):
- MRR 1.000; top-1 hit rate 1.000.
- Primary Recall@1 73.81%; Recall@3 and Recall@8 100%.
- Primary Precision@1/@3/@8 100%; FPR 0%; abstention accuracy 100%.
- Work Recall@1 80.56%; Work Recall@3/@8 100%. Record-mode Recall@1 33.33%, Recall@3/@8 100%; the record-mode case explicitly requests multiple source records for one work.
- Mean latency approximately 1.56 s; maximum approximately 3.23 s.

Metrics are now aggregated according to each case's declared `evidence_mode` (`record` or `work`). Record and work metrics remain separately visible. A Recall@1 below 100% on multi-target queries is mathematically expected when K=1 can return only one item; do not relabel top-1 hit rate as Recall@1.

### Graph audit

- 1,191 knowledge records; 1,191 typed record nodes; node coverage 100%.
- 1,414 total nodes; 42,951 edges; 0 structural violations.
- 1,016 edges remain unverified, grouped as: `author_of` 155, `written_by` 155, `has_edition` 280, `has_status` 418, `in_genre` 8.
- Unverified edges are reported by type and sample, remain `verified=0`, and are excluded from verified Graph traversal. No automatic promotion was performed.

### Feedback audit

- Audit entries: 0; feedback targets: 0; orphan targets: 0.
- This confirms a clean store, not an active user feedback history. Ranking-change, deduplication, rollback and reset behavior is covered by unit tests; live feedback effectiveness cannot be inferred without actual ratings.

### Benchmark contract

- `tools/validate_moc_benchmark.py` enforces 1,000 cases with the exact eight-category distribution, unique query IDs, explicit `record`/`work` evidence mode, work IDs, relevant and forbidden IDs, abstention labels, acceptance rules, human approval status/timestamp, existing data paths, exact source excerpts and excerpt SHA-256.
- The 1,000-case JSONL remains unpopulated. The workflow explicitly skips it rather than inventing labels. The existing 8-case and 40-case fixtures are regression seeds only.

### New full-corpus source audit

- Added `tools/audit_moc_data_integrity.py` to compare every ingested record against its original source JSON: ID, source path, repository path, title, author and extracted body hash.
- Run #475 showed the audit step itself could not start because the script lacked the repository root on `sys.path`; this was fixed. Run #478 now passes the audit step in report-only mode. Its detailed JSON report must be inspected before switching the workflow to strict mode.
- Current ingestion snapshot: 363 data files found, 314 read, 49 empty placeholders skipped; 1,191 records ingested and 1,191 ID/path identities checked. The separate content audit is the next gate; do not claim content integrity 100% until its error count is zero.

### Remaining work

- Inspect the full data integrity audit JSON and resolve every source-object, metadata or body mismatch before enabling strict mode.
- Complete the manually reviewed 1,000-case benchmark; no synthetic or self-labelled ground truth is accepted.
- The read-only export pipeline now enumerates all 1,016 unverified Graph edges and archives endpoint/provenance details. Human semantic review and per-edge decisions remain open; keep all unverified edges excluded from factual traversal.
- Continue stress, memory contradiction and multi-session isolation checks; the concurrent test now uses a separate SQLite connection per worker thread.
- Do not grant Level 1/2/3 final acceptance until all gates pass on one reviewed commit.

## Implementation update — 2026-12-28

### Repository internal-index reconciliation

- `LocalStore.ingest_repository()` now reconciles the live `internal_files` index against the canonical Git-tracked file inventory after a successful full scan. Paths removed from the tracked repository are removed from the live retrieval index; append-only historical reflection records are retained.
- A successful empty `git ls-files` result is treated as an authoritative empty inventory. Recursive discovery is used only when Git is unavailable or the command fails, so untracked files in a valid Git checkout are not silently promoted into the repository index.
- Indexing, stale-path pruning, and inventory-state update run under one SQLite savepoint. Unexpected failures roll the invocation back. Per-file read errors remain explicit indexed markers rather than being silently skipped.
- A database is bound to one canonical repository root because `internal_files.path` is the unique key. A second root is rejected; use a separate SQLite database for each repository.
- Legacy databases without root metadata are migrated conservatively: the first successful pass preserves pre-existing unscoped rows while recording the root; the next successful pass can safely prune paths absent from that root's inventory.
- The sync result reports `stale_files_removed`, `legacy_inventory_adopted`, and a deterministic inventory SHA-256.
- Four regression tests cover stale-file pruning, root isolation, empty Git inventories, and non-destructive legacy migration.

### Verification on implementation commit

- Implementation commit: `f7fe94c24ae8e8633ccd82126371fd785de41205`.
- Mộc Local Agent workflow [52235984602](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984602): SUCCESS. Python Mộc suite: 608 tests; defensive-skill suite: 9 tests; catalogue/data validator suite: 9 tests. JavaScript input/memory/RAG regression, Python syntax, architecture audit, full ingest, data integrity, Graph export, benchmark, paired DataHub ablation, and Nguyễn Trãi unified-retrieval smoke steps all completed successfully.
- Same-commit Browser E2E [52235984589](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984589), Live Browser E2E [52235984824](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984824), Focused RAG/DataHub [52235984701](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984701), Validate Data [52235984670](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984670), Deploy [52235984663](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984663), and manifest update [52235984671](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984671) all completed successfully.
- Full literary ingest: 363 files found, 314 read, 49 empty placeholders skipped, 944 records read/stored. Repository internal index/reflection: 786 files indexed and 786 reflected, with no unreadable files in this run.
- Literary Graph: 1,167 nodes, 31,591 edges, 944/944 record-node coverage, zero structural violations. 1,016 edges remain unverified and were exported read-only; no edge was automatically promoted.
- The paired 40-case DataHub diagnostic reported enabled-minus-disabled deltas: Recall@1 +0.015625, Recall@3 +0.04166667, work Recall@1 +0.07142857, work Recall@3 +0.19047619, Precision@1 +0.03125, Precision@3 +0.09375, false-positive rate −0.0703125, and mean latency −55.98016463 ms. Record Recall@1/@3 was unchanged. This remains a diagnostic fixture result, not a corpus-wide quality claim or an independently adjudicated gold benchmark.
- Retrieval report artifact: [Mộc benchmark reports](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984602/artifacts/18026795886). Repository reflection artifact: [reflection summary](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52235984602/artifacts/18026975028).

### Acceptance blockers remain open

1. The 1,000-case independently human-reviewed benchmark is still unpopulated. Diagnostic fixtures do not substitute for it.
2. All 1,016 unverified Graph edges still require independent source-backed human decisions.
3. Feedback audit still has no real user feedback events; no live learning gain is established.
4. Structural provenance and HMAC integrity do not prove semantic entailment. Contradictions and disputed authorship still need adjudication.
5. The current repository index sync covers the internal code/document index; it does not destructively reconcile literary knowledge records when their source JSON files disappear. A separate, non-destructive source-record reconciliation design is still required.

Do not mark final system acceptance complete until these human-evidence and source-reconciliation gates are closed on one reviewed commit.


---

# CURRENT WORK SESSION — DANH215 MAIN AUDIT AND FULL-PIPELINE TRIGGER (2026-12-29)

**Repository:** `thandanh83-sys/JadeVerse`  
**Base SHA:** `3bc731df1f13d9ee02b496e32af60d1b5c361d4b`  
**GitHub identity used for this work:** `thandanh215-sourse` (repository permission observed: Write/push)  
**Pre-work note:** `moc/CHECKPOINT.md`, commit `76ebdc801cc92d257f127029fba9697fa0d1e0de`.

## Findings confirmed before this documentation update

- No other Git branches containing integration work and no open pull requests were visible to the connected account; only `main` and `gh-pages` were listed. This does not reveal any developer's unpushed local working tree.
- The earlier burst of failed Actions jobs had `runner_id=0` and no executed steps; it was not an assertion/test failure. Later runs now execute: Auto Update Manifests, Validate Data and Focused RAG/DataHub have succeeded on the same generated-map SHA above.
- The latest full Mộc Local Agent / benchmark suite and the full Store artifact have not yet been verified on the current same SHA.
- The optional process supervisor, browser memory migration, RAG abstention preservation, Mộc-only control-plane boundaries and the three dedicated evaluator implementations already exist. They are not being duplicated.
- The former architecture/status documents contained stale statements about the process supervisor and the evaluator backlog; those statements are being reconciled with the code and checkpoint evidence.

## What this commit is intended to verify

Updating this file under `moc/agent/**` intentionally triggers the existing main-branch validation workflows. The new workflow reports must be inspected by exact head SHA. Passing the workflow is necessary for automated implementation confidence but is not a substitute for any human acceptance gate.

## Implementation disposition

- **No Store v1.2 formula/weight change:** frozen mathematical contract remains authoritative.
- **No ranking-parity shortcut:** browser `VDSearchEngine` and Python Store v1.2 remain separate until a reviewed parity contract and same-scenario benchmarks prove compatibility.
- **No invented semantic truth:** claim/evidence structure, lexical overlap, source hashes and HMAC attestations do not prove entailment.
- **No synthetic feedback or approvals:** genuine user feedback and human graph/benchmark reviews are required.
- **No unverified source repair:** rights, disputed attribution and missing poem lines stay unresolved without supporting sources.
- **No external AI inference, weight training or added parallel framework.**

## Remaining engineering work after automated revalidation

1. Review full Mộc Local Agent and Store deployment artifacts on the new main SHA.
2. Review Browser E2E, Pages and Live Browser E2E on the exact same SHA; resolve only reproducible failures.
3. Extend the reviewed shared InputUnderstanding matrix for dialect, abbreviations, corrections and ambiguity; do not mark semantic parity from unit tests alone.
4. Add only bounded, test-backed contradiction/recovery handling where the current memory data model supports explicit facts; conversation summaries are not to be promoted into literary evidence.
5. Profile the zero-evidence/latency benchmarks using the report artifacts before optimizing candidate generation.
6. Keep the human Graph, disputed attribution, 1,000-case benchmark, semantic adjudication, real feedback and independent security gates visibly OPEN.

**Status:** source audit and documentation reconciliation are prepared. Automated same-SHA verification is pending the new push-triggered workflow results; final acceptance is not asserted.

## Full-repository diagnosis checkpoint — 2026-12-31

- Baseline `88cdab92686763c79d94b91f429547f148c8c9e8`: data validation and focused RAG/DataHub passed; browser E2E passed on code-equivalent `2af446d`; two full Local Agent runs had not completed the Hugging Face benchmark step.
- Mộc reflected/indexed all 800 tracked components with zero unreadable files and zero dangling graph edges. The audit found 97 unresolved data-reference nodes; these require classification and are not trusted automatically.
- The full CI path was updated to stream bounded Hugging Face samples, sample MemoryBench evenly across its ten configs, save atomic per-adapter progress reports, cap job/benchmark duration and execute the existing Python/JavaScript unit-test suites.
- Same-SHA full Store artifact, 97-reference review, Pages/live E2E and independent security/parity reviews remain acceptance gates.
- Do not change Store v1.2, normal DataHub mandatory-ON behavior, literary source records, rights decisions or benchmark labels while diagnosing these gates.

## Follow-up correction — full JavaScript test discovery (2026-12-31)

- Mộc Local Agent run `52969839965` failed at the new complete JavaScript test step before any unit test ran. The failure was shell syntax from an over-escaped grouped `find` expression; all later steps were skipped, so no Python, benchmark or Store result is implied.
- Corrected discovery to collect `*.test.mjs` and `*.test.js` with two separate null-delimited `find` commands, then pass the combined array to Node's test runner. This avoids shell grouping escapes and preserves filenames safely.
- The failure was in the workflow command introduced in this repair batch, not evidence of a Mộc runtime regression. The corrected workflow must rerun on a new exact `main` SHA before any full-suite conclusion.
- Data validation, focused RAG/DataHub and browser E2E statuses are tracked separately; the Pages deploy failure remains an account/site configuration gate.

## Latest repair checkpoint — 2026-12-31

- CI now runs every checked-in JavaScript and Python test file and triggers on any `tests/**` change.
- HF query sampling is deterministic/streamed; MemoryBench is balanced across ten configs; per-adapter progress snapshots are atomic.
- Runtime repairs preserve disputed attribution, rights-gated export, metadata citations, structured long-input rejection and bounded calculator variables.
- PWA Service Worker cache revision is synchronized with its page registration; Pages deployment follows successful exact-SHA Native Runtime validation.
- Acceptance still requires same-SHA full-suite results, full HF benchmark, DataHub ablation, full SQLite artifact, unresolved-reference review, independent 1,000-case review and live Pages verification.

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
