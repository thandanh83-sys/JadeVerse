# Mộc — Master Architecture & Protected Literary Vault

**Status:** implementation map for the current main branch. It separates existing code from requirements that still need a transport or runtime implementation.

## 1. Runtime topology

| Runtime | Current responsibility | Evidence / status |
|---|---|---|
| JavaScript browser/PWA | MocAI orchestration, SmartInputParser, RagEngine, Native Mộc Core, DataHub adapter and presentation | Present in the web runtime |
| Python local agent | SQLite/FTS5 ingestion, Store v1.2, Unified Retrieval, graph, conversation memory, feedback, local security gateway and audit | Present in moc/agent |
| Shared contracts | moc.input.v2 and moc.evidence.v2 | Implemented on JS and Python sides with parity tests |
| Output attestation | moc.attestation.v1, HMAC-SHA256 | Versioned contract emitted by Python local agent; key remains process-local |

**Current topology:** the runtimes remain separate operating-system processes, and an optional loopback bridge connects the browser request path to Python. The Python server exposes only `/v1/session`, `/v1/health` and `/v1/ask` at `127.0.0.1:8765`; it refuses non-loopback binds, requires an exact browser-Origin allowlist, issues a random per-process Bearer token and returns only `AgentResult.to_public_dict()`. When explicitly opted in, browser `RagEngine` tries this local service first and falls back to its existing DataHub/Native Core path when unavailable. The service bootstraps the literary-data lane and repository-reference lane separately before accepting requests.

Start on Windows with `.\Start-Moc-Agent.ps1 -Serve -AllowedOrigin "https://<exact-origin>"`. The origin must exactly match the actual PWA origin; wildcard origins are not accepted. Then explicitly opt in on the browser by opening the PWA with `?mocLocalAgent=1` (or setting `globalThis.MOC_LOCAL_AGENT_ENABLED = true` in an approved app configuration). Without that opt-in, the browser does not probe localhost.

**Cross-runtime input contract:** the browser resolves the parser output and conversation referent before choosing the local route. `LocalAgentClient` sends the complete bounded `moc.input.v2` object in the `input_contract` envelope; Python validates it against the original query before retrieval. Current-request entities remain in `entities`; prior-turn referents are represented separately in `context_entities`. A uniquely resolved referent may be prefixed to the subject retrieval query, while the original user wording remains unchanged. These context fields help locate the referent only: they are not inserted into `moc.evidence.v2`, do not count as literary evidence and cannot authorize output. Contract parity and transport regression tests cover this boundary.
The runtimes are still separate processes. The repository now includes an optional user-launched supervisor in `moc/agent/process_supervisor.py`, with bounded restart/backoff, health-based recovery, loopback-only readiness checks that reject redirects and ignore proxy settings, CLI integration and `Start-Moc-Agent.ps1 -Supervise -MaxRestarts N`. This does not provide automatic website startup, session rotation or a single always-on master process; GitHub Pages cannot launch a local Python process.

## 2. Contracts

### moc.input.v2

Preserve original user input and normalize the shared fields: original_query, analysis_query, retrieval_query, request_query, subject_query, intent, entities, ambiguity_status, exclude_ids, context_entities, core_keyword, facet_query, and query_variants.

Validation requirements:
- Reject input above the existing 5,000 Unicode-code-point limit.
- Preserve the original query; never silently replace it with a normalized string.
- ambiguity_status must distinguish clear, detected, and not_evaluated.
- Conversation context can resolve a referent, but is not literary evidence.
- On the loopback wire, the full bounded `moc.input.v2` contract is forwarded inside `input_contract`; the Python server validates its schema and confirms `original_query` exactly matches the request query.
- `entities` describes the current parsed input; `context_entities` carries referents resolved from earlier turns. Both are metadata for query interpretation, never literary evidence.

### moc.evidence.v2

The local audit form records canonical IDs, source provenance, rights status, content availability, content verification, hashes, and evidence lane. It is an internal evidence/audit contract, not a user-display payload.

