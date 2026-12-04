# Văn Hiến — Input Routing and Memory Contract

## Production request path

The interactive website has one production intent parser:

`ask-dao.js → MasterAI.processQuery() → MasterAI.dispatch() → internalHandle() → SmartInputParser.parse()`

`MasterAI` is the orchestrator and dispatcher, not a third intent classifier. It selects factoid, deep-query, or search handlers from the result returned by `SmartInputParser`.

After parsing, the active handler may receive a resolved entity name from conversation memory. This enriches the query target; it does not classify the intent a second time.

## InputAI status

`InputAI` is a legacy semantic classifier retained for compatibility and diagnostic comparison. It uses its own action/relation definitions, entity extraction and agent special detectors. It is not called by the interactive request path. `auditAIPipeline()` may inspect its output, but it must dispatch the actual request through `MasterAI` and report the production route separately.

Do not add new production routing rules to `InputAI`. New intents for the website belong in `SmartInputParser` and their handler in `MasterAI`. If the two parsers are ever merged, do so as a separately reviewed migration with compatibility tests for both APIs.

## Conversation memory

- `MasterAI` is the single owner of request persistence.
- Before dispatch, it asks `MemoryEngine` whether a follow-up phrase refers to an entity from the previous turn.
- `EntityExtractor.resolveEntity()` resolves the stored ID through `DataHub`; if the record no longer exists, resolution returns `null`.
- `DialogueEngine` is presentation-only. It may read the previous turn to choose a contextual introduction, but it must not save the current turn again.
- The dialogue renderer skips the latest stored turn when looking for the previous context, because `MasterAI` has already persisted the current response.

## Versioning

Module header versions (for example `MASTER_VERSION`, the parser version and the Service Worker cache version) describe different components and are not expected to share one number. The tested integration snapshot is identified by the Git commit SHA associated with the GitHub Actions run. Avoid changing module versions solely to make unrelated component numbers equal.

## Other review clarifications

- `FORTUNE_LEVELS` in `js/ai/core.js` are weighted divination categories. They are not a score or grade assigned to a poem, so they do not contradict the no-literary-scoring policy.
- `data/ai/capability-catalog.json` contains discovery/reference records with explicit statuses such as `DISCOVERY_POINTER_ONLY` and draft/review gates. Those paths are not imported by the browser runtime. The active browser agent registry is the 11 local agents listed in `data/manifests/agents-manifest.json`.
- The capability catalog should not be treated as evidence that every referenced bot or component is executable in Văn Hiến.

## Test policy

All JavaScript test suites use Node's built-in `node:test` runner. There is no test-only Vitest dependency. The runtime workflow runs the routing, memory, author/work, agent, rendering-security, literary-engine, validator and contemplative-engine regression suites.
