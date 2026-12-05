# Văn Hiến — Repository Review Checkpoint

Updated: 2026-12-05
Branch: `main`
Repository: https://github.com/thandanh83-sys/van_hien
Code-review checkpoint: `65bcae25543c41ca469d0d5cfe7e2851dd19e366`

## Scope and method

- Enumerated the current Git tree recursively: 374 entries, `truncated=false`.
- Reviewed selected complete files in batches, including AI orchestration, RAG/runtime, DataHub/search, input parser, HTML sanitizer, security tests, data-validation tools, manifests and workflows.
- This is an incremental audit. **The contents of every repository file have not yet been individually reviewed.** Do not claim full completion until every tracked file is reviewed and logged.
- All changes are committed directly to `main`. No PRs are created.
- Each batch is committed to preserve a stable resume point.

## Completed batch: agent-output HTML injection

Finding:
- `js/ai/master.js` inserted `analysis.answer`, `praise.commentary`, and `goiMo.commentary` directly into an HTML report.
- Agent/model output or data-derived strings must not be treated as trusted HTML.

Repair:
- Imported the existing `sanitizeHTML` helper from `js/ai/html-sanitizer.js`.
- Sanitized all three dynamic report sections before composing the HTML.
- Added a regression contract test in `tests/resilience-security.test.mjs`.

Files changed:
- `js/ai/master.js`
- `tests/resilience-security.test.mjs`

Repair/test commits:
- `13f6afb9f9d5b6ef12abbb6d35ab1c1b356e445e` — security repair.
- `4afaf2c6c2bcae0f58bfbec1a263b8f9de522ac8` — first regression test attempt; CI caught a syntax error.
- `c0fcb7df8e9384a640449e65229ce3029b79365d` — corrected test syntax; CI then exposed an import-scanner false positive from import-like text in the test.
- `baf4a43e140c8e102260769244d36cd80689859a` — removed the import-like test string.

## Validation at code-review checkpoint

For `baf4a43e140c8e102260769244d36cd80689859a`:
- Runtime CI: success. JavaScript syntax, relative imports, assistant loop, browser Mộc runtime, grounded RAG, routing, search stress tests, DataHub integration, security/resilience, memory, native runtime and capability catalog passed.
- Data validation: success. Python syntax, detail structure, metadata, content audit, data integrity, generated data-system map, data-quality contracts, file coverage/retrieval matrix and map tests passed.
- Earlier intermediate commits had failures from the newly added test. Those failures were corrected; the final SHA above passed both workflows.

## Repository-wide progress

- [x] Enumerate the current Git tree and confirm it is not truncated.
- [x] Inspect key AI orchestration and report-rendering paths.
- [x] Inspect the existing HTML sanitizer.
- [x] Repair dynamic agent-output HTML insertion.
- [x] Review selected AI agents, NLP, search, dialogue, validators and literature-analysis modules in the 2026-12-05 batch.
- [x] Add regression coverage for each confirmed issue in the reviewed batch.
- [x] Pass runtime, data-validation, manifest and deployment workflows for the latest batch.
- [ ] Review every remaining JavaScript module, file by file.
- [ ] Review every JSON data file: IDs, schemas, references, duplicates, provenance and verification status.
- [ ] Review Python tools for correctness, determinism and non-destructive behavior.
- [ ] Review every workflow, deployment and offline-cache path.
- [ ] Review CSS, HTML, assets and user-facing content.
- [ ] Compare test coverage with production behavior.
- [ ] Run full CI and verify the deployed site after all audit batches.
- [ ] Update this checkpoint after every batch with reviewed paths, findings, commits and workflow results.


## Completed batch: AI agents, NLP, search, dialogue and evidence validation

Code checkpoint before this checkpoint-document update:
- `65bcae25543c41ca469d0d5cfe7e2851dd19e366`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.

### Complete source files read in this batch

AI agents:
- `js/ai/agents/analysis.js`
- `js/ai/agents/character.js`
- `js/ai/agents/comparison.js`
- `js/ai/agents/fortune.js`
- `js/ai/agents/history.js`
- `js/ai/agents/index.js`
- `js/ai/agents/poetics.js`
- `js/ai/agents/knowledge.js`
- `js/ai/agents/literature.js`
- `js/ai/agents/translation.js`
- `js/ai/agents/goi-mo.js`
- `js/ai/agents/khuc-tan-thuong.js`

