#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build a complete, machine-readable file and record graph for data/."""
from __future__ import annotations

import argparse
import hashlib
import json
import posixpath
import re
import unicodedata
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUTPUT = DATA / "manifests" / "system-map.json"
SCHEMA_VERSION = 1


def norm(value: object) -> str:
    text = unicodedata.normalize("NFD", str(value or "").lower())
    text = text.replace("đ", "d")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


COLLECTIVE_ATTRIBUTION_LABELS = {
    norm("Nhiều tác giả"), norm("Dân gian"), norm("Dân gian Ê-đê"),
    norm("Tập thể"), norm("Khuyết danh"), norm("Vô danh"),
}


def is_collective_or_anonymous_attribution(work: dict) -> bool:
    if work.get("recordType") == "collection":
        return True
    collective_id = work.get("collectiveAuthorId")
    if isinstance(collective_id, str) and collective_id.strip():
        return True
    authors = work.get("authors")
    if isinstance(authors, list):
        named_authors = {norm(value) for value in authors if isinstance(value, str) and value.strip()}
        if len(named_authors) > 1:
            return True
    author_value = work.get("author")
    labels = list(author_value) if isinstance(author_value, list) else [author_value]
    if isinstance(authors, list):
        labels.extend(authors)
    named_author_values = [
        value for value in labels if isinstance(value, str) and value.strip()
    ]
    if len({norm(value) for value in named_author_values}) > 1:
        return True
    return any(norm(value) in COLLECTIVE_ATTRIBUTION_LABELS for value in named_author_values)


def has_symlink_component(path: Path) -> bool:
    try:
        if DATA.is_symlink():
            return True
        relative = path.relative_to(DATA)
        current = DATA
        for part in relative.parts:
            current = current / part
            if current.is_symlink():
                return True
    except (OSError, RuntimeError, ValueError):
        return True
    return False


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot read {path.relative_to(ROOT)}: {exc}") from exc


def resolve_data_module_path(file_value: object) -> Path | None:
    if not isinstance(file_value, str) or not file_value.strip():
        return None
    raw = file_value.strip()
    if "\\" in raw:
        return None
    relative = Path(raw)
    if relative.is_absolute() or ".." in relative.parts or relative.suffix.lower() != ".js":
        return None
    candidate = DATA / relative
    try:
        if DATA.is_symlink():
            return None
        current = DATA
        for part in relative.parts:
            current = current / part
            if current.is_symlink():
                return None
        data_root = DATA.resolve()
        expected_root = (DATA / "van" / "the-loai").resolve()
        expected_root.relative_to(data_root)
        candidate.resolve().relative_to(expected_root)
    except (OSError, RuntimeError, ValueError):
        return None
    return candidate if candidate.is_file() else None


def load_js_record(path: Path):
    try:
        source = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise ValueError(f"Cannot read {path.relative_to(ROOT)}: {exc}") from exc
    prefix = "const record = "
    marker = ";\nexport default Object.freeze(record);"
    if not source.startswith("// Hồ sơ dữ liệu thể loại") or prefix not in source or marker not in source:
        raise ValueError(f"Invalid genre data module: {path.relative_to(ROOT)}")
    payload = source.split(prefix, 1)[1].split(marker, 1)[0]
    try:
        value = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid genre module payload {path.relative_to(ROOT)}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Genre module payload must be an object: {path.relative_to(ROOT)}")
    return value


def catalog_detail(row, parsed):
    file_value = row.get("file") if isinstance(row, dict) else None
    if not isinstance(file_value, str) or not file_value.strip():
        return {}
    relative = file_value if file_value.startswith("data/") else posixpath.join("data", file_value)
    value = parsed.get(posixpath.normpath(relative), {})
    return value if isinstance(value, dict) else {}


