"""Audit ID ↔ path ↔ metadata ↔ extracted content for an ingested Mộc database."""
from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
from pathlib import Path
from typing import Any, Iterator
import sys

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
if str(REPOSITORY_ROOT) not in sys.path:
    sys.path.insert(0, str(REPOSITORY_ROOT))

from moc.agent.local_agent import _pick, _primary_author, _record_body, normalize


def walk_records(value: Any) -> Iterator[dict[str, Any]]:
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_records(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_records(child)


def stable_source_id(value: Any) -> str:
    return str(value or "").strip().rsplit("#", 1)[-1]


def load_source(path: Path) -> Any:
    text = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".jsonl":
        return [json.loads(line) for line in text.splitlines() if line.strip()]
    if path.suffix.lower() == ".js":
        source = "\n".join(
            line for line in text.splitlines()
            if not line.lstrip().startswith("//")
        )
        import re
        match = re.search(
            r"const\s+record\s*=\s*(\{.*\})\s*;\s*export\s+default",
            source, flags=re.DOTALL,
        )
        if not match:
            raise ValueError("unsupported static JavaScript data record")
        return json.loads(match.group(1))
    if path.suffix.lower() == ".md":
        import re
        heading = re.search(r"^#\s+(.+)$", text, flags=re.MULTILINE)
        return {
            "id": path.as_posix(),
            "title": heading.group(1).strip() if heading else path.stem,
            "content": text,
        }
    return json.loads(text)


def walk_source_records(value: Any, source_path: str) -> Iterator[dict[str, Any]]:
    if isinstance(value, dict):
        yield value
        collection_id = _pick(value, "id", "slug", "key")
        collection_title = _pick(value, "title", "name", "label")
        for key, child in value.items():
            if key == "selectedPoems" and isinstance(child, list):
                for poem in child:
                    if not isinstance(poem, dict):
                        continue
                    enriched = dict(poem)
                    if collection_id and collection_title:
                        enriched.setdefault("collectionId", f"{source_path}#{collection_id}")
                        enriched.setdefault("collectionTitle", collection_title)
                    yield from walk_source_records(enriched, source_path)
            else:
                yield from walk_source_records(child, source_path)
    elif isinstance(value, list):
        for child in value:
            yield from walk_source_records(child, source_path)


def _source_items_as_ingested(document: Any, source_path: str) -> list[Any]:
    """Replay ingest_directory's top-level record selection without inventing IDs."""
    if isinstance(document, list):
        return document
    if not isinstance(document, dict):
        return []

    if isinstance(document.get("selectedPoems"), list):
        collection = dict(document)
        collection.pop("selectedPoems", None)
        items: list[Any] = [collection]
        collection_id = _pick(document, "id", "slug", "key")
        collection_title = _pick(document, "title", "name", "label")
        for poem in document["selectedPoems"]:
            if not isinstance(poem, dict):
                items.append(poem)
                continue
            enriched = dict(poem)
            if collection_id and collection_title:
                enriched.setdefault("collectionId", f"{source_path}#{collection_id}")
                enriched.setdefault("collectionTitle", collection_title)
            items.append(enriched)
        return items

    if (
        isinstance(document.get("groups"), (list, dict))
        and not _pick(document, "id", "slug", "key", "title", "name", "label", "term")
    ):
        return []

    if isinstance(document.get("records"), list):
        return document["records"]

    return [document]


def find_source_record(
    document: Any,
    source_id: str,
    record_kind: str = "",
    source_path: str = "",
) -> dict[str, Any] | None:
    target = stable_source_id(source_id)

    # ingest_directory assigns record-N only when that source item has no
    # explicit id/slug/key. Resolve that ordinal against the exact same ordered
    # top-level items used by ingestion. This covers legacy dictionaries and
    # arrays such as quotes/terms without treating nested prose as records.
    synthetic = __import__("re").fullmatch(r"record-(\d+)", target)
    if synthetic:
        index = int(synthetic.group(1))
        items = _source_items_as_ingested(document, source_path)
        if 1 <= index <= len(items):
            candidate = items[index - 1]
            if isinstance(candidate, dict) and not _pick(candidate, "id", "slug", "key"):
                return candidate

    candidates: list[dict[str, Any]] = []
    for item in walk_source_records(document, source_path):
        direct_id = stable_source_id(_pick(item, "id", "slug", "key", "code"))
        if direct_id == target:
            candidates.append(item)
            continue
        if record_kind == "poetry_collection":
            collection_id = stable_source_id(_pick(item, "collectionId", "collection_id"))
            if collection_id == target:
                candidates.append(item)
    if not candidates:
        return None
    return candidates[0]


def audit_database(db_path: str | Path, repo_root: str | Path) -> dict[str, Any]:
    root = Path(repo_root).resolve()
    data_root = (root / "data").resolve()
    db = sqlite3.connect(str(db_path))
    db.row_factory = sqlite3.Row
    errors: list[dict[str, str]] = []
    checked_files: set[str] = set()
    checked = 0
    body_checked = 0
    body_unchecked_collection = 0

    def add(code: str, record_id: str, detail: str) -> None:
        if len(errors) < 200:
            errors.append({"code": code, "record_id": record_id, "detail": detail})

    try:
        rows = db.execute(
            "SELECT id,title,author,body,raw_json,record_kind FROM knowledge ORDER BY id"
        ).fetchall()
        for row in rows:
            checked += 1
            record_id = str(row["id"] or "")
            try:
                raw = json.loads(row["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError) as exc:
                add("invalid_raw_json", record_id, str(exc))
                continue
            if not isinstance(raw, dict):
                add("raw_json_not_object", record_id, "raw_json must decode to an object")
                continue

            source_path = str(raw.get("_moc_source_path") or "").replace("\\", "/").strip()
            source_id = str(raw.get("_moc_source_id") or "").strip()
            repository_path = str(raw.get("_moc_repo_path") or "").replace("\\", "/").strip()
            if not source_path or not source_id or not repository_path:
                add("missing_provenance", record_id, "source path, source ID or repository path is missing")
                continue
            if repository_path != "data/" + source_path:
                add("repository_path_mismatch", record_id, repository_path)
                continue
            if record_id != source_path + "#" + source_id:
                add("record_id_mismatch", record_id, f"expected {source_path}#{source_id}")
                continue

            source_file = (root / repository_path).resolve()
            if data_root not in source_file.parents or not source_file.is_file():
                add("source_file_missing_or_unsafe", record_id, repository_path)
                continue
            checked_files.add(repository_path)
            try:
                document = load_source(source_file)
            except (OSError, UnicodeError, json.JSONDecodeError) as exc:
                add("source_file_unreadable", record_id, f"{repository_path}: {exc}")
                continue

            candidate = find_source_record(
                document, source_id, str(row["record_kind"] or ""), source_path
            )
            if candidate is None:
                add("source_record_not_found", record_id, repository_path)
                continue

            source_title = _pick(candidate, "title", "name", "label", "term")
            stored_title = str(row["title"] or "")
            if source_title and normalize(source_title) != normalize(stored_title):
                add("title_mismatch", record_id, f"source={source_title!r}; stored={stored_title!r}")

            source_author = _primary_author(_pick(candidate, "author", "authorName", "author_name"))
            stored_author = str(row["author"] or "")
            if source_author and stored_author and normalize(source_author) != normalize(stored_author):
                add("author_mismatch", record_id, f"source={source_author!r}; stored={stored_author!r}")

            if str(row["record_kind"] or "") == "poetry_collection":
                body_unchecked_collection += 1
                continue
            source_body = _record_body(candidate)
            stored_body = str(row["body"] or "")
            source_hash = hashlib.sha256(source_body.encode("utf-8")).hexdigest()
            stored_hash = hashlib.sha256(stored_body.encode("utf-8")).hexdigest()
            body_checked += 1
            if source_hash != stored_hash:
                add(
                    "body_mismatch", record_id,
                    f"source_sha256={source_hash}; stored_sha256={stored_hash}",
                )
    finally:
        db.close()

    return {
        "ok": not errors,
        "records_checked": checked,
        "source_files_checked": len(checked_files),
        "body_records_checked": body_checked,
        "collection_metadata_body_checks_skipped": body_unchecked_collection,
        "error_count": len(errors),
        "errors": errors,
        "policy": "source JSON is authoritative; no content reconstruction or ground-truth inference",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()
    report = audit_database(args.db, args.repo_root)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if args.strict and not report["ok"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
