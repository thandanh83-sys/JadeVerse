# Mộc — Master Architecture & Protected Literary Vault

**Status:** implementation map for the current main branch. It separates existing code from requirements that still need a transport or runtime implementation.

## 1. Runtime topology

| Runtime | Current responsibility | Evidence / status |
|---|---|---|
| JavaScript browser/PWA | MocAI orchestration, SmartInputParser, RagEngine, Native Mộc Core, DataHub adapter and presentation | Present in the web runtime |
| Python local agent | SQLite/FTS5 ingestion, Store v1.2, Unified Retrieval, graph, conversation memory, feedback, local security gateway and audit | Present in moc/agent |
| Shared contracts | moc.input.v2 and moc.evidence.v2 | Implemented on JS and Python sides with parity tests |
| Output attestation | moc.attestation.v1, HMAC-SHA256 | Versioned contract emitted by Python local agent; key remains process-local |

**Important topology boundary:** the repository currently has two separately launched runtimes. The browser launcher opens the static web application; Start-Moc-Agent.ps1 launches the Python process. The code reviewed on main demonstrates shared input/evidence contracts, but it does not demonstrate a single cross-process orchestrator or a production IPC/RPC bridge joining both runtimes. JavaScript MocAI orchestrates the browser path; MocLocalAgent orchestrates the local Python path. A typed local transport and lifecycle supervisor remain required before describing the pair as one operational master orchestrator.

## 2. Contracts

### moc.input.v2

Preserve original user input and normalize the shared fields: original_query, analysis_query, retrieval_query, request_query, subject_query, intent, entities, ambiguity_status, exclude_ids, context_entities, core_keyword, facet_query, and query_variants.

Validation requirements:
- Reject input above the existing 5,000 Unicode-code-point limit.
- Preserve the original query; never silently replace it with a normalized string.
- ambiguity_status must distinguish clear, detected, and not_evaluated.
- Conversation context can resolve a referent, but is not literary evidence.

### moc.evidence.v2

The local audit form records canonical IDs, source provenance, rights status, content availability, content verification, hashes, and evidence lane. It is an internal evidence/audit contract, not a user-display payload.

The public response projection deliberately omits record_id, canonical_id, source_id, source_path, repository_path, internal IDs, and reasoning traces. Source provenance remains in the local audit store.

### moc.attestation.v1

The Python local agent emits a versioned structure containing:
- algorithm: HMAC-SHA256
- request_id, one-use nonce, issued_at, expires_at
- answer_sha256, context_sha256
- signature

The HMAC key is generated in the running process. Verification is therefore scoped to that process and its TTL; this is an integrity/replay control, not a durable signature, hardware attestation, user identity proof, or external trust certificate. The ordinary public projection omits request_id, nonce and context digest.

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
