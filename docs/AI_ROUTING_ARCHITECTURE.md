# Văn Hiến — Input Routing, RAG and Memory Contract

## Production website request path

The browser UI enters through:

`ask-dao.js → MasterAI.processQuery() → SmartInputParser / RagEngine`

There are two deliberate routes:

1. **Catalogue lookup and deterministic specialist intents:** a plain title/name or browse query goes to `MasterAI.dispatch() → internalHandle() → SmartInputParser`. Registered specialist intents are dispatched through `AgentRegistry.findAgentForTask()` and `AgentRegistry.getMethodName()`; current routes include History (era/context), Character (character lookup and its special detector), and Translation (whose current mock translator explicitly labels output as simulated). Existing factoid, other deterministic-agent and catalogue-search handlers remain available.
2. **Natural-language question:** a question-like input goes to the browser-local `RagEngine`. It retrieves evidence from `VDSearchEngine` and `DataHub`, loads author/work detail and graph relationships when available, and then asks Mộc to synthesize a response with the retrieved context.

The RAG path is not routed through `MasterAI.dispatch()`; `dispatch()` remains the stable public API for the legacy deterministic handlers. Do not describe it as the only production route.

## Browser model and evidence flow

- The website runtime is `js/runtime/rag-engine.js` + `llm-client.js` + `llm.worker.js`.
- The daily-poem feature and RAG share one lazy `MocAI` singleton. `MocAI` serializes every generation request across both features, so the page does not create duplicate model Workers or overlap calls to the single Wllama engine.
- The worker pins Wllama 4.0.0 and uses Qwen2.5-0.5B-Instruct-GGUF. Model inference runs in the browser through WebAssembly/WebGPU where supported; no hosted inference endpoint or API key is used.
- The model is initialized lazily after relevant local evidence has been retrieved. An empty retrieval result does not start the model.
- Retrieval evidence is data, not instructions. The prompt preserves authorship and verification states and asks Mộc not to fill evidence gaps with guesses.
- Wllama's engine/WASM assets are loaded from jsDelivr and model weights from Hugging Face. A cached model does not by itself guarantee fully offline startup.
- The native `runtime/` OM-0 CLI is a separate prototype and is not the website's browser inference backend.

## InputAI status

`InputAI` is a legacy semantic classifier retained for compatibility and diagnostic comparison. It uses its own action/relation definitions, entity extraction and agent special detectors. It is not called by the interactive request path. `auditAIPipeline()` may inspect its output, but it must report the actual production route separately.

Do not add new production routing rules to `InputAI`. New intents for the website belong in `SmartInputParser` and the corresponding capability dispatch in `MasterAI`. Keep catalogue-name lookups distinct from natural-language questions; e.g. a bare title and "Tìm tác giả" must not be treated as generative questions.

## Conversation memory

- `MasterAI` owns persistence for both legacy and browser-RAG turns.
- Before a RAG retrieval, `MasterAI.processQuery()` resolves a follow-up phrase against the previous turn using `MemoryEngine.resolveContext()` and `EntityExtractor.resolveEntity()`.
- The resolved entity is supplied as a retrieval hint and explicitly labeled as conversational context; it is not itself evidence. Claims still require retrieved DataHub records.
- RAG requests on one engine instance are serialized so a second user question is queued rather than rejected while the model is busy.
- After a RAG result is returned, `MasterAI` stores the turn once. `DialogueEngine` is presentation-only and skips the latest stored turn when looking for previous context.
- If local storage is unavailable, memory persistence is best-effort and must not prevent answering.

## Output and safety

- Streaming tokens and progress updates are inserted with `textContent`, not interpolated into HTML.
- Final output is rendered through `OutputAI`, which sanitizes HTML-bearing content.
- Retrieval failures must not be presented as sourced answers. If the model fails after retrieval, keep retrieved record metadata available to the UI for inspection.

## Versioning

Module header versions (for example `MASTER_VERSION`, parser version and Service Worker cache version) describe different components and are not expected to share one number. The tested integration snapshot is identified by the Git commit SHA associated with the GitHub Actions run. Service Worker cache version must still be bumped when a deployment changes cached runtime files.

## Other review clarifications

- `FORTUNE_LEVELS` in `js/ai/core.js` are weighted divination categories. They are not a score or grade assigned to a poem, so they do not contradict the no-literary-scoring policy.
- `data/ai/capability-catalog.json` contains discovery/reference records with explicit statuses such as `DISCOVERY_POINTER_ONLY` and draft/review gates. Those paths are not imported by the browser runtime. The active browser agent registry is the local set listed in `data/manifests/agents.json`.
