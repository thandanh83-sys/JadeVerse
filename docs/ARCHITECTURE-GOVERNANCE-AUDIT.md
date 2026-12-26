# JadeVerse / Mộc — Architecture Governance & Audit Plan

**Status:** controls and assessment criteria for the current main branch. A checklist entry is not a certification or proof of compliance.

## 1. Review viewpoints (BTABoK-style)

Maintain separate architecture views for stakeholder concerns:
- **Context / capability:** user journeys, literary-only scope, trust boundaries and external dependencies.
- **Functional:** orchestration, retrieval, evidence validation, rights gate, composition and attestation.
- **Information:** three evidence lanes, five rights states, provenance and retention.
- **Concurrency / runtime:** browser process, Python process, cancellation, sequencing and local persistence.
- **Deployment / operations:** static PWA, local agent launch, SQLite lifecycle, upgrades and recovery.
- **Security / assurance:** threats, authorization, output boundary, audit, supply chain and incident response.

Every view should state owner, source-of-truth files, assumptions, non-goals and verification evidence.

## 2. Quality model mapping

ISO/IEC 25010:2023 is used as a product-quality reference model, not as a claim of conformity. For each applicable characteristic, the project should record:
- a concrete usage scenario;
- a measurable acceptance threshold;
- a test or inspection method;
- the latest result and commit SHA;
- owner and unresolved risk.

For mission-style architecture reviews, NASA guidance recommends assessing quality attributes in the context of system requirements and recording alternatives, subsystem decomposition, dependencies, conformance measures, risks and change rationale. NASA SARB material describes a 14-attribute quality-attribute table; this project should use the applicable controlled checklist rather than invent or paraphrase the unavailable complete internal table.

Current candidate measures:
- reliability: success/failure rate by operation, failure recovery and data-integrity checks;
- performance efficiency: p50/p95 retrieval and end-to-end latency, memory footprint, indexed corpus size;
- security: unauthorized-lane rejection, rights-output block rate, secret/path leak regression tests;
- maintainability: module dependency direction, cyclomatic complexity trend and coupling reports;
- testability: contract parity, deterministic fixtures, branch/edge coverage and reproducible test commands;
- usability/interaction: ambiguous-query clarification rate, abstention clarity and accessible error states;
- safety: fail-closed behavior on unknown rights, provenance mismatch, invalid contracts and unavailable evidence.

These measures are proposed engineering metrics. They are not evidence that every metric is currently instrumented.

## 3. Security audit baseline

Use OWASP Top 10:2025 as the current web-risk awareness baseline, supplemented by code review and threat modeling. Cover at least:
- broken access control and cross-lane access;
- security misconfiguration and unsafe deployment defaults;
- software supply-chain and vulnerable component management;
- cryptographic failures and key lifecycle;
- injection, prompt injection and unsafe interpretation of untrusted corpus content;
- authentication/session boundaries if a networked Python bridge is introduced;
- logging, error messages and data leakage.

Existing controls on main include a deny-by-default local tool gateway, untrusted-content scanning, security playbooks, output attestation and regression tests. These do not replace SAST/DAST, dependency vulnerability scanning, penetration testing or an independent security review. Their presence must be verified by actual workflow steps and reports.

## 4. Forensic audit workflow

### Phase A — preparation
- define scope, target commit SHA, threat model and protected data classes;
- identify data owners, licence/permission records and permitted processing scope;
- snapshot manifests and test fixtures; preserve chain of custody for audit artifacts.

### Phase B — automated and manual analysis
- SAST and dependency/supply-chain scanning;
- DAST only against an authorized test deployment;
- static checks for eval/dynamic code, path traversal, unsafe deserialization and secret leakage;
- cyclomatic complexity and afferent/efferent coupling reports;
- contract parity and schema validation across JavaScript/Python;
- three-lane access tests and restricted/unknown rights-output tests;
- graph integrity, provenance and attestation replay/expiry checks.

### Phase C — findings and remediation
Each finding records severity, affected component, evidence, exploitability confidence, data impact, owner, fix commit and regression test. Do not auto-resolve source/author conflicts or downgrade a finding without recorded evidence.

## 5. Modernization strategy

- **Strangler Fig:** replace legacy routes behind an adapter and migrate one capability at a time; keep compatibility tests until the legacy path is retired.
- **Sovereign/local-first data:** keep literary corpus, internal references and memory local by default; explicitly authorize every outbound data flow.
- **Platform Engineering:** standardize test, lint, audit, release and rollback entrypoints; preserve a reproducible developer workflow.
- **Model-driven contracts:** keep one canonical schema for moc.input.v2, moc.evidence.v2 and moc.attestation.v1; validate generated fixtures in both runtimes.

## 6. Current implementation gaps to track

- The two runtime launchers are separate; a typed cross-process transport and lifecycle supervisor have not been demonstrated by the current code.
- The Python answer path has rights-aware output blocking and a public projection; equivalent rights handling must be applied and tested at every JavaScript/browser presentation boundary before calling the entire product vault-protected.
- The HMAC key is process-local. Durable verification or cross-runtime verification requires explicit key management and a threat model.
- Existing CI includes targeted Python/JavaScript regression suites and focused retrieval validation. This alone is not SAST/DAST or full ISO/NASA/OWASP conformity evidence.
- Formal complexity/coupling reports, a measured quality dashboard and independent security testing remain separate deliverables.

## References

- ISO/IEC 25010:2023 product quality model: https://www.iso.org/standard/25010
- NASA Software Architecture Review guidance (SWE-143): https://swehb.nasa.gov/spaces/SWEHBVC/pages/50888973/SWE-143+Software+Architecture+Review
- NASA software architecture quality-attribute guidance: https://swehb.nasa.gov/spaces/SWEHBVB/pages/32604329/7.07+-+Software+Architecture+Description
- OWASP Top 10 (current release page): https://owasp.org/projects/Top-ten
- IASA BTABoK — views and viewpoints: https://iasa-global.github.io/btabok/views.html
