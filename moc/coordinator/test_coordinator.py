"""Offline tests for context safety, configuration and resilient multi-agent handoff."""
import io
import os
import urllib.error
from unittest.mock import patch
import tempfile
import unittest
from pathlib import Path

from .main import check_providers, collect_context, collaboration_exit_code
from .config import Settings
from .orchestrator import MocCoordinator
from .providers import ProviderError, _gemini_text, _post_json


class FakeAgent:
    def __init__(self, name, fail_on=None):
        self.name = name
        self.calls = []
        self.fail_on = fail_on

    def generate(self, prompt, system=""):
        self.calls.append((prompt, system))
        if self.fail_on and len(self.calls) == self.fail_on:
            raise ProviderError(f"{self.name} simulated failure")
        return f"{self.name} response {len(self.calls)}"


class CoordinatorTests(unittest.TestCase):
    def test_context_skips_env_and_virtualenv(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("print('ok')", encoding="utf-8")
            (root / ".env").write_text("GEMINI_API_KEY=secret", encoding="utf-8")
            (root / ".npmrc").write_text("//registry.example/:_authToken=secret", encoding="utf-8")
            (root / "token.pem").write_text("private-key-material", encoding="utf-8")
            (root / ".ssh").mkdir()
            (root / ".ssh" / "known_hosts").write_text("private host data", encoding="utf-8")
            (root / ".venv").mkdir()
            (root / ".venv" / "hidden.py").write_text("secret", encoding="utf-8")
            result = collect_context(root)
            self.assertIn("app.py", result)
            self.assertNotIn("GEMINI_API_KEY", result)
            self.assertNotIn("_authToken", result)
            self.assertNotIn("private-key-material", result)
            self.assertNotIn("private host data", result)
            self.assertNotIn("hidden.py", result)

    def test_context_respects_character_limit_including_headers(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "app.py").write_text("x" * 10000, encoding="utf-8")
            result = collect_context(root, max_chars=1200)
            self.assertLessEqual(len(result), 1200)

    def test_context_prioritizes_moc_architecture_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "assets").mkdir()
            (root / "assets" / "first.js").write_text("asset", encoding="utf-8")
            (root / "moc" / "native").mkdir(parents=True)
            (root / "moc" / "native" / "README.md").write_text("native runtime", encoding="utf-8")
            result = collect_context(root, max_files=1)
            self.assertIn("moc/native/README.md", result)
            self.assertNotIn("assets/first.js", result)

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

    def test_provider_doctor_reports_each_provider_without_model_output(self):
        gemini, groq = FakeAgent("Gemini"), FakeAgent("Groq")
        result = check_providers(gemini, groq)
        self.assertTrue(result["Gemini"]["ok"])
        self.assertTrue(result["Groq"]["ok"])
        self.assertEqual(len(gemini.calls), 1)
        self.assertEqual(len(groq.calls), 1)

        class BrokenAgent:
            def generate(self, prompt, system=""):
                raise ProviderError("provider unavailable")

        failed = check_providers(BrokenAgent(), groq)
        self.assertFalse(failed["Gemini"]["ok"])
        self.assertEqual(failed["Gemini"]["detail"], "provider unavailable")
        self.assertTrue(failed["Groq"]["ok"])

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
        gemini, groq = FakeAgent("Gemini"), FakeAgent("Groq")
        result = MocCoordinator(gemini, groq).run("Audit a module", "module.py: pass")
        self.assertEqual(len(gemini.calls), 2)
        self.assertEqual(len(groq.calls), 2)
        self.assertIn("Groq response 1", gemini.calls[1][0])
        self.assertIn("Gemini response 1", groq.calls[1][0])
        self.assertIn("module.py: pass", gemini.calls[1][0])
        self.assertIn("module.py: pass", groq.calls[1][0])
        report = result.to_handoff_markdown("Audit a module")
        self.assertIn("ChatGPT Web", report)
        self.assertIn("Gemini response 1", report)
        self.assertIn("Groq response 1", report)
        self.assertIn("chưa phải quyết định cuối", report)

    def test_one_provider_failure_preserves_other_analysis_and_writes_status(self):
        gemini, groq = FakeAgent("Gemini"), FakeAgent("Groq", fail_on=1)
        result = MocCoordinator(gemini, groq).run("Audit", "source context")
        self.assertTrue(result.gemini_analysis)
        self.assertFalse(result.groq_analysis)
        # Cross-review requires the peer's analysis; do not ask Gemini to review
        # a missing Groq response or pretend a self-review is independent.
        self.assertFalse(result.gemini_review)
        self.assertEqual(len(gemini.calls), 1)
        self.assertIn("Groq analysis", result.errors)
        report = result.to_handoff_markdown("Audit")
        self.assertIn("MỘT PHẦN", report)
        self.assertIn("Groq simulated failure", report)
        self.assertIn("Gemini response 1", report)

    def test_both_provider_failures_still_produce_failure_handoff(self):
        gemini, groq = FakeAgent("Gemini", fail_on=1), FakeAgent("Groq", fail_on=1)
        result = MocCoordinator(gemini, groq).run("Audit", "source context")
        self.assertFalse(result.has_analysis)
        report = result.to_handoff_markdown("Audit")
        self.assertIn("THẤT BẠI", report)
        self.assertIn("Gemini simulated failure", report)
        self.assertIn("Groq simulated failure", report)

    def test_gemini_uses_dedicated_system_instruction_field(self):
        from .providers import GeminiAgent
        captured = {}

        def fake_post(url, payload, headers, timeout, secret, provider):
            captured.update(payload)
            return {"candidates": [{"content": {"parts": [{"text": "ready"}]}}]}

        with patch("moc.coordinator.providers._post_json", side_effect=fake_post):
            result = GeminiAgent("not-a-real-key", "gemini-3.8-flash").generate(
                "Analyze this task", "You are an independent reviewer.")
        self.assertEqual(result, "ready")
        self.assertEqual(captured["systemInstruction"]["parts"][0]["text"],
                         "You are an independent reviewer.")
        self.assertEqual(captured["contents"][0]["parts"][0]["text"], "Analyze this task")

    def test_gemini_extracts_text_from_multiple_parts(self):
        result = {"candidates": [{"content": {"parts": [
            {"text": "Phân tích "}, {"text": "private thoughts", "thought": True}, {"text": "hoàn tất"}
        ]}}]}
        self.assertEqual(_gemini_text(result), "Phân tích \nhoàn tất")

    def test_gemini_reports_blocked_or_empty_candidate_reason(self):
        with self.assertRaisesRegex(ProviderError, "prompt block reason: SAFETY"):
            _gemini_text({"promptFeedback": {"blockReason": "SAFETY"}})
        with self.assertRaisesRegex(ProviderError, "finishReason=MAX_TOKENS"):
            _gemini_text({"candidates": [{"finishReason": "MAX_TOKENS"}]})

    def test_provider_retries_transient_http_errors(self):
        failure = urllib.error.HTTPError(
            "https://provider.invalid", 503, "Unavailable", {},
            io.BytesIO(b'{"message":"temporary outage"}'))

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self): return b'{"ok":true}'

        with patch("moc.coordinator.providers.urllib.request.urlopen",
                   side_effect=[failure, Response()]) as request:
            with patch("moc.coordinator.providers.time.sleep"):
                result = _post_json("https://provider.invalid", {}, {}, 1,
                                    secret="test-secret", provider="Gemini")
        self.assertEqual(result, {"ok": True})
        self.assertEqual(request.call_count, 2)

    def test_provider_does_not_retry_permanent_http_errors(self):
        failure = urllib.error.HTTPError(
            "https://provider.invalid", 401, "Unauthorized", {},
            io.BytesIO(b'{"message":"invalid test-secret"}'))
        with patch("moc.coordinator.providers.urllib.request.urlopen", side_effect=failure) as request:
            with self.assertRaisesRegex(ProviderError, "Groq HTTP 401"):
                _post_json("https://provider.invalid", {}, {}, 1,
                           secret="test-secret", provider="Groq")
        self.assertEqual(request.call_count, 1)


    def test_strict_ci_fails_when_any_agent_or_review_fails(self):
        from .orchestrator import CollaborationResult
        partial = CollaborationResult(
            gemini_analysis="Gemini result",
            errors={"Groq analysis": "HTTP 403"},
        )
        self.assertEqual(collaboration_exit_code(partial), 0)
        self.assertEqual(collaboration_exit_code(partial, require_both_providers=True), 1)

    def test_strict_ci_passes_only_for_complete_collaboration(self):
        from .orchestrator import CollaborationResult
        complete = CollaborationResult(
            gemini_analysis="Gemini result",
            groq_analysis="Groq result",
        )
        failed = CollaborationResult()
        self.assertEqual(collaboration_exit_code(complete, require_both_providers=True), 0)
        self.assertEqual(collaboration_exit_code(failed, require_both_providers=True), 1)


if __name__ == "__main__":
    unittest.main()
