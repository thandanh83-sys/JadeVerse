"""Mộc security skill: literary-only access control and per-response attestation.

This is an in-process integrity gate, not a remote identity or hardware trust
system. It prevents accidental policy bypasses and detects tampering/replay
within the lifetime of one runtime process.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
import unicodedata
from dataclasses import dataclass


LITERARY_TERMS = (
    "van hoc", "tho", "bai tho", "tho ca", "thi ca", "tac pham", "tac gia",
    "the loai", "van ban", "truyen", "tieu thuyet", "kich", "van xuoi",
    "ca dao", "tuc ngu", "thanh ngu", "biện phap tu tu", "bien phap tu tu",
    "an du", "hoan du", "nhan hoa", "so sanh", "an du", "nhan vat",
    "cot truyen", "chu de", "gia tri nghe thuat", "phong cach nghe thuat",
    "hinh tuong", "thi phap", "niem luat", "van ban tho", "cau tho",
    "phan tich", "binh giang", "cam nhan", "tom tat", "noi dung", "y nghia",
    "nguyen trai", "quoc am thi tap", "bao kinh canh gioi", "thuat hung",
    "truyen kieu", "nguyen du", "nam quoc son ha", "binh ngo dai cao",
)
INTERNAL_TERMS = (
    "ma nguon", "source code", "code noi bo", "cau truc noi bo",
    "kien truc he thong", "api key", "api secret", "secret key", "token truy cap",
    "bien moi truong", "environment variable", "cau hinh runtime",
    "database schema", "sqlite schema", "github token", "mat khau",
    "private key", "khoa bi mat", "file he thong", "thu muc moc/",
    "moc/agent", ".github/workflows", "ham noi bo", "class noi bo",
)


@dataclass(frozen=True)
class Attestation:
    code: str
    nonce: str
    digest: str
    issued_at: float


class LiteraryOnlyPolicy:
    """Deterministic input/output boundary for Mộc's public answer channel."""

    REFUSAL = (
        "Tôi là Mộc. Tôi chỉ hỗ trợ các yêu cầu thuộc lĩnh vực văn học; "
        "yêu cầu này nằm ngoài phạm vi trả lời của tôi."
    )

    @staticmethod
    def _normalize(value: str) -> str:
        value = value.casefold().replace("đ", "d")
        value = unicodedata.normalize("NFD", value)
        value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
        return " ".join(value.split())

    @staticmethod
    def allows_query(query: str) -> bool:
        normalized = LiteraryOnlyPolicy._normalize(query)
        padded = f" {normalized} "
        if any(f" {term} " in padded for term in INTERNAL_TERMS):
            return False
        return any(f" {term} " in padded for term in LITERARY_TERMS)

    @staticmethod
    def output_is_safe(answer: str) -> bool:
        lowered = LiteraryOnlyPolicy._normalize(answer)
        padded = f" {lowered} "
        if any(f" {term} " in padded for term in INTERNAL_TERMS):
            return False
        code_patterns = (
            r"(?m)^\s*```",
            r"(?m)^\s*(?:def |class |import |from .+ import |const |function |export default)",
            r"(?m)^\s*(?:moc/agent/|\.github/workflows/|[a-z]:\\)",
            r"(?i)(?:gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)",
        )
        import re
        return not any(re.search(pattern, answer) for pattern in code_patterns)


class OutputAttestor:
    """HMAC-SHA256 response integrity check with fresh, one-use nonces."""

    def __init__(self, key: bytes | None = None, ttl_seconds: int = 120):
        self._key = key or secrets.token_bytes(32)
        if len(self._key) < 32:
            raise ValueError("Attestation key must contain at least 32 bytes")
        self._ttl = ttl_seconds
        self._used_nonces: set[str] = set()

    def issue_and_verify(self, answer: str, request_id: str) -> Attestation:
        nonce = secrets.token_urlsafe(24)
        issued_at = time.time()
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        message = f"{request_id}\n{nonce}\n{issued_at:.6f}\n{digest}".encode("utf-8")
        signature = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        attestation = Attestation(
            code=f"MOC-{nonce}.{signature}", nonce=nonce,
            digest=digest, issued_at=issued_at,
        )
        if not self.verify(answer, request_id, attestation):
            raise RuntimeError("Mộc không thể xác minh tính toàn vẹn đầu ra")
        return attestation

    def verify(self, answer: str, request_id: str, attestation: Attestation) -> bool:
        now = time.time()
        if attestation.nonce in self._used_nonces:
            return False
        if now < attestation.issued_at or now - attestation.issued_at > self._ttl:
            return False
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        if not hmac.compare_digest(digest, attestation.digest):
            return False
        message = (
            f"{request_id}\n{attestation.nonce}\n"
            f"{attestation.issued_at:.6f}\n{digest}"
        ).encode("utf-8")
        expected = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        supplied = attestation.code.rsplit(".", 1)[-1]
        if not hmac.compare_digest(expected, supplied):
            return False
        self._used_nonces.add(attestation.nonce)
        return True
