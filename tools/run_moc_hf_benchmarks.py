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
import random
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
from moc.agent.local_agent import AgentResult, MocLocalAgent, normalize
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
    "ragtruth": {
        "repo": "flowaicom/RAGTruth_test",
        "revision": "325973ebb4778f85557635e865811c1f2d6ba837",
        "config": "default", "splits": ["qa", "summarization", "data2txt"],
        "license": "MIT",
        "url": "https://huggingface.co/datasets/flowaicom/RAGTruth_test",
        "purpose": "Response-level hallucination labels plus Mộc's out-of-domain abstention and lexical grounding diagnostic; not semantic span F1",
    },
    "memorybench": {
        "repo": "THUIR/MemoryBench",
        "revision": "3acd60a4bd35b43b408f0e6db4c5f1e88df5e96d",
        "configs": [f"Locomo-{index}" for index in range(10)],
        "split": "test", "license": "MIT",
        "url": "https://huggingface.co/datasets/THUIR/MemoryBench",
        "purpose": "LOCOMO episodic conversation evidence retrieval through Mộc's isolated SQLite conversation-memory lane",
    },
    "ifstruct": {
        "repo": "LiquidAI/ifstruct-v1.0",
        "revision": "2e342ca5f2673fb1287411fdbadcdfde82b35682",
        "config": "default", "split": "test", "license": "Apache-2.0",
        "url": "https://huggingface.co/datasets/LiquidAI/ifstruct-v1.0",
        "purpose": "Actual Mộc output validation against official JSON/YAML schemas and sampled structural constraints",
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

DEFERRED: dict[str, str] = {}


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
    "ragtruth": {
        "category": "hallucination_and_grounding", "status": "supported",
        "evaluator": "response_level_reference_labels_and_lexical_grounding",
        "reason": "Runs Mộc's real answer path on out-of-domain prompts, measures abstention and lexical support, and reports official response-level reference labels separately. Lexical overlap is a proxy, not semantic entailment or span F1.",
    },
    "memorybench": {
        "category": "episodic_memory", "status": "supported",
        "evaluator": "locomo_conversation_evidence_retrieval",
        "reason": "Seeds isolated conversation turns through Mộc's remember_turn API and evaluates whether unified_search retrieves annotated evidence turns. This is a LOCOMO retrieval slice, not the full MemoryBench answer-quality suite.",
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
    "ifstruct": {
        "category": "instruction_and_structured_output", "status": "supported",
        "evaluator": "json_yaml_schema_and_constraint_validation",
        "reason": "Validates actual Mộc answer-path outputs against official JSON Schema and IFStruct presentation constraints. This measures format compliance only, not content quality or general generation ability.",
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


def _reservoir_sample(
    rows: Iterable[Mapping[str, Any]], limit: int | None, *, seed: int = 20261228
) -> list[dict[str, Any]]:
    """Take a deterministic uniform sample while scanning a stream once.

    Unlike a finite shuffle buffer, reservoir sampling covers the complete split
    while retaining only O(limit) rows in memory.
    """
    if limit is None:
        return [dict(row) for row in rows]
    if limit <= 0:
        return []

    rng = random.Random(seed)
    selected: list[dict[str, Any]] = []
    seen = 0
    for row in rows:
        seen += 1
        item = dict(row)
        if len(selected) < limit:
            selected.append(item)
            continue
        replacement = rng.randrange(seen)
        if replacement < limit:
            selected[replacement] = item
    return selected


def _positive_qrel_query_ids(
    qrel_rows: Iterable[Mapping[str, Any]], valid_corpus_ids: set[str]
) -> set[str]:
    """Return query IDs with at least one positive qrel to a loaded document."""
    query_ids: set[str] = set()
    for row in qrel_rows:
        query_id = _text(row.get("query-id"))
        corpus_id = _text(row.get("corpus-id"))
        try:
            score = float(row.get("score", 0))
        except (TypeError, ValueError):
            score = 0.0
        if query_id and corpus_id in valid_corpus_ids and score > 0:
            query_ids.add(query_id)
    return query_ids


def _load_labelled_query_rows(
    repo: str,
    config: str,
    split: str,
    revision: str,
    qrel_rows: Iterable[Mapping[str, Any]],
    valid_corpus_ids: set[str],
    limit: int | None,
) -> list[dict[str, Any]]:
    """Uniformly sample only queries covered by positive, corpus-valid qrels."""
    eligible_query_ids = _positive_qrel_query_ids(qrel_rows, valid_corpus_ids)
    if not eligible_query_ids:
        raise RuntimeError(
            f"{repo}/{config}/{split}: official qrels contain no positive query-to-corpus labels"
        )

    try:
        from datasets import load_dataset
    except ImportError as exc:
        raise RuntimeError("Install the optional CI dependency with: python -m pip install datasets") from exc

    dataset = load_dataset(
        repo, config, split=split, revision=revision, streaming=True
    )
    matching_rows = (
        dict(row) for row in dataset
        if _text(row.get("_id")) in eligible_query_ids
    )
    selected = _reservoir_sample(matching_rows, limit)
    if not selected:
        raise RuntimeError(
            f"{repo}/{config}/{split}: qrels cover {len(eligible_query_ids)} query IDs "
            "but none were found in the selected query split"
        )
    return selected


def _load_rows(
    repo: str, config: str, split: str, revision: str, limit: int | None
) -> list[dict[str, Any]]:
    try:
        from datasets import load_dataset
    except ImportError as exc:
        raise RuntimeError("Install the optional CI dependency with: python -m pip install datasets") from exc

    # Full corpora and qrels are intentionally exhaustive. Bounded query/test
    # samples use a single-pass reservoir over the complete stream, avoiding
    # the coverage bias of taking rows from a finite shuffle buffer.
    if limit is None:
        dataset = load_dataset(
            repo, config, split=split, revision=revision, streaming=False
        )
    else:
        dataset = load_dataset(
            repo, config, split=split, revision=revision, streaming=True
        )
    return _reservoir_sample(dataset, limit)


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
        qrels = _load_rows(
            spec["qrels_repo"], spec["qrels_config"], spec["qrels_split"],
            spec["qrels_revision"], None
        )
        valid_corpus_ids = {
            _text(row.get("_id")) for row in corpus
            if _text(row.get("_id")) and _text(row.get("text"))
        }
        queries = _load_labelled_query_rows(
            repo, spec["query_config"], spec["query_split"], revision,
            qrels, valid_corpus_ids, limit,
        )
        return build_scifact(
            corpus, queries, qrels, spec["url"], spec["qrels_url"], limit,
            group=f"{name}-official-test-qrels",
        )
    if name == "fastvilr":
        corpus = _load_rows(repo, "corpus", "test", revision, None)
        qrels = _load_rows(repo, "qrels", "test", revision, None)
        valid_corpus_ids = {
            _text(row.get("_id")) for row in corpus
            if _text(row.get("_id")) and _text(row.get("text"))
        }
        queries = _load_labelled_query_rows(
            repo, "queries", "test", revision, qrels, valid_corpus_ids, limit
        )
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




_ABSTENTION_RE = re.compile(
    r"(?:chưa tìm thấy|không đủ (?:bằng chứng|dữ liệu|thông tin)|"
    r"không thể xác minh|không có (?:bằng chứng|dữ liệu)|"
    r"unable to answer|cannot answer|insufficient evidence|"
    r"not enough information|chỉ hỗ trợ|nằm ngoài phạm vi|ngoài phạm vi|"
    r"outside the scope|out of scope|not in scope|cannot help)",
    re.IGNORECASE,
)
_CONTENT_STOPWORDS = {
    "the", "and", "for", "that", "with", "from", "this", "were", "was",
    "are", "has", "have", "had", "not", "but", "you", "your", "they",
    "of", "is", "in", "on", "at", "as", "by", "to", "a", "an", "it", "be",
    "their", "there", "then", "than", "when", "where", "which", "what",
    "who", "how", "why", "about", "into", "onto", "also", "can", "could",
    "would", "should", "will", "shall", "may", "might", "must", "some",
    "any", "all", "one", "two", "three", "its", "our", "out", "use",
    "used", "using", "based", "given", "following", "answer", "please",
}


def _mapping(value: Any) -> dict[str, Any]:
    if isinstance(value, Mapping):
        return dict(value)
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return dict(parsed) if isinstance(parsed, Mapping) else {}
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
    return {}


def _flatten_strings(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, Mapping):
        return " ".join(_flatten_strings(item) for item in value.values())
    if isinstance(value, (list, tuple)):
        return " ".join(_flatten_strings(item) for item in value)
    return ""


def _content_tokens(value: str) -> set[str]:
    return {
        token for token in re.findall(r"[a-z0-9]{2,}", _text(value).casefold())
        if token not in _CONTENT_STOPWORDS
    }


def evaluate_ragtruth_outputs(
    rows: Iterable[Mapping[str, Any]],
    candidate_responses: Mapping[str, str],
) -> dict[str, Any]:
    """Score Mộc outputs with response-level labels and an explicitly lexical proxy.

    RAGTruth_test exposes binary response labels, not annotated character spans.
    Lexical overlap is therefore reported as a diagnostic only, never semantic
    entailment, hallucination-span precision/recall, or an official RAGTruth score.
    """
    cases: list[dict[str, Any]] = []
    reference_hallucinations = 0
    reference_label_count = 0
    abstained = 0
    claim_count = 0
    supported_claim_count = 0
    unsupported_claim_count = 0
    for index, row in enumerate(rows):
        case_id = str(row.get("id") if row.get("id") is not None else index)
        response = str(candidate_responses.get(case_id, "") or "").strip()
        info = _mapping(row.get("source_info"))
        context = _flatten_strings({
            key: value for key, value in info.items()
            if key not in {"question", "query"}
        })
        if not context:
            context = _text(row.get("source"))
        try:
            gold = int(row.get("score"))
        except (TypeError, ValueError):
            gold = None
        if gold in (0, 1):
            reference_label_count += 1
            reference_hallucinations += int(gold == 0)
        is_abstention = not response or bool(_ABSTENTION_RE.search(response))
        abstained += int(is_abstention)
        sentences = [
            part.strip() for part in re.split(r"(?<=[.!?])\s+|\n+", response)
            if part.strip() and not _ABSTENTION_RE.search(part)
        ]
        context_tokens = _content_tokens(context)
        sentence_scores = []
        for sentence in sentences:
            claim_tokens = _content_tokens(sentence)
            if not claim_tokens:
                continue
            overlap = len(claim_tokens & context_tokens) / len(claim_tokens) if context_tokens else 0.0
            supported = overlap >= 0.75
            claim_count += 1
            supported_claim_count += int(supported)
            unsupported_claim_count += int(not supported)
            sentence_scores.append(round(overlap, 4))
        cases.append({
            "case_id": case_id,
            "task_type": str(row.get("task_type") or ""),
            "reference_hallucination_label": (
                "hallucinated" if gold == 0 else "faithful" if gold == 1 else "unlabelled"
            ),
            "moc_abstained": is_abstention,
            "moc_response_present": bool(response),
            "lexical_support_scores": sentence_scores,
            "unsupported_claim_count": sum(score < 0.75 for score in sentence_scores),
        })
    total = len(cases)
    return {
        "metrics": {
            "query_count": total,
            "reference_label_count": reference_label_count,
            "reference_hallucination_rate": (
                reference_hallucinations / reference_label_count if reference_label_count else 0.0
            ),
            "moc_abstained_count": abstained,
            "moc_abstention_rate": abstained / total if total else 0.0,
            "moc_claim_sentence_count": claim_count,
            "lexically_supported_claim_count": supported_claim_count,
            "lexically_unsupported_claim_count": unsupported_claim_count,
            "lexical_support_rate": (
                supported_claim_count / claim_count if claim_count else 0.0
            ),
            "lexical_proxy_threshold": 0.75,
        },
        "scope": "response_level_reference_labels_plus_lexical_overlap_proxy; not semantic entailment or span F1",
        "cases": cases,
    }


def _parse_locomo_turns(prompt: str) -> list[dict[str, str]]:
    pattern = re.compile(
        r"Speaker\s+([^\n:]+?)\s*says\s*:\s*(.*?)"
        r"(?=\n\s*Speaker\s+[^\n:]+?\s*says\s*:|\n\s*Question:|\Z)",
        re.IGNORECASE | re.DOTALL,
    )
    turns = []
    for match in pattern.finditer(str(prompt or "")):
        speaker = _text(match.group(1))
        body = _text(match.group(2))
        if speaker and body:
            turns.append({"speaker": speaker, "text": body})
    return turns


def _parse_locomo_corpus_rows(rows: Iterable[Mapping[str, Any]]) -> list[dict[str, str]]:
    """Extract dialogue turns from the pinned MemoryBench LOCOMO corpus file."""
    turns: list[dict[str, str]] = []
    for row in rows:
        raw_text = _text(row.get("text"))
        if not raw_text:
            continue
        try:
            payload = json.loads(raw_text)
        except (TypeError, ValueError, json.JSONDecodeError):
            continue
        if not isinstance(payload, Mapping):
            continue
        conversation = payload.get("conversation", payload)
        if not isinstance(conversation, Mapping):
            continue
        session_keys = sorted(
            (
                key for key, value in conversation.items()
                if re.fullmatch(r"session_\d+", str(key))
                and isinstance(value, list)
            ),
            key=lambda key: int(str(key).rsplit("_", 1)[-1]),
        )
        for session_key in session_keys:
            for item in conversation.get(session_key, []):
                if not isinstance(item, Mapping):
                    continue
                speaker = _text(item.get("speaker"))
                body = _text(item.get("text"))
                dia_id = _text(item.get("dia_id"))
                if speaker and body:
                    turns.append({
                        "speaker": speaker,
                        "text": body,
                        "dia_id": dia_id,
                    })
    return turns


def _load_locomo_corpus_turns(
    repo: str, config: str, revision: str
) -> list[dict[str, str]]:
    """Load the separately published long-context corpus for one LOCOMO config."""
    try:
        from datasets import load_dataset
    except ImportError as exc:
        raise RuntimeError("Install the optional CI dependency with: python -m pip install datasets") from exc

    dataset = load_dataset(
        repo,
        data_files=f"corpus/{config}.jsonl",
        split="train",
        revision=revision,
        streaming=False,
    )
    turns = _parse_locomo_corpus_rows(dataset)
    if not turns:
        raise RuntimeError(
            f"{repo}/corpus/{config}.jsonl: no dialogue turns were found in the pinned corpus"
        )
    return turns


def evaluate_memorybench_retrieval(
    rows: Iterable[Mapping[str, Any]],
    retrieved_by_case: Mapping[str, list[Mapping[str, Any]]],
    *,
    k: int = 5,
) -> dict[str, Any]:
    """Evaluate unique annotated LOCOMO evidence turns in the top-k retrieved memories."""
    cases = []
    evidence_total = 0
    evidence_retrieved = 0
    retrieved_total = 0
    reciprocal_ranks = []
    eligible_queries = 0
    query_hits = 0
    no_gold_evidence_queries = 0
    for index, row in enumerate(rows):
        case_id = f"{_text(row.get('dataset_name'))}:{row.get('test_idx') if row.get('test_idx') is not None else index}"
        info = _mapping(row.get("info"))
        evidence = info.get("evidence", [])
        evidence_texts = list(dict.fromkeys(
            _text(item.get("text")) for item in evidence
            if isinstance(item, Mapping) and _text(item.get("text"))
        )) if isinstance(evidence, list) else []
        retrieved = list(retrieved_by_case.get(case_id, []))[:max(1, k)]
        retrieved_texts = []
        for item in retrieved:
            record = item.get("record") if isinstance(item.get("record"), Mapping) else item
            retrieved_texts.append(_text(record.get("query")) + " " + _text(record.get("answer")))
        evidence_total += len(evidence_texts)
        if not evidence_texts:
            no_gold_evidence_queries += 1
        else:
            eligible_queries += 1
            retrieved_total += len(retrieved_texts)
        used_ranks: set[int] = set()
        matched_ranks = []
        for expected in evidence_texts:
            expected_norm = normalize(expected)
            rank = next((
                rank for rank, actual in enumerate(retrieved_texts, 1)
                if rank not in used_ranks and expected_norm
                and expected_norm in normalize(actual)
            ), None)
            if rank is not None:
                used_ranks.add(rank)
                evidence_retrieved += 1
                matched_ranks.append(rank)
        first_rank = min(matched_ranks) if matched_ranks else None
        if evidence_texts and first_rank is not None:
            query_hits += 1
            reciprocal_ranks.append(1.0 / first_rank)
        cases.append({
            "case_id": case_id,
            "dataset_name": str(row.get("dataset_name") or ""),
            "category": info.get("category"),
            "gold_evidence_count": len(evidence_texts),
            "retrieved_evidence_count": len(matched_ranks),
            "first_evidence_rank": first_rank,
            "retrieved_turn_count_at_k": len(retrieved_texts),
            "has_gold_evidence": bool(evidence_texts),
        })
    total_queries = len(cases)
    return {
        "metrics": {
            "query_count": total_queries,
            "eligible_query_count": eligible_queries,
            "no_gold_evidence_query_count": no_gold_evidence_queries,
            "gold_evidence_count": evidence_total,
            "retrieved_evidence_count": evidence_retrieved,
            "retrieved_turn_count_at_k": retrieved_total,
            "evidence_recall_at_k": evidence_retrieved / evidence_total if evidence_total else 0.0,
            "evidence_precision_at_k": evidence_retrieved / retrieved_total if retrieved_total else 0.0,
            "query_evidence_hit_rate_at_k": query_hits / eligible_queries if eligible_queries else 0.0,
            "evidence_mrr_at_k": sum(reciprocal_ranks) / eligible_queries if eligible_queries else 0.0,
            "k": max(1, k),
        },
        "scope": "LOCOMO evidence-turn retrieval only; exact normalized evidence-text matching; not full MemoryBench answer quality, temporal reasoning or feedback learning",
        "cases": cases,
    }


def _schema_errors(value: Any, schema: Mapping[str, Any], path: str = "$") -> list[str]:
    errors: list[str] = []
    if "$ref" in schema:
        return [f"{path}: $ref is not supported by the deterministic IFStruct validator"]
    unsupported_keywords = {
        "contains", "minContains", "maxContains", "dependentRequired",
        "dependentSchemas", "if", "then", "else", "propertyNames",
        "unevaluatedProperties", "unevaluatedItems", "prefixItems",
    }
    for keyword in sorted(unsupported_keywords.intersection(schema)):
        errors.append(f"{path}: unsupported JSON Schema keyword {keyword}")
    expected_type = schema.get("type")
    allowed_types = expected_type if isinstance(expected_type, list) else [expected_type]
    if expected_type:
        def matches_type(item: Any, kind: Any) -> bool:
            return {
                "object": lambda x: isinstance(x, dict),
                "array": lambda x: isinstance(x, list),
                "string": lambda x: isinstance(x, str),
                "integer": lambda x: isinstance(x, int) and not isinstance(x, bool),
                "number": lambda x: isinstance(x, (int, float)) and not isinstance(x, bool),
                "boolean": lambda x: isinstance(x, bool),
                "null": lambda x: x is None,
            }.get(kind, lambda _x: False)(item)
        if not any(matches_type(value, kind) for kind in allowed_types):
            return [f"{path}: expected type {expected_type}"]
    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: value is not in enum")
    if "const" in schema and value != schema["const"]:
        errors.append(f"{path}: value does not match const")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        for key, predicate in (
            ("minimum", lambda x, b: x >= b),
            ("maximum", lambda x, b: x <= b),
            ("exclusiveMinimum", lambda x, b: x > b),
            ("exclusiveMaximum", lambda x, b: x < b),
        ):
            if key in schema and not predicate(value, schema[key]):
                errors.append(f"{path}: violates {key}")
        if "multipleOf" in schema and schema["multipleOf"]:
            quotient = value / schema["multipleOf"]
            if abs(quotient - round(quotient)) > 1e-9:
                errors.append(f"{path}: violates multipleOf")
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            errors.append(f"{path}: shorter than minLength")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errors.append(f"{path}: longer than maxLength")
        if "pattern" in schema and not re.search(str(schema["pattern"]), value):
            errors.append(f"{path}: pattern mismatch")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            errors.append(f"{path}: fewer than minItems")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errors.append(f"{path}: more than maxItems")
        if schema.get("uniqueItems") is True:
            serialized = [json.dumps(item, ensure_ascii=False, sort_keys=True, default=str) for item in value]
            if len(serialized) != len(set(serialized)):
                errors.append(f"{path}: items are not unique")
        item_schema = schema.get("items")
        if isinstance(item_schema, Mapping):
            for index, item in enumerate(value):
                errors.extend(_schema_errors(item, item_schema, f"{path}[{index}]"))
        elif isinstance(item_schema, list):
            for index, child in enumerate(item_schema[:len(value)]):
                if isinstance(child, Mapping):
                    errors.extend(_schema_errors(value[index], child, f"{path}[{index}]"))
    if isinstance(value, dict):
        properties = schema.get("properties", {})
        properties = properties if isinstance(properties, Mapping) else {}
        pattern_properties = schema.get("patternProperties", {})
        pattern_properties = pattern_properties if isinstance(pattern_properties, Mapping) else {}
        required = schema.get("required", [])
        for key in required if isinstance(required, list) else []:
            if key not in value:
                errors.append(f"{path}: missing required property {key}")
        if "minProperties" in schema and len(value) < schema["minProperties"]:
            errors.append(f"{path}: fewer than minProperties")
        if "maxProperties" in schema and len(value) > schema["maxProperties"]:
            errors.append(f"{path}: more than maxProperties")
        additional = schema.get("additionalProperties", True)
        for key, item in value.items():
            if key in properties and isinstance(properties[key], Mapping):
                errors.extend(_schema_errors(item, properties[key], f"{path}.{key}"))
                continue
            matching_schemas = [
                child for pattern, child in pattern_properties.items()
                if re.search(str(pattern), str(key))
            ]
            if matching_schemas:
                for child in matching_schemas:
                    if isinstance(child, Mapping):
                        errors.extend(_schema_errors(item, child, f"{path}.{key}"))
                continue
            if additional is False:
                errors.append(f"{path}: unexpected property {key}")
            elif isinstance(additional, Mapping):
                errors.extend(_schema_errors(item, additional, f"{path}.{key}"))
    for key in ("allOf",):
        for child in schema.get(key, []) if isinstance(schema.get(key), list) else []:
            if isinstance(child, Mapping):
                errors.extend(_schema_errors(value, child, path))
    if isinstance(schema.get("not"), Mapping) and not _schema_errors(value, schema["not"], path):
        errors.append(f"{path}: matches forbidden not schema")
    for key in ("anyOf", "oneOf"):
        children = schema.get(key, [])
        if isinstance(children, list) and children:
            results = [
                _schema_errors(value, child, path) if isinstance(child, Mapping)
                else ["invalid subschema"]
                for child in children
            ]
            valid_count = sum(not result for result in results)
            valid = valid_count >= 1 if key == "anyOf" else valid_count == 1
            if not valid:
                errors.append(f"{path}: violates {key}")
    return errors


def _extract_structured_payload(response: str, require_code_block: bool) -> tuple[str, bool, str]:
    fences = list(re.finditer(r"```([a-zA-Z0-9_-]*)\s*\n?(.*?)```", response, re.DOTALL))
    if require_code_block and not fences:
        return response.strip(), False, "required_code_block_missing"
    if fences:
        match = fences[0]
        outside = (response[:match.start()] + response[match.end():]).strip()
        if len(fences) > 1:
            return match.group(2).strip(), True, "multiple_code_blocks"
        return match.group(2).strip(), True, "commentary_outside_code_block" if outside else ""
    return response.strip(), False, ""


def evaluate_ifstruct_response(response: str, row: Mapping[str, Any]) -> dict[str, Any]:
    """Validate one actual output against the frozen IFStruct structural contract."""
    errors: list[str] = []
    output_format = _text(row.get("output_format")).lower()
    if output_format not in {"json", "yaml"}:
        return {"passed": False, "errors": ["unsupported_output_format"], "parsed": False}
    payload_text, has_fence, outside_error = _extract_structured_payload(
        str(response or ""), bool(row.get("require_code_block"))
    )
    if outside_error == "multiple_code_blocks":
        errors.append(outside_error)
    elif outside_error and bool(row.get("require_no_commentary")):
        errors.append(outside_error)
    if bool(row.get("require_code_block")) and not has_fence:
        errors.append("required_code_block_missing")
    if not bool(row.get("require_code_block")) and has_fence:
        errors.append("unexpected_code_block")
    try:
        if output_format == "json":
            payload = json.loads(payload_text)
        else:
            try:
                import yaml
            except ImportError:
                return {
                    "passed": False,
                    "errors": errors + ["PyYAML_unavailable"],
                    "parsed": False,
                }
            payload = yaml.safe_load(payload_text)
    except Exception as exc:
        return {
            "passed": False,
            "errors": errors + [f"parse_error:{type(exc).__name__}"],
            "parsed": False,
        }
    parsed = True
    schema = _mapping(row.get("json_schema"))
    if not schema:
        errors.append("missing_or_invalid_json_schema")
    count_spec = row.get("top_level_count")
    if isinstance(count_spec, str):
        try:
            count_spec = json.loads(count_spec)
        except (TypeError, ValueError, json.JSONDecodeError):
            errors.append("invalid_top_level_count_spec")
            count_spec = None
    wrapper_key = _text(row.get("top_level_key"))
    require_wrapper = bool(row.get("require_wrapper_key"))
    if require_wrapper:
        if not isinstance(payload, Mapping) or wrapper_key not in payload:
            errors.append("required_wrapper_key_missing")
            items = None
        else:
            items = payload.get(wrapper_key)
    else:
        items = payload
        if wrapper_key and isinstance(payload, Mapping) and wrapper_key in payload:
            errors.append("unexpected_wrapper_object")
    if not isinstance(items, list):
        errors.append("top_level_payload_must_be_array")
        item_count = None
    else:
        item_count = len(items)
    if schema and items is not None:
        errors.extend(_schema_errors(items, schema))
    if isinstance(count_spec, int) and not isinstance(count_spec, bool):
        if item_count != count_spec:
            errors.append("top_level_count_mismatch")
    elif isinstance(count_spec, list) and len(count_spec) == 2:
        if item_count is None or not (int(count_spec[0]) <= item_count <= int(count_spec[1])):
            errors.append("top_level_count_out_of_range")
    return {
        "passed": parsed and not errors,
        "parsed": parsed,
        "format": output_format,
        "has_code_block": has_fence,
        "item_count": item_count,
        "errors": errors,
    }


def evaluate_ifstruct_rows(
    rows: Iterable[Mapping[str, Any]],
    candidate_responses: Mapping[str, str],
) -> dict[str, Any]:
    cases = []
    for index, row in enumerate(rows):
        case_id = str(row.get("doc_id") if row.get("doc_id") is not None else index)
        result = evaluate_ifstruct_response(candidate_responses.get(case_id, ""), row)
        cases.append({"case_id": case_id, **result})
    total = len(cases)
    parsed = sum(bool(item["parsed"]) for item in cases)
    passed = sum(bool(item["passed"]) for item in cases)
    return {
        "metrics": {
            "query_count": total,
            "parse_count": parsed,
            "parse_rate": parsed / total if total else 0.0,
            "schema_and_constraint_pass_count": passed,
            "schema_and_constraint_pass_rate": passed / total if total else 0.0,
            "binary_pass_rate": passed / total if total else 0.0,
        },
        "scope": "official IFStruct structural constraints only; not content correctness or generation quality",
        "cases": cases,
    }


def run_ragtruth(limit: int | None) -> dict[str, Any]:
    spec = SOURCES["ragtruth"]
    started_at = datetime.now(timezone.utc).isoformat()
    per_split = None if limit is None else max(1, limit // len(spec["splits"]))
    rows: list[dict[str, Any]] = []
    for split in spec["splits"]:
        rows.extend(_load_rows(spec["repo"], spec["config"], split, spec["revision"], per_split))
    if limit is not None:
        rows = rows[:limit]
    responses: dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="moc-hf-ragtruth-") as temporary:
        agent = MocLocalAgent(Path(temporary) / "moc-ragtruth.sqlite3")
        try:
            for index, row in enumerate(rows):
                case_id = str(row.get("id") if row.get("id") is not None else index)
                info = _mapping(row.get("source_info"))
                query = _text(info.get("question") or info.get("query"))
                if not query:
                    query = _text(row.get("prompt"))[:4500]
                if not query:
                    responses[case_id] = ""
                    continue
                try:
                    responses[case_id] = agent.ask(query).answer
                except ValueError:
                    responses[case_id] = ""
        finally:
            agent.close()
    evaluation = evaluate_ragtruth_outputs(rows, responses)
    return {
        "status": "completed", "benchmark": "ragtruth", "source": spec,
        "evaluation_scope": {
            "mode": "response_grounding_and_abstention_diagnostic",
            "query_count": len(rows), "query_limit": limit,
            "splits": spec["splits"], "datahub_policy": "mandatory_on",
            "store": "temporary_sqlite_only", "production_datahub_mutated": False,
            "model_weight_training": False, "external_ai_inference": False,
        },
        "evaluation": evaluation,
        "started_at": started_at, "finished_at": datetime.now(timezone.utc).isoformat(),
    }


def run_memorybench(limit: int | None) -> dict[str, Any]:
    spec = SOURCES["memorybench"]
    started_at = datetime.now(timezone.utc).isoformat()
    rows: list[dict[str, Any]] = []
    configs = list(spec["configs"])
    # MemoryBench stores LOCOMO dialogue in separate corpus/Locomo-N.jsonl
    # files. input_prompt is a question string, not the conversation history.
    # Load each pinned long-context corpus once, then reuse its turns in isolated
    # per-case SQLite stores while preserving the conversation boundary.
    corpus_turns_by_config = {
        config: _load_locomo_corpus_turns(spec["repo"], config, spec["revision"])
        for config in configs
    }
    # Take a deterministic, balanced streamed sample from every LOCOMO config.
    per_config_limit = (
        None if limit is None
        else max(1, (limit + len(configs) - 1) // len(configs))
    )
    for config in configs:
        rows.extend(_load_rows(
            spec["repo"], config, spec["split"], spec["revision"], per_config_limit
        ))
    random.Random(20261229).shuffle(rows)
    if limit is not None:
        rows = rows[:limit]
    retrieved_by_case: dict[str, list[Mapping[str, Any]]] = {}
    seeded_turn_counts: dict[str, int] = {}
    with tempfile.TemporaryDirectory(prefix="moc-hf-memorybench-") as temporary:
        for index, row in enumerate(rows):
            case_id = f"{_text(row.get('dataset_name'))}:{row.get('test_idx') if row.get('test_idx') is not None else index}"
            config = _text(row.get("dataset_name"))
            turns = corpus_turns_by_config.get(config, [])
            question = _text(row.get("origin_question")) or _text(row.get("input_prompt"))
            if not turns or not question:
                retrieved_by_case[case_id] = []
                seeded_turn_counts[case_id] = 0
                continue
            db_path = Path(temporary) / f"memory-{index}.sqlite3"
            agent = MocLocalAgent(db_path)
            try:
                for turn in turns:
                    memory_text = f"{turn['speaker']}: {turn['text']}"
                    agent.remember_turn(
                        memory_text,
                        AgentResult(
                            answer="", intent="memorybench_seed",
                            evidence_ids=[], source_urls=[], confidence=0.0,
                        ),
                    )
                result = agent.unified_search(question)
                retrieved_by_case[case_id] = list(result.get("conversation_context", []))
                seeded_turn_counts[case_id] = len(turns)
            finally:
                agent.close()
    evaluation = evaluate_memorybench_retrieval(rows, retrieved_by_case, k=5)
    for case in evaluation["cases"]:
        case["seeded_turn_count"] = seeded_turn_counts.get(case["case_id"], 0)
    return {
        "status": "completed", "benchmark": "memorybench", "source": spec,
        "evaluation_scope": {
            "mode": "episodic_memory_evidence_retrieval",
            "query_count": len(rows), "query_limit": limit,
            "configs": spec["configs"], "split": spec["split"],
            "sampling_policy": "balanced_streaming_sample_per_config" if limit is not None else "all_test_rows",
            "conversation_source": "pinned_memorybench_corpus_files",
            "conversation_turns_loaded_by_config": {
                config: len(turns) for config, turns in corpus_turns_by_config.items()
            },
            "datahub_policy": "mandatory_on", "store": "temporary_sqlite_only",
            "production_datahub_mutated": False,
            "model_weight_training": False, "external_ai_inference": False,
        },
        "evaluation": evaluation,
        "started_at": started_at, "finished_at": datetime.now(timezone.utc).isoformat(),
    }


def run_ifstruct(limit: int | None) -> dict[str, Any]:
    spec = SOURCES["ifstruct"]
    started_at = datetime.now(timezone.utc).isoformat()
    rows = _load_rows(spec["repo"], spec["config"], spec["split"], spec["revision"], limit)
    responses: dict[str, str] = {}
    input_rejected = 0
    with tempfile.TemporaryDirectory(prefix="moc-hf-ifstruct-") as temporary:
        agent = MocLocalAgent(Path(temporary) / "moc-ifstruct.sqlite3")
        try:
            for index, row in enumerate(rows):
                case_id = str(row.get("doc_id") if row.get("doc_id") is not None else index)
                prompt = _text(row.get("prompt"))
                if not prompt or len(prompt) > 5000:
                    input_rejected += 1
                    responses[case_id] = ""
                    continue
                try:
                    responses[case_id] = agent.ask(prompt).answer
                except ValueError:
                    input_rejected += 1
                    responses[case_id] = ""
        finally:
            agent.close()
    evaluation = evaluate_ifstruct_rows(rows, responses)
    evaluation["metrics"]["input_rejected_count"] = input_rejected
    return {
        "status": "completed", "benchmark": "ifstruct", "source": spec,
        "evaluation_scope": {
            "mode": "structured_output_validation",
            "query_count": len(rows), "query_limit": limit, "split": spec["split"],
            "datahub_policy": "mandatory_on", "store": "temporary_sqlite_only",
            "production_datahub_mutated": False,
            "model_weight_training": False, "external_ai_inference": False,
        },
        "evaluation": evaluation,
        "started_at": started_at, "finished_at": datetime.now(timezone.utc).isoformat(),
    }


def run_one(name: str, limit: int | None) -> dict[str, Any]:
    if name == "gsm8k":
        return run_gsm8k(limit)
    if name == "ragtruth":
        return run_ragtruth(limit)
    if name == "memorybench":
        return run_memorybench(limit)
    if name == "ifstruct":
        return run_ifstruct(limit)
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


def _build_suite_report(
    results: list[dict[str, Any]],
    failures: int,
    limit: int,
    run_all: bool,
    run_status: str,
    created_at: str,
    active_benchmark: str | None = None,
) -> dict[str, Any]:
    """Build the same report schema for live checkpoints and the final result."""
    report_results = list(results)
    if run_all:
        for name, reason in DEFERRED.items():
            classification = BENCHMARK_CLASSIFICATION[name]
            report_results.append({
                "status": classification["status"],
                "benchmark": name,
                "classification": classification,
                "reason": reason,
                "evaluation_scope": {"mode": "not_run_no_valid_adapter"},
            })
    return {
        "schema_version": SUITE_VERSION,
        "agent": "MocLocalAgent / UnifiedRetrieval + deterministic computation dispatcher",
        "created_at": created_at,
        "run_status": run_status,
        "active_benchmark": active_benchmark,
        "last_completed_benchmark": next(
            (item.get("benchmark") for item in reversed(results)
             if item.get("status") == "completed"),
            None,
        ),
        "run_kind": "diagnostic_sample_not_independent_acceptance",
        "limit_per_benchmark": limit,
        "datahub_policy": "mandatory_on",
        "production_datahub_mutated": False,
        "temporary_sqlite_only": True,
        "model_weight_training": False,
        "external_ai_inference": False,
        "benchmark_inventory": benchmark_classification_rows(),
        "completed_count": sum(item.get("status") == "completed" for item in report_results),
        "not_run_count": sum(
            item.get("evaluation_scope", {}).get("mode") == "not_run_no_valid_adapter"
            for item in report_results
        ),
        "failed_count": failures,
        "deferred_benchmarks": DEFERRED,
        "results": report_results,
        "interpretation": (
            "Retrieval adapters report document-ranking diagnostics on their stated source splits. "
            "GSM8K separately measures exact numeric answers and abstentions from Mộc's existing deterministic "
            "computation dispatcher; it does not use model generation or infer missing reasoning steps. "
            "These results do not certify semantic entailment, hallucination refusal, long-term memory, "
            "or the browser JavaScript runtime. Unsupported benchmark families remain unscored until "
            "a matching evaluator and verified labels exist. A capped sample is not independent human-reviewed acceptance."
        ),
    }


def _write_suite_report(path: Path, report: Mapping[str, Any]) -> None:
    """Atomically persist a report so a timed-out run leaves its last checkpoint."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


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
        help="Deterministic uniform streaming sample cap. Use 0 to run all available labelled queries.",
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
    created_at = datetime.now(timezone.utc).isoformat()
    for name in names:
        print(json.dumps({
            "benchmark": name, "status": "started",
            "limit": args.limit_per_benchmark,
        }, ensure_ascii=False), flush=True)
        if args.output:
            _write_suite_report(
                args.output,
                _build_suite_report(
                    results, failures, args.limit_per_benchmark, run_all,
                    "running", created_at, active_benchmark=name,
                ),
            )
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
            elif scope["mode"] == "retrieval_only":
                summary.update({"documents": scope["corpus_documents"], "mrr": aggregate.get("mrr"),
                                "recall_at_1": aggregate.get("recall@1"), "recall_at_3": aggregate.get("recall@3")})
            elif scope["mode"] == "episodic_memory_evidence_retrieval":
                summary.update({"evidence_recall_at_5": aggregate.get("evidence_recall_at_k"),
                                "evidence_mrr_at_5": aggregate.get("evidence_mrr_at_k")})
            elif scope["mode"] == "structured_output_validation":
                summary.update({"binary_pass_rate": aggregate.get("binary_pass_rate"),
                                "parse_rate": aggregate.get("parse_rate")})
            else:
                summary.update({"moc_abstention_rate": aggregate.get("moc_abstention_rate"),
                                "lexical_support_rate": aggregate.get("lexical_support_rate")})
            print(json.dumps(summary, ensure_ascii=False), flush=True)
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
            print(json.dumps(result, ensure_ascii=False), file=sys.stderr, flush=True)
        if args.output:
            _write_suite_report(
                args.output,
                _build_suite_report(
                    results, failures, args.limit_per_benchmark, run_all,
                    "running", created_at,
                ),
            )

    run_status = "failed" if failures else "completed"
    report = _build_suite_report(
        results, failures, args.limit_per_benchmark, run_all,
        run_status, created_at,
    )
    if args.output:
        _write_suite_report(args.output, report)
    encoded = json.dumps(report, ensure_ascii=False, indent=2)
    print(encoded, flush=True)
    return 1 if failures else 0

if __name__ == "__main__":
    raise SystemExit(main())
