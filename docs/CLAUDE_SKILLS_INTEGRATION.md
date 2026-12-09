# Claude-Skills integration into Mộc

## Pinned source
- Upstream: https://github.com/borghei/Claude-Skills
- Branch: `main`
- Pinned commit: `8af464db1719d78007b18bb60079f805ab857739`
- Source Git tree: `8af464db1719d78007b18bb60079f805ab857739`
- Submodule path: `third_party/claude-skills/`
- Source inventory: 9663 tree entries, 7589 file/symlink blobs, 74.70 MiB.
- Upstream inventory: 411 skills / 21 domains / 16 domain-agent definitions.
- Mộc active selection: 91 skills / 11 domains / 5 compatible domain-agent templates.
- Selected tool inventory: 273 Python source files (from 1,099 upstream); 6 built-in subagents; 27 slash-command files; 6 CI workflow templates; 10 standards documents.

## Import method
The complete upstream repository is pinned as a Git submodule at `third_party/claude-skills/`. This preserves the complete source tree without copying 75 MB of duplicate files into the Văn Hiến Git object database. The exact commit is pinned in the parent repository's gitlink; `.gitmodules` identifies the upstream URL. Initialize it with `git submodule update --init --recursive`. CI jobs that need the source must checkout with submodules enabled.

## Mộc ownership and execution
- Mộc remains the sole production orchestrator.
- Imported skill definitions are knowledge/procedure packages owned and selected by Mộc.
- Agent definitions are supervised workflow templates, not independent runtime agents.
- Subagents are source definitions retained for adaptation; they do not execute autonomously.
- Python scripts are source code, not browser-executable tools. They require dependency, input/output, filesystem, subprocess and security review before a host adapter may invoke them.
- Slash commands and CI workflows are retained as source templates. They are not automatically enabled by being vendored.
- Existing native capability registry is preserved; no duplicate production capabilities are created.

## AI/model distinction
This repository is a skills, prompts, agent definitions, scripts and workflow library. It does not itself supply a trained language-model checkpoint or inference engine. Imported prompt/agent content can guide Mộc, but cannot be described as model training or fine-tuning.

## Verification boundary
Source pinning is not production activation. Each skill/tool/workflow must be audited, mapped to a Mộc capability, given a native adapter where needed, and tested with positive, negative, malformed-input and regression cases. High-stakes outputs require domain-specific verification and source attribution.

## License
The upstream `LICENSE` is available at `third_party/claude-skills/LICENSE` after submodule initialization. It combines MIT with Commons Clause License Condition v1.0. Preserve copyright and license notices; the Commons Clause restricts selling or repackaging the software or a service whose value derives substantially from it.


## Runtime bridge implemented — 2026-12-09

The first Mộc-owned execution bridge is now present:

- `js/ai/claude-skills-runtime.js` loads the imported index, discovers skills by full domain-path ID, and loads their Markdown guidance from the same-origin static bundle.
- `MocAI` exposes `listImportedSkills()`, `runImportedSkill()`, `listImportedAgents()`, `runImportedAgentWorkflow()`, and `getImportedSkillStatus()`.
- Agent definitions run only as supervised workflow prompts under Mộc. No independent agent runtime is created.
- `tools/build_claude_skills_bundle.py` exports the indexed skill packages, agent definitions, subagents, commands, standards, workflow templates and Python source into the generated same-origin static asset bundle during deployment. The raw submodule checkout is removed from the published workspace after bundling.
- The runtime bridge accepts only same-origin bundled Markdown paths. It does not execute Python, shell commands, scripts, or external side effects. Skills declaring Python tools report that separate host adapters are not connected.
- Generative skill/agent execution requires an attached local Ngọc Thanh model. The production catalog currently reports no connected model; calls return `LOCAL_MODEL_NOT_CONNECTED` rather than synthesizing a success result.
- This is a prompt/workflow execution bridge, not proof that all 1,099 Python tools have been ported or that all 411 skills have native deterministic implementations. Per-tool adapters and domain-specific verification remain future work.

Validation:
- JavaScript syntax and relative-import checks passed for the runtime bridge.
- Claude-Skills bundle-builder unit tests passed.
- Claude-Skills runtime tests passed for discovery, local-model gating, local-only dispatch, supervised-agent handling and unsafe-path rejection.
- The full JavaScript regression suite still has two unrelated failures in existing poem-reflection/orchestrator tests; the newly added Claude-Skills tests passed. The runtime CI run is therefore not green.
- The deploy workflow's bundle-build, preflight and Pages publish steps completed successfully; its overall run was later cancelled by the deploy concurrency group after a newer push.


## Curated selection for Mộc — 2026-12-09

The active Mộc index and generated deployment bundle now retain **91 of 411** upstream skill packages. The other **320** are excluded from Mộc's active index and published bundle; the complete pinned upstream submodule remains intact for attribution, reproducibility and possible later reassessment.

Retained domains and counts:
- Engineering and Mộc/Văn Hiến platform quality: 43
- Project planning, discovery and QA: 14
- Product/UI/UX design and research: 12
- Data analysis and evidence presentation: 5
- Documentation formats: 4
- Markdown/HTML publishing: 4
- Workflow and handoff: 3
- Research and literature review: 2
- Knowledge operations/process mapping: 2
- Editorial copy-editing: 1
- Learning workspace: 1

The selection prioritizes the existing Mộc scope: literary knowledge, poetics, history, literary analysis, character analysis, comparison, translation, evidence-based research, language processing, learning, knowledge management, documentation, and engineering support for Văn Hiến. It excludes unrelated sales, finance, HR, legal-specialist, executive-advisory, marketing-growth and vertical-industry packages.

The five retained domain-agent templates are `cs-tech-lead`, `cs-design-lead`, `cs-product-manager`, `cs-ux-researcher`, and `cs-data-analyst`; each has all of its declared skill dependencies present in the selected index. Eleven other domain-agent templates are excluded from the active Mộc catalog because their dependencies are outside this selection. The six generic built-in subagent source definitions remain inventoried as supervised templates.

The Python source list is reduced from 1,099 to 273 files by taking only Python files belonging to retained skill packages. These remain source files, not browser-executable tools. No Python tool has been activated by this curation.

Selection is a scope filter, not proof of production readiness. All 91 retained skills still require per-skill review, approved native/host adaptation where needed, and regression tests before being described as fully executable Mộc capabilities.
