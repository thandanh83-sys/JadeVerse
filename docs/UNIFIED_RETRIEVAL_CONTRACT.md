# Unified Retrieval — Cross-Runtime Contract

**Status:** implemented integration contract; runtime parity is not yet complete.  
**Branch:** `main`

## 1. Architectural decision

Mộc has two independently executable native runtimes:

- **Browser runtime:** JavaScript, served as a static application. It must work without a Python service.
- **Local runtime:** Python 3.12 + SQLite/FTS5. It must work without the browser application.

They share one logical retrieval contract and source identity rules, but they do **not** currently share one executable ranking engine. Do not describe them as a single cross-runtime scorer.

This preserves Mộc's independence. ChatGPT, Gemini and Groq are not dependencies of either runtime.

## 2. Canonical request flow

### Python Local Agent

`MocLocalAgent.ask()` follows:

`raw input → IntentEngine.prepare() → retrieval query → Store.unified_search() → lane validation → evidence validation → TextComposer`

- `Store.unified_search()` is the retrieval entry point used by `ask()`; the legacy `Store.search()` path is not the Local Agent route.
- Literary evidence, internal repository files and conversation context remain separate lanes.
- Only validated literary evidence is composed into literary answers.
- Internal-file results and conversation turns must not be silently mixed into literary evidence.
- Candidate identity retains canonical ID, source path, repository path, matched branches and provenance.

### Browser Runtime

`MocAI → SmartInputParser/InputUnderstanding → AgenticRagPlanner → RagEngine → DataHub → Native Mộc Core`

The input-to-retrieval handoff is a structured contract, not a second parser:

- Preserve the exact raw question as `original_query`; `request_query` preserves its trimmed form. `retrieval_query` / `subject_query` contains the subject after removal of only recognized leading task operators. Exact ID and repository-path resolution must inspect the unchanged original input first.
- Keep `analysis_query` as the normalized full question, not a replacement for the original input or subject query.
- Python resolves work/author/character entities only from already-ingested `knowledge` records. It does not infer names from biography prose; author-profile names come from the explicit author-profile title/path, and work IDs come from catalog/source record metadata.
- When the local catalogue is absent or empty, Python reports `ambiguity_status: not_evaluated`. With a populated catalogue, it reports `clear` or `detected`; unresolved dangling references are not silently assigned an entity.
- Python forwards validated `context_entities` and `exclude_ids` through the same snake_case contract fields used by the browser runtime.
- For a follow-up reference, Python derives context entities only from the preceding turn's persisted evidence IDs and resolves those IDs back to existing `knowledge` records. It does not mine prior answer prose for new literary facts.
- The input contract's `query_variants` retains the accent-preserving subject query and its normalized form, while `analysis_query` remains the normalized complete request.
- Python maps common input intents to the browser contract labels (`analyze`, `compare`, `search`) without changing the Python composer’s internal intent labels.
- Forward `coreKeyword` and `facetQuery` as bounded search variants. The planner does not replace the original question with a lossy normalized form.
- Forward the parser's intent/focus and Input Understanding's semantic intent. Explicit source-verification, comparison, literary-analysis and poetics intents take precedence over weaker lexical classification.
- Forward resolved entity ID/name, extracted work/author/character/genre/era entities, reference state and ambiguity state.
- A resolved reference becomes the retrieval target; an ambiguous reference must not be promoted to a single target.
- The planner places an entity-aware query before generic keyword variants for follow-up questions, while retaining a strict three-query search budget.

Within the retrieval step:

1. Resolve an exact repository/data path through `DataHub.resolveIdFromPath()`.
2. If no unique path matches, resolve an exact/embedded catalogue ID or title through `resolveIdFromQuery()`.
3. If neither resolver finds a unique entity, use the request-scoped Mộc Search adapter.
4. Hydrate metadata/detail through DataHub.
5. Load original literary text only through `getWorkContent()`, which validates the work ID, category-scoped content path, title and verification status.
6. Expand only explicit, structured graph relationships.
7. Pass bounded evidence, including source-path provenance, to Native Mộc Core.

DataHub remains a facade and hydrator. It does not add a second ranking algorithm. `VDSearchEngine` remains the browser runtime's existing ranking implementation.

## 3. Identity and path rules

- A literary record is identified by its stable ID; a source file is identified by its exact normalized repository-relative path.
- A path lookup must match the full path, not just a basename or title.
- `data/` and `./data/` prefixes are normalized for comparison. Windows separators are normalized to `/`.
- Absolute paths, URI schemes, query/fragment suffixes, traversal segments and malformed encoded paths are rejected.
- If one path points to multiple IDs, resolution returns no result. Catalogue order must never break a tie.
- A successful path resolution retains `matchedPath` and `pathKind` in the RAG evidence.
- Original text is accepted only through the existing verified `contentFile` route. A path string by itself is not proof that a text file is valid.