Shared AI/search:
- `js/utils.js`
- `js/ai/core.js`
- `js/ai/dialogue-engine.js`
- `js/ai/identity.js`
- `js/ai/memory-engine.js`
- `js/ai/math-utils.js`
- `js/ai/literary-engine.js`
- `js/ai/nlp-tools.js`
- `js/ai/validators/insight-validator.js`
- `js/ai/contemplative-engine.js`
- `js/search.js`

This is still a partial repository audit; the complete source of every tracked file has not yet been read.

### Confirmed findings and repairs

1. `js/ai/agents/comparison.js`
   - Reject unsupported entity-group combinations instead of treating them as author/work pairs.
   - Require full normalized author-name matches rather than arbitrary substrings.
   - Report proportional overlap correctly (for example, 2/3) instead of incorrectly saying “all”.
   - Split co-author names using comma, semicolon, ampersand, and Vietnamese/English conjunctions.

2. `js/ai/agents/poetics.js`
   - Reject whitespace-only and punctuation-only queries after normalization in both dictionary search and symbol explanation.

3. `js/ai/agents/character.js`
   - Guard malformed input types and empty names.
   - Require phrase-boundary matches to avoid treating short substrings inside unrelated words as character references.

4. `js/ai/agents/history.js`
   - Reject empty normalized era queries so they cannot match every record with a non-empty era.

5. `js/ai/agents/knowledge.js`
   - Guard author/work `aliases` fields with `Array.isArray` before iterating.

6. `js/ai/agents/khuc-tan-thuong.js`
   - Require quotations to be found in the original source.
   - Only inject a core line when the exact normalized line exists in the source; otherwise return an explicit validation failure.

7. `js/ai/agents/literature.js`
   - Guard invalid query and genre types.
   - Normalize genre comparisons and accept genre metadata only as a string or array of strings.
   - Exclude collection records and unverified-attribution works from recommendations.

8. `js/ai/agents/translation.js`
   - Guard malformed input.
   - Return an explicit response for unsupported entity groups instead of returning an empty answer.
   - Handle string, array, or missing genre metadata without calling `.join` on a non-array.

9. `js/ai/core.js`
   - Guard public weighted-match and entity-extraction utilities against malformed text, term arrays and replacement patterns.

10. `js/ai/dialogue-engine.js`
    - Guard null/malformed agent results and malformed metadata before reading fields or building a follow-up.

11. `js/search.js`
    - Skip malformed records when building the index and searching.
    - Handle string-valued tags, moods and aliases safely in semantic fallback instead of calling `.join` on strings.

12. `js/ai/literary-engine.js`
    - Keep fallback core-line excerpts verbatim; removed a synthetic trailing ellipsis that made the selected “quote” impossible to verify against the source.

13. `js/ai/validators/insight-validator.js`
    - Reject malformed insight objects and non-string `content` without throwing.
    - Make batch content previews safe for invalid input types.

14. `js/ai/contemplative-engine.js`
    - Filter out non-string and whitespace-only corpus questions consistently when generating, selecting, listing and counting prompts.

15. `js/ai/nlp-tools.js`
    - Normalize uppercase Vietnamese `Đ` correctly by lowercasing before replacing `đ`.
    - Normalize accented Vietnamese words before stopword checks.
    - Guard non-array stopword inputs and malformed records during vocabulary construction.
    - Correct the `tcs` abbreviation expansion typo from `tuay` to `tuy`.

### Regression coverage added or extended

- `tests/metadata-verification.test.mjs`: comparison, character, dictionary, history, knowledge, literature and translation cases.
- `tests/resilience-security.test.mjs`: source-verified praise quotes, malformed AI text-helper inputs, dialogue results, search metadata fallback and Vietnamese NLP normalization.
- `tests/insight-validator.test.js`: malformed insight content and batch handling.
- `tests/literary-engine.test.js`: source-preserving core-line fallback.
- `tests/contemplative-engine.test.js`: invalid corpus-question filtering and accurate question counts.

### Relevant commits

All listed work was committed directly to `main`; no pull requests were created.

