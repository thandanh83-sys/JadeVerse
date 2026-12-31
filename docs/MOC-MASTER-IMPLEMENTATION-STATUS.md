# Mộc Master Implementation Status

**Working branch:** main  
**Policy:** direct commits to main only; do not create pull requests.  
**Store policy:** Store v1.2-FINAL-MASTER is frozen; DataHub remains mandatory ON.

This is an implementation ledger, not a certification statement. Each item distinguishes code that exists from work that still requires integration or independent evidence.

## Pillar 1 — Mộc architecture and Protected Literary Vault

| Area | Current state | Remaining work |
|---|---|---|
| Dual runtime | Browser/PWA and Python Local Agent remain separate; an optional loopback bridge and user-launched supervisor with bounded restart/backoff and health-based recovery exist | Installer/service packaging, automatic startup, session rotation and one-process operation remain out of scope or unverified; GitHub Pages cannot launch local Python |
| Master orchestration | Python CognitiveOrchestrator and browser MocAI dispatch are the canonical dispatchers for their separate runtimes | Continue semantic InputUnderstanding parity and same-scenario cross-runtime acceptance; do not claim one process or identical rankers |
| Input contract | moc.input.v2 is implemented on the browser and Python bridge with shared golden-field and transport regression tests | Complete dialect, abbreviation, correction and ambiguous-reference parity on a reviewed shared scenario matrix |
| Evidence contract | Versioned moc.evidence.v2 and claim/evidence validation exist | Keep semantic entailment marked unproven unless independently established |
| Attestation | HMAC-SHA256 contract exists; optional stable-key configuration uses MOC_ATTESTATION_KEY_HEX with a file-backed SQLite nonce registry; ephemeral process key remains default | Key rotation, OS-keystore integration and independently reviewed cross-runtime verifier semantics remain open; never put signing secrets in browser code or the repository |
| Store v1.2 | Frozen BM25-MML, graph and ranking implementation exists | Do not alter scoring constants without a new version and acceptance baseline |
| Full Store deployment | `--deploy-store` builds one SQLite snapshot with literary and internal lanes isolated; repository reflection and System Graph are included | Verify same-SHA CI build, SQLite integrity and uploaded deployment artifact before treating it as released |
| DataHub | Mandatory-on retrieval and paired CI ablation exist | Continue measuring on the same corpus snapshot and preserve reports |
| Three data lanes | Literary and internal data paths are separated in the local agent | Keep internal references out of public answer/evidence projections |
| Protected vault | Python rights classification and public projection exist; browser fallback now has a normalized verbatim-source guard | Semantic paraphrase detection is not guaranteed; unknown rights must remain non-exportable; review every new output surface |

## Pillar 2 — Deterministic algorithms and exact arithmetic

| Utility | State |
|---|---|
| Binary, interpolation and jump search | Implemented as isolated utilities |
| Sparse Table RMQ min/max | Implemented for static inclusive ranges |
| De Bruijn lowest-set-bit and SWAR popcount | Implemented for unsigned 32-bit values only |
| Fenwick tree | Implemented with zero-based updates and half-open sums |
| Z algorithm and KMP prefix function | Implemented |
| Row-major offset | Implemented with bounds validation |
| Exact binomial probability | Implemented with rational arithmetic in Python; JavaScript capability already exposes exact numerator/denominator |
| Minimal Perfect Hashing | Not implemented |
| Van Emde Boas tree | Not implemented |
| NTT | Not implemented |
| Bloom Filter / HyperLogLog / Count-Min Sketch / MinHash | Not part of the exact retrieval path; approximate semantics must remain explicitly labelled |

The deterministic helpers are not inserted into Store v1.2's hot path until a benchmark proves a benefit without changing retrieval behavior.

## Pillar 3 — Spaceflight-inspired architecture patterns

A separate adaptation note maps component boundaries, typed interfaces, command allowlists, event/audit separation, fault containment and model-driven contracts from F Prime, cFS and TASTE to Mộc. Flight-specific protocols, processors and certification claims are out of scope for the current web/Python product.

## Pillar 4 — Architecture governance and audit

| Control | State |
|---|---|
| Architecture inventory, complexity/coupling and static-risk audit | Existing audit tool and CI step |
| Defensive skills and deny-by-default tool gateway | Existing tests and CI coverage |
| Data integrity, graph, feedback and attribution audits | Existing audit scripts and CI steps |
| ISO/NASA/OWASP mapping | Reference guidance only; no blanket conformity claim |
| Independent security assessment and formal assurance case | Not completed |

## Current implementation batch

