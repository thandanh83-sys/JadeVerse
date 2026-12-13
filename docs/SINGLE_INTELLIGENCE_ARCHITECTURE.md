# Mộc — Single Intelligence Architecture

**Decision:** Mộc has one AI identity, one canonical inference model, one shared conversation context and one runtime. It is not a federation of agents, bots, specialist AIs or model providers.

## 1. Core rule

`moc-native-model` is the only model allowed to perform generative reasoning in the canonical runtime. The same model handles understanding, reasoning, planning, explanation, coding, analysis and response generation. A request must never be handed to a second AI model, specialist bot, teacher model or cloud provider.

A model failure is reported as a local inference failure. There is no automatic model fallback.

This is a runtime architecture decision, not a claim that the current Mộc Native Model weights are already capable of every task. The checked-in Mộc Native Model implementation initializes randomly and still requires a trained, evaluated checkpoint.

## 2. One brain, many non-AI capabilities

The following are tools and data services owned by the same intelligence core. They do not have independent model identities and must not independently call generative models.

| Capability | Role | Allowed implementation |
|---|---|---|
| Reasoning and planning | The single Mộc Native Model model interprets goals and drafts plans | One canonical Mộc Native Model inference provider |
| Knowledge | Supply sourced facts and local documents | Search, indexes, databases and retrieval |
| Memory | Store and retrieve user-approved context | Local persistence, scoped records and retrieval |
| Mathematics and science | Execute exact calculations and validated procedures | Deterministic algorithms and numerical libraries |
| Programming | Inspect, generate and test code | The same Mộc Native Model model plus sandboxed developer tools |
| Prompt evaluation | Apply rubrics, identify defects and propose revisions | The same Mộc Native Model model plus deterministic validators |
| Audio/image/video | Không thuộc phạm vi AI hiện tại | **FROZEN** — không nhận diện, sinh, phân tích, định tuyến hoặc gọi model/adapter riêng |
| Tool execution | Perform authorized local actions | Capability handlers behind policy, approval and audit |
| Safety and governance | Enforce boundaries and validate actions | Deterministic policy code; never a second AI decision-maker |

capability, bot, expert, skill and prompt registries may remain as **capability metadata** or deterministic handlers. They are not independent assistants. Their outputs are tool results returned to the one core; they cannot create their own sessions, model calls, parallel personas or separate final answers.

## 3. Canonical architecture

```text
Applications / CLI / Local API
             |
     One authenticated ingress
             |
       OPENMIND CORE
             |
   One shared context + memory
             |
    One Mộc Native Model inference runtime
             |
    Single reasoning / planner
             |
   Capability registry (tools only)
    |       |        |        |
 Knowledge Memory  Compute  Local I/O
    |       |        |        |
    +-------+--------+--------+
             |
   Deterministic validation / policy
             |
       One final response
```

Every user request enters the same runtime. The core may call several deterministic tools during one task, but those calls are not separate AIs. Tool results return to the same context and the same model, which remains responsible for the final synthesis.

## 4. Runtime rules

1. Only `moc-native-model` may be registered as a generative model.
2. Only one native local model provider is active.
3. All generative calls use the same provider, checkpoint, system policy and session context.
4. No Master Council, secondary Master, bot-to-bot collaboration, specialist model, teacher inference, model ensemble or model fallback is permitted in the canonical runtime.
5. capability and bot modules may expose deterministic functions as tools; they may not instantiate models or call external AI APIs.
6. Tool execution is bounded and returns evidence/results to the core. Tools do not decide the final answer.
7. Writes, code execution, device control and other side effects remain behind Hostcapability authorization, approval and audit.
8. When a capability is not installed or not verified, the core reports that limitation instead of delegating to another AI.
9. No network AI endpoint, API key or hosted inference service is accepted.
10. Training, evaluation and inference remain separate lifecycle stages. A training script does not prove model capability.

## 5. Modality scope — frozen

The current product scope is **text-only**. Audio, image and video are explicitly frozen because the current Mộc Native Model runtime cannot support them reliably as one intelligence core.

While frozen, Mộc must not:
- accept audio/image/video as AI input or claim to understand their contents;
- provide speech recognition, speech synthesis, image understanding, image generation or video analysis;
- register or invoke Whisper, Piper, VLM, video-frame, image-generation or other modality-specific model/provider adapters;
- create new modality APIs, workers, services, model IDs or background pipelines.

Existing registries, adapter code, experiments and catalog entries are reference material only. They remain disabled and are not product capabilities. A file upload or a valid asset reference does not make a modality supported. Requests requiring these modalities must return a clear unsupported/frozen result rather than being routed to another model.

Reopening this scope requires a separate architecture decision. The guardrail remains one AI: any future multimodal capability must be native to the same core/checkpoint, not delegated to independent specialist models or APIs.

## 6. Current implementation changes

The canonical generative runtime now constructs one `MộcMaster` from `createMộcMaster()`, not the previous multi-Master network. It keeps one local Mộc Native Model provider and the shared GenerativeConversation. Legacy bot collaboration and independent-master methods are disabled or mapped to the single planner.

The compatibility property name `masterCouncil` remains in parts of the runtime API to avoid a broad breaking change; it now holds the one primary `MộcMaster` in the default composition. It does not mean that multiple Masters are running.

The runtime still has deterministic registries, capability modules and governance services. Their presence does not imply multiple AI models.

## 7. Verified limitations

- No trained general-purpose Mộc Native Model checkpoint is committed in this repository.
- The default Mộc Native Model configuration is a small byte-level text model with a short context window; it is not yet suitable for the full intended workload.
- No benchmark evidence establishes ChatGPT/Gemini-level capability.
- Audio, image and video are intentionally frozen and are not current product capabilities.
- The current memory subsystem is not proof of complete, durable, cross-session personal memory.
- A passing unit test or CI workflow proves code behavior under test, not general intelligence or air-gapped operation on every host.

## 8. Acceptance criteria

The single-intelligence design is complete only when all of the following are demonstrated:

- Runtime inspection shows exactly one active generative model ID and one provider.
- All generated plans, explanations, code and task responses use the same checkpoint.
- No agent, bot, expert or capability module can create an independent model client.
- Automated tests reject multiple model IDs, secondary providers, external inference transports and bot-to-bot model execution.
- Prompt evaluation and all imported workflows call the same core.
- The single model passes held-out Vietnamese and multilingual benchmarks, reasoning tests, coding tests, structured-output tests and adversarial safety tests.
- Audio/image/video remain disabled unless a separate scope decision reopens them; no modality readiness is implied by catalog metadata.
- A real offline test with outbound network blocked passes after local assets and dependencies are installed.
- Model quality claims are based on recorded benchmark results, not architecture declarations.

Until these criteria pass, describe Mộc as a single-core local AI runtime under development, not as a completed all-capable AI.
