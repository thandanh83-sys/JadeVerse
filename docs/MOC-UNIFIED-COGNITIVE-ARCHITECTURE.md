# Mộc — Unified Cognitive Architecture

**Canonical decision:** Mộc is one deterministic, evidence-bounded intelligence system. Its canonical core uses no external LLM, no generative model weights, no GPU requirement and no automatic model fallback. It is inspectable software composition, not biological consciousness.

**Branch:** `main`  
**Canonical Python dispatch:** `moc/agent/cognitive_orchestrator.py`  
**Request/runtime boundary:** `moc/agent/local_agent.py`  
**Retrieval boundary:** replaceable retrieval adapters behind Core contracts; no storage engine is a mandatory architectural boundary

## 1. One logical intelligence, two execution adapters

Mộc has one product identity and one set of evidence, safety and authority rules. The repository currently has two executable adapters:

| Adapter | Entry path | Responsibilities | Important boundary |
|---|---|---|---|
| Browser/PWA | `MocAI → SmartInputParser/InputUnderstanding → AgenticRagPlanner → RagEngine → DataHub → NativeMocCore` | Browser input, RAG/DataHub retrieval, deterministic response composition and UI | It remains a browser runtime; it does not execute the Python Local Agent unless the explicit loopback bridge is enabled. |
| Python local | `Local API/CLI → MocLocalAgent → CognitiveOrchestrator → Store/Graph/validators` | replaceable retrieval adapter, typed graph, episodic metadata, audit and output attestation | The orchestrator is the single dispatcher for the Python cognitive pipeline. |

These are execution adapters for one logical Mộc identity, not separate personas or collaborating AI agents. They are not yet one process and do not share one executable ranking implementation. The cross-runtime contracts preserve request/evidence identity, but ranking parity must not be claimed unless separately measured.

## 1A. Mộc-only control plane contract

The only production answer authorities are the Mộc dispatch boundaries. UI, HTTP and CLI are transports; capability, retrieval, graph, memory, curriculum, computation and validation modules are subordinate services. None may independently create a competing agent, persona, answer router or fallback answer authority.

Canonical request lifecycle:

- Browser/PWA: `ask-dao.js → MocAI.processQuery() → MocAI.dispatch() → input understanding → Mộc-owned capability or Native RAG/DataHub → evidence/output gates → UI renderer`.
- Python local: `HTTP /v1/ask or CLI --once → MocLocalAgent.ask() → CognitiveOrchestrator + bounded domain/retrieval adapters → evidence/output gates → AgentResult`.
- The Python `CognitiveOrchestrator` is the only dispatcher for Python cognitive stages. `MocLocalAgent.ask()` is the request boundary and owns the security and persistence lifecycle; `CognitiveOrchestrator.route_request()` makes the single blocked/computation/education/literary lane decision. The JavaScript `MocAI.dispatch()` is the only browser answer dispatcher; `processQuery()` is its UI adapter.

This is one **logical Mộc authority**, not yet one executable process: the browser and Python adapters still execute separately and do not share one ranking implementation. Do not describe them as a single binary/runtime or claim ranking parity. The next consolidation boundary is the shared request/evidence contract; replacing one adapter with the other requires measured parity for intent, evidence IDs, lane isolation, abstention, rights handling, output validation, cancellation and latency. Until those gates pass, preserve both adapters while keeping decision authority exclusively inside Mộc.

Control rules:

1. Every user-facing answer must enter through one of the two canonical Mộc request boundaries above. Legacy aliases may forward only; they may not classify, retrieve, rank or compose answers independently.
2. DataHub and retrieval engines return candidates and source metadata. They do not decide final intent, evidence truth, answer scope or whether a request may be answered.
3. Store v1.2 remains the literary ranking authority; its formula is immutable during control-plane consolidation. DataHub remains mandatory ON in the Python production retrieval path.
4. Literary, educational, internal-repository, graph and conversation lanes remain isolated. Internal code/docs and chat may inform engineering/context tasks, never literary claims.
5. Graphs provide provenance-bearing context only. Unverified edges cannot become evidence or grant execution authority.
6. Domain solvers return bounded deterministic results to Mộc. Unsupported input abstains; no external LLM, hosted inference or model-weight fallback is allowed in the canonical route.
7. Tests, benchmarks, audits and deployment jobs are maintenance workflows, not answer dispatchers; benchmark stores must remain isolated from production Store.
8. OM-0/native-model experiments are not part of the canonical production control plane.

A regression contract test in `tests/test_moc_control_plane_contract.py` guards the browser and Python entry paths against accidental parallel dispatchers. Passing it proves route wiring only; it does not prove that the two execution adapters have been merged into one process or that their outputs are semantically equivalent.


## 2. Canonical Python cognitive dispatch

`CognitiveOrchestrator` composes the existing engines through one dispatch boundary:

