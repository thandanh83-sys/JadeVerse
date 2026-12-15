#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build a repository-wide file inventory and static local-path reference graph."""
from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import subprocess
from collections import Counter
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "docs" / "repository-file-map.json"
SCHEMA_VERSION = 2
TEXT_SUFFIXES = {".js", ".mjs", ".cjs", ".html", ".htm", ".css", ".md", ".json", ".py", ".yml", ".yaml", ".xml", ".webmanifest"}
IMPORT_RE = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}/[^"']+)["']""")
HTML_ATTR_RE = re.compile(r"""\b(?:src|href|poster|data-src)\s*=\s*["']([^"']+)["']""", re.I)
CSS_URL_RE = re.compile(r"""url\(\s*["']?([^)'"]+)["']?\s*\)|@import\s+["']([^"']+)["']""", re.I)
MD_LINK_RE = re.compile(r"""!?\[[^\]]*\]\(\s*<?([^)>\s]+)>?(?:\s+["'][^"']*["'])?\s*\)""")
MD_CODE_PATH_RE = re.compile(r"\x60((?:\./|\.\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools)/[^\x60\s]*\.(?:js|mjs|cjs|py|json|yml|yaml|md|css|html|png|svg|ico|webp|jpg|woff2|txt|jsonl|toml))\x60")
ROOT_PREFIXES = {".github", "assets", "css", "data", "docs", "js", "experiments", "tests", "tools", "runtime"}
JSON_PATH_KEYS = {
    "runtime", "modelDirectory", "source", "localPath", "path", "src", "href",
    "file", "files", "assets", "manifest", "entrypoint", "script", "directory",
    "catalogFile", "textRecordFile", "contentFile", "sourceFile", "detailFile",
    "assessmentFile", "profileFile", "moduleFile", "indexFile", "dataFile",
    "manifestFile", "referenceFile",
}
ROOT_CODE_PATH_RE = re.compile(
    r"\x60(?P<path>(?:\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[^\x60\s]+)\x60"
)
ROOT_PATH_LITERAL_RE = re.compile(
    r"""(?P<quote>["'\x60])(?P<path>(?:\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)(?:/[A-Za-z0-9_.*?{}@+\-]+)*/?)(?P=quote)"""
)
ROOT_PATH_UNQUOTED_RE = re.compile(
    r"""(?<![A-Za-z0-9_.-])(?P<path>(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[A-Za-z0-9_.*?{}@+\-]+(?:/[A-Za-z0-9_.*?{}@+\-]+)*)"""
)
COMMAND_PATH_RE = re.compile(
    r"""\b(?:python|python3|node)\s+(?P<path>(?:\./)?(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[A-Za-z0-9_./*?{}@+\-]+)"""
)
WEB_CALL_PATH_RE = re.compile(
    r"""(?:\bimport\s*\(|\bfetch\s*\(|\bimportScripts\s*\()\s*["'](?P<path>/(?:\.github|assets|css|data|docs|js|experiments|tests|tools|runtime)/[^"']+)["']"""
)
WEB_ROOT_FILE_RE = re.compile(
    r"""(?:\bfetch\s*\(|\bnew\s+URL\s*\()\s*["'](?P<path>\./(?:index\.html|manifest\.json|sw\.js|README\.md|VERSION))["']"""
)
OPTIONAL_INPUT_PATHS = {
    (".github/workflows/auto-split-authors.yml", "data/data-tac-gia-master.json"):
        "Optional master snapshot; the workflow checks for the file before processing it.",
    (".github/workflows/auto-split-works.yml", "data/data-tac-pham-master.json"):
        "Optional master snapshot; the workflow checks for the file before processing it.",
}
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


def read_repository_bytes(path: Path) -> tuple[bytes, bool]:
    """Read tracked regular files; represent symlinks by their link text, never follow them."""
    if path.is_symlink():
        return os.readlink(path).encode("utf-8"), True
    if not path.is_file():
        raise FileNotFoundError(path)
    return path.read_bytes(), False


def category(path: str) -> str:
    p = PurePosixPath(path)
    first = p.parts[0] if p.parts else ""
    if path == "docs/repository-file-map.json":
        return "generated-repository-map"
    if path == "moc/native/om0" or path.startswith("moc/native/om0/"):
        return "native-model-runtime"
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


def moc_footprint(path: str) -> dict[str, str]:
    """Describe how every tracked path belongs to the Mộc/Ngọc Thanh system."""
    rel = path.rstrip("/")
    if rel == "js/ai/moc-master.js":
        return {"owner": "moc", "role": "central-intelligence", "relation": "single-orchestrator", "runtime": "active"}
    if rel == "js/ai/capabilities/index.js":
        return {"owner": "moc", "role": "capability-registry", "relation": "canonical-capability-entry", "runtime": "active"}
    if rel == "js/ai/capabilities/semantics.js":
        return {"owner": "moc", "role": "shared-capability-semantics", "relation": "reused-by-capabilities-and-request-understanding", "runtime": "active"}
    if rel.startswith("js/ai/capabilities/"):
        return {"owner": "moc", "role": "owned-capability", "relation": "invoked-through-moc-registry", "runtime": "active"}
    if rel == "js/network/data-hub.js":
        return {"owner": "moc", "role": "knowledge-access", "relation": "metadata-detail-and-relationship-service", "runtime": "active"}
    if rel == "js/search.js":
        return {"owner": "moc", "role": "retrieval-index", "relation": "single-search-ranking-engine", "runtime": "active"}
    if rel == "js/router.js":
        return {"owner": "moc", "role": "navigation-adapter", "relation": "commands-injected-into-moc", "runtime": "active"}
    if rel == "js/main.js":
        return {"owner": "moc", "role": "web-bootstrap", "relation": "connects-ui-and-workspace-adapters-to-moc", "runtime": "active"}
    if rel == "js/ai.js" or rel == "js/ask-dao.js":
        return {"owner": "moc", "role": "public-interface", "relation": "delegates-to-moc", "runtime": "active"}
    if rel.startswith("js/runtime/"):
        return {"owner": "moc", "role": "native-runtime-engine", "relation": "retrieval-evidence-and-synthesis-subsystem", "runtime": "active"}
    if rel.startswith("js/network/"):
        return {"owner": "moc", "role": "knowledge-network", "relation": "data-and-event-services", "runtime": "active"}
    if rel.startswith("js/ai/"):
        return {"owner": "moc", "role": "cognitive-engine", "relation": "supporting-engine-or-validation", "runtime": "active"}
    if rel.startswith("js/"):
        return {"owner": "moc", "role": "application-organ", "relation": "web-interface-or-service-coordinated-by-moc", "runtime": "active"}
    if rel.startswith("data/"):
        return {"owner": "moc", "role": "knowledge-substrate", "relation": "retrieved-and-governed-as-evidence", "runtime": "data"}
    if rel == "moc/native/om0" or rel.startswith("moc/native/om0/"):
        return {"owner": "moc", "role": "native-model-runtime", "relation": "moc-owned-local-om0-inference-and-training", "runtime": "native-host"}
    if rel.startswith("assets/") or rel.startswith("css/") or rel == "index.html" or rel == "manifest.json":
        return {"owner": "moc", "role": "experience-surface", "relation": "presentation-and-brand-surface", "runtime": "presentation"}
    if rel.startswith(".github/"):
        return {"owner": "moc", "role": "lifecycle-governance", "relation": "build-validation-and-deployment", "runtime": "automation"}
    if rel.startswith("tests/"):
        return {"owner": "moc", "role": "verification", "relation": "regression-and-system-contracts", "runtime": "development"}
    if rel.startswith("tools/"):
        return {"owner": "moc", "role": "system-maintenance", "relation": "build-audit-and-integrity-tools", "runtime": "development"}
    if rel.startswith("docs/"):
        return {"owner": "moc", "role": "architectural-memory", "relation": "system-contracts-and-maintainer-guidance", "runtime": "documentation"}
    return {"owner": "moc", "role": "system-configuration", "relation": "application-packaging-or-project-governance", "runtime": "configuration"}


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
        search_dirs.append(PurePosixPath("moc/native/om0/model"))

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
            if value and "/" not in value and "\\" not in value and PurePosixPath(value).suffix:
                sibling = (PurePosixPath(source).parent / value).as_posix()
                if sibling in known:
                    refs.append((value, "python-sibling-path"))
    return refs


def json_references(source: str, content: str) -> list[tuple[str, str]]:
    """Read only path-bearing JSON fields; ignore embedded upstream documents and free text."""
    try:
        document = json.loads(content)
    except (json.JSONDecodeError, TypeError):
        return []

    refs: list[tuple[str, str]] = []

    def add_value(value: object) -> None:
        if isinstance(value, str):
            # Literature data records store paths relative to the data/ root
            # (for example van/tac-pham/van-ban/...). Normalize them to an
            # explicit repository-root path so the dependency graph can verify
            # the target file instead of silently omitting the relationship.
            if value.startswith("van/"):
                refs.append(("data/" + value, "json-path-literal"))
            elif value.startswith(("./",) + tuple(prefix + "/" for prefix in ROOT_PREFIXES)):
                refs.append((value, "json-path-literal"))
        elif isinstance(value, list):
            for item in value:
                add_value(item)
        elif isinstance(value, dict):
            # Version manifests store repository paths as object keys:
            # {"files": {"./data/file.json": "<git-blob-sha1>"}}.
            for key, item in value.items():
                if isinstance(key, str) and key.startswith("van/"):
                    refs.append(("data/" + key, "json-path-literal"))
                elif isinstance(key, str) and key.startswith(("./",) + tuple(prefix + "/" for prefix in ROOT_PREFIXES)):
                    refs.append((key, "json-path-literal"))
                add_value(item)

    def visit(value: object) -> None:
        if isinstance(value, dict):
            for child_key, child in value.items():
                if child_key in JSON_PATH_KEYS:
                    add_value(child)
                # Capability catalog embeds imported source documents as long text.
                # Their internal path names are provenance text, not local dependencies.
                if child_key not in {"content", "description", "prompt", "notes", "text"}:
                    visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)

    visit(document)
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
        prefix = value[:wildcard]
        value = prefix.rstrip("/") if prefix.endswith("/") else PurePosixPath(prefix).parent.as_posix()
        if value in {"", "."}:
            return None, True
    else:
        value = value.rstrip("/")

    first_part = value.split("/", 1)[0]
    root_relative = relation in {
        "workflow-path-literal", "command-path", "web-root-path", "python-import"
    } or (relation == "markdown-code-path" and not value.startswith("../")) or (
        first_part in ROOT_PREFIXES and not value.startswith(("../", "./"))
    )
    if value.startswith("./") and relation == "workflow-path-literal":
        root_relative = True

    if root_relative:
        root_value = value[2:] if value.startswith("./") else value
        target = resolve_local(source, "/" + root_value)
    else:
        target = resolve_local(source, value)
    return target, is_glob


