# Mộc Hierarchical AI Ecosystem

## Status and scope

This architecture introduces application-level specialist AI groups under Mộc. It does not create independent language models, remote inference services, background agents, or separate user-facing identities. Specialist groups are controlled execution boundaries over existing registered capabilities and Mộc-owned internal modules.

## Authority hierarchy

```text
MỘC — AI TRƯỞNG / ROOT MASTER
├── Master Trường — hỗ trợ quản trị, audit và báo cáo
├── AI Văn học — Master Văn học
│   └── literature, poetics, character, khuc-tan-thuong, goi-mo, fortune
├── AI Ngữ liệu — Master Ngữ liệu
│   └── knowledge, history
├── AI Học thuật — Master Học thuật
│   └── analysis, comparison
├── AI Kiểm định — Master Kiểm định
│   └── verification
├── AI Suy luận — Master Suy luận
│   └── inference (chỉ gọi local model adapter do Mộc quản lý)
├── AI Ngôn ngữ — Master Ngôn ngữ
│   └── translation (đang giới hạn, chưa có bộ máy dịch thực)
└── AI Game — Master Game
    └── games (hiện điều hành trò chơi văn học đã có)
```

Mộc remains the only root coordinator and can invoke every registered capability and internal module through its existing gateway. Each specialist group can execute only the modules and methods explicitly assigned to that group. Specialist Masters manage their own group's module bundle but cannot dispatch to other groups, change permissions, or invoke Mộc's root controls. Master Trường reports to Mộc and provides audit/report functions only. Mộc can call this support Master; the Master has no authority to assign tasks to specialist AIs or change their permissions.

## Execution contract

1. User requests enter through the existing Mộc production route.
2. Mộc chooses whether specialist delegation is useful.
3. Mộc calls `MocAI.delegateToAI(agentId, moduleId, methodName, args, options)`.
4. The ecosystem checks the specialist's module allowlist and the registered method.
5. Execution is performed through `MocAI.invokeCapability`; specialist code never calls capability implementations directly.
6. Results and denials are written to a bounded audit log and returned to Mộc.
7. Mộc remains responsible for final verification, synthesis and user-facing output.

Production integration: every call to a capability owned by a specialist group is automatically routed through that group's Master by `MocAI.invokeCapability()` and `MocAI.invokeCapabilitySync()`. System capabilities not assigned to a specialist remain under Mộc's direct gateway. `MocAI.delegateToAI()` is also available for explicit Mộc-directed delegation.

## Operational availability

- AI Suy luận is wired to `MocAI.invokeLocalModel()` and accepts only the tasks `moc-response`, `literary-analysis`, `reasoning`, `analysis`, `compare`, `summarize`, `classify`, `extract-claims` and `check-consistency`. It uses only a local adapter attached by Mộc. The repository does not establish that a trained, independently evaluated checkpoint is available; without an attached model the module returns `unavailable`.
- AI Game wraps the existing `MocAI.games` API. The current implementation is specifically a literature-game engine; it is not yet a general-purpose game engine.
- AI Ngôn ngữ owns `translation`, but that capability is explicitly marked `limited`: it recognizes requests and reports that no verified offline translation engine/corpus is available. It must not claim to produce real translations.

## Verification boundary

The verification specialist currently wraps Mộc's existing structural result-contract check and capability-registry validation. These checks confirm output shape, registered evidence identifiers and registry consistency; they do not independently prove that every factual claim is true.

## Security and runtime boundary

The hierarchy is an application-level permission boundary inside the existing JavaScript runtime. The seven groups are not seven independent LLMs or separate model processes. It prevents normal specialist APIs from accessing unassigned modules and prevents subordinate objects from receiving root dispatch controls. It is not process isolation against arbitrary code executing in the same page/runtime. No independent model or remote AI API is created.

## Tests

Run the targeted tests with Node.js 22:

```bash
node --test tests/moc-ai-ecosystem.test.mjs
```
