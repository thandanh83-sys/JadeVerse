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


def main() -> int:
    print("Văn Hiến — read-only metadata completeness audit")

    def hydrate(rows):
        detailed = []
        for row in rows:
            file_value = row.get("file")
            if not isinstance(file_value, str) or not file_value.strip():
                detailed.append(row)
                continue
            relative = Path(file_value)
            path = (ROOT / relative) if relative.parts and relative.parts[0] == "data" else (DATA / relative)
            try:
                detail = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise SystemExit(f"Cannot read detail {path.relative_to(ROOT)}: {exc}") from exc
            if not isinstance(detail, dict):
                raise SystemExit(f"Invalid detail object: {path.relative_to(ROOT)}")
            detailed.append({**detail, **row})
        return detailed

    report("Works", hydrate(read_array(DATA / "data-tac-pham.json")), CHECKS["works"])
    report("Authors", hydrate(read_array(DATA / "data-tac-gia.json")), CHECKS["authors"])
    print("\nNo metadata was inferred or written. Add values only with a traceable source.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
