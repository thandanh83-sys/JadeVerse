"""Mộc security skill: literary-only access control and per-response attestation.

This is an in-process integrity gate, not a remote identity or hardware trust
system. It prevents accidental policy bypasses and detects tampering/replay
within the lifetime of one runtime process.
"""
from __future__ import annotations

import hashlib
import math
import heapq
import os
import sqlite3
import json
import hmac
import secrets
import time
import threading
import unicodedata
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping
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
    request_id: str = ""

    def to_contract(self, ttl_seconds: int = 120) -> dict[str, Any]:
        return {
            "version": "moc.attestation.v1",
            "algorithm": "HMAC-SHA256",
            "request_id": self.request_id,
            "nonce": self.nonce,
            "issued_at": self.issued_at,
            "expires_at": self.issued_at + max(1, int(ttl_seconds)),
            "answer_sha256": self.digest,
            "context_sha256": self.context_digest,
            "signature": self.code.rsplit(".", 1)[-1],
        }


class LiteraryOnlyPolicy:
    """Deterministic input/output boundary for Mộc's public answer channel."""

    REFUSAL = (
        "Mộc chỉ hỗ trợ các yêu cầu thuộc lĩnh vực văn học; "
        "yêu cầu này nằm ngoài phạm vi trả lời của Mộc."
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
            r"(?i)\b(?:[a-z0-9_.-]+/){2,}[a-z0-9_.-]+\.(?:jsonl?|md|py|js|ya?ml)(?:#[a-z0-9_.-]+)?\b",
        )
        import re
        return not any(re.search(pattern, answer) for pattern in code_patterns)


def attestation_key_from_environment(environ: Mapping[str, str] | None = None) -> bytes | None:
    """Load an optional stable HMAC key from a secret-injected environment.

    The key is hex-encoded to make configuration unambiguous. An absent
    variable keeps the development-only ephemeral-key behavior; a present but
    malformed value fails closed. Never log or persist the returned bytes.
    """
    source = os.environ if environ is None else environ
    raw = source.get("MOC_ATTESTATION_KEY_HEX")
    if raw is None:
        return None
    value = raw.strip()
    if not value or len(value) % 2 or not re.fullmatch(r"[0-9a-fA-F]+", value):
        raise ValueError("MOC_ATTESTATION_KEY_HEX must be valid hexadecimal")
    key = bytes.fromhex(value)
    if len(key) < 32:
        raise ValueError("MOC_ATTESTATION_KEY_HEX must encode at least 32 bytes")
    return key


