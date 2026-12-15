#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Read-only structural audit for author and work detail JSON files.

This tool intentionally never writes data. Missing identifiers, titles, content,
or malformed metadata require editorial review; they must not be fabricated from
file names or replaced with placeholder prose.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
TARGETS = (
    (DATA_DIR / "van" / "tac-pham" / "danh-gia", "tac-pham"),
    (DATA_DIR / "van" / "tac-gia", "tac-gia"),
)
ARRAY_FIELDS = ("the_loai", "cam_xuc", "tags", "style", "aliases", "sourceReferences", "related")
ERRORS: list[str] = []
WARNINGS: list[str] = []
EXCLUDED_DETAIL_DIRS = {"cho-xac-minh", "phan-loai"}


def discover_detail_files(directory: Path) -> list[Path]:
    """Return every active detail JSON, including nested work-category folders."""
    return sorted(
        path for path in directory.rglob("*.json")
        if not path.is_symlink()
        and path.name != "danh-muc.json"
        and not any(part in EXCLUDED_DETAIL_DIRS for part in path.relative_to(directory).parts)
    )


def inspect_file(filepath: Path, group: str) -> None:
    relative = filepath.relative_to(ROOT_DIR).as_posix()
    try:
        data: Any = json.loads(filepath.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        ERRORS.append(f"{relative}: cannot read valid UTF-8 JSON ({exc})")
        return

    if not isinstance(data, dict):
        ERRORS.append(f"{relative}: top-level JSON value must be an object")
        return

    expected_id = filepath.stem
    if data.get("id") != expected_id:
        ERRORS.append(
            f"{relative}: id mismatch (record={data.get('id')!r}, filename={expected_id!r})"
        )

    for field in ("id", "title"):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            ERRORS.append(f"{relative}: missing or invalid required field '{field}'")

    if group == "tac-pham":
        for field in ("author", "desc", "loai_hinh"):
            value = data.get(field)
            if not isinstance(value, str) or not value.strip():
                ERRORS.append(f"{relative}: missing or invalid required field '{field}'")

    content = data.get("content")
    if not isinstance(content, str) or not content.strip():
        WARNINGS.append(f"{relative}: missing detail content")
    elif any(marker in content.casefold() for marker in (
        "đang được văn đạo hiệu đính",
        "đang được mộc hiệu đính",
        "đang được văn hiến hiệu đính",
        "nội dung đang được cập nhật",
    )):
        WARNINGS.append(f"{relative}: placeholder content needs editorial review")

    for field in ARRAY_FIELDS:
        if field in data:
            value = data[field]
            if not isinstance(value, list):
                ERRORS.append(f"{relative}: '{field}' must be an array, not {type(value).__name__}")
            elif any(not isinstance(item, str) or not item.strip() for item in value):
                ERRORS.append(f"{relative}: '{field}' contains an empty or non-string item")


def main() -> int:
    print("Ngọc Thanh — read-only detail structure audit")
    total = 0

    for directory, group in TARGETS:
        if not directory.is_dir():
            ERRORS.append(f"Missing directory: {directory.relative_to(ROOT_DIR)}")
            continue
        files = discover_detail_files(directory)
        print(f"{directory.relative_to(ROOT_DIR)}: {len(files)} JSON files")
        total += len(files)
        for filepath in files:
            inspect_file(filepath, group)

    print(f"Files inspected: {total}")
    print(f"Errors: {len(ERRORS)} | Warnings: {len(WARNINGS)}")
    for message in ERRORS:
        print("ERROR:", message)
    for message in WARNINGS:
        print("WARN:", message)
    print("Read-only mode: no files were changed.")
    return 1 if ERRORS else 0


if __name__ == "__main__":
    raise SystemExit(main())
