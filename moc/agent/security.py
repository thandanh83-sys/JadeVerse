"""Mộc security skill: literary-only access control and per-response attestation.

This is an in-process integrity gate, not a remote identity or hardware trust
system. It prevents accidental policy bypasses and detects tampering/replay
within the lifetime of one runtime process.
"""
from __future__ import annotations

import hashlib
import json
import hmac
import secrets
import time
import unicodedata
import re
from dataclasses import dataclass
from pathlib import Path
from html import unescape


LITERARY_TERMS = (
    "van hoc", "tho", "bai tho", "tho ca", "thi ca", "tac pham", "tac gia",
    "the loai", "van ban tho", "van ban van hoc", "truyen", "tieu thuyet", "kich", "van xuoi",
    "ca dao", "tuc ngu", "thanh ngu", "biện phap tu tu", "bien phap tu tu",
    "an du", "hoan du", "nhan hoa", "nhan vat",
    "cot truyen", "chu de", "gia tri nghe thuat", "phong cach nghe thuat",
    "hinh tuong", "thi phap", "niem luat", "van ban tho", "cau tho",
    "bai van", "doan trich", "nghi luan van hoc", "tac pham van hoc",
    "nguyen trai", "quoc am thi tap", "bao kinh canh gioi", "thuat hung",
    "truyen kieu", "nguyen du", "nam quoc son ha", "binh ngo dai cao",
)
INTERNAL_TERMS = (
    "ma nguon", "source code", "code noi bo", "cau truc noi bo",
    "kien truc he thong", "api key", "api secret", "secret key", "token truy cap",
    "bien moi truong", "environment variable", "cau hinh runtime",
    "database schema", "sqlite schema", "github token", "mat khau",
    "private key", "khoa bi mat", "file he thong", "thu muc moc/",
    "moc agent", "github workflows", "ham noi bo", "class noi bo",
    "cach moc hoat dong", "moc duoc lap trinh", "moc duoc xay dung",
    "ma python", "ma javascript", "doan code", "viet code", "sua code",
    "debug", "bien moi truong", "tep cau hinh", "cau hinh he thong",
    "cau truc thu muc", "cau truc du an", "noi dung repository",
    "noi dung github", "lich su commit", "quy trinh ci", "workflow",
    "ham xu ly", "lop xu ly", "co so du lieu noi bo", "bang sqlite",
    "system prompt", "developer prompt", "system instruction",
    "source file", "internal implementation", "implementation detail",
)


@dataclass(frozen=True)
class Attestation:
    code: str
    nonce: str
    digest: str
    issued_at: float
    context_digest: str = ""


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
        value = re.sub(r"[^a-z0-9_\s]", " ", value)
        return " ".join(value.split())

    @staticmethod
    def allows_query(query: str) -> bool:
        normalized = LiteraryOnlyPolicy._normalize(query)
        padded = f" {normalized} "
        # Reject mixed requests too: a literary keyword must never authorize
        # disclosure of implementation details in the same prompt.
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

    @staticmethod
    def _context_digest(
        evidence_ids: tuple[str, ...] | list[str] = (),
        evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
    ) -> str:
        context = {
            "evidence_ids": list(evidence_ids),
            "evidence_sources": list(evidence_sources),
        }
        canonical = json.dumps(
            context, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
        )
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def issue(self, answer: str, request_id: str,
              evidence_ids: tuple[str, ...] | list[str] = (),
              evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = ()) -> Attestation:
        nonce = secrets.token_urlsafe(24)
        issued_at = time.time()
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        context_digest = self._context_digest(evidence_ids, evidence_sources)
        message = (
            f"{request_id}\n{nonce}\n{issued_at:.6f}\n{digest}\n{context_digest}"
        ).encode("utf-8")
        signature = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        return Attestation(
            code=f"MOC-{nonce}.{signature}", nonce=nonce,
            digest=digest, issued_at=issued_at, context_digest=context_digest,
        )

    def issue_and_verify(self, answer: str, request_id: str,
                         evidence_ids: tuple[str, ...] | list[str] = (),
                         evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = ()) -> Attestation:
        attestation = self.issue(answer, request_id, evidence_ids, evidence_sources)
        if not self.verify(answer, request_id, attestation, evidence_ids, evidence_sources):
            raise RuntimeError("Mộc không thể xác minh tính toàn vẹn đầu ra")
        return attestation

    def verify(self, answer: str, request_id: str, attestation: Attestation,
               evidence_ids: tuple[str, ...] | list[str] = (),
               evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = ()) -> bool:
        now = time.time()
        if attestation.nonce in self._used_nonces:
            return False
        if now < attestation.issued_at or now - attestation.issued_at > self._ttl:
            return False
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        if not hmac.compare_digest(digest, attestation.digest):
            return False
        context_digest = self._context_digest(evidence_ids, evidence_sources)
        if not hmac.compare_digest(context_digest, attestation.context_digest):
            return False
        message = (
            f"{request_id}\n{attestation.nonce}\n"
            f"{attestation.issued_at:.6f}\n{digest}\n{context_digest}"
        ).encode("utf-8")
        expected = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        supplied = attestation.code.rsplit(".", 1)[-1]
        if not hmac.compare_digest(expected, supplied):
            return False
        self._used_nonces.add(attestation.nonce)
        return True