1. **Perception and input interpretation** — `PerceptionEngine`, `SemanticUnderstanding`, validated `moc.input.v2`.
2. **Context and memory** — `MemoryModel`; episodic context is metadata only, never literary evidence.
3. **Planning** — `CognitiveCore` creates a bounded, deterministic operation plan.
4. **Single lane decision** — `MocLocalAgent.ask` performs input/security checks, then calls `CognitiveOrchestrator.route_request()` exactly once. The orchestrator applies blocked → explicit computation → education curriculum → literary evidence precedence. No lane executes before this decision. Explicit Vietnamese/English calculation requests then use `dispatch_query` and `reasoning_dispatch.dispatch_computation`. Supported expressions use exact rational arithmetic or one-variable linear solving; unsupported forms abstain. This computation lane carries no literary evidence. Separately, `cognitive_algorithms.run_cognitive_pipeline` combines explicit-rule forward chaining, exact rational arithmetic, linear-equation solving and claim-to-evidence coverage checks. Results include method/provenance fields and explicit limits; it does not infer unstated premises or prove semantic entailment.
5. **Knowledge routing** — `EducationKnowledgeRouter` selects an educational curriculum lane when applicable; otherwise the literary request follows the Store lane.
6. **Retrieval and graph context** — Store/unified retrieval selects candidates; the typed graph supplies bounded relationship context. Graph activation cannot add evidence or change Store ranking.
7. **Evidence validation** — source identity, provenance, rights, completeness, lane isolation, claim mapping and source-conflict checks.
8. **Curiosity and metacognition** — identify observable gaps, review the candidate answer and apply the deterministic response policy. Curiosity v2 audits explicitly requested author, historical-context and form facets against non-placeholder structured source fields; text status requires an explicit status field (body presence alone does not prove completeness); comparison requires two distinct canonical work IDs. Theme and imagery remain `not_semantically_assessed` without an independent semantic validator.
9. **Developmental trace** — `DevelopmentalCognitionEngine` records bounded symbolic cycles; `DevelopmentalSystem` and `DevelopmentLedger` preserve separately governed records.
10. **Expression and attestation** — `BrainEngine` summarizes state and next action; Vietnamese text integrity and output attestation run before persistence.

The specialized modules remain independently testable. They are implementation components, not separate agents, model identities or independent answer generators.

## 2A. Repository-defined software body

Mộc's body is the complete JadeVerse repository topology, not a human-shaped collection of software metaphors. Every Git-tracked file represented by docs/repository-file-map.json is a component node. Directory/subsystem membership, mocFootprint roles, declared source references, data records and capability declarations connect those components.

MocSystemGraph builds and persists this topology in its own moc_system_graph_* tables. It is separate from Store v1.2 and from the literary MocCognitiveGraph. MocBody coordinates the repository topology with existing cognition, retrieval, security and output services; it does not create a second brain or data store.

The route engine performs lexical component resolution, then bounded weighted path search over source-backed relations (starts_at, static_reference, data_relation, implemented_by, stored_in). Every returned step retains the relation and provenance metadata. Unresolved references are excluded. A route describes repository structure/dependency, not confirmed runtime execution or semantic understanding.

The Local Agent exposes body_report(), --body-profile and --system-graph-route QUERY. --system-graph-rebuild refreshes the topology from the canonical repository and data maps. Browser/PWA and Python remain separate execution adapters; this body map does not claim that they are one process.


## 3. Authority and data-lane boundaries

| Lane | Canonical authority | Allowed use |
|---|---|---|
| Literary content and ranking | Current replaceable retrieval adapter over the canonical `knowledge` corpus | Only validated literary evidence may support literary answers. |
| Educational knowledge | `EducationKnowledgeRouter` and the existing preschool, primary, lower-secondary, upper-secondary, university and lifelong curriculum modules | Educational instruction and learning paths; not silently converted into literary evidence. |
| Relationship context | `MocCognitiveGraph` and `MocCognitiveReasoner` | Explicit, provenance-bearing graph relations; verified edges by default. |
| Internal repository | `MocSystemGraph`, repository reflection and the isolated internal-file store | Code/system inventory and engineering tasks only; never literary evidence. |
| Conversation | `MemoryModel` and the conversation store | Resolve context and follow-up references only; never establish external facts. |
| Development and learning progress | `DevelopmentLedger`, `DevelopmentalSystem`, speech/language and curriculum engines | Track reviewed progression and practice; never auto-approve mastery or source claims. |

No lane may silently promote its records into another lane. Exact IDs and provenance are retained. Missing, ambiguous, unverified or rights-restricted sources trigger qualification, clarification or abstention.

## 4. Retrieval adapters and Core independence

