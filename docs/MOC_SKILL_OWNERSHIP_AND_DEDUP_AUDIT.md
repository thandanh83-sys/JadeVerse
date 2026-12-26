# Mộc — Repository Deduplication and Skill Ownership Audit

**Snapshot:** `main` at `ac3134cf1108b8dbbed54e3a3cd906e4087f08a3`  
**Scope:** Git-tracked repository inventory, exact blob identity, skill registries, Mộc orchestration boundaries, DataHub and Store constraints.

## 1. Repository inventory and duplicate classification

The recursive Git tree contains **663 file entries** and **107 directory entries**. The tree response was complete (`truncated=false`).

Exact Git blob comparison found **49 identical-file entries**, all of them empty `.gitkeep` placeholders in distinct data directories. They are directory-preservation markers, not duplicate application code. They must remain in place.

After excluding those placeholders, no exact duplicate blob groups were found in the tracked tree.

Repeated basenames are not evidence of duplicate content. Examples include:

- `data/van/tac-gia/danh-muc.json`, `data/van/tac-pham/danh-muc.json`, and `data/van/the-loai/danh-muc.json`: three different catalogues.
- `data/van/tac-pham/danh-gia/**` and `data/van/tac-pham/van-ban/**`: paired but different record layers. Assessment/metadata records and source-text records share canonical work IDs but have distinct schemas, verification states, source paths, and responsibilities.
- `js/ai/capabilities/fortune.js` and `js/ai/capabilities/tasks/fortune.js`: capability implementation versus task route.
- `js/ai/capabilities/index.js`, `js/ai/capabilities/tasks/index.js`, and `js/network/index.js`: separate registries/facades.
- `js/search.js` and `js/ai/capabilities/tasks/search.js`: application search engine versus a Mộc task adapter.

**Decision:** do not physically merge these files. Preserve distinct schemas and runtime boundaries; consolidate only their public routing and shared behavior.

## 2. Skill corpus and native Mộc mapping

The pinned upstream Claude-Skills inventory contains 411 source packages. The curated Mộc worklist retains 91 packages across 11 domains and excludes 320 packages outside the declared Mộc scope.

The 91 retained source skills resolve to **79 canonical native JavaScript handlers**. Twelve source-skill groups are deliberately consolidated into shared handlers; the source aliases preserve provenance and distinct modes where required. There are zero pending native ports in the curated 91-skill worklist.

The product runtime does not load or execute upstream `SKILL.md`, Python tools, slash commands, prompts, or external agents. The pinned source is a development reference only. Native JavaScript handlers live in `js/ai/skills-engine.js` and `js/ai/native-skills/**`, and Mộc exposes them through `MocAI`.

The separate literary capability/task registry in `js/ai/capabilities/**` is not a duplicate of the cross-domain native skill engine. It owns the literary-domain contracts and routes. Both are subordinate to the single `MocAI` facade.

## 3. Mộc ownership and routing

The canonical public native-skill surface is:

- `MocAI.listSkills()`
- `MocAI.getSkillInfo(skillId)`
- `MocAI.invokeSkill(skillId, input)`

The older `listNativeSkills`, `getNativeSkillInfo`, and `runNativeSkill` names remain compatibility aliases. The 11 literary capabilities and their task routes continue through Mộc's existing `MocCapabilityRegistry`, `MocTaskRegistry`, `invokeCapability`, and `invokeTask` paths.

Specialist groups in the JavaScript ecosystem remain subordinate modules selected and coordinated by Mộc; they are not independent production orchestrators or independent language models.

## 4. Internal defensive skills

The six internal security playbooks are not literary corpus records. Their Markdown remains inert documentation; runtime behavior is implemented in `moc/agent/security.py` and exposed only through Mộc's local-agent API:

1. indirect prompt-injection inspection;
2. deny-by-default tool authorization;
3. sensitive-content redaction;
4. static CI/CD supply-chain review;
5. output integrity attestation;
6. plan-only incident response.

These capabilities do not enable shell execution, network access, filesystem writes, credential use, or automatic incident remediation. A security finding is a review signal, not proof of compromise.

## 5. Runtime and data boundaries that must not be collapsed

- Keep `moc/agent/store.py` at **Store v1.2-FINAL-MASTER** unchanged.
- Keep DataHub mandatory ON in website RAG, benchmark, and acceptance paths.
- Keep browser JavaScript RAG/DataHub and the Python 3.12 local agent as separate runtime adapters under Mộc. They do not share an executable process and should not be merged into one monolithic file.
- Keep `knowledge` literary evidence separate from `internal_files` repository indexing.
- Keep exact source IDs, source paths, provenance, and verification status; do not deduplicate data records by basename alone.
- Do not create a PR; changes are committed directly to `main`.

## 6. Acceptance requirements

A successful code change is not accepted solely because it is registered. CI must verify:

- all 91 curated source skills resolve to one of the 79 canonical imported handlers;
- all 12 merge groups and their source aliases resolve correctly;
- all native skill handlers are owned by Mộc and are callable through the unified facade;
- the six internal security capabilities pass positive, negative, malformed-input, and fail-closed tests;
- existing literary capability/task registry tests remain green;
- DataHub remains enabled in all RAG/benchmark cases;
- Store v1.2 mathematical implementation remains unchanged.

This audit distinguishes verified inventory facts from runtime claims. No global capability or security guarantee is inferred from metadata alone.