## 4. Evidence contract

The runtimes may use language-specific field names internally, but evidence crossing into reasoning must preserve these concepts:

| Concept | Python Local Agent | Browser RAG |
|---|---|---|
| Canonical identity | `canonical_id` | `id` |
| Source location | `source_path` | `sourcePath` |
| Repository location | `repository_path` | repository-relative path metadata |
| Original text location | `content_path` | `contentPath`, `contentSourcePath` |
| Metadata location | `metadata_path` | `metadataPath` |
| Exact path match | matched branch/provenance | `matchedPath`, `pathKind` |
| Verification | record verification/completeness | `verificationStatus`, `contentSourceType` |
| Retrieval origin | `source_store`, `provenance` | DataHub/VDSearch provenance |

Do not discard identity or path provenance during deduplication, hydration, evidence selection or answer composition.



## 4A. Claim-to-evidence mapping

Python Local Agent emits `moc.claim-evidence.v1` alongside `moc.evidence.v2`. Each non-empty answer line is represented with a stable line ID and one of four states:

- `supported`: an exact retrieved source field or verbatim source-body span is attached.
- `derived`: a deterministic observation (for example, body presence, character count, or listed term occurrence) is attached with its transformation name.
- `non_factual`: the line describes method, uncertainty, or a limitation rather than asserting a corpus fact.
- `unmapped`: no exact source or declared deterministic transformation was found; it is not marked verified.

The mapping is an audit aid, not a semantic entailment proof. It does not decide whether a literary interpretation is logically entailed by a passage. The HMAC output attestation binds the answer, evidence IDs, source references and the complete claim-evidence contract, so changing the map after signing invalidates verification. A `complete` map means every line is categorized; it does not mean every interpretation is objectively proven.

## 5. Ranking parity — explicit outstanding gap

The ranking implementations are materially different today:

- Python Store v1.2 uses per-field BM25-MML, exact matching, typo fallback, graph relevance, source/verification/completeness quality, time decay, feedback and deterministic quantization.
- Browser `VDSearchEngine` uses its existing inverted index, TF-IDF-style scoring, metadata/facet bonuses and cosine-similarity fallback.

Therefore, Python benchmark scores cannot be used as proof that browser ranking has identical behavior. Porting the full frozen Store v1.2 mathematics into JavaScript would create a second implementation that can drift; making the browser call Python would introduce a backend dependency that the static browser runtime does not currently have. Neither change is silently assumed by this integration.

The current merge unifies input routing, structured Input-to-RAG handoff, exact ID/path identity, verified content hydration, graph/evidence boundaries and provenance. Cross-runtime ranking parity remains a separate acceptance gate.

## 6. Validation snapshot

- Python workflow run `51912281762`: completed successfully.
- 40-query Python retrieval benchmark: `Recall@1 = 0.921875`, `Recall@3 = 1.0`, `Precision@1 = 1.0`, `Precision@3 = 1.0`, exact-ID accuracy at 1 = 1.0 and source-path accuracy at 1 = 1.0.
- The legacy 8-case fixture reports record recall of 0.375 while work recall is 1.0. Its labels require a record-level review because several expected source records represent one literary work; do not alter metric definitions to force a 100% score.
- Focused JavaScript RAG/DataHub workflow run `51913113267`: 65 tests passed, 0 failed. This includes exact path resolution, ambiguous-path rejection, Windows path normalization, gateway routing and verified original-text hydration.
- The latest `Validate Data` and Pages workflows must still be checked on the final `main` commit before full acceptance.

## 7. Acceptance gates still open

1. Re-run focused Python Local Agent, JavaScript RAG/DataHub, local Browser E2E and Live Browser E2E on the final manifest-updated `main` SHA; the active Service Worker must report the same cache revision as the deployed script and must contain the mandatory Mộc shell modules.
2. Run a larger labelled benchmark against real data for both runtimes; report record-level and work-level recall separately.
3. Complete and independently review the 1,000-case source-grounded benchmark. The manifest is a target contract, not a populated benchmark; do not fabricate labels or excerpts.
4. Review the legacy 8-case ground truth without weakening exact ID/path identity.
5. Keep ranking differences explicit; choose a separate deployment contract only if score parity becomes a requirement. Do not change frozen Store v1.2 mathematics merely to match the browser scorer.
6. Complete whole-system acceptance for Runtime, Memory, Knowledge, Agent/Reasoning, Security and UI. Passing retrieval tests alone does not mean the complete Mộc system is accepted.
