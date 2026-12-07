#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build a repository-wide file inventory and static local-path reference graph."""
from __future__ import annotations

import argparse
import ast
import hashlib
import json
import re
import subprocess
from collections import Counter
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "docs" / "repository-file-map.json"
SCHEMA_VERSION = 1
TEXT_SUFFIXES = {".js", ".mjs", ".cjs", ".html", ".htm", ".css", ".md", ".json", ".py", ".yml", ".yaml", ".xml", ".webmanifest"}
IMPORT_RE = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}/[^"']+)["']""")
HTML_ATTR_RE = re.compile(r"""\b(?:src|href|poster|data-src)\s*=\s*["']([^"']+)["']""", re.I)
CSS_URL_RE = re.compile(r"""url\(\s*["']?([^)'"]+)["']?\s*\)|@import\s+["']([^"']+)["']""", re.I)
MD_LINK_RE = re.compile(r"""!?\[[^\]]*\]\(\s*<?([^)>\s]+)>?(?:\s+["'][^"']*["'])?\s*\)""")
MD_CODE_PATH_RE = re.compile(r"\x60((?:\./|\.\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools)/[^\x60\s]*\.(?:js|mjs|cjs|py|json|yml|yaml|md|css|html|png|svg|ico|webp|jpg|woff2|txt|jsonl|toml))\x60")
ROOT_CODE_PATH_RE = re.compile(
    r"\x60(?P<path>(?:\./|\.\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[^\x60\s]+)\x60"
)
ROOT_PREFIXES = {".github", "assets", "css", "data", "docs", "js", "experiments", "tests", "tools", "runtime"}
ROOT_PATH_LITERAL_RE = re.compile(
    r"""(?P<quote>["'\x60])(?P<path>(?:\./|\.\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)(?:/[A-Za-z0-9_.*?{}@+\-]+)*/?)(?P=quote)"""
)
COMMAND_PATH_RE = re.compile(
    r"""\b(?:python|python3|node)\s+(?P<path>(?:\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[A-Za-z0-9_./*?{}@+\-]+)"""
)
SKIP_PREFIXES = (".git/",)


def tracked_paths() -> list[str]:
    """Use Git's index so generated caches and ignored local files never enter the map."""
    try:
        result = subprocess.run(
            ["git", "ls-files", "-z"], cwd=ROOT, check=True,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        paths = [p.decode("utf-8") for p in result.stdout.split(b"\0") if p]
    except (OSError, subprocess.CalledProcessError):
        paths = [
            p.relative_to(ROOT).as_posix()
            for p in ROOT.rglob("*")
            if p.is_file() and ".git" not in p.parts
        ]
    return sorted(p for p in paths if not p.startswith(SKIP_PREFIXES))


def category(path: str) -> str:
    p = PurePosixPath(path)
    first = p.parts[0] if p.parts else ""
    if path == "docs/repository-file-map.json":
        return "generated-repository-map"
    return {
        ".github": "automation",
        "assets": "assets",
        "css": "styles",
        "data": "data",
        "docs": "documentation",
        "js": "application-code",
        "experiments": "experimental-runtime",
        "tests": "tests",
        "tools": "build-and-validation-tools",
    }.get(first, "root-or-configuration")


def resolve_local(source: str, raw: str) -> str | None:
    value = unquote(raw.strip())
    if not value or value.startswith(("#", "//")):
        return None
    parts = urlsplit(value)
    if parts.scheme or parts.netloc:
        return None
    value = parts.path
    if not value or value.startswith(("data:", "mailto:", "javascript:")):
        return None
    if value.startswith("/"):
        candidate = Path(value.lstrip("/"))
    else:
        candidate = Path(source).parent / value
    normalized = candidate.as_posix()
    stack: list[str] = []
    for part in normalized.split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            if not stack:
                return None
            stack.pop()
        else:
            stack.append(part)
    return "/".join(stack) if stack else None


def candidates(path: str) -> list[str]:
    p = Path(path)
    if p.suffix:
        return [path]
    return [path, path + ".js", path + ".mjs", path + ".json", path + ".css", path + ".html",
            path + "/index.js", path + "/index.mjs"]


def python_module_path(source: str, module: str, level: int, known: set[str]) -> str | None:
    """Resolve first-party Python imports without treating stdlib/third-party imports as errors."""
    source_dir = PurePosixPath(source).parent
    search_dirs = [source_dir]
    if source.startswith("tests/om0/"):
        search_dirs.append(PurePosixPath("experiments/om0/model"))

    module_path = PurePosixPath(*module.split(".")) if module else PurePosixPath()
    for original_base in search_dirs:
        base = original_base
        if level:
            for _ in range(max(0, level - 1)):
                base = base.parent
        candidate = (base / module_path).as_posix()
        for item in (candidate + ".py", (PurePosixPath(candidate) / "__init__.py").as_posix()):
            if item in known:
                return item
    return None


def python_references(source: str, content: str, known: set[str]) -> list[tuple[str, str]]:
    """Collect local Python imports and same-directory file references from literal constants."""
    try:
        tree = ast.parse(content, filename=source)
    except SyntaxError:
        return []

    refs: list[tuple[str, str]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                target = python_module_path(source, alias.name, 0, known)
                if target:
                    refs.append((target, "python-import"))
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ""
            target = python_module_path(source, module, node.level, known)
            if target:
                refs.append((target, "python-import"))
            elif not module:
                for alias in node.names:
                    target = python_module_path(source, alias.name, node.level, known)
                    if target:
                        refs.append((target, "python-import"))
        elif isinstance(node, ast.Constant) and isinstance(node.value, str):
            value = node.value
            # A literal filename is local only when the sibling file exists beside this module.
            if value and "/" not in value and "\\" not in value and PurePosixPath(value).suffix:
                sibling = (PurePosixPath(source).parent / value).as_posix()
                if sibling in known:
                    refs.append((value, "python-sibling-path"))
    return refs


def normalize_target(source: str, raw: str, relation: str) -> tuple[str | None, bool]:
    """Return normalized repository path and whether the reference denotes a glob."""
    value = unquote(raw.strip())
    if not value or value.startswith(("#", "//")):
        return None, False
    parts = urlsplit(value)
    if parts.scheme or parts.netloc:
        return None, False
    value = parts.path
    if not value or value.startswith(("data:", "mailto:", "javascript:")):
        return None, False

    is_glob = any(char in value for char in "*?{}")
    if is_glob:
        wildcard = min((value.find(char) for char in "*?{}" if char in value), default=-1)
        value = value[:wildcard].rstrip("/")
        if not value:
            return None, True
    else:
        # Directory references often carry a trailing slash; normalize to the directory ID.
        value = value.rstrip("/")

    first_part = value.lstrip("./").split("/", 1)[0]
    root_relative = (
        relation in {"markdown-code-path", "json-path-literal", "workflow-path-literal", "command-path"}
        or (first_part in ROOT_PREFIXES and not value.startswith("../"))
    )
    if value.startswith("./") and relation in {"json-path-literal", "workflow-path-literal"}:
        root_relative = True

    target = resolve_local(source, "/" + value.lstrip("./")) if root_relative else resolve_local(source, value)
    return target, is_glob


def references_for(path: str, content: str, known: set[str], known_dirs: set[str]) -> tuple[list[dict], list[dict]]:
    refs: list[tuple[str, str]] = []
    suffix = Path(path).suffix.lower()
    if suffix in {".js", ".mjs", ".cjs"}:
        # Ignore examples in documentation comments; only executable import syntax is mapped.
        source = re.sub(r"(?s)/\*.*?\*/", "", content)
        source = re.sub(r"(?m)^\s*//.*$", "", source)
        refs.extend((m.group(1), "module-import") for m in IMPORT_RE.finditer(source))
    if suffix in {".html", ".htm", ".webmanifest"}:
        refs.extend((m.group(1), "html-resource") for m in HTML_ATTR_RE.finditer(content))
    if suffix == ".css":
        refs.extend(((m.group(1) or m.group(2)), "css-resource") for m in CSS_URL_RE.finditer(content))
    if suffix == ".md":
        refs.extend((m.group(1), "markdown-link") for m in MD_LINK_RE.finditer(content))
        if path != "docs/REVIEW_CHECKPOINT.md":
            refs.extend((m.group(1), "markdown-code-path") for m in MD_CODE_PATH_RE.finditer(content))
            refs.extend((m.group("path"), "markdown-code-path") for m in ROOT_CODE_PATH_RE.finditer(content))
    if suffix == ".py":
        refs.extend(python_references(path, content, known))
    if suffix in {".js", ".mjs", ".cjs", ".py", ".json", ".yml", ".yaml", ".toml", ".sh", ".txt"}:
        literal_relation = "json-path-literal" if suffix == ".json" else (
            "workflow-path-literal" if suffix in {".yml", ".yaml"} else "static-path-literal"
        )
        refs.extend((m.group("path"), literal_relation) for m in ROOT_PATH_LITERAL_RE.finditer(content))
        refs.extend((m.group("path"), "command-path") for m in COMMAND_PATH_RE.finditer(content))

    edges, unresolved = [], []
    seen = set()
    for raw, relation in refs:
        target, _is_glob = normalize_target(path, raw, relation)
        if target is None:
            continue
        match = next((candidate for candidate in candidates(target) if candidate in known), None)
        directory = target if target in known_dirs else None
        resolved = match or directory
        key = (raw, resolved)
        if key in seen:
            continue
        seen.add(key)
        if match:
            edges.append({"from": "file:./" + path, "to": "file:./" + match,
                          "relation": relation, "specifier": raw})
        elif directory:
            edges.append({"from": "file:./" + path, "to": "dir:./" + directory,
                          "relation": relation, "specifier": raw})
        else:
            unresolved.append({"source": "./" + path, "specifier": raw,
                               "resolvedPath": "./" + target, "relation": relation})
    return edges, unresolved

def build_map() -> dict:
    paths = tracked_paths()
    known = set(paths)
    known_dirs = {parent.as_posix() for rel in paths for parent in PurePosixPath(rel).parents if str(parent) != "."}
    files, directories, edges, unresolved = [], set(), [], []
    for rel in paths:
        full = ROOT / rel
        if not full.is_file():
            continue
        for parent in PurePosixPath(rel).parents:
            if str(parent) != ".":
                directories.add(parent.as_posix())
        raw = full.read_bytes()
        entry = {
            "id": "file:./" + rel,
            "path": "./" + rel,
            "category": category(rel),
            "format": full.suffix.lstrip(".").lower() or "binary",
            "bytes": len(raw),
            "sha256": hashlib.sha256(raw).hexdigest(),
        }
        if rel == OUTPUT.relative_to(ROOT).as_posix():
            entry["selfReference"] = True
            entry["bytes"] = None
            entry["sha256"] = None
        files.append(entry)
        if full.suffix.lower() in TEXT_SUFFIXES and rel != OUTPUT.relative_to(ROOT).as_posix():
            try:
                content = raw.decode("utf-8")
            except UnicodeDecodeError:
                continue
            found, missing = references_for(rel, content, known, known_dirs)
            edges.extend(found)
            unresolved.extend(missing)

    # Include the generated map in the inventory even on its first build, before Git tracks it.
    map_path = OUTPUT.relative_to(ROOT).as_posix()
    if map_path not in known:
        files.append({
            "id": "file:./" + map_path, "path": "./" + map_path,
            "category": "generated-repository-map", "format": "json",
            "bytes": None, "sha256": None, "selfReference": True,
        })
        for parent in PurePosixPath(map_path).parents:
            if str(parent) != ".":
                directories.add(parent.as_posix())

    files.sort(key=lambda x: x["path"])
    edges.sort(key=lambda x: (x["from"], x["relation"], x["to"], x["specifier"]))
    unresolved.sort(key=lambda x: (x["source"], x["specifier"]))
    counts = Counter(item["category"] for item in files)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "mapVersion": "1.0.0",
        "description": "Repository-wide inventory of tracked files and statically declared local resource/module references, including JavaScript/Python imports, HTML/CSS resources, Markdown links/code paths, JSON path literals and workflow/CLI paths. The map lists itself but omits its own hash and size to avoid recursion.",
        "scope": {
            "root": "./",
            "source": "git ls-files",
            "includesTrackedFiles": True,
            "selfFile": "./" + map_path,
            "selfHashExcluded": True,
        },
        "referenceCoverage": {
            "javascriptImports": True,
            "pythonImports": True,
            "pythonSiblingFiles": True,
            "htmlAndCssResources": True,
            "markdownLinksAndCodePaths": True,
            "jsonPathLiterals": True,
            "workflowPathPatternsAndCliCommands": True,
            "dynamicRuntimePathConstruction": False,
        },
        "summary": {
            "fileCount": len(files),
            "directoryCount": len(directories),
            "referenceEdgeCount": len(edges),
            "unresolvedStaticReferenceCount": len(unresolved),
            "filesByCategory": dict(sorted(counts.items())),
        },
        "directories": [{"id": "dir:./" + p, "path": "./" + p + "/"} for p in sorted(directories)],
        "files": files,
        "references": edges,
        "unresolvedReferences": unresolved,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Build or verify the repository-wide file map.")
    parser.add_argument("--check", action="store_true", help="Fail if the committed repository map is stale.")
    parser.add_argument("--strict", action="store_true", help="Fail when statically declared local references are unresolved.")
    args = parser.parse_args()
    generated = build_map()
    serialized = json.dumps(generated, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if not OUTPUT.is_file() or OUTPUT.read_text(encoding="utf-8") != serialized:
            print("ERROR: docs/repository-file-map.json is missing or stale; run python tools/build_repository_map.py")
            return 1
        print(f"OK: {generated['summary']['fileCount']} tracked files, {generated['summary']['referenceEdgeCount']} references, {generated['summary']['unresolvedStaticReferenceCount']} unresolved static references.")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(serialized, encoding="utf-8")
        print(f"Generated {OUTPUT.relative_to(ROOT)}")
        print(json.dumps(generated["summary"], ensure_ascii=False, indent=2))
    if generated["unresolvedReferences"]:
        print("Unresolved local references:")
        for item in generated["unresolvedReferences"][:50]:
            print(f" - {item['source']} -> {item['specifier']} ({item['resolvedPath']})")
    if args.strict and generated["unresolvedReferences"]:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
