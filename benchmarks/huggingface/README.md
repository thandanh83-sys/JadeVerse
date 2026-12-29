# Mộc / Hugging Face benchmark integration

The repository maintains private archival/import mirrors under `dhains/moc-benchmark-suite` and the `dhains/moc-bench-*` datasets. Their visibility, commit revisions, licenses and last-modified timestamps were verified and pinned in `manifest.json` on 2026-12-28. CI loads the separately pinned public upstream repositories listed under `retrieval_adapters` and `evaluation_adapters`; the private mirrors are recorded for reproducibility and are not silently substituted. GitHub stores only source metadata, deterministic adapters, tests and CI integration; benchmark records are loaded into temporary SQLite databases.

## Run locally

Python Local Agent uses the repository's existing `MocLocalAgent.unified_search()` and `moc.agent.evaluation.evaluate_retrieval()`. No new retriever, scorer or ranking formula is introduced.

```bash
python -m pip install datasets PyYAML
python tools/run_moc_hf_benchmarks.py --limit-per-benchmark 100 --output moc-hf-benchmark-report.json
```

Use `--limit-per-benchmark 0` to evaluate every available labelled query in all adapters. FastViLR and BEIR adapters load their full test corpus and qrels even when the query count is capped. The default CI run uses a deterministic shuffled sample of up to 100 queries per adapter.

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
| RAGTruth | qa / summarization / data2txt test | Runs Mộc's real answer path on out-of-domain prompts; reports abstention and lexical support proxy separately from the dataset's official response-level reference labels. |
| MemoryBench (LOCOMO-0…9) | test | Seeds isolated conversation turns through `remember_turn()`; measures whether `unified_search()` retrieves annotated evidence turns. |
| IFStruct v1.0 | test | Validates actual Mộc outputs against JSON Schema, JSON/YAML parsing, wrapper shape, item count, code-block and no-commentary constraints. |

Source repository IDs, commit revisions, split names and license identifiers are pinned in `manifest.json`.

## Dedicated evaluator contracts

- **RAGTruth:** the public test mirror supplies binary response-level reference labels, not character-span annotations. Its documented convention is score 0 = hallucinated / not faithful and score 1 = faithful. These labels describe the original benchmark responses, not Mộc's newly generated outputs. Mộc is run on the supplied prompts as an out-of-domain abstention diagnostic; lexical overlap is a transparent heuristic proxy only when Mộc emits claims. No semantic entailment, Mộc hallucination rate or span-level F1 is claimed.
- **MemoryBench:** the adapter runs the LOCOMO test configurations in isolated SQLite databases. It seeds conversation utterances through Mộc's `remember_turn()` API and measures exact normalized annotated evidence-turn Recall@5, Precision@5, query hit rate and query-level MRR from `unified_search()`. Each retrieved turn can satisfy at most one gold evidence item; MRR and hit rate use only queries with gold evidence. This is a memory-retrieval slice, not the full answer-quality, temporal-update or continual-feedback suite.
- **IFStruct:** the adapter runs the actual deterministic Mộc answer path on each prompt and validates the returned output against the official schema and presentation constraints. The local validator implements an explicit subset of JSON Schema; unsupported validation keywords and `$ref` are reported as errors rather than silently accepted. It measures structural compliance only, not content correctness or general-purpose generation capability.

## Full benchmark classification

The suite is classified by the capability each dataset actually measures. `--benchmarks all` runs all eleven evaluator adapters; retrieval, response-grounding, episodic-memory, structured-output and deterministic-computation metrics remain separate.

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
| RAGTruth | Hallucination / grounded response | Supported | Reference-label distribution, Mộc abstention and lexical support proxy; not semantic span F1 |
| MemoryBench | Episodic conversation memory | Supported | LOCOMO evidence-turn Recall@5, Precision@5, query hit rate and MRR |
| IFStruct | Instruction and structured output | Supported | Actual-output JSON/YAML schema and presentation validation |

The statuses are not quality scores. A benchmark is only run when its labels and evaluator match the capability under test. Retrieval metrics cannot stand in for hallucination, memory, arithmetic or schema-compliance evaluation.

## Evaluation boundaries

- Benchmark data is never copied to JadeVerse's production `data/` folder or persistent Mộc memory.
- A fresh temporary SQLite database is created for each dataset and discarded after the run.
- DataHub stays enabled; Store v1.2 and ranking weights are not changed.
- The run keeps task-specific metrics separate. RAGTruth's official labels describe original reference responses and are not scores for Mộc; its lexical overlap is not semantic entailment. MemoryBench measures LOCOMO evidence retrieval rather than full continual learning. IFStruct's local validator supports a documented subset of JSON Schema, not the entire specification.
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

The current suite has **11 supported evaluator adapters / 0 deferred / 0 not applicable**. This is evaluator coverage, not a quality pass: each benchmark still needs a successful live run and its own metrics review. Store v1.2, DataHub policy, and the independent 1,000-case acceptance gate are unchanged.
