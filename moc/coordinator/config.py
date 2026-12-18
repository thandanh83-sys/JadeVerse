"""Configuration loading for the Mộc remote-agent coordinator."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def load_dotenv(path: Path) -> None:
    """Load simple KEY=VALUE lines without overriding existing environment values."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    groq_api_key: str
    gemini_model: str
    groq_model: str
    timeout_seconds: int = 90
    max_context_chars: int = 60000

    @classmethod
    def from_env(cls, env_file: Path | None = None) -> "Settings":
        load_dotenv(env_file or Path(".env"))
        missing = [name for name in ("GEMINI_API_KEY", "GROQ_API_KEY")
                   if not os.environ.get(name)]
        if missing:
            raise ValueError(
                "Thiếu biến môi trường: " + ", ".join(missing)
                + ". Hãy tạo .env từ .env.example; không đưa API key vào Git."
            )
        return cls(
            gemini_api_key=os.environ["GEMINI_API_KEY"],
            groq_api_key=os.environ["GROQ_API_KEY"],
            gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            groq_model=os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
            timeout_seconds=max(10, int(os.getenv("MOC_AGENT_TIMEOUT", "90"))),
            max_context_chars=max(1000, int(os.getenv("MOC_MAX_CONTEXT_CHARS", "60000"))),
        )
