#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only report of missing or placeholder detail content.

This tool deliberately never writes data. Editorial content must be supplied
from a checked source, not fabricated from a template.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
PLACEHOLDER_MARKERS = (
    "đang được văn đạo hiệu đính",
    "đang được mộc hiệu đính",
    "đang được văn hiến hiệu đính",
    "nội dung đang được cập nhật",
)


def clean_text(value: object) -> str:
    return re.sub(r"<[^>]*>", " ", str(value or "")).strip()


def inspect_directory(directory: Path) -> tuple[int, int]:
    if not directory.exists():
        print(f"[SKIP] Missing directory: {directory.relative_to(ROOT)}")
        return 0, 0

    missing_or_short = 0
    placeholders = 0
    excluded = {"cho-xac-minh", "phan-loai"}
    for path in sorted(directory.rglob("*.json")):
        if path.name == "danh-muc.json" or any(part in excluded for part in path.relative_to(directory).parts):
            continue
        try:
            item = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"[ERROR] {path.relative_to(ROOT)}: {exc}")
            continue
        if not isinstance(item, dict):
            print(f"[ERROR] {path.relative_to(ROOT)}: expected a JSON object")
            continue
        if "content" not in item:
            missing_or_short += 1
            print(f"[MISSING-CONTENT] {path.relative_to(ROOT)}")
            continue
        content = clean_text(item.get("content"))
        is_placeholder = any(marker in content.casefold() for marker in PLACEHOLDER_MARKERS)
        if is_placeholder:
            placeholders += 1
            print(f"[PLACEHOLDER] {path.relative_to(ROOT)}")
        elif len(content) < 100:
            missing_or_short += 1
            print(f"[NEEDS-EDITORIAL-CONTENT] {path.relative_to(ROOT)} ({len(content)} chars)")

    print(
        f"[SUMMARY] {directory.relative_to(ROOT)}: "
        f"{missing_or_short} missing/short, {placeholders} placeholder"
    )
    return missing_or_short, placeholders


def main() -> int:
    print("Ngọc Thanh — read-only content completeness audit")
    inspect_directory(DATA / "van" / "tac-pham" / "danh-gia")
    inspect_directory(DATA / "van" / "tac-gia")
    print("No files were changed. Add content only after editorial/source review.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
