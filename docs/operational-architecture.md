# Ngọc Thanh — Operational Architecture

**Status:** architecture note based on the code currently present on `main`. This document distinguishes implemented behavior from experimental claims; it is not a claim that every described route is fully autonomous or model-level language understanding.

## 1. End-to-end flow

```mermaid
flowchart TD
    U[User input] --> P[SmartInputParser]
    P --> L[LanguageAdaptation]
    L --> I[InputUnderstanding]
    I --> G{Input boundary}
    G -->|Ambiguous| C[Clarification response]
    G -->|Out of domain| O[Out-of-domain guard]
    G -->|Accepted| M[Mộc Master]
    M --> A[Mộc Capability Registry / 11 năng lực]
    M --> R[Catalogue search / DataHub]
    M --> H[Native RagEngine]
    H --> D[DataHub retrieval]
    D --> N[Native Mộc Core]
    N --> V[VerificationEngine]
    A --> X[OutputAI]
    R --> X
    V --> X
    X --> UI[Presentation]
    MEM[(MemoryEngine)] <--> I
    MEM <--> M
```

The parser runs the input-adaptation and understanding layers before its legacy intent classification. `MocAI` is the only production application coordinator. `MasterAI` and `AIDispatcher` are compatibility aliases of the same object. `RagEngine` is invoked by Mộc inside the central dispatch path; the UI does not run a separate RAG or Hybrid pass.

## 2. Seven operational layers

### Layer 0 — Preserve and adapt the expression

File: `js/ai/language-adaptation.js`

The expression axis keeps the raw input and produces an adapted text representation. Its eight grouped components are:

1. `RawInputKeeper`
2. `VietnameseNormalizer`
3. `AbbreviationDictionary`
4. `SlangAndTeencodeDetector`
5. `TypoCorrection`
6. `SpeechErrorHandler`
7. `MixedLanguageParser`
8. `DialectRecognition`

The implementation handles known patterns: accentless text, selected abbreviations and teencode, repeated letters, known spelling/ASR variants, selected Vietnamese–English terms, selected dialect words, emojis, pasted HTML/URLs and punctuation noise. It is dictionary- and rule-based. It cannot guarantee recovery of unseen slang or arbitrary speech-recognition errors.

### Layer 1 — Understand intent, entities and dialogue context

File: `js/ai/input-understanding.js`

The semantic axis groups the following seven components:

- `EntityAndReferenceResolver` (including entity extraction and reference resolution)
- `ContextReconstruction` (including `DialogueStateTracker`)
- `CorrectionDetector`
- `AmbiguityDetector`
- `IntentClassifier`
- `ConfidenceCalibrator`
- `InputAudit` (with `RouteSelector`)

The public `InputUnderstanding.analyze()` result contains the original/adapted text, detected entities, context references, intent, route, capability target, ambiguity reasons, confidence score and an audit record. The 15-component description counts the eight expression components and seven semantic groups; some groups contain additional helper objects, so this is not the count of separately exported JavaScript symbols.

The confidence score is a deterministic heuristic score, not a statistically calibrated probability.

### Layer 2 — Compatibility parser

File: `js/ai/smart-input-parser.js`

`SmartInputParser.parse()` calls `InputUnderstanding.analyze()`, then retains the existing public fields used by production code:

- `raw`, `normalized`
- `coreKeyword`, `facetQuery`
- `intent`, `mood`
- `isDeepQuery`, `isFactoid`
- `understanding` (the detailed analysis record)

The legacy parser remains responsible for the compatibility intent fields. The new route and capability-target fields are available for auditing and guarded handling; they do not replace every existing Mộc intent route or legacy dispatch contract. `MasterAI` remains a compatibility alias only.

### Layer 3 — Mộc production orchestration

Files: `js/ai/moc-master.js` (single production orchestrator)

`MocAI` is the single production application coordinator. `MasterAI` and `AIDispatcher` are legacy export aliases of the same object from `js/ai/moc-master.js`; no separate Master implementation or facade file is required. The inspected production path:

1. Parses and adapts the input through `SmartInputParser` and `InputUnderstanding`.
2. Resolves supported conversational references through `MemoryEngine` and `EntityExtractor`.
3. Stops for clarification or out-of-domain input when the guards require it.
4. Invokes registered Mộc-owned capabilities through the unified invocation gateway.
5. Handles factoid and multi-perspective literary paths.
6. Invokes Native RAG inside the same Mộc dispatch path when the request requires evidence retrieval.
7. Uses the catalogue-search fallback when the preceding paths do not return a result.
8. Provides UI-facing `MocAI.analyzePoem()`, `analyzeWork()`, `calculateFortune()` and `synthesizeFortune()` entry points so the main page does not call specialist capabilities directly.

