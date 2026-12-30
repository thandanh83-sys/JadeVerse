# Mộc — Storage backend integration registry

**Status:** registry scaffold added; third-party adapters are not yet implemented or enabled.

## Purpose

Track every requested storage candidate in one place while preserving the current
Mộc runtime. This is an integration inventory, not a claim that all listed
products already work with JadeVerse.

## Registered candidates

| Backend | Intended experiment | Current status |
|---|---|---|
| SQLite/FTS5 | Canonical local store and current lexical retrieval | Production |
| Lux DB | KV, relational metadata, cache and vector experiment | Candidate only |
| ZapDB | Embedded KV experiment | Candidate only |
| LanceDB | Embedded vector retrieval | Candidate only |
| Qdrant | Vector retrieval service | Candidate only |
| SQLite-vec | SQLite vector extension | Candidate only |
| Chroma | Vector retrieval experiment | Candidate only |

## Hugging Face research lane

Hugging Face is a discovery and benchmark source, not a required runtime service.
The following public model repositories were discovered as possible *local,
pretrained embedding* experiments:

- `intfloat/multilingual-e5-small` — multilingual, includes Vietnamese, MIT.
- `intfloat/multilingual-e5-base` — multilingual, includes Vietnamese, MIT.
- `BAAI/bge-m3` — multilingual embedding model, MIT.
- `Xenova/multilingual-e5-small` — Transformers.js/ONNX build of multilingual-e5-small.
- `Xenova/bge-m3` — Transformers.js/ONNX build of BGE-M3.

These are model weights used for embedding inference, not training. They are
**not enabled or downloaded** by this registry. Mộc's current no-model-weight
runtime remains unchanged unless a separate decision explicitly approves an
optional local embedding lane. No Hugging Face hosted inference API is used.

Existing Hugging Face benchmark adapters remain separate from production data.
Benchmark corpora must stay isolated in temporary stores and must not become
literary evidence or persistent personal memory.

## Required adapter contract before activation

Each adapter must implement the same narrow storage boundary:

1. Open/close with explicit local configuration.
2. Upsert and delete by stable Mộc record ID.
3. Retrieve candidate IDs plus backend-native diagnostics.
4. Return original source IDs, metadata, and content hashes without rewriting provenance.
5. Report health, schema/version, and index state.
6. Fail closed: unavailable or corrupt backends must not silently produce empty evidence.
7. Never promote repository files, benchmark samples, or conversation memory into the literary evidence lane.

The adapter must not own literary ranking. Candidate retrieval may be delegated,
but the frozen Store v1.2 scorer remains the sole literary ranker. DataHub stays
mandatory and authoritative. Backend scores are not comparable to Store v1.2
scores and must not be mixed into its formula.

## Activation policy

- No automatic installation, network calls, model downloads, or backend activation.
- SQLite/FTS5 remains the default and fallback.
- Experimental backends are opt-in and isolated.
- No production dual-write until transaction, recovery, deduplication, and parity
  tests pass.
- Benchmark latency, Recall@k, MRR, RAM, disk size, cold-start time, recovery,
  and provenance integrity before selecting any backend.
- Remove or disable an adapter cleanly without data loss.

## Next implementation gate

Implement one adapter at a time against the contract, beginning with an embedded
backend. Add unit, failure-injection, migration, and retrieval-parity tests before
connecting it to UnifiedRetrieval. Do not modify Store v1.2 ranking constants.
