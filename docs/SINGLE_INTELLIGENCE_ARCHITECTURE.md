# Mộc — Single Intelligence Architecture

> **Superseded:** this file's earlier decision to require `moc-native-model` as the canonical generative inference runtime conflicts with the current deterministic, zero-model-weight architecture. The authoritative architecture is now [MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md](MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md).

## Current decision

Mộc has one logical identity and one deterministic, evidence-bounded cognitive policy. The canonical Python cognitive dispatch is `moc/agent/cognitive_orchestrator.py`; `MocLocalAgent` is its request/runtime boundary. The browser/PWA remains a separate deterministic execution adapter using `AgenticRagPlanner`, `RagEngine` and `NativeMocCore`. The two adapters share versioned request/evidence contracts but are not one process and do not share a proven identical ranking engine.

The canonical core does not require external LLMs, generative model weights, GPU acceleration or remote inference. OM-0 / Mộc Native Model source remains isolated experimental material and is not loaded or invoked by the canonical dispatch.

## Core invariants

1. One logical Mộc identity; no parallel personas or specialist AI agents.
2. Deterministic, inspectable cognitive operations; no claim of biological consciousness.
3. Store v1.2 is frozen and authoritative for literary content retrieval/ranking.
4. Educational curriculum, literary evidence, internal repository files and conversation context remain separate lanes.
5. Graph context cannot add evidence or modify Store ranking.
6. Semantic entailment is not claimed as proven.
7. Rights, provenance, identity, output validation and tool policy remain mandatory.
8. New cognitive components are routed through the unified orchestrator and covered by regression tests.

Any future proposal to activate model weights or change the runtime authority must first update the canonical architecture and pass a separate acceptance review.
