#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only structural and cross-reference validator for Ngọc Thanh data."""
from __future__ import annotations
import argparse, hashlib, json, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
ERRORS, WARNINGS = [], []

# These records intentionally describe a collective author or a compiler/editor,
# so an individual era or authorial style is not a meaningful required value.
NON_APPLICABLE_AUTHOR_ERA = {"tac-gia-nhieu-tac-gia"}
NON_APPLICABLE_AUTHOR_STYLE = {
    "tac-gia-dang-tran-con",
    "tac-gia-hoai-nam-tu",
    "tac-gia-khong-tu",
    "tac-gia-lao-tu",
    "tac-gia-nhieu-tac-gia",
}

def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        ERRORS.append(f"Missing file: {path.relative_to(ROOT)}")
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        ERRORS.append(f"Invalid JSON in {path.relative_to(ROOT)}: {exc}")
    return None

def norm(value):
    text = unicodedata.normalize("NFD", str(value or "").lower())
    text = text.replace("đ", "d")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()

def str_list(value):
    return isinstance(value, list) and all(isinstance(x, str) and x.strip() for x in value)

def resolve_catalog_detail(row, label, rid, detail_dir):
    file_value = row.get("file")
    if not isinstance(file_value, str) or not file_value.strip():
        ERRORS.append(f"{label} {rid}: missing/invalid file")
        return None
    relative = Path(file_value)
    if relative.is_absolute() or ".." in relative.parts:
        ERRORS.append(f"{label} {rid}: unsafe detail path {file_value!r}")
        return None
    path = ROOT / relative if relative.parts and relative.parts[0] == "data" else DATA / relative
    try:
        if DATA.is_symlink():
            raise ValueError("data directory is a symlink")
        lexical_relative = path.relative_to(DATA)
        current = DATA
        for part in lexical_relative.parts:
            current = current / part
            if current.is_symlink():
                ERRORS.append(f"{label} {rid}: detail path must not be a symlink: {current.relative_to(ROOT)}")
                return None
        resolved = path.resolve()
        resolved.relative_to(ROOT.resolve())
        resolved.relative_to(detail_dir.resolve())
    except (OSError, RuntimeError, ValueError):
        expected = detail_dir.relative_to(ROOT)
        ERRORS.append(f"{label} {rid}: detail path must remain inside {expected}")
        return None
    if not path.is_file():
        ERRORS.append(f"{label} {rid}: missing detail file {file_value}")
        return None
    return path


def validate_author_references(works, authors, detail_dir=None):
    author_ids = {
        author.get("id") for author in authors
        if isinstance(author, dict) and isinstance(author.get("id"), str) and author["id"].strip()
    }
    checked = set()

    def check_record_references(record, work_id, source_label):
        if not isinstance(record, dict):
            return
        for field in ("authorId", "traditionalAttributionId", "attributionCandidateId", "authorSubjectId", "collectiveAuthorId"):
            if field not in record:
                continue
            value = record[field]
            key = (work_id, field, repr(value))
            if key in checked:
                continue
            checked.add(key)
            if not isinstance(value, str) or not value.strip():
                ERRORS.append(f"Works {work_id} ({source_label}): {field} must be a non-empty author ID")
            elif value not in author_ids:
                ERRORS.append(f"Works {work_id} ({source_label}): {field} references unknown author ID {value!r}")

    for work in works:
        if not isinstance(work, dict):
            continue
        work_id = work.get("id", "<no-id>")
        check_record_references(work, work_id, "catalogue")
        if detail_dir is None:
            continue
        detail_path = resolve_catalog_detail(work, "Works", work_id, detail_dir)
        if detail_path is None:
            continue
        detail = load(detail_path)
        if not isinstance(detail, dict):
            continue
        for field in ("authorId", "traditionalAttributionId", "attributionCandidateId", "authorSubjectId", "collectiveAuthorId"):
            if field in work and field in detail and work[field] != detail[field]:
                if field == "authorId":
                    ERRORS.append(
                        f"Works {work_id}: conflicting authorId between detail and catalogue: "
                        f"{detail[field]!r} != {work[field]!r}"
                    )
                else:
                    ERRORS.append(
                        f"Works {work_id}: catalogue/detail mismatch for {field}: "
                        f"{work[field]!r} != {detail[field]!r}"
                    )
        check_record_references(detail, work_id, "detail")


