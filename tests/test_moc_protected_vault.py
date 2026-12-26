"""Regression tests for the Protected Literary Vault output boundary."""
import json
import sqlite3
import unittest

from moc.agent.local_agent import AgentResult, TextComposer
from moc.agent.rights import (
    RIGHTS_STATUSES,
    classify_record_rights,
    normalize_rights_status,
    permits_full_text_output,
    protected_source_text_leaks,
)
from moc.agent.security import Attestation, LiteraryOnlyPolicy


class ProtectedVaultRightsTests(unittest.TestCase):
    def make_row(self, rights_status=None, rights_note=None, body=None):
        body = body or "Dòng văn bản bảo vệ cần được giữ kín trong phần trả lời công khai."
        raw = {"rightsStatus": rights_status} if rights_status is not None else {}
        if rights_note:
            raw["rightsNote"] = rights_note
        conn = sqlite3.connect(":memory:")
        conn.row_factory = sqlite3.Row
        conn.execute(
            "CREATE TABLE records (id TEXT, title TEXT, author TEXT, poem_number TEXT, "
            "text_status TEXT, source_url TEXT, record_kind TEXT, raw_json TEXT, body TEXT)"
        )
        conn.execute(
            "INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?)",
            ("internal/work-a#record-1", "Bài thơ A", "Tác giả A", "1",
             "complete", "", "poem", json.dumps(raw, ensure_ascii=False), body),
        )
        return conn, conn.execute("SELECT * FROM records").fetchone(), body

    def test_canonical_rights_vocabulary_has_exactly_five_states(self):
        self.assertEqual(
            RIGHTS_STATUSES,
            {"public_domain", "licensed", "authorized", "restricted", "unknown"},
        )
        self.assertEqual(normalize_rights_status("permission_granted"), "authorized")
        self.assertEqual(
            normalize_rights_status("full_text_not_mirrored_without_permission"),
            "restricted",
        )
        self.assertEqual(normalize_rights_status("some free-form note"), "unknown")

    def test_free_form_rights_note_does_not_grant_export_permission(self):
        conn, row, _ = self.make_row(rights_note="Source says use carefully")
        try:
            self.assertEqual(classify_record_rights(row), "unknown")
            self.assertFalse(permits_full_text_output(row))
        finally:
            conn.close()

    def test_explicit_exportable_rights_statuses_allow_full_text(self):
        for status in ("public_domain", "licensed", "authorized", "permission_granted"):
            conn, row, _ = self.make_row(rights_status=status)
            try:
                self.assertTrue(permits_full_text_output(row), status)
            finally:
                conn.close()

    def test_restricted_or_unknown_lookup_never_emits_original_body_or_internal_id(self):
        for status in (None, "restricted"):
            conn, row, body = self.make_row(rights_status=status)
            try:
                result = TextComposer.compose("Bài thơ A", "lookup", [row])
                self.assertNotIn(body, result.answer)
                self.assertNotIn("internal/work-a#record-1", result.answer)
                self.assertNotIn("ID:", result.answer)
                self.assertIn("Toàn văn không được xuất", result.answer)
            finally:
                conn.close()

    def test_explicit_public_domain_lookup_can_emit_text_but_not_internal_id(self):
        conn, row, body = self.make_row(rights_status="public_domain")
        try:
            result = TextComposer.compose("Bài thơ A", "lookup", [row])
            self.assertIn(body, result.answer)
            self.assertNotIn("internal/work-a#record-1", result.answer)
            self.assertNotIn("ID:", result.answer)
        finally:
            conn.close()

    def test_restricted_analysis_does_not_emit_verbatim_excerpt(self):
        conn, row, body = self.make_row(rights_status="restricted")
        try:
            result = TextComposer.compose("Phân tích Bài thơ A", "analysis", [row])
            self.assertNotIn(body, result.answer)
            self.assertNotIn(body.split(".")[0], result.answer)
            self.assertIn("không xuất nguyên văn", result.answer)
        finally:
            conn.close()

    def test_last_gate_detects_verbatim_line_from_non_exportable_source(self):
        source_line = "Dòng văn bản bảo vệ cần được giữ kín trong phần trả lời công khai."
        self.assertTrue(protected_source_text_leaks(source_line, [{
            "body": source_line,
            "raw_json": json.dumps({"rightsStatus": "restricted"}),
        }]))
        self.assertFalse(protected_source_text_leaks(source_line, [{
            "body": source_line,
            "raw_json": json.dumps({"rightsStatus": "public_domain"}),
        }]))

    def test_public_projection_omits_internal_ids_paths_and_reasoning_trace(self):
        result = AgentResult(
            answer="Câu trả lời an toàn.",
            intent="lookup",
            evidence_ids=["data/private/work.json#record-1"],
            source_urls=["https://example.org/source"],
            confidence=0.9,
            reasoning_trace={"internal_path": "data/private/work.json"},
            evidence_sources=[{"record_id": "private-id", "source_path": "data/private/work.json"}],
            attestation_contract={
                "version": "moc.attestation.v1",
                "algorithm": "HMAC-SHA256",
                "request_id": "internal-request",
                "nonce": "internal-nonce",
                "issued_at": 1000.0,
                "expires_at": 1120.0,
                "answer_sha256": "a" * 64,
                "context_sha256": "b" * 64,
                "signature": "signature",
            },
        )
        public = result.to_public_dict()
        self.assertEqual(set(public), {"answer", "intent", "confidence", "verified", "attestation", "sources"})
        encoded = json.dumps(public)
        self.assertNotIn("private-id", encoded)
        self.assertNotIn("data/private", encoded)
        self.assertNotIn("internal-request", encoded)
        self.assertNotIn("internal-nonce", encoded)

    def test_attestation_contract_is_versioned_and_does_not_expose_a_secret_key(self):
        attestation = Attestation(
            code="MOC-nonce.signature",
            nonce="nonce",
            digest="a" * 64,
            issued_at=1000.0,
            context_digest="b" * 64,
            request_id="request-1",
        )
        contract = attestation.to_contract(ttl_seconds=120)
        self.assertEqual(contract["version"], "moc.attestation.v1")
        self.assertEqual(contract["algorithm"], "HMAC-SHA256")
        self.assertEqual(contract["request_id"], "request-1")
        self.assertEqual(contract["expires_at"], 1120.0)
        self.assertNotIn("secret", json.dumps(contract).lower())

    def test_public_output_policy_rejects_repository_relative_file_paths(self):
        policy = LiteraryOnlyPolicy()
        self.assertFalse(policy.output_is_safe("Nguồn nội bộ: data/private/work.json#record-1"))
        self.assertTrue(policy.output_is_safe("Tác phẩm thuộc văn học trung đại."))


if __name__ == "__main__":
    unittest.main()