The public response projection deliberately omits record_id, canonical_id, source_id, source_path, repository_path, internal IDs, and reasoning traces. Source provenance remains in the local audit store.

### moc.attestation.v1

The Python local agent emits a versioned structure containing:
- algorithm: HMAC-SHA256
- request_id, one-use nonce, issued_at, expires_at
- answer_sha256, context_sha256
- signature

The default HMAC key is generated in the running process. An optional stable-key mode accepts `MOC_ATTESTATION_KEY_HEX` and uses a file-backed SQLite nonce registry. Neither mode is a hardware attestation, user-identity proof or external trust certificate. Stable-key mode still requires secure deployment/rotation policy and an independently reviewed verifier contract. The ordinary public projection omits request_id, nonce and context digest.

## 3. Three-lane isolation

| Lane | Purpose | Permitted use |
|---|---|---|
| literary_evidence | Public/authorized literary material and its source metadata | Evidence for literary answers, subject to rights output policy |
| internal_references | Repository code, configuration, logs, checkpoints and security playbooks | Local maintenance and diagnostics only; never an answer source |
| conversation_context | Previous turns and resolved entities | Referent resolution only; never literary proof |

The Python answer composer receives only literary evidence. The unified retrieval layer may return all lanes for controlled local diagnostics, but it does not make the lanes interchangeable. The CLI answer path uses the display-safe projection; the all-lane search command is an administrative diagnostic and must not be exposed as an ordinary user-answer endpoint.

## 4. Protected Literary Vault — five canonical rights states

| Rights state | Internal retrieval/analysis | Public full-text output |
|---|---|---|
| public_domain | Allowed | Allowed when the source record explicitly declares this state |
| licensed | Allowed within recorded licence scope | Allowed only within recorded licence scope |
| authorized | Allowed within recorded permission scope | Allowed only within recorded permission scope |
| restricted | Internal processing only where separately lawful and authorized | Blocked |
| unknown | Metadata-first; do not infer permission | Blocked |

Compatibility mapping: permission_granted normalizes to authorized; source markers such as copyright_restricted and full_text_not_mirrored_without_permission normalize to restricted. A free-form rightsNote, URL, or absence of a warning is not evidence of permission. Unknown values fail closed.

Output controls implemented in the Python local-agent path:
- suppress full text and verbatim excerpts for restricted and unknown;
- omit internal IDs in ordinary answer templates;
- keep detailed evidence provenance inside local audit data;
- expose a public result projection without evidence IDs, paths or reasoning traces;
- perform a final verbatim-source echo check before returning the answer;
- reject repository-relative source paths at the literary output boundary.

This is a technical control, not a legal opinion. Private indexing, internal analysis, training, and public reproduction are distinct activities; this code does not decide whether a particular acquisition or processing activity is lawful in a given jurisdiction. Licence and permission scope must be represented as source metadata before full-text export is enabled.

## 5. Store v1.2 — frozen scoring boundary

moc/agent/store.py remains the sole Python implementation of Store v1.2 ranking mathematics. Current constants remain:
- BM25: k1=1.5, b=0.75; title/author/body weights 3/2/1;
- time half-life: 30 days;
- feedback clamp: raw range [-20,+20], bounded contribution [-3,+3];
- graph discount gamma=0.7; up to 5 seeds, 6 related records, 2 BFS hops and 3 shortest-path hops;
- evidence budget: 800 tokens, up to 8 primary records.

DataHub remains mandatory ON in the production retrieval policy. Paired DataHub-off mode exists only as a controlled CI ablation. This implementation tranche does not modify Store constants or scoring formulas.

## 6. Deterministic mathematics — correctness conditions