def validate_source_references(label, rid, refs):
    if refs is None:
        return
    if not str_list(refs):
        ERRORS.append(f"{label} {rid}: sourceReferences must be an array of non-empty strings")
        return
    if len(set(refs)) != len(refs):
        ERRORS.append(f"{label} {rid}: duplicate sourceReferences")
    for url in refs:
        if not re.match(r"^https?://", url):
            ERRORS.append(f"{label} {rid}: invalid source URL {url!r}")


def catalog(label, index_path, detail_dir, required):
    rows = load(index_path)
    if not isinstance(rows, list):
        ERRORS.append(f"{label} catalogue must be a JSON array")
        return [], {}
    by_id, titles, referenced_files = {}, {}, set()
    for n, row in enumerate(rows):
        if not isinstance(row, dict):
            ERRORS.append(f"{label} row {n} is not an object")
            continue
        rid = row.get("id")
        if not isinstance(rid, str) or not re.fullmatch(r"[a-z0-9-]+", rid):
            ERRORS.append(f"{label} row {n} has invalid id: {rid!r}")
            continue
        if rid in by_id:
            ERRORS.append(f"{label} duplicate id: {rid}")
        by_id[rid] = row
        for field in required:
            if not isinstance(row.get(field), str) or not row[field].strip():
                ERRORS.append(f"{label} {rid}: missing/invalid {field}")
        title = norm(row.get("title"))
        if title in titles:
            ERRORS.append(f"{label} duplicate normalized title: {rid} / {titles[title]}")
        elif title:
            titles[title] = rid
        if label == "Works" and "authorId" in row and (
            not isinstance(row["authorId"], str) or not row["authorId"].strip()
        ):
            ERRORS.append(f"Works {rid}: authorId must be a non-empty string when present")

        file_value = row.get("file")
        if label == "Authors":
            expected_file = f"van/tac-gia/{rid}.json"
        elif label == "Works":
            category = row.get("loai_hinh")
            expected_file = f"van/tac-pham/danh-gia/{category}/{rid}.json" if isinstance(category, str) and category.strip() else None
        else:
            expected_file = None
        if expected_file is None or file_value != expected_file:
            ERRORS.append(f"{label} {rid}: file path must exactly match canonical ID/category path; expected {expected_file!r}, got {file_value!r}")
            continue

        path = resolve_catalog_detail(row, label, rid, detail_dir)
        if path is None:
            continue
        if path.stem != rid:
            ERRORS.append(f"{label} {rid}: detail filename stem does not match entity ID")
            continue
        if label == "Authors" and path.parent != detail_dir:
            ERRORS.append(f"Author {rid}: profile must be directly inside {detail_dir.relative_to(ROOT)}")
            continue
        if label == "Works" and (path.parent.parent != detail_dir or path.parent.name != row.get("loai_hinh")):
            ERRORS.append(f"Work {rid}: assessment must be inside its exact loai_hinh category folder")
            continue
        referenced_files.add(path.resolve())
        detail = load(path)
        if not isinstance(detail, dict):
            ERRORS.append(f"{label} detail is not an object: {path.relative_to(ROOT)}")
            continue
        for field in ("id", "title"):
            if detail.get(field) != row.get(field):
                ERRORS.append(f"{label} catalogue/detail mismatch: {rid}.{field}")

        if label == "Works":
            for field in ("author", "desc", "loai_hinh"):
                if not isinstance(detail.get(field), str) or not detail[field].strip():
                    ERRORS.append(f"Work {rid}: detail missing/invalid {field}")
            genres = detail.get("the_loai")
            if not str_list(genres) or not genres:
                ERRORS.append(f"Work {rid}: detail the_loai must be a non-empty string array")
            for field in ("era", "tags"):
                if not detail.get(field):
                    WARNINGS.append(f"Work {rid} has no {field} metadata")
        elif label == "Authors":
            if not isinstance(detail.get("nationality"), str) or not detail["nationality"].strip():
                ERRORS.append(f"Author {rid}: detail missing/invalid nationality")
            if not detail.get("era") and rid not in NON_APPLICABLE_AUTHOR_ERA:
                WARNINGS.append(f"Author {rid} has no era")
            if not detail.get("style") and rid not in NON_APPLICABLE_AUTHOR_STYLE:
                WARNINGS.append(f"Author {rid} has no style metadata")

        validate_source_references(label, rid, detail.get("sourceReferences"))

    if not detail_dir.exists():
        ERRORS.append(f"Missing detail folder: {detail_dir.relative_to(ROOT)}")
    else:
        excluded = {"cho-xac-minh", "phan-loai"}
        for path in detail_dir.rglob("*.json"):
            if path.name == "danh-muc.json" or any(part in excluded for part in path.relative_to(detail_dir).parts):
                continue
            if path.resolve() not in referenced_files:
                WARNINGS.append(f"{label} detail file is not indexed: {path.relative_to(detail_dir)}")
    return rows, by_id


