# Flight-software architecture patterns — reference only

**Purpose:** translate selected NASA/ESA flight-software architecture ideas into review criteria for JadeVerse/Mộc. JadeVerse is not flight software, does not execute F Prime/cFS/TASTE, and makes no claim of flight qualification, CCSDS/ECSS compliance, or certification.

## 1. F Prime (F´) — components, typed ports and topologies

F´ models behavior as components with typed ports and explicit topologies. Components encapsulate behavior; communication should pass through declared ports. The framework distinguishes commands, events, telemetry and parameters.

Mộc translation:
- Treat InputUnderstanding, UnifiedRetrieval, EvidenceValidation, RightsGate, TextComposer, OutputAttestor and presentation as bounded components.
- Define typed input/output contracts at every boundary; avoid hidden cross-module calls.
- Separate request commands from diagnostic events and telemetry.
- Use test doubles for DataHub, SQLite and output sinks so components can be tested in isolation.

Review questions:
1. Is every cross-component call represented by a documented contract?
2. Are cancellation, timeout, malformed payload and partial failure behaviors explicit?
3. Can each component be tested without starting the complete application?

## 2. NASA core Flight System (cFS) — layered runtime and platform abstraction

NASA describes cFS as a layered, reusable framework built around core Flight Executive (cFE), OS Abstraction Layer (OSAL), and Platform Support Package (PSP), with mission applications layered above them.

Mộc translation:
- Keep retrieval/storage services behind adapters so SQLite and browser DataHub details do not leak into orchestration policy.
- Keep operating-system and filesystem concerns at the Python local-agent boundary.
- Model ingestion, query, feedback and maintenance as distinct commands with explicit impact and authorization.
- Record structured events for quarantine, denied tool invocation, validation failure and attestation issuance.
- Use a requirements-to-test trace for each externally visible operation.

NASA's cFS Test Framework demonstrates JSON-driven tests, plugin-based test instructions and command/telemetry-aware integration testing. Mộc can adopt the test-specification pattern without claiming to use CTF.

## 3. ESA TASTE — model-based interface and deployment views

TASTE is an ESA-originated open-source MBSE toolchain using formal interface and behavior descriptions, including AADL, ASN.1 and SDL. Current toolchain descriptions include Space Creator and Kazoo; historical integrations and tool names vary by generation. The transferable idea is that architecture, data interfaces and deployment views should be modeled before generating integration glue.

Mộc translation:
- Maintain a model of the two runtimes, their responsibilities, process boundary and allowed data flows.
- Version the JSON contracts and validate them at both runtime boundaries.
- Document which runtime owns each state store and which data may cross the boundary.
- Model failure/timeout/cancel transitions, not only the happy path.
- Generate or validate contract fixtures from one canonical schema to prevent JS/Python drift.

## 4. Mộc command/event/telemetry dictionary

| Kind | Examples | Data boundary |
|---|---|---|
| Commands | ask, search, ingest, feedback, audit | Typed arguments, explicit authorization and bounded impact |
| Events | request.accepted, evidence.quarantined, rights.output_blocked, answer.rejected | Decision metadata and digests; no raw protected text |
| Telemetry | retrieval latency, candidate count, validation outcome, lane counts | Aggregates only; do not use paths, source text, IDs or secrets as labels |
| Parameters | Store v1.2 constants, graph bounds, output policy switches | Version-controlled and reviewed; frozen scoring parameters cannot drift silently |

## References

- NASA JPL F Prime overview and component/port/topology model: https://fprime.jpl.nasa.gov/latest/docs/user-manual/overview/03-port-comp-top/
- F Prime functional services (commands, events, telemetry, OSAL): https://fprime.jpl.nasa.gov/latest/docs/reference/system-functional/
- NASA Goddard cFS architecture catalog: https://etd.gsfc.nasa.gov/capabilities/core-flight-system/catalog/
- NASA CFS Test Framework technical record: https://ntrs.nasa.gov/citations/20210009725
- ESA TASTE project overview: https://www.essr.esa.int/project/taste
- TASTE current toolchain overview: https://www.taste.tools/
