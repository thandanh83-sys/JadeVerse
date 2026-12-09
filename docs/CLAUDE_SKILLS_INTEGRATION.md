# Claude-Skills integration into Mộc

## Pinned source
- Upstream: https://github.com/borghei/Claude-Skills
- Branch: `main`
- Pinned commit: `8af464db1719d78007b18bb60079f805ab857739`
- Source Git tree: `8af464db1719d78007b18bb60079f805ab857739`
- Submodule path: `third_party/claude-skills/`
- Source inventory: 9663 tree entries, 7589 file/symlink blobs, 74.70 MiB.
- Manifest: 411 skills / 21 domains / 16 domain-agent definitions.
- Tool inventory: 1,099 Python tools; 6 built-in subagents; 27 slash-command files; 6 CI workflow templates; 10 standards documents.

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
