# Văn Hiến — AI Runtime Architecture

Văn Hiến is the product identity and **Mộc** is its user-facing AI identity. The runtime backend depends on the execution environment:

- **Public website (GitHub Pages):** a pretrained `Qwen2.5-0.5B-Instruct` GGUF model through Wllama/WebAssembly. This is the browser runtime documented in [`js/runtime/README.md`](../js/runtime/README.md).
- **Local research CLI:** the experimental OM-0 architecture in this directory. It still requires a trained and independently evaluated checkpoint before it can generate useful responses.

The two backends are not started together. Existing JavaScript literary analyzers remain deterministic domain capabilities; they are not separate generative models.

## Native CLI runtime boundary

The sections below describe **only** the local OM-0 CLI runtime:

- One local OM-0 model; no hosted inference API, provider key, cloud fallback or automatic model download.
- Node.js starts a private Python worker and exchanges JSON Lines over stdin/stdout.
- The worker does not expose an HTTP inference server.
- Conversation memory is stored locally in `~/.van-hien/memory.json` (override with `VAN_HIEN_MEMORY_PATH`).
- GitHub Pages cannot spawn a local Python process. This native runtime is a local CLI foundation and is not wired into the public browser page.
- Audio, image and video inference are not enabled.
- The model implementation starts from random weights. A checkpoint must be trained and independently evaluated before this native OM-0 model can be considered useful.

## Browser deployment

The public website uses the separate browser runtime in `js/runtime/`. It starts only after the visitor activates a feature that needs generation. Wllama runs inside a Web Worker; the model is fetched from Hugging Face on first use and cached by the browser runtime. No Python process or server-side inference endpoint is involved.

The initial model download is approximately 491 MB. Browser runtime details, pinned dependencies, licensing and device limitations are documented in [`js/runtime/README.md`](../js/runtime/README.md).

## Install the native CLI

Use Python 3.10+ and Node.js 20+. Install PyTorch in the Python environment selected for the runtime:

```bash
python -m pip install -r runtime/requirements.txt
```

## Check hardware and corpus readiness

```bash
python runtime/model/om0_preflight.py
```

## Train a native checkpoint

This command is for the experimental OM-0 CLI path only. Use only a corpus you own or are licensed to use. The training manifest must document source, license/rights review, privacy review and file integrity.

```bash
python runtime/model/openmind_lm.py train \
  --data ./training-data/approved-corpus \
  --manifest ./training-data/approved-corpus/manifest.json \
  --output ./artifacts/openmind-om0.pt \
  --steps 1000
```

## Validate a checkpoint

```bash
python runtime/model/openmind_lm.py status --checkpoint ./artifacts/openmind-om0.pt
```

## Run the native CLI locally

```bash
node runtime/assistant.mjs --checkpoint ./artifacts/openmind-om0.pt
```

Enter one message per line. The runtime prints one JSON response per input line. It also accepts JSON Lines with a `text` field. Stop input with EOF.

## Validate native source without a checkpoint

```bash
node --test tests/assistant-runtime.test.mjs
python -m compileall -q runtime/model
python runtime/model/openmind_lm.py --help
```

## Imported knowledge and registries

`data/ai/capability-catalog.json` consolidates source registries, reviewed prompt/skill references and provenance. Draft task bots are catalogued but not activated. No task bot, expert or registry entry may start another generative model.

Third-party vendored integrations, proxy configuration and external-model checkpoint fragments are deliberately not copied into the native OM-0 runtime. The experimental Hybrid-MoE architecture remains deferred until its trainer, checkpoint schema, tests and benchmarks are integrated as one reviewed unit.
