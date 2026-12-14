#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only metadata gap report for the author/work catalogue.

Keyword substring matching is intentionally not used to assign mood, tags,
historical periods, nationality, or author style. Those fields are semantic
claims and require editorial/source verification.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

CHECKS = {
    # cam_xuc is intentionally omitted: it is an editorial interpretation, not a factual field.
    "works": ("loai_hinh", "the_loai", "era", "script", "tags", "sourceReferences"),
    "authors": ("nationality", "era", "style", "tags", "sourceReferences"),
}

NON_APPLICABLE = {
    "authors": {
        "era": {"tac-gia-nhieu-tac-gia"},
        "style": {
            "tac-gia-dang-tran-con",
            "tac-gia-hoai-nam-tu",
            "tac-gia-khong-tu",
            "tac-gia-lao-tu",
            "tac-gia-nhieu-tac-gia",
        },
        "tags": {"tac-gia-hoai-nam-tu", "tac-gia-nhieu-tac-gia"},
    },
    "works": {
        # Bibliographic identity not confirmed; no source is fabricated.
        "sourceReferences": {"tuoi-tho-tho"},
    },
}


def read_array(path: Path) -> list[dict]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Cannot read {path.relative_to(ROOT)}: {exc}") from exc
    if not isinstance(value, list) or any(not isinstance(row, dict) for row in value):
        raise SystemExit(f"{path.relative_to(ROOT)} must be an array of objects")
    return value


def report(label: str, rows: list[dict], fields: tuple[str, ...]) -> None:
    print(f"\n{label}: {len(rows)} records")
    scope = "authors" if label == "Authors" else "works"
    for field in fields:
        excluded = NON_APPLICABLE.get(scope, {}).get(field, set())
        missing = [row.get("id", "<no-id>") for row in rows if not row.get(field) and row.get("id") not in excluded]
        intentionally_unfilled = [row.get("id", "<no-id>") for row in rows if not row.get(field) and row.get("id") in excluded]
        print(f"  {field}: {len(missing)} missing")
        for record_id in missing:
            print(f"    - {record_id}")
        if intentionally_unfilled:
            print(f"  {field}: {len(intentionally_unfilled)} intentionally unfilled (not applicable or not verified)")
            for record_id in intentionally_unfilled:
                print(f"    - {record_id}")


def resolve_detail_path(
    file_value: object,
    expected_directory: str,
    root: Path = ROOT,
    data_root: Path = DATA,
) -> Path:
    if not isinstance(file_value, str) or not file_value.strip():
        raise ValueError("detail path must be a non-empty string")
    raw = file_value.strip()
    if "\\" in raw:
        raise ValueError("detail path must use repository-relative POSIX separators")
    relative = Path(raw)
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("detail path must not be absolute or traverse parent directories")
    candidate = root / relative if relative.parts and relative.parts[0] == "data" else data_root / relative
    allowed_root = (data_root / expected_directory).resolve()
    resolved = candidate.resolve()
    try:
        resolved.relative_to(allowed_root)
    except ValueError as exc:
        raise ValueError(f"detail path must remain inside data/{expected_directory}") from exc
    if not resolved.is_file():
        raise ValueError(f"detail file does not exist: {resolved}")
    return resolved


def hydrate(rows: list[dict], expected_directory: str) -> list[dict]:
    detailed = []
    for row in rows:
        file_value = row.get("file")
        if not isinstance(file_value, str) or not file_value.strip():
            detailed.append(row)
            continue
        try:
            path = resolve_detail_path(file_value, expected_directory)
            detail = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            raise SystemExit(f"Cannot read safe detail path for {row.get('id', '<no-id>')}: {exc}") from exc
        if not isinstance(detail, dict):
            raise SystemExit(f"Invalid detail object for {row.get('id', '<no-id>')}")
        detailed.append({**detail, **row})
    return detailed


def main() -> int:
    print("Ngọc Thanh — read-only metadata completeness audit")

    report("Works", hydrate(read_array(DATA / "data/van/tac-pham/danh-gia/danh-muc.json"), "van/tac-pham/danh-gia"), CHECKS["works"])
    report("Authors", hydrate(read_array(DATA / "data/van/tac-gia/danh-muc.json"), "tac-gia"), CHECKS["authors"])
    print("\nNo metadata was inferred or written. Add values only with a traceable source.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
