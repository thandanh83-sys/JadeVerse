from __future__ import annotations

import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SPACE = ROOT / "moc" / "space"


class MocHuggingFaceSpaceContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (SPACE / "index.html").read_text(encoding="utf-8")
        cls.readme = (SPACE / "README.md").read_text(encoding="utf-8")
        cls.css = (SPACE / "style.css").read_text(encoding="utf-8")

    def test_space_uses_only_the_loopback_local_agent_endpoint(self):
        self.assertIn('const ENDPOINT = "http://127.0.0.1:8765";', self.html)
        self.assertNotRegex(self.html, r"https?://(?!127\\.0\\.0\\.1)[^\\s\"']+/(?:v1/ask|chat/completions)")
        self.assertIn('ENDPOINT + "/v1/health"', self.html)
        self.assertIn('ENDPOINT + "/v1/session"', self.html)
        self.assertIn('ENDPOINT + "/v1/ask"', self.html)

    def test_session_token_is_ephemeral_and_never_persisted(self):
        self.assertIn("let sessionToken = null;", self.html)
        self.assertIn('"Authorization": "Bearer " + sessionToken', self.html)
        self.assertNotRegex(self.html, r"localStorage|sessionStorage|document\\.cookie|indexedDB")

    def test_untrusted_answer_text_is_rendered_without_html_interpretation(self):
        self.assertIn('pending.querySelector(".message-body").textContent = payload.result.answer;', self.html)
        self.assertNotRegex(self.html, r"\\.innerHTML\\s*=")

    def test_request_contract_matches_moc_input_v2(self):
        for field in (
            "version", "original_query", "analysis_query", "retrieval_query",
            "request_query", "subject_query", "intent", "entities",
            "ambiguity_status", "exclude_ids", "context_entities",
            "core_keyword", "facet_query", "query_variants",
        ):
            self.assertIn(field + ":", self.html)
        self.assertIn('"moc.input.v2"', self.html)

    def test_startup_instructions_use_exact_space_origin_and_loopback(self):
        self.assertIn("https://dhains-jadeverse-moc.hf.space", self.readme)
        self.assertIn("-Serve -Supervise -AllowedOrigin", self.readme)
        self.assertIn("127.0.0.1:8765", self.readme)
        self.assertIn("không mở port forwarding", self.readme.lower())

    def test_no_remote_ai_inference_or_browser_storage_is_configured(self):
        for forbidden in ("api.openai.com", "generativelanguage.googleapis.com", "api.groq.com"):
            self.assertNotIn(forbidden, self.html)
        self.assertIn("Local-first", self.html)
        self.assertGreater(len(self.css), 1000)


if __name__ == "__main__":
    unittest.main()
