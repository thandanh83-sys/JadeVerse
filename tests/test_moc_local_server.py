"""Tests for the loopback-only Mộc local-agent bridge."""
from __future__ import annotations
import json
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from moc.agent.server import create_local_server


class _FakeResult:
    def to_public_dict(self):
        return {
            "answer": "Câu trả lời công khai.", "intent": "lookup",
            "confidence": 0.9, "verified": True, "attestation": None, "sources": [],
        }


class _FakeAgent:
    def __init__(self):
        self.queries = []
        self.contracts = []

    def ask(self, query, input_contract=None):
        self.queries.append(query)
        self.contracts.append(input_contract)
        return _FakeResult()


class LocalMocServerTests(unittest.TestCase):
    ORIGIN = "https://example.test"

    def contract(self, query):
        return {
            "version": "moc.input.v2",
            "original_query": query,
            "analysis_query": query,
            "retrieval_query": query,
            "request_query": query,
            "subject_query": query,
            "intent": "search",
            "entities": [],
            "ambiguity_status": "clear",
            "exclude_ids": [],
            "context_entities": [],
            "core_keyword": query,
            "facet_query": "",
            "query_variants": [],
        }

    def setUp(self):
        self.agent = _FakeAgent()
        self.server = create_local_server(self.agent, port=0, allowed_origins=[self.ORIGIN])
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.assertEqual(self.server.lifecycle.state.value, "STOPPED")

    def request(self, path, *, method="GET", payload=None, token=None, origin=None):
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        headers = {}
        if origin is not None:
            headers["Origin"] = origin
        if body is not None:
            headers["Content-Type"] = "application/json"
            headers["Content-Length"] = str(len(body))
        if token is not None:
            headers["Authorization"] = "Bearer " + token
        req = Request(self.base + path, data=body, headers=headers, method=method)
        return urlopen(req, timeout=2)

    def session_token(self):
        with self.request("/v1/session", origin=self.ORIGIN) as response:
            payload = json.loads(response.read().decode("utf-8"))
        self.assertEqual(payload["version"], "moc.local-session.v1")
        return payload["token"]

    def test_health_endpoint_reports_minimal_runtime_state(self):
        with self.request("/v1/health", origin=self.ORIGIN) as response:
            payload = json.loads(response.read().decode("utf-8"))
        self.assertEqual(payload, {
            "version": "moc.local-health.v1", "status": "ready", "state": "READY"
        })
        self.assertNotIn("events", payload)
        self.assertNotIn("uptime_seconds", payload)

    def test_session_token_is_available_only_to_exact_allowed_origin(self):
        self.assertTrue(self.session_token())
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/session", origin="https://attacker.example")
        self.assertEqual(caught.exception.code, 403)

    def test_ask_requires_bearer_session_and_returns_public_projection(self):
        token = self.session_token()
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/ask", method="POST", payload={"input_contract": self.contract("Bài thơ A")}, origin=self.ORIGIN)
        self.assertEqual(caught.exception.code, 401)
        with self.request("/v1/ask", method="POST", payload={"input_contract": self.contract("Bài thơ A")},
                          token=token, origin=self.ORIGIN) as response:
            result = json.loads(response.read().decode("utf-8"))
        self.assertEqual(result["version"], "moc.local-response.v1")
        self.assertEqual(result["result"]["answer"], "Câu trả lời công khai.")
        self.assertEqual(self.agent.queries, ["Bài thơ A"])
        self.assertEqual(self.agent.contracts[0]["version"], "moc.input.v2")
        self.assertEqual(self.agent.contracts[0]["original_query"], "Bài thơ A")
        self.assertNotIn("source_path", json.dumps(result))

    def test_bridge_rejects_extra_fields_and_oversized_queries(self):
        token = self.session_token()
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/ask", method="POST",
                         payload={"input_contract": self.contract("Bài thơ A"), "record_id": "private-id"},
                         token=token, origin=self.ORIGIN)
        self.assertEqual(caught.exception.code, 400)
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/ask", method="POST", payload={"input_contract": self.contract("x" * 5001)},
                         token=token, origin=self.ORIGIN)
        self.assertEqual(caught.exception.code, 413)

    def test_server_rejects_wrong_version_and_inconsistent_alias_fields(self):
        token = self.session_token()
        invalid = self.contract("Bài thơ A")
        invalid["version"] = "moc.input.v1"
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/ask", method="POST", payload={"input_contract": invalid},
                         token=token, origin=self.ORIGIN)
        self.assertEqual(caught.exception.code, 400)
        mismatch = self.contract("Bài thơ A")
        mismatch["retrievalQuery"] = "Câu hỏi khác"
        with self.assertRaises(HTTPError) as caught:
            self.request("/v1/ask", method="POST", payload={"input_contract": mismatch},
                         token=token, origin=self.ORIGIN)
        self.assertEqual(caught.exception.code, 400)

    def test_server_refuses_non_loopback_bind_and_missing_origin_allowlist(self):
        with self.assertRaisesRegex(ValueError, "LOOPBACK_ONLY"):
            create_local_server(self.agent, host="0.0.0.0", port=8765, allowed_origins=[self.ORIGIN])
        with self.assertRaisesRegex(ValueError, "ORIGIN_REQUIRED"):
            create_local_server(self.agent, port=8765, allowed_origins=[])


if __name__ == "__main__":
    unittest.main()