class OutputAttestor:
    """HMAC-SHA256 response integrity check with bounded one-use nonce memory."""

    def __init__(
        self,
        key: bytes | None = None,
        ttl_seconds: int = 120,
        nonce_db_path: str | Path | None = None,
    ):
        selected_key = secrets.token_bytes(32) if key is None else key
        if not isinstance(selected_key, bytes) or len(selected_key) < 32:
            raise ValueError("Attestation key must contain at least 32 bytes")
        if (
            not isinstance(ttl_seconds, int)
            or isinstance(ttl_seconds, bool)
            or ttl_seconds < 1
        ):
            raise ValueError("Attestation TTL must be a positive integer")
        self._key = selected_key
        self._ttl = ttl_seconds
        self._used_nonces: set[str] = set()
        self._used_nonce_expirations: list[tuple[float, str]] = []
        self._nonce_lock = threading.Lock()
        self._nonce_db_path = Path(nonce_db_path).expanduser() if nonce_db_path is not None else None
        if self._nonce_db_path is not None:
            if key is None:
                raise ValueError("Durable nonce storage requires an explicitly configured stable key")
            if str(self._nonce_db_path) == ":memory:":
                raise ValueError("Durable nonce storage requires a file-backed SQLite database")
            self._nonce_db_path.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(str(self._nonce_db_path), timeout=5) as db:
                db.execute("PRAGMA busy_timeout=5000")
                db.execute("""
                    CREATE TABLE IF NOT EXISTS moc_attestation_nonces (
                        nonce TEXT PRIMARY KEY,
                        expires_at REAL NOT NULL
                    )
                """)
                db.execute(
                    "CREATE INDEX IF NOT EXISTS idx_moc_attestation_nonce_expiry "
                    "ON moc_attestation_nonces(expires_at)"
                )

    def _prune_used_nonces(self, now: float) -> None:
        """Discard replay markers after their matching attestations expire."""
        while (
            self._used_nonce_expirations
            and self._used_nonce_expirations[0][0] < now
        ):
            _, nonce = heapq.heappop(self._used_nonce_expirations)
            self._used_nonces.discard(nonce)

    @staticmethod
    def _context_digest(
        evidence_ids: tuple[str, ...] | list[str] = (),
        evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
        claim_evidence_contract: dict[str, object] | None = None,
    ) -> str:
        context = {
            "evidence_ids": list(evidence_ids),
            "evidence_sources": list(evidence_sources),
        }
        if claim_evidence_contract is not None:
            context["claim_evidence_contract"] = claim_evidence_contract
        canonical = json.dumps(
            context, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
        )
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def issue(self, answer: str, request_id: str,
              evidence_ids: tuple[str, ...] | list[str] = (),
              evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
              claim_evidence_contract: dict[str, object] | None = None) -> Attestation:
        nonce = secrets.token_urlsafe(24)
        issued_at = time.time()
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        context_digest = self._context_digest(
            evidence_ids, evidence_sources, claim_evidence_contract
        )
        message = (
            f"{request_id}\n{nonce}\n{issued_at:.6f}\n{digest}\n{context_digest}"
        ).encode("utf-8")
        signature = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        return Attestation(
            code=f"MOC-{nonce}.{signature}", nonce=nonce,
            digest=digest, issued_at=issued_at, context_digest=context_digest,
            request_id=request_id,
        )

    def issue_and_verify(self, answer: str, request_id: str,
                         evidence_ids: tuple[str, ...] | list[str] = (),
                         evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
                         claim_evidence_contract: dict[str, object] | None = None) -> Attestation:
        attestation = self.issue(
            answer, request_id, evidence_ids, evidence_sources, claim_evidence_contract
        )
        if not self.verify(
            answer, request_id, attestation, evidence_ids, evidence_sources,
            claim_evidence_contract
        ):
            raise RuntimeError("Mộc không thể xác minh tính toàn vẹn đầu ra")
        return attestation

    def verify(self, answer: str, request_id: str, attestation: Attestation,
               evidence_ids: tuple[str, ...] | list[str] = (),
               evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
               claim_evidence_contract: dict[str, object] | None = None) -> bool:
        with self._nonce_lock:
            return self._verify_locked(
                answer, request_id, attestation, evidence_ids,
                evidence_sources, claim_evidence_contract,
            )

    def _verify_locked(
        self,
        answer: str,
        request_id: str,
        attestation: Attestation,
        evidence_ids: tuple[str, ...] | list[str] = (),
        evidence_sources: list[dict[str, object]] | tuple[dict[str, object], ...] = (),
        claim_evidence_contract: dict[str, object] | None = None,
    ) -> bool:
        if not isinstance(attestation, Attestation):
            return False
        if not isinstance(request_id, str) or not request_id:
            return False
        if attestation.request_id != request_id:
            return False
        if (
            not isinstance(attestation.nonce, str)
            or not attestation.nonce
            or not isinstance(attestation.code, str)
            or not isinstance(attestation.digest, str)
            or not isinstance(attestation.context_digest, str)
            or not isinstance(attestation.issued_at, (int, float))
            or isinstance(attestation.issued_at, bool)
            or not math.isfinite(float(attestation.issued_at))
        ):
            return False
        try:
            code_prefix, supplied = attestation.code.rsplit(".", 1)
        except ValueError:
            return False
        if code_prefix != f"MOC-{attestation.nonce}" or not supplied:
            return False
        now = time.time()
        if self._nonce_db_path is None:
            self._prune_used_nonces(now)
            if attestation.nonce in self._used_nonces:
                return False
        if now < attestation.issued_at or now - attestation.issued_at > self._ttl:
            return False
        digest = hashlib.sha256(answer.encode("utf-8")).hexdigest()
        if not hmac.compare_digest(digest, attestation.digest):
            return False
        context_digest = self._context_digest(
            evidence_ids, evidence_sources, claim_evidence_contract
        )
        if not hmac.compare_digest(context_digest, attestation.context_digest):
            return False
        message = (
            f"{request_id}\n{attestation.nonce}\n"
            f"{attestation.issued_at:.6f}\n{digest}\n{context_digest}"
        ).encode("utf-8")
        expected = hmac.new(self._key, message, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, supplied):
            return False
        if self._nonce_db_path is not None:
            try:
                with sqlite3.connect(str(self._nonce_db_path), timeout=5) as db:
                    db.execute("PRAGMA busy_timeout=5000")
                    db.execute("BEGIN IMMEDIATE")
                    db.execute(
                        "DELETE FROM moc_attestation_nonces WHERE expires_at <= ?",
                        (now,),
                    )
                    db.execute(
                        "INSERT INTO moc_attestation_nonces(nonce, expires_at) VALUES (?, ?)",
                        (attestation.nonce, attestation.issued_at + self._ttl),
                    )
                    db.commit()
            except sqlite3.IntegrityError:
                return False
            except sqlite3.Error:
                return False
        else:
            self._used_nonces.add(attestation.nonce)
            heapq.heappush(
                self._used_nonce_expirations,
                (attestation.issued_at + self._ttl, attestation.nonce),
            )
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
    """Mộc-owned dispatcher for deterministic defensive security capabilities.

    Markdown playbooks remain inert reference material. Runtime behavior is
    implemented here and delegates only to reviewed local controls.
    """

    REQUIRED_HEADINGS = (
        "# ",
        "## Trigger",
        "## Defensive procedure",
        "## Verification",
        "## Safety boundary",
    )
    MAX_TEXT_CHARS = 200_000
    _SECRET_PATH = re.compile(r"(?i)(^|/)(\.env(?:\..*)?|secrets?|credentials?|private[-_]?keys?)(/|$)")
    _PRIVATE_KEY = re.compile(
        r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----",
        re.DOTALL,
    )
    _SECRET_ASSIGNMENT = re.compile(
        r"(?i)(\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|"
        r"auth[_-]?token|password|passwd|secret[_-]?key)\b\s*[:=]\s*)"
        r"([\"']?)([^\s,;\"']+)([\"']?)"
    )
    _BEARER = re.compile(r"(?i)(authorization\s*:\s*bearer\s+)[A-Za-z0-9._~+/-]+=*")
    _TOKEN = re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b")

    def __init__(self, root: str | Path | None = None, attestor: OutputAttestor | None = None):
        self.root = Path(root) if root else Path(__file__).with_name("security_skills")
        self.attestor = attestor or OutputAttestor()
        self.scanner = UntrustedContentScanner()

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

    @staticmethod
    def list_capabilities() -> list[dict[str, str]]:
        return [
            {"id": "detecting-indirect-prompt-injection", "owner": "MocAI", "runtime": "native-python"},
            {"id": "securing-agent-tool-boundary", "owner": "MocAI", "runtime": "native-python"},
            {"id": "protecting-secrets-and-sensitive-data", "owner": "MocAI", "runtime": "native-python"},
            {"id": "hardening-ci-cd-supply-chain", "owner": "MocAI", "runtime": "native-python"},
            {"id": "verifying-output-and-audit-integrity", "owner": "MocAI", "runtime": "native-python"},
            {"id": "responding-to-security-incidents", "owner": "MocAI", "runtime": "native-python"},
        ]

    @classmethod
    def _bounded_text(cls, value: Any, field: str = "content") -> str:
        if not isinstance(value, str) or len(value) > cls.MAX_TEXT_CHARS:
            raise ValueError(f"{field} must be a string of at most {cls.MAX_TEXT_CHARS} characters")
        return value

    @classmethod
    def _redact_text(cls, content: str, path: str = "") -> tuple[str, int]:
        normalized_path = path.replace("\\", "/").strip()
        if cls._SECRET_PATH.search(normalized_path):
            return "[SENSITIVE FILE REDACTED]", 1
        redactions = 0
        content, count = cls._PRIVATE_KEY.subn("[REDACTED_PRIVATE_KEY]", content)
        redactions += count
        content, count = cls._SECRET_ASSIGNMENT.subn(r"\1[REDACTED]", content)
        redactions += count
        content, count = cls._BEARER.subn(r"\1[REDACTED]", content)
        redactions += count
        content, count = cls._TOKEN.subn("[REDACTED_SECRET]", content)
        redactions += count
        return content, redactions

    @classmethod
    def _audit_ci_cd(cls, content: str) -> list[dict[str, str]]:
        findings: list[dict[str, str]] = []
        if not re.search(r"(?m)^\s*permissions\s*:", content):
            findings.append({"id": "workflow-permissions-not-explicit", "severity": "review", "message": "Workflow chưa khai báo permissions rõ ràng."})
        if re.search(r"(?m)^\s*pull_request_target\s*:", content):
            findings.append({"id": "privileged-pull-request-trigger", "severity": "review", "message": "Cần rà soát ranh giới quyền của pull_request_target."})
        for match in re.finditer(r"(?m)^\s*(?:-\s*)?uses:\s*([^\s#]+)", content):
            reference = match.group(1)
            revision = reference.rsplit("@", 1)[-1] if "@" in reference else ""
            if not re.fullmatch(r"[0-9a-fA-F]{40}", revision):
                findings.append({"id": "action-not-pinned-to-commit", "severity": "review", "message": "Action chưa được ghim bằng commit SHA bất biến: " + reference})
        if re.search(r"(?m)^\s*(?:-\s*)?run\s*:\s*.*\$\{\{\s*github\.event\.", content):
            findings.append({"id": "untrusted-event-interpolation-in-run", "severity": "review", "message": "Cần kiểm tra dữ liệu event không tin cậy được nội suy trực tiếp vào shell."})
        return findings

    def run(self, skill_id: str, input: Mapping[str, Any] | None = None) -> dict[str, Any]:
        if not isinstance(skill_id, str) or not skill_id.strip():
            return {"ok": False, "status": "invalid-request", "code": "MOC_SECURITY_SKILL_ID_REQUIRED"}
        if input is None:
            input = {}
        if not isinstance(input, Mapping):
            return {"ok": False, "status": "invalid-request", "code": "MOC_SECURITY_SKILL_INPUT_INVALID"}
        key = skill_id.strip()

        if key == "detecting-indirect-prompt-injection":
            content = self._bounded_text(input.get("content"))
            result = self.scanner.inspect(content)
            return {"ok": True, "skill": key, "owner": "MocAI", "suspicious": result.suspicious,
                    "indicators": list(result.indicators), "sha256": result.digest,
                    "original_preserved": True, "content_quarantined": result.suspicious}

        if key == "securing-agent-tool-boundary":
            tool_name = input.get("tool_name")
            impact = input.get("impact", "read")
            if not isinstance(tool_name, str) or not isinstance(impact, str):
                return {"ok": False, "status": "invalid-request", "code": "MOC_SECURITY_TOOL_ARGUMENT_INVALID"}
            allowed = ToolInvocationPolicy.authorize(tool_name, impact)
            return {"ok": True, "skill": key, "owner": "MocAI", "authorized": allowed,
                    "decision": "allow" if allowed else "deny", "default": "deny"}

        if key == "protecting-secrets-and-sensitive-data":
            content = self._bounded_text(input.get("content"))
            path = input.get("path", "")
            if not isinstance(path, str):
                return {"ok": False, "status": "invalid-request", "code": "MOC_SECURITY_PATH_INVALID"}
            redacted, count = self._redact_text(content, path)
            return {"ok": True, "skill": key, "owner": "MocAI", "content": redacted,
                    "redaction_count": count, "raw_secret_values_returned": False}

        if key == "hardening-ci-cd-supply-chain":
            content = self._bounded_text(input.get("content"))
            findings = self._audit_ci_cd(content)
            return {"ok": True, "skill": key, "owner": "MocAI", "findings": findings,
                    "review_required": bool(findings), "scope": "static-text-review-only"}

        if key == "verifying-output-and-audit-integrity":
            action = input.get("action", "issue")
            answer = input.get("answer")
            request_id = input.get("request_id")
            if not isinstance(answer, str) or not isinstance(request_id, str) or not request_id.strip():
                return {"ok": False, "status": "invalid-request", "code": "MOC_ATTESTATION_INPUT_INVALID"}
            if not LiteraryOnlyPolicy.output_is_safe(answer):
                return {"ok": False, "status": "blocked", "code": "MOC_OUTPUT_POLICY_REJECTED"}
            evidence_ids = input.get("evidence_ids", [])
            evidence_sources = input.get("evidence_sources", [])
            if not isinstance(evidence_ids, (list, tuple)) or not isinstance(evidence_sources, (list, tuple)):
                return {"ok": False, "status": "invalid-request", "code": "MOC_ATTESTATION_EVIDENCE_INVALID"}
            if action == "issue":
                attestation = self.attestor.issue(answer, request_id, evidence_ids, evidence_sources)
                return {"ok": True, "skill": key, "owner": "MocAI", "status": "issued", "attestation": attestation}
            if action == "verify":
                attestation = input.get("attestation")
                valid = isinstance(attestation, Attestation) and self.attestor.verify(
                    answer, request_id, attestation, evidence_ids, evidence_sources
                )
                return {"ok": True, "skill": key, "owner": "MocAI", "status": "verified" if valid else "rejected", "valid": valid}
            return {"ok": False, "status": "invalid-request", "code": "MOC_ATTESTATION_ACTION_INVALID"}

        if key == "responding-to-security-incidents":
            facts = input.get("facts", [])
            unknowns = input.get("unknowns", [])
            if not isinstance(facts, list) or not isinstance(unknowns, list):
                return {"ok": False, "status": "invalid-request", "code": "MOC_INCIDENT_CONTEXT_INVALID"}
            if len(facts) > 100 or len(unknowns) > 100 or any(not isinstance(x, str) for x in facts + unknowns):
                return {"ok": False, "status": "invalid-request", "code": "MOC_INCIDENT_CONTEXT_INVALID"}
            return {
                "ok": True, "skill": key, "owner": "MocAI", "mode": "plan-only",
                "event": str(input.get("event", "unspecified"))[:200],
                "impact": str(input.get("impact", "unclassified"))[:100],
                "facts": list(facts), "unknowns": list(unknowns),
                "steps": [
                    "Ghi nhận thời điểm, thành phần, nguồn và hash liên quan.",
                    "Bảo toàn log và hiện vật gốc trong vùng được cấp quyền.",
                    "Phân biệt dữ kiện đã xác minh với giả thuyết và điểm chưa rõ.",
                    "Khoanh vùng tác động; chỉ chủ sở hữu được ủy quyền mới thực hiện containment.",
                    "Xác định phạm vi thời gian, tài khoản, dữ liệu, commit và artifact liên quan.",
                    "Khôi phục từ revision đã rà soát và xác minh.",
                    "Chạy regression, integrity và policy tests trước khi bật lại.",
                    "Ghi nguyên nhân gốc, rủi ro còn lại và hành động khắc phục.",
                ],
                "actions_executed": [],
                "requires_authorized_operator": True,
            }

        return {"ok": False, "status": "unavailable", "code": "MOC_SECURITY_SKILL_NOT_FOUND"}


class ToolInvocationPolicy:
    """Deny-by-default boundary for local read-only literary tools only."""

    READ_ONLY_ALLOWLIST = frozenset({
        "search_literary_corpus",
        "read_literary_record",
    })

    @classmethod
    def authorize(cls, tool_name: str, impact: str = "read") -> bool:
        return tool_name in cls.READ_ONLY_ALLOWLIST and impact == "read"
