# JadeVerse — Main branch consolidation audit

**Audit date:** 2026-12-30  
**Audited repository:** `thandanh83-sys/JadeVerse`  
**Audited branch:** `main`  
**Source snapshot:** `21019f3dd776ff3d010686df9661ae286b50a722`  
**Purpose:** distinguish synchronized implementation, partial integration, catalog-only work, placeholders, and production risks. This is an evidence-based status report, not a production certification.

## 1. Repository inventory

At the audited snapshot, the recursive Git tree contained 908 entries: 796 tracked file blobs and directory entries. The file groups included:

| Area | Tracked files |
|---|---:|
| `data/` | 363 |
| `js/` | 109 |
| `moc/` | 94 |
| `tests/` | 139 |
| `docs/` | 30 |
| `tools/` | 16 |
| `.github/workflows/` | 13 |

The test tree contained 71 JavaScript test files and 63 Python test files. The `moc/agent/` package contained 60 Python modules.

### Empty files

The tree contains 49 zero-byte files. All 49 are `.gitkeep` placeholders used to preserve intentionally empty directory structure. There were no zero-byte non-placeholder files in the audited tree. These are not empty implementations and should not be treated as broken source files.

## 2. Synchronized and production-active paths

| Component | Verified state | Boundary |
|---|---|---|
| Browser/PWA RAG | Implemented through `RagEngine → DataHub → Native Mộc Core` | Browser runtime has its own JS retrieval/ranking implementation. |
| Python Local Agent | Implemented through `MocLocalAgent.ask() → Store.unified_search() → lane/evidence validation → TextComposer` | Local Python runtime is separate from the browser process. |
| DataHub | Mandatory ON in normal production retrieval | The only OFF path is an explicit, immutable paired CI ablation instance. |
| Store v1.2 | Canonical Python literary scorer; formula constants are frozen | Do not tune constants or add a second scorer to chase a benchmark score. |
| Source identity and provenance | Canonical record IDs, source paths, repository paths and provenance are carried through retrieval/evidence | Exact identity is not the same as semantic entailment. |
| Rights/output guard | Five-state rights policy and output protection exist | Semantic paraphrase detection and legal interpretation are not guaranteed. |
| Evaluation | Labelled retrieval evaluator and benchmark runners exist | Evaluation is a CI/research activity, not a live answer-generation stage. |
| Data/repository manifests | Auto-generated maps and strict validation are present | Regenerate and verify them after every tracked-file or data change. |

The production DataHub policy is intentionally not a user-facing toggle. CI ablation compares ON/OFF against the same snapshot to measure the metadata lane's contribution; it does not authorize OFF in normal runtime.

## 3. Newly added but not fully integrated

### Storage backend registry

The latest four-commit range before this audit added `moc/agent/storage_backends.py` and `docs/MOC-STORAGE-BACKEND-REGISTRY.md`. This is a registry/scaffold only:

- SQLite/FTS5 is the only production and automatic backend.
- Lux DB, ZapDB, LanceDB, Qdrant, SQLite-vec and Chroma are experimental candidates only.
- No candidate adapter, migration path, production dual-write or UnifiedRetrieval integration is implemented.
- Candidate backends must not be described as active or available in production.

A regression test was added at `tests/test_moc_storage_backends.py` to preserve this activation boundary.

### Algorithm foundation catalogue

The deterministic algorithm modules and `algorithm_catalog.py` are a pre-core foundation. The catalogue explicitly reports `production_integrated: false`. Their presence does not mean every listed algorithm is part of the live retrieval or answer path. Promotion requires correctness, performance, provenance, regression and acceptance evidence.

### OM-0

`moc/native/om0/` is isolated research/prototype code. It is not the canonical production reasoning path, has no accepted trained checkpoint, and is not enabled by the zero-weight deterministic runtime. Training/inference files must not be treated as proof of a released model.

## 4. Partial integration and known gaps