def references_for(
    path: str, content: str, known: set[str], known_dirs: set[str]
) -> tuple[list[dict], list[dict], list[dict]]:
    refs: list[tuple[str, str]] = []
    suffix = Path(path).suffix.lower()
    if suffix in {".js", ".mjs", ".cjs"}:
        source = re.sub(r"(?s)/\*.*?\*/", "", content)
        source = re.sub(r"(?m)^\s*//.*$", "", source)
        refs.extend((m.group(1), "module-import") for m in IMPORT_RE.finditer(source))
        refs.extend((m.group("path"), "web-root-path") for m in WEB_CALL_PATH_RE.finditer(source))
        refs.extend((m.group("path"), "web-root-path") for m in WEB_ROOT_FILE_RE.finditer(source))
    if suffix in {".html", ".htm", ".webmanifest"}:
        refs.extend((m.group(1), "html-resource") for m in HTML_ATTR_RE.finditer(content))
    if suffix == ".css":
        refs.extend(((m.group(1) or m.group(2)), "css-resource") for m in CSS_URL_RE.finditer(content))
    if suffix == ".md" and path != "docs/REVIEW_CHECKPOINT.md":
        refs.extend((m.group(1), "markdown-link") for m in MD_LINK_RE.finditer(content))
        refs.extend((m.group("path"), "markdown-code-path") for m in ROOT_CODE_PATH_RE.finditer(content))
    if suffix == ".py":
        refs.extend(python_references(path, content, known))
    if suffix == ".json":
        refs.extend(json_references(path, content))
    if suffix in {".yml", ".yaml"}:
        refs.extend((m.group("path"), "workflow-path-literal") for m in ROOT_PATH_LITERAL_RE.finditer(content))
        refs.extend((m.group("path"), "workflow-path-literal") for m in ROOT_PATH_UNQUOTED_RE.finditer(content))
        refs.extend((m.group("path"), "command-path") for m in COMMAND_PATH_RE.finditer(content))

    edges, unresolved, optional = [], [], []
    seen = set()
    for raw, relation in refs:
        target, _is_glob = normalize_target(path, raw, relation)
        if target is None:
            continue

        # JSON manifests use both conventions: ./file.json beside the manifest,
        # and ./data/file.json from the repository root. Prefer the local sibling
        # when it exists, then fall back to the repository root.
        targets = [target]
        if relation == "json-path-literal" and raw.startswith("./"):
            root_target = resolve_local(path, "/" + raw[2:])
            if root_target and root_target not in targets:
                targets.append(root_target)

        match = None
        directory = None
        resolved_target = target
        for candidate_target in targets:
            candidate_file = next((candidate for candidate in candidates(candidate_target) if candidate in known), None)
            candidate_dir = candidate_target if candidate_target in known_dirs else None
            if candidate_file or candidate_dir:
                match = candidate_file
                directory = candidate_dir
                resolved_target = candidate_target
                break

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
        elif (path, raw) in OPTIONAL_INPUT_PATHS:
            optional.append({"source": "./" + path, "specifier": raw,
                             "reason": OPTIONAL_INPUT_PATHS[(path, raw)]})
        else:
            unresolved.append({"source": "./" + path, "specifier": raw,
                               "resolvedPath": "./" + resolved_target, "relation": relation})
    return edges, unresolved, optional