def resolve_data_module_path(file_value):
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


def load_js_record(path, label, rid):
    try:
        source = path.read_text(encoding="utf-8")
    except OSError as exc:
        ERRORS.append(f"{label} {rid}: cannot read module: {exc}")
        return None
    prefix = "const record = "
    marker = ";\nexport default Object.freeze(record);"
    if not source.startswith("// Hồ sơ dữ liệu thể loại") or prefix not in source or marker not in source:
        ERRORS.append(f"{label} {rid}: invalid JS data-module envelope")
        return None
    payload = source.split(prefix, 1)[1].split(marker, 1)[0]
    try:
        value = json.loads(payload)
    except json.JSONDecodeError as exc:
        ERRORS.append(f"{label} {rid}: invalid JSON payload in JS module: {exc}")
        return None
    if not isinstance(value, dict):
        ERRORS.append(f"{label} {rid}: JS module payload must be an object")
        return None
    return value


def validate_genres(categories, works, authors, theory):
    rows = load(DATA / "van/the-loai/tu-dien-the-loai.json")
    if not isinstance(categories, list):
        ERRORS.append("data/van/the-loai/danh-muc.json must be an array")
        categories = []
    if not isinstance(rows, list):
        ERRORS.append("data/van/the-loai/tu-dien-the-loai.json must be an array")
        return []

    category_ids, category_names = set(), {}
    for i, category in enumerate(categories):
        if not isinstance(category, dict):
            ERRORS.append(f"Category row {i} is not an object")
            continue
        cid = category.get("id")
        if not isinstance(cid, str) or not cid.strip():
            ERRORS.append(f"Category row {i} has no id")
            continue
        if cid in category_ids:
            ERRORS.append(f"Duplicate category id: {cid}")
        category_ids.add(cid)
        if not isinstance(category.get("name"), str) or not category["name"].strip():
            ERRORS.append(f"Category {cid} missing name")
        file_value = category.get("file")
        if not isinstance(file_value, str) or not file_value.strip():
            ERRORS.append(f"Category {cid} missing module file")
            continue
        module_path = resolve_data_module_path(file_value)
        if module_path is None:
            ERRORS.append(f"Category {cid} has an unsafe or missing module path: {file_value}")
            continue
        detail = load_js_record(module_path, "Category", cid)
        if detail and (detail.get("id") != cid or detail.get("name") != category.get("name")):
            ERRORS.append(f"Category catalogue/module mismatch: {cid}")

    theory_ids = {x.get("id") for x in theory if isinstance(x, dict) and isinstance(x.get("id"), str)}
    seen, full_rows = set(), []
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            ERRORS.append(f"Genre row {i} is not an object")
            continue
        gid = row.get("id")
        if not isinstance(gid, str) or not gid:
            ERRORS.append(f"Genre row {i} has no id")
            continue
        if gid in seen:
            ERRORS.append(f"Duplicate genre id: {gid}")
        seen.add(gid)
        for field in ("name", "parent", "file"):
            if not isinstance(row.get(field), str) or not row[field].strip():
                ERRORS.append(f"Genre {gid} missing/invalid {field}")
        parent = row.get("parent")
        if parent not in category_ids:
            ERRORS.append(f"Genre {gid} has unknown parent {parent!r}")
        file_value = row.get("file")
        if not isinstance(file_value, str) or not file_value.strip():
            continue
        module_path = resolve_data_module_path(file_value)
        if module_path is None:
            ERRORS.append(f"Genre {gid} has an unsafe or missing detail module path: {file_value}")
            continue
        detail = load_js_record(module_path, "Genre", gid)
        if not detail:
            continue
        full_rows.append(detail)
        if detail.get("id") != gid or detail.get("name") != row.get("name") or detail.get("parent") != parent:
            ERRORS.append(f"Genre catalogue/module mismatch: {gid}")
        if not isinstance(detail.get("description"), str) or not detail["description"].strip():
            ERRORS.append(f"Genre {gid} detail missing description")
        for key, targets, target_label in (
            ("related", works, "work"),
            ("relatedAuthors", authors, "author"),
            ("relatedTheory", theory_ids, "theory"),
        ):
            values = detail.get(key, [])
            if not isinstance(values, list):
                ERRORS.append(f"Genre {gid}.{key} must be an array")
                continue
            for target in values:
                if not isinstance(target, str) or target not in targets:
                    ERRORS.append(f"Genre {gid} has dangling {target_label} link {target!r}")
        validate_source_references("Genre", gid, detail.get("sourceReferences"))
    if len(seen) != len(rows):
        ERRORS.append("Genre catalogue contains invalid or duplicate rows")
    return full_rows

