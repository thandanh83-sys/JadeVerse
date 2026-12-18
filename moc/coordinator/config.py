"""Configuration loading for Mộc's Gemini-only validation mode."""
from __future__ import annotations
import os
from dataclasses import dataclass
from pathlib import Path

def load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value

@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    gemini_model: str
    timeout_seconds: int = 240
    max_context_chars: int = 100000

    @classmethod
    def from_env(cls, env_file: Path | None = None) -> "Settings":
        load_dotenv(env_file or Path(".env"))
        if not os.environ.get("GEMINI_API_KEY"):
            raise ValueError("Thiếu GEMINI_API_KEY. Hãy cấu hình secret hoặc .env; không đưa API key vào Git.")
        return cls(
            gemini_api_key=os.environ["GEMINI_API_KEY"],
            gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
            timeout_seconds=max(10, int(os.getenv("MOC_AGENT_TIMEOUT", "240"))),
            max_context_chars=max(1000, int(os.getenv("MOC_MAX_CONTEXT_CHARS", "100000"))),
        )