def build_map() -> dict:
    paths = tracked_paths()
    known = set(paths)
    known_dirs = {parent.as_posix() for rel in paths for parent in PurePosixPath(rel).parents if str(parent) != "."}
    files, directories, edges, unresolved, optional = [], set(), [], [], []
    for rel in paths:
        full = ROOT / rel
        if not full.is_file() and not full.is_symlink():
            continue
        for parent in PurePosixPath(rel).parents:
            if str(parent) != ".":
                directories.add(parent.as_posix())
        raw, is_symlink = read_repository_bytes(full)
        entry = {
            "id": "file:./" + rel,
            "path": "./" + rel,
            "category": category(rel),
            "mocFootprint": moc_footprint(rel),
            "format": "symlink" if is_symlink else (full.suffix.lstrip(".").lower() or "binary"),
            "bytes": len(raw),
            "sha256": hashlib.sha256(raw).hexdigest(),
        }
        if is_symlink:
            entry["linkTarget"] = os.readlink(full)
        if rel == OUTPUT.relative_to(ROOT).as_posix():
            entry["selfReference"] = True
            entry["bytes"] = None
            entry["sha256"] = None
        files.append(entry)
        if not is_symlink and full.suffix.lower() in TEXT_SUFFIXES and rel != OUTPUT.relative_to(ROOT).as_posix():
            try:
                content = raw.decode("utf-8")
            except UnicodeDecodeError:
                continue
            found, missing, expected = references_for(rel, content, known, known_dirs)
            edges.extend(found)
            unresolved.extend(missing)
            optional.extend(expected)

    # Include the generated map in the inventory even on its first build, before Git tracks it.
    map_path = OUTPUT.relative_to(ROOT).as_posix()
    if map_path not in known:
        files.append({
            "id": "file:./" + map_path, "path": "./" + map_path,
            "category": "generated-repository-map", "mocFootprint": moc_footprint(map_path), "format": "json",
            "bytes": None, "sha256": None, "selfReference": True,
        })
        for parent in PurePosixPath(map_path).parents:
            if str(parent) != ".":
                directories.add(parent.as_posix())

    files.sort(key=lambda x: x["path"])
    edges.sort(key=lambda x: (x["from"], x["relation"], x["to"], x["specifier"]))
    unresolved.sort(key=lambda x: (x["source"], x["specifier"]))
    counts = Counter(item["category"] for item in files)
    moc_counts = Counter(item["mocFootprint"]["role"] for item in files)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "mapVersion": "0.0.2",
        "description": "Repository-wide inventory, static dependency graph and per-file Mộc ownership/role/relation/runtime footprint. Every tracked file belongs to the Ngọc Thanh system without implying that every file executes AI. The map omits its own hash and size to avoid recursion.",
        "mocSystem": {
            "owner": "moc",
            "singleOrchestrator": "./js/ai/moc-master.js",
            "capabilityRegistry": "./js/ai/capabilities/index.js",
            "fileFootprintPolicy": "Every tracked file has a Mộc role and relation. Static assets, data, documentation and automation are part of the system but do not execute AI.",
            "localModelPort": "Mộc owns the native model runtime; no active model is asserted until a valid trained checkpoint is installed.",
        },
        "scope": {
            "root": "./",
            "source": "git ls-files",
            "includesTrackedFiles": True,
            "selfFile": "./" + map_path,
            "selfHashExcluded": True,
        },
        "referenceCoverage": {
            "javascriptImports": True,
            "javascriptRootPathCalls": True,
            "pythonImports": True,
            "pythonSiblingFiles": True,
            "htmlAndCssResources": True,
            "markdownLinksAndCodePaths": True,
            "jsonPathLiterals": True,
            "dataRootRelativeJsonPaths": True,
            "workflowPathPatternsAndCliCommands": True,
            "dynamicRuntimePathConstruction": False,
        },
        "summary": {
            "fileCount": len(files),
            "directoryCount": len(directories),
            "referenceEdgeCount": len(edges),
            "unresolvedStaticReferenceCount": len(unresolved),
            "optionalReferenceCount": len(optional),
            "filesByCategory": dict(sorted(counts.items())),
            "filesByMocRole": dict(sorted(moc_counts.items())),
            "filesWithMocFootprint": sum(1 for item in files if item.get("mocFootprint", {}).get("owner") == "moc"),
        },
        "directories": [{"id": "dir:./" + p, "path": "./" + p + "/", "mocFootprint": moc_footprint(p)} for p in sorted(directories)],
        "files": files,
        "references": edges,
        "unresolvedReferences": unresolved,
        "optionalReferences": sorted(optional, key=lambda x: (x["source"], x["specifier"])),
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
