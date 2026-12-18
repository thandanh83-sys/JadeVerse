"""Offline tests for context safety, configuration and multi-agent handoff."""
import os
import tempfile
import unittest
from pathlib import Path

from .main import collect_context
from .config import Settings
from .orchestrator import MocCoordinator


class FakeAgent:
    def __init__(self, name):
        self.name = name
        self.calls = []

    def generate(self, prompt, system=""):
        self.calls.append((prompt, system))
        return f"{self.name} response {len(self.calls)}"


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

    def test_context_respects_character_limit_including_headers(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("x" * 10000, encoding="utf-8")
            result = collect_context(root, max_chars=1200)
            self.assertLessEqual(len(result), 1200)

    def test_context_skips_git_metadata_but_includes_github_workflows(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / ".git").mkdir()
            (root / ".git" / "config").write_text("secret", encoding="utf-8")
            (root / ".github" / "workflows").mkdir(parents=True)
            (root / ".github" / "workflows" / "ci.yml").write_text("name: CI", encoding="utf-8")
            result = collect_context(root)
            self.assertIn(".github/workflows/ci.yml", result)
            self.assertNotIn(".git/config", result)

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

    def test_two_agents_analyze_and_cross_review_then_handoff(self):
        gemini = FakeAgent("Gemini")
        groq = FakeAgent("Groq")
        coordinator = MocCoordinator(gemini, groq)
        result = coordinator.run("Audit a module", "module.py: pass")
        self.assertEqual(len(gemini.calls), 2)
        self.assertEqual(len(groq.calls), 2)
        self.assertIn("Groq response 1", gemini.calls[1][0])
        self.assertIn("Gemini response 1", groq.calls[1][0])
        report = result.to_handoff_markdown("Audit a module")
        self.assertIn("ChatGPT Web", report)
        self.assertIn("Gemini response 1", report)
        self.assertIn("Groq response 1", report)
        self.assertIn("chưa phải quyết định cuối", report)


if __name__ == "__main__":
    unittest.main()
