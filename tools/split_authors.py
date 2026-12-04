#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Split a validated authors master array into detail JSON and an index.

Safety rules:
- Validate the entire input before writing any file.
- Abort on duplicate or invalid IDs; never silently overwrite collisions.
- Never delete the source master file automatically.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MASTER_FILE = ROOT / "data" / "data-tac-gia-master.json"
DETAIL_DIR = ROOT / "data" / "tac-gia"
INDEX_FILE = ROOT / "data" / "data-tac-gia.json"
ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def read_json(path: Path, expected_type):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Cannot read {path.relative_to(ROOT)}: {exc}") from exc
    if not isinstance(value, expected_type):
        raise SystemExit(f"{path.relative_to(ROOT)} has an invalid JSON shape")
    return value


def main() -> int:
    if not MASTER_FILE.exists():
        print(f"[SKIP] No master file: {MASTER_FILE.relative_to(ROOT)}")
        return 0

    incoming = read_json(MASTER_FILE, list)
    seen: set[str] = set()
    errors: list[str] = []
    for position, row in enumerate(incoming):
        if not isinstance(row, dict):
            errors.append(f"row {position}: expected an object")
            continue
        record_id = row.get("id")
        title = row.get("title")
        if not isinstance(record_id, str) or not ID_PATTERN.fullmatch(record_id):
            errors.append(f"row {position}: invalid id {record_id!r}")
        elif record_id in seen:
            errors.append(f"duplicate id: {record_id}")
        else:
            seen.add(record_id)
        if not isinstance(title, str) or not title.strip():
            errors.append(f"row {position}: missing title")
    if errors:
        raise SystemExit("Input rejected; no files written:\n- " + "\n- ".join(errors))

    previous = read_json(INDEX_FILE, list) if INDEX_FILE.exists() else []
    index_by_id = {}
    for row in previous:
        if not isinstance(row, dict) or not isinstance(row.get("id"), str):
            raise SystemExit("Existing index contains an invalid row; no files written")
        if row["id"] in index_by_id:
            raise SystemExit(f"Existing index contains duplicate id {row['id']}; no files written")
        index_by_id[row["id"]] = row

    DETAIL_DIR.mkdir(parents=True, exist_ok=True)
    for row in incoming:
        record_id = row["id"]
        detail_path = DETAIL_DIR / f"{record_id}.json"
        temp_path = detail_path.with_suffix(".json.tmp")
        temp_path.write_text(
            json.dumps(row, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        temp_path.replace(detail_path)
        index_by_id[record_id] = {key: value for key, value in row.items() if key != "content"}

    final_index = sorted(
        index_by_id.values(),
        key=lambda row: str(row.get("title", "")).casefold(),
    )
    temp_index = INDEX_FILE.with_suffix(".json.tmp")
    temp_index.write_text(
        json.dumps(final_index, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temp_index.replace(INDEX_FILE)

    print(f"Updated {len(incoming)} authors; index now contains {len(final_index)} records.")
    print(f"Master source preserved at {MASTER_FILE.relative_to(ROOT)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