def validate_manifests(authors, works, genres, theory):
    index = load(DATA / "manifests/index.json")
    expected = {"node-ky-tai": len(authors), "node-tinh-hoa": len(works), "node-the-loai": len(genres), "node-triet-thuyet": len(theory)}
    if not isinstance(index, dict): ERRORS.append("manifests/index.json must be an object"); return
    raw_nodes = index.get("nodes", [])
    if not isinstance(raw_nodes, list):
        ERRORS.append("manifests/index.json nodes must be an array")
        raw_nodes = []
    nodes = {}
    for node_row in raw_nodes:
        if not isinstance(node_row, dict):
            continue
        node_id = node_row.get("id")
        if not isinstance(node_id, str) or not node_id.strip():
            ERRORS.append("manifests/index.json contains a node with an invalid id")
            continue
        nodes[node_id] = node_row
    schema_contracts = {
        "node-ky-tai": {
            "required": {"id", "title", "file"},
            "declared_fields": {"file"},
        },
        "node-tinh-hoa": {
            "required": {"id", "title", "file", "genreIds"},
            "declared_fields": {"file", "categoryId", "genreIds", "textRecordFile", "contentFile", "contentReferenceStatus", "referenceStatus", "referenceIssues"},
        },
        "node-the-loai": {
            "required": {"id", "name", "parent", "file"},
            "declared_fields": {"file"},
        },
        "node-triet-thuyet": {
            "required": {"id", "title", "content"},
            "declared_fields": set(),
        },
    }
    for node_id, contract in schema_contracts.items():
        if node_id not in nodes:
            continue
        node_manifest = load(DATA / f"manifests/{node_id}.json")
        if not isinstance(node_manifest, dict):
            ERRORS.append(f"Node manifest {node_id} must be a JSON object")
            continue
        schema = node_manifest.get("recordSchema")
        if not isinstance(schema, dict):
            ERRORS.append(f"Node manifest {node_id} has no recordSchema object")
            continue
        required = schema.get("required")
        fields = schema.get("fields")
        if not isinstance(required, list) or any(not isinstance(field, str) or not field.strip() for field in required) or set(required) != contract["required"]:
            ERRORS.append(
                f"Node manifest {node_id} required fields mismatch: "
                f"expected {sorted(contract['required'])}, got {required!r}"
            )
        if not isinstance(fields, list) or any(not isinstance(field, str) or not field.strip() for field in fields):
            ERRORS.append(f"Node manifest {node_id} recordSchema.fields must be an array of non-empty strings")
            continue
        missing_declared = (contract["required"] | contract["declared_fields"]) - set(fields)
        if missing_declared:
            ERRORS.append(
                f"Node manifest {node_id} does not declare fields: {sorted(missing_declared)}"
            )
    for node_id, count in expected.items():
        node = nodes.get(node_id)
        if not node: ERRORS.append(f"Manifest index missing {node_id}"); continue
        if node.get("recordCount") != count: ERRORS.append(f"Index manifest count mismatch {node_id}: {node.get('recordCount')} != {count}")
        detail = load(DATA / f"manifests/{node_id}.json")
        if isinstance(detail, dict) and detail.get("recordCount") != count:
            ERRORS.append(f"Node manifest count mismatch {node_id}: {detail.get('recordCount')} != {count}")
    total = sum(expected.values())
    metadata = index.get("metadata")
    if not isinstance(metadata, dict):
        ERRORS.append("manifests/index.json metadata must be an object")
        metadata = {}
    if metadata.get("totalRecords") != total:
        ERRORS.append(f"Manifest totalRecords mismatch: {metadata.get('totalRecords')} != {total}")
    static = load(DATA / "manifests/static-assets.json")
    if not isinstance(static, dict): ERRORS.append("static-assets.json must be an object"); return
    for group, members in static.items():
        if not isinstance(members, list):
            # [FIX] Không bỏ qua âm thầm — cảnh báo để phát hiện lỗi cấu trúc
            WARNINGS.append(f"static-assets.{group} is not an array")
            continue
        for item in members:
            if not isinstance(item, str): ERRORS.append(f"static-assets.{group} contains non-string path"); continue
            if item != "./" and not (ROOT / item.removeprefix("./")).exists(): ERRORS.append(f"Missing static asset: {item}")
    json_data = static.get("json_data", [])
    if not isinstance(json_data, list):
        ERRORS.append("static-assets.json json_data must be an array")
        json_data = []
    if "./data/ai/prompts/contemplative-prompts.json" not in json_data:
        ERRORS.append("static-assets.json omits data/ai/prompts/contemplative-prompts.json")

    data_modules = static.get("data_modules", [])
    if not isinstance(data_modules, list):
        ERRORS.append("static-assets.json data_modules must be an array")
        data_modules = []
    expected_modules = {
        "./" + path.relative_to(ROOT).as_posix()
        for path in (DATA / "van" / "the-loai").rglob("*.js")
    }
    if set(data_modules) != expected_modules:
        missing = sorted(expected_modules - set(data_modules))
        stale = sorted(set(data_modules) - expected_modules)
        ERRORS.append(f"static-assets.json data_modules mismatch; missing={missing[:8]}, stale={stale[:8]}")