Complexity claims require explicit preconditions:
- Binary search: sorted input; O(log n).
- Hash table: expected/average O(1) under a suitable hash and load policy, not unconditional worst-case O(1).
- Minimal perfect hashing: collision-free only for the predeclared static key set; membership validation is still needed for unknown keys.
- Sparse-table O(1) RMQ: static array and idempotent min/max query; construction is typically O(n log n) and memory is O(n log n).
- De Bruijn lookup and SWAR popcount: fixed-width integer assumptions and correct masking/table construction must be tested for the exact word size.
- van Emde Boas: integer universe [0,U-1]; O(log log U) operations with universe-dependent space.
- NTT: exact modular convolution on a selected finite field. Recovering exact integer/rational probabilities additionally requires proven coefficient bounds and, where applicable, multiple moduli plus CRT. It is not automatically exact rational arithmetic.
- Softmax in ordinary floating point needs stable max-subtraction and may still have finite-precision rounding.

No use of these formulas changes the meaning of rights metadata, evidence provenance, or semantic verification. Exact arithmetic is not semantic proof.

## 7. Operational state machine and observability target

Use explicit lifecycle states for each request:

RECEIVED → INPUT_VALIDATED → RETRIEVING → EVIDENCE_VALIDATED → COMPOSING → OUTPUT_GUARDED → ATTESTED

Terminal alternatives: REJECTED, AMBIGUOUS, DEGRADED, ABSTAINED.

Recommended event names: request.accepted, retrieval.started, retrieval.completed, evidence.quarantined, rights.output_blocked, answer.rejected, attestation.issued. Metrics should record duration, counts and decisions only; do not put source text, secrets, internal file paths or full identifiers into telemetry labels. This state/event vocabulary is an architecture target; it must not be mistaken for an already deployed distributed telemetry bus.
## 8. Implementation boundary and remaining work

- The Python and browser output paths both enforce the five-state rights policy. The internal `moc.evidence.v2` retains source identifiers and paths for audit; public UI/export/logging sinks must continue to use the display-safe projection.
- The loopback bridge is opt-in, localhost-only, exact-Origin allowlisted and Bearer-token protected. It provides no file retrieval, source-ID lookup, all-lane diagnostic or download endpoint.
- Default HMAC keying is process-local; optional stable-key mode is configured outside the repository through `MOC_ATTESTATION_KEY_HEX` with a file-backed SQLite nonce registry. Rotation, OS-keystore integration and cross-runtime verifier acceptance remain open.
- CI emits an observational architecture audit for cyclomatic complexity, statically resolved coupling and source-pattern review. This is not full SAST/DAST, penetration testing or proof of ISO/NASA/OWASP conformity.
- DAST against a deployed target, independent security review, session rotation, OS-keystore/key-rotation policy and full cross-runtime semantic acceptance remain separate deliverables. The optional local process supervisor is implemented and tested, but must be explicitly launched by the user.


## 3. Unified deterministic cognitive dispatch

`moc/agent/cognitive_orchestrator.py` is the single dispatch boundary for the existing deterministic cognitive components. `MocLocalAgent` remains the authenticated request/runtime boundary and delegates the central cognitive stages through this orchestrator. Specialized engines remain independently testable implementation components; they are not separate agents or model identities.

The orchestrator composes perception, semantic interpretation, episodic context, planning, evidence assessment, curiosity, metacognitive review, developmental-cycle tracing, brain-state policy and typed graph reasoning. It does not duplicate retrieval scoring or evidence validation.

Authority boundaries remain explicit: Store v1.2 owns literary content and ranking; the education router and curricula own the educational lane; the cognitive graph supplies bounded relationship context; conversation memory is context only. Graph activation cannot add evidence or alter Store ranking. Semantic entailment remains unproven. The orchestrator is deterministic software composition, not biological consciousness or a generative model.

Regression coverage is in `tests/test_moc_cognitive_orchestrator.py`.


## Canonical cognitive unification

The authoritative cognitive design is [MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md](MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md). Python cognitive dispatch now flows through `CognitiveOrchestrator`; the browser/PWA remains a separate deterministic adapter. This is one logical Mộc identity with explicit runtime boundaries, not a claim that both adapters are one process or use identical ranking code. The old model-weighted single-inference description is superseded.
