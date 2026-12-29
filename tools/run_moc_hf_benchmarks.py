"""Run Mộc's model-free retrieval adapter against pinned Hugging Face benchmarks.

All corpora are loaded into temporary SQLite databases. The runner never writes
benchmark rows to JadeVerse's production data/ tree or a persistent ~/.moc DB.

Supported adapters:
- FastViLR: full corpus + qrels; bounded query sample.
- BEIR NFCorpus and FiQA: full corpus + official test qrels; bounded query sample.
- ViFactCheck: claim-to-originating-article retrieval on test.
- RAGBench/HotpotQA config: annotated supporting-document retrieval on test.
- HotpotQA: multi-hop supporting-document retrieval on validation (the public
  test split does not expose gold supporting-fact labels).

This is a retrieval diagnostic, not answer-generation or model evaluation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tempfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Mapping

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fractions import Fraction

from moc.agent.evaluation import evaluate_retrieval
from moc.agent.local_agent import MocLocalAgent
from moc.agent.reasoning_dispatch import dispatch_computation

SUITE_VERSION = "moc.huggingface-retrieval.v1"
CORPUS_PATH = "corpus.jsonl"
DEFAULT_LIMIT = 100

SOURCES = {
    "vifactcheck": {
        "repo": "tranthaihoa/vifactcheck",
        "revision": "2df623632299a3459ad95feeff9ac67d7205a42a",
        "config": "default", "split": "test", "license": "mit",
        "url": "https://huggingface.co/datasets/tranthaihoa/vifactcheck",
        "purpose": "Vietnamese claim-to-originating-article retrieval",
    },
    "gsm8k": {
        "repo": "openai/gsm8k",
        "revision": "740312add88f781978c0658806c59bc2815b9866",
        "config": "main", "split": "test", "license": "mit",
        "url": "https://huggingface.co/datasets/openai/gsm8k",
        "purpose": "Exact-match evaluation of Mộc deterministic computation dispatch on multi-step arithmetic word problems; abstentions are measured explicitly",
    },
    "nfcorpus": {
        "repo": "BeIR/nfcorpus",
        "revision": "b5026a0e96e8a7ac4f95f482a596389289d46269",
        "corpus_config": "corpus", "corpus_split": "corpus",
        "query_config": "queries", "query_split": "queries",
        "qrels_repo": "BeIR/nfcorpus-qrels",
        "qrels_revision": "a451b3b26d3ae1358f259c1a3a4dd61fcea35a65",
        "qrels_config": "default", "qrels_split": "test",
        "license": "CC-BY-SA-4.0",
        "url": "https://huggingface.co/datasets/BeIR/nfcorpus",
        "qrels_url": "https://huggingface.co/datasets/BeIR/nfcorpus-qrels",
        "purpose": "Biomedical and nutrition evidence retrieval scored with official BEIR test qrels",
    },
    "fiqa": {
        "repo": "BeIR/fiqa",
        "revision": "979c07a7cb5ccc6ca009792241fa1250b98055dd",
        "corpus_config": "corpus", "corpus_split": "corpus",
        "query_config": "queries", "query_split": "queries",
        "qrels_repo": "BeIR/fiqa-qrels",
        "qrels_revision": "252958f2d646e22cab6d0c72dd3f0d5de6d0655a",
        "qrels_config": "default", "qrels_split": "test",
        "license": "CC-BY-SA-4.0",
        "url": "https://huggingface.co/datasets/BeIR/fiqa",
        "qrels_url": "https://huggingface.co/datasets/BeIR/fiqa-qrels",
        "purpose": "Financial question-to-article retrieval scored with official BEIR test qrels",
    },
    "scifact": {
        "repo": "BeIR/scifact",
        "revision": "b3b5335604bf5ee3c4447671af975ea25143d4f5",
        "corpus_config": "corpus", "corpus_split": "corpus",
        "query_config": "queries", "query_split": "queries",
        "qrels_repo": "BeIR/scifact-qrels",
        "qrels_revision": "2938d17dc3b09882fdb8c12bbbe2e2dc0e75a029",
        "qrels_config": "default", "qrels_split": "test",
        "license": "CC-BY-SA-4.0",
        "url": "https://huggingface.co/datasets/BeIR/scifact",
        "qrels_url": "https://huggingface.co/datasets/BeIR/scifact-qrels",
        "purpose": "Scientific claim-to-abstract retrieval scored with the official BEIR test qrels",
    },
    "fastvilr": {
        "repo": "noname002/taidng-UIT-ViQuAD2.0",
        "revision": "a1111c64264d2561fbd67293ad6db9d6f335c10a",
        "license": "apache-2.0",
        "url": "https://huggingface.co/datasets/noname002/taidng-UIT-ViQuAD2.0",
        "purpose": "Corpus/query/qrels document retrieval; query language follows the published split",
    },
    "ragbench-hotpotqa": {
        "repo": "galileo-ai/ragbench",
        "revision": "97808f3e5fd16ede40bbff6c2949af8139b2eb7b",
        "config": "hotpotqa", "split": "test", "license": "cc-by-4.0",
        "url": "https://huggingface.co/datasets/galileo-ai/ragbench",
        "purpose": "Annotated supporting-document retrieval on one RAGBench test config",
    },
    "hotpotqa": {
        "repo": "hotpotqa/hotpot_qa",
        "revision": "1908d6afbbead072334abe2965f91bd2709910ab",
        "config": "distractor", "split": "validation", "license": "cc-by-sa-4.0",
        "url": "https://huggingface.co/datasets/hotpotqa/hotpot_qa",
        "purpose": "Multi-hop supporting-document retrieval on labelled validation",
    },
}

DEFERRED = {
    "RAGTruth": "Its labels judge hallucination spans in generated responses. The current Local Agent evaluator measures retrieval, not response-span hallucination.",
    "MemoryBench": "Requires a dedicated multi-session/temporal memory adapter; importing dialogue transcripts as literary evidence would violate Mộc's lane boundaries.",
    "IFStruct": "Free-form schema-following generation is outside the current retrieval evaluator's contract.",
}


BENCHMARK_CLASSIFICATION = {
    "vifactcheck": {
        "category": "retrieval", "status": "supported",
        "evaluator": "document_retrieval",
        "reason": "Retrieve the source article for a Vietnamese claim; not claim-veracity classification.",
    },
    "fastvilr": {
        "category": "retrieval", "status": "supported",
        "evaluator": "qrels_document_retrieval",
        "reason": "Corpus/query/qrels provide explicit relevance labels.",
    },
    "ragbench-hotpotqa": {
        "category": "grounded_retrieval", "status": "supported",
        "evaluator": "annotated_supporting_document_retrieval",
        "reason": "Supporting-sentence keys identify relevant documents; this adapter measures retrieval only.",
    },
    "hotpotqa": {
        "category": "multi_hop_retrieval", "status": "supported",
        "evaluator": "supporting_document_retrieval",
        "reason": "The validation split exposes supporting facts; the public test split does not.",
    },
    "RAGTruth": {
        "category": "hallucination_and_grounding", "status": "requires_adapter",
        "evaluator": "response_span_hallucination",
        "reason": "Requires Mộc response generation plus annotated response-span scoring; retrieval metrics are invalid.",
    },
    "MemoryBench": {
        "category": "personal_memory", "status": "requires_adapter",
        "evaluator": "episodic_temporal_memory",
        "reason": "Requires isolated cross-session memory tasks, temporal updates and consent/privacy checks; dialogue is not literary evidence.",
    },
    "nfcorpus": {
        "category": "biomedical_evidence_retrieval", "status": "supported",
        "evaluator": "qrels_document_retrieval",
        "reason": "Official BEIR NFCorpus corpus, queries and test qrels; biomedical/nutrition retrieval only, not medical advice quality.",
    },
    "fiqa": {
        "category": "financial_evidence_retrieval", "status": "supported",
        "evaluator": "qrels_document_retrieval",
        "reason": "Official BEIR FiQA corpus, queries and test qrels; financial document retrieval only, not financial advice quality.",
    },
    "scifact": {
        "category": "scientific_evidence_retrieval", "status": "supported",
        "evaluator": "qrels_document_retrieval",
        "reason": "Official BEIR corpus, query and test qrels are pinned separately and schema-checked.",
    },
    "gsm8k": {
        "category": "deterministic_reasoning", "status": "supported",
        "evaluator": "deterministic_computation_exact_match",
        "reason": "Runs the existing model-free computation dispatcher on official test questions; unsupported natural-language word problems count as abstentions, not fabricated answers.",
    },
    "IFStruct": {
        "category": "instruction_and_structured_output", "status": "requires_adapter",
        "evaluator": "schema_and_constraint_validation",
        "reason": "Requires schema/constraint validation of Mộc outputs, not retrieval ranking metrics.",
    },
}


def benchmark_classification_rows() -> list[dict[str, Any]]:
    """Return the complete suite inventory without assigning scores to unsupported tasks."""
    return [
        {"benchmark": name, **spec}
        for name, spec in BENCHMARK_CLASSIFICATION.items()
    ]


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, (list, tuple)):
        return "\n".join(part for item in value if (part := _text(item)))
    return str(value).strip()


def _stable_id(prefix: str, value: str) -> str:
    return f"{prefix}-{hashlib.sha256(value.encode('utf-8')).hexdigest()[:24]}"


def _doc(doc_id: str, title: str, body: str, license_id: str, source_url: str) -> dict[str, Any]:
    return {
        "id": doc_id,
        "title": title or doc_id,
        "author": "",
        "text": body,
        "textStatus": "complete",
        "sourceEdition": "Hugging Face benchmark snapshot",
        "sourceUrl": source_url,
        "rightsNote": f"Evaluation-only snapshot; upstream license: {license_id}",
    }


def _case(query_id: str, query: str, ids: Iterable[str], group: str) -> dict[str, Any] | None:
    unique = sorted({str(value).strip() for value in ids if str(value).strip()})
    if not query.strip() or not unique:
        return None
    return {
        "query_id": query_id,
        "query": query.strip(),
        "group": group,
        "evidence_mode": "record",
        "relevant_records": [
            {"id": doc_id, "paths": [CORPUS_PATH], "work_id": doc_id}
            for doc_id in unique
        ],
    }


def build_vifactcheck(
    rows: Iterable[Mapping[str, Any]], source_url: str
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    by_id: dict[str, dict[str, Any]] = {}
    cases: list[dict[str, Any]] = []
    for index, row in enumerate(rows):
        url = _text(row.get("Url"))
        context = _text(row.get("Context"))
        statement = _text(row.get("Statement"))
        if not context or not statement:
            continue
        doc_id = _stable_id("vifactcheck", url or f"row:{row.get('index', index)}")
        current = by_id.get(doc_id)
        if current is None:
            by_id[doc_id] = _doc(doc_id, url or f"Vietnamese source article {index}", context, "MIT", url or source_url)
        elif context not in current["text"]:
            current["text"] += "\n" + context
        item = _case(
            str(row.get("annotation_id") or row.get("index") or index),
            statement, [doc_id], "vifactcheck-source-article",
        )
        if item:
            cases.append(item)
    return list(by_id.values()), cases


def build_fastvilr(
    corpus_rows: Iterable[Mapping[str, Any]],
    query_rows: Iterable[Mapping[str, Any]],
    qrel_rows: Iterable[Mapping[str, Any]],
    source_url: str,
    query_limit: int | None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    docs: list[dict[str, Any]] = []
    valid_ids: set[str] = set()
    for row in corpus_rows:
        doc_id = _text(row.get("_id"))
        body = _text(row.get("text"))
        title = _text(row.get("title")) or doc_id
        if not doc_id or not body:
            continue
        valid_ids.add(doc_id)
        docs.append(_doc(doc_id, title, body, "Apache-2.0", source_url))

    qrels: dict[str, set[str]] = defaultdict(set)
    for row in qrel_rows:
        query_id = _text(row.get("query-id"))
        doc_id = _text(row.get("corpus-id"))
        try:
            score = float(row.get("score", 0))
        except (TypeError, ValueError):
            score = 0.0
        if query_id and doc_id in valid_ids and score > 0:
            qrels[query_id].add(doc_id)

    selected = list(query_rows)
    if query_limit is not None:
        selected = selected[:query_limit]
    cases: list[dict[str, Any]] = []
    for row in selected:
        query_id = _text(row.get("_id"))
        query = _text(row.get("text"))
        item = _case(query_id, query, qrels.get(query_id, set()), "fastvilr-document-retrieval")
        if item:
            cases.append(item)
    return docs, cases



def build_scifact(
    corpus_rows: Iterable[Mapping[str, Any]],
    query_rows: Iterable[Mapping[str, Any]],
    qrel_rows: Iterable[Mapping[str, Any]],
    source_url: str,
    qrels_url: str,
    query_limit: int | None,
    group: str = "scifact-scientific-claim-retrieval",
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Build BEIR test cases from the separately published official qrels."""
    docs: list[dict[str, Any]] = []
    valid_ids: set[str] = set()
    for row in corpus_rows:
        doc_id = _text(row.get("_id"))
        body = _text(row.get("text"))
        title = _text(row.get("title")) or doc_id
        if not doc_id or not body:
            continue
        valid_ids.add(doc_id)
        docs.append(_doc(doc_id, title, body, "CC-BY-SA-4.0", source_url))

    qrels: dict[str, set[str]] = defaultdict(set)
    for row in qrel_rows:
        query_id = _text(row.get("query-id"))
        doc_id = _text(row.get("corpus-id"))
        try:
            score = float(row.get("score", 0))
        except (TypeError, ValueError):
            score = 0.0
        if query_id and doc_id in valid_ids and score > 0:
            qrels[query_id].add(doc_id)

    selected = list(query_rows)
    if query_limit is not None:
        selected = selected[:query_limit]
    cases: list[dict[str, Any]] = []
    for row in selected:
        query_id = _text(row.get("_id"))
        query = _text(row.get("text"))
        item = _case(query_id, query, qrels.get(query_id, set()), group)
        if item:
            cases.append(item)
    return docs, cases


