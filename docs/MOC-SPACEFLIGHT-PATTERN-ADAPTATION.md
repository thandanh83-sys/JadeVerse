# Mộc — Spaceflight Architecture Pattern Adaptation

**Purpose:** adapt selected software-engineering patterns from F Prime, cFS and ESA TASTE to a local-first literary knowledge system. This document does not claim that JadeVerse is flight software, is CCSDS/ECSS compliant, or is certified under a NASA/ESA assurance process.

## 1. Applicability boundary

Mộc is a browser/PWA plus a Python local agent. It does not control spacecraft hardware, execute mission commands, or produce flight telemetry. Therefore, flight-specific protocol stacks, LEON CPU simulation, mission operations tooling and flight certification are not runtime dependencies.

The useful transfer is architectural: explicit component boundaries, typed interfaces, lifecycle states, command allowlists, event/audit records, deterministic failure behavior and traceable verification.

## 2. Pattern-to-Mộc mapping

| Reference pattern | Mộc adaptation | Acceptance evidence |
|---|---|---|
| F Prime component-based architecture | Keep the browser runtime, Python local agent, DataHub and output guard as bounded components with explicit contracts | Contract tests for input, evidence and attestation versions |
| F Prime ports/message interfaces | Browser-to-local-agent communication remains a versioned request/response boundary; no direct shared mutable process state | Schema validation, origin/session tests, malformed-message rejection |
| cFS commands/events/telemetry separation | Expose only allowlisted local operations; record security and lifecycle events separately from public answers | Tool-gateway deny-by-default tests and audit-log integrity tests |
| cFS fault containment | A failed critical retrieval or invalid evidence contract stops answer composition instead of silently degrading into unsupported claims | Degraded-mode and no-evidence regression tests |
| TASTE / MBSE topology modeling | Maintain a component/interface/state-transition model alongside implementation; use it to review changes before code generation or migration | Architecture review record and contract-parity tests |
| Strangler Fig modernization | Migrate one legacy route at a time behind adapters and preserve compatibility tests until removal | Route-level regression and rollback evidence |

## 3. Runtime lifecycle model

The intended local-agent lifecycle is:

1. **STOPPED** — no local bridge is listening.
2. **STARTING** — configuration, database and allowed browser origins are validated.
3. **READY** — loopback listener is active and the session endpoint is available.
4. **DEGRADED** — a non-fatal subsystem is unavailable; critical retrieval failures must still fail closed.
5. **STOPPING** — reject new work and close the listener cleanly.
6. **FAILED** — startup or an unrecoverable runtime invariant failed.

State changes must be explicit and auditable. A health response must not expose prompts, source text, file paths, internal IDs, credentials or raw exception details. The current HTTP bridge already enforces loopback binding, configured-origin checks, a session token, request-size limits and a narrow route set; a full lifecycle supervisor and durable cross-process attestation key remain separate implementation tasks.

## 4. Command, event and evidence boundaries

- **Commands:** only explicitly registered operations may be invoked. Retrieval is read-only; no arbitrary shell, filesystem write or code execution is implied by a programming capability.
- **Events:** security denials, validation failures, lifecycle transitions and integrity failures belong in the internal audit channel, not in literary evidence.
- **Evidence:** only records in the literary evidence lane may support public literary claims. Internal references may support maintenance and audit, never public answer content.
- **Attestation:** an HMAC response signature is an integrity signal within its configured key-management boundary; it is not proof of semantic truth, legal rights, trusted hardware or independent identity.

## 5. Standards and assurance claims

ISO/IEC 25010, NASA software architecture review guidance, OWASP guidance, CCSDS and ECSS are reference frameworks with different scopes. A mapping document or passing unit tests does not establish conformity. Any future conformity claim requires a defined version, applicable clauses, objective evidence, independent review and an explicit scope statement.

The source notes mention a 14-attribute NASA SARB model. This repository does not currently include a primary-source attribute catalogue or a verified traceability matrix for that exact set; no such 14-item checklist is invented here.

## 6. Implementation gates

- [x] Separate browser and Python runtime modules exist.
- [x] Versioned input/evidence/attestation contracts exist.
- [x] Loopback-only bridge and configured-origin/session checks exist.
- [x] Read-only/deny-by-default tool boundary and internal audit controls exist.
- [x] Browser-side restricted-source verbatim-output guard added.
- [x] Deterministic utility algorithms isolated from frozen Store v1.2.
- [x] Thread-safe runtime lifecycle state machine wired into bridge construction, health reporting and shutdown.
- [ ] Durable key management and cross-runtime attestation verification.
- [ ] Independent security assessment and clause-by-clause conformity evidence.
- [ ] Hardware/flight-specific protocols only if the product scope ever changes to require them.