def validate_offline_versions():
    manifest = load(DATA / "manifests/data-version.json")
    if not isinstance(manifest, dict): ERRORS.append("data-version.json must be an object"); return
    if manifest.get("hashAlgorithm") != "git-blob-sha1": ERRORS.append("data-version hashAlgorithm must be git-blob-sha1")
    files = manifest.get("files")
    if not isinstance(files, dict) or not files: ERRORS.append("data-version files must be a non-empty object"); return
    root_resolved = ROOT.resolve()
    for rel, expected in files.items():
        if not isinstance(rel, str) or not rel.strip():
            ERRORS.append(f"Offline manifest contains an invalid path: {rel!r}")
            continue
        relative_path = Path(rel.removeprefix("./"))
        if relative_path.is_absolute() or ".." in relative_path.parts:
            ERRORS.append(f"Offline manifest path escapes repository root: {rel}")
            continue
        if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-f]{40}", expected):
            ERRORS.append(f"Offline manifest has invalid git-blob SHA-1: {rel}")
            continue
        path = (ROOT / relative_path).resolve()
        if not path.is_relative_to(root_resolved):
            ERRORS.append(f"Offline manifest path escapes repository root: {rel}")
            continue
        if not path.is_file():
            ERRORS.append(f"Offline manifest references missing file: {rel}")
            continue
        raw = path.read_bytes()
        actual = hashlib.sha1(b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw).hexdigest()
        if actual != expected:
            ERRORS.append(f"Stale offline revision token: {rel}")