The clarification and out-of-domain guards are enforced before capability/RAG handling. Other classifications still pass through the existing parser and Mộc handling; this document does not claim that every route label in `RouteSelector` has a separate production handler.

### Layer 4 — Retrieval and grounded RAG

Files: `js/runtime/rag-engine.js`, `js/network/data-hub.js`

`RagEngine` is invoked by Mộc inside the central dispatch path. It retrieves candidate records from DataHub, loads available detail records, and passes retrieved evidence to Native Mộc Core. The RAG-to-DataHub search call carries the current Request Context; DataHub delegates ranking through the injected Mộc Search adapter, so the Search execution is recorded in the same capability ledger. Direct `VDSearchEngine` access remains a compatibility fallback only when DataHub is used without Mộc services. Its `ask()` method accepts a `resolveConversationContext` callback and invokes it before retrieval. Empty or insufficient retrieval results are handled without inventing missing records. The legacy `js/ai/moc-hybrid.js` file is only a compatibility adapter that forwards to Mộc; it is not an independent RAG or orchestration layer.

### Layer 5 — Native Mộc Core

File: `js/runtime/moc-core.js`

The current Native Mộc Core exports six cooperating engines:

- `InputUnderstanding` — Mộc's internal input boundary for expression adaptation, semantic intent, entity/reference resolution, ambiguity, confidence and audit.
- `LanguageEngine` — normalized text, intent/facet signals and literary n-gram extraction.
- `EvidenceEngine` — selection and handling of retrieved evidence.
- `ReasoningEngine` — relationship-based reasoning over available records.
- `SynthesisEngine` — synthesis of an answer from the supplied evidence.
- `VerificationEngine` — checks the answer's references against the evidence available to the runtime.

At the Native Mộc boundary, `InputUnderstanding.analyze()` rechecks the raw request, adapts supported language variants, resolves available dialogue references, and records intent, route, ambiguity, confidence and audit data. Mộc stops for clarification or out-of-domain input before evidence selection. For accepted input, the reconstructed/adapted query and resolved entity context are passed to `LanguageEngine`, then the existing evidence, reasoning, synthesis and verification stages continue. The parser and Mộc dispatch boundary remain in place for application routing; this second check is Native Mộc's internal guard, not a replacement for the outer input parser. Native Mộc Core is deterministic JavaScript over local code and retrieved data. It is not a trained large language model and does not provide open-ended LLM reasoning. A citation check is bounded by the evidence supplied to it; it is not a guarantee that every external fact in a response is true.

### Layer 6 — Memory and presentation

Files: `js/ai/memory-engine.js`, `js/ai/output-ai.js`, `js/ai.js`, UI modules.

Diagnostics is registered as the `system:diagnostics` capability with an explicit `runFullDiagnosis` allowlist; the public `window.audit` entry point delegates through Mộc. The offline lifecycle is registered as the `system:offline` capability with an explicit allowlist (`downloadAllOffline`, `clearOfflineData`, `cancelDownload`, `checkStorageSize`); settings and offline UI actions invoke these methods through Mộc rather than calling the offline module directly. `MemoryEngine` stores a bounded local conversation history on a best-effort basis. It is used by input understanding and Mộc to resolve supported follow-up references. `OutputAI` is the presentation boundary that validates and renders the selected result. Mộc injects the same request-scoped `mocServices` adapter into `OutputAI.render()`, so `DialogueEngine` resolves context and records knowledge gaps through Mộc's Memory gateway; its direct `MemoryEngine` fallback remains only for standalone legacy consumers.

`OutputAI.validateAnswerForDisplay()` runs `filterStyledOutput()` and then `InsightValidator.validate()` before the answer is rendered. It passes `result.evidenceText` as the source text when available and enables evidence checking only when that text is non-empty; tone/specificity checks still run without source text. If validation fails or throws, OutputAI returns the fixed rejection message (fail-closed) rather than rendering the rejected answer. `OutputAI.render()` then calls `DialogueEngine.processConversation()` to produce the conversational intro/follow-up/outro, with a guarded fallback if the dialogue helper fails. These are presentation-stage integrations; they are not separate Mộc dispatchers and do not replace Mộc's routing or retrieval responsibilities.

## 3. Shared HTML text normalization

`stripHtml()` in `js/utils.js` is the canonical plain-text cleaner used by both `RagEngine` and Native Mộc Core. It removes script/style blocks and tags, decodes the supported entities, normalizes whitespace and applies a length limit. It is for extracting plain text, not for sanitizing HTML that will be rendered.

## 4. Test interpretation and known limits

The experimental benchmark includes 25 language-variation categories, 30 A/B/C cases, invariant-semantics checks and a self-scored 100-point rubric. The file contains seven top-level Node test declarations; the 25 categories and 30 cases are scenarios inside those tests, not 25 independent test files or 30 separate test declarations.