- Browser-side rights metadata normalization now handles nested and snake_case declarations.
- Restricted/unknown source text is checked against the Native Mộc Core draft before verification and return.
- A regression suite covers the five rights states, nested metadata and normalized source echoes.
- Deterministic algorithm helpers were added as a separate module with boundary-focused tests.
- Spaceflight architecture patterns were documented as adaptations, not as adopted runtime frameworks.
- The loopback bridge now reports a minimal lifecycle health state and records a bounded in-process transition history.

## Cognitive attention and evidence-gap audit

- Curiosity v2 compares explicitly requested structural facets with fields actually present in retrieved source records.
- Author, historical context and form require non-placeholder explicit source metadata; text status requires an explicit status field (body presence alone does not prove completeness); comparison requires two distinct canonical work IDs.
- Theme and imagery remain unassessed rather than guessed because no independent semantic validator is established.
- Missing facets produce bounded research questions; this stage does not search externally, alter source data, or promote metadata into semantic proof.

## Functional software body

- Added `moc/agent/body_system.py` as a thin coordinator over the existing Local Agent organs; it does not create another brain, storage system or execution runtime.
- Wired head, torso, senses, arms, legs, hands, internal organs, protection layer and nervous-system contracts to existing implementations.
- Connected sensing, bounded planning, verified-only graph navigation and tool access through `MocBody`; the main answer pipeline remains `MocLocalAgent.ask()`.
- Added `body_report()`, included the body map in the self-model report, and exposed `--body-profile` for inspection.
- Tool arms remain gateway-only and read-only; arbitrary shell, code execution and filesystem writes are not granted.
- The Browser/PWA and Python runtimes remain separate adapters. The body is a functional software architecture, not a physical organism or rendered avatar.

## Acceptance rule

A capability is not considered complete merely because a module exists. Completion requires: implementation, tests, CI success on the current main commit, contract and threat-boundary review, and a clear statement of any remaining limitation.


## Unified cognitive dispatch — implementation update

- Added `moc/agent/cognitive_orchestrator.py` as the Python cognitive dispatch boundary.
- Routed LocalAgent perception, interpretation, memory snapshot, learning/development audits, education routing, planning, evidence assessment, curiosity, metacognition, developmental cycles, research plans, brain-state policy, graph retrieval/expansion and graph reasoning through the orchestrator.
- Kept `DevelopmentLedger` and `DevelopmentalSystem` storage schemas separate while unifying their lifecycle interface. No historical records are merged or rewritten.
- Added `tests/test_moc_cognitive_orchestrator.py` for authority, determinism, graph delegation, development and education dispatch.
- Established `docs/MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md` as the canonical architecture. The former model-weighted Single Intelligence document is superseded; OM-0 remains isolated research material and is not loaded by the canonical deterministic core.
- Store v1.2 remains unchanged. Browser/PWA and Python remain separate adapters with shared contracts but no claim of one process or identical ranking engines.

This update is an implementation milestone, not proof of complete knowledge coverage or semantic entailment.


## Source-record reconciliation — read-only approval gate

- The source inventory audit now distinguishes records genuinely absent from a successfully parsed inventory from records whose source file could not be parsed. A parse failure no longer turns every stored identity from that file into a stale candidate.
- `--source-reconciliation-plan` exports deterministic `moc.source-reconciliation-plan.v1` proposals for candidate ingestion, stale-record review and parse-error investigation.
- Each proposal carries a stable action ID, a source SHA-256 when its file exists, explicit review requirements and `mutation: none`.
- The plan is read-only. It cannot ingest, delete, repair, promote rights, approve Graph edges or change SQLite records. Human review and a separately approved operation are required before any mutation.
- Regression tests cover parse-error preservation, deterministic plan IDs, read-only behavior and stale-record preservation. CI checks that the generated plan remains non-mutating.
- Acceptance remains conditional on the workflow result for the exact implementation commit. A clean inventory proves identity coverage for that snapshot; it does not prove semantic correctness or rights clearance.



## Hugging Face evaluator workflow contract correction — 2026-12-30

The main-branch full Local Agent run `52563670928` completed all 11 Hugging Face adapters, then failed in the workflow's post-run assertion because it required `datahub_policy=mandatory_on` for every adapter. GSM8K is a deterministic computation evaluator and correctly reports `not_applicable_computation_lane`; it is not a retrieval adapter. The workflow contract is being narrowed so mandatory DataHub is asserted for retrieval/evidence/memory adapters, while GSM8K is explicitly checked for its computation-lane policy and no production DataHub mutation. This preserves the production retrieval policy and the benchmark's lane separation; it does not relax result validation or change Store v1.2.


## Generated revision token and deployment visibility workflow fixes — 2026-12-30

