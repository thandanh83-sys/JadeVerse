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



def audit_source_inventory(db_path: str | Path, repo_root: str | Path, *, detail_limit: int | None = 200) -> dict[str, Any]:
    """Compare ingestible source-record identities with the SQLite store.

    This is a read-only coverage audit. It never inserts, deletes, repairs or
    approves records. Unsupported formats and internal manifest directories
    are excluded using the same boundaries as LocalStore.ingest_directory().
    """
    root = Path(repo_root).resolve()
    data_root = (root / "data").resolve()
    if not data_root.is_dir():
        raise FileNotFoundError(f"Không tìm thấy thư mục dữ liệu: {data_root}")

    db = sqlite3.connect(str(db_path))
    db.row_factory = sqlite3.Row
    stored: set[tuple[str, str]] = set()
    try:
        rows = db.execute(
            "SELECT id,raw_json FROM knowledge WHERE raw_json LIKE '%_moc_source_path%'"
        ).fetchall()
        for row in rows:
            try:
                raw = json.loads(row["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                continue
            if not isinstance(raw, dict):
                continue
            source_path = str(raw.get("_moc_source_path") or "").replace("\\", "/").strip()
            source_id = str(raw.get("_moc_source_id") or "").strip()
            repository_path = str(raw.get("_moc_repo_path") or "").replace("\\", "/").strip()
            if (
                source_path
                and source_id
                and repository_path == f"data/{source_path}"
                and not Path(source_path).is_absolute()
                and ".." not in Path(source_path).parts
            ):
                stored.add((source_path, source_id))

        expected: set[tuple[str, str]] = set()
        scanned_files = 0
        skipped_internal_files = 0
        unsupported_files = 0
        parse_errors: list[dict[str, str]] = []

        for path in sorted(item for item in data_root.rglob("*") if item.is_file()):
            relative = path.relative_to(data_root).as_posix()
            if (
                relative.startswith(("ai/", "manifests/"))
                or path.name.casefold() == "readme.md"
            ):
                skipped_internal_files += 1
                continue
            if path.name == ".gitkeep" and path.stat().st_size == 0:
                skipped_internal_files += 1
                continue
            if path.suffix.lower() not in {".json", ".jsonl", ".js", ".md"}:
                unsupported_files += 1
                continue

            try:
                document = load_source(path)
                items = _source_items_as_ingested(document, relative)
                for index, item in enumerate(items, 1):
                    if not isinstance(item, dict):
                        raise ValueError(
                            f"record {index} is not an object, matching ingestion's strict behavior"
                        )
                    source_id = str(_pick(item, "id", "slug", "key") or f"record-{index}").strip()
                    if not source_id:
                        source_id = f"record-{index}"
                    expected.add((relative, source_id))
                scanned_files += 1
            except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
                parse_errors.append({"path": relative, "error": str(exc)})

    finally:
        db.close()

    missing = sorted(expected - stored)
    parse_error_paths = {item["path"] for item in parse_errors}
    stale_candidates = sorted(stored - expected)
    # An unreadable source makes its record inventory unknowable. Do not
    # misclassify every stored row from that file as stale.
    unresolved = [item for item in stale_candidates if item[0] in parse_error_paths]
    stale = [item for item in stale_candidates if item[0] not in parse_error_paths]

    def limited(items):
        return items if detail_limit is None else items[:max(0, int(detail_limit))]

    return {
        "ok": not parse_errors and not missing and not stale and not unresolved,
        "read_only": True,
        "files_scanned": scanned_files,
        "files_skipped_internal": skipped_internal_files,
        "unsupported_files_skipped": unsupported_files,
        "expected_source_records": len(expected),
        "stored_source_identities": len(stored),
        "missing_from_store_count": len(missing),
        "missing_from_store": [
            {"source_path": path, "source_id": source_id}
            for path, source_id in limited(missing)
        ],
        "stale_in_store_count": len(stale),
        "stale_in_store": [
            {"source_path": path, "source_id": source_id}
            for path, source_id in limited(stale)
        ],
        "unresolved_due_to_parse_error_count": len(unresolved),
        "unresolved_due_to_parse_error": [
            {"source_path": path, "source_id": source_id}
            for path, source_id in limited(unresolved)
        ],
        "parse_error_count": len(parse_errors),
        "parse_errors": limited(parse_errors),
        "details_truncated": detail_limit is not None and (
            len(missing) > detail_limit or len(stale) > detail_limit
            or len(unresolved) > detail_limit or len(parse_errors) > detail_limit
        ),
        "policy": "read-only identity coverage; parse failures do not imply stale records; no source reconstruction, record deletion or human-review promotion",
    }


def build_source_reconciliation_plan(db_path: str | Path, repo_root: str | Path) -> dict[str, Any]:
    """Build deterministic read-only proposals; never mutate SQLite."""
    root = Path(repo_root).resolve()
    data_root = (root / "data").resolve()
    inventory = audit_source_inventory(db_path, root, detail_limit=None)

    def source_hash(relative: str) -> str | None:
        path = (data_root / relative).resolve()
        if data_root not in path.parents or not path.is_file():
            return None
        digest = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    actions: list[dict[str, Any]] = []
    requirements = [
        "verify_source_identity",
        "review_source_content_and_provenance",
        "review_rights_and_export_policy",
        "confirm_backup_and_recovery_plan",
    ]

    def add_action(action: str, source_path: str, source_id: str | None, explanation: str) -> None:
        item = {
            "action": action,
            "source_path": source_path,
            "source_id": source_id,
            "source_sha256": source_hash(source_path),
            "status": "pending_human_review",
            "requires_human_approval": True,
            "approval_requirements": requirements,
            "mutation": "none",
            "explanation": explanation,
        }
        encoded = json.dumps(item, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        item["action_id"] = hashlib.sha256(encoded.encode("utf-8")).hexdigest()
        actions.append(item)

    for item in inventory["missing_from_store"]:
        add_action(
            "ingest_candidate", item["source_path"], item["source_id"],
            "Source identity is present in the parsed source inventory but absent from SQLite; ingest only after review.",
        )
    for item in inventory["stale_in_store"]:
        add_action(
            "quarantine_candidate", item["source_path"], item["source_id"],
            "Stored identity is absent from a successfully parsed inventory; preserve it until a reviewer decides.",
        )
    for item in inventory["unresolved_due_to_parse_error"]:
        add_action(
            "investigate_parse_error", item["source_path"], item["source_id"],
            "The source file could not be parsed; this is not evidence that the stored record is stale.",
        )
    for item in inventory["parse_errors"]:
        add_action(
            "repair_source_candidate", item["path"], None,
            "Source parsing failed; any repair must be reviewed against the original file and history.",
        )

    actions.sort(key=lambda item: (
        item["source_path"], item["source_id"] or "", item["action"], item["action_id"]
    ))
    plan = {
        "version": "moc.source-reconciliation-plan.v1",
        "status": (
            "in_sync" if inventory["ok"]
            else ("blocked_by_parse_errors" if inventory["parse_error_count"] else "requires_review")
        ),
        "read_only": True,
        "database_mutated": False,
        "automatic_actions_allowed": False,
        "human_approval_required": True,
        "action_count": len(actions),
        "actions": actions,
        "inventory_summary": {
            "ok": inventory["ok"],
            "expected_source_records": inventory["expected_source_records"],
            "stored_source_identities": inventory["stored_source_identities"],
            "missing_from_store_count": inventory["missing_from_store_count"],
            "stale_in_store_count": inventory["stale_in_store_count"],
            "unresolved_due_to_parse_error_count": inventory["unresolved_due_to_parse_error_count"],
            "parse_error_count": inventory["parse_error_count"],
        },
        "policy": "proposal_only; no ingestion, deletion, repair, rights promotion or graph verification is performed",
    }
    canonical = json.dumps(plan, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    plan["plan_id"] = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return {"source_inventory": inventory, "source_reconciliation_plan": plan}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--strict", action="store_true")
    parser.add_argument(
        "--source-inventory",
        action="store_true",
        help="also compare ingestible source-record identities with the SQLite store",
    )
    parser.add_argument(
        "--source-reconciliation-plan",
        action="store_true",
        help="export a deterministic read-only source reconciliation plan",
    )
    args = parser.parse_args()
    report = audit_database(args.db, args.repo_root)
    if args.source_reconciliation_plan:
        report.update(build_source_reconciliation_plan(args.db, args.repo_root))
    elif args.source_inventory:
        report["source_inventory"] = audit_source_inventory(args.db, args.repo_root)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    inventory_ok = (
        not (args.source_inventory or args.source_reconciliation_plan)
        or report["source_inventory"]["ok"]
    )
    return 1 if args.strict and (not report["ok"] or not inventory_ok) else 0


if __name__ == "__main__":
    raise SystemExit(main())