A 100/100 benchmark score means the selected assertions passed. It does not establish broad language coverage, statistical confidence calibration, or equivalence to an LLM. New abbreviations, ambiguous short forms, unseen dialect expressions and out-of-distribution ASR input must remain low-confidence or request clarification rather than being treated as certainly understood.



## 7. Mộc semantics, conversational focus and composite capabilities

Mộc uses `js/ai/capabilities/semantics.js` as shared support for the canonical capability modules. It provides:

- `adaptCapabilityQuery()`: preserves the raw query while deriving adapted Vietnamese text, normalized text, current entity, expression traits and analysis focus.
- `detectAnalysisFocus()`: recognizes supported focus areas such as title, opening, ending, stanza, psychology, rhetoric, context and theme.
- Safe record-name/list helpers, plain-text cleaning through the shared `stripHtml()`, entity n-gram extraction through DataHub resolution, and explicit notes for unverified/disputed/collection authorship records.

The capability registry in `js/ai/capabilities/index.js` is the only specialist registry. Mộc creates one request context at Ask Đạo input, carries understanding and restored conversation references through routing, shares capability execution promises in its request ledger, and records evidence IDs and output state. Public UI modules do not call specialist implementations directly.

For deep literary analysis, Mộc invokes the composite Analysis capability once. Analysis internally composes structural reading, Khúc Tán Thưởng and Lời Gợi Mở. The outer Mộc pipeline must not invoke those component capabilities again. Other capabilities such as Poetics symbol extraction or Knowledge relationship lookup are added only when they contribute distinct information. DataHub supplies records and relationships; Search retrieves and ranks; Router performs navigation through adapters injected at bootstrap.

The former parallel enrichment fan-out was not part of the production request path and repeated specialist calls, including a separate analysis call. Its useful retrieval and context work is now handled by Mộc's request context, canonical capabilities, DataHub and RAG; no second enrichment pipeline remains.

`LiteraryEngine.analyzeImageryAndDevices()` reports deterministic patterns found in the supplied text (stanza blocks, opening/closing lines, repeated tokens, imagery terms, contrast pairs and question/exclamation lines). These are textual observations, not unrestricted model interpretation. Meter recognition remains provisional unless the full checks support a stronger conclusion.

## 8. Validation scope

The historical experiment added higher-level tests covering natural Vietnamese comparisons and symbols, follow-up context/focus, relationship reasoning/authorship caveats and stanza/imagery analysis. The production request path now uses the canonical Mộc capability registry and no longer includes an independent context fan-out helper. The experiment's Native Runtime log recorded 89/89 JavaScript tests passing at the reviewed commit. The same workflow still failed later at the independent native CLI step because the experiment repository could not import `om0_model`; its Validate Data workflow also flagged a stale offline revision token for `static-assets.json`. These workflow failures are not treated as passing CI and the affected native/model artifacts or stale manifest are not promoted as part of this historical capability-migration batch.


## Unified Mộc invocation boundary

Mộc invokes both specialist capabilities and system services through `MocAI.invokeCapability()`. Specialist methods are allowlisted by `MocCapabilityRegistry`; system-service methods are allowlisted by each system-module descriptor. Both paths share the same per-request ledger and in-flight Promise deduplication. The lifecycle registry remains responsible only for initialization, dependencies and health checks; it is not a second planner or dispatcher. `MocAI.validateSystemModules()` checks production module allowlists, method implementations, dependency references and dependency cycles; `MocAI.validate()` includes this result alongside the specialist and skill registries.

The production request path now routes DataHub, Search, Memory, RAG and Output service calls through this gateway. Existing public methods and compatibility aliases remain available.


## Terminology and compatibility

Input understanding now publishes `capabilityTarget` as the canonical route target. The older `agentTarget` field and `selectAgentTarget()` method remain compatibility aliases for existing callers; they do not represent autonomous Agents.


## Mộc specialist ecosystem

The application has one root owner: `MocAI`. Eight specialist groups are permission-scoped modules beneath Mộc; AI Điều phối is a Mộc-owned message broker and sequential collaboration runner, not a second root or independent language model. Each group has a Master profile and bounded module allowlist. Mộc chooses the collaboration plan and remains responsible for verification and user-facing output.

The Data Extraction group only reads allowlisted DataHub datasets and ID-addressed details; it returns cloned records and reports missing/duplicate IDs without mutating source data. The Game group wraps the evidence-aware literature game capability and Văn Trí UI. Exact-text and factual modes require eligible source data; creative modes must label new Mộc-generated text as original output rather than source quotation. Inference remains disconnected until Mộc attaches a local adapter; Translation remains limited until a verified translation engine/corpus exists.

See `docs/moc-ai-ecosystem.md`, `docs/ai-collaboration-protocol.md`, and `js/network/README.md`.
