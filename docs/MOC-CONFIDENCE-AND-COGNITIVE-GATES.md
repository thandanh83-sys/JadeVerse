# Mộc: confidence tiers and cognitive gates

This document describes deterministic runtime controls. They are inspectable software functions, not biological consciousness or a claim that Mộc has subjective experience.

## Input and ambiguity

The existing `moc.input.v2` contract remains the single browser-to-Python boundary. It preserves `original_query`, `analysis_query`, `retrieval_query`, `exclude_ids` and typed `context_entities`; the loopback server and Python validator retain the 5,000-code-point limit.

Python's `AmbiguityDetector` re-checks demonstrative references against explicit entities and episodic context. A referent resolves only when exactly one typed candidate remains. A pre-classified ambiguous input is never silently downgraded. No candidate or multiple candidates leads to a clarification request.

## Working and episodic memory

`MemoryModel` stores a short episodic summary made only from recent intent labels and typed entity metadata. It does not copy prior answers into facts and cannot be passed to literary retrieval as evidence. The existing SQLite conversation lane remains separate from the literary knowledge store.

## Three evidence tiers

The tier is computed from the retrieved records and structural audits. When the requested facet is authorship, `authorshipStatus` must independently be `verified`; a record-level content verification cannot promote an unverified author attribution:

| Tier | Conditions | Runtime action |
| --- | --- | --- |
| **Đã xác minh nguồn** | Selected IDs resolve; the evidence contract is valid; claim validation is valid; no unresolved ambiguity or source conflict; mean `Q_verify = 1.0`; mean `C = 1.0`; every factual claim is mapped to an allowed source (or there are no factual claims). | Answer with source references and an explicit note that structural validation is not semantic proof. |
| **Cần đối chiếu dị bản/quy thuộc** | Structurally valid but degraded provenance; verification or completeness below 1.0; source conflicts; partially unmapped factual claims while at least one factual claim is supported; or an authorship question without explicitly verified `authorshipStatus`. | Preserve the evidence-bounded answer with a visible qualification; an unverified author name is not repeated as a fact. |
| **Chưa đủ bằng chứng** | No selected evidence; unresolved IDs; invalid evidence or claim contract; unresolved subject ambiguity; or factual claims exist but none has source support. | Abstain or ask for the missing title/author. |

`Q_verify` and `C` are calculated by the existing v1.2 helper functions in `store.py`. That file is unchanged. Its current completeness policy is authoritative: complete = 1.0, incomplete = 0.3, unknown = 0.1. Mean values are diagnostics; the highest tier additionally requires every selected source to be fully verified and complete, as expressed by the means equalling 1.0.

Claim coverage is:

`(supported claims + deterministically derived claims) / (supported + derived + unmapped factual claims)`.

Methodological/non-factual statements are excluded from the denominator. The claim audit still validates source IDs, paths, fields, and exact body spans. If all factual claims are unsupported, Mộc abstains; if some factual claims are supported but others remain unmapped, Mộc retains the bounded answer with a qualification. A partially supported claim set is never labeled fully verified. The decision is computed from the original candidate answer and is preserved when the displayed answer is re-audited, so replacing a weak draft cannot upgrade its own confidence.

The public response schema remains unchanged; the selected tier is expressed in the answer's visible status line and retained in the internal audit/attestation trace. The word **verified** in this tier refers only to structural source identity and claim-to-source mapping. `semantic_entailment` remains `not_proven`; neither self-consistency nor source identity proves that a literary interpretation is true.

## Graph and source identity

Typed-graph BFS already requires `verified = 1` on traversed edges (default two hops; path mode may use three). This implementation retains that restriction. No code in this change promotes an unverified edge.

The existing retrieval merge already orders exact-path identity first, then `source_record_priority`, then tier and score. That order is retained. The Store v1.2 retrieval equations are not modified.

## The 97 unresolved system-map entries

At the inspected `main` snapshot, `data/manifests/system-map.json` contains 97 unresolved references:

- 3 `blocked-work-reference` entries, all with `category-id-conflict`.
- 94 `non-verified-author-attribution` entries: 67 `missing-or-invalid`, 20 `anonymous`, 3 `disputed`, 3 `co-authored`, and 1 `unverified`.

These are not 97 missing file paths. The unresolved records describe catalogue/category conflicts and author-attribution states. The map builder intentionally does not create an individual `authored-by` edge unless the source record explicitly verifies authorship. The references therefore remain unresolved pending source-level human review; no ID, path, author, or Graph edge is invented or auto-approved.

## Feedback and OM-0

The existing feedback lane is auditable. Ratings are attached to a turn, the ranking adjustment remains bounded by the v1.2 feedback cap (±3.0), and the existing reset operation provides a rollback path; feedback does not edit source text, Graph verification, or model weights. Ranking changes must be assessed on a human-labelled held-out set using the existing retrieval evaluator (including MRR, Recall@K, and precision/false-positive diagnostics) before any policy change. There are no synthetic feedback rows or fabricated benchmark labels in this implementation.

OM-0 is not trained or activated by this change. Training remains gated on a human-approved corpus manifest, separate source documents for document-level holdout, sufficient train/validation tokens, and a passing hardware/corpus preflight. No external LLM or remote inference is added.

## Invariants

- `moc/agent/store.py` remains byte-for-byte unchanged.
- No external LLM, network inference, GPU requirement, or learned retrieval weights are introduced.
- Conversation memory is not literary evidence.
- Unverified graph edges are not traversed.
- Unknown facts and missing text are not reconstructed.
- A confidence tier is a response-control signal, not a measure of consciousness or semantic truth.