def validate_auxiliary():
    prompts = load(DATA / "ai/prompts/contemplative-prompts.json")
    if not isinstance(prompts, dict): ERRORS.append("data/ai/prompts/contemplative-prompts.json must be an object")
    else:
        for key, value in prompts.items():
            if key.startswith("_"): continue
            questions = value.get("questions") if isinstance(value, dict) else None
            if (
                not isinstance(questions, list)
                or len(questions) != 3
                or any(not isinstance(question, str) or not question.strip() for question in questions)
            ):
                ERRORS.append(f"Prompt dimension {key} must contain exactly 3 non-empty string questions")
    fortune = load(DATA / "van/tu-lieu/van-khi.json")
    if not isinstance(fortune, dict):
        ERRORS.append("data/van/tu-lieu/van-khi.json must be an object")
    else:
        config = fortune.get("config")
        advice = fortune.get("advice")
        if not isinstance(config, dict) or not isinstance(advice, dict):
            ERRORS.append("Vận khí config and advice must be objects")
        elif set(config) != set(advice):
            ERRORS.append("Vận khí config/advice keys are inconsistent")
    quotes = load(DATA / "van/tu-lieu/danh-ngon.json")
    if not isinstance(quotes, list): ERRORS.append("data/van/tu-lieu/danh-ngon.json must be an array")
    else:
        quote_states = {"needs-source", "translated-paraphrase", "original-in-repository", "verified"}
        for i, q in enumerate(quotes):
            if not isinstance(q, dict) or not all(isinstance(q.get(k), str) and q[k].strip() for k in ("text", "author", "source")):
                ERRORS.append(f"Quote row {i} needs non-empty text/author/source")
                continue
            verification_status = q.get("verificationStatus")
            if not isinstance(verification_status, str) or verification_status not in quote_states:
                ERRORS.append(f"Quote row {i} has missing/unknown verificationStatus")
            if verification_status == "original-in-repository" and q.get("author") != "Văn Đạo":
                ERRORS.append(f"Quote row {i}: original-in-repository is reserved for Văn Đạo original text")
    archive = DATA / "van" / "tac-pham" / "danh-gia" / "cho-xac-minh"
    active_rows = load(DATA / "van/tac-pham/danh-muc.json")
    if not isinstance(active_rows, list):
        ERRORS.append("data/van/tac-pham/danh-muc.json must be an array")
        active_rows = []
    active = {
        row.get("id") for row in active_rows
        if isinstance(row, dict) and isinstance(row.get("id"), str) and row.get("id").strip()
    }
    if archive.exists():
        allowed_statuses = {"needs-source", "duplicate-record", "reclassified-as-dictionary-entry"}
        for path in archive.glob("*.json"):
            item = load(path)
            if not isinstance(item, dict):
                ERRORS.append(f"Archived record is not an object: {path.name}")
                continue
            status = item.get("reviewStatus")
            if not isinstance(status, str) or status not in allowed_statuses:
                ERRORS.append(f"Archived record has invalid review status: {path.name}")
            if item.get("activeInCatalogue") is not False:
                ERRORS.append(f"Archived record must be inactive: {path.name}")
            archived_id = item.get("id")
            if isinstance(archived_id, str) and archived_id in active:
                ERRORS.append(f"Archived record remains active: {archived_id}")
            if not isinstance(item.get("auditReason"), str) or not item["auditReason"].strip():
                ERRORS.append(f"Archived record needs an auditReason: {path.name}")
            if status == "duplicate-record":
                if not isinstance(item.get("duplicateOf"), str) or item["duplicateOf"] not in active:
                    ERRORS.append(f"Archived duplicate points to a missing canonical work: {path.name}")
            if status == "reclassified-as-dictionary-entry":
                target = item.get("reclassifiedTo")
                if not isinstance(target, str) or not target.startswith("data/"):
                    ERRORS.append(f"Reclassified record needs a data/ target: {path.name}")
                else:
                    relative_target = Path(target.split("#", 1)[0])
                    if relative_target.is_absolute() or ".." in relative_target.parts:
                        ERRORS.append(f"Reclassified target escapes repository root: {path.name} -> {target}")
                    else:
                        target_path = (ROOT / relative_target).resolve()
                        if not target_path.is_relative_to(ROOT.resolve()) or not target_path.is_file():
                            ERRORS.append(f"Reclassified target does not exist: {path.name} -> {target}")