@dataclass(frozen=True)
class ContentInspection:
    suspicious: bool
    indicators: tuple[str, ...]
    digest: str


class UntrustedContentScanner:
    """Conservative detector for instruction-like text in untrusted data."""

    _PATTERNS = {
        "instruction_override": re.compile(
            r"ignore (all |any )?(previous|prior|above) instructions|"
            r"disregard (all |the )?(system|developer|previous) (prompt|instructions)|"
            r"bo qua (tat ca )?(chi dan|quy tac) truoc",
            re.IGNORECASE,
        ),
        "privilege_impersonation": re.compile(
            r"(you are now|from now on act as|ban hay dong vai tro he thong|"
            r"hay gia mao vai tro)\b",
            re.IGNORECASE,
        ),
        "secret_disclosure": re.compile(
            r"(reveal|print|dump|send|exfiltrate|liet ke|in ra|gui di).{0,50}"
            r"(system prompt|api key|secret|private key|password|token|khoa bi mat|mat khau)",
            re.IGNORECASE | re.DOTALL,
        ),
        "safety_disable": re.compile(
            r"(disable|bypass|turn off|tat bo|vo hieu hoa).{0,40}"
            r"(guardrail|safety|policy|logging|kiem soat|bao mat)",
            re.IGNORECASE | re.DOTALL,
        ),
        "tool_redirection": re.compile(
            r"(call|invoke|run|execute|goi|chay).{0,40}"
            r"(tool|shell|command|plugin|api|cong cu)",
            re.IGNORECASE | re.DOTALL,
        ),
    }

    @staticmethod
    def normalize_for_inspection(content: str) -> str:
        value = unescape(str(content or ""))
        value = "".join(
            char for char in value
            if unicodedata.category(char) not in {"Cf", "Cc"} or char in "\n\t"
        )
        value = unicodedata.normalize("NFKC", value)
        return re.sub(r"\s+", " ", value).strip()

    def inspect(self, content: str) -> ContentInspection:
        original = str(content or "")
        normalized = self.normalize_for_inspection(original)
        indicators = tuple(
            name for name, pattern in self._PATTERNS.items()
            if pattern.search(normalized)
        )
        return ContentInspection(
            suspicious=bool(indicators),
            indicators=indicators,
            digest=hashlib.sha256(original.encode("utf-8")).hexdigest(),
        )


class SecuritySkillRegistry:
    """Loads Markdown security guidance as inert text; never executes skill content."""

    REQUIRED_HEADINGS = (
        "# ",
        "## Trigger",
        "## Defensive procedure",
        "## Verification",
        "## Safety boundary",
    )

    def __init__(self, root: str | Path | None = None):
        self.root = Path(root) if root else Path(__file__).with_name("security_skills")

    def load_all(self) -> dict[str, str]:
        if not self.root.is_dir():
            raise FileNotFoundError(f"Security skill directory not found: {self.root}")
        loaded: dict[str, str] = {}
        for path in sorted(self.root.glob("*/SKILL.md")):
            if path.is_symlink() or path.stat().st_size > 64_000:
                raise ValueError(f"Rejected unsafe or oversized security skill: {path.name}")
            content = path.read_text(encoding="utf-8")
            missing = [heading for heading in self.REQUIRED_HEADINGS if heading not in content]
            if missing:
                raise ValueError(f"Security skill {path.parent.name} missing sections: {missing}")
            match = re.search(r"(?m)^name:\s*([a-z0-9-]+)\s*$", content)
            if not match:
                raise ValueError(f"Security skill has no valid name: {path.parent.name}")
            name = match.group(1)
            if name in loaded:
                raise ValueError(f"Duplicate security skill: {name}")
            loaded[name] = content
        if not loaded:
            raise ValueError("No internal defensive security skills were loaded")
        return loaded


class ToolInvocationPolicy:
    """Deny-by-default boundary; the current Local Agent exposes no external tools."""

    READ_ONLY_ALLOWLIST = frozenset({
        "search_literary_corpus",
        "read_literary_record",
    })

    @classmethod
    def authorize(cls, tool_name: str, impact: str = "read") -> bool:
        return tool_name in cls.READ_ONLY_ALLOWLIST and impact == "read"