1. **Two runtime implementations:** browser JavaScript and Python Local Agent share request/evidence contracts, but not one executable process or one ranking engine.
2. **Ranking parity:** Python Store v1.2 uses BM25-MML, exact/typo matching, verified graph signals, quality/completeness, time decay, feedback and quantization. Browser `VDSearchEngine` uses its own inverted-index, TF-IDF-style and cosine-fallback behavior. Python benchmark results do not certify browser ranking.
3. **Semantic evidence:** claim-to-evidence mapping is an audit aid. It does not prove semantic entailment. Theme and imagery facets remain unassessed when no independent semantic validator exists.
4. **Graph:** verified typed edges can be used within bounds. Unverified edges are exported for human review and must not be promoted automatically.
5. **Corpus copy:** `moc/knowledge/corpora/quoc-am-thi-tap.jsonl` contains 254 records with 254 unique IDs, but its manifest still says `prepared-not-yet-loaded-into-running-moc`. Three source transcription gaps remain: Nhạn trận (line 7), Trư (line 6), and Nghiễn trung ngưu (last two lines). Do not silently reconstruct them.
6. **Local bridge/supervisor:** the loopback bridge and supervisor are optional and user-launched. They do not turn the GitHub Pages browser app into a Python process.
7. **Deployment:** the latest repository status records that GitHub Pages is not enabled. Live Browser E2E runs are skipped when there is no deployed Pages target; a skipped live test is not a successful live acceptance.
8. **Large benchmark:** the 1,000-case source-grounded benchmark is not populated/independently reviewed. The 40-case retrieval fixture is diagnostic, not a corpus-wide quality claim.

## 5. Formulas, DataHub and evaluation policy

### What must stay enabled in production

- DataHub metadata retrieval and hydration remain mandatory ON.
- The single frozen Store v1.2 scoring path remains the authority for Python literary ranking.
- Source identity checks, rights checks, evidence validation, quarantine and abstention remain active.
- Graph retrieval is bounded and verified-only; graph context cannot silently become new literary evidence.
- Evaluation and benchmark validation remain enabled in CI for the relevant lanes.

### What must not be globally switched on

- DataHub-OFF ablation is CI-only.
- Experimental storage backends remain off until each adapter passes the storage contract and parity/failure tests.
- Pre-core algorithm primitives must not be inserted into the retrieval hot path without a measured, reviewed improvement.
- Deterministic computation evaluators do not use DataHub; requiring a retrieval-only DataHub policy for GSM8K is a category error.
- Evaluation metrics must not be used to modify a live answer after the fact or to fabricate a better-looking score.

A high score is accepted only when it is measured on a fixed corpus snapshot and independently reviewed labels, with the query count, metric definitions, per-group results and failed cases preserved. No formula or threshold should be changed solely to make the displayed number approach 100%.

## 6. CI observations at the audited snapshot

- `Validate Data` run [52779410491](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52779410491): success on `21019f3dd776ff3d010686df9661ae286b50a722`.
- `Focused RAG and DataHub validation` run [52779476750](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52779476750): success on the same SHA.
- `Mộc Local Agent` run [52779323474](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52779323474): still running when inspected, but it targets the earlier `b0348bbc2c5cd04a1b586012721552245b4cba2f`, not the audited main HEAD. Its completed ingestion, graph, catalogue, feedback and retrieval steps had succeeded; its pinned Hugging Face benchmark step was still in progress.
- A successful workflow on an earlier SHA is not acceptance of a later main SHA. The next Mộc Local Agent run must be checked after the new storage-registry test commit.

## 7. Required order of further work

1. Run the full Mộc Local Agent workflow on the new main SHA, including the new storage-registry regression test.
2. Inspect the full Hugging Face benchmark report and every adapter's evaluation scope; keep computation, retrieval, memory and grounding lanes separate.
3. Re-run the full data validation and focused JS RAG/DataHub suites on the exact final SHA.
4. Resolve deployment configuration with the repository owner/admin before treating live Browser E2E or public Pages delivery as accepted.
5. Build a reviewed source-grounded benchmark larger than the 40-case diagnostic seed. Do not manufacture labels or fill source gaps.
6. Promote algorithm primitives or storage candidates only one at a time, with tests and same-snapshot comparisons; keep Store v1.2 frozen unless a separately versioned replacement is accepted.

## 8. Acceptance rule

A file existing, a capability being listed, a workflow step being configured, or a test passing on a different commit is not proof of production integration. Mark a component production-active only when its runtime path, contract, tests, current-main CI evidence and remaining limitations are all explicit.