# All cross-domain joins use canonical IDs and exact file identities; display-name matching is never accepted as a relationship.
def validate_precise_cross_references(works, authors, categories, genres):
    author_rows = {row.get("id"): row for row in authors if isinstance(row, dict)}
    category_ids = {row.get("id") for row in categories if isinstance(row, dict)}
    genre_rows = {row.get("id"): row for row in genres if isinstance(row, dict)}
    relations = {
        "authorId": "works",
        "traditionalAttributionId": "attributedWorks",
        "attributionCandidateId": "unverifiedAttributions",
        "authorSubjectId": "collections",
        "collectiveAuthorId": "collectiveWorks",
    }
    ids = {}
    for label, rows in (("author", authors), ("work", works), ("category", categories), ("genre", genres)):
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("id"), str):
                continue
            rid = row["id"]
            if rid in ids:
                ERRORS.append(f"Duplicate cross-domain ID {rid!r}: {ids[rid]} / {label}")
            ids[rid] = label
    expected = {aid: {section: {} for section in relations.values()} for aid in author_rows}
    for work in works:
        if not isinstance(work, dict):
            continue
        wid = work.get("id", "<no-id>")
        category_id = work.get("categoryId")
        if work.get("referenceStatus") == "blocked":
            if not work.get("referenceIssues") or category_id is not None or work.get("genreIds") != [] or work.get("textRecordFile") or work.get("contentFile"):
                ERRORS.append(f"Work {wid}: blocked record must not expose unverified category/genre/content links")
            continue
        if category_id not in category_ids or category_id != work.get("loai_hinh"):
            ERRORS.append(f"Work {wid}: categoryId must be an existing ID equal to loai_hinh")
        genre_ids = work.get("genreIds")
        if not isinstance(genre_ids, list) or any(not isinstance(gid, str) for gid in genre_ids):
            ERRORS.append(f"Work {wid}: genreIds must be an array of IDs")
            genre_ids = []
        if len(set(genre_ids)) != len(genre_ids):
            ERRORS.append(f"Work {wid}: duplicate genreIds")
        for gid in genre_ids:
            genre = genre_rows.get(gid)
            if not genre:
                ERRORS.append(f"Work {wid}: unknown genre ID {gid!r}")
            elif genre.get("parent") != category_id:
                ERRORS.append(f"Work {wid}: genre {gid} parent differs from categoryId")
        work_file_parts = Path(work.get("file", "")).parts
        if len(work_file_parts) != 5 or work_file_parts[:3] != ("van", "tac-pham", "danh-gia") or work_file_parts[3] != category_id or work_file_parts[4] != wid + ".json":
            ERRORS.append(f"Work {wid}: assessment path must match category ID and work ID filename")
        assessment = resolve_catalog_detail(work, "Works", wid, DATA / "van" / "tac-pham" / "danh-gia")
        detail = load(assessment) if assessment else None
        if isinstance(detail, dict) and (detail.get("categoryId") != category_id or detail.get("genreIds") != genre_ids):
            ERRORS.append(f"Work {wid}: assessment file category/genre ID mismatch")
        text_record_file = work.get("textRecordFile")
        if text_record_file:
            text_parts = Path(text_record_file).parts
            if len(text_parts) != 5 or text_parts[:3] != ("van", "tac-pham", "van-ban") or text_parts[3] != category_id or text_parts[4] != wid + ".json":
                ERRORS.append(f"Work {wid}: text-record path must match category ID and work ID filename")
            text_path = resolve_catalog_detail({"file": text_record_file}, "Text metadata", wid, DATA / "van" / "tac-pham" / "van-ban")
            text_record = load(text_path) if text_path else None
            if not isinstance(text_record, dict) or text_record.get("id") != wid or text_record.get("title") != work.get("title"):
                ERRORS.append(f"Work {wid}: text-record ID/title mismatch")
        content_file = work.get("contentFile")
        if content_file:
            content_parts = Path(content_file).parts
            if len(content_parts) != 5 or content_parts[:3] != ("van", "tac-pham", "van-ban") or content_parts[3] != category_id or content_parts[4] != wid + ".json":
                ERRORS.append(f"Work {wid}: content path must match category ID and work ID filename")
            text_path = resolve_catalog_detail({"file": content_file}, "Original text", wid, DATA / "van" / "tac-pham" / "van-ban")
            original = load(text_path) if text_path else None
            if not isinstance(original, dict) or original.get("id") != wid or original.get("title") != work.get("title") or not isinstance(original.get("content"), str) or not original.get("content", "").strip() or original.get("verificationStatus") not in ("verified", "original-in-repository"):
                ERRORS.append(f"Work {wid}: original-text ID/title/content verification mismatch")
        for field, section in relations.items():
            aid = work.get(field)
            if aid is None:
                continue
            if aid not in author_rows:
                ERRORS.append(f"Work {wid}: {field} points to unknown author ID {aid!r}")
            else:
                expected[aid][section][wid] = work
    for aid, row in author_rows.items():
        author_parts = Path(row.get("file", "")).parts
        if len(author_parts) != 3 or author_parts[:2] != ("van", "tac-gia") or author_parts[2] != aid + ".json":
            ERRORS.append(f"Author {aid}: profile path must match author ID filename")
        profile_path = resolve_catalog_detail(row, "Authors", aid, DATA / "van" / "tac-gia")
        profile = load(profile_path) if profile_path else None
        if not isinstance(profile, dict) or profile.get("id") != aid:
            ERRORS.append(f"Author {aid}: profile ID/path mismatch")
            continue
        for section, work_rows in expected[aid].items():
            actual = {item.get("id"): item for item in profile.get(section, []) if isinstance(item, dict) and isinstance(item.get("id"), str)}
            for wid, work in work_rows.items():
                link = actual.get(wid)
                if not link:
                    ERRORS.append(f"Author {aid}.{section}: missing exact work ID {wid}")
                    continue
                if link.get("file") != work.get("file"):
                    ERRORS.append(f"Author {aid}.{section}.{wid}: wrong assessment path")
                if link.get("catalogFile") != "data/van/tac-pham/danh-muc.json":
                    ERRORS.append(f"Author {aid}.{section}.{wid}: wrong catalogue path")
                if link.get("textRecordFile") != work.get("textRecordFile"):
                    ERRORS.append(f"Author {aid}.{section}.{wid}: text-record path mismatch")
                if link.get("contentReferenceStatus") != work.get("contentReferenceStatus"):
                    ERRORS.append(f"Author {aid}.{section}.{wid}: content-reference status mismatch")
                if link.get("contentFile") != work.get("contentFile"):
                    ERRORS.append(f"Author {aid}.{section}.{wid}: original-text path mismatch")


