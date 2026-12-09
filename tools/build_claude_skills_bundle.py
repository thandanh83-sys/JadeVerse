#!/usr/bin/env python3
"""Build a same-origin, static bundle of Claude-Skills packages for Mộc.

Only indexed skill packages and Markdown workflow references are published.
Symlinks are skipped and every source path is constrained to the pinned
third_party/claude-skills checkout. Python tools are copied as source assets;
this script never executes them.
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Iterable

SOURCE_PREFIX = "third_party/claude-skills/"
DESTINATION = Path("assets/claude-skills")


def _safe_source(root: Path, relative: str) -> Path:
    if not isinstance(relative, str) or not relative.startswith(SOURCE_PREFIX):
        raise ValueError(f"Invalid Claude-Skills source path: {relative!r}")
    if ".." in Path(relative).parts or "\\" in relative:
        raise ValueError(f"Unsafe Claude-Skills source path: {relative!r}")
    source_root = (root / "third_party" / "claude-skills").resolve()
    candidate = (root / relative).resolve()
    if candidate != source_root and source_root not in candidate.parents:
        raise ValueError(f"Source path escapes pinned checkout: {relative!r}")
    return candidate


def _copy_file(root: Path, destination_root: Path, relative: str) -> int:
    lexical_source = root / relative
    if lexical_source.is_symlink():
        return 0
    source = _safe_source(root, relative)
    if not source.is_file() or source.is_symlink():
        return 0
    target = destination_root / Path(relative).relative_to(SOURCE_PREFIX)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    return 1


def _copy_package(root: Path, destination_root: Path, relative: str) -> tuple[int, int]:
    source = _safe_source(root, relative)
    if not source.is_dir() or source.is_symlink():
        raise FileNotFoundError(f"Skill package directory is missing: {relative}")
    copied = skipped = 0
    for current, directories, files in __import__("os").walk(source, followlinks=False):
        current_path = Path(current)
        safe_directories = []
        for directory in directories:
            item = current_path / directory
            if item.is_symlink():
                skipped += 1
            else:
                safe_directories.append(directory)
        directories[:] = safe_directories
        for filename in files:
            item = current_path / filename
            if item.is_symlink() or not item.is_file():
                skipped += 1
                continue
            relative_item = item.relative_to(root)
            copied += _copy_file(root, destination_root, relative_item.as_posix())
    return copied, skipped


def _indexed_paths(index: dict) -> tuple[list[str], list[str]]:
    packages = []
    files = []
    for skill in index.get("skills", []):
        package = skill.get("localSourcePath")
        if package:
            packages.append(package)
    for group in ("agents", "builtInSubagents"):
        for agent in index.get(group, []):
            path = agent.get("localSourcePath")
            if path:
                files.append(path)
    files.extend(path for path in index.get("pythonTools", {}).get("paths", []) if isinstance(path, str))
    for group in ("slashCommands", "standards", "ciWorkflows"):
        files.extend(path for path in index.get(group, []) if isinstance(path, str))
    return sorted(set(packages)), sorted(set(files))


def build_bundle(repo_root: Path | str) -> dict:
    root = Path(repo_root).resolve()
    index_path = root / "data" / "ai" / "claude-skills-index.json"
    source_root = root / "third_party" / "claude-skills"
    if not index_path.is_file():
        raise FileNotFoundError(f"Missing imported skill index: {index_path}")
    if not source_root.is_dir():
        raise FileNotFoundError(f"Missing pinned source submodule: {source_root}")

    index = json.loads(index_path.read_text(encoding="utf-8"))
    packages, files = _indexed_paths(index)
    destination_root = root / DESTINATION
    if destination_root.exists():
        shutil.rmtree(destination_root)
    destination_root.mkdir(parents=True, exist_ok=True)

    copied_files = skipped_symlinks = 0
    for package in packages:
        count, skipped = _copy_package(root, destination_root, package)
        copied_files += count
        skipped_symlinks += skipped
    for relative in files:
        copied_files += _copy_file(root, destination_root, relative)

    license_file = source_root / "LICENSE"
    if license_file.is_file() and not license_file.is_symlink():
        shutil.copy2(license_file, destination_root / "LICENSE")
        copied_files += 1

    result = {
        "sourceCommit": index.get("source", {}).get("snapshotCommit"),
        "skillPackages": len(packages),
        "agentDefinitions": len(index.get("agents", [])),
        "builtInSubagents": len(index.get("builtInSubagents", [])),
        "pythonToolsIndexed": len(index.get("pythonTools", {}).get("paths", [])),
        "copiedFiles": copied_files,
        "skippedSymlinks": skipped_symlinks,
        "destination": DESTINATION.as_posix(),
        "pythonToolsExecuted": False,
    }
    (destination_root / "bundle-manifest.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\\n",
        encoding="utf-8",
    )
    return result


if __name__ == "__main__":
    summary = build_bundle(Path(__file__).resolve().parents[1])
    print(json.dumps(summary, ensure_ascii=False, indent=2))
