"""Offline tests for Gemini-only audit, safe context collection and API handling."""
import io
import os
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

from .config import Settings
from .main import collect_context, collaboration_exit_code
from .orchestrator import GeminiOnlyCoordinator, GeminiRunResult
from .providers import GeminiAgent, ProviderError, _gemini_text, _post_json


class FakeGemini:
    def __init__(self, fail_on=None):
        self.calls = []
        self.fail_on = fail_on

    def generate(self, prompt, system=""):
        self.calls.append((prompt, system))
        if self.fail_on == len(self.calls):
            raise ProviderError("simulated Gemini failure")
        return f"Gemini response {len(self.calls)}"


class GeminiOnlyTests(unittest.TestCase):
    def test_context_excludes_secrets_symlinks_and_virtualenv(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("print('ok')", encoding="utf-8")
            (root / ".env").write_text("GEMINI_API_KEY=secret", encoding="utf-8")
            (root / "private.pem").write_text("private-key", encoding="utf-8")
            (root / ".venv").mkdir()
            (root / ".venv" / "hidden.py").write_text("hidden", encoding="utf-8")
            result = collect_context(root)
            self.assertIn("app.py", result)
            self.assertNotIn("GEMINI_API_KEY", result)
            self.assertNotIn("private-key", result)
            self.assertNotIn("hidden.py", result)

    def test_context_respects_character_limit(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("x" * 10000, encoding="utf-8")
            self.assertLessEqual(len(collect_context(root, max_chars=1000)), 1000)

    def test_context_prioritizes_moc_and_workflows(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "assets").mkdir()
            (root / "assets" / "a.js").write_text("asset", encoding="utf-8")
            (root / "moc").mkdir()
            (root / "moc" / "core.py").write_text("core", encoding="utf-8")
            self.assertIn("moc/core.py", collect_context(root, max_files=1))

    def test_gemini_key_is_sufficient_without_groq_key(self):
        old_gemini = os.environ.get("GEMINI_API_KEY")
        old_groq = os.environ.pop("GROQ_API_KEY", None)
        os.environ["GEMINI_API_KEY"] = "test-key"
        try:
            with tempfile.TemporaryDirectory() as temp:
                settings = Settings.from_env(Path(temp) / "missing.env")
                self.assertEqual(settings.gemini_api_key, "test-key")
        finally:
            if old_gemini is None:
                os.environ.pop("GEMINI_API_KEY", None)
            else:
                os.environ["GEMINI_API_KEY"] = old_gemini
            if old_groq is not None:
                os.environ["GROQ_API_KEY"] = old_groq

    def test_missing_gemini_key_fails_clearly(self):
        old = os.environ.pop("GEMINI_API_KEY", None)
        try:
            with tempfile.TemporaryDirectory() as temp:
                with self.assertRaisesRegex(ValueError, "GEMINI_API_KEY"):
                    Settings.from_env(Path(temp) / "missing.env")
        finally:
            if old is not None:
                os.environ["GEMINI_API_KEY"] = old

    def test_two_gemini_passes_create_analysis_and_explicit_self_review(self):
        agent = FakeGemini()
        result = GeminiOnlyCoordinator(agent).run("Audit Mộc", "core.py: source")
        self.assertEqual(len(agent.calls), 2)
        self.assertIn("core.py: source", agent.calls[0][0])
        self.assertIn("Gemini response 1", agent.calls[1][0])
        report = result.to_handoff_markdown("Audit Mộc")
        self.assertIn("Gemini — phân tích", report)
        self.assertIn("tự kiểm tra", report)
        self.assertIn("không phải đánh giá độc lập", report)
        self.assertNotIn("Groq —", report)

    def test_analysis_failure_is_fatal(self):
        result = GeminiOnlyCoordinator(FakeGemini(fail_on=1)).run("Audit")
        self.assertFalse(result.has_analysis)
        self.assertEqual(collaboration_exit_code(result, require_complete=True), 1)

    def test_self_review_failure_keeps_analysis_but_fails_strict_mode(self):
        result = GeminiOnlyCoordinator(FakeGemini(fail_on=2)).run("Audit")
        self.assertTrue(result.has_analysis)
        self.assertFalse(result.gemini_review)
        self.assertEqual(collaboration_exit_code(result), 0)
        self.assertEqual(collaboration_exit_code(result, require_complete=True), 1)

    def test_strict_mode_passes_only_with_both_gemini_passes(self):
        complete = GeminiRunResult(gemini_analysis="analysis", gemini_review="review")
        incomplete = GeminiRunResult(gemini_analysis="analysis")
        self.assertEqual(collaboration_exit_code(complete, require_complete=True), 0)
        self.assertEqual(collaboration_exit_code(incomplete, require_complete=True), 1)

    def test_gemini_client_uses_system_instruction_and_extracts_text(self):
        captured = {}
        def fake_post(url, payload, headers, timeout, secret, provider):
            captured.update(payload)
            return {"candidates": [{"content": {"parts": [{"text": "ready"}]}}]}
        with patch("moc.coordinator.providers._post_json", side_effect=fake_post):
            answer = GeminiAgent("dummy", "gemini-3.8-flash").generate("task", "system")
        self.assertEqual(answer, "ready")
        self.assertEqual(captured["systemInstruction"]["parts"][0]["text"], "system")

    def test_gemini_text_extracts_visible_parts_and_rejects_blocked_response(self):
        payload = {"candidates": [{"content": {"parts": [
            {"text": "one"}, {"text": "hidden", "thought": True}, {"text": "two"}
        ]}}]}
        self.assertEqual(_gemini_text(payload), "one\ntwo")
        with self.assertRaisesRegex(ProviderError, "SAFETY"):
            _gemini_text({"promptFeedback": {"blockReason": "SAFETY"}})
        with self.assertRaisesRegex(ProviderError, "MAX_TOKENS"):
            _gemini_text({"candidates": [{"finishReason": "MAX_TOKENS", "content": {"parts": [{"text": "truncated"}]}}]})

    def test_provider_does_not_retry_daily_quota_exhaustion(self):
        body = b'{"error":{"status":"RESOURCE_EXHAUSTED","message":"quota exceeded"}}'
        failure = urllib.error.HTTPError("https://example.invalid", 429, "Too Many Requests", {}, io.BytesIO(body))
        with patch("moc.coordinator.providers.urllib.request.urlopen", side_effect=failure) as call:
            with patch("moc.coordinator.providers.time.sleep") as sleep:
                with self.assertRaisesRegex(ProviderError, "RESOURCE_EXHAUSTED"):
                    _post_json("https://example.invalid", {}, {}, 1, provider="Gemini")
        self.assertEqual(call.call_count, 1)
        sleep.assert_not_called()

    def test_provider_retries_transient_errors(self):
        failure = urllib.error.HTTPError("https://example.invalid", 503, "Unavailable", {}, io.BytesIO(b"{}"))
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self): return b'{"ok":true}'
        with patch("moc.coordinator.providers.urllib.request.urlopen", side_effect=[failure, Response()]) as call:
            with patch("moc.coordinator.providers.time.sleep"):
                result = _post_json("https://example.invalid", {}, {}, 1, provider="Gemini")
        self.assertEqual(result, {"ok": True})
        self.assertEqual(call.call_count, 2)

if __name__ == "__main__":
    unittest.main()
