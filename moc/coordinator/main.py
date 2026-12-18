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
}
SKIP_NAMES = {".env", ".env.local", "secrets.json", "credentials.json"}
TEXT_SUFFIXES = {
    ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".yml",
    ".yaml", ".toml", ".md", ".txt", ".html", ".css", ".sh", ".ps1",
}


def collect_context(root: Path, max_files: int = 30, max_chars: int = 60000) -> str:
    """Read a bounded, text-only, read-only snapshot; never read secret files."""
    root = root.resolve()
    chunks: list[str] = []
    used = 0
    count = 0
    for current, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and d not in {".vscode", ".idea"})
        for name in sorted(names):
            path = Path(current) / name
            if name in SKIP_NAMES or name.startswith(".env"):
                continue
            if path.suffix.lower() not in TEXT_SUFFIXES:
                continue
            try:
                relative = path.relative_to(root).as_posix()
                content = path.read_text(encoding="utf-8")
            except (OSError, UnicodeError, ValueError):
                continue
            prefix = f"\n===== FILE: {relative} =====\n"
            suffix = "\n"
            remaining = max_chars - used - len(prefix) - len(suffix)
            if remaining <= 0 or count >= max_files:
                break
            content = content[:min(12000, remaining)]
            block = prefix + content + suffix
            chunks.append(block)
            used += len(block)
            count += 1
        if used >= max_chars or count >= max_files:
            break
    return "".join(chunks) or "(Không tìm thấy file văn bản phù hợp.)"


def main() -> int:
    parser = argparse.ArgumentParser(description="Mộc: Gemini + Groq -> ChatGPT Web")
    parser.add_argument("--task", required=True, help="Nhiệm vụ cần hai Agent cùng phân tích")
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    parser.add_argument("--max-files", type=int, default=30)
    parser.add_argument(
        "--report", type=Path, default=Path("moc/coordinator/reports/latest-handoff.md"),
        help="Đường dẫn lưu báo cáo chuyển cho ChatGPT Web",
    )
    args = parser.parse_args()

    try:
        settings = Settings.from_env(args.env_file)
        context = collect_context(
            args.repo_root, max_files=max(1, min(args.max_files, 100)),
            max_chars=settings.max_context_chars,
        )
        coordinator = MocCoordinator(
            GeminiAgent(settings.gemini_api_key, settings.gemini_model, settings.timeout_seconds),
            GroqAgent(settings.groq_api_key, settings.groq_model, settings.timeout_seconds),
        )
        result = coordinator.run(args.task, context)
        report = result.to_handoff_markdown(args.task)
        report_path = args.report if args.report.is_absolute() else args.repo_root / args.report
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(report, encoding="utf-8")
    except (ValueError, OSError, RuntimeError) as exc:
        print(f"[MOC ERROR] {exc}")
        return 1

    print("\n========== GEMINI: PHÂN TÍCH ĐỘC LẬP ==========\n")
    print(result.gemini_analysis)
    print("\n========== GROQ: PHÂN TÍCH ĐỘC LẬP ==========\n")
    print(result.groq_analysis)
    print("\n========== GEMINI: PHẢN BIỆN GROQ ==========\n")
    print(result.gemini_review)
    print("\n========== GROQ: PHẢN BIỆN GEMINI ==========\n")
    print(result.groq_review)
    print("\n========== BÀN GIAO CHO CHATGPT WEB ==========\n")
    print(f"[REPORT] {report_path}")
    print("[NEXT] ChatGPT Web đối chiếu repository, quyết định và sửa code qua GitHub.")
    print("[BOUNDARY] Gemini/Groq không tự ghi file, commit, push hoặc deploy.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
