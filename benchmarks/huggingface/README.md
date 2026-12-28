# Mộc / Hugging Face benchmark integration

The Hugging Face benchmark data remains in its private dataset repositories. GitHub stores only the pinned source manifest, deterministic adapters, tests and CI integration; CI downloads public source snapshots at fixed revisions and keeps all benchmark records in temporary SQLite databases.

## Run locally

Python Local Agent uses the repository's existing `MocLocalAgent.unified_search()` and `moc.agent.evaluation.evaluate_retrieval()`. No new retriever, scorer or ranking formula is introduced.

```bash
python -m pip install datasets
python tools/run_moc_hf_benchmarks.py --limit-per-benchmark 100 --output moc-hf-benchmark-report.json
```

Use `--limit-per-benchmark 0` to evaluate every available labelled query in the supported adapters. FastViLR loads the full test corpus and qrels even when the query count is capped. The default CI run uses a deterministic shuffled sample of 100 queries per adapter.

## Current adapters

| Adapter | Upstream split | Evaluation target |
|---|---|---|
| ViFactCheck | test | Retrieve the article associated with each Vietnamese claim. This is source-article retrieval, not a claim-veracity score. |
| FastViLR / UIT-ViQuAD2.0 | test | Corpus/query/qrels retrieval; report Recall@K, MRR and nDCG from existing evaluator. |
| RAGBench (HotpotQA config) | test | Retrieve documents identified by upstream supporting-sentence annotations. |
| HotpotQA | distractor / validation | Multi-hop supporting-document retrieval. The public test split does not expose the gold supporting-fact labels used by this adapter. |

Source repository IDs, commit revisions, split names and license identifiers are pinned in `manifest.json`.

## Deferred benchmarks

RAGTruth requires generated-response hallucination evaluation; MemoryBench needs a dedicated multi-session and temporal-memory adapter; SciFact requires a verified qrels artifact; GSM8K/MMLU-Pro/IFStruct are not retrieval metrics and cannot be treated as valid scores for Mộc's current model-free RAG runtime. These are listed as deferred in both the manifest and generated report rather than assigned fabricated results.

## Evaluation boundaries

- Benchmark data is never copied to JadeVerse's production `data/` folder or persistent Mộc memory.
- A fresh temporary SQLite database is created for each dataset and discarded after the run.
- DataHub stays enabled; Store v1.2 and ranking weights are not changed.
- The run reports retrieval only. It does not claim to measure semantic entailment, final-answer correctness, browser JavaScript RAG parity or model capability.
- The capped CI sample is diagnostic only. It is not the independent human-reviewed 1,000-case acceptance benchmark and cannot close that gate.
- Upstream data attribution and license terms remain applicable. The workflow does not publish or upload raw benchmark samples as GitHub artifacts; it uploads aggregate evaluation JSON only.
