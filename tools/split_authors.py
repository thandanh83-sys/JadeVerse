#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Split a validated author master array into individual detail JSON and a lightweight ID catalogue."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MASTER_FILE = DATA / "data-tac-gia-master.json"
INDEX_FILE = DATA / "van" / "tac-gia" / "danh-muc.json"
ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def read_json(path: Path, expected_type):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Cannot read {path.relative_to(ROOT)}: {exc}") from exc
    if not isinstance(value, expected_type):
        raise SystemExit(f"{path.relative_to(ROOT)} has an invalid JSON shape")
    return value


def is_safe_detail_destination(destination: Path) -> bool:
    try:
        data_root = DATA.resolve()
        relative = destination.relative_to(DATA)
        current = DATA
        for part in relative.parts:
            current = current / part
            if current.is_symlink():
                return False
        expected_root = (DATA / "van" / "tac-gia").resolve()
        expected_root.relative_to(data_root)
        destination.resolve().relative_to(expected_root)
    except (OSError, RuntimeError, ValueError):
        return False
    return True


def main() -> int:
    if not MASTER_FILE.exists():
        print(f"[SKIP] No master file: {MASTER_FILE.relative_to(ROOT)}")
        return 0

    incoming = read_json(MASTER_FILE, list)
    previous = read_json(INDEX_FILE, list) if INDEX_FILE.exists() else []
    index_by_id = {}
    for row in previous:
        if not isinstance(row, dict) or not isinstance(row.get("id"), str):
            raise SystemExit("Existing author catalogue contains an invalid row; no files written")
        if row["id"] in index_by_id:
            raise SystemExit(f"Existing author catalogue contains duplicate id {row['id']}; no files written")
        index_by_id[row["id"]] = row

    existing_path_owners: dict[str, set[str]] = {}
    for old_id, old_row in index_by_id.items():
        old_file = old_row.get("file")
        if isinstance(old_file, str) and old_file.strip():
            normalized_old_file = old_file.strip().replace("\\", "/")
            if normalized_old_file.startswith("./"):
                normalized_old_file = normalized_old_file[2:]
            if normalized_old_file.startswith("data/"):
                normalized_old_file = normalized_old_file[5:]
            existing_path_owners.setdefault(normalized_old_file, set()).add(old_id)
    incoming_ids = {
        row.get("id") for row in incoming
        if isinstance(row, dict) and isinstance(row.get("id"), str)
    }

    seen: set[str] = set()
    errors: list[str] = []
    plans = []
    for position, row in enumerate(incoming):
        if not isinstance(row, dict):
            errors.append(f"row {position}: expected an object")
            continue
        rid, title = row.get("id"), row.get("title")
        if not isinstance(rid, str) or not ID_PATTERN.fullmatch(rid):
            errors.append(f"row {position}: invalid id {rid!r}")
            continue
        if rid in seen:
            errors.append(f"duplicate id: {rid}")
            continue
        seen.add(rid)
        if not isinstance(title, str) or not title.strip():
            errors.append(f"row {position}: missing title")
            continue
        previous_file = index_by_id.get(rid, {}).get("file")
        if isinstance(previous_file, str) and previous_file.strip():
            normalized_previous = previous_file.strip().replace("\\", "/")
            if normalized_previous.startswith("./"):
                normalized_previous = normalized_previous[2:]
            if normalized_previous.startswith("data/"):
                normalized_previous = normalized_previous[5:]
            previous_conflicts = sorted(
                owner for owner in existing_path_owners.get(normalized_previous, set())
                if owner != rid and owner not in incoming_ids
            )
            if previous_conflicts:
                errors.append(
                    f"existing detail path {normalized_previous} for {rid} is shared with "
                    f"author(s) outside the master: {', '.join(previous_conflicts)}"
                )
                continue
        detail_file = f"van/tac-gia/{rid}.json"
        conflicts = sorted(
            owner for owner in existing_path_owners.get(detail_file, set())
            if owner != rid and owner not in incoming_ids
        )
        if conflicts:
            errors.append(f"detail path {detail_file} is still owned by existing author(s): {', '.join(conflicts)}")
            continue
        destination = DATA / detail_file
        if not is_safe_detail_destination(destination):
            errors.append(f"detail destination escapes data/van/tac-gia through a symlink: {detail_file}")
            continue
        if rid not in index_by_id and destination.exists():
            errors.append(f"detail path already exists for an unindexed author: {detail_file}")
            continue
        plans.append((row, detail_file, destination))

    if errors:
        raise SystemExit("Input rejected; no files written:\n- " + "\n- ".join(errors))

    next_index = dict(index_by_id)
    for row, detail_file, destination in plans:
        destination.parent.mkdir(parents=True, exist_ok=True)
        detail = dict(row)
        temp = destination.with_suffix(destination.suffix + ".tmp")
        temp.write_text(json.dumps(detail, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temp.replace(destination)
        next_index[row["id"]] = {"id": row["id"], "title": row["title"], "file": detail_file}

    final_index = sorted(next_index.values(), key=lambda row: str(row.get("title", "")).casefold())
    temp_index = INDEX_FILE.with_suffix(".json.tmp")
    temp_index.write_text(json.dumps(final_index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp_index.replace(INDEX_FILE)

    print(f"Updated {len(plans)} author details; catalogue now contains {len(final_index)} ID/path records.")
    print(f"Master source preserved at {MASTER_FILE.relative_to(ROOT)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
