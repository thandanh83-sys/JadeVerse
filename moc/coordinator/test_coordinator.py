"""Offline tests for repository context collection and configuration."""
import os
import tempfile
import unittest
from pathlib import Path

from .main import collect_context
from .config import Settings


class CoordinatorTests(unittest.TestCase):
    def test_context_skips_env_and_virtualenv(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("print('ok')", encoding="utf-8")
            (root / ".env").write_text("GEMINI_API_KEY=secret", encoding="utf-8")
            (root / ".venv").mkdir()
            (root / ".venv" / "hidden.py").write_text("secret", encoding="utf-8")
            result = collect_context(root)
            self.assertIn("app.py", result)
            self.assertNotIn("GEMINI_API_KEY", result)
            self.assertNotIn("hidden.py", result)

    def test_context_respects_character_limit(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("x" * 10000, encoding="utf-8")
            result = collect_context(root, max_chars=1200)
            self.assertLessEqual(len(result), 1200)

    def test_missing_keys_are_reported(self):
        old_gemini = os.environ.pop("GEMINI_API_KEY", None)
        old_groq = os.environ.pop("GROQ_API_KEY", None)
        try:
            with tempfile.TemporaryDirectory() as temp:
                with self.assertRaises(ValueError):
                    Settings.from_env(Path(temp) / "missing.env")
        finally:
            if old_gemini is not None:
                os.environ["GEMINI_API_KEY"] = old_gemini
            if old_groq is not None:
                os.environ["GROQ_API_KEY"] = old_groq


if __name__ == "__main__":
    unittest.main()
