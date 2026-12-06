# Mộc — browser-local inference runtime

Mộc uses one pretrained GGUF model through the official Wllama WebAssembly runtime. The poem generator and RAG question-answering path share one lazy `MocAI` client and one Worker per page; model initialization is reused and all generations are serialized through the client.

## Pinned components

- Engine: \`@wllama/wllama@4.0.0\`, loaded as an ES module from jsDelivr. Upstream license: MIT.
- Model: \`Qwen/Qwen2.5-0.5B-Instruct-GGUF\`
- Model file: \`qwen2.5-0.5b-instruct-q4_k_m.gguf\`
- Model file size reported by Hugging Face: 491,400,032 bytes (about 491 MB).
- Model repository license tag: Apache-2.0.

## Runtime behavior

1. The page does not create a Worker or download model weights during startup.
2. Clicking **Một Bài Thơ Cho Hôm Nay** dynamically imports the small client module.
3. The client creates a module Worker. Only then does the Worker import Wllama and load the model.
4. Wllama downloads the GGUF from Hugging Face and caches model data in browser storage (\`allowOffline: true\`).
5. Daily-poem tokens stream into the existing quote elements using `textContent`; natural-language question tokens stream into the existing Hỏi Đạo result area, then the final result is rendered through `OutputAI`.
6. Before generation, the Worker calls Wllama `tokenize()` for the system prompt and user prompt, then reserves 96 tokens as a conservative allowance for the chat template and 256 tokens for the response. The template allowance is an estimate, not an exact token count of the serialized chat format. Requests whose estimated total exceeds the 2,048-token context are rejected with an explicit message.

No inference API, API key, Python process or server-side model is used. Model inference runs on the visitor's device. The first use requires an internet connection and about 491 MB of model transfer unless the model is already cached. The Wllama package and WASM binary are pinned to jsDelivr 4.0.0 and are fetched when the Worker starts.

## Git and storage policy

The GGUF weight file is intentionally **not committed** to this repository. A nearly 500 MB model would make normal source checkout, history and deployment unnecessarily large. The browser fetches it from the official Hugging Face model repository and lets Wllama manage its local cache. \`assets/models/README.md\` records this choice.

## Device and browser notes

- Use the site over HTTPS (GitHub Pages) or localhost; \`file://\` is not supported.
- Wllama uses WebGPU when available and a WebAssembly CPU path otherwise.
- GitHub Pages does not provide custom COOP/COEP headers, so cross-origin-isolated multi-thread mode must not be assumed. This small model is configured with a 2,048-token context to reduce memory use.
- Performance and availability vary by browser, device memory, GPU support and available storage. The 0.5B model is a lightweight starting point, not a guarantee of expert-level literary reasoning.


## Retrieval-augmented answering

The RAG engine reads only the in-browser catalogue index and DataHub APIs. It does not use mock records, remote search services or a hosted inference API. It retrieves at most five relevant records, loads author/work detail records where available, preserves authorship and verification caveats, and applies an actual model-token budget before generation. Follow-up questions reuse the previous entity from local conversation memory. RAG requests are serialized by the engine, and the shared `MocAI` client also serializes generation across RAG and the daily-poem feature. Concurrent UI features therefore reuse one model Worker instead of loading duplicate model instances. RAG reduces unsupported answers but cannot guarantee that a language model never hallucinates; generated prose is a synthesis of the cited local records, not an independent source.
