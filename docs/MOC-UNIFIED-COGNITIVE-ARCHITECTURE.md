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

## 2. Canonical Python cognitive dispatch

`CognitiveOrchestrator` composes the existing engines through one dispatch boundary:

1. **Perception and input interpretation** — `PerceptionEngine`, `SemanticUnderstanding`, validated `moc.input.v2`.
2. **Context and memory** — `MemoryModel`; episodic context is metadata only, never literary evidence.
3. **Planning** — `CognitiveCore` creates a bounded, deterministic operation plan.
4. **Deduction and computation** — `MocLocalAgent.ask` checks the untrusted-input gate, then routes explicit Vietnamese/English calculation requests through `CognitiveOrchestrator.dispatch_query` and `reasoning_dispatch.dispatch_computation` before literary retrieval. Supported expressions use exact rational arithmetic or one-variable linear solving; unsupported forms abstain. This computation lane carries no literary evidence. Separately, `cognitive_algorithms.run_cognitive_pipeline` combines explicit-rule forward chaining, exact rational arithmetic, linear-equation solving and claim-to-evidence coverage checks. Results include method/provenance fields and explicit limits; it does not infer unstated premises or prove semantic entailment.
5. **Knowledge routing** — `EducationKnowledgeRouter` selects an educational curriculum lane when applicable; otherwise the literary request follows the Store lane.
6. **Retrieval and graph context** — Store/unified retrieval selects candidates; the typed graph supplies bounded relationship context. Graph activation cannot add evidence or change Store ranking.
7. **Evidence validation** — source identity, provenance, rights, completeness, lane isolation, claim mapping and source-conflict checks.
8. **Curiosity and metacognition** — identify observable gaps, review the candidate answer and apply the deterministic response policy. Curiosity v2 audits explicitly requested author, historical-context and form facets against non-placeholder structured source fields; text status requires an explicit status field (body presence alone does not prove completeness); comparison requires two distinct canonical work IDs. Theme and imagery remain `not_semantically_assessed` without an independent semantic validator.
9. **Developmental trace** — `DevelopmentalCognitionEngine` records bounded symbolic cycles; `DevelopmentalSystem` and `DevelopmentLedger` preserve separately governed records.
10. **Expression and attestation** — `BrainEngine` summarizes state and next action; Vietnamese text integrity and output attestation run before persistence.

The specialized modules remain independently testable. They are implementation components, not separate agents, model identities or independent answer generators.

## 2A. Functional software body

The Python runtime now exposes a non-physical functional body through `moc/agent/body_system.py`. `MocBody` is a thin coordination adapter over existing organs; it is not a second brain, a 2D/3D avatar, HTML UI, or a physical robot.

| Region | Existing runtime components | Actual responsibility |
|---|---|---|
| Head | `BrainEngine`, `CognitiveOrchestrator`, `CognitiveCore`, `MocCognitiveReasoner` | Central cognition, planning policy and evidence-bounded decisions |
| Torso | `MocLocalAgent`, `LocalStore`, `CognitiveOrchestrator` | Request coordination, persistence and subsystem integration |
| Senses | `PerceptionEngine`, `IntentEngine`, `UntrustedContentScanner`, input contract | Receive and classify text input; inspect untrusted content |
| Left/right arms | `ToolGateway`, `SecuritySkillRegistry`, `ToolInvocationPolicy` | Read approved local records and run bounded defensive checks; no arbitrary shell or write access |
| Left/right legs | `CognitiveCore.plan`, `MocCognitiveGraph`, `MocCognitiveReasoner`, `EducationKnowledgeRouter` | Navigate verified knowledge relationships and move through bounded task plans |
| Hands | `TextComposer`, `VietnameseWritingEngine`, `OutputAttestor` | Compose, normalize and attest output |
| Organs | `MemoryModel`, `DevelopmentLedger`, `DevelopmentalSystem`, curricula and language engines | Maintain episodic context, learning progress and separate educational knowledge |
| Skin | rights policy, evidence validation and security policy | Enforce source, rights, evidence-lane and tool boundaries |
| Nervous system | versioned input/evidence/attestation contracts and local bridge | Carry typed signals between stages; Browser/PWA and Python remain separate execution adapters |

The body is active in the Python request path: `sense()` performs perception and untrusted-input inspection; `plan()` uses the canonical bounded planner; `navigate()`, `follow_records()` and `follow_curriculum()` route verified-only graph navigation; `reach()` routes every tool call through the deny-by-default gateway; `protect()` routes defensive checks through the reviewed security registry; `attest()` routes output-integrity checks through the existing HMAC attestor. `MocLocalAgent.ask()` remains the single answer pipeline. The body report exposes live wiring through `body_report()` and `python -m moc.agent --body-profile`.

The current body supports text-only sensing and local software actions. Image/audio/video perception, physical movement, independent browser/Python process unification and unrestricted side effects are not implemented. A reported `integrated` state means the listed Python organs are wired; it does not claim biological embodiment or cross-runtime process unity.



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

The cognitive graph represents explicit entities and relations across supported domains. It is not a 3D visualization and does not imply a biological neural network.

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

- The canonical Local Agent does not require, load or invoke an OM-0 checkpoint.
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
