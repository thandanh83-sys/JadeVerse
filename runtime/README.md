# Văn Hiến — Native AI Runtime

Văn Hiến is the only product identity. **Mộc** is its single native generative model (technical checkpoint identity: \`openmind-om0\`). Existing JavaScript literary analyzers remain deterministic domain capabilities; they are not separate generative models.

## Runtime boundary

- One local OM-0 model; no hosted inference API, provider key, cloud fallback or automatic model download.
- Node.js starts a private Python worker and exchanges JSON Lines over stdin/stdout.
- The worker does not expose an HTTP inference server.
- Conversation memory is stored locally in \`~/.van-hien/memory.json\` (override with \`VAN_HIEN_MEMORY_PATH\`).
- The GitHub Pages website cannot spawn a local Python process. This runtime is a local CLI foundation and is not silently wired into the public browser page.
- Audio, image and video inference are not enabled.
- The model implementation starts from random weights. A checkpoint must be trained and independently evaluated before Mộc can be considered useful.

## Install

Use Python 3.10+ and Node.js 20+. Install PyTorch in the Python environment selected for the runtime:

\`\`\`bash
python -m pip install -r runtime/requirements.txt
\`\`\`

## Check hardware and corpus readiness

\`\`\`bash
python runtime/model/om0_preflight.py
\`\`\`

## Train a native checkpoint

Use only a corpus you own or are licensed to use. The training manifest must document source, license/rights review, privacy review and file integrity.

\`\`\`bash
python runtime/model/openmind_lm.py train \\
  --data ./training-data/approved-corpus \\
  --manifest ./training-data/approved-corpus/manifest.json \\
  --output ./artifacts/openmind-om0.pt \\
  --steps 1000
\`\`\`

## Validate a checkpoint

\`\`\`bash
python runtime/model/openmind_lm.py status --checkpoint ./artifacts/openmind-om0.pt
\`\`\`

## Run Mộc locally

\`\`\`bash
node runtime/assistant.mjs --checkpoint ./artifacts/openmind-om0.pt
\`\`\`

Enter one message per line. The runtime prints one JSON response per input line. It also accepts JSON Lines with a \`text\` field. Stop input with EOF.

## Validate source without a checkpoint

\`\`\`bash
node --test tests/assistant-runtime.test.mjs
python -m compileall -q runtime/model
python runtime/model/openmind_lm.py --help
\`\`\`

## Imported knowledge and registries

\`data/ai/capability-catalog.json\` consolidates the source registries, reviewed prompt/skill references and provenance. Draft task bots are catalogued but not activated. No task bot, expert or registry entry may start another generative model.

Third-party vendored integrations, proxy configuration and external-model checkpoint fragments are deliberately not copied into the Văn Hiến runtime. The experimental Hybrid-MoE architecture remains deferred until its trainer, checkpoint schema, tests and benchmarks are integrated as one reviewed unit.