- Retrieval engines, indexes, databases and stores are replaceable adapters. They provide candidates and source records through explicit contracts; they do not define the cognitive architecture.
- Core contracts own query interpretation, evidence identity, ranking interfaces, reasoning, calculation, provenance checks and output policy.
- No Core may require SQLite, FTS5 or a specific Store implementation. Adapters may use those technologies internally when appropriate.
- A retrieval adapter's ranking is a candidate-ordering signal, never a truth signal. Graph context and feedback cannot silently promote a candidate into verified evidence.
- Replacing an adapter requires contract, parity, performance and regression tests; it does not require rewriting the cognitive Core layer.


## 5. Graph and reasoning model

The cognitive graph represents explicit entities and relations across supported domains. It is a symbolic knowledge structure, not a biological neural network.

- Nodes carry canonical IDs, type, domain, content metadata and provenance.
- Edges carry relation type, direction, verification status and provenance.
- Retrieval seeds come from exact canonical IDs or deterministic query matches.
- Traversal is bounded by hop/node limits and domain scope.
- Unverified edges are excluded by default.
- `MocCognitiveReasoner` handles explicit path tracing, prerequisite planning, contradiction inventory and graph audit.
- Graph context explains relationships; it does not create evidence or prove semantic entailment.

## 6. Development from early language to university

The existing learning foundation is composed rather than duplicated:

- speech-expression stages: babble, first words, two-word phrases, simple sentences and natural dialogue;
- Vietnamese alphabet and language development;
- preschool and primary curricula;
- lower-secondary and upper-secondary curricula;
- university curriculum;
- lifelong knowledge stages and cross-domain units.

These modules provide structured curricula and practice interfaces. Their presence does **not** prove complete coverage of every topic, every national curriculum or all university disciplines. Coverage must be reported from actual unit inventories and source provenance. Practice-stage progression requires explicit review; babble-stage behavior is practice-only and never a factual answer mode.

## 7. OM-0 / Mộc Native Model boundary

The files under `moc/native/om0/` contain a separate experimental native-model and training implementation. They are retained as research/compatibility material, but are **not part of the canonical deterministic cognitive dispatch** described here.

- The canonical Local Agent and browser dispatch do not require, load or invoke an OM-0 checkpoint. Browser `MocAI.dispatch()` explicitly records model inference as disabled and never calls `invokeLocalModel()`.
- No training or model inference occurs during a normal Mộc answer.
- OM-0 must not be represented as a validated production capability; its documentation states that a reviewed, evaluated checkpoint is not established.
- Reintegrating model weights would require an explicit architecture decision and new acceptance tests; it is outside the current 0-weight canonical design.

## 8. Security and response gates

- Prompt-injection scanning and deny-by-default tool policy run before privileged operations.
- Literary evidence, educational curriculum, internal files and conversation context remain isolated.
- Rights policy controls full-text export; unknown rights are not treated as permission.
- Evidence IDs, source paths and claim mappings are validated before output.
- Semantic entailment and contradiction adjudication remain unproven where no independent validator exists.
- HMAC attestation proves integrity of the issued payload under its key; it does not prove that a claim is true.
- Tool side effects require explicit policy and authorization; graph or learning components cannot execute arbitrary code.

## 9. Verification and remaining limits

The current integration is covered by:
- `tests/test_moc_cognitive_orchestrator.py` — unified dispatch and authority contracts;
- `tests/test_moc_reasoning_dispatch.py` and the computation cases in `tests/test_moc_local_agent.py` — explicit intent routing, exact arithmetic, linear equations and abstention;
- `tests/test_moc_cognitive_graph.py` and `tests/test_moc_cognitive_reasoning.py` — graph scope and reasoning;
- the full `tests/test_moc_*.py` suite — local agent, retrieval, security, curriculum and data integrity;
- the Mộc Local Agent GitHub Actions workflow, which also performs full repository reflection and data/graph audits.

A passing structural test suite does not establish semantic truth, complete world knowledge, full curriculum coverage or one-process deployment. The browser and Python adapters remain separate execution environments until a separately tested shared runtime is delivered.

## 10. Change control

1. Keep storage and retrieval implementations replaceable behind stable contracts.
2. Route new Python cognitive stages through `CognitiveOrchestrator`.
3. Add a contract and regression test before connecting a new component.
4. Preserve source text, canonical IDs, provenance, rights and domain boundaries.
5. Never claim a capability is complete based only on a module or class existing.
6. Update this document and the implementation ledger whenever runtime boundaries or authority change.


## 11. Inspect the active dispatch contract

Run the local manifest command to inspect the version, component map and authority boundaries without starting an interactive conversation:

```powershell
python -m moc.agent --cognitive-orchestrator-manifest
```


Curriculum instances are shared at runtime: `SpeechDevelopmentEngine.curriculum_engines()` injects the same preschool, primary, lower-secondary, upper-secondary, university and lifelong-knowledge objects into `EducationKnowledgeRouter`. This avoids parallel in-memory copies of the same curriculum catalogues while retaining their existing module boundaries and public APIs.