def category_for(path: Path) -> str:
    rel = path.relative_to(DATA).as_posix()
    if path.name == ".gitkeep":
        return "directory-placeholder"
    if rel == "manifests/system-map.json":
        return "generated-map"
    if rel.startswith("manifests/"):
        return "manifest"
    if rel.startswith("ai/"):
        return "ai-catalog"
    if rel == "van/tac-gia/danh-muc.json":
        return "author-catalog"
    if rel == "van/tac-pham/danh-muc.json":
        return "work-catalog"
    if rel.startswith("van/tac-gia/"):
        return "author-detail"
    if rel.startswith("van/tac-pham/danh-gia/cho-xac-minh/"):
        return "unverified-archive"
    if rel.startswith("van/tac-pham/danh-gia/phan-loai/"):
        return "classification"
    if rel.startswith("van/tac-pham/danh-gia/"):
        return "work-detail"
    if rel.startswith("van/the-loai/"):
        return "genre-detail-module"
    if rel.startswith("tac-pham-chua-xac-minh/"):
        return "unverified-archive"
    if rel.startswith("van/tu-dien/"):
        return "dictionary"
    if rel.startswith("data-"):
        stem = path.stem
        return {
            "data-tac-gia": "author-catalog",
            "data-danh-gia-tac-pham": "work-assessment-catalog",
            "data-ly-thuyet": "theory-catalog",
            "data-the-loai": "genre-category-catalog",
            "data-tu-dien-the-loai": "genre-dictionary",
            "data-danh-ngon": "quotes",
            "data-loi-binh": "commentary",
            "data-van-khi": "fortune",
        }.get(stem, "catalog-or-auxiliary")
    return "auxiliary"


def file_id(path: str) -> str:
    return "file:./" + path


def record_type_for(path: str) -> str:
    return {
        "data/van/tac-gia/danh-muc.json": "author",
        "data/van/tac-pham/danh-muc.json": "work",
        "data/van/tu-lieu/ly-thuyet.json": "theory",
        "data/van/the-loai/tu-dien-the-loai.json": "genre",
        "data/van/the-loai/danh-muc.json": "genre-category",
    }.get(path, Path(path).parent.name or "data-record")


def record_id(kind: str, rid: str) -> str:
    return f"record:{kind}:{rid}"


