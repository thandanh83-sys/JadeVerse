# Mộc / Hugging Face benchmark integration

The repository maintains private archival/import mirrors under `dhains/moc-benchmark-suite` and the `dhains/moc-bench-*` datasets. Their visibility, commit revisions, licenses and last-modified timestamps were verified and pinned in `manifest.json` on 2026-12-28. The default CI adapters deliberately load the separately pinned public upstream repositories listed under `retrieval_adapters`; the private mirrors are recorded for reproducibility and are not silently substituted. GitHub stores only source metadata, deterministic adapters, tests and CI integration; benchmark records are loaded into temporary SQLite databases.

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
| SciFact | corpus + queries / official qrels test | Scientific claim-to-abstract retrieval using official BEIR test relevance labels. |
| NFCorpus | corpus + queries / official qrels test | Biomedical and nutrition evidence-document retrieval; not medical advice evaluation. |
| FiQA | corpus + queries / official qrels test | Financial question-to-article retrieval; not financial advice evaluation. |
| GSM8K | main / test | Exact numeric match and abstention rate from Mộc's existing deterministic computation dispatcher; no generated reasoning is fabricated. |

Source repository IDs, commit revisions, split names and license identifiers are pinned in `manifest.json`.

## Deferred benchmarks

RAGTruth requires generated-response hallucination evaluation; MemoryBench needs a dedicated multi-session and temporal-memory adapter; IFStruct requires schema/constraint validation. These remain unscored until matching evaluators exist. NFCorpus, FiQA and SciFact use official BEIR test qrels; GSM8K separately measures exact-match/abstention in the existing deterministic computation dispatcher.


## Full benchmark classification

The suite is classified by the capability each dataset actually measures. `--benchmarks all` runs every valid adapter and emits explicit `requires_adapter` / `blocked` rows for capabilities without a matching evaluator; it never converts them into retrieval scores.

| Benchmark | Capability class | Current status | Correct evaluator |
|---|---|---|---|
| ViFactCheck | Vietnamese source retrieval | Supported | Article retrieval from claim |
| FastViLR / UIT-ViQuAD2.0 | Labelled document retrieval | Supported | qrels ranking metrics |
| RAGBench HotpotQA | Grounded supporting-document retrieval | Supported | Supporting-document ranking |
| HotpotQA | Multi-hop supporting-document retrieval | Supported | Supporting-document ranking |
| SciFact | Scientific evidence retrieval | Supported | Official BEIR qrels ranking metrics |
| NFCorpus | Biomedical/nutrition evidence retrieval | Supported | Official BEIR test qrels |
| FiQA | Financial question-to-article retrieval | Supported | Official BEIR test qrels |
| GSM8K | Deterministic arithmetic computation | Supported | Exact numeric match, parse rate and abstention |
| RAGTruth | Hallucination / grounded response | Requires adapter | Response-span precision/recall/F1 and abstention calibration |
| MemoryBench | Personal episodic and temporal memory | Requires adapter | Cross-session recall, temporal updates, and privacy/consent checks |
| IFStruct | Instruction and structured output | Requires adapter | Schema validity and constraint satisfaction |

The statuses are not quality scores. A benchmark is only run when its labels and evaluator match the capability under test. Retrieval metrics cannot stand in for hallucination, memory, arithmetic or schema-compliance evaluation.

## Evaluation boundaries

- Benchmark data is never copied to JadeVerse's production `data/` folder or persistent Mộc memory.
- A fresh temporary SQLite database is created for each dataset and discarded after the run.
- DataHub stays enabled; Store v1.2 and ranking weights are not changed.
- The run reports retrieval only. It does not claim to measure semantic entailment, final-answer correctness, browser JavaScript RAG parity or model capability.
- The capped CI sample is diagnostic only. It is not the independent human-reviewed 1,000-case acceptance benchmark and cannot close that gate.
- Upstream data attribution and license terms remain applicable. The workflow does not publish or upload raw benchmark samples as GitHub artifacts; it uploads aggregate evaluation JSON only.


## Latest completed CI diagnostic (2026-12-29)

Mộc Local Agent run [#52447101794](https://github.com/thandanh83-sys/JadeVerse/actions/runs/52447101794) completed successfully. The report is a capped diagnostic sample (up to 100 queries per adapter), not independent acceptance.

| Adapter | Queries | Corpus docs | MRR | Recall@1 | Recall@3 | Coverage | Zero-evidence | Mean latency |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ViFactCheck | 100 | 93 | 0.7717 | 0.7600 | 0.7800 | 0.79 | 0.21 | 232 ms |
| SciFact | 30 | 5,183 | 0.2000 | 0.2000 | 0.2000 | 0.20 | 0.80 | 3,546 ms |
| FastViLR | 100 | 7,301 | 0.1211 | 0.0500 | 0.1600 | 0.28 | 0.72 | 17,631 ms |
| RAGBench / HotpotQA | 100 | 399 | 0.2663 | 0.1208 | 0.1592 | 0.29 | 0.71 | 868 ms |
| HotpotQA | 100 | 985 | 0.3987 | 0.1750 | 0.2750 | 0.46 | 0.54 | 360 ms |

FastViLR is the clearest quality/latency weakness in this sample. SciFact has only 30 labelled queries and an 80% zero-evidence rate, so its ingestion/retrieval compatibility needs investigation. RAGBench and HotpotQA also show substantial zero-evidence rates. These are retrieval results only, not answer-truth or semantic-entailment scores.

The paired DataHub ablation's 40-case fixture reports perfect metrics, but its labels are explicitly not independently human-reviewed. Treat it as a harness/fixture diagnostic, not a corpus-wide quality claim.

The current suite has **8 supported / 3 requiring dedicated evaluators / 0 not applicable**. RAGTruth, MemoryBench and IFStruct remain unscored until matching evaluators are implemented. Arithmetic, memory and response-grounding must use their own evaluator contracts, never retrieval metrics. Store v1.2, DataHub policy, and the independent 1,000-case acceptance gate are unchanged.
