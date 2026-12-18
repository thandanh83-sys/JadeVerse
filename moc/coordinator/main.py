"""CLI entry point for Mộc's Gemini-only audit."""
from __future__ import annotations
import argparse
import os
from pathlib import Path
from .config import Settings
from .orchestrator import GeminiOnlyCoordinator
from .providers import GeminiAgent

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", "artifacts", "training-data", ".mypy_cache", ".pytest_cache", "dist", "build", ".ssh", ".aws", ".azure", ".gnupg", "secrets", "credentials", "private"}
SKIP_NAMES = {".env", ".npmrc", ".pypirc", ".netrc", "secrets.json", "credentials.json", "token.json", "id_rsa", "id_ed25519"}
SENSITIVE_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".secret"}
TEXT_SUFFIXES = {".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".yml", ".yaml", ".toml", ".md", ".txt", ".html", ".css", ".sh", ".ps1"}

def collect_context(root: Path, max_files: int = 30, max_chars: int = 60000) -> str:
    root = root.resolve()
    chunks: list[str] = []
    candidates: list[tuple[int, str, Path]] = []
    prefixes = ("moc/", "js/ai/", "js/runtime/", "tests/", ".github/workflows/", "docs/openmind-integration.md")
    for current, dirs, names in os.walk(root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and d not in {".vscode", ".idea"} and not (Path(current) / d).is_symlink())
        for name in names:
            path = Path(current) / name
            if name.lower() in SKIP_NAMES or name.lower().startswith(".env") or path.suffix.lower() in SENSITIVE_SUFFIXES or path.is_symlink() or path.suffix.lower() not in TEXT_SUFFIXES:
                continue
            try:
                relative = path.relative_to(root).as_posix()
                path.resolve(strict=True).relative_to(root)
            except (OSError, RuntimeError, ValueError):
                continue
            priority = next((i for i, prefix in enumerate(prefixes) if relative == prefix or relative.startswith(prefix)), len(prefixes))
            candidates.append((priority, relative, path))
    used = 0
    for _, relative, path in sorted(candidates, key=lambda item: (item[0], item[1])):
        if len(chunks) >= max_files:
            break
        try:
            content = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError, ValueError):
            continue
        head, tail = f"\n===== FILE: {relative} =====\n", "\n"
        remaining = max_chars - used - len(head) - len(tail)
        if remaining <= 0:
            break
        block = head + content[:min(6000, remaining)] + tail
        chunks.append(block)
        used += len(block)
    return "".join(chunks) or "(Không tìm thấy file văn bản phù hợp.)"

def collaboration_exit_code(result, require_complete: bool = False) -> int:
    if not result.has_analysis:
        return 1
    if require_complete and (not result.gemini_review or result.errors):
        return 1
    return 0

def main() -> int:
    parser = argparse.ArgumentParser(description="Mộc: Gemini API -> audit report")
    parser.add_argument("--task", help="Nhiệm vụ audit")
    parser.add_argument("--doctor", action="store_true", help="Kiểm tra Gemini API và nhận nội dung thực")
    parser.add_argument("--require-complete", action="store_true", help="Thất bại nếu phân tích hoặc tự kiểm tra chưa hoàn tất")
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    parser.add_argument("--max-files", type=int, default=30)
    parser.add_argument("--report", type=Path, default=Path("moc/coordinator/reports/latest-handoff.md"))
    args = parser.parse_args()
    try:
        settings = Settings.from_env(args.env_file)
        gemini = GeminiAgent(settings.gemini_api_key, settings.gemini_model, settings.timeout_seconds)
        if args.doctor:
            response = gemini.generate("Return exactly: MOC_GEMINI_API_OK", "Connectivity diagnostic. Return only the requested token.")
            if "MOC_GEMINI_API_OK" not in response:
                print("[FAILED] Gemini responded but diagnostic token did not match.")
                return 1
            print(f"[OK] Gemini API reachable; model={settings.gemini_model}; non-empty response verified.")
            return 0
        if not args.task:
            parser.error("Cần --task hoặc --doctor.")
        context = collect_context(args.repo_root, max_files=max(1, min(args.max_files, 100)), max_chars=settings.max_context_chars)
        result = GeminiOnlyCoordinator(gemini).run(args.task, context)
        report = result.to_handoff_markdown(args.task)
        report_path = args.report if args.report.is_absolute() else args.repo_root / args.report
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(report, encoding="utf-8")
    except (ValueError, OSError, RuntimeError) as exc:
        print(f"[MOC ERROR] {exc}")
        return 1
    print(f"[REPORT] {report_path}")
    complete = bool(result.gemini_analysis and result.gemini_review and not result.errors)
    print(f"[STATUS] {'COMPLETE' if complete else 'PARTIAL/FAILED'}")
    for name, detail in result.errors.items():
        print(f"[GEMINI ERROR] {name}: {detail}")
    print("[BOUNDARY] Gemini is read-only; ChatGPT Web remains the sole code editor.")
    return collaboration_exit_code(result, args.require_complete)

if __name__ == "__main__":
    raise SystemExit(main())
