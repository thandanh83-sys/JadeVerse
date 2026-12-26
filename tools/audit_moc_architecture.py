#!/usr/bin/env python3
"""Dependency-free architecture metrics and static-risk review for Mộc."""
from __future__ import annotations
import argparse
import ast
import json
import re
from collections import defaultdict
from pathlib import Path

PY_ROOT = Path("moc/agent")
JS_ROOT = Path("js/runtime")
THRESHOLD = 10
PY_RULES = [
    ("high", "dynamic-eval", r"\b(?:eval|exec)\s*\("),
    ("high", "pickle-deserialization", r"\bpickle\.(?:load|loads)\s*\("),
    ("high", "shell-execution", r"\bsubprocess\.\w+\s*\([^)]*shell\s*=\s*True"),
    ("medium", "yaml-unsafe-load-review", r"\byaml\.load\s*\("),
    ("high", "os-system-command", r"\bos\.system\s*\("),
]
JS_RULES = [
    ("high", "dynamic-eval", r"\beval\s*\("),
    ("high", "dynamic-function-constructor", r"\bnew\s+Function\s*\("),
    ("high", "child-process-shell", r"\bchild_process\.(?:exec|execSync)\s*\("),
    ("medium", "html-sink-review", r"\.innerHTML\s*="),
    ("medium", "dangerously-set-inner-html", r"\bdangerouslySetInnerHTML\b"),
]

def cyclomatic_complexity(node: ast.AST) -> int:
    score = 1
    for child in ast.walk(node):
        if isinstance(child, ast.BoolOp):
            score += max(0, len(child.values) - 1)
        elif isinstance(child, (ast.If, ast.For, ast.AsyncFor, ast.While, ast.IfExp)):
            score += 1
        elif isinstance(child, ast.ExceptHandler):
            score += 1
        elif isinstance(child, (ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp)):
            score += len(child.generators) + sum(len(gen.ifs) for gen in child.generators)
        elif isinstance(child, ast.match_case):
            score += 1
    return score

def scan(source: str, path: str, language: str, rules: list[tuple]) -> list[dict]:
    result = []
    for severity, rule, expression in rules:
        for match in re.finditer(expression, source, re.S if rule == "shell-execution" else 0):
            result.append({
                "language": language, "severity": severity, "rule": rule, "path": path,
                "line": source.count("\n", 0, match.start()) + 1,
                "message": "Review in context; a pattern match is not proof of a vulnerability."
            })
    return result

def python_module(path: Path) -> str:
    parts = list(path.with_suffix("").parts)
    if parts and parts[-1] == "__init__": parts.pop()
    return ".".join(parts)

def analyze(root: Path) -> dict:
    pyroot, jsroot = root / PY_ROOT, root / JS_ROOT
    pyfiles = sorted(pyroot.rglob("*.py")) if pyroot.is_dir() else []
    jsfiles = sorted(jsroot.rglob("*.js")) if jsroot.is_dir() else []
    module_for = {p: python_module(p.relative_to(pyroot)) for p in pyfiles}
    known = set(module_for.values())
    py_deps, py_in = defaultdict(set), defaultdict(set)
    js_deps, js_in = defaultdict(set), defaultdict(set)
    hotspots, findings, parse_errors = [], [], []

    for path in pyfiles:
        rel = str(path.relative_to(root))
        try:
            source = path.read_text(encoding="utf-8")
            tree = ast.parse(source, filename=rel)
        except (OSError, UnicodeError, SyntaxError) as exc:
            parse_errors.append({"path": rel, "error": str(exc)})
            continue
        findings.extend(scan(source, rel, "python", PY_RULES))
        current = module_for[path]
        for node in ast.walk(tree):
            module = None
            if isinstance(node, ast.Import):
                for alias in node.names:
                    candidate = alias.name
                    if candidate in known and candidate != current: py_deps[current].add(candidate)
            elif isinstance(node, ast.ImportFrom):
                if node.level:
                    parts = current.split(".")[:-node.level + 1]
                    if node.module: parts.extend(node.module.split("."))
                    candidate = ".".join(parts)
                else: candidate = node.module or ""
                if candidate in known and candidate != current: py_deps[current].add(candidate)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                hotspots.append({"path": rel, "module": current, "function": node.name,
                                 "line": node.lineno, "complexity": cyclomatic_complexity(node)})
    for source, deps in py_deps.items():
        for dep in deps: py_in[dep].add(source)

    js_paths = {p.resolve(): p for p in jsfiles}
    import_re = re.compile(r"""(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]""")
    for path in jsfiles:
        rel = str(path.relative_to(root))
        try: source = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as exc:
            parse_errors.append({"path": rel, "error": str(exc)})
            continue
        findings.extend(scan(source, rel, "javascript", JS_RULES))
        current = str(path.relative_to(jsroot))
        for match in import_re.finditer(source):
            spec = match.group(1)
            if not spec.startswith("."): continue
            target = (path.parent / spec).resolve()
            if target in js_paths:
                dep = str(js_paths[target].relative_to(jsroot))
                if dep != current: js_deps[current].add(dep)
    for source, deps in js_deps.items():
        for dep in deps: js_in[dep].add(source)

    coupling = []
    for module in sorted(known):
        ce, ca = len(py_deps[module]), len(py_in[module])
        coupling.append({"runtime": "python", "module": module, "efferent_ce": ce,
                         "afferent_ca": ca, "instability": round(ce/(ce+ca), 4) if ce+ca else 0})
    for module in sorted(js_deps):
        ce, ca = len(js_deps[module]), len(js_in[module])
        coupling.append({"runtime": "javascript", "module": module, "efferent_ce": ce,
                         "afferent_ca": ca, "instability": round(ce/(ce+ca), 4) if ce+ca else 0})
    hotspots.sort(key=lambda x: (-x["complexity"], x["path"], x["line"]))
    coupling.sort(key=lambda x: (-(x["efferent_ce"]+x["afferent_ca"]), x["runtime"], x["module"]))
    return {
        "schema_version": "moc.architecture-audit.v1",
        "mode": "observational_not_a_certification",
        "scope": [str(PY_ROOT), str(JS_ROOT)],
        "thresholds": {"cyclomatic_complexity_review": THRESHOLD},
        "counts": {
            "python_files": len(pyfiles), "javascript_files": len(jsfiles),
            "python_functions": len(hotspots),
            "complexity_over_threshold": sum(x["complexity"] > THRESHOLD for x in hotspots),
            "security_pattern_matches": len(findings), "parse_errors": len(parse_errors)
        },
        "complexity_hotspots": hotspots[:40],
        "coupling": coupling,
        "security_pattern_matches": findings,
        "parse_errors": parse_errors,
        "limitations": [
            "Cyclomatic complexity is an AST-based approximation, not full CFG analysis.",
            "Coupling counts only statically resolved local imports inside the selected roots.",
            "Pattern matches are review leads; false positives and missed indirect behavior are possible.",
            "This report is not SAST/DAST certification, penetration testing, or proof of standards conformity."
        ]
    }

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo-root", type=Path, default=Path("."))
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = analyze(args.repo_root.resolve())
    output = json.dumps(report, ensure_ascii=False, indent=2)
    if args.output: args.output.write_text(output + "\n", encoding="utf-8")
    print(output)
    return 0 if not report["parse_errors"] else 1

if __name__ == "__main__":
    raise SystemExit(main())