- The Mộc Local Agent workflow now refreshes offline revision tokens with `tools/update_manifests.py` immediately after rebuilding the date-sensitive `data/manifests/system-map.json`. Its existing strict map and catalogue checks remain enabled.
- The deploy workflow now logs the actual GitHub event repository visibility instead of a hard-coded `private` string. This is diagnostic only; it does not change repository visibility, Pages settings or publication scope.
- Current API observation at the pre-work checkpoint: GitHub reports the repository as public with no Pages site enabled. Pages deployment therefore still requires the repository owner/admin to enable/configure Pages; no automatic public exposure is authorized by this workflow correction.


## Allowlisted deterministic algorithm dispatch — 2026-12-31

- The existing algorithm foundation now exposes **65 catalogued capabilities** through `algorithm_catalog.run_capability()`; the full set has one explicit capability ID per operation or operation family.
- `CognitiveOrchestrator.execute_capability()` is the single Mộc-owned entry point. It validates the selected capability against a fixed allowlist and accepts explicit, typed-by-contract inputs; unknown capabilities and invalid input containers are rejected.
- The dispatch covers probability/calibration, evidence and claim mapping, uncertainty, text/query utilities, BM25F/TF-IDF candidate diagnostics, MMR/RRF diagnostics, graph utilities, explicit rule reasoning, exact arithmetic, source/provenance validation, feedback diagnostics, retrieval metrics, drift diagnostics and deterministic search/range algorithms.
- The dispatcher is **explicit on-demand by domain**, not a fan-out that runs every formula for every user request. The offline classification/calibration/evaluation operations require supplied samples or labels and do not persist fitted parameters.
- BM25F, TF-IDF, MMR, RRF, PageRank and probability outputs remain diagnostic/candidate utilities; they do not replace or modify the frozen Store v1.2 literary ranker. DataHub remains mandatory ON for ordinary retrieval.
- No LLM, external inference API, pretrained model weights, GPU dependency, third-party database activation or automatic model training was added.
- `tests/test_moc_algorithm_dispatch.py` exercises every catalog ID, confirms JSON-compatible outputs, checks rejection of unknown capabilities and verifies the Store v1.2 boundary. Full Mộc Local Agent CI remains the acceptance gate for the commit containing the dispatcher.

## Full-capability diagnostic and CI repair — 2026-12-31

The diagnosis baseline was `88cdab92686763c79d94b91f429547f148c8c9e8`. Validate Data and Focused RAG/DataHub passed on that SHA. Browser E2E passed on the immediately preceding code-equivalent SHA; full Mộc Local Agent jobs had not completed the Hugging Face benchmark, paired ablation or deployable SQLite Store steps.

Repairs in this batch:
- Bounded Hugging Face samples use deterministic streaming and a bounded shuffle buffer; full corpus and qrels remain complete.
- MemoryBench sampling is balanced across its ten LOCOMO configurations.
- The benchmark runner persists atomic progress reports after each adapter and flushes live progress.
- The full Local Agent workflow now has a bounded job/benchmark timeout and invokes the complete Python and JavaScript unit-test suites.

The acceptance rule is unchanged: no capability is complete merely because a module exists. Completion requires same-SHA tests, inspected benchmark evidence and SQLite deployment verification. The 97 unresolved references, independent human-reviewed 1,000-case benchmark, live Pages verification, cross-runtime parity and independent security assessment remain open. Store v1.2 and normal DataHub mandatory-ON behavior are unchanged.

## Follow-up correction — full JavaScript test discovery (2026-12-31)

- Mộc Local Agent run `52969839965` failed at the new complete JavaScript test step before any unit test ran. The failure was shell syntax from an over-escaped grouped `find` expression; all later steps were skipped, so no Python, benchmark or Store result is implied.
- Corrected discovery to collect `*.test.mjs` and `*.test.js` with two separate null-delimited `find` commands, then pass the combined array to Node's test runner. This avoids shell grouping escapes and preserves filenames safely.
- The failure was in the workflow command introduced in this repair batch, not evidence of a Mộc runtime regression. The corrected workflow must rerun on a new exact `main` SHA before any full-suite conclusion.
- Data validation, focused RAG/DataHub and browser E2E statuses are tracked separately; the Pages deploy failure remains an account/site configuration gate.

## Repository-wide repair checkpoint — 2026-12-31

The expanded JavaScript suite initially ran 1,053 tests (1,035 passed, 18 failed). Findings exposed runtime boundary defects and stale test expectations; they were not hidden by removing tests. Repairs address disputed attribution display, explicit rights-gated text, citation placement in metadata, long-input rejection, calculator variable names, PWA cache revision parity and exact-SHA Pages gating. CI now executes all existing test files and triggers on `tests/**`.

The full Local Agent HF benchmark, paired DataHub ablation, deployable SQLite artifact, review of 97 unresolved graph references, independent 1,000-case benchmark and live Pages E2E remain open. Store v1.2 and normal DataHub mandatory-ON policy are unchanged.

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
