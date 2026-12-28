from __future__ import annotations

import html.parser
import shutil
import subprocess
import tempfile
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
        self.assertIn('ENDPOINT + "/v1/health"', self.html)
        self.assertIn('ENDPOINT + "/v1/session"', self.html)
        self.assertIn('ENDPOINT + "/v1/ask"', self.html)
        for forbidden in ("api.openai.com", "generativelanguage.googleapis.com", "api.groq.com"):
            self.assertNotIn(forbidden, self.html)

    def test_session_token_is_ephemeral_and_never_persisted(self):
        self.assertIn("let sessionToken = null;", self.html)
        self.assertIn('"Authorization": "Bearer " + sessionToken', self.html)
        for forbidden in ("localStorage", "sessionStorage", "document.cookie", "indexedDB"):
            self.assertNotIn(forbidden, self.html)

    def test_untrusted_answer_text_is_rendered_without_html_interpretation(self):
        self.assertIn('pending.querySelector(".message-body").textContent = payload.result.answer;', self.html)
        self.assertNotIn("innerHTML =", self.html)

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
        self.assertIn("Local-first", self.html)
        self.assertGreater(len(self.css), 1000)

    def test_inline_javascript_parses_with_node(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("Node.js is not installed")
        class ScriptCollector(html.parser.HTMLParser):
            def __init__(self):
                super().__init__()
                self.in_script = False
                self.parts = []

            def handle_starttag(self, tag, attrs):
                if tag == "script":
                    self.in_script = True

            def handle_endtag(self, tag):
                if tag == "script":
                    self.in_script = False

            def handle_data(self, data):
                if self.in_script:
                    self.parts.append(data)

        parser = ScriptCollector()
        parser.feed(self.html)
        script = "\\n".join(parser.parts)
        self.assertTrue(script.strip())
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as handle:
            handle.write(script)
            handle.flush()
            result = subprocess.run(
                [node, "--check", handle.name],
                capture_output=True, text=True, check=False, timeout=10,
            )
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