- Comparison: `67cdd560f39266fc7ebeba980f863dc38249b381`, `b5d340fdeb07f826b637900bc069645c010815c9`.
- Input guards and agent fixes: `97df792dc319c5eff209fed637e83995e09e9c89`, `2f7171cac3839297d1402a117fa89c50849daff0`, `6485082e033f4d16305f18f017d6090c4c1fce8d`, `f742b44e6534306e5e083ca27f72763c83763e68`, `0a4d885e768c80637e751bde61533c77b9d732d8`.
- Evidence and language agents: `55dbc30a0d18aef0a33f21288a2e9cece3f578d8`, `cfbcc1e23807d9b337396932c818f75f67773c43`, `9c98449dac65cfaf163c0cf4252da702194d72ed`.
- Core/search/dialogue: `a1c4ad33c26338f7e8e2200a2238475c42dbcc20`, `0c83c0b08b85fc9df63199a8a52c14bd8559bc53`, `e2fb099e84781ae3610ac0bb16e9916b80ba4871`.
- Literary, validation and contemplative: `a921a44c641d7b8e93ec2ff154cdffbc52ee479f`, `c7dfffb6f6016bd3b80a2be8818aa3c220b87838`, `ac8c067fe141577ddc82621b2bd19269a3cf8fc6`, `c8fa4e44bf2a0210cffe8a49c7f8e2c6d2c36c52`, `5b80ff94a9cf9024c7779b8c67f782a6ab84875f`.
- NLP and test corrections: `14d3caeebae0d45f86f98e5f86c9820db471fc62`, `65bcae25543c41ca469d0d5cfe7e2851dd19e366`.

### Latest validation for code checkpoint `65bcae25543c41ca469d0d5cfe7e2851dd19e366`

- Runtime workflow: **success** — all JavaScript syntax/import checks, runtime tests, security/resilience tests, LiteraryEngine, InsightValidator, ContemplativeEngine, memory, GoiMo, native build/CLI and capability-catalog checks passed.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201161
- Data validation workflow: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201169
- Auto-update manifests workflow: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201202
- GitHub Pages deployment: **success**.
  - https://github.com/thandanh83-sys/van_hien/actions/runs/47495201158

CI caught one failed assertion on intermediate commit `ee99c454378c75ed959aacceb94d03b9e6aeff82`: the source abbreviation entry still contained `tuay`. The entry was corrected in `65bcae25543c41ca469d0d5cfe7e2851dd19e366`, and the complete runtime workflow passed on that final code checkpoint.


## Resume procedure

1. Fetch the latest `main` SHA; do not assume this checkpoint is still current.
2. Read this file and compare the live repository tree with the progress list.
3. Continue with the next unchecked category. Read complete file contents, not only filenames or snippets.
4. Fix confirmed defects in small batches, add regression tests, and commit each stable batch directly to `main`.
5. Update this checkpoint with completed paths, exact commit SHA, workflow run IDs and conclusions.
6. Never claim all files have been reviewed until every tracked file has been covered.


## Completed batch: search reliability, DataHub validation and UI safety

Code checkpoint before this checkpoint-document update:
- `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`
- Recursive tree: 374 entries / 349 blobs, `truncated=false`.
- All changes in this batch were committed directly to `main`; no PRs were created.

### Files read and reviewed in this batch

Complete source reads:
- `js/search.js`
- `js/main.js`
- `js/router.js`
- `js/ask-dao.js`

Focused source sections reviewed and changed:
- `js/network/data-hub.js`
- `js/render.js`

Regression-test files updated or reviewed for this batch:
- `tests/search-metadata.test.mjs`
- `tests/resilience-security.test.mjs`
- `tests/data-quality-contract.test.mjs`
- `tests/render-metadata.test.mjs`

This is still an incremental audit. The full contents of every repository file have not been individually reviewed.

### Confirmed findings and repairs

1. Search index readiness and concurrent builds — `js/search.js`
   - Search-index construction ran asynchronously in chunks, while the encyclopedia search path could query before construction completed.
   - Added a shared in-flight build promise so concurrent callers await the same build.
   - Made empty datasets settle into a ready state.
   - Made the build entry point return an awaitable result.
   - Encyclopedia search now waits for the index and ignores stale responses after a newer query or category navigation.
   - Hardened index construction, scoring, optional metadata handling and result lookup for malformed records.
   - Added regression tests for concurrent builds, empty datasets and mixed-type metadata.

2. DataHub record and graph validation — `js/network/data-hub.js`
   - ID/name resolution previously assumed all global index records and data fields had valid object/string shapes.
   - Hardened metadata lookup, direct ID resolution, alias matching and malformed-record skipping.
   - Hardened graph construction against missing/non-array catalogues, malformed author/work records and invalid optional genre/mood/tag fields.
   - Hardened semantic filters so invalid metadata values are ignored without discarding valid matches.
   - Added regression tests for malformed index records and graph rows.

