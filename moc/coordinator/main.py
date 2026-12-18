"""CLI entry point for Mộc's Gemini/Groq collaboration and ChatGPT handoff."""
from __future__ import annotations

import argparse
import os
from pathlib import Path

from .config import Settings
from .orchestrator import MocCoordinator
from .providers import GeminiAgent, GroqAgent

SKIP_DIRS = {
    ".git", ".venv", "venv", "node_modules", "__pycache__", "artifacts",
    "training-data", ".mypy_cache", ".pytest_cache", "dist", "build",
    ".ssh", ".aws", ".azure", ".gnupg", "secrets", "credentials", "private",
}
SKIP_NAMES = {".env", ".npmrc", ".pypirc", ".netrc", "secrets.json", "credentials.json", "token.json", "id_rsa", "id_ed25519"}
SENSITIVE_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".secret"}
TEXT_SUFFIXES = {
    ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".yml",
    ".yaml", ".toml", ".md", ".txt", ".html", ".css", ".sh", ".ps1",
}


def collect_context(root: Path, max_files: int = 30, max_chars: int = 60000) -> str:
    """Read a bounded, prioritized, symlink-safe text snapshot of the repository."""
    root = root.resolve()
    chunks: list[str] = []
    candidates: list[tuple[int, str, Path]] = []
    priority_prefixes = (
        "moc/", "js/ai/", "js/runtime/", "tests/", ".github/workflows/",
        "docs/openmind-integration.md",
    )
    for current, dirs, names in os.walk(root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS
                         and d not in {".vscode", ".idea"}
                         and not (Path(current) / d).is_symlink())
        for name in names:
            path = Path(current) / name
            if (name.lower() in SKIP_NAMES or name.lower().startswith(".env")
                    or path.suffix.lower() in SENSITIVE_SUFFIXES or path.is_symlink()
                    or path.suffix.lower() not in TEXT_SUFFIXES):
                continue
            try:
                relative = path.relative_to(root).as_posix()
                path.resolve(strict=True).relative_to(root)
            except (OSError, RuntimeError, ValueError):
                continue
            priority = next((i for i, prefix in enumerate(priority_prefixes)
                             if relative == prefix or relative.startswith(prefix)),
                            len(priority_prefixes))
            candidates.append((priority, relative, path))
    used = 0
    for _, relative, path in sorted(candidates, key=lambda item: (item[0], item[1])):
        if len(chunks) >= max_files:
            break
        try:
            content = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError, ValueError):
            continue
        prefix, suffix = f"\n===== FILE: {relative} =====\n", "\n"
        remaining = max_chars - used - len(prefix) - len(suffix)
        if remaining <= 0:
            break
        block = prefix + content[:min(6000, remaining)] + suffix
        chunks.append(block)
        used += len(block)
    return "".join(chunks) or "(Không tìm thấy file văn bản phù hợp.)"


def check_providers(gemini, groq) -> dict[str, dict[str, str | bool]]:
    """Check provider reachability without printing credentials or model output."""
    results: dict[str, dict[str, str | bool]] = {}
    for name, agent in (("Gemini", gemini), ("Groq", groq)):
        try:
            response = agent.generate("Reply with the single word OK.",
                                      "Mộc connectivity diagnostic. Return only OK.")
            results[name] = {"ok": bool(response and response.strip()), "detail": ""}
        except Exception as exc:
            results[name] = {"ok": False, "detail": str(exc)}
    return results


def collaboration_exit_code(result, require_both_providers: bool = False) -> int:
    """Return non-zero when no analysis exists or strict collaboration is incomplete."""
    if not result.has_analysis:
        return 1
    if require_both_providers and result.errors:
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Mộc: Gemini + Groq -> ChatGPT Web")
    parser.add_argument("--task", help="Nhiệm vụ cần hai Agent cùng phân tích")
    parser.add_argument("--doctor", action="store_true", help="Kiểm tra kết nối Gemini và Groq")
    parser.add_argument("--require-both-providers", action="store_true", help="Thất bại nếu bất kỳ Agent hoặc lượt phản biện nào lỗi")
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    parser.add_argument("--max-files", type=int, default=30)
    parser.add_argument("--report", type=Path, default=Path("moc/coordinator/reports/latest-handoff.md"))
    args = parser.parse_args()

    try:
        settings = Settings.from_env(args.env_file)
        gemini = GeminiAgent(settings.gemini_api_key, settings.gemini_model, settings.timeout_seconds)
        groq = GroqAgent(settings.groq_api_key, settings.groq_model, settings.timeout_seconds)
        if args.doctor:
            checks = check_providers(gemini, groq)
            for name, check in checks.items():
                status = "OK" if check["ok"] else "FAILED"
                print(f"[{status}] {name}" + (f": {check['detail']}" if check["detail"] else ""))
            return 0 if all(check["ok"] for check in checks.values()) else 1
        if not args.task:
            parser.error("Cần --task hoặc --doctor.")

        context = collect_context(
            args.repo_root, max_files=max(1, min(args.max_files, 100)),
            max_chars=settings.max_context_chars,
        )
        result = MocCoordinator(gemini, groq).run(args.task, context)
        report = result.to_handoff_markdown(args.task)
        report_path = args.report if args.report.is_absolute() else args.repo_root / args.report
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(report, encoding="utf-8")
    except (ValueError, OSError, RuntimeError) as exc:
        print(f"[MOC ERROR] {exc}")
        return 1

    print(f"[REPORT] {report_path}")
    print(f"[STATUS] {'PARTIAL' if result.errors else 'COMPLETE'}")
    for name, detail in result.errors.items():
        print(f"[PROVIDER ERROR] {name}: {detail}")
    print("[BOUNDARY] Gemini/Groq do not write files, execute generated code, commit, push or deploy.")
    return collaboration_exit_code(result, args.require_both_providers)


if __name__ == "__main__":
    raise SystemExit(main())