def main(argv=None):
    parser = argparse.ArgumentParser(description="Read-only catalogue and cross-reference validator.")
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit a machine-readable JSON report instead of human-readable console output.",
    )
    args = parser.parse_args(argv)
    works, work_ids = catalog("Works", DATA / "van/tac-pham/danh-muc.json", DATA / "van" / "tac-pham" / "danh-gia", ("id", "title", "file"))
    authors, author_ids = catalog("Authors", DATA / "van/tac-gia/danh-muc.json", DATA / "van" / "tac-gia", ("id", "title", "file"))
    validate_author_references(works, authors, DATA / "van" / "tac-pham" / "danh-gia")
    theory = load(DATA / "van/tu-lieu/ly-thuyet.json")
    if not isinstance(theory, list): ERRORS.append("data/van/tu-lieu/ly-thuyet.json must be an array"); theory = []
    for i, row in enumerate(theory):
        if (
            not isinstance(row, dict)
            or not isinstance(row.get("id"), str) or not row["id"].strip()
            or not isinstance(row.get("title"), str) or not row["title"].strip()
            or not isinstance(row.get("content"), str) or not row["content"].strip()
        ):
            ERRORS.append(f"Theory row {i} needs non-empty string id/title/content")
    categories = load(DATA / "van/the-loai/danh-muc.json")
    genres = validate_genres(categories, work_ids, author_ids, theory)
    validate_precise_cross_references(works, authors, categories, genres)
    validate_manifests(authors, works, genres, theory)
    validate_offline_versions()
    validate_auxiliary()
    report = {
        "schema_version": "jadeverse.catalog-integrity.v1",
        "ok": not ERRORS,
        "scope": "read_only_catalogue_author_genre_content_and_manifest_validation",
        "counts": {
            "works": len(works),
            "authors": len(authors),
            "genres": len(genres),
            "theory_volumes": len(theory),
            "errors": len(ERRORS),
            "warnings": len(WARNINGS),
        },
        "errors": list(ERRORS),
        "warnings": list(WARNINGS),
    }
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print("Ngọc Thanh — data integrity validation (read-only)")
        print(f"Active records: {len(works)} works, {len(authors)} authors, {len(genres)} genres, {len(theory)} theory volumes")
        print(f"Errors: {len(ERRORS)} | Warnings: {len(WARNINGS)}")
        for message in ERRORS: print("ERROR:", message)
        for message in WARNINGS[:30]: print("WARN:", message)
        if len(WARNINGS) > 30: print(f"WARN: ... {len(WARNINGS)-30} additional warnings")
    return 1 if ERRORS else 0

if __name__ == "__main__":
    raise SystemExit(main())
