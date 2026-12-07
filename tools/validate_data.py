#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only structural and cross-reference validator for Văn Đạo data."""
from __future__ import annotations
import hashlib, json, re, unicodedata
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

def catalog(label, index_path, detail_dir, required):
    rows = load(index_path)
    if not isinstance(rows, list):
        ERRORS.append(f"{label} index must be a JSON array")
        return [], {}
    by_id, titles = {}, {}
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
        for field in ("tags", "style", "cam_xuc", "the_loai", "aliases"):
            if field in row and not str_list(row[field]):
                ERRORS.append(f"{label} {rid}: {field} must be an array of strings")
        for field in ("era", "nationality", "script", "loai_hinh", "recordType",
                      "authorshipStatus", "attributionNote", "verificationStatus",
                      "verificationNote"):
            if field in row and (not isinstance(row[field], str) or not row[field].strip()):
                ERRORS.append(f"{label} {rid}: {field} must be a non-empty string")
        if label == "Authors":
            if not row.get("era") and rid not in NON_APPLICABLE_AUTHOR_ERA:
                WARNINGS.append(f"Author {rid} has no era")
            if not row.get("style") and rid not in NON_APPLICABLE_AUTHOR_STYLE:
                WARNINGS.append(f"Author {rid} has no style metadata")
        if label == "Works":
            # [FIX] Mảng rỗng phải bị bắt lỗi (str_list([]) trả về True do all() rỗng)
            if not str_list(row.get("the_loai")) or not row.get("the_loai"):
                ERRORS.append(f"Work {rid}: the_loai must be a non-empty string array")
            # Emotional tone is an editorial interpretation, not a factual completeness requirement.
            for field in ("era", "tags"):
                if not row.get(field): WARNINGS.append(f"Work {rid} has no {field} metadata")

    details = {p.stem: p for p in detail_dir.glob("*.json")} if detail_dir.exists() else {}
    if not detail_dir.exists(): ERRORS.append(f"Missing detail folder: {detail_dir.relative_to(ROOT)}")
    for rid, row in by_id.items():
        if "sourceReferences" in row:
            refs = row.get("sourceReferences")
            if not str_list(refs):
                ERRORS.append(f"{label} {rid}: sourceReferences must be an array of non-empty strings")
            else:
                if len(set(refs)) != len(refs): ERRORS.append(f"{label} {rid}: duplicate sourceReferences")
                for url in refs:
                    if not re.match(r"^https?://", url): ERRORS.append(f"{label} {rid}: invalid source URL {url!r}")
        path = details.get(rid)
        if path is None:
            ERRORS.append(f"{label} index id has no detail JSON: {rid}")
            continue
        detail = load(path)
        if not isinstance(detail, dict):
            ERRORS.append(f"{label} detail is not an object: {path.name}")
            continue
        # Core identity and relationship fields must remain aligned.
        for field in ("id", "title"):
            if detail.get(field) != row.get(field):
                ERRORS.append(f"{label} index/detail mismatch: {rid}.{field}")
        if label == "Works" and detail.get("author") != row.get("author"):
            ERRORS.append(f"Work author mismatch between index/detail: {rid}")
        if (detail.get("sourceReferences") or []) != (row.get("sourceReferences") or []):
            ERRORS.append(f"{label} sourceReferences mismatch between index/detail: {rid}")
        if label == "Authors" and detail.get("nationality") != row.get("nationality"):
            ERRORS.append(f"Author nationality mismatch between index/detail: {rid}")

        # Optional newly introduced metadata is compared when both layers publish it.
        # Older detail prose may intentionally omit catalogue facets, so absence is
        # not treated as a data error and this validator never rewrites data files.
        optional_metadata = (
            "aliases", "recordType", "loai_hinh", "the_loai", "era", "script",
            "tags", "cam_xuc", "style", "authorshipStatus", "attributionNote",
            "verificationStatus", "verificationNote"
        )
        for field in optional_metadata:
            if field in row and field in detail and detail[field] != row[field]:
                ERRORS.append(f"{label} index/detail metadata mismatch: {rid}.{field}")
    for rid in sorted(set(details) - set(by_id)):
        WARNINGS.append(f"{label} detail file is not indexed: {rid}")
    return rows, by_id