3. Accordion detail cancellation — `js/render.js` and `js/network/data-hub.js`
   - Forwarded the caller's `AbortSignal` into detail fetching.
   - Normalized abort errors rather than mutating potentially immutable error objects.
   - Validated malformed detail payloads and invalid content records.
   - Added cancellation and malformed-payload regression tests.

4. Main entry point HTML safety and defensive loading — `js/main.js`
   - Found unescaped quote text and author values inserted into the splash-screen HTML.
   - Escaped both values and filtered malformed quote records before rendering.
   - Escaped poetry-classification form and note values before inserting report HTML.
   - Normalized top-level JSON payloads to the expected array/object shapes before assigning them to application state.
   - Added a catch for failures in the asynchronous background-loading callback while still resolving the loading promise in `finally`.
   - Added regression contracts for quote rendering, data-shape validation and escaped classification metadata.

5. Render helper input validation — `js/render.js`
   - Filtered contemplative prompt entries to valid objects with non-empty string questions.
   - Escaped copy-button labels.
   - Bounded skeleton counts and handled invalid Roman-numeral inputs.
   - Added malformed-input and helper regression tests.

6. Routing and smart-search review
   - Read `js/router.js` and `js/ask-dao.js` in full.
   - No change was made to these two files in this batch; any future edits require a separately confirmed defect and regression test.

### Relevant commits

- Search index concurrency and async search: `bd584d0d25f2f5a93f4ea52db5048933562b6c66`, `5bceb7a8d115f032bc8eda970cba37ae863bd11a`, `88b84b6ce4a24811379049736fc05b2d1e80916a`, `cba80f8d2bd01439f7284148dfb9f2999265ecf9`, `3725ba3976a722e457bef64f7d69eb0194b11496`.
- DataHub validation and graph handling: `166ad35fc54b5684dfb88e6f8fdfd873f18e9c90`, `c73daf7ec81631ce20f0e9eb1310ed87558bcf7d`, `238168c0b37239f6a40d301ab8149f0e5215cd32`, `c11d53a0e4cdce1807bc71efb22cf344f27b9040`.
- Detail cancellation and payload validation: `0720054a2febac0890430f741683618916a510f7`, `70781bc29ff207efdf33fd6f1cfc8ccacbe01c9d`, `06a1b58d1cb07aec28dd653d8d94150bd01cb804`.
- Search test fixture and result lookup corrections: `5ccb870c973e26a8e8880563dd972d90473ca4ae`.
- Main entry point safety/loading: `72beb922c072b9adff9123417a89fdbb7919e347`, `c71ec6205353e754decb52a74d3524b55326eaea`, `985e0746348429d3094f0ae72594d4193d05474a`, `ea62929ed93c50e116b1b26a6a78372688a8d186`, `fa0d9ebf5640b893470d882e91d1b417866009aa`.
- Render helper validation and malformed-entry tests: `14c1e4d962d917c8a987358934917dfb64b380de`, `53332b3de6c214ebb22505acb52e8295065ceafb`, `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`.

### Validation at code checkpoint `dbce5614bdfa2c8de539d42be8e9a70b77b39c65`

- Runtime validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729967
- Data validation: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729962
- A subsequent data validation run for the same SHA: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496734509
- GitHub Pages deployment: **success** — https://github.com/thandanh83-sys/van_hien/actions/runs/47496729980

CI caught intermediate test-contract issues during this batch:
- Search regression test exposed an invalid assumption about result lookup and malformed metadata; search lookup and test fixtures were corrected.
- Existing data-quality contract expected the old, weaker quote filter; it was updated to assert the stricter behavior.
- A malformed-title sorting test expectation was corrected to match the comparator's empty-name ordering.
- The final runtime, data and deployment workflows listed above passed on the current code checkpoint.

### Next audit work

- Continue with remaining JavaScript modules not yet individually read.
- Continue the full JSON catalogue audit: IDs, schemas, references, duplicates, provenance and verification status.
- Review Python tools, workflows, service worker/offline caching, HTML/CSS/assets and user-facing content.
- Compare test coverage against production behavior.
- Do not mark the repository-wide audit complete until every tracked file has been reviewed and logged.