def ragbench_relevant_indexes(row: Mapping[str, Any], document_count: int) -> set[int]:
    indexes: set[int] = set()
    keys: list[str] = []
    raw = row.get("all_relevant_sentence_keys")
    if isinstance(raw, (list, tuple)):
        keys.extend(str(value) for value in raw)
    support = row.get("sentence_support_information")
    if isinstance(support, (list, tuple)):
        for item in support:
            if isinstance(item, Mapping):
                values = item.get("supporting_sentence_keys")
                if isinstance(values, (list, tuple)):
                    keys.extend(str(value) for value in values)
    for key in keys:
        match = re.match(r"^(\d+)[A-Za-z]", key.strip())
        if match:
            index = int(match.group(1))
            if 0 <= index < document_count:
                indexes.add(index)
    return indexes


def build_ragbench(
    rows: Iterable[Mapping[str, Any]], source_url: str
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    by_id: dict[str, dict[str, Any]] = {}
    cases: list[dict[str, Any]] = []
    for row_index, row in enumerate(rows):
        question = _text(row.get("question"))
        documents = row.get("documents")
        if not isinstance(documents, (list, tuple)):
            continue
        relevant_indexes = ragbench_relevant_indexes(row, len(documents))
        relevant_ids: list[str] = []
        for index, value in enumerate(documents):
            body = _text(value)
            if not body:
                continue
            doc_id = _stable_id("ragbench", body)
            by_id.setdefault(
                doc_id, _doc(doc_id, f"RAGBench document {doc_id[-8:]}", body, "CC-BY-4.0", source_url)
            )
            if index in relevant_indexes:
                relevant_ids.append(doc_id)
        item = _case(
            _text(row.get("id")) or str(row_index),
            question, relevant_ids, "ragbench-hotpotqa-supporting-document",
        )
        if item:
            cases.append(item)
    return list(by_id.values()), cases


def build_hotpotqa(
    rows: Iterable[Mapping[str, Any]], source_url: str
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    by_id: dict[str, dict[str, Any]] = {}
    cases: list[dict[str, Any]] = []
    for row_index, row in enumerate(rows):
        question = _text(row.get("question"))
        context = row.get("context")
        support = row.get("supporting_facts")
        if not isinstance(context, Mapping) or not isinstance(support, Mapping):
            continue
        titles = context.get("title") or []
        sentences = context.get("sentences") or []
        supporting_titles = {
            _text(value).casefold() for value in (support.get("title") or []) if _text(value)
        }
        relevant_ids: list[str] = []
        for index, title in enumerate(titles):
            title_text = _text(title)
            text_parts = sentences[index] if index < len(sentences) else []
            body = _text(text_parts)
            if not title_text or not body:
                continue
            doc_id = _stable_id("hotpotqa", title_text.casefold() + "\n" + body)
            by_id.setdefault(
                doc_id, _doc(doc_id, title_text, body, "CC-BY-SA-4.0", source_url)
            )
            if title_text.casefold() in supporting_titles:
                relevant_ids.append(doc_id)
        item = _case(
            _text(row.get("id")) or str(row_index),
            question, relevant_ids, "hotpotqa-multi-hop-supporting-document",
        )
        if item:
            cases.append(item)
    return list(by_id.values()), cases


def _load_rows(
    repo: str, config: str, split: str, revision: str, limit: int | None
) -> list[dict[str, Any]]:
    try:
        from datasets import load_dataset
    except ImportError as exc:
        raise RuntimeError("Install the optional CI dependency with: python -m pip install datasets") from exc
    dataset = load_dataset(repo, config, split=split, revision=revision)
    if limit is not None and len(dataset) > limit:
        dataset = dataset.shuffle(seed=20261228).select(range(limit))
    return [dict(row) for row in dataset]


def load_task(name: str, limit: int | None) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    spec = SOURCES[name]
    repo, revision = spec["repo"], spec["revision"]
    if name == "vifactcheck":
        rows = _load_rows(repo, spec["config"], spec["split"], revision, limit)
        return build_vifactcheck(rows, spec["url"])
    if name in {"scifact", "nfcorpus", "fiqa"}:
        corpus = _load_rows(
            repo, spec["corpus_config"], spec["corpus_split"], revision, None
        )
        queries = _load_rows(
            repo, spec["query_config"], spec["query_split"], revision, limit
        )
        qrels = _load_rows(
            spec["qrels_repo"], spec["qrels_config"], spec["qrels_split"],
            spec["qrels_revision"], None
        )
        return build_scifact(
            corpus, queries, qrels, spec["url"], spec["qrels_url"], limit,
            group=f"{name}-official-test-qrels",
        )
    if name == "fastvilr":
        corpus = _load_rows(repo, "corpus", "test", revision, None)
        queries = _load_rows(repo, "queries", "test", revision, limit)
        qrels = _load_rows(repo, "qrels", "test", revision, None)
        return build_fastvilr(corpus, queries, qrels, spec["url"], limit)
    rows = _load_rows(repo, spec["config"], spec["split"], revision, limit)
    if name == "ragbench-hotpotqa":
        return build_ragbench(rows, spec["url"])
    if name == "hotpotqa":
        return build_hotpotqa(rows, spec["url"])
    raise ValueError(f"Unknown benchmark adapter: {name}")




_GSM8K_GOLD = re.compile(r"####\s*([-+]?\d[\d,]*(?:\.\d+)?(?:/\d+)?)\s*$")


def _numeric_fraction(value: Any) -> Fraction | None:
    text = _text(value).replace(",", "")
    if not text:
        return None
    try:
        return Fraction(text)
    except (ValueError, ZeroDivisionError, TypeError):
        return None


def _gsm8k_gold(answer: Any) -> Fraction | None:
    match = _GSM8K_GOLD.search(_text(answer))
    return _numeric_fraction(match.group(1)) if match else None


def _dispatch_numeric_answer(dispatch: Mapping[str, Any]) -> Fraction | None:
    if dispatch.get("status") != "completed" or dispatch.get("route") != "exact_arithmetic":
        return None
    result = dispatch.get("result")
    if not isinstance(result, Mapping):
        return None
    return _numeric_fraction(result.get("exact"))


def evaluate_gsm8k_rows(rows: Iterable[Mapping[str, Any]]) -> dict[str, Any]:
    """Score only the existing deterministic dispatcher; never use a model or infer steps."""
    cases: list[dict[str, Any]] = []
    skipped_labels = 0
    for index, row in enumerate(rows):
        question = _text(row.get("question"))
        gold = _gsm8k_gold(row.get("answer"))
        if not question or gold is None:
            skipped_labels += 1
            continue
        dispatch = dispatch_computation(question)
        prediction = _dispatch_numeric_answer(dispatch)
        answered = prediction is not None
        correct = bool(answered and prediction == gold)
        cases.append({
            "case_id": str(row.get("id") or index),
            "question": question,
            "gold_answer": str(gold),
            "predicted_answer": str(prediction) if prediction is not None else None,
            "dispatch_status": str(dispatch.get("status") or "unknown"),
            "dispatch_route": str(dispatch.get("route") or ""),
            "answered": answered,
            "exact_match": correct,
        })
    total = len(cases)
    answered_count = sum(item["answered"] for item in cases)
    exact_count = sum(item["exact_match"] for item in cases)
    abstained_count = total - answered_count
    metrics = {
        "query_count": total,
        "answered_count": answered_count,
        "abstained_count": abstained_count,
        "exact_match_count": exact_count,
        "answer_parse_rate": answered_count / total if total else 0.0,
        "exact_match_accuracy": exact_count / total if total else 0.0,
        "exact_match_on_answered": exact_count / answered_count if answered_count else 0.0,
        "abstention_rate": abstained_count / total if total else 0.0,
        "unscored_label_count": skipped_labels,
    }
    return {"metrics": metrics, "cases": cases}


def run_gsm8k(limit: int | None) -> dict[str, Any]:
    """Evaluate Mộc's deterministic arithmetic lane against the official GSM8K test split."""
    spec = SOURCES["gsm8k"]
    started_at = datetime.now(timezone.utc).isoformat()
    rows = _load_rows(spec["repo"], spec["config"], spec["split"], spec["revision"], limit)
    evaluation = evaluate_gsm8k_rows(rows)
    if not evaluation["metrics"]["query_count"]:
        raise RuntimeError("gsm8k: no rows with parseable final numeric gold labels were produced")
    return {
        "status": "completed",
        "benchmark": "gsm8k",
        "source": spec,
        "evaluation_scope": {
            "mode": "deterministic_computation",
            "query_count": evaluation["metrics"]["query_count"],
            "query_limit": limit,
            "split": spec["split"],
            "datahub_policy": "not_applicable_computation_lane",
            "store": "none",
            "production_datahub_mutated": False,
            "model_weight_training": False,
            "external_ai_inference": False,
        },
        "evaluation": evaluation,
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
    }


def run_one(name: str, limit: int | None) -> dict[str, Any]:
    if name == "gsm8k":
        return run_gsm8k(limit)
    spec = SOURCES[name]
    started_at = datetime.now(timezone.utc).isoformat()
    documents, cases = load_task(name, limit)
    if not documents or not cases:
        raise RuntimeError(f"{name}: no labelled corpus/query pairs were produced")

    with tempfile.TemporaryDirectory(prefix=f"moc-hf-{name}-") as temporary:
        root = Path(temporary)
        corpus_path = root / CORPUS_PATH
        with corpus_path.open("w", encoding="utf-8", newline="\n") as handle:
            for document in documents:
                handle.write(json.dumps(document, ensure_ascii=False) + "\n")

        agent = MocLocalAgent(root / "moc-evaluation.sqlite3")
        try:
            ingestion = agent.store.ingest_jsonl(corpus_path, source_root=root)
            if int(ingestion.get("records_read", 0)) != len(documents):
                raise RuntimeError(
                    f"{name}: ingestion count mismatch {ingestion.get('records_read')} != {len(documents)}"
                )
            metrics = evaluate_retrieval(agent.unified_search, cases)
            return {
                "status": "completed",
                "benchmark": name,
                "source": spec,
                "evaluation_scope": {
                    "mode": "retrieval_only",
                    "query_count": len(cases),
                    "query_limit": limit,
                    "corpus_documents": len(documents),
                    "split": spec.get("split", "test"),
                    "datahub_policy": "mandatory_on",
                    "store": "temporary_sqlite_only",
                    "production_datahub_mutated": False,
                },
                "ingestion": ingestion,
                "evaluation": metrics,
                "started_at": started_at,
                "finished_at": datetime.now(timezone.utc).isoformat(),
            }
        finally:
            agent.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--benchmarks",
        default="all",
        help="Comma-separated retrieval adapters, or all to run valid adapters and classify every other suite item.",
    )
    parser.add_argument(
        "--limit-per-benchmark",
        type=int,
        default=DEFAULT_LIMIT,
        help="Deterministic shuffled query cap. Use 0 to run all available labelled queries.",
    )
    parser.add_argument("--output", type=Path, help="Write full JSON report to this path.")
    args = parser.parse_args()
    if args.limit_per_benchmark < 0:
        parser.error("--limit-per-benchmark must be >= 0")

    names = [value.strip() for value in args.benchmarks.split(",") if value.strip()]
    run_all = names == ["all"]
    if run_all:
        names = list(SOURCES)
    unknown = sorted(set(names) - set(SOURCES))
    if unknown or not names:
        parser.error(f"Unknown or empty benchmark selection: {unknown or names}")
    limit = None if args.limit_per_benchmark == 0 else args.limit_per_benchmark

    results: list[dict[str, Any]] = []
    failures = 0
    for name in names:
        try:
            result = run_one(name, limit)
            result["classification"] = BENCHMARK_CLASSIFICATION[name]
            results.append(result)
            aggregate = result["evaluation"].get("metrics", {})
            scope = result["evaluation_scope"]
            summary = {"benchmark": name, "status": result["status"], "mode": scope["mode"],
                       "queries": scope["query_count"], "datahub_policy": scope["datahub_policy"]}
            if scope["mode"] == "deterministic_computation":
                summary.update({"exact_match_accuracy": aggregate.get("exact_match_accuracy"),
                                "answer_parse_rate": aggregate.get("answer_parse_rate"),
                                "abstention_rate": aggregate.get("abstention_rate")})
            else:
                summary.update({"documents": scope["corpus_documents"], "mrr": aggregate.get("mrr"),
                                "recall_at_1": aggregate.get("recall@1"), "recall_at_3": aggregate.get("recall@3")})
            print(json.dumps(summary, ensure_ascii=False))
        except Exception as exc:
            failures += 1
            result = {
                "status": "failed",
                "benchmark": name,
                "error_type": type(exc).__name__,
                "error": str(exc),
                "finished_at": datetime.now(timezone.utc).isoformat(),
            }
            results.append(result)
            print(json.dumps(result, ensure_ascii=False), file=sys.stderr)

    if run_all:
        for name, reason in DEFERRED.items():
            classification = BENCHMARK_CLASSIFICATION[name]
            results.append({
                "status": classification["status"],
                "benchmark": name,
                "classification": classification,
                "reason": reason,
                "evaluation_scope": {"mode": "not_run_no_valid_adapter"},
            })

    report = {
        "schema_version": SUITE_VERSION,
        "agent": "MocLocalAgent / UnifiedRetrieval + deterministic computation dispatcher",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "run_kind": "diagnostic_sample_not_independent_acceptance",
        "limit_per_benchmark": args.limit_per_benchmark,
        "datahub_policy": "mandatory_on",
        "production_datahub_mutated": False,
        "temporary_sqlite_only": True,
        "model_weight_training": False,
        "external_ai_inference": False,
        "benchmark_inventory": benchmark_classification_rows(),
        "completed_count": sum(item.get("status") == "completed" for item in results),
        "not_run_count": sum(item.get("evaluation_scope", {}).get("mode") == "not_run_no_valid_adapter" for item in results),
        "failed_count": failures,
        "deferred_benchmarks": DEFERRED,
        "results": results,
        "interpretation": (
            "Retrieval adapters report document-ranking diagnostics on their stated source splits. "
            "GSM8K separately measures exact numeric answers and abstentions from Mộc's existing deterministic "
            "computation dispatcher; it does not use model generation or infer missing reasoning steps. "
            "These results do not certify semantic entailment, hallucination refusal, long-term memory, "
            "or the browser JavaScript runtime. Unsupported benchmark families remain unscored until "
            "a matching evaluator and verified labels exist. A capped sample is not independent human-reviewed acceptance."
        ),
    }
    encoded = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(encoded + "\n", encoding="utf-8")
    print(encoded)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