def build_map() -> dict:
    if DATA.is_symlink():
        raise ValueError(f"Data root must not be a symlink: {DATA}")
    paths = []
    for path in DATA.rglob("*"):
        if has_symlink_component(path):
            raise ValueError(f"Symlinked data path is not allowed in the system map: {path}")
        if (
            path.is_file() and path != OUTPUT
            and (not path.name.startswith(".") or path.name == ".gitkeep")
            and not path.name.endswith((".tmp", ".bak", ".swp", "~"))
        ):
            paths.append(path)
    paths.sort()
    files = []
    file_by_path = {}
    parsed = {}
    records = []
    record_lookup = {}
    edges = []
    unresolved = []
    directories = set()

    def add_edge(source: str, target: str, relation: str, field: str):
        edges.append({
            "from": source, "to": target, "relation": relation, "field": field
        })

    for path in paths:
        rel = path.relative_to(ROOT).as_posix()
        fid = file_id(rel)
        raw = path.read_bytes()
        generated_manifest = rel in {
            "data/manifests/static-assets.json",
            "data/manifests/data-version.json",
        }
        entry = {
            "id": fid,
            "path": "./" + rel,
            "category": category_for(path),
            "format": path.suffix.lstrip(".").lower() or "binary",
            "bytes": None if generated_manifest else len(raw),
            "sha256": None if generated_manifest else hashlib.sha256(raw).hexdigest(),
        }
        if generated_manifest:
            entry["hashNote"] = "Content metadata omitted because this generated manifest is rewritten later in the same automation pipeline."
        if path.suffix.lower() == ".json":
            value = load_json(path)
            parsed[rel] = value
            entry["rootType"] = "array" if isinstance(value, list) else type(value).__name__
            entry["topLevelKeys"] = sorted(value.keys()) if isinstance(value, dict) else []
            rows = value if isinstance(value, list) else []
            if isinstance(value, dict) and rel == "data/van/the-loai/danh-muc.json":
                rows = [{"id": key, "label": val} for key, val in value.items()]
            entry["recordCount"] = sum(isinstance(row, dict) for row in rows)
            ids = [row.get("id") for row in rows if isinstance(row, dict) and isinstance(row.get("id"), str) and row.get("id").strip()]
            entry["recordIds"] = ids
        files.append(entry)
        file_by_path[rel] = entry

    # Create record nodes for every top-level identified row in catalogues and archives.
    for rel, value in parsed.items():
        rows = value if isinstance(value, list) else []
        if isinstance(value, dict) and rel == "data/van/the-loai/danh-muc.json":
            rows = [{"id": key, "label": val} for key, val in value.items()]
        kind = record_type_for(rel)
        for index, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            rid = row.get("id")
            if not isinstance(rid, str) or not rid.strip():
                continue
            key = record_id(kind, rid)
            if key in record_lookup:
                unresolved.append({
                    "type": "duplicate-record-id", "id": rid,
                    "files": [record_lookup[key]["sourceFile"], "./" + rel]
                })
                continue
            label = row.get("title") or row.get("name") or row.get("label") or rid
            node = {
                "id": key,
                "recordType": kind,
                "recordId": rid,
                "label": str(label),
                "sourceFile": "./" + rel,
                "fields": sorted(row.keys()),
            }
            records.append(node)
            record_lookup[key] = node
            add_edge(key, file_id(rel), "stored-in", "sourceFile")

    # Pair each active catalogue record with its explicitly declared detail path.
    for kind, catalogue_path in (
        ("author", "data/van/tac-gia/danh-muc.json"),
        ("work", "data/van/tac-pham/danh-muc.json"),
    ):
        catalogue_rows = parsed.get(catalogue_path, [])
        for row in catalogue_rows if isinstance(catalogue_rows, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str):
                continue
            file_value = row.get("file")
            if not isinstance(file_value, str) or not file_value.strip():
                unresolved.append({
                    "type": "missing-detail-file-reference",
                    "record": record_id(kind, row["id"]),
                })
                continue
            rel = file_value if file_value.startswith("data/") else posixpath.join("data", file_value)
            rel = posixpath.normpath(rel)
            target = record_id(kind, row["id"])
            if rel in file_by_path:
                add_edge(target, file_id(rel), "has-detail", "file")
            else:
                unresolved.append({
                    "type": "missing-detail-file", "record": target,
                    "expectedPath": "./" + rel
                })

    works = parsed.get("data/van/tac-pham/danh-muc.json", [])
    for row in works if isinstance(works, list) else []:
        if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row.get("id").strip():
            continue
        detail = catalog_detail(row, parsed)
        work_record = {**detail, **row}
        source = record_id("work", row["id"])
        for field, relation in (
            ("authorId", "author-id-reference"),
            ("traditionalAttributionId", "traditional-attribution"),
            ("collectiveAuthorId", "collective-attribution"),
        ):
            if field not in work_record:
                continue
            author_id = work_record.get(field)
            if not isinstance(author_id, str) or not author_id.strip():
                unresolved.append({
                    "type": "invalid-author-reference",
                    "record": source,
                    "field": field,
                    "value": author_id,
                })
                continue
            target = record_id("author", author_id)
            if target not in record_lookup:
                unresolved.append({
                    "type": "missing-author-reference",
                    "record": source,
                    "field": field,
                    "value": author_id,
                })
                continue
            add_edge(source, target, relation, field)
            add_edge(target, source, "has-" + relation, field)

        author = work_record.get("author")
        authorship_status = work_record.get("authorshipStatus")
        if not (isinstance(authorship_status, str) and authorship_status.strip().lower() == "verified"):
            if isinstance(author, str) and author.strip():
                unresolved.append({
                    "type": "non-verified-author-attribution",
                    "record": source,
                    "value": author,
                    "status": authorship_status if isinstance(authorship_status, str) and authorship_status.strip() else "missing-or-invalid",
                    "resolution": "No individual authored-by edge is created unless authorshipStatus is explicitly verified."
                })
            continue

        # Collective, anonymous and collection records never create an
        # individual authored-by edge, even if their status says "verified".
        if is_collective_or_anonymous_attribution(work_record):
            unresolved.append({
                "type": "collective-or-anonymous-attribution",
                "record": source,
                "value": work_record.get("author") or work_record.get("authors") or work_record.get("collectiveAuthorId"),
                "resolution": "Collective/anonymous attribution is preserved as a reference, not an individual authorship claim."
            })
            continue

        # An explicit verified authorId is authoritative; do not fall back to
        # a potentially conflicting display-name match.
        if "authorId" in work_record:
            author_id = work_record.get("authorId")
            if not isinstance(author_id, str) or not author_id.strip():
                continue
            target = record_id("author", author_id)
            if target in record_lookup:
                add_edge(source, target, "authored-by", "verified-authorId")
                add_edge(target, source, "authored-work", "verified-authorId")
            continue

        if not isinstance(work_record.get("authorId"), str) or not work_record["authorId"].strip():
            unresolved.append({"type": "verified-author-missing-author-id", "record": source, "value": work_record.get("author")})

    # Genre relations are ID-based. Detail fields live in sibling JavaScript modules.
    genre_catalog = parsed.get("data/van/the-loai/tu-dien-the-loai.json", [])
    genre_rows = []
    for catalogue_row in genre_catalog if isinstance(genre_catalog, list) else []:
        if not isinstance(catalogue_row, dict):
            continue
        file_value = catalogue_row.get("file")
        if not isinstance(file_value, str) or not file_value.strip():
            unresolved.append({"type": "genre-missing-detail-module", "id": catalogue_row.get("id")})
            continue
        module_path = resolve_data_module_path(file_value)
        if module_path is None:
            unresolved.append({"type": "genre-detail-module-invalid-path", "id": catalogue_row.get("id"), "file": file_value})
            continue
        detail = load_js_record(module_path)
        genre_rows.append({**detail, **catalogue_row})
    for row in genre_rows:
        if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row.get("id").strip():
            continue
        source = record_id("genre", row["id"])
        for field, target_kind, relation in (
            ("related", "work", "related-work"),
            ("relatedAuthors", "author", "related-author"),
            ("relatedTheory", "theory", "related-theory"),
        ):
            values = row.get(field, [])
            if not isinstance(values, list):
                unresolved.append({"type": "invalid-reference-list", "record": source, "field": field})
                continue
            for target_id in values:
                target = record_id(target_kind, str(target_id))
                if target in record_lookup:
                    add_edge(source, target, relation, field)
                else:
                    unresolved.append({
                        "type": "dangling-record-reference", "record": source,
                        "field": field, "targetId": target_id
                    })

    # Genre parent categories and work genre labels.
    category_values = parsed.get("data/van/the-loai/danh-muc.json", {})
    category_rows = category_values if isinstance(category_values, list) else (
        [{"id": key, "name": value} for key, value in category_values.items()]
        if isinstance(category_values, dict) else []
    )
    category_ids = {
        row.get("id") for row in category_rows
        if isinstance(row, dict) and isinstance(row.get("id"), str) and row.get("id").strip()
    }
    if category_ids:
        genre_name_lookup = {}
        for row in genre_rows if isinstance(genre_rows, list) else []:
            if isinstance(row, dict) and isinstance(row.get("id"), str) and row.get("id").strip():
                genre_name_lookup[norm(row.get("name"))] = record_id("genre", row["id"])
        for row in genre_rows if isinstance(genre_rows, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row.get("id").strip():
                continue
            parent = row.get("parent")
            if isinstance(parent, str) and parent in category_ids:
                add_edge(record_id("genre", row["id"]), record_id("genre-category", parent), "belongs-to-category", "parent")
            else:
                unresolved.append({
                    "type": "unknown-genre-parent", "record": record_id("genre", row["id"]),
                    "value": parent
                })
        for row in works if isinstance(works, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str):
                continue
            source = record_id("work", row["id"])
            if row.get("referenceStatus") == "blocked":
                unresolved.append({"type": "blocked-work-reference", "record": source, "issues": row.get("referenceIssues", [])})
                continue
            category_id = row.get("categoryId")
            if isinstance(category_id, str) and category_id in category_ids:
                add_edge(source, record_id("genre-category", category_id), "classified-in", "categoryId")
            elif category_id is not None:
                unresolved.append({"type": "unknown-work-category", "record": source, "value": category_id})
            genre_ids = row.get("genreIds", [])
            if not isinstance(genre_ids, list):
                unresolved.append({"type": "invalid-work-genre-ids", "record": source})
                continue
            for genre_id in genre_ids:
                target = record_id("genre", str(genre_id))
                if target in record_lookup:
                    add_edge(source, target, "classified-as", "genreIds")
                else:
                    unresolved.append({"type": "dangling-work-genre-id", "record": source, "genreId": genre_id})
            text_record_file = row.get("textRecordFile")
            if text_record_file:
                relative = text_record_file if str(text_record_file).startswith("data/") else posixpath.join("data", str(text_record_file))
                relative = posixpath.normpath(relative)
                if relative in file_by_path:
                    add_edge(source, file_id(relative), "has-text-record", "textRecordFile")
                else:
                    unresolved.append({"type": "missing-text-record-file", "record": source, "expectedPath": "./" + relative})
            content_file = row.get("contentFile")
            if content_file:
                relative = content_file if str(content_file).startswith("data/") else posixpath.join("data", str(content_file))
                relative = posixpath.normpath(relative)
                if relative in file_by_path:
                    add_edge(source, file_id(relative), "has-original-text", "contentFile")
                else:
                    unresolved.append({"type": "missing-original-text-file", "record": source, "expectedPath": "./" + relative})

    # Resolve file references declared by the system manifests.
    manifest_index = parsed.get("data/manifests/index.json")
    if isinstance(manifest_index, dict):
        manifest_nodes = manifest_index.get("nodes", [])
        if not isinstance(manifest_nodes, list):
            unresolved.append({
                "type": "invalid-manifest-node-list",
                "file": "./data/manifests/index.json"
            })
            manifest_nodes = []
        for node in manifest_nodes:
            if not isinstance(node, dict):
                continue
            manifest = node.get("manifest")
            if isinstance(manifest, str):
                target_path = posixpath.normpath((Path("data/manifests") / manifest).as_posix())
                if target_path in file_by_path:
                    add_edge(file_id("data/manifests/index.json"), file_id(target_path), "routes-to-manifest", "nodes[].manifest")
                else:
                    unresolved.append({"type": "missing-manifest-target", "value": manifest})
    for rel, value in parsed.items():
        if not rel.startswith("data/manifests/") or not isinstance(value, dict):
            continue
        source = file_id(rel)
        endpoint = value.get("endpoint")
        if isinstance(endpoint, str):
            target_path = posixpath.normpath((Path(rel).parent / endpoint).as_posix())
            if target_path in file_by_path:
                add_edge(source, file_id(target_path), "loads-index", "endpoint")
            else:
                unresolved.append({"type": "missing-endpoint", "file": "./" + rel, "value": endpoint})
        detail = value.get("detailEndpoint")
        if isinstance(detail, dict):
            base = detail.get("basePath")
            if isinstance(base, str):
                directory = posixpath.normpath((Path(rel).parent / base).as_posix()).rstrip("/")
                directories.add(directory)
                add_edge(source, "dir:./" + directory, "loads-detail-directory", "detailEndpoint.basePath")
        if rel.endswith("/index.json"):
            routing = value.get("routing", {})
            if isinstance(routing, dict):
                manifest_nodes = value.get("nodes", [])
                if not isinstance(manifest_nodes, list):
                    unresolved.append({
                        "type": "invalid-manifest-node-list",
                        "file": "./" + rel
                    })
                    manifest_nodes = []
                manifest_by_node = {
                    n.get("id"): n.get("manifest") for n in manifest_nodes
                    if isinstance(n, dict) and isinstance(n.get("id"), str) and n.get("id").strip()
                }
                for route, node_id in routing.items():
                    if not isinstance(node_id, str) or node_id not in manifest_by_node:
                        unresolved.append({"type": "unresolved-route", "route": route, "nodeId": node_id})
    static = parsed.get("data/manifests/static-assets.json")
    if isinstance(static, dict):
        for group, members in static.items():
            if not isinstance(members, list):
                continue
            for item in members:
                if isinstance(item, str):
                    target_path = item.removeprefix("./")
                    if target_path.startswith("data/") and target_path in file_by_path:
                        add_edge(file_id("data/manifests/static-assets.json"), file_id(target_path), "includes-data-asset", group)
    versions = parsed.get("data/manifests/data-version.json")
    if isinstance(versions, dict) and isinstance(versions.get("files"), dict):
        for item in versions["files"]:
            if not isinstance(item, str) or not item.strip():
                unresolved.append({"type": "invalid-versioned-file", "value": item})
                continue
            target_path = item.removeprefix("./")
            if target_path in file_by_path:
                add_edge(file_id("data/manifests/data-version.json"), file_id(target_path), "tracks-revision-of", "files")
            elif target_path != "data/manifests/system-map.json":
                unresolved.append({"type": "missing-versioned-file", "value": item})

    # Keep graph output deterministic and easy to diff.
    edges = sorted(edges, key=lambda x: (x["from"], x["relation"], x["to"], x["field"]))
    records.sort(key=lambda x: x["id"])
    unresolved.sort(key=lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True))
    category_counts = Counter(item["category"] for item in files)
    record_counts = Counter(item["recordType"] for item in records)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "mapVersion": "0.0.0",
        "generatedOn": date.today().isoformat(),
        "description": "Complete inventory and relationship graph for every file under data/. The generated map excludes itself to avoid a self-referential hash.",
        "scope": {
            "root": "./data/",
            "includesAllFiles": True,
            "selfFileExcluded": "./data/manifests/system-map.json",
            "recordNodes": "All top-level JSON records with canonical IDs, including archived records and category keys.",
        },
        "summary": {
            "fileCount": len(files),
            "recordCount": len(records),
            "edgeCount": len(edges),
            "directoryCount": len(directories),
            "unresolvedReferenceCount": len(unresolved),
            "filesByCategory": dict(sorted(category_counts.items())),
            "recordsByType": dict(sorted(record_counts.items())),
        },
        "files": files,
        "directories": [{"id": "dir:./" + p, "path": "./" + p + "/"} for p in sorted(directories)],
        "records": records,
        "edges": edges,
        "unresolvedReferences": unresolved,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Build or verify the complete data-system map.")
    parser.add_argument("--check", action="store_true", help="Fail if the committed map is stale.")
    args = parser.parse_args()
    generated = build_map()
    serialized = json.dumps(generated, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if not OUTPUT.is_file() or OUTPUT.read_text(encoding="utf-8") != serialized:
            print("ERROR: data/manifests/system-map.json is missing or stale; run python tools/build_data_map.py")
            return 1
        print(f"OK: {generated['summary']['fileCount']} files, {generated['summary']['recordCount']} records, {generated['summary']['edgeCount']} edges.")
        return 0
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(serialized, encoding="utf-8")
    print(f"Generated {OUTPUT.relative_to(ROOT)}")
    print(json.dumps(generated["summary"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
