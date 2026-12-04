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
    "works": ("cam_xuc", "tags", "era", "sourceReferences"),
    "authors": ("era", "style", "tags", "sourceReferences"),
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
    for field in fields:
        missing = [row.get("id", "<no-id>") for row in rows if not row.get(field)]
        print(f"  {field}: {len(missing)} missing")
        for record_id in missing:
            print(f"    - {record_id}")


def main() -> int:
    print("Văn Hiến — read-only metadata completeness audit")
    report("Works", read_array(DATA / "data-tac-pham.json"), CHECKS["works"])
    report("Authors", read_array(DATA / "data-tac-gia.json"), CHECKS["authors"])
    print("\nNo metadata was inferred or written. Add values only with a traceable source.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