def validate_genres(categories, works, authors, theory):
    rows = load(DATA / "data-tu-dien-the-loai.json")
    if not isinstance(categories, dict): ERRORS.append("data-the-loai.json must be an object"); categories = {}
    if not isinstance(rows, list): ERRORS.append("data-tu-dien-the-loai.json must be an array"); return []
    theory_ids = {x.get("id") for x in theory if isinstance(x, dict) and isinstance(x.get("id"), str)}
    seen = set()
    for i, g in enumerate(rows):
        if not isinstance(g, dict): ERRORS.append(f"Genre row {i} is not an object"); continue
        gid = g.get("id")
        if not isinstance(gid, str) or not gid: ERRORS.append(f"Genre row {i} has no id"); continue
        if gid in seen: ERRORS.append(f"Duplicate genre id: {gid}")
        seen.add(gid)
        if not isinstance(g.get("name"), str) or not g["name"].strip() or not isinstance(g.get("description"), str) or not g["description"].strip():
            ERRORS.append(f"Genre {gid} missing name/description")
        parent = g.get("parent")
        if not isinstance(parent, str) or parent not in categories:
            ERRORS.append(f"Genre {gid} has unknown parent {parent!r}")
        if "verificationStatus" in g and (not isinstance(g["verificationStatus"], str) or not g["verificationStatus"].strip()):
            ERRORS.append(f"Genre {gid}.verificationStatus must be a non-empty string")
        if "verificationNote" in g and (not isinstance(g["verificationNote"], str) or not g["verificationNote"].strip()):
            ERRORS.append(f"Genre {gid}.verificationNote must be a non-empty string")
        for key, targets, label in (("related", works, "work"), ("relatedAuthors", authors, "author"), ("relatedTheory", theory_ids, "theory")):
            values = g.get(key, [])
            if not isinstance(values, list): ERRORS.append(f"Genre {gid}.{key} must be an array"); continue
            for target in values:
                if not isinstance(target, str) or target not in targets:
                    ERRORS.append(f"Genre {gid} has dangling {label} link {target!r}")
        if "sourceReferences" in g:
            refs = g.get("sourceReferences")
            # [FIX] Đồng bộ với Works: cho phép mảng rỗng (không có nguồn trích dẫn)
            if not str_list(refs):
                ERRORS.append(f"Genre {gid}: sourceReferences must be an array of non-empty strings")
            else:
                if len(set(refs)) != len(refs): ERRORS.append(f"Genre {gid}: duplicate sourceReferences")
                for url in refs:
                    if not re.match(r"^https?://", url): ERRORS.append(f"Genre {gid}: invalid source URL {url!r}")
    return rows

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
            "required": {"id", "title", "nationality"},
            "declared_fields": {"sourceReferences"},
        },
        "node-tinh-hoa": {
            "required": {"id", "title", "author", "desc", "loai_hinh", "the_loai"},
            "declared_fields": set(),
        },
        "node-the-loai": {
            "required": {"id", "name", "parent", "description"},
            "declared_fields": set(),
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
    if "./data/contemplative-prompts.json" not in json_data:
        ERRORS.append("static-assets.json omits contemplative-prompts.json")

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
    prompts = load(DATA / "contemplative-prompts.json")
    if not isinstance(prompts, dict): ERRORS.append("contemplative-prompts.json must be an object")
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
    fortune = load(DATA / "data-van-khi.json")
    if not isinstance(fortune, dict):
        ERRORS.append("data-van-khi.json must be an object")
    else:
        config = fortune.get("config")
        advice = fortune.get("advice")
        if not isinstance(config, dict) or not isinstance(advice, dict):
            ERRORS.append("Vận khí config and advice must be objects")
        elif set(config) != set(advice):
            ERRORS.append("Vận khí config/advice keys are inconsistent")
    quotes = load(DATA / "data-danh-ngon.json")
    if not isinstance(quotes, list): ERRORS.append("data-danh-ngon.json must be an array")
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
    archive = DATA / "tac-pham-chua-xac-minh"
    active_rows = load(DATA / "data-tac-pham.json")
    if not isinstance(active_rows, list):
        ERRORS.append("data-tac-pham.json must be an array")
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

def main():
    print("Văn Đạo — data integrity validation (read-only)")
    works, work_ids = catalog("Works", DATA / "data-tac-pham.json", DATA / "tac-pham", ("id", "title", "author", "desc", "loai_hinh"))
    authors, author_ids = catalog("Authors", DATA / "data-tac-gia.json", DATA / "tac-gia", ("id", "title", "nationality"))
    theory = load(DATA / "data-ly-thuyet.json")
    if not isinstance(theory, list): ERRORS.append("data-ly-thuyet.json must be an array"); theory = []
    for i, row in enumerate(theory):
        if (
            not isinstance(row, dict)
            or not isinstance(row.get("id"), str) or not row["id"].strip()
            or not isinstance(row.get("title"), str) or not row["title"].strip()
            or not isinstance(row.get("content"), str) or not row["content"].strip()
        ):
            ERRORS.append(f"Theory row {i} needs non-empty string id/title/content")
    categories = load(DATA / "data-the-loai.json")
    genres = validate_genres(categories, work_ids, author_ids, theory)
    validate_manifests(authors, works, genres, theory)
    validate_offline_versions()
    validate_auxiliary()
    print(f"Active records: {len(works)} works, {len(authors)} authors, {len(genres)} genres, {len(theory)} theory volumes")
    print(f"Errors: {len(ERRORS)} | Warnings: {len(WARNINGS)}")
    for message in ERRORS: print("ERROR:", message)
    for message in WARNINGS[:30]: print("WARN:", message)
    if len(WARNINGS) > 30: print(f"WARN: ... {len(WARNINGS)-30} additional warnings")
    return 1 if ERRORS else 0

if __name__ == "__main__":
    raise SystemExit(main())
