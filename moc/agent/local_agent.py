"""A standalone, deterministic, model-free Mộc agent.

Standard-library only: local SQLite memory, bounded lexical retrieval,
rule-based planning, and one-shot evidence-based text composition.
No model weights, GPU, external API, or remote inference.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sqlite3
import subprocess
import unicodedata
from collections import Counter
from dataclasses import dataclass, asdict, field
from html import unescape
from pathlib import Path
from typing import Any

from .security import (
    LiteraryOnlyPolicy, OutputAttestor, SecuritySkillRegistry,
    ToolInvocationPolicy, UntrustedContentScanner,
    attestation_key_from_environment,
)
from .store import (
    completeness_status, compute_flags_static, normalize_text as store_normalize,
    sha256_record, simhash64, source_quality, verification_status,
)
from .reasoning import ReasoningTrace
from .tool_gateway import ToolGateway
from .evidence_validation import audit_claim_evidence_contract, audit_evidence_contract_v2, detect_source_conflicts
from .rights import classify_record_rights, permits_full_text_output, protected_source_text_leaks
from .input_contract import InputContractError, validate_input_contract
from .human_cognition import NaturalLanguageEngine
from .development import DevelopmentLedger
from .developmental_system import DevelopmentalSystem
from .language_development import VietnameseAlphabetTutor
from .vietnamese_writing import VietnameseWritingEngine
from .speech_development import SpeechDevelopmentEngine
from .education_knowledge_router import EducationKnowledgeRouter
from .repository_reflection import RepositoryReflectionEngine
from .system_graph import MocSystemGraph
from .cognitive_graph import MocCognitiveGraph
from .cognitive_reasoning import MocCognitiveReasoner
from .cognitive_orchestrator import CognitiveOrchestrator
from .body_system import MocBody


def normalize(text: str) -> str:
    value = str(text or "").lower().replace("đ", "d")
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", value)).strip()


def tokens(text: str) -> list[str]:
    ignored = {"va", "la", "cua", "cho", "trong", "mot", "nhung", "cac",
               "toi", "ban", "gi", "nao", "hay", "ve", "voi", "tu"}
    return [t for t in normalize(text).split() if len(t) > 1 and t not in ignored]


def _plain_text(value: Any) -> str:
    """Convert nested JSON text fields and HTML fragments into searchable text."""
    if value is None or isinstance(value, (bool, int, float)):
        return ""
    if isinstance(value, str):
        text = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", " ", value,
                      flags=re.IGNORECASE | re.DOTALL)
        text = re.sub(r"<[^>]+>", " ", text)
        return re.sub(r"\s+", " ", unescape(text)).strip()
    if isinstance(value, list):
        return "\n".join(part for item in value if (part := _plain_text(item)))
    if isinstance(value, dict):
        return "\n".join(
            f"{key}: {part}" for key, item in value.items()
            if not str(key).startswith("_") and (part := _plain_text(item))
        )
    return ""


def _pick(item: dict[str, Any], *keys: str) -> str:
    for key in keys:
        value = item.get(key)
        if isinstance(value, (str, int, float)) and str(value).strip():
            return str(value).strip()
    return ""


def _primary_author(value: Any) -> str:
    """Strip descriptive parentheses, but preserve authorship uncertainty."""
    text = str(value or "").split(";", 1)[0].strip()
    match = re.search(r"\(([^()]*)\)\s*$", text)
    if match:
        qualifier = match.group(1).casefold()
        uncertainty_markers = (
            "tác phẩm được gán", "gán cho", "quy thuộc", "tranh luận",
            "chưa xác định", "nghi vấn", "attributed", "disputed",
            "uncertain", "possibly", "traditional attribution",
        )
        if any(marker in qualifier for marker in uncertainty_markers):
            return text
    return re.sub(r"\s*\([^()]*\)\s*$", "", text).strip()


def _format_domain_computation(dispatch: dict[str, Any]) -> str:
    """Render only fields emitted by the deterministic domain solvers."""
    domain = str(dispatch.get("domain") or "")
    result = dispatch.get("result")
    result = result if isinstance(result, dict) else {}
    status = str(result.get("status") or "")

    if domain == "algebra":
        if status == "no_real_roots":
            return f"Phương trình không có nghiệm thực (biệt thức Δ = {result.get('discriminant')})."
        if status == "real_roots":
            roots = ", ".join(str(item.get("exact")) for item in result.get("roots", []))
            return f"Nghiệm thực chính xác: {roots}."
        if status == "real_roots_irrational":
            roots = ", ".join(f"{float(value):.8g}" for value in result.get("approx_roots", []))
            return f"Phương trình có nghiệm thực vô tỉ; giá trị gần đúng: {roots}. Δ = {result.get('discriminant')}."
    if domain == "calculus":
        if "derivative_coefficients_ascending" in result:
            values = ", ".join(result["derivative_coefficients_ascending"])
            return f"Đạo hàm đã tính được. Các hệ số theo lũy thừa tăng dần của x: {values}."
        if "antiderivative_coefficients_ascending" in result:
            values = ", ".join(result["antiderivative_coefficients_ascending"])
            return f"Nguyên hàm đã tính được. Các hệ số theo lũy thừa tăng dần của x: {values}; cộng hằng số C."
    if domain == "geometry":
        area = result.get("area")
        if isinstance(area, dict) and area.get("exact") is not None:
            return f"Diện tích chính xác: {area['exact']} đơn vị diện tích."
        if result.get("area_expression"):
            return f"Diện tích: {result['area_expression']} (biểu thức chính xác theo π)."
    if domain == "trigonometry":
        if result.get("exact") is not None:
            return f"{result.get('function')}({result.get('degrees')}°) = {result['exact']}."
    if domain == "physics":
        value = result.get("value")
        if isinstance(value, dict) and value.get("exact") is not None:
            return (f"Kết quả: {value['exact']} ({result.get('quantity')}). "
                    f"Công thức: {result.get('formula')}. Đơn vị phụ thuộc đơn vị đầu vào.")
    if domain == "chemistry":
        if status == "balanced":
            return f"Phương trình đã cân bằng: {result.get('equation')}."
        if status == "no_solution_in_search_bound":
            return "Chưa tìm được bộ hệ số trong giới hạn tìm kiếm hiện tại; Mộc không kết luận phương trình vô nghiệm."
    return ("Mộc nhận diện được dạng bài nhưng chưa có kết quả đủ điều kiện để kết luận. "
            f"Trạng thái bộ giải: {status or 'không xác định'}.")


def _record_kind(item: dict[str, Any]) -> str:
    explicit = _pick(
        item, "recordKind", "record_kind", "entityType", "entity_type",
        "_moc_record_kind",
    ).lower()
    if explicit in {"poetry_collection", "poem_collection", "collection", "tap_tho"}:
        return "poetry_collection"
    if explicit in {"poem", "poetry_work", "individual_poem", "tac_pham_tho"}:
        return "poem"
    if _pick(item, "collectionId", "collection_id") and _pick(item, "collectionTitle", "collection_title"):
        return "poem"
    return "literary_work"


def _moc_system_version() -> str | None:
    version_file = Path(__file__).resolve().parents[2] / "VERSION"
    try:
        value = version_file.read_text(encoding="utf-8").strip()
    except OSError:
        return None
    return value or None


def _record_body(item: dict[str, Any]) -> str:
    """Index every non-internal field, including nested metadata and text."""
    parts = []
    for key, raw in item.items():
        if str(key).startswith("_"):
            continue
        value = _plain_text(raw)
        if value:
            parts.append(f"{key}: {value}")
    return "\n".join(parts)

def _evidence_source_ref(record: dict[str, Any]) -> dict[str, Any]:
    """Build an auditable source reference without inventing missing provenance."""
    raw_value = record.get("raw_json")
    try:
        raw = json.loads(raw_value) if isinstance(raw_value, str) else {}
    except (TypeError, json.JSONDecodeError):
        raw = {}
    if not isinstance(raw, dict):
        raw = {}
    source_path = str(raw.get("_moc_source_path") or "").strip().replace("\\", "/")
    source_id = str(raw.get("_moc_source_id") or "").strip()
    repository_path = str(raw.get("_moc_repo_path") or "").strip().replace("\\", "/")
    record_id = str(record.get("id") or "")
    if source_path and source_id:
        identity_mode = str(raw.get("_moc_identity_mode") or "")
        composite_match = record_id == f"{source_path}#{source_id}"
        source_id_match = (
            identity_mode == "source_id_with_path" and record_id == source_id
        )
        identity_status = (
            "verified"
            if (composite_match or source_id_match)
            and repository_path == f"data/{source_path}"
            else "mismatch"
        )
    else:
        identity_status = "missing_provenance"
    body = str(record.get("body") or "")
    excerpt = body[:500]
    status_values = " ".join(str(raw.get(key) or "") for key in (
        "sourceStatus", "source_status", "recordStatus", "record_status",
        "externalTextStatus", "contentReferenceStatus", "content_reference_status",
        "textStatus", "text_status",
    )).strip().lower()
    if any(marker in status_values for marker in ("copyright_restricted", "copyright-restricted")):
        source_status = "restricted"
    elif any(marker in status_values for marker in ("catalog_reference_only", "catalog-reference-only")):
        source_status = "metadata_only"
    elif any(marker in status_values for marker in ("complete", "incomplete", "verified", "unverified", "transcribed")):
        source_status = "available"
    else:
        source_status = "unknown"
    content_status = (
        "original_text_verified" if bool(body.strip()) and identity_status == "verified" and str(
            raw.get("contentReferenceStatus") or raw.get("content_reference_status") or ""
        ).strip().lower() == "verified"
        else ("available_unverified" if body.strip() else ("excerpt_only" if raw.get("excerpt") else "missing"))
    )
    rights_note = str(raw.get("rightsNote") or raw.get("rights_note")
                      or raw.get("license") or record.get("rights_note") or "").strip()
    rights_status = classify_record_rights(record)
    content_reference_status = str(
        raw.get("contentReferenceStatus") or raw.get("content_reference_status") or "unknown"
    )
    return {
        "record_id": record_id,
        "source_id": source_id or None,
        "source_path": source_path or None,
        "repository_path": repository_path or None,
        "identity_status": identity_status,
        "extracted_body_sha256": hashlib.sha256(body.encode("utf-8")).hexdigest(),
        "extracted_body_chars": len(body),
        "source_excerpt": excerpt,
        "source_excerpt_start_char": 0,
        "source_excerpt_end_char": len(excerpt),
        "source_excerpt_sha256": hashlib.sha256(excerpt.encode("utf-8")).hexdigest(),
        "content_available": bool(body.strip()),
        "content_verified": bool(body.strip()) and identity_status == "verified"
            and content_reference_status.strip().lower() == "verified",
        "content_reference_status": content_reference_status,
        "source_store": "sqlite_knowledge",
        "canonical_id": record_id,
        "evidence_lane": "literary_evidence",
        "source_status": source_status,
        "content_status": content_status,
        "rights_status": rights_status,
        "rights_note": rights_note or None,
        "provenance": {
            "ingestion_mode": raw.get("_moc_ingestion_mode"),
            "identity_mode": raw.get("_moc_identity_mode"),
            "source_id": source_id or None,
            "source_path": source_path or None,
            "repository_path": repository_path or None,
        },
    }


@dataclass
class AgentResult:
    answer: str
    intent: str
    evidence_ids: list[str]
    source_urls: list[str]
    confidence: float
    turn_id: int | None = None
    mode: str = "native-rule-agent"
    verification_code: str = ""
    verified: bool = False
    reasoning_trace: dict[str, Any] = field(default_factory=dict)
    evidence_sources: list[dict[str, Any]] = field(default_factory=list)
    evidence_contract: dict[str, Any] = field(default_factory=lambda: {"version":"moc.evidence.v1","status":"empty","selectedIds":[],"items":[]})
    attestation_contract: dict[str, Any] = field(default_factory=dict)
    claim_evidence_contract: dict[str, Any] = field(default_factory=lambda: {
        "version": "moc.claim-evidence.v1",
        "status": "empty",
        "claims": [],
        "supported_count": 0,
        "derived_count": 0,
        "unmapped_count": 0,
    })
    evidence_assessment: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Return the full local audit record; do not use for public responses."""
        return asdict(self)

    def to_public_dict(self) -> dict[str, Any]:
        """Return a display-safe response without internal IDs, paths, or traces."""
        attestation = self.attestation_contract
        public_attestation = None
        if isinstance(attestation, dict) and attestation:
            public_attestation = {
                key: attestation[key]
                for key in ("version", "algorithm", "issued_at", "expires_at",
                            "answer_sha256", "signature")
                if key in attestation
            }
        return {
            "answer": self.answer,
            "intent": self.intent,
            "confidence": self.confidence,
            "verified": self.verified,
            "attestation": public_attestation,
            "sources": [
                url for url in self.source_urls
                if isinstance(url, str) and url.startswith("https://")
            ],
        }


class LocalStore:
    def __init__(self, db_path: str | Path, *, datahub_ablation: bool = False):
        self.path = Path(db_path).expanduser()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(self.path))
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.system_version = _moc_system_version()
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS knowledge (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT,
                poem_number TEXT, body TEXT, text_status TEXT, source_url TEXT,
                source_edition TEXT, rights_note TEXT, raw_json TEXT NOT NULL,
                record_kind TEXT NOT NULL DEFAULT 'literary_work'
            );
            CREATE TABLE IF NOT EXISTS turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT NOT NULL,
                answer TEXT NOT NULL, intent TEXT NOT NULL, evidence_ids TEXT NOT NULL,
                system_version TEXT,
                result_snapshot_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT, turn_id INTEGER,
                rating TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
                query_id TEXT, system_version TEXT, result_snapshot_sha256 TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS feedback_targets (
                turn_id INTEGER NOT NULL, record_id TEXT NOT NULL,
                rating TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
                query_id TEXT, system_version TEXT, result_snapshot_sha256 TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(turn_id, record_id)
            );
            CREATE INDEX IF NOT EXISTS idx_feedback_targets_record
                ON feedback_targets(record_id, rating);
            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY, value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS security_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL,
                source_ref TEXT NOT NULL, content_digest TEXT NOT NULL,
                decision TEXT NOT NULL, indicators TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS internal_files (
                path TEXT PRIMARY KEY, extension TEXT NOT NULL,
                content TEXT NOT NULL, content_sha256 TEXT NOT NULL,
                byte_size INTEGER NOT NULL, redactions INTEGER NOT NULL DEFAULT 0,
                indexed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS internal_repository_state (
                id INTEGER PRIMARY KEY CHECK(id=1),
                root_path TEXT NOT NULL,
                inventory_sha256 TEXT NOT NULL,
                file_count INTEGER NOT NULL,
                synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS literary_ingestion_files (
                root_path TEXT NOT NULL,
                relative_path TEXT NOT NULL,
                content_sha256 TEXT NOT NULL,
                byte_size INTEGER NOT NULL,
                record_ids_json TEXT NOT NULL DEFAULT '[]',
                record_count INTEGER NOT NULL DEFAULT 0,
                synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY(root_path, relative_path)
            );
        """)
        columns = {row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")}
        if "record_kind" not in columns:
            self.db.execute(
                "ALTER TABLE knowledge ADD COLUMN record_kind TEXT NOT NULL DEFAULT 'literary_work'"
            )
        self._init_v12_metadata_schema()
        self._ensure_feedback_provenance_schema()
        self._migrate_feedback_targets()
        self._refresh_all_feedback_flags()
        self.db.commit()
        from .retrieval import MocKnowledgeIndex
        self.index = MocKnowledgeIndex(self.db)
        self.index.rebuild_fts_index()
        self.index.rebuild_relations_from_corpus()
        from .unified_retrieval import UnifiedRetrieval
        self.unified_retrieval = UnifiedRetrieval(
            self.db, self.index,
            feedback_counts_provider=self._feedback_counts_snapshot,
            datahub_ablation=datahub_ablation,
        )
        self.last_reasoning_trace: dict[str, Any] = {}
        self.last_ranking_breakdown: dict[str, dict[str, float]] = {}
        self.last_top_ids: list[str] = []
        self.last_related_ids: list[str] = []
        self.last_evidence_budgets: dict[str, int] = {}

    def _init_v12_metadata_schema(self) -> None:
        """Migrate the existing knowledge table in place; never duplicate corpus data."""
        columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")
        }
        additions = {
            "id_norm": "TEXT NOT NULL DEFAULT ''",
            "title_norm": "TEXT NOT NULL DEFAULT ''",
            "aliases": "TEXT",
            "genre": "TEXT",
            "edition": "TEXT",
            "status": "TEXT NOT NULL DEFAULT 'unverified' CHECK(status IN ('verified','unverified','disputed'))",
            "completeness": "TEXT NOT NULL DEFAULT 'unknown' CHECK(completeness IN ('complete','incomplete','unknown'))",
            "source_quality": "REAL NOT NULL DEFAULT 0.7 CHECK(source_quality > 0 AND source_quality <= 1)",
            "updated_at": "TEXT",
            "sha256": "TEXT NOT NULL DEFAULT ''",
            "simhash64": "INTEGER NOT NULL DEFAULT 0",
            "flags_static": "INTEGER NOT NULL DEFAULT 0 CHECK(flags_static BETWEEN 0 AND 255)",
            "has_feedback": "INTEGER NOT NULL DEFAULT 0 CHECK(has_feedback IN (0,1))",
        }
        for name, definition in additions.items():
            if name not in columns:
                self.db.execute(
                    f"ALTER TABLE knowledge ADD COLUMN {name} {definition}"
                )

        def raw_object(raw_json: Any) -> dict[str, Any]:
            try:
                value = json.loads(raw_json or "{}") if isinstance(raw_json, str) else raw_json
            except (TypeError, ValueError, json.JSONDecodeError):
                return {}
            return value if isinstance(value, dict) else {}

        def sql_status(raw_json: Any) -> str:
            raw = raw_object(raw_json)
            values = [
                str(raw.get(key) or "").strip().lower()
                for key in ("verificationStatus", "referenceStatus", "recordStatus",
                            "authorshipStatus", "attributionStatus")
            ]
            if any("disputed" in value or "conflict" in value for value in values):
                return "disputed"
            if any(marker in value for value in values for marker in (
                "full_text_copied", "cross_checked", "transcribed_from_public_domain",
                "source_transcribed_wikisource",
            )):
                return "verified"
            return verification_status({
                "raw_json": json.dumps(raw, ensure_ascii=False)
            })

        def sql_completeness(raw_json: Any, text_status: Any) -> str:
            raw = raw_object(raw_json)
            content = raw.get("content")
            if (
                isinstance(content, list) and any(item is not None for item in content)
                or isinstance(content, str) and content.strip()
                or isinstance(content, dict) and _plain_text(content).strip()
            ):
                return "complete"
            excerpt = raw.get("excerpt")
            if isinstance(excerpt, dict) and isinstance(excerpt.get("lines"), list) and excerpt["lines"]:
                return "incomplete"
            external_status = " ".join(str(raw.get(key) or "") for key in (
                "externalTextStatus", "contentReferenceStatus", "textStatus"
            )).lower()
            if any(marker in external_status for marker in (
                "catalog_reference_only", "catalog-reference-only",
                "copyright_restricted", "copyright-restricted",
            )):
                return "unknown"
            return completeness_status({
                "raw_json": json.dumps(raw, ensure_ascii=False),
                "text_status": text_status or "",
            })

        def sql_quality(raw_json: Any) -> float:
            return source_quality({
                "raw_json": json.dumps(raw_object(raw_json), ensure_ascii=False),
            })

        def sql_aliases(raw_json: Any) -> str:
            raw = raw_object(raw_json)
            values = raw.get("aliases", raw.get("alias", []))
            if isinstance(values, str):
                values = values.split("|")
            if not isinstance(values, list):
                return ""
            return "|".join(
                str(value).strip() for value in values
                if isinstance(value, str) and str(value).strip()
            )

        def sql_genre(raw_json: Any) -> str:
            raw = raw_object(raw_json)
            values = raw.get("genreIds", raw.get("genre_ids", []))
            if isinstance(values, str):
                values = [values]
            if not isinstance(values, list):
                values = []
            if not values:
                values = [raw.get("genre") or raw.get("genreId") or raw.get("categoryId") or ""]
            return "|".join(str(value).strip() for value in values if value)

        def sql_edition(raw_json: Any) -> str:
            raw = raw_object(raw_json)
            return str(raw.get("edition") or raw.get("sourceEdition") or "")

        def sql_updated_at(raw_json: Any, column_value: Any = None) -> str | None:
            value = column_value
            if not value:
                raw = raw_object(raw_json)
                value = raw.get("updated_at") or raw.get("updatedAt")
            return str(value) if value not in (None, "") else None

        self.db.create_function("moc_norm", 1, store_normalize, deterministic=True)
        self.db.create_function("moc_sha256", 4, sha256_record, deterministic=True)
        self.db.create_function("moc_simhash64", 1, simhash64, deterministic=True)
        self.db.create_function("moc_status", 1, sql_status, deterministic=True)
        self.db.create_function("moc_completeness", 2, sql_completeness, deterministic=True)
        self.db.create_function("moc_quality", 1, sql_quality, deterministic=True)
        self.db.create_function("moc_aliases", 1, sql_aliases, deterministic=True)
        self.db.create_function("moc_genre", 1, sql_genre, deterministic=True)
        self.db.create_function("moc_edition", 1, sql_edition, deterministic=True)
        self.db.create_function("moc_updated_at", 2, sql_updated_at, deterministic=True)
        self.db.create_function(
            "moc_flags_static", 3, compute_flags_static, deterministic=True
        )

        self.db.executescript("""
            DROP TRIGGER IF EXISTS trg_knowledge_meta;
            DROP TRIGGER IF EXISTS trg_knowledge_flags;
            DROP TRIGGER IF EXISTS trg_knowledge_insert;

            CREATE INDEX IF NOT EXISTS idx_knowledge_status ON knowledge(status);
            CREATE INDEX IF NOT EXISTS idx_knowledge_completeness ON knowledge(completeness);
            CREATE INDEX IF NOT EXISTS idx_knowledge_updated_at ON knowledge(updated_at);
            CREATE INDEX IF NOT EXISTS idx_knowledge_id_norm ON knowledge(id_norm);
            CREATE INDEX IF NOT EXISTS idx_knowledge_title_norm ON knowledge(title_norm);

            CREATE TRIGGER IF NOT EXISTS trg_knowledge_meta
            AFTER UPDATE OF id,title,body,author,raw_json,text_status,updated_at ON knowledge
            BEGIN
                UPDATE knowledge SET
                    id_norm = moc_norm(NEW.id),
                    title_norm = moc_norm(NEW.title),
                    aliases = moc_aliases(NEW.raw_json),
                    genre = moc_genre(NEW.raw_json),
                    edition = moc_edition(NEW.raw_json),
                    status = moc_status(NEW.raw_json),
                    completeness = moc_completeness(NEW.raw_json,NEW.text_status),
                    source_quality = moc_quality(NEW.raw_json),
                    updated_at = moc_updated_at(NEW.raw_json,NEW.updated_at),
                    sha256 = moc_sha256(NEW.id,NEW.title,NEW.author,NEW.body),
                    simhash64 = moc_simhash64(NEW.title || ' ' || COALESCE(NEW.body,'')),
                    flags_static = moc_flags_static(
                        moc_status(NEW.raw_json),
                        moc_completeness(NEW.raw_json,NEW.text_status),
                        NEW.has_feedback
                    )
                WHERE rowid=NEW.rowid;
            END;

            CREATE TRIGGER IF NOT EXISTS trg_knowledge_flags
            AFTER UPDATE OF status,completeness,has_feedback ON knowledge
            BEGIN
                UPDATE knowledge SET flags_static =
                    moc_flags_static(NEW.status,NEW.completeness,NEW.has_feedback)
                WHERE rowid=NEW.rowid;
            END;

            CREATE TRIGGER IF NOT EXISTS trg_knowledge_insert
            AFTER INSERT ON knowledge
            BEGIN
                UPDATE knowledge SET
                    id_norm = moc_norm(NEW.id),
                    title_norm = moc_norm(NEW.title),
                    aliases = moc_aliases(NEW.raw_json),
                    genre = moc_genre(NEW.raw_json),
                    edition = moc_edition(NEW.raw_json),
                    status = moc_status(NEW.raw_json),
                    completeness = moc_completeness(NEW.raw_json,NEW.text_status),
                    source_quality = moc_quality(NEW.raw_json),
                    updated_at = moc_updated_at(NEW.raw_json,NEW.updated_at),
                    sha256 = moc_sha256(NEW.id,NEW.title,NEW.author,NEW.body),
                    simhash64 = moc_simhash64(NEW.title || ' ' || COALESCE(NEW.body,'')),
                    flags_static = moc_flags_static(
                        moc_status(NEW.raw_json),
                        moc_completeness(NEW.raw_json,NEW.text_status),
                        NEW.has_feedback
                    )
                WHERE rowid=NEW.rowid;
            END;
        """)

        # Backfill pre-v1.2 rows through the same SQL metadata trigger.
        self.db.execute("UPDATE knowledge SET id=id")
        self.db.commit()

    def _refresh_all_feedback_flags(self) -> None:
        self.db.execute("""
            UPDATE knowledge
            SET has_feedback = CASE WHEN EXISTS(
                SELECT 1 FROM feedback_targets ft
                WHERE ft.record_id=knowledge.id
            ) THEN 1 ELSE 0 END
        """)
        self.db.commit()

    def ingest_jsonl(
        self, path: str | Path, source_root: str | Path | None = None
    ) -> dict[str, int]:
        source = Path(path).expanduser()
        if not source.is_file():
            raise FileNotFoundError(f"Không tìm thấy corpus: {source}")
        relative_source_path = None
        if source_root is not None:
            root = Path(source_root).expanduser().resolve()
            try:
                relative_source_path = source.resolve().relative_to(root).as_posix()
            except ValueError as exc:
                raise ValueError("Corpus phải nằm bên trong source_root") from exc
            if (
                not relative_source_path
                or relative_source_path in {".", ".."}
                or any(part in {"", ".", ".."} for part in relative_source_path.split("/"))
            ):
                raise ValueError("Đường dẫn corpus tương đối không hợp lệ")
        count = 0
        seen: set[str] = set()
        with source.open("r", encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, 1):
                if not line.strip():
                    continue
                item = json.loads(line)
                item_id = str(item.get("id") or "").strip()
                title = str(item.get("title") or "").strip()
                if not item_id or not title:
                    raise ValueError(f"Thiếu id/title tại dòng {line_no}")
                if item_id in seen:
                    raise ValueError(f"ID trùng trong corpus: {item_id}")
                seen.add(item_id)
                body_value = item.get("text", [])
                body = "\n".join(str(x) for x in body_value) if isinstance(body_value, list) else str(body_value or "")
                record_kind = _record_kind(item)
                stored_item = dict(item)
                if relative_source_path:
                    stored_item.update({
                        "_moc_ingestion_mode": "jsonl",
                        "_moc_source_path": relative_source_path,
                        "_moc_repo_path": f"data/{relative_source_path}",
                        "_moc_source_id": item_id,
                        "_moc_identity_mode": "source_id_with_path",
                    })
                self.db.execute("""
                    INSERT INTO knowledge
                    (id,title,author,poem_number,body,text_status,source_url,source_edition,
                     rights_note,raw_json,record_kind)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(id) DO UPDATE SET
                      title=excluded.title, author=excluded.author,
                      poem_number=excluded.poem_number, body=excluded.body,
                      text_status=excluded.text_status, source_url=excluded.source_url,
                      source_edition=excluded.source_edition, rights_note=excluded.rights_note,
                      raw_json=excluded.raw_json, record_kind=excluded.record_kind
                """, (item_id, title, str(item.get("author") or ""),
                      str(item.get("number") or ""), body, str(item.get("textStatus") or ""),
                      str(item.get("sourceUrl") or ""), str(item.get("sourceEdition") or ""),
                      str(item.get("rightsNote") or ""), json.dumps(stored_item, ensure_ascii=False),
                      record_kind))
                collection_id = _pick(item, "collectionId", "collection_id")
                collection_title = _pick(item, "collectionTitle", "collection_title")
                if collection_id and collection_title:
                    collection_raw = {
                        "id": collection_id, "title": collection_title,
                        "recordKind": "poetry_collection",
                        "author": str(item.get("author") or ""),
                        "metadataOnly": True,
                        "relationshipSource": "explicit collectionId/collectionTitle in corpus",
                    }
                    if relative_source_path:
                        collection_raw.update({
                            "_moc_source_path": relative_source_path,
                            "_moc_repo_path": f"data/{relative_source_path}",
                            "_moc_source_id": str(collection_id),
                            "_moc_identity_mode": "source_id_with_path",
                        })
                    self.db.execute("""
                        INSERT OR IGNORE INTO knowledge
                        (id,title,author,poem_number,body,text_status,source_url,source_edition,
                         rights_note,raw_json,record_kind)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?)
                    """, (collection_id, collection_title, str(item.get("author") or ""),
                          "", "", "collection-metadata-only", "", "", "",
                          json.dumps(collection_raw, ensure_ascii=False), "poetry_collection"))
                count += 1
        self.db.commit()
        self.rebuild_retrieval_indexes()
        stored = self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0]
        return {"records_read": count, "unique_ids": len(seen), "records_in_store": stored}

    def ingest_directory(self, root: str | Path) -> dict[str, int]:
        """Synchronize supported source files by content hash; parse changed files only."""
        base = Path(root).expanduser().resolve()
        if not base.is_dir():
            raise FileNotFoundError(f"Không tìm thấy thư mục dữ liệu: {base}")
        root_path = str(base)
        files = sorted(path for path in base.rglob("*") if path.is_file())
        seen_paths: set[str] = set()
        records_read = 0
        files_read = 0
        empty_placeholders = 0
        files_skipped_unchanged = 0
        records_skipped_unchanged = 0
        files_removed = 0
        stale_records_removed = 0
        bytes_hashed = 0

        def cached_record_ids(value: str) -> list[str]:
            parsed = json.loads(value or "[]")
            if not isinstance(parsed, list) or any(not isinstance(item, str) for item in parsed):
                raise ValueError("ingestion manifest có record_ids_json không hợp lệ")
            return list(dict.fromkeys(parsed))

        def remove_owned_record(record_id: str, relative_path: str) -> int:
            row = self.db.execute(
                "SELECT raw_json FROM knowledge WHERE id=?", (record_id,)
            ).fetchone()
            if row is None:
                return 0
            try:
                raw = json.loads(row["raw_json"] or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                return 0
            if not isinstance(raw, dict) or raw.get("_moc_source_path") != relative_path:
                return 0
            owned_directory_record = raw.get("_moc_ingestion_mode") == "directory"
            owned_collection_record = raw.get("recordKind") == "poetry_collection"
            if not (owned_directory_record or owned_collection_record):
                return 0
            cursor = self.db.execute("DELETE FROM knowledge WHERE id=?", (record_id,))
            return max(0, int(cursor.rowcount or 0))

        def forget_cached_path(relative_path: str) -> None:
            nonlocal stale_records_removed
            cached = self.db.execute(
                """SELECT record_ids_json FROM literary_ingestion_files
                   WHERE root_path=? AND relative_path=?""",
                (root_path, relative_path),
            ).fetchone()
            if cached is None:
                return
            for record_id in cached_record_ids(cached["record_ids_json"]):
                stale_records_removed += remove_owned_record(record_id, relative_path)
            self.db.execute(
                """DELETE FROM literary_ingestion_files
                   WHERE root_path=? AND relative_path=?""",
                (root_path, relative_path),
            )

        # Older installations have no ingestion ledger yet. Reconstruct
        # ownership from the existing source metadata once so the first
        # manifest-backed sync can also remove records dropped from changed files.
        legacy_owned_ids_by_path: dict[str, list[str]] = {}
        for row in self.db.execute(
            """SELECT id,raw_json FROM knowledge
               WHERE raw_json LIKE '%_moc_source_path%'"""
        ):
            try:
                raw = json.loads(row["raw_json"] or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                continue
            if not isinstance(raw, dict):
                continue
            relative = raw.get("_moc_source_path")
            owned = (
                raw.get("_moc_ingestion_mode") == "directory"
                or raw.get("recordKind") == "poetry_collection"
            )
            if isinstance(relative, str) and relative and owned:
                legacy_owned_ids_by_path.setdefault(relative, []).append(str(row["id"]))

        # The manifest and all knowledge writes share one savepoint. A malformed
        # later file rolls back earlier updates and leaves the previous index usable.
        self.db.execute("SAVEPOINT moc_ingest_directory")
        try:
            for path in files:
                relative = path.relative_to(base).as_posix()
                seen_paths.add(relative)
                try:
                    repository_data_root = (
                        base.name == "data" and (base.parent / "VERSION").is_file()
                    )
                    if repository_data_root and (
                        relative.startswith(("ai/", "manifests/"))
                        or path.name.casefold() == "readme.md"
                    ):
                        # Prompts and generated manifests belong to the isolated
                        # repository index, not the literary evidence store.
                        forget_cached_path(relative)
                        files_read += 1
                        continue
                    if path.name == ".gitkeep" and path.stat().st_size == 0:
                        forget_cached_path(relative)
                        empty_placeholders += 1
                        continue
                    if path.suffix.lower() not in {".json", ".jsonl", ".js", ".md"}:
                        raise ValueError(
                            f"định dạng chưa được hỗ trợ: {path.suffix or '(không có phần mở rộng)'}"
                        )

                    raw_bytes = path.read_bytes()
                    bytes_hashed += len(raw_bytes)
                    content_sha256 = hashlib.sha256(raw_bytes).hexdigest()
                    cached = self.db.execute(
                        """SELECT content_sha256, byte_size, record_ids_json, record_count
                           FROM literary_ingestion_files
                           WHERE root_path=? AND relative_path=?""",
                        (root_path, relative),
                    ).fetchone()
                    if (
                        cached is not None
                        and cached["content_sha256"] == content_sha256
                        and int(cached["byte_size"]) == len(raw_bytes)
                    ):
                        prior_ids = cached_record_ids(cached["record_ids_json"])
                        present_ids: set[str] = set()
                        for offset in range(0, len(prior_ids), 400):
                            batch = prior_ids[offset:offset + 400]
                            if not batch:
                                continue
                            placeholders = ",".join("?" for _ in batch)
                            present_ids.update(
                                str(row["id"]) for row in self.db.execute(
                                    f"SELECT id FROM knowledge WHERE id IN ({placeholders})",
                                    batch,
                                )
                            )
                        # Re-ingest if the persistent knowledge table lost a source
                        # row even though the source file itself did not change.
                        if len(present_ids) == len(prior_ids):
                            files_skipped_unchanged += 1
                            records_skipped_unchanged += int(cached["record_count"])
                            continue

                    source_text = raw_bytes.decode("utf-8")
                    if path.suffix.lower() == ".jsonl":
                        items = []
                        for line_no, line in enumerate(source_text.splitlines(), 1):
                            if line.strip():
                                parsed = json.loads(line)
                                if not isinstance(parsed, dict):
                                    raise ValueError(
                                        f"{relative}:{line_no}: mỗi dòng phải là object JSON"
                                    )
                                items.append(parsed)
                    elif path.suffix.lower() == ".js":
                        source = re.sub(
                            r"^\s*//.*$", "", source_text, flags=re.MULTILINE
                        )
                        match = re.search(
                            r"const\s+record\s*=\s*(\{.*\})\s*;\s*export\s+default",
                            source, flags=re.DOTALL,
                        )
                        if not match:
                            raise ValueError(
                                f"{relative}: chỉ hỗ trợ hồ sơ JS tĩnh dạng const record = {...}"
                            )
                        parsed = json.loads(match.group(1))
                        items = [parsed]
                    elif path.suffix.lower() == ".md":
                        heading = re.search(
                            r"^#\s+(.+)$", source_text, flags=re.MULTILINE
                        )
                        items = [{
                            "id": relative,
                            "title": heading.group(1).strip() if heading else path.stem,
                            "content": source_text,
                            "contentType": "documentation",
                        }]
                    else:
                        parsed = json.loads(source_text)
                        if isinstance(parsed, list):
                            items = parsed
                        elif isinstance(parsed, dict) and isinstance(parsed.get("selectedPoems"), list):
                            # Keep the canonical collection separate from each
                            # independently indexed poem; do not import its
                            # flattened JSONL mirror as duplicate evidence.
                            collection_id = _pick(parsed, "id", "slug", "key")
                            collection_title = _pick(parsed, "title", "name", "label")
                            collection_item = dict(parsed)
                            collection_item.pop("selectedPoems", None)
                            collection_item["_moc_record_kind"] = "poetry_collection"
                            items = [collection_item]
                            for poem in parsed["selectedPoems"]:
                                if not isinstance(poem, dict):
                                    items.append(poem)
                                    continue
                                poem_item = dict(poem)
                                if collection_id and collection_title:
                                    poem_item.setdefault(
                                        "collectionId", f"{relative}#{collection_id}"
                                    )
                                    poem_item.setdefault("collectionTitle", collection_title)
                                poem_item["_moc_record_kind"] = "poem"
                                items.append(poem_item)
                        elif (
                            isinstance(parsed, dict)
                            and isinstance(parsed.get("groups"), (list, dict))
                            and not _pick(
                                parsed, "id", "slug", "key", "title", "name", "label", "term"
                            )
                        ):
                            # Generated catalogue indexes are represented by
                            # canonical records; keep the file in its source
                            # manifest but do not synthesize literary records.
                            items = []
                        elif isinstance(parsed, dict) and isinstance(parsed.get("records"), list):
                            items = parsed["records"]
                        else:
                            items = [parsed]

                    previous = self.db.execute(
                        """SELECT record_ids_json FROM literary_ingestion_files
                           WHERE root_path=? AND relative_path=?""",
                        (root_path, relative),
                    ).fetchone()
                    previous_ids = (
                        cached_record_ids(previous["record_ids_json"])
                        if previous is not None
                        else legacy_owned_ids_by_path.get(relative, [])
                    )
                    new_record_ids: set[str] = set()
                    file_records_read = 0

                    for index, item in enumerate(items, 1):
                        if not isinstance(item, dict):
                            raise ValueError(
                                f"{relative}: bản ghi {index} phải là object JSON, không được bỏ qua âm thầm"
                            )
                        source_id = _pick(item, "id", "slug", "key") or f"record-{index}"
                        title = _pick(item, "title", "name", "label", "term") or f"{path.stem} · {index}"
                        stable_id = f"{relative}#{source_id}"
                        body = _record_body(item)
                        author = _primary_author(_pick(item, "author", "authorName", "creator"))
                        source_refs = item.get("sourceReferences", [])
                        source_url = _pick(item, "sourceUrl", "url")
                        if not source_url and isinstance(source_refs, list):
                            source_url = next((
                                str(url) for url in source_refs
                                if isinstance(url, str) and url.startswith(("https://", "http://"))
                            ), "")
                        status = _pick(
                            item, "textStatus", "verificationStatus", "referenceStatus",
                            "contentReferenceStatus", "recordStatus"
                        )
                        stored = dict(item)
                        stored["_moc_ingestion_mode"] = "directory"
                        stored["_moc_source_path"] = relative
                        stored["_moc_repo_path"] = f"data/{relative}"
                        stored["_moc_source_id"] = source_id
                        stored["_moc_record_index"] = index
                        record_kind = _record_kind(item)
                        self.db.execute("""
                            INSERT INTO knowledge
                            (id,title,author,poem_number,body,text_status,source_url,source_edition,
                             rights_note,raw_json,record_kind)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?)
                            ON CONFLICT(id) DO UPDATE SET
                              title=excluded.title, author=excluded.author,
                              poem_number=excluded.poem_number, body=excluded.body,
                              text_status=excluded.text_status, source_url=excluded.source_url,
                              source_edition=excluded.source_edition, rights_note=excluded.rights_note,
                              raw_json=excluded.raw_json, record_kind=excluded.record_kind
                        """, (
                            stable_id, title, author, _pick(item, "number", "poemNumber"),
                            body, status, source_url, _pick(item, "edition", "sourceEdition"),
                            _pick(item, "rightsNote", "license"),
                            json.dumps(stored, ensure_ascii=False), record_kind,
                        ))
                        new_record_ids.add(stable_id)
                        collection_id = _pick(item, "collectionId", "collection_id")
                        collection_title = _pick(item, "collectionTitle", "collection_title")
                        if collection_id and collection_title:
                            collection_source_id = str(collection_id).rsplit("#", 1)[-1]
                            collection_raw = {
                                "id": collection_source_id,
                                "title": collection_title,
                                "recordKind": "poetry_collection",
                                "author": author,
                                "metadataOnly": True,
                                "relationshipSource": "explicit collectionId/collectionTitle in data record",
                                "_moc_ingestion_mode": "directory",
                                "_moc_source_path": relative,
                                "_moc_repo_path": f"data/{relative}",
                                "_moc_source_id": collection_source_id,
                            }
                            existing_collection = self.db.execute(
                                "SELECT raw_json FROM knowledge WHERE id=?",
                                (str(collection_id),),
                            ).fetchone()
                            collection_is_owned = existing_collection is None
                            if existing_collection is not None:
                                try:
                                    existing_raw = json.loads(existing_collection["raw_json"] or "{}")
                                except (TypeError, ValueError, json.JSONDecodeError):
                                    existing_raw = {}
                                collection_is_owned = (
                                    isinstance(existing_raw, dict)
                                    and existing_raw.get("_moc_source_path") == relative
                                    and (
                                        existing_raw.get("_moc_ingestion_mode") == "directory"
                                        or existing_raw.get("recordKind") == "poetry_collection"
                                    )
                                )
                            self.db.execute("""
                                INSERT OR IGNORE INTO knowledge
                                (id,title,author,poem_number,body,text_status,source_url,source_edition,
                                 rights_note,raw_json,record_kind)
                                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                            """, (
                                collection_id, collection_title, author, "", "",
                                "collection-metadata-only", "", "", "",
                                json.dumps(collection_raw, ensure_ascii=False),
                                "poetry_collection",
                            ))
                            if collection_is_owned:
                                new_record_ids.add(str(collection_id))
                        file_records_read += 1

                    # Remove records that were present in the previous version of
                    # this exact source file but are no longer present in the new one.
                    for stale_id in sorted(set(previous_ids) - new_record_ids):
                        stale_records_removed += remove_owned_record(stale_id, relative)

                    self.db.execute("""
                        INSERT INTO literary_ingestion_files
                        (root_path,relative_path,content_sha256,byte_size,record_ids_json,record_count)
                        VALUES (?,?,?,?,?,?)
                        ON CONFLICT(root_path,relative_path) DO UPDATE SET
                          content_sha256=excluded.content_sha256,
                          byte_size=excluded.byte_size,
                          record_ids_json=excluded.record_ids_json,
                          record_count=excluded.record_count,
                          synced_at=CURRENT_TIMESTAMP
                    """, (
                        root_path, relative, content_sha256, len(raw_bytes),
                        json.dumps(sorted(new_record_ids), ensure_ascii=False),
                        file_records_read,
                    ))
                    files_read += 1
                    records_read += file_records_read
                except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
                    raise ValueError(f"Lỗi đọc dữ liệu {relative}: {exc}") from exc

            # Reconcile source files removed from disk and drop only records
            # previously owned by those exact source paths.
            ledger_rows = self.db.execute(
                """SELECT relative_path,record_ids_json FROM literary_ingestion_files
                   WHERE root_path=?""",
                (root_path,),
            ).fetchall()
            for row in ledger_rows:
                relative = str(row["relative_path"])
                if relative in seen_paths:
                    continue
                for record_id in cached_record_ids(row["record_ids_json"]):
                    stale_records_removed += remove_owned_record(record_id, relative)
                self.db.execute(
                    """DELETE FROM literary_ingestion_files
                       WHERE root_path=? AND relative_path=?""",
                    (root_path, relative),
                )
                files_removed += 1

            self.db.execute("RELEASE SAVEPOINT moc_ingest_directory")
            self.db.commit()
        except Exception:
            try:
                self.db.execute("ROLLBACK TO SAVEPOINT moc_ingest_directory")
                self.db.execute("RELEASE SAVEPOINT moc_ingest_directory")
            except sqlite3.Error:
                self.db.rollback()
            raise

        # FTS triggers cover normal row changes. Rebuild the canonical v1.2
        # indexes only when source records changed, records were removed, or
        # the persisted FTS index is incomplete.
        retrieval_rebuilt = bool(records_read or stale_records_removed)
        if not retrieval_rebuilt and self.index.fts5_enabled:
            try:
                knowledge_count = int(
                    self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0]
                )
                fts_count = int(
                    self.db.execute("SELECT COUNT(*) FROM knowledge_fts").fetchone()[0]
                )
                retrieval_rebuilt = knowledge_count != fts_count
            except sqlite3.Error:
                retrieval_rebuilt = True
        if retrieval_rebuilt:
            self.rebuild_retrieval_indexes()

        stored_count = self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0]
        return {
            "files_read": files_read,
            "files_found": len(files),
            "empty_placeholders_skipped": empty_placeholders,
            "files_skipped_unchanged": files_skipped_unchanged,
            "records_skipped_unchanged": records_skipped_unchanged,
            "files_removed": files_removed,
            "stale_records_removed": stale_records_removed,
            "bytes_hashed": bytes_hashed,
            "records_read": records_read,
            "records_in_store": stored_count,
            "retrieval_rebuilt": retrieval_rebuilt,
        }

    def ingest_repository(self, root: str | Path = ".") -> dict[str, int]:
        """Index every Git-tracked repository file without silently skipping any.

        Text files are decoded as UTF-8; binary files retain metadata, SHA-256,
        and extractable printable strings. Secret-bearing files are represented
        by redacted markers only. This isolated index is never used for literary
        answers.
        """
        base = Path(root).expanduser().resolve()
        if not base.is_dir():
            raise FileNotFoundError(f"Không tìm thấy repository: {base}")

        # Git's tracked-file manifest defines the repository payload. In a
        # non-Git test fixture, recursively enumerate every file except .git.
        state = self.db.execute(
            "SELECT root_path FROM internal_repository_state WHERE id=1"
        ).fetchone()
        legacy_inventory = (
            state is None
            and self.db.execute("SELECT COUNT(*) FROM internal_files").fetchone()[0] > 0
        )
        if state and str(state["root_path"]) != str(base):
            raise ValueError(
                "Internal repository index is bound to a different root; "
                "use a separate SQLite database for each repository."
            )

        # A successful empty git ls-files result is a valid empty inventory.
        # Fall back to recursive discovery only outside Git or when Git fails.
        try:
            listing = subprocess.run(
                ["git", "-C", str(base), "ls-files", "-z"],
                check=True, capture_output=True,
            ).stdout
            paths = [base / item.decode("utf-8", "surrogateescape")
                     for item in listing.split(b"\0") if item]
        except (OSError, subprocess.CalledProcessError):
            paths = [p for p in base.rglob("*")
                     if p.is_file() and ".git" not in p.relative_to(base).parts]

        secret_name = re.compile(
            r"(^|/)(\.env(?:\..*)?|secrets?|credentials?|private[-_]?keys?|"
            r"id_rsa|id_ed25519)(/|$)|\.(pem|key|p12|pfx|keystore)$",
            re.IGNORECASE,
        )
        secret_assignment = re.compile(
            r"(?i)(\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|"
            r"refresh[_-]?token|auth[_-]?token|password|passwd|secret[_-]?key)"
            r"\b\s*[:=]\s*)([\"']?)([A-Za-z0-9_./+=:-]{8,})"
        )
        token_patterns = (
            re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"),
            re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"),
            re.compile(
                r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----",
                re.DOTALL,
            ),
        )

        indexed = redactions = binary_files = unreadable = 0
        stale_files_removed = 0
        self.db.execute("SAVEPOINT moc_ingest_repository")
        try:
            for path in sorted(paths, key=lambda p: p.as_posix()):
                relative = path.relative_to(base).as_posix()
                try:
                    if path.is_symlink():
                        raw = os.readlink(path).encode("utf-8", "surrogateescape")
                        link_target = os.readlink(path)
                        source_override = f"[SYMLINK] {relative} -> {link_target}"
                    elif path.is_dir():
                        # Git submodules are tree entries rather than ordinary
                        # files; index their gitlink commit instead of skipping.
                        entry = subprocess.run(
                            ["git", "-C", str(base), "ls-files", "-s", "--", relative],
                            check=False, capture_output=True, text=True,
                        ).stdout.strip()
                        raw = entry.encode("utf-8")
                        source_override = f"[GITLINK/SUBMODULE]\npath={relative}\n{entry}"
                    else:
                        raw = path.read_bytes()  # No size-based omission.
                        source_override = None
                    size = len(raw)
                    digest = hashlib.sha256(raw).hexdigest()
                    is_sensitive_path = bool(secret_name.search(relative))
                    is_binary = b"\x00" in raw
                    file_redactions = 0

                    if is_sensitive_path:
                        clean = (
                            f"[SENSITIVE FILE REDACTED]\n"
                            f"path={relative}\nbytes={size}\nsha256={digest}"
                        )
                        file_redactions = 1
                    elif source_override is not None:
                        clean = source_override
                    else:
                        try:
                            decoded = raw.decode("utf-8-sig")
                            # Binary formats without NUL bytes are still detected
                            # by decoding failure or known binary signatures below.
                            binary_signatures = (
                                b"PK\x03\x04", b"\x7fELF", b"MZ",
                                b"\x89PNG", b"\xff\xd8\xff", b"GIF8",
                                b"%PDF-", b"\x1f\x8b",
                            )
                            is_binary = is_binary or raw.startswith(binary_signatures)
                            source = decoded
                        except UnicodeError:
                            is_binary = True
                            source = ""

                        if is_binary:
                            binary_files += 1
                            # Preserve printable UTF-8/ASCII runs for semantic
                            # inspection while retaining the full-file digest.
                            runs = re.findall(rb"[\x20-\x7e]{4,}", raw)
                            printable = "\n".join(
                                run.decode("utf-8", "replace") for run in runs
                            )
                            source = (
                                f"[BINARY FILE: printable strings extracted]\n"
                                f"path={relative}\nbytes={size}\nsha256={digest}\n"
                                f"{printable}"
                            )

                        clean, count = secret_assignment.subn(r"\1[REDACTED]", source)
                        file_redactions += count
                        for pattern in token_patterns:
                            clean, count = pattern.subn("[REDACTED_SECRET]", clean)
                            file_redactions += count

                    redactions += file_redactions
                    content_digest = hashlib.sha256(clean.encode("utf-8")).hexdigest()
                    extension = path.suffix.lower() or (
                        "[special]" if path.name.lower() in {
                            "makefile", "dockerfile", "license", "readme"
                        } else "[no-extension]"
                    )
                    self.db.execute(
                        """INSERT INTO internal_files
                           (path,extension,content,content_sha256,byte_size,redactions)
                           VALUES(?,?,?,?,?,?)
                           ON CONFLICT(path) DO UPDATE SET
                             extension=excluded.extension, content=excluded.content,
                             content_sha256=excluded.content_sha256,
                             byte_size=excluded.byte_size, redactions=excluded.redactions,
                             indexed_at=CURRENT_TIMESTAMP""",
                        (relative, extension, clean, content_digest, size, file_redactions),
                    )
                    indexed += 1
                except OSError as exc:
                    unreadable += 1
                    marker = f"[READ ERROR: {type(exc).__name__}: {exc}] path={relative}"
                    marker_digest = hashlib.sha256(marker.encode("utf-8")).hexdigest()
                    self.db.execute(
                        """INSERT INTO internal_files
                           (path,extension,content,content_sha256,byte_size,redactions)
                           VALUES(?,?,?,?,?,?)
                           ON CONFLICT(path) DO UPDATE SET
                             extension=excluded.extension, content=excluded.content,
                             content_sha256=excluded.content_sha256,
                             byte_size=excluded.byte_size, redactions=excluded.redactions,
                             indexed_at=CURRENT_TIMESTAMP""",
                        (relative, path.suffix.lower(), marker, marker_digest, 0, 0),
                    )
                    indexed += 1

            # Replace the live internal-file inventory only after every current
            # path has been inspected. Historical reflection rows are retained.
            self.db.execute("""
                CREATE TEMP TABLE IF NOT EXISTS moc_current_internal_paths (
                    path TEXT PRIMARY KEY
                )
            """)
            self.db.execute("DELETE FROM moc_current_internal_paths")
            current_path_set = {
                path.relative_to(base).as_posix() for path in paths
            }
            # Existing indexes created before repository-root tracking have
            # unknown ownership. Preserve them on the migration pass; the next
            # successful sync can safely prune against the now-bound root.
            if legacy_inventory:
                current_path_set.update(
                    str(row["path"]) for row in self.db.execute(
                        "SELECT path FROM internal_files"
                    )
                )
            current_paths = sorted(current_path_set)
            self.db.executemany(
                "INSERT INTO moc_current_internal_paths(path) VALUES(?)",
                [(path,) for path in current_paths],
            )
            stale_files_removed = max(0, self.db.execute("""
                DELETE FROM internal_files
                WHERE NOT EXISTS (
                    SELECT 1 FROM moc_current_internal_paths current
                    WHERE current.path=internal_files.path
                )
            """).rowcount)

            inventory = hashlib.sha256()
            inventory_count = 0
            for row in self.db.execute(
                "SELECT path,content_sha256,byte_size FROM internal_files ORDER BY path"
            ):
                inventory.update(str(row["path"]).encode("utf-8", "replace"))
                inventory.update(b"\\0")
                inventory.update(str(row["content_sha256"]).encode("ascii", "replace"))
                inventory.update(b"\\0")
                inventory.update(str(int(row["byte_size"] or 0)).encode("ascii"))
                inventory.update(b"\\n")
                inventory_count += 1
            self.db.execute("""
                INSERT INTO internal_repository_state
                    (id,root_path,inventory_sha256,file_count,synced_at)
                VALUES (1,?,?,?,CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                    root_path=excluded.root_path,
                    inventory_sha256=excluded.inventory_sha256,
                    file_count=excluded.file_count,
                    synced_at=CURRENT_TIMESTAMP
            """, (str(base), inventory.hexdigest(), inventory_count))
            self.db.execute("RELEASE SAVEPOINT moc_ingest_repository")
            self.db.commit()
        except BaseException:
            self.db.execute("ROLLBACK TO SAVEPOINT moc_ingest_repository")
            self.db.execute("RELEASE SAVEPOINT moc_ingest_repository")
            raise
        return {
            "repository_files_found": len(paths),
            "internal_files_indexed": indexed,
            "text_and_binary_files_indexed": indexed,
            "binary_files": binary_files,
            "unreadable_files": unreadable,
            "files_skipped": 0,
            "secret_values_redacted": redactions,
            "internal_files_in_store": self.db.execute(
                "SELECT COUNT(*) FROM internal_files").fetchone()[0],
            "stale_files_removed": stale_files_removed,
            "legacy_inventory_adopted": legacy_inventory,
            "inventory_sha256": inventory.hexdigest(),
        }

    def rebuild_retrieval_indexes(self) -> dict[str, int]:
        fts_records = self.index.rebuild_fts_index()
        relation_edges = self.index.rebuild_relations_from_corpus()
        return {"fts_records": fts_records, "relation_edges": relation_edges}

    def _ensure_feedback_provenance_schema(self) -> None:
        additions = {
            "turns": {
                "system_version": "TEXT",
                "result_snapshot_json": "TEXT NOT NULL DEFAULT '{}'",
            },
            "feedback": {
                "query_id": "TEXT",
                "system_version": "TEXT",
                "result_snapshot_sha256": "TEXT",
            },
            "feedback_targets": {
                "query_id": "TEXT",
                "system_version": "TEXT",
                "result_snapshot_sha256": "TEXT",
            },
        }
        for table, columns in additions.items():
            existing = {
                row["name"] for row in self.db.execute(f"PRAGMA table_info({table})")
            }
            for name, definition in columns.items():
                if name not in existing:
                    self.db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")
        self.db.execute(
            "CREATE INDEX IF NOT EXISTS idx_feedback_query ON feedback(query_id,system_version)"
        )
        self.db.execute(
            "CREATE INDEX IF NOT EXISTS idx_feedback_targets_query ON feedback_targets(query_id,record_id)"
        )
        self.db.commit()

    def _migrate_feedback_targets(self) -> None:
        """Backfill per-record targets and provenance from the legacy audit log."""
        rows = self.db.execute(
            """SELECT f.turn_id,f.rating,f.note,f.created_at,
                      COALESCE(f.query_id,CAST(f.turn_id AS TEXT)) AS query_id,
                      COALESCE(f.system_version,t.system_version) AS system_version,
                      f.result_snapshot_sha256,t.evidence_ids,t.result_snapshot_json
               FROM feedback f JOIN turns t ON t.id=f.turn_id
               WHERE f.turn_id IS NOT NULL ORDER BY f.id"""
        ).fetchall()
        for row in rows:
            try:
                ids = json.loads(row["evidence_ids"] or "[]")
            except (TypeError, json.JSONDecodeError):
                continue
            if not isinstance(ids, list):
                continue
            snapshot_hash = row["result_snapshot_sha256"]
            snapshot_json = str(row["result_snapshot_json"] or "{}")
            if not snapshot_hash and snapshot_json != "{}":
                snapshot_hash = hashlib.sha256(snapshot_json.encode("utf-8")).hexdigest()
            self.db.execute(
                "UPDATE feedback SET query_id=?,system_version=?,result_snapshot_sha256=? WHERE turn_id=?",
                (row["query_id"], row["system_version"], snapshot_hash, row["turn_id"]),
            )
            for record_id in dict.fromkeys(str(value) for value in ids if value):
                self.db.execute(
                    """INSERT INTO feedback_targets(
                           turn_id,record_id,rating,note,created_at,
                           query_id,system_version,result_snapshot_sha256
                       ) VALUES(?,?,?,?,?,?,?,?)
                       ON CONFLICT(turn_id,record_id) DO UPDATE SET
                         rating=excluded.rating,
                         note=excluded.note,
                         created_at=excluded.created_at,
                         query_id=excluded.query_id,
                         system_version=excluded.system_version,
                         result_snapshot_sha256=excluded.result_snapshot_sha256""",
                    (
                        row["turn_id"], record_id, row["rating"], row["note"],
                        row["created_at"], row["query_id"], row["system_version"],
                        snapshot_hash,
                    ),
                )

    def _feedback_counts_snapshot(self) -> dict[str, tuple[int, int]]:
        """Load all per-record feedback in one deterministic aggregate query."""
        rows = self.db.execute("""
            SELECT record_id,
                   SUM(CASE WHEN rating='good' THEN 1 ELSE 0 END) AS good_count,
                   SUM(CASE WHEN rating='bad' THEN 1 ELSE 0 END) AS bad_count
            FROM feedback_targets
            WHERE rating IN ('good','bad')
            GROUP BY record_id
            ORDER BY record_id
        """).fetchall()
        return {
            str(row["record_id"]): (
                int(row["good_count"] or 0), int(row["bad_count"] or 0)
            )
            for row in rows
        }

    def _feedback_counts(self, record_id: str) -> tuple[int, int]:
        rows = self.db.execute(
            """SELECT rating,COUNT(*) AS total FROM feedback_targets
               WHERE record_id=? AND rating IN ('good','bad') GROUP BY rating""",
            (record_id,),
        ).fetchall()
        counts = {row["rating"]: int(row["total"]) for row in rows}
        return counts.get("good", 0), counts.get("bad", 0)

    def get_preference(self, key: str, default: str = "") -> str:
        row = self.db.execute("SELECT value FROM preferences WHERE key=?", (key,)).fetchone()
        return str(row["value"]) if row else default

    def hybrid_search(self, query: str, limit: int = 8):
        from datetime import datetime, timezone
        from .retrieval import GraphHit, RetrievalHit

        # Load feedback with one deterministic GROUP BY query. Missing records
        # are treated as (0, 0) by run_pipeline, so this is score-equivalent to
        # the previous per-record reads without issuing N+1 SQLite queries.
        feedback_counts = self._feedback_counts_snapshot()
        pipeline = self.index.run_pipeline(
            query, feedback_counts=feedback_counts, now=datetime.now(timezone.utc)
        )
        breakdowns = pipeline["breakdowns"]
        ordered_ids = pipeline["top_ids"] + pipeline["related_ids"]
        self.last_top_ids = list(pipeline["top_ids"])
        self.last_related_ids = list(pipeline["related_ids"])
        self.last_evidence_budgets = dict(pipeline["budgets"])
        self.last_ranking_breakdown = {
            record_id: breakdowns[record_id]
            for record_id in ordered_ids if record_id in breakdowns
        }
        score_data = pipeline["score_data"]
        self.last_fuzzy_suggestions = [
            (record_id, score)
            for record_id, score in sorted(
                score_data["lev_scores"].items(),
                key=lambda item: (-item[1], item[0])
            )
            if score > 0.0
        ]
        graph_by_id = {
            hit.record_id: hit for hit in pipeline["graph_hits"]
        }
        primary = [
            RetrievalHit(
                record_id, breakdowns[record_id]["total"], "ranked"
            )
            for record_id in self.last_top_ids[:max(0, min(limit, self.index.MAX_PRIMARY_RECORDS))]
        ]
        related = [
            graph_by_id.get(record_id, GraphHit(
                record_id=record_id, title=record_id, hop=0, score=0.0
            ))
            for record_id in self.last_related_ids
        ]
        trace = ReasoningTrace.create(
            query, "retrieval", self.last_top_ids, pipeline["graph_hits"],
            self.last_ranking_breakdown,
        )
        self.last_reasoning_trace = trace.to_dict()
        self.last_reasoning_trace.update({
            "seeds": pipeline["seeds"],
            "graph_hops": pipeline["hops"],
            "candidate_count": len(pipeline["candidate_ids"]),
            "top_ids": self.last_top_ids,
            "related_ids": self.last_related_ids,
            "evidence_budgets": self.last_evidence_budgets,
            "empty_graph_message": (
                self.index.graph_no_path_message()
                if not pipeline["graph_hits"] else ""
            ),
        })
        return primary, related

    def search(self, query: str, limit: int = 8) -> list[sqlite3.Row]:
        self.hybrid_search(query, limit)
        ids = self.last_top_ids[:max(0, min(limit, self.index.MAX_PRIMARY_RECORDS))]
        if not ids:
            return []
        placeholders = ",".join("?" for _ in ids)
        rows = self.db.execute(
            f"SELECT * FROM knowledge WHERE id IN ({placeholders})", ids
        ).fetchall()
        by_id = {row["id"]: row for row in rows}
        return [by_id[record_id] for record_id in ids if record_id in by_id]

    def has_exact_literary_match(self, query: str) -> bool:
        """Allow a title/ID-only question only when it names a catalogue record exactly."""
        raw = str(query or "").strip()
        normalized = normalize(raw)
        if not raw or not normalized:
            return False
        for row in self.db.execute("SELECT id,title,raw_json FROM knowledge"):
            if raw.casefold() in {str(row["id"] or "").casefold(), str(row["title"] or "").casefold()}:
                return True
            if normalized in {normalize(str(row["id"] or "")), normalize(str(row["title"] or ""))}:
                return True
            try:
                metadata = json.loads(row["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                metadata = {}
            if isinstance(metadata, dict):
                for key in ("aliases", "alias", "slug", "key"):
                    values = metadata.get(key, [])
                    values = values if isinstance(values, list) else [values]
                    if any(normalize(str(value)) == normalized for value in values if value):
                        return True
        return False

    def unified_search(self, query: str) -> dict[str, Any]:
        """Return one ranked result stream with typed, backward-compatible projections."""
        return self.unified_retrieval.retrieve(query)

    def remember_turn(self, query: str, result: AgentResult) -> int:
        snapshot = {
            "query_sha256": hashlib.sha256(query.encode("utf-8")).hexdigest(),
            "answer_sha256": hashlib.sha256(result.answer.encode("utf-8")).hexdigest(),
            "evidence_ids": list(result.evidence_ids),
            "evidence_sources": list(result.evidence_sources),
            "evidence_contract": result.evidence_contract,
            "claim_evidence_contract": result.claim_evidence_contract,
            "intent": result.intent,
            "system_version": self.system_version,
        }
        snapshot_json = json.dumps(
            snapshot, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        )
        cursor = self.db.execute(
            """INSERT INTO turns(
                   query,answer,intent,evidence_ids,system_version,result_snapshot_json
               ) VALUES(?,?,?,?,?,?)""",
            (
                query,
                result.answer,
                result.intent,
                json.dumps(result.evidence_ids, ensure_ascii=False),
                self.system_version,
                snapshot_json,
            ),
        )
        self.db.commit()
        return int(cursor.lastrowid)

    def recent_turns(self, limit: int = 5) -> list[dict[str, Any]]:
        """Return minimal episodic context; never reuse old answers as facts."""
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            return []
        rows = self.db.execute(
            "SELECT id,query,intent,evidence_ids,created_at FROM turns ORDER BY id DESC LIMIT ?",
            (min(limit, 10),),
        ).fetchall()
        output = []
        for row in rows:
            try:
                evidence_ids = json.loads(row["evidence_ids"] or "[]")
            except (TypeError, json.JSONDecodeError):
                evidence_ids = []
            output.append({
                "turn_id": int(row["id"]),
                "query_sha256": hashlib.sha256(str(row["query"] or "").encode("utf-8")).hexdigest(),
                "intent": str(row["intent"] or ""),
                "evidence_ids": [x for x in evidence_ids if isinstance(x, str) and x][:8]
                    if isinstance(evidence_ids, list) else [],
                "created_at": str(row["created_at"] or ""),
            })
        return output

    def record_security_event(self, event_type: str, source_ref: str,
                              content_digest: str, decision: str,
                              indicators: str = "") -> None:
        self.db.execute(
            "INSERT INTO security_events(event_type,source_ref,content_digest,decision,indicators) VALUES(?,?,?,?,?)",
            (event_type[:80], source_ref[:500], content_digest[:64],
             decision[:40], indicators[:500]),
        )
        self.db.commit()

    def has_directory_ingestion(self) -> bool:
        for row in self.db.execute("SELECT raw_json FROM knowledge"):
            try:
                item = json.loads(row["raw_json"])
            except (TypeError, json.JSONDecodeError):
                continue
            if isinstance(item, dict) and item.get("_moc_ingestion_mode") == "directory":
                return True
        return False

    def latest_context_entities(self, limit: int = 5) -> list[dict[str, str]]:
        """Resolve only exact evidence IDs from the immediately preceding turn."""
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            return []
        turn = self.db.execute(
            "SELECT evidence_ids FROM turns ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if not turn:
            return []
        try:
            evidence_ids = json.loads(turn["evidence_ids"] or "[]")
        except (TypeError, json.JSONDecodeError):
            return []
        if not isinstance(evidence_ids, list):
            return []

        entities: list[dict[str, str]] = []
        seen: set[tuple[str, str]] = set()
        for evidence_id in evidence_ids:
            if not isinstance(evidence_id, str) or not evidence_id:
                continue
            row = self.db.execute(
                "SELECT id,title,raw_json FROM knowledge WHERE id=?",
                (evidence_id,),
            ).fetchone()
            if not row:
                continue
            try:
                raw = json.loads(row["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                raw = {}
            if not isinstance(raw, dict):
                raw = {}
            source_path = str(
                raw.get("_moc_source_path") or raw.get("_moc_repo_path") or ""
            ).replace("\\", "/").casefold()
            canonical_id = str(row["id"])
            title = str(row["title"] or "").strip()
            if not title:
                continue

            if "/tac-gia/" in f"/{source_path}" or canonical_id.rsplit("#", 1)[-1].startswith("tac-gia-"):
                entity_type = "author"
                for prefix in ("Chân Dung Tác Giả:", "Chan Dung Tac Gia:"):
                    if normalize(title).startswith(normalize(prefix)):
                        title = title[len(prefix):].strip()
                        break
            elif "/nhan-vat/" in f"/{source_path}":
                entity_type = "character"
            else:
                entity_type = "work"
            key = (entity_type, normalize(title))
            if key in seen:
                continue
            seen.add(key)
            entities.append({"id": canonical_id, "name": title, "type": entity_type})
            if len(entities) >= limit:
                break
        return entities

    def latest_turn_id(self) -> int | None:
        row = self.db.execute("SELECT id FROM turns ORDER BY id DESC LIMIT 1").fetchone()
        return int(row["id"]) if row else None

    def reset_feedback(self, since: str | None = None) -> int:
        """Rollback audit log, then restore the latest retained target for each turn."""
        if since:
            cursor = self.db.execute(
                "DELETE FROM feedback WHERE created_at >= ?", (since,)
            )
        else:
            cursor = self.db.execute("DELETE FROM feedback")
        self.db.execute("DELETE FROM feedback_targets")
        self._migrate_feedback_targets()
        self._refresh_all_feedback_flags()
        self.db.commit()
        return int(cursor.rowcount)

    def add_feedback(self, turn_id: int | None, rating: str, note: str = "") -> None:
        if rating not in {"good", "bad", "neutral"}:
            raise ValueError("rating phải là good, bad hoặc neutral")
        if turn_id is None:
            raise ValueError("feedback phải gắn với một lượt truy vấn")
        evidence_ids: list[str] = []
        query_id: str | None = None
        system_version: str | None = None
        snapshot_hash: str | None = None
        if turn_id is not None:
            turn = self.db.execute(
                """SELECT evidence_ids,system_version,result_snapshot_json
                   FROM turns WHERE id=?""",
                (turn_id,),
            ).fetchone()
            if not turn:
                raise ValueError(f"Không tìm thấy lượt hội thoại: {turn_id}")
            query_id = str(turn_id)
            system_version = str(turn["system_version"]) if turn["system_version"] else None
            try:
                parsed = json.loads(turn["evidence_ids"] or "[]")
                evidence_ids = list(dict.fromkeys(
                    str(value) for value in parsed if value
                )) if isinstance(parsed, list) else []
            except (TypeError, json.JSONDecodeError):
                evidence_ids = []
            snapshot_json = str(turn["result_snapshot_json"] or "{}")
            if snapshot_json != "{}":
                snapshot_hash = hashlib.sha256(snapshot_json.encode("utf-8")).hexdigest()
        self.db.execute(
            """INSERT INTO feedback(
                   turn_id,rating,note,query_id,system_version,result_snapshot_sha256
               ) VALUES(?,?,?,?,?,?)""",
            (turn_id, rating, note[:1000], query_id, system_version, snapshot_hash),
        )
        if turn_id is not None:
            for record_id in evidence_ids:
                self.db.execute(
                    """INSERT INTO feedback_targets(
                           turn_id,record_id,rating,note,query_id,system_version,result_snapshot_sha256
                       ) VALUES(?,?,?,?,?,?,?)
                       ON CONFLICT(turn_id,record_id) DO UPDATE SET
                         rating=excluded.rating,
                         note=excluded.note,
                         created_at=CURRENT_TIMESTAMP,
                         query_id=excluded.query_id,
                         system_version=excluded.system_version,
                         result_snapshot_sha256=excluded.result_snapshot_sha256""",
                    (
                        turn_id, record_id, rating, note[:1000], query_id,
                        system_version, snapshot_hash,
                    ),
                )
        for record_id in evidence_ids:
            self.db.execute(
                """UPDATE knowledge SET has_feedback=CASE WHEN EXISTS(
                       SELECT 1 FROM feedback_targets WHERE record_id=?
                   ) THEN 1 ELSE 0 END WHERE id=?""",
                (record_id,record_id),
            )
        self.db.commit()

    def set_preference(self, key: str, value: str) -> None:
        self.db.execute("""INSERT INTO preferences(key,value) VALUES(?,?)
            ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP""",
            (key[:100], value[:1000]))
        self.db.commit()

    def feedback_audit_report(self) -> dict[str, Any]:
        """Return aggregate feedback health without exposing user notes."""
        rating_rows = self.db.execute(
            "SELECT rating,COUNT(*) AS total FROM feedback GROUP BY rating ORDER BY rating"
        ).fetchall()
        target_rows = self.db.execute(
            "SELECT rating,COUNT(*) AS total FROM feedback_targets GROUP BY rating ORDER BY rating"
        ).fetchall()
        orphan_targets = int(self.db.execute(
            """SELECT COUNT(*) FROM feedback_targets ft
               LEFT JOIN knowledge k ON k.id=ft.record_id
               WHERE k.id IS NULL"""
        ).fetchone()[0])
        missing_query_ids = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback WHERE query_id IS NULL OR query_id=''"
        ).fetchone()[0])
        missing_system_versions = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback WHERE system_version IS NULL OR system_version=''"
        ).fetchone()[0])
        missing_result_snapshots = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback WHERE result_snapshot_sha256 IS NULL OR result_snapshot_sha256=''"
        ).fetchone()[0])
        missing_target_query_ids = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback_targets WHERE query_id IS NULL OR query_id=''"
        ).fetchone()[0])
        missing_target_versions = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback_targets WHERE system_version IS NULL OR system_version=''"
        ).fetchone()[0])
        missing_target_snapshots = int(self.db.execute(
            "SELECT COUNT(*) FROM feedback_targets WHERE result_snapshot_sha256 IS NULL OR result_snapshot_sha256=''"
        ).fetchone()[0])
        return {
            "audit_entries": int(self.db.execute(
                "SELECT COUNT(*) FROM feedback"
            ).fetchone()[0]),
            "record_targets": int(self.db.execute(
                "SELECT COUNT(*) FROM feedback_targets"
            ).fetchone()[0]),
            "distinct_target_records": int(self.db.execute(
                "SELECT COUNT(DISTINCT record_id) FROM feedback_targets"
            ).fetchone()[0]),
            "orphan_targets": orphan_targets,
            "missing_query_ids": missing_query_ids,
            "missing_system_versions": missing_system_versions,
            "missing_result_snapshots": missing_result_snapshots,
            "missing_target_query_ids": missing_target_query_ids,
            "missing_target_system_versions": missing_target_versions,
            "missing_target_result_snapshots": missing_target_snapshots,
            "audit_by_rating": {str(row["rating"]): int(row["total"]) for row in rating_rows},
            "targets_by_rating": {str(row["rating"]): int(row["total"]) for row in target_rows},
            "ranking_feedback_counts": {
                record_id: {"good": counts[0], "bad": counts[1]}
                for record_id, counts in self._feedback_counts_snapshot().items()
            },
            "ok": (
                orphan_targets == 0
                and missing_query_ids == 0
                and missing_system_versions == 0
                and missing_result_snapshots == 0
                and missing_target_query_ids == 0
                and missing_target_versions == 0
                and missing_target_snapshots == 0
            ),
        }

    def source_conflict_audit_report(self) -> dict[str, Any]:
        """Audit source-attribution disagreements across the full literary store.

        Only explicit canonical work IDs are used to associate independent
        source records. Unlinked records remain separate; this audit does not
        select an authoritative author or alter any graph/evidence status.
        """
        from .evidence_validation import detect_source_conflicts

        rows = self.db.execute(
            "SELECT id,title,author,body,raw_json FROM knowledge ORDER BY id"
        ).fetchall()
        report = detect_source_conflicts([dict(row) for row in rows])
        report["scope"] = "full_literary_knowledge_store"
        report["policy"] = "read_only_detect_only_never_select_a_winner"
        return report

    def stats(self) -> dict[str, int]:
        return {
            "knowledge_records": self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0],
            "conversation_turns": self.db.execute("SELECT COUNT(*) FROM turns").fetchone()[0],
            "feedback_records": self.db.execute("SELECT COUNT(*) FROM feedback").fetchone()[0],
            "preferences": self.db.execute("SELECT COUNT(*) FROM preferences").fetchone()[0],
            "security_events": self.db.execute("SELECT COUNT(*) FROM security_events").fetchone()[0],
            "internal_files": self.db.execute("SELECT COUNT(*) FROM internal_files").fetchone()[0],
        }

    def close(self) -> None:
        self.db.close()


class IntentEngine:
    """Deterministic input contract builder backed by the existing Knowledge Store."""

    @staticmethod
    def classify(query: str) -> str:
        q = normalize(query)
        if any(x in q for x in ("phan tich", "cam nhan", "binh giang", "y nghia")):
            return "analysis"
        if any(x in q for x in ("tom tat", "noi dung chinh", "dai y")):
            return "summary"
        if any(x in q for x in ("so sanh", "doi chieu", "khac nhau")):
            return "comparison"
        if any(x in q for x in ("liet ke", "danh sach", "co bao nhieu")):
            return "list"
        return "lookup"

    @staticmethod
    def _phrase_position(query_norm: str, value: Any) -> int | None:
        candidate = normalize(str(value or ""))
        if not candidate:
            return None
        match = re.search(rf"(?<![a-z0-9]){re.escape(candidate)}(?![a-z0-9])", query_norm)
        return match.start() if match else None

    @classmethod
    def _resolve_catalog_entities(
        cls, query: str, store: Any = None
    ) -> tuple[list[dict[str, Any]], str]:
        if store is None or not hasattr(store, "db"):
            return [], "not_evaluated"
        try:
            rows = store.db.execute(
                "SELECT id,title,author,raw_json,record_kind FROM knowledge"
            ).fetchall()
        except (AttributeError, sqlite3.Error):
            return [], "not_evaluated"
        if not rows:
            return [], "not_evaluated"

        query_norm = normalize(query)
        candidates: dict[tuple[str, str], tuple[int, int, dict[str, Any]]] = {}

        def add_candidate(
            entity_id: Any, name: Any, entity_type: str, priority: int = 2
        ) -> None:
            clean_name = str(name or "").strip()
            position = cls._phrase_position(query_norm, clean_name)
            if position is None:
                return
            clean_id = str(entity_id).strip() if entity_id is not None else ""
            entity = {
                "id": clean_id or None,
                "name": clean_name,
                "type": entity_type,
            }
            key = (entity_type, normalize(clean_name))
            current = candidates.get(key)
            candidate = (position, priority, entity)
            if current is None or (position, priority) < (current[0], current[1]):
                candidates[key] = candidate

        for row in rows:
            try:
                metadata = json.loads(row["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                metadata = {}
            if not isinstance(metadata, dict):
                metadata = {}

            source_path = str(
                metadata.get("_moc_source_path")
                or metadata.get("_moc_repo_path")
                or ""
            ).replace("\\", "/").casefold()
            raw_id = metadata.get("id") or str(row["id"] or "").rsplit("#", 1)[-1]
            title = str(row["title"] or "").strip()

            # Profile identity comes from a dedicated author record, not
            # biography prose or an inferred attribution.
            is_author_profile = (
                "/tac-gia/" in f"/{source_path}"
                or str(raw_id).startswith("tac-gia-")
            )
            if is_author_profile:
                author_name = title
                for prefix in ("Chân Dung Tác Giả:", "Chan Dung Tac Gia:"):
                    if normalize(author_name).startswith(normalize(prefix)):
                        author_name = author_name[len(prefix):].strip()
                        break
                add_candidate(raw_id, author_name, "author", 0)

            path_is_catalog = source_path.endswith("tac-pham/danh-muc.json")
            is_character = (
                "/nhan-vat/" in f"/{source_path}"
                or str(metadata.get("entityType") or metadata.get("entity_type") or "").casefold() == "character"
            )
            entity_type = "character" if is_character else "work"
            if title:
                add_candidate(raw_id, title, entity_type, 0 if path_is_catalog else 1)

            aliases = []
            for key in ("aliases", "alias", "alternateTitles", "alternate_titles", "slug", "key"):
                value = metadata.get(key)
                aliases.extend(value if isinstance(value, list) else [value])
            for alias in aliases:
                add_candidate(raw_id, alias, entity_type, 0 if path_is_catalog else 1)

            author_name = str(metadata.get("author") or row["author"] or "").strip()
            author_id = metadata.get("authorId") or metadata.get("author_id")
            if author_name:
                add_candidate(author_id, author_name, "author", 1 if author_id else 2)

        ordered = sorted(
            candidates.values(),
            key=lambda item: (item[0], item[1], item[2]["type"], item[2]["name"].casefold()),
        )
        entities = [item[2] for item in ordered]
        comparison_cues = (
            "so sanh", "doi chieu", "khac nhau", "giong nhau",
            "khac gi", "va", "dat canh", "tuong dong",
        )
        relation_cues = ("cua", "trong", "gioi thieu", "tim")
        distinct = {(entity["type"], normalize(entity["name"])) for entity in entities}
        author_work_pair = (
            len(distinct) == 2
            and {entity["type"] for entity in entities} == {"author", "work"}
        )
        ambiguous = (
            len(distinct) >= 2
            and not author_work_pair
            and not any(cls._phrase_position(query_norm, cue) is not None for cue in comparison_cues)
            and not any(cls._phrase_position(query_norm, cue) is not None for cue in relation_cues)
        )
        reference_cues = (
            "tac pham nay", "bai tho nay", "tac pham do", "bai tho do",
            "nhan vat nay", "no", "ong ay", "ba ay",
        )
        dangling_reference = (
            not entities
            and any(cls._phrase_position(query_norm, cue) is not None for cue in reference_cues)
        )
        return entities, "detected" if ambiguous or dangling_reference else "clear"

    @classmethod
    def prepare(
        cls,
        query: str,
        store: Any = None,
        options: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Preserve raw input and build the shared moc.input.v2 contract.

        Entity resolution uses only already-ingested catalogue/profile records.
        Without a populated local catalogue, ambiguity stays not_evaluated rather
        than being reported as clear by assumption.
        """
        options = options if isinstance(options, dict) else {}
        original = str(query or "")
        raw = original.strip()
        intent = cls.classify(raw)
        prefixes = {
            "analysis": r"^(?:hãy\s+|hay\s+)?(?:phân\s+tích|phan\s+tich|cảm\s+nhận|cam\s+nhan|bình\s+giảng|binh\s+giang|ý\s+nghĩa|y\s+nghia)\s*",
            "summary": r"^(?:hãy\s+|hay\s+)?(?:tóm\s+tắt|tom\s+tat|nội\s+dung\s+chính|noi\s+dung\s+chinh|đại\s+ý|dai\s+y)\s*",
            "comparison": r"^(?:hãy\s+|hay\s+)?(?:so\s+sánh|so\s+sanh|đối\s+chiếu|doi\s+chieu)\s*",
            "list": r"^(?:hãy\s+|hay\s+)?(?:liệt\s+kê|liet\s+ke|danh\s+sách|danh\s+sach|kể\s+tên|ke\s+ten)\s*",
        }
        pattern = prefixes.get(intent)
        retrieval_query = (
            re.sub(pattern, "", raw, count=1, flags=re.IGNORECASE).strip(" \t,;:-")
            if pattern else raw
        )
        if not retrieval_query:
            retrieval_query = raw

        entities, ambiguity_status = cls._resolve_catalog_entities(raw, store)
        context_entities = options.get("context_entities", options.get("contextEntities", []))
        if not isinstance(context_entities, list):
            context_entities = []
        clean_context_entities = []
        for entity in context_entities:
            if not isinstance(entity, dict):
                continue
            clean_context_entities.append({
                "id": entity.get("id") if isinstance(entity.get("id"), str) else None,
                "name": entity.get("name") if isinstance(entity.get("name"), str) else None,
                "type": entity.get("type") if isinstance(entity.get("type"), str) else None,
            })

        query_norm = normalize(raw)
        reference_cues = (
            "tac pham nay", "bai tho nay", "tac pham do", "bai tho do",
            "nhan vat nay", "no", "ong ay", "ba ay",
        )
        has_reference = any(
            cls._phrase_position(query_norm, cue) is not None for cue in reference_cues
        )
        if has_reference and not entities and clean_context_entities:
            entities = [
                entity for entity in clean_context_entities
                if entity.get("id") or entity.get("name")
            ]
            distinct_context = {
                (entity.get("type"), normalize(entity.get("name") or str(entity.get("id") or "")))
                for entity in entities
            }
            ambiguity_status = "clear" if len(distinct_context) == 1 else "detected"
        elif has_reference and not entities and ambiguity_status == "clear":
            ambiguity_status = "detected"

        exclude_ids = options.get("exclude_ids", options.get("excludeIds", []))
        if not isinstance(exclude_ids, list):
            exclude_ids = []
        clean_exclude_ids = list(dict.fromkeys(
            value for value in exclude_ids
            if isinstance(value, str) and value.strip()
        ))

        normalized = normalize(raw)
        contract_intent = {
            "analysis": "analyze",
            "comparison": "compare",
            "lookup": "search",
        }.get(intent, intent)
        core_keyword = normalize(retrieval_query)
        facet_query = core_keyword
        query_variants = list(dict.fromkeys(
            value for value in (retrieval_query, core_keyword, facet_query) if value
        ))[:3]
        request_contract = {
            "version": "moc.input.v2",
            "original_query": original,
            "analysis_query": normalized,
            "retrieval_query": retrieval_query,
            "request_query": raw,
            "subject_query": retrieval_query,
            "intent": contract_intent,
            "entities": entities,
            "ambiguity_status": ambiguity_status,
            "exclude_ids": clean_exclude_ids,
            "context_entities": clean_context_entities,
            "core_keyword": core_keyword,
            "facet_query": facet_query,
            "query_variants": query_variants,
        }
        return {
            "raw": raw,
            "normalized": normalized,
            "intent": intent,
            "retrieval_query": retrieval_query,
            "request_contract": request_contract,
        }

def _clean_claim_line(value: str) -> str:
    text = str(value or "").strip().replace("**", "")
    text = re.sub(r"^\s*[-*]\s+", "", text)
    return text.strip()


def _contains_normalized_phrase(line: str, value: Any) -> bool:
    phrase = normalize(str(value or ""))
    haystack = normalize(line)
    if len(phrase) < 2 or not haystack:
        return False
    return bool(re.search(
        rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])",
        haystack,
    ))


def _build_claim_evidence_contract(
    answer: str, records: list[dict[str, Any]]
) -> dict[str, Any]:
    """Map answer lines to exact source fields/spans or explicitly unmap them.

    This deterministic projection is not semantic proof. Exact source matches
    and computed observations are distinct; methodological caveats are
    non-factual, and unmapped lines are never silently marked as verified.
    """
    claims: list[dict[str, Any]] = []
    supported_count = 0
    derived_count = 0
    unmapped_count = 0
    non_factual_count = 0

    for line_number, raw_line in enumerate(str(answer or "").splitlines(), 1):
        line = _clean_claim_line(raw_line)
        if not line:
            continue
        normalized_line = normalize(line)
        supports: list[dict[str, Any]] = []

        for record in records:
            record_id = str(record.get("id") or "")
            try:
                raw = json.loads(record.get("raw_json") or "{}")
            except (TypeError, json.JSONDecodeError):
                raw = {}
            if not isinstance(raw, dict):
                raw = {}

            fields = (
                ("id", record_id),
                ("title", record.get("title")),
                ("author", record.get("author")),
                ("poem_number", record.get("poem_number")),
                ("text_status", record.get("text_status")),
                ("collection_title", raw.get("collectionTitle") or raw.get("collection_title")),
            )
            kind = str(record.get("record_kind") or "")
            kind_labels = {
                "poem": "Tác phẩm thơ (bài thơ độc lập)",
                "poetry_collection": "Tập thơ",
                "literary_work": "Tác phẩm văn học",
            }
            if kind in kind_labels:
                fields = (*fields, ("record_kind", kind_labels[kind]))

            field_matches: list[str] = []
            for field_name, field_value in fields:
                if field_value not in (None, "") and _contains_normalized_phrase(line, field_value):
                    field_matches.append(field_name)

            body = str(record.get("body") or "")
            body_span = None
            # A span is attached only when the displayed text occurs verbatim
            # in the indexed source body; fuzzy overlap is not accepted.
            if len(line) <= 240:
                offset = body.find(line)
                if offset >= 0:
                    body_span = {
                        "start_char": offset,
                        "end_char": offset + len(line),
                        "text": line,
                    }

            support_kind = None
            transformation = None
            if field_matches or body_span:
                support_kind = "exact_source"
            elif (
                normalized_line.startswith("bang chung hien co")
                or normalized_line.startswith("toan van")
                or normalized_line.startswith("chua co toan van")
                or normalized_line.startswith("ban ghi tap hien chi chua metadata")
            ):
                support_kind = "derived_from_record"
                transformation = "record_content_presence_or_body_measure"
                field_matches.append("body_presence_or_absence")
            elif normalized_line.startswith("mot so tu xuat hien lap trong du lieu"):
                match = re.search(r":\s*(.+?)(?:\.\s*Đây chỉ|$)", line, flags=re.IGNORECASE)
                terms = [
                    item.strip(" .,:;")
                    for item in (match.group(1).split(",") if match else [])
                    if item.strip(" .,:;")
                ]
                body_norm = normalize(body)
                term_matches = [
                    term for term in terms
                    if _contains_normalized_phrase(body_norm, term)
                ]
                if terms and len(term_matches) == len(terms):
                    support_kind = "derived_from_record"
                    transformation = "all_listed_terms_observed_in_source_body"
                    field_matches.append("body.term_occurrence")
            elif kind == "poetry_collection" and "collectionId" in raw and (
                "ban ghi tap" in normalized_line or "cac bai tho thanh phan" in normalized_line
            ):
                support_kind = "derived_from_record"
                transformation = "collection_link_metadata"
                field_matches.append("collectionId")
            elif (
                ("chua ghi ro" in normalized_line or "unknown" in normalized_line)
                and ("tac gia" in normalized_line or "trang thai" in normalized_line)
            ):
                support_kind = "derived_from_record"
                transformation = "explicit_missing_metadata"
                field_matches.append("field_absence")

            if support_kind:
                source_ref = _evidence_source_ref(record)
                supports.append({
                    "record_id": record_id,
                    "source_path": source_ref.get("source_path"),
                    "repository_path": source_ref.get("repository_path"),
                    "identity_status": source_ref.get("identity_status"),
                    "fields": sorted(set(field_matches)),
                    "body_sha256": source_ref.get("extracted_body_sha256"),
                    "body_span": body_span,
                    "support_kind": support_kind,
                    "transformation": transformation,
                })

        methodology_prefixes = (
            "toi la moc toi se phan biet",
            "nhan dinh cua moc",
            "muc do kiem chung",
            "trich doan lam can cu",
            "toi la moc toi chua tim thay ban ghi phu hop",
            "toi la moc toi chua tim thay ban ghi phu hop trong kho tri thuc local",
            "dieu nay khong chung minh thong tin khong ton tai",
            "kho hien chua co ban tom tat da kiem chung rieng",
            "moc khong tu tao noi dung tom tat",
            "moc khong suy dien noi dung",
            "can doi chieu them nguon dang tin cay",
            "moc giu nguyen dau khuyet",
            "van ban dang luu",
            "cac ban ghi phu hop trong kho tri thuc",
        )
        is_methodology = any(normalized_line.startswith(prefix) for prefix in methodology_prefixes)

        if supports:
            status = "supported" if any(item["support_kind"] == "exact_source" for item in supports) else "derived"
        elif is_methodology:
            status = "non_factual"
        else:
            status = "unmapped"

        if status == "supported":
            supported_count += 1
        elif status == "derived":
            derived_count += 1
        elif status == "non_factual":
            non_factual_count += 1
        else:
            unmapped_count += 1

        claims.append({
            "claim_id": f"line-{line_number}",
            "line_number": line_number,
            "text": line,
            "status": status,
            "supports": supports,
        })

    overall = "empty" if not claims else ("complete" if unmapped_count == 0 else "partial")
    return {
        "version": "moc.claim-evidence.v1",
        "status": overall,
        "claims": claims,
        "supported_count": supported_count,
        "derived_count": derived_count,
        "non_factual_count": non_factual_count,
        "unmapped_count": unmapped_count,
        "policy": "exact source matches and deterministic derivations are distinct; unmapped lines are not verified",
    }


class TextComposer:
    """Template-and-evidence generation, deliberately not an LLM."""

    @staticmethod
    def compose(query: str, intent: str, records: list[sqlite3.Row],
                response_style: str = "balanced") -> AgentResult:
        if not records:
            return AgentResult(
                answer="Mộc chưa tìm thấy bản ghi phù hợp trong kho tri thức hiện có. "
                       "Điều này không chứng minh thông tin không tồn tại; cần bổ sung dữ liệu hoặc diễn đạt rõ tên đối tượng.",
                intent=intent, evidence_ids=[], source_urls=[], confidence=0.0)
        best = records[0]
        ids = [r["id"] for r in records]
        urls = list(dict.fromkeys(r["source_url"] for r in records if r["source_url"]))
        status = best["text_status"] or "unknown"
        if best["record_kind"] == "poetry_collection":
            answer = (
                f"**{best['title']}** là một **tập thơ**, không phải một bài thơ riêng lẻ.\n"
                "Các bài thơ thành phần được lưu thành bản ghi độc lập và liên kết bằng collectionId. "
                "Bản ghi tập hiện chỉ chứa metadata, không đại diện cho toàn văn của từng bài."
            )
        elif intent == "list":
            lines = [f"- {r['poem_number'] + '. ' if r['poem_number'] else ''}{r['title']}"
                     for r in records]
            answer = "Các bản ghi phù hợp trong kho tri thức:\n" + "\n".join(lines)
        elif intent == "comparison":
            # Compare only works whose full normalized title is actually named
            # in the query; lexical co-occurrence alone is not a second subject.
            query_norm = normalize(query)
            mentioned = [
                record for record in records
                if normalize(str(record["title"] or ""))
                and normalize(str(record["title"] or "")) in query_norm
            ]
            if mentioned:
                records = mentioned
                best = records[0]
            if len(records) < 2:
                answer = (f"Mộc tìm thấy {best['title']}, nhưng chỉ có một bản ghi phù hợp. "
                          "Chưa đủ hai đối tượng có bằng chứng để thực hiện so sánh.")
            else:
                left, right = records[0], records[1]
                fields = (
                    ("Tác giả/quy thuộc", "author"),
                    ("Số thứ tự", "poem_number"),
                    ("Trạng thái văn bản", "text_status"),
                )
                lines = [f"So sánh hai bản ghi trong kho tri thức:",
                         f"1. {left['title']}",
                         f"2. {right['title']}"]
                for label, field in fields:
                    a = left[field] or "Chưa ghi"
                    b = right[field] or "Chưa ghi"
                    lines.append(f"- {label}: {a} | {b}")
                lines.append(
                    "- Toàn văn: "
                    + ("Có" if left["body"] else "Chưa có")
                    + " | "
                    + ("Có" if right["body"] else "Chưa có")
                )
                answer = "\n".join(lines)
        elif intent == "analysis":
            if best["body"]:
                plain = _plain_text(best["body"])
                lines = [line.strip() for line in best["body"].splitlines() if line.strip()]
                can_export = permits_full_text_output(best)
                answer_lines = [
                    "Mộc sẽ phân biệt điều văn bản cho thấy với điều mới chỉ là suy luận.",
                    f"Đối tượng: **{best['title']}**.",
                    f"Tác giả/quy thuộc trong dữ liệu: {best['author'] or 'Chưa ghi rõ'}.",
                    f"Trạng thái nguồn: {status}.",
                    f"Bằng chứng hiện có: {len(lines)} đoạn/dòng dữ liệu; {len(plain)} ký tự văn bản sau khi làm sạch định dạng."
                ]
                if can_export:
                    words = tokens(plain)
                    frequent = [word for word, count in Counter(words).most_common(5) if count > 1]
                    if frequent:
                        answer_lines.append("Một số từ xuất hiện lặp trong dữ liệu: " + ", ".join(frequent) + ". Đây chỉ là dấu hiệu từ vựng, chưa tự nó chứng minh chủ đề.")
                    excerpts = [line[:180] for line in lines[:2]]
                    if excerpts:
                        answer_lines.append("Trích đoạn làm căn cứ:\n" + "\n".join(f"- {part}" for part in excerpts))
                else:
                    answer_lines.append("Văn bản nguồn có trạng thái quyền: " + classify_record_rights(best) + "; Mộc không xuất nguyên văn hoặc trích đoạn từ bản ghi này.")
                answer_lines.append("Nhận định của Mộc: có thể khảo sát cấu trúc và dấu hiệu hình thức; kết luận về bối cảnh lịch sử, dụng ý tác giả hoặc giá trị nghệ thuật cần đối chiếu nguồn đáng tin cậy.")
                answer = "\n".join(answer_lines)
            else:
                answer = (f"Mộc tìm thấy **{best['title']}**, nhưng bản ghi chưa có phần văn bản để phân tích. "
                          "Mộc không suy diễn nội dung từ nhan đề hoặc metadata.")
        elif intent == "summary":
            answer = (f"**{best['title']}**\n\n"
                      f"Tác giả/quy thuộc trong dữ liệu: {best['author'] or 'Chưa ghi rõ'}.\n"
                      f"Trạng thái văn bản: {status}.\n"
                      "Kho hiện chưa có bản tóm tắt đã kiểm chứng riêng cho tác phẩm này; "
                      "Mộc không tự tạo nội dung tóm tắt khi chưa phân tích đủ văn bản.")
        else:
            kind_label = {
                "poem": "Tác phẩm thơ (bài thơ độc lập)",
                "poetry_collection": "Tập thơ",
                "literary_work": "Tác phẩm văn học",
            }.get(best["record_kind"], "Tác phẩm văn học")
            try:
                metadata = json.loads(best["raw_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                metadata = {}
            lines = [
                f"**{best['title']}**",
                f"Phân loại: {kind_label}",
                f"Tác giả/quy thuộc: {best['author'] or 'Chưa ghi rõ'}",
                f"Trạng thái văn bản: {status}",
            ]
            collection_title = _pick(metadata, "collectionTitle", "collection_title")
            if best["record_kind"] == "poem" and collection_title:
                lines.append(f"Thuộc tập thơ: {collection_title}")
            if best["body"]:
                if permits_full_text_output(best):
                    lines.extend(["", "**Văn bản:**", best["body"]])
                else:
                    lines.append("Toàn văn không được xuất trong câu trả lời này; trạng thái quyền: " + classify_record_rights(best) + ".")
            else:
                lines.append("Chưa có toàn văn trong bản ghi.")
            if status.startswith("incomplete"):
                lines.append("\nLưu ý: nguồn có chỗ khuyết; Mộc giữ nguyên dấu khuyết và không tự phục dựng.")
            answer = "\n".join(lines)
        if response_style == "concise" and intent == "analysis":
            answer_lines = answer.splitlines()
            if len(answer_lines) > 7:
                answer = "\n".join(answer_lines[:6] + [answer_lines[-1]])
        answer = NaturalLanguageEngine.render(answer, intent=intent, style=response_style)
        return AgentResult(answer=answer, intent=intent, evidence_ids=ids,
                           source_urls=urls, confidence=0.95 if best["body"] else 0.65)


class MocLocalAgent:
    def __init__(
        self,
        db_path: str | Path | None = None,
        *,
        datahub_ablation: bool = False,
    ):
        default_db = Path.home() / ".moc" / "agent-memory.sqlite3"
        self.store = LocalStore(
            db_path or os.environ.get("MOC_AGENT_DB", default_db),
            datahub_ablation=datahub_ablation,
        )
        # Development metadata lives in separate, append-only SQLite tables;
        # the Store v1.2 knowledge/retrieval schema and scoring remain untouched.
        self.development = DevelopmentLedger(self.store.db)
        self.developmental = DevelopmentalSystem(self.store.db)
        # Conversational literacy tutor is separate from literary evidence and Store v1.2.
        self.language_tutor = VietnameseAlphabetTutor()
        # Display-text integrity is separate from accent-folded retrieval normalization.
        self.vietnamese_writer = VietnameseWritingEngine()
        # Mộc's own staged text-expression curriculum; separate from literary evidence.
        self.speech_development = SpeechDevelopmentEngine(self.store.db)
        # Educational curriculum is a distinct evidence lane; never reuse literary Store v1.2.
        self.education_router = EducationKnowledgeRouter(
            curricula=self.speech_development.curriculum_engines()
        )
        self.cognitive_graph = MocCognitiveGraph(self.store.db)
        self.cognitive_reasoner = MocCognitiveReasoner(self.store.db)
        self.cognition = CognitiveOrchestrator(
            graph=self.cognitive_graph, reasoner=self.cognitive_reasoner,
            developmental=self.developmental, development_ledger=self.development,
            education_router=self.education_router, speech=self.speech_development,
            language_tutor=self.language_tutor,
        )
        self._cognitive_graph_ready = self.cognition.graph_summary()["node_count"] > 0
        self.security_policy = LiteraryOnlyPolicy()
        attestation_key = attestation_key_from_environment()
        nonce_db_path = (
            self.store.path.resolve()
            if attestation_key is not None and str(self.store.path) != ":memory:"
            else None
        )
        self.output_attestor = OutputAttestor(
            key=attestation_key,
            nonce_db_path=nonce_db_path,
        )
        self.security_skill_registry = SecuritySkillRegistry(attestor=self.output_attestor)
        self.security_skills = self.security_skill_registry.load_all()
        self.untrusted_content_scanner = UntrustedContentScanner()
        self.tool_invocation_policy = ToolInvocationPolicy()
        self.tool_gateway = ToolGateway(self, self.tool_invocation_policy)
        # One repository-wide graph is the body's topology and route substrate.
        self.system_graph = MocSystemGraph(self.store.db)
        self.body = MocBody(self, self.system_graph)

    def reflect_repository(self, root: str | Path = ".") -> dict[str, Any]:
        """Index the tracked repository, then reflect over every indexed file."""
        ingestion = self.store.ingest_repository(root)
        reflection = RepositoryReflectionEngine(self.store.db).reflect()
        return {"ingestion": ingestion, "reflection": reflection}

    def rebuild_system_graph(self, root: str | Path = ".") -> dict[str, Any]:
        """Build Mộc's repository/data/capability graph outside Store v1.2."""
        report = self.system_graph.rebuild(root)
        report["cognitive_graph"] = self.rebuild_cognitive_graph()
        return report

    def rebuild_cognitive_graph(self) -> dict[str, Any]:
        """Build the cross-domain symbolic brain graph from existing local sources."""
        report = self.cognition.rebuild_graph(self.speech_development)
        self._cognitive_graph_ready = True
        return report

    def ensure_cognitive_graph_current(self) -> dict[str, Any]:
        """Rebuild the graph when the canonical Store corpus has changed."""
        if not self.cognition.graph_snapshot_current():
            return self.rebuild_cognitive_graph()
        return {"status": "current", "store_snapshot_current": True}

    def cognitive_graph_summary(self) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.graph_summary()

    def cognitive_graph_retrieve(self, query: str, *, limit: int = 8,
                                 max_hops: int = 2,
                                 domains: list[str] | None = None,
                                 include_unverified: bool = False) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.retrieve_graph(
            query, limit=limit, max_hops=max_hops, domains=domains,
            include_unverified=include_unverified,
        )

    def cognitive_graph_expand_from_store_ids(
        self, record_ids: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        """Anchor graph context to canonical literary record IDs selected by Store."""
        self.ensure_cognitive_graph_current()
        seeds = [
            "literary:record:" + str(record_id).strip()
            for record_id in record_ids
            if isinstance(record_id, str) and record_id.strip()
        ]
        return self.cognition.expand_graph(
            seeds, max_hops=max_hops, include_unverified=False,
            max_nodes=80, domains=["literature"],
        )

    def cognitive_graph_expand_from_curriculum_ids(
        self, unit_ids: list[str], domains: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        """Anchor educational graph context to exact curriculum unit IDs."""
        self.ensure_cognitive_graph_current()
        seeds = [
            f"curriculum:{domain}:unit:{unit_id}"
            for domain in domains
            for unit_id in unit_ids
            if isinstance(unit_id, str) and unit_id.strip()
        ]
        return self.cognition.expand_graph(
            seeds, max_hops=max_hops, include_unverified=False,
            max_nodes=80, domains=domains,
        )

    def export_cognitive_graph(self, destination: str | Path) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.export_graph(str(destination))

    def cognitive_graph_audit(self) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.graph_audit()

    def cognitive_graph_trace_path(self, source_id: str, target_id: str, *,
                                   max_hops: int = 4,
                                   include_unverified: bool = False) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.trace_paths(
            source_id, target_id, max_hops=max_hops,
            include_unverified=include_unverified,
        )

    def cognitive_graph_prerequisites(self, target_id: str) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.prerequisite_plan(target_id)

    def cognitive_graph_contradictions(self, *, include_unverified: bool = True) -> dict[str, Any]:
        self.ensure_cognitive_graph_current()
        return self.cognition.graph_contradictions(
            include_unverified=include_unverified,
        )

    def cognitive_orchestrator_manifest(self) -> dict[str, Any]:
        return self.cognition.manifest()

    def system_graph_summary(self) -> dict[str, Any]:
        self.body.ensure_repository_graph_current()
        return self.system_graph.summary()

    def system_graph_route(
        self, query: str, *, start_id: str = "agent:local-runtime",
        target_id: str | None = None, max_hops: int = 8, limit: int = 8,
    ) -> dict[str, Any]:
        return self.body.navigate(
            query, start_id=start_id, target_id=target_id,
            max_hops=max_hops, limit=limit,
        )

    def export_system_graph(self, destination: str | Path, kind: str = "all") -> dict[str, Any]:
        self.body.ensure_repository_graph_current()
        return self.system_graph.export(destination, kind)

    def invoke_tool(
        self, tool_name: str, arguments: dict[str, Any], impact: str = "read"
    ) -> dict[str, Any]:
        """Invoke one allowlisted local tool through the deny-by-default gateway."""
        return self.body.reach(tool_name, arguments, impact)

    def list_security_skills(self) -> list[dict[str, str]]:
        """List Mộc-owned internal defensive capabilities."""
        return self.security_skill_registry.list_capabilities()

    def run_security_skill(
        self, skill_id: str, input: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        """Run one bounded defensive capability under Mộc's local policy."""
        return self.security_skill_registry.run(skill_id, input)

    def language_profile(self) -> dict[str, Any]:
        return self.language_tutor.profile()

    def language_alphabet(self) -> list[dict[str, str]]:
        return self.language_tutor.alphabet()

    def language_lesson(self, position: int = 1) -> dict[str, Any]:
        return self.language_tutor.lesson(position)

    def language_identify(self, letter: str) -> dict[str, str]:
        return self.language_tutor.identify(letter)

    def language_blend(self, onset: str, vowel: str, tone: str = "ngang") -> dict[str, str]:
        return self.language_tutor.blend(onset, vowel, tone)

    def language_check_letter(self, letter: str, learner_answer: str) -> dict[str, Any]:
        return self.language_tutor.check_letter(letter, learner_answer)

    def vietnamese_writing_lessons(self) -> list[dict[str, Any]]:
        return self.vietnamese_writer.lessons()

    def vietnamese_writing_lesson(self, lesson_id: str) -> dict[str, Any]:
        return self.vietnamese_writer.lesson(lesson_id)

    def vietnamese_writing_profile(self) -> dict[str, Any]:
        return self.vietnamese_writer.profile()

    def inspect_vietnamese_text(self, text: str) -> dict[str, Any]:
        return self.vietnamese_writer.inspect(text)

    def prepare_vietnamese_output(self, text: str) -> dict[str, Any]:
        return self.vietnamese_writer.prepare_output(text)

    def speech_profile(self) -> dict[str, Any]:
        """Return Mộc's current, human-reviewed speech-development stage."""
        return self.speech_development.profile()

    def speech_lesson(self) -> dict[str, Any]:
        """Return one small practice lesson for Mộc's current stage."""
        return self.speech_development.lesson()

    def check_speech_practice(self, expected: str, submitted: str) -> dict[str, Any]:
        """Check a text practice attempt without persisting the submitted text."""
        return self.speech_development.check_practice(expected, submitted)

    def advance_speech_stage(
        self, target_stage: str, *, reviewer: str, note: str, approved: bool = False
    ) -> dict[str, Any]:
        """Advance exactly one speech stage after explicit mentor review."""
        return self.speech_development.advance_stage(
            target_stage, reviewer=reviewer, note=note, approved=approved
        )

    def rebuild_retrieval_indexes(self) -> dict[str, int]:
        """Rebuild the existing Store v1.2 lexical and typed indexes in place."""
        fts_records = self.store.index.rebuild_fts_index()
        relation_edges = self.store.index.rebuild_relations_from_corpus()
        self.rebuild_cognitive_graph()
        return {"fts_records": fts_records, "relation_edges": relation_edges}

    def unified_search(self, query: str) -> dict[str, Any]:
        """Federated retrieval with strict evidence-lane separation."""
        return self.store.unified_search(query)

    def ingest(
        self, corpus_path: str | Path, source_root: str | Path | None = None
    ) -> dict[str, int]:
        report = self.store.ingest_jsonl(corpus_path, source_root=source_root)
        self.rebuild_cognitive_graph()
        return report

    def ingest_all(self, data_root: str | Path = "data") -> dict[str, int]:
        report = self.store.ingest_directory(data_root)
        # The graph records the canonical Store snapshot. Rebuild only when
        # ingestion actually changed that snapshot; unchanged boots are read-only.
        self.ensure_cognitive_graph_current()
        return report

    def ingest_repository(self, repository_root: str | Path = ".") -> dict[str, int]:
        return self.store.ingest_repository(repository_root)

    def deploy_store(
        self, data_root: str | Path = "data",
        repository_root: str | Path = ".",
    ) -> dict[str, Any]:
        """Build one persistent SQLite snapshot with isolated data and repository lanes."""
        data_report = self.ingest_all(data_root)
        self.body.repository_root = Path(repository_root).expanduser().resolve()
        body_report = self.body.synchronize()
        reflection = body_report.get("reflection", {})
        body_snapshot = body_report.get("body", {})
        graph_integrity = body_snapshot.get("graph_integrity", {})
        store_stats = self.stats()
        datahub_enabled = bool(
            getattr(getattr(self.store, "unified_retrieval", None),
                    "include_datahub_metadata", False)
        )
        data_complete = (
            int(data_report.get("files_read", 0))
            + int(data_report.get("empty_placeholders_skipped", 0))
            == int(data_report.get("files_found", -1))
        )
        reflection_complete = (
            reflection.get("status") == "completed"
            and reflection.get("files_seen") == reflection.get("files_reflected")
            and reflection.get("all_files_accounted_for") is True
            and reflection.get("unreadable_files") == 0
        )
        repository_complete = (
            int(store_stats.get("internal_files", -1))
            == int(reflection.get("files_reflected", -2))
        )
        complete = (
            data_complete
            and body_report.get("status") == "complete"
            and reflection_complete
            and repository_complete
            and graph_integrity.get("ok") is True
            and datahub_enabled
        )
        return {
            "version": "moc.full-store-deployment.v1",
            "status": "complete" if complete else "incomplete",
            "data_ingestion": data_report,
            "repository_body": body_report,
            "store_stats": store_stats,
            "verification": {
                "data_file_accounting_complete": data_complete,
                "repository_reflection_complete": reflection_complete,
                "repository_index_count_matches_reflection": repository_complete,
                "system_graph_integrity_ok": graph_integrity.get("ok") is True,
                "datahub_mandatory_on": datahub_enabled,
                "literary_and_internal_lanes_separate": True,
                "store_v1_2_ranking_modified": False,
                "datahub_ablation_enabled": not datahub_enabled,
            },
        }

    def education_curriculum_profile(self) -> dict[str, Any]:
        """Return the staged curriculum inventory available to the educational router."""
        return self.cognition.education_profile()

    def _ask_education(
        self, query: str, route: dict[str, Any],
        *, body_input: dict[str, Any] | None = None,
    ) -> AgentResult:
        """Answer from authored curriculum outlines through the deterministic cognitive loop."""
        units = [row for row in route.get("units", []) if isinstance(row, dict)]
        ids = [str(row.get("id") or "") for row in units if row.get("id")]
        route_stage = str(route.get("stage") or "")
        graph_domains = (
            ["lifelong"] if route_stage in {"babble", "first_words", "short_phrases"}
            else ["preschool", "lifelong"] if route_stage == "preschool"
            else [route_stage, "lifelong"] if route_stage in {
                "primary", "lower_secondary", "upper_secondary", "university"
            }
            else ["lifelong"]
        )
        graph_activation = self.body.navigate_knowledge(
            query, limit=5, max_hops=2, domains=graph_domains,
        )
        store_graph_activation = self.body.follow_curriculum(
            ids, graph_domains, max_hops=2,
        )
        cognitive_graph_trace = {
            "version": graph_activation.get("version"),
            "status": graph_activation.get("status"),
            "domains": graph_domains,
            "seed_ids": graph_activation.get("seeds", []),
            "activated_node_ids": [
                item.get("node_id") for item in graph_activation.get("nodes", [])
            ],
            "activated_edge_count": len(graph_activation.get("edges", [])),
            "store_seed_activation": {
                "status": store_graph_activation.get("status"),
                "seed_ids": store_graph_activation.get("seeds", []),
                "missing_seed_ids": store_graph_activation.get("missing_seed_ids", []),
                "activated_node_ids": [
                    item.get("node_id") for item in store_graph_activation.get("nodes", [])
                ],
                "activated_edge_count": len(store_graph_activation.get("edges", [])),
                "ranking_authority": "education_knowledge_router",
                "role": "exact_curriculum_id_graph_context_only",
            },
            "unverified_edges_included": False,
            "role": "curriculum_attention_context_not_external_fact_verification",
        }
        evidence_records: list[dict[str, Any]] = []
        evidence_sources: list[dict[str, Any]] = []
        source_urls: list[str] = []
        lines: list[str] = []

        if units:
            route_stage = str(route.get("stage") or "")
            domain_name = str(route.get("domain_name") or (units[0].get("domain_name") or "Liên ngành"))
            lines.append("Mộc tra được nội dung trong bản đồ chương trình học nội bộ.")
            if route_stage:
                stage_labels = list(dict.fromkeys(
                    str(row.get("stage_label") or route_stage) for row in units
                ))
                lines.append("**Giai đoạn/cấp học:** " + ", ".join(stage_labels[:4]) + ".")
            lines.append("**Lĩnh vực:** " + domain_name + ".")
            for index, unit in enumerate(units, 1):
                lines.append("")
                lines.append(f"**{index}. {str(unit.get('title') or unit.get('id') or 'Học phần')}**")
                grade = unit.get("grade")
                year = unit.get("year")
                if grade is not None:
                    lines.append(f"Lớp: {grade}.")
                elif year is not None:
                    lines.append(f"Năm đại học tham khảo: {year}.")
                concepts = unit.get("concepts") or unit.get("learning_outcomes") or []
                if concepts:
                    lines.append("Nội dung chính:")
                    for item in concepts[:5]:
                        lines.append("- " + str(item))
                if unit.get("example"):
                    lines.append("Ví dụ trong học liệu: " + str(unit["example"]))
                if unit.get("practice"):
                    lines.append("Bài luyện/gợi ý vận dụng: " + str(unit["practice"]))
                if unit.get("check"):
                    lines.append("Câu tự kiểm tra: " + str(unit["check"]))
                if unit.get("guide"):
                    lines.append("Hướng dẫn trong học liệu: " + str(unit["guide"]))
                lines.append("Chính sách đánh giá: " + str(
                    unit.get("assessment_policy") or "cần người hướng dẫn xem xét; không tự xác nhận thành thạo"
                ) + ".")
                path = str(unit.get("source_path") or "")
                if path and path not in source_urls:
                    source_url = str(unit.get("source_url") or "")
                    if source_url:
                        source_urls.append(source_url)
                body_fields = [
                    str(unit.get("title") or ""),
                    *[str(x) for x in concepts],
                    str(unit.get("example") or ""),
                    str(unit.get("practice") or ""),
                    str(unit.get("check") or ""),
                    str(unit.get("guide") or ""),
                ]
                body = "\n".join(x for x in body_fields if x.strip())
                raw = {
                    "referenceStatus": "unverified",
                    "contentReferenceStatus": "curriculum_outline",
                    "recordKind": "educational_curriculum_unit",
                    "sourcePath": path,
                    "unitSha256": str(unit.get("unit_sha256") or ""),
                }
                evidence_records.append({
                    "id": str(unit.get("id") or ""),
                    "title": str(unit.get("title") or ""),
                    "body": body,
                    "status": "unverified",
                    "text_status": "curriculum_outline",
                    "raw_json": json.dumps(raw, ensure_ascii=False, sort_keys=True),
                })
                evidence_sources.append({
                    "record_id": str(unit.get("id") or ""),
                    "source_store": "moc_curriculum_registry",
                    "source_id": str(unit.get("id") or ""),
                    "source_path": path or None,
                    "repository_path": path or None,
                    "source_url": str(unit.get("source_url") or "") or None,
                    "evidence_lane": "educational_curriculum",
                    "identity_status": "repository_source_reference",
                    "source_status": "repository_authored_outline",
                    "content_status": "curriculum_outline",
                    "content_reference_status": "not_independently_verified",
                    "content_available": bool(body.strip()),
                    "content_verified": False,
                    "unit_sha256": str(unit.get("unit_sha256") or ""),
                    "source_is_external_verification": False,
                })
            lines.extend([
                "",
                "**Giới hạn kiểm chứng:** Đây là đề cương/học liệu nội bộ trong repository, không phải toàn bộ tri thức nhân loại, không thay thế sách giáo khoa hay chương trình được cơ quan/trường phê duyệt. Mộc chưa xác minh độc lập tính đúng và tính cập nhật của từng nội dung bằng nguồn bên ngoài.",
            ])
            answer = "\n".join(lines)
            evidence_state = {
                "status": "available",
                "truth_status": "unknown",
                "record_count": len(evidence_records),
                "evidence_lane": "educational_curriculum",
            }
            evidence_validation = {
                "version": "moc.education-evidence-validation.v1",
                "status": "degraded",
                "valid": True,
                "errors": [],
                "warnings": [{
                    "code": "curriculum_outline_not_independently_verified",
                    "message": "Repository presence and content digest were recorded; external correctness was not independently verified.",
                }],
                "semantic_entailment": "not_proven",
            }
            claim_rows = [{
                "claim_id": f"curriculum-claim-{index + 1}",
                "status": "derived_from_internal_curriculum",
                "unit_id": row["id"],
                "unit_sha256": row.get("unit_sha256"),
                "source_path": row.get("source_path"),
            } for index, row in enumerate(units)]
            claim_validation = {
                "version": "moc.education-claim-validation.v1",
                "status": "valid",
                "valid": True,
                "errors": [],
                "factual_claim_count": len(claim_rows),
                "supported_claim_count": 0,
                "derived_claim_count": len(claim_rows),
                "mapped_factual_claim_count": len(claim_rows),
                "unmapped_claim_count": 0,
                "claim_support_coverage": 1.0,
                "claims": claim_rows,
                "note": "Mapped to internal curriculum fields only; not semantic entailment or external fact verification.",
            }
        else:
            answer = (
                "Mộc chưa tìm thấy học phần phù hợp trong bản đồ chương trình nội bộ cho yêu cầu này. "
                "Điều đó không chứng minh chủ đề không tồn tại; chỉ có nghĩa là các mô-đun hiện có chưa cung cấp mục khớp đủ rõ."
            )
            evidence_state = {
                "status": "empty",
                "truth_status": "unknown",
                "record_count": 0,
                "evidence_lane": "educational_curriculum",
            }
            evidence_validation = {
                "version": "moc.education-evidence-validation.v1",
                "status": "valid",
                "valid": True,
                "errors": [],
                "warnings": [],
                "semantic_entailment": "not_proven",
            }
            claim_validation = {
                "version": "moc.education-claim-validation.v1",
                "status": "valid",
                "valid": True,
                "errors": [],
                "factual_claim_count": 0,
                "supported_claim_count": 0,
                "derived_claim_count": 0,
                "mapped_factual_claim_count": 0,
                "unmapped_claim_count": 0,
                "claim_support_coverage": None,
                "claims": [],
                "note": "No curriculum claim generated.",
            }

        input_request = IntentEngine.prepare(
            query,
            store=self.store,
            options={"context_entities": self.store.latest_context_entities()},
        )
        semantic_frame = self.cognition.interpret(
            input_request.get("request_contract")
        )
        semantic_frame["education_route"] = {
            "stage": route.get("stage"),
            "domain": route.get("domain"),
            "status": route.get("status"),
        }
        perception = (body_input or self.body.sense(query))["perception"]
        memory = self.cognition.memory_snapshot(self.store)
        plan = self.body.plan(query, "education_lookup", max_evidence=8)
        source_conflicts = {
            "version": "moc.source-conflicts.v1",
            "conflicts": [],
            "conflict_count": 0,
            "semantic_entailment": "not_proven",
        }
        curiosity = self.cognition.explore(
            semantic_frame, evidence_state, evidence_records, source_conflicts
        )
        reflection = self.cognition.reflect(
            answer, ids, evidence_records, evidence_state,
            evidence_validation, claim_validation, source_conflicts, semantic_frame,
        )
        if units:
            assessment = reflection.get("confidence_assessment", {})
            if isinstance(assessment, dict):
                assessment["tier"] = "qualified_review"
                assessment["label"] = "Đề cương nội bộ – chưa xác minh độc lập"
                reasons = assessment.get("reason_codes", [])
                if not isinstance(reasons, list):
                    reasons = []
                reasons.append("internal_curriculum_outline_not_external_fact_verification")
                assessment["reason_codes"] = list(dict.fromkeys(reasons))
                assessment["confidence_scope"] = "curriculum_match_and_repository_presence_only"
            reflection["status"] = "partial_review"
        response_action = "answer_with_curriculum_outline" if units else "abstain_no_curriculum_match"

        developmental_cognition = self.cognition.developmental_cycle(
            query=query, intent="education_lookup", perception=perception,
            semantic_frame=semantic_frame, memory=memory, records=evidence_records,
            evidence_state=evidence_state, curiosity=curiosity, reflection=reflection,
            evidence_validation=evidence_validation, claim_validation=claim_validation,
            source_conflicts=source_conflicts,
        )
        self.cognition.record_developmental_cycle(
            developmental_cognition.get("experience_signature", {}),
            developmental_cognition.get("decision", "unknown"),
            developmental_cognition.get("cycles_completed", 0),
        )
        brain_state = self.cognition.brain_state(
            intent="education_lookup", perception=perception,
            semantic_frame=semantic_frame, memory=memory, plan=plan,
            evidence_state=evidence_state, evidence_validation=evidence_validation,
            claim_validation=claim_validation, source_conflicts=source_conflicts,
            curiosity=curiosity, reflection=reflection, evidence_ids=ids,
        )

        result = AgentResult(
            answer=answer,
            intent="education_lookup" if units else "education_no_match",
            evidence_ids=ids,
            source_urls=source_urls,
            confidence=float((reflection.get("confidence_assessment") or {}).get("Q_verify") or 0.0),
            evidence_sources=evidence_sources,
            evidence_contract={
                "version": "moc.education-evidence.v1",
                "status": "available" if units else "empty",
                "selected_ids": ids,
                "items": evidence_sources,
                "evidence_lane": "educational_curriculum",
                "external_fact_verification": False,
                "semantic_entailment": "not_proven",
            },
            claim_evidence_contract={
                "version": "moc.education-claim-evidence.v1",
                "status": "mapped_to_internal_curriculum" if units else "empty",
                "claims": claim_rows if units else [],
                "validation": {
                    "evidence": evidence_validation,
                    "claims": claim_validation,
                    "source_conflicts": source_conflicts,
                    "metacognition": reflection,
                    "semantic_entailment": "not_proven",
                },
                "automatic_truth_promotion": False,
            },
        )
        result.evidence_assessment = dict(reflection.get("confidence_assessment") or {})
        result.reasoning_trace = {
            "version": "moc.education-cognitive-trace.v1",
            "cognitive_orchestrator": self.cognition.manifest(),
            "route": route,
            "perception": perception,
            "semantic_frame": semantic_frame,
            "memory_context": {
                "recent_turn_count": memory.get("recent_turn_count", 0),
                "conversation_is_not_curriculum_evidence": True,
            },
            "plan": plan,
            "retrieval": {
                "route": "education_knowledge_router",
                "candidate_count": len(route.get("units", [])),
                "selected_ids": ids,
                "evidence_lane": "educational_curriculum",
            },
            "cognitive_graph_activation": cognitive_graph_trace,
            "evidence_validation": evidence_validation,
            "claim_validation": claim_validation,
            "source_conflicts": source_conflicts,
            "curiosity": curiosity,
            "metacognition": reflection,
            "response_action": response_action,
            "developmental_cognition": developmental_cognition,
            "brain": brain_state,
            "cognitive_cycle": self.cognition.cycle_trace(
                perception, semantic_frame, memory, plan, evidence_state,
                curiosity, reflection, answer,
            ),
            "knowledge_boundary": {
                "curriculum_outline_is_not_all_human_knowledge": True,
                "repository_presence_is_not_external_fact_verification": True,
                "semantic_entailment": "not_proven",
                "automatic_mastery": False,
                "automatic_stage_promotion": False,
                "automatic_qualification": False,
                "literary_store_modified": False,
            },
        }

        writing_report = self.vietnamese_writer.prepare_output(result.answer)
        result.answer = writing_report["output_text"]
        result.reasoning_trace["vietnamese_text_integrity"] = {
            "version": writing_report["version"],
            "status": writing_report["status"],
            "blocked": writing_report["blocked"],
            "issue_codes": [issue["code"] for issue in writing_report["issues"]],
        }
        if writing_report["blocked"] or not self.security_policy.output_is_safe(result.answer):
            result.answer = LiteraryOnlyPolicy.REFUSAL
            result.intent = "blocked"
            result.evidence_ids = []
            result.source_urls = []
            result.evidence_sources = []
            result.evidence_contract = {
                "version": "moc.education-evidence.v1", "status": "empty",
                "selected_ids": [], "items": [], "evidence_lane": "educational_curriculum",
                "external_fact_verification": False,
            }
            result.claim_evidence_contract = {
                "version": "moc.education-claim-evidence.v1", "status": "empty",
                "claims": [], "automatic_truth_promotion": False,
            }
            result.confidence = 0.0

        request_id = secrets.token_urlsafe(12)
        attestation = self.body.attest(
            result.answer,
            request_id=request_id,
            evidence_ids=result.evidence_ids,
            evidence_sources=result.evidence_sources,
            claim_evidence_contract=result.claim_evidence_contract,
        )
        result.verification_code = attestation.code
        result.attestation_contract = attestation.to_contract()
        result.verified = True
        result.reasoning_trace["attestation_scope"] = {
            "verified": True,
            "meaning": "output_integrity_and_bound_context_only",
            "knowledge_truth_verified": False,
        }
        result.turn_id = self.store.remember_turn(query, result)
        self.cognition.record_turn(
            query, result.intent, reflection.get("status", "unknown"),
            result.evidence_ids, result.turn_id,
        )
        if self._cognitive_graph_ready:
            self.cognition.sync_latest_episode()
        return result

    def _ask_computation(
        self, query: str, dispatch: dict[str, Any],
        input_contract: dict[str, Any] | None = None,
    ) -> AgentResult:
        """Answer an explicitly routed calculation without fabricating evidence."""
        validated_contract = None
        if input_contract is not None:
            validated_contract = validate_input_contract(
                input_contract, expected_query=query
            )

        completed = dispatch.get("status") == "completed"
        route = dispatch.get("route")
        payload = dispatch.get("result") if isinstance(dispatch.get("result"), dict) else {}
        if completed and route == "exact_arithmetic":
            answer = f"Kết quả chính xác: {payload.get('exact')}."
            intent = "calculation"
        elif completed and dispatch.get("domain"):
            answer = _format_domain_computation(dispatch)
            intent = "calculation"
            inner_status = str(payload.get("status") or "")
            if inner_status in {"no_solution_in_search_bound", "unsupported", "invalid_or_unsupported"}:
                completed = False
        elif completed and route == "linear_equation":
            status = payload.get("status")
            variable = payload.get("variable", "x")
            if status == "unique_solution":
                answer = f"Nghiệm duy nhất: {variable} = {payload.get('exact')}."
            elif status == "identity":
                answer = "Phương trình là đồng nhất thức, đúng với mọi giá trị của ẩn."
            else:
                answer = "Phương trình vô nghiệm."
            intent = "calculation"
        else:
            answer = (
                "Mộc nhận diện được yêu cầu tính toán nhưng biểu thức hiện nằm ngoài "
                "phạm vi xử lý đã kiểm chứng. Hiện tại Mộc chỉ xử lý số học tường minh "
                "và phương trình bậc nhất một ẩn."
            )
            intent = "computation_unsupported"

        if not self.security_policy.output_is_safe(answer):
            answer = LiteraryOnlyPolicy.REFUSAL
            intent = "blocked"
            completed = False

        writing_report = self.vietnamese_writer.prepare_output(answer)
        answer = writing_report["output_text"]
        if writing_report["blocked"]:
            answer = "Mộc chưa thể xuất kết quả vì kiểm tra toàn vẹn văn bản không đạt."
            intent = "text_integrity_warning"
            completed = False

        result = AgentResult(
            answer=answer,
            intent=intent,
            evidence_ids=[],
            source_urls=[],
            confidence=1.0 if completed else 0.0,
            reasoning_trace={
                "intent": intent,
                "computation": dispatch,
                "input_contract": validated_contract,
                "evidence_lane": "deterministic_computation_not_literary_evidence",
                "semantic_entailment": "not_applicable_to_exact_computation",
                "vietnamese_text_integrity": {
                    "version": writing_report["version"],
                    "status": writing_report["status"],
                    "blocked": writing_report["blocked"],
                    "issue_codes": [item["code"] for item in writing_report["issues"]],
                },
                "steps": [
                    {"stage": "input_security_scan", "status": "completed"},
                    {"stage": "explicit_computation_intent", "status": "completed"},
                    {"stage": "bounded_expression_validation", "status": "completed" if completed else "abstained"},
                    {"stage": "deterministic_computation", "status": "completed" if completed else "not_executed"},
                    {"stage": "literary_retrieval", "status": "not_required"},
                ],
            },
            evidence_assessment={
                "type": "deterministic_computation",
                "status": "completed" if completed else "unsupported",
                "external_evidence_required": False,
            },
        )
        result.reasoning_trace["attestation_scope"] = {
            "verified": False,
            "meaning": "not_yet_attested",
            "knowledge_truth_verified": False,
        }
        request_id = secrets.token_urlsafe(12)
        attestation = self.output_attestor.issue_and_verify(
            result.answer,
            request_id=request_id,
            evidence_ids=[],
            evidence_sources=[],
            claim_evidence_contract=result.claim_evidence_contract,
        )
        result.verification_code = attestation.code
        result.attestation_contract = attestation.to_contract()
        result.verified = True
        result.reasoning_trace["attestation_scope"] = {
            "verified": True,
            "meaning": "output_integrity_and_empty_evidence_context_only",
            "knowledge_truth_verified": False,
        }
        result.turn_id = self.store.remember_turn(query, result)
        self.cognition.record_turn(
            query, result.intent, "completed" if completed else "abstained",
            [], result.turn_id,
        )
        if self._cognitive_graph_ready:
            self.cognition.sync_latest_episode()
        return result

    def ask(
        self, query: str, input_contract: dict[str, Any] | None = None
    ) -> AgentResult:
        original_query = str(query or "")
        if len(original_query) > 5000:
            raise ValueError("MOC_INPUT_TOO_LONG: maximum 5000 Unicode code points")
        query = original_query.strip()
        evidence_records: list[dict[str, Any]] = []
        body_input = self.body.sense(original_query)
        perception_frame = body_input["perception"]
        memory_snapshot = self.cognition.memory_snapshot(self.store)
        learning_snapshot = self.cognition.learning_audit(self.store)
        development_snapshot = self.cognition.development_snapshot()
        developmental_snapshot = self.cognition.developmental_audit()
        personality_profile = self.cognition.personality_profile()
        semantic_frame: dict[str, Any] = {}
        discourse_plan: dict[str, Any] = {}
        curiosity_state: dict[str, Any] = {}
        cognitive_plan: dict[str, Any] = {}
        cognitive_evidence_state: dict[str, Any] = {"status": "empty"}
        if not query:
            raise ValueError("Câu hỏi không được để trống")
        query_inspection = body_input["security"]
        computation_route = (
            None if query_inspection.suspicious
            else self.cognition.dispatch_query(query)
        )
        education_route = None if query_inspection.suspicious else self.cognition.resolve_education(query)
        if query_inspection.suspicious:
            self.store.record_security_event(
                "suspicious_user_input", "user-query", query_inspection.digest,
                "blocked", ",".join(query_inspection.indicators),
            )
            result = AgentResult(
                answer=LiteraryOnlyPolicy.REFUSAL,
                intent="blocked",
                evidence_ids=[],
                source_urls=[],
                confidence=0.0,
            )
        elif computation_route is not None and computation_route.get("status") != "no_computation_intent":
            return self._ask_computation(original_query, computation_route, input_contract)
        elif education_route is not None:
            return self._ask_education(original_query, education_route, body_input=body_input)
        elif not self.security_policy.allows_query(query) and not self.store.has_exact_literary_match(query):
            result = AgentResult(
                answer=LiteraryOnlyPolicy.REFUSAL,
                intent="blocked",
                evidence_ids=[],
                source_urls=[],
                confidence=0.0,
            )
        else:
            # The local agent now follows the same input -> unified retrieval
            # contract as the website runtime. Intent classification remains
            # deterministic; UnifiedRetrieval owns candidate generation,
            # metadata constraints, ID/path matching, deduplication and ranking.
            input_request = IntentEngine.prepare(
                original_query,
                store=self.store,
                options={"context_entities": self.store.latest_context_entities()},
            )
            if input_contract is not None:
                validated_contract = validate_input_contract(
                    input_contract, expected_query=original_query
                )
                # The browser owns its normalized query/intent contract. Python
                # re-resolves catalogue and context entities locally before retrieval.
                input_request["request_contract"] = validated_contract
                mapped_intent = {
                    "search": "lookup",
                    "analyze": "analysis",
                    "compare": "comparison",
                    "summary": "summary",
                    "list": "list",
                }.get(validated_contract["intent"])
                if mapped_intent:
                    input_request["intent"] = mapped_intent
                if validated_contract["retrieval_query"].strip():
                    input_request["retrieval_query"] = validated_contract["retrieval_query"].strip()
            intent = input_request["intent"]
            semantic_frame = self.cognition.interpret(input_request.get("request_contract"))
            discourse_plan = self.cognition.discourse_plan(
                intent, semantic_frame, memory_snapshot,
                self.store.get_preference("response_style", "balanced"),
            )
            cognitive_plan = self.body.plan(
                input_request["retrieval_query"], intent, max_evidence=8
            )
            input_request["cognitive_plan"] = cognitive_plan
            graph_activation = self.body.navigate_knowledge(
                input_request["retrieval_query"], limit=5, max_hops=2,
                domains=["literature"],
            )
            input_request["cognitive_graph_activation"] = {
                "version": graph_activation.get("version"),
                "status": graph_activation.get("status"),
                "seed_ids": graph_activation.get("seeds", []),
                "activated_node_ids": [item.get("node_id") for item in graph_activation.get("nodes", [])],
                "activated_edge_count": len(graph_activation.get("edges", [])),
                "unverified_edges_included": False,
                "role": "symbolic_attention_context_only_not_evidence",
            }
            gateway_result = self.invoke_tool(
                "search_literary_corpus",
                {"query": input_request["retrieval_query"], "limit": 8},
            )
            input_request["tool_dispatch"] = gateway_result.get("dispatch", {
                "version": "moc.body-dispatch.v1",
                "status": "missing_dispatch_trace",
            })
            if gateway_result.get("status") == "success":
                retrieval = gateway_result.get("data", {})
            else:
                retrieval = {
                    "literary_evidence": [],
                    "diagnostics": {
                        "tool_gateway_error": gateway_result.get("error", {}).get("code", "unknown")
                    },
                }
            literary_hits = retrieval.get("literary_evidence", [])
            for rejected in retrieval.get("identity_rejections", []):
                self.store.record_security_event(
                    "quarantined_knowledge_record",
                    str(rejected.get("id") or ""),
                    str(rejected.get("digest") or ""),
                    "quarantined",
                    "source_identity_path_mismatch",
                )
            retrieved = [
                hit.get("record")
                for hit in literary_hits
                if isinstance(hit, dict) and isinstance(hit.get("record"), dict)
            ]
            records = []
            quarantined = len(retrieval.get("identity_rejections", []))
            for record in retrieved:
                inspection = self.untrusted_content_scanner.inspect(
                    (record.get("body") or "") + "\n" + (record.get("raw_json") or "")
                )
                provenance = _evidence_source_ref(record)
                if inspection.suspicious or provenance["identity_status"] == "mismatch":
                    quarantined += 1
                    indicators = list(inspection.indicators)
                    if provenance["identity_status"] == "mismatch":
                        indicators.append("source_identity_path_mismatch")
                    self.store.record_security_event(
                        "quarantined_knowledge_record", str(record.get("id") or ""),
                        inspection.digest, "quarantined", ",".join(indicators),
                    )
                else:
                    records.append(record)
            evidence_records = records
            cognitive_evidence_state = self.cognition.assess_evidence(records)
            curiosity_state = self.cognition.explore(semantic_frame, cognitive_evidence_state, records)
            result = TextComposer.compose(
                query, intent, records,
                response_style=self.store.get_preference("response_style", "balanced"),
            )
            # Store v1.2 chooses and ranks evidence. The graph only expands exact
            # canonical IDs after selection; it cannot add evidence or change scores.
            store_graph_activation = self.body.follow_records(
                list(result.evidence_ids), max_hops=2,
            )
            accepted_ids = set(result.evidence_ids)
            result.evidence_sources = [
                _evidence_source_ref(record)
                for record in records
                if str(record.get("id") or "") in accepted_ids
            ]
            result.evidence_contract = {
                "version": "moc.evidence.v2",
                "status": "available" if result.evidence_sources else "empty",
                "selected_ids": [item["record_id"] for item in result.evidence_sources],
                "items": [{
                    "source_store": item.get("source_store", "sqlite_knowledge"),
                    "canonical_id": item["record_id"],
                    "source_id": item.get("source_id"),
                    "source_path": item.get("source_path"),
                    "repository_path": item.get("repository_path"),
                    "evidence_lane": item.get("evidence_lane", "literary_evidence"),
                    "identity_status": item.get("identity_status", "missing_provenance"),
                    "source_status": item.get("source_status", "unknown"),
                    "content_status": item.get("content_status", "missing"),
                    "rights_status": item.get("rights_status", "unknown"),
                    "rights_note": item.get("rights_note"),
                    "content_reference_status": item.get("content_reference_status", "unknown"),
                    "content_available": item.get("content_available", False),
                    "content_verified": item.get("content_verified", False),
                    "body_sha256": item.get("extracted_body_sha256"),
                    "body_chars": item.get("extracted_body_chars", 0),
                    "provenance": item.get("provenance", {}),
                    # Compatibility aliases for existing v1 consumers.
                    "id": item["record_id"],
                    "sourceId": item.get("source_id"),
                    "sourcePath": item.get("source_path"),
                    "repositoryPath": item.get("repository_path"),
                    "identityStatus": item.get("identity_status", "missing_provenance"),
                    "contentReferenceStatus": item.get("content_reference_status", "unknown"),
                    "contentAvailable": item.get("content_available", False),
                    "contentVerified": item.get("content_verified", False),
                    "bodySha256": item.get("extracted_body_sha256"),
                    "bodyChars": item.get("extracted_body_chars", 0),
                } for item in result.evidence_sources],
                "selectedIds": [item["record_id"] for item in result.evidence_sources],
            }
            # Keep the public response grounded only in Literary Evidence.
            # Internal repository files and conversation turns remain isolated
            # in their own lanes and are never passed to TextComposer.
            result.reasoning_trace = {
                "intent": intent,
                "input": {
                    **input_request,
                },
                "evidence_ids": list(result.evidence_ids),
                "evidence_sources": list(result.evidence_sources),
                "evidence_contract": result.evidence_contract,
                "cognitive_core": {
                    "plan": cognitive_plan,
                    "evidence_state": cognitive_evidence_state,
                },
                "retrieval": {
                    "ranking_policy": retrieval.get("ranking_policy"),
                    "graph_status": retrieval.get("graph_status"),
                    "graph_message": retrieval.get("graph_message"),
                    "diagnostics": retrieval.get("diagnostics", {}),
                    "store_graph_activation": {
                        "status": store_graph_activation.get("status"),
                        "seed_ids": store_graph_activation.get("seeds", []),
                        "missing_seed_ids": store_graph_activation.get("missing_seed_ids", []),
                        "activated_node_ids": [
                            item.get("node_id")
                            for item in store_graph_activation.get("nodes", [])
                        ],
                        "activated_edge_count": len(store_graph_activation.get("edges", [])),
                        "ranking_authority": "store_v1.2",
                        "role": "post_retrieval_graph_context_only_not_evidence",
                    },
                    "literary_matches": [
                        {
                            "canonical_id": hit.get("canonical_id"),
                            "source_path": hit.get("source_path"),
                            "repository_path": hit.get("repository_path"),
                            "matched_branches": list(hit.get("matched_branches", [])),
                            "provenance": list(hit.get("provenance", [])),
                        }
                        for hit in literary_hits
                    ],
                },
                "steps": [
                    {"stage": "input_understanding", "status": "completed"},
                    {
                        "stage": "cognitive_planning",
                        "status": "completed",
                        "plan_version": cognitive_plan["version"],
                        "operations": cognitive_plan["operations"],
                    },
                    {
                        "stage": "unified_retrieval",
                        "status": "completed",
                        "query": input_request["retrieval_query"],
                        "literary_candidates": len(literary_hits),
                        "gateway": "search_literary_corpus",
                        "rejected_identity_records": len(retrieval.get("identity_rejections", [])),
                    },
                    {
                        "stage": "evidence_validation",
                        "status": "completed",
                        "accepted_records": len(records),
                        "quarantined_records": quarantined,
                    },
                    {
                        "stage": "metacognitive_evidence_check",
                        "status": "completed",
                        "status_code": cognitive_evidence_state["status"],
                        "truth_status": cognitive_evidence_state["truth_status"],
                    },
                    {"stage": "response_composition", "status": "completed"},
                ],
            }
            if quarantined and not records:
                result.answer = (
                    "Mộc chưa thể xác nhận nội dung văn bản từ nguồn dữ liệu hiện có."
                )
                result.intent = "source_quarantined"
                result.confidence = 0.0

        if (not self.security_policy.output_is_safe(result.answer)
                or protected_source_text_leaks(result.answer, evidence_records)):
            result.answer = LiteraryOnlyPolicy.REFUSAL
            result.intent = "blocked"
            result.evidence_ids = []
            result.source_urls = []
            result.confidence = 0.0
            evidence_records = []
            result.evidence_sources = []
            result.evidence_contract = {
                "version": "moc.evidence.v2",
                "status": "empty",
                "selected_ids": [],
                "items": [],
                "selectedIds": [],
            }

        result.claim_evidence_contract = _build_claim_evidence_contract(
            result.answer, evidence_records
        )
        evidence_validation = audit_evidence_contract_v2(result.evidence_contract, evidence_records)
        claim_validation = audit_claim_evidence_contract(result.claim_evidence_contract, evidence_records)
        source_conflicts = detect_source_conflicts(evidence_records)
        validation_bundle = {
            "evidence": evidence_validation,
            "claims": claim_validation,
            "source_conflicts": source_conflicts,
            "semantic_entailment": "not_proven",
        }
        curiosity_state = self.cognition.explore(
            semantic_frame, cognitive_evidence_state, evidence_records, source_conflicts
        )
        reflection = self.cognition.reflect(
            result.answer, result.evidence_ids, evidence_records,
            cognitive_evidence_state, evidence_validation, claim_validation, source_conflicts,
            semantic_frame,
        )
        final_answer, response_action = self.cognition.apply_response_policy(
            result.answer, reflection, semantic_frame, result.intent
        )
        if final_answer != result.answer:
            result.answer = final_answer
            result.claim_evidence_contract = _build_claim_evidence_contract(
                result.answer, evidence_records
            )
            # Re-audit the displayed response, but never self-upgrade the
            # decision made against the original candidate answer.
            claim_validation = audit_claim_evidence_contract(
                result.claim_evidence_contract, evidence_records
            )
            validation_bundle["claims"] = claim_validation
            reflection["final_output_claim_validation_status"] = claim_validation.get("status")
        reflection["response_action"] = response_action
        result.evidence_assessment = dict(reflection.get("confidence_assessment") or {})
        validation_bundle["metacognition"] = reflection
        developmental_cognition = self.cognition.developmental_cycle(
            query=original_query, intent=result.intent, perception=perception_frame,
            semantic_frame=semantic_frame, memory=memory_snapshot, records=evidence_records,
            evidence_state=cognitive_evidence_state, curiosity=curiosity_state,
            reflection=reflection, evidence_validation=evidence_validation,
            claim_validation=claim_validation, source_conflicts=source_conflicts,
        )
        self.cognition.record_developmental_cycle(
            developmental_cognition.get("experience_signature", {}),
            developmental_cognition.get("decision", "unknown"),
            developmental_cognition.get("cycles_completed", 0),
        )
        brain_state = self.cognition.brain_state(
            intent=result.intent, perception=perception_frame,
            semantic_frame=semantic_frame, memory=memory_snapshot,
            plan=cognitive_plan, evidence_state=cognitive_evidence_state,
            evidence_validation=evidence_validation, claim_validation=claim_validation,
            source_conflicts=source_conflicts, curiosity=curiosity_state,
            reflection=reflection, evidence_ids=result.evidence_ids,
        )
        # The validation bundle is embedded before HMAC attestation below.
        result.claim_evidence_contract["validation"] = validation_bundle
        if result.reasoning_trace:
            result.reasoning_trace["claim_evidence_contract"] = result.claim_evidence_contract
            result.reasoning_trace["evidence_validation"] = validation_bundle

        result.reasoning_trace = result.reasoning_trace if isinstance(result.reasoning_trace, dict) else {}
        result.reasoning_trace["cognitive_orchestrator"] = self.cognition.manifest()
        result.reasoning_trace["brain"] = brain_state
        result.reasoning_trace["developmental_cognition"] = developmental_cognition
        result.reasoning_trace["human_cognition"] = {
            "perception": perception_frame,
            "semantic_frame": semantic_frame,
            "memory": memory_snapshot,
            "discourse_plan": discourse_plan,
            "curiosity": curiosity_state,
            "learning": learning_snapshot,
            "development": development_snapshot,
            "developmental_system": developmental_snapshot,
            "personality_profile": personality_profile,
            "learning_state": {"language": self.language_tutor.profile(), "speech": self.speech_development.profile(), "learning_is_literary_evidence": False},
            "research_plan": self.cognition.research_plan(curiosity_state, result.evidence_ids),
            "self_model": {**self.cognition.self_model(), "speech_profile": self.speech_development.profile()},
            "metacognition": reflection,
            "cognitive_cycle": self.cognition.cycle_trace(
                perception_frame, semantic_frame, memory_snapshot, cognitive_plan,
                cognitive_evidence_state, curiosity_state, reflection, result.answer,
            ),
            "safety_boundary": {
                "memory_is_not_literary_evidence": True,
                "feedback_does_not_change_source_or_graph": True,
                "semantic_entailment": "not_proven",
            },
        }
        result.reasoning_trace.setdefault("steps", [])
        if isinstance(result.reasoning_trace["steps"], list):
            result.reasoning_trace["steps"].extend([
                {"stage": "curiosity_and_gap_detection", "status": "completed",
                 "gap_count": len(curiosity_state.get("knowledge_gaps", []))},
                {"stage": "metacognitive_reflection", "status": reflection.get("status", "not_checked"),
                 "semantic_entailment": "not_proven"},
                {"stage": "developmental_cognitive_loop", "status": "completed",
                 "cycles": developmental_cognition.get("cycles_completed", 0),
                 "decision": developmental_cognition.get("decision", "unknown")},
            ])
        # Normalize the final display text before attestation and persistence.
        # Search normalization elsewhere intentionally folds accents for retrieval only.
        writing_report = self.vietnamese_writer.prepare_output(result.answer)
        result.answer = writing_report["output_text"]
        if writing_report["blocked"]:
            result.intent = "text_integrity_warning"
            result.evidence_ids = []
            result.source_urls = []
            result.evidence_sources = []
            result.confidence = 0.0
            result.evidence_contract = {
                "version": "moc.evidence.v1",
                "status": "empty",
                "selectedIds": [],
                "items": [],
            }
            result.claim_evidence_contract = {
                "version": "moc.claim-evidence.v1",
                "status": "empty",
                "claims": [],
                "supported_count": 0,
                "derived_count": 0,
                "unmapped_count": 0,
            }
        result.reasoning_trace["vietnamese_text_integrity"] = {
            "version": writing_report["version"],
            "status": writing_report["status"],
            "blocked": writing_report["blocked"],
            "issue_codes": [issue["code"] for issue in writing_report["issues"]],
            "spelling_candidates": writing_report["spelling_candidates"],
        }
        request_id = secrets.token_urlsafe(12)
        attestation = self.output_attestor.issue_and_verify(
            result.answer,
            request_id=request_id,
            evidence_ids=result.evidence_ids,
            evidence_sources=result.evidence_sources,
            claim_evidence_contract=result.claim_evidence_contract,
        )
        result.verification_code = attestation.code
        result.attestation_contract = attestation.to_contract()
        result.verified = True
        result.turn_id = self.store.remember_turn(query, result)
        self.cognition.record_turn(query, result.intent, reflection.get('status', 'unknown'), result.evidence_ids, result.turn_id)
        self.cognition.sync_latest_episode()
        return result

    def feedback(self, turn_id: int | None, rating: str, note: str = "") -> None:
        self.store.add_feedback(turn_id, rating, note)

    def feedback_latest(self, rating: str, note: str = "") -> int:
        turn_id = self.store.latest_turn_id()
        if turn_id is None:
            raise ValueError("Chưa có lượt hội thoại để đánh giá")
        self.store.add_feedback(turn_id, rating, note)
        return turn_id

    def reset_feedback(self, since: str | None = None) -> int:
        return self.store.reset_feedback(since)

    def set_preference(self, key: str, value: str) -> None:
        self.store.set_preference(key, value)

    def stats(self) -> dict[str, int]:
        return self.store.stats()

    def body_report(self) -> dict[str, Any]:
        """Return the functional software-body map and live component wiring."""
        return self.body.snapshot()

    def self_model_report(self) -> dict[str, Any]:
        return {
            **self.cognition.self_model(),
            "language_profile": self.language_tutor.profile(),
            "vietnamese_writing_profile": self.vietnamese_writer.profile(),
            "speech_profile": self.speech_development.profile(),
            "body": self.body_report(),
        }

    def memory_audit_report(self) -> dict[str, Any]:
        return self.cognition.memory_audit(self.store)

    def learning_audit_report(self) -> dict[str, Any]:
        return self.cognition.learning_audit(self.store)

    def development_report(self) -> dict[str, Any]:
        return self.cognition.development_snapshot()

    def development_learning_plan(self) -> dict[str, Any]:
        return self.cognition.development_learning_plan()

    def review_development_milestone(
        self, milestone_id: str, decision: str, *, reviewer: str,
        note: str, evidence_refs: list[str],
    ) -> dict[str, Any]:
        return self.cognition.review_development_milestone(
            milestone_id, decision, reviewer=reviewer, note=note,
            evidence_refs=evidence_refs,
        )

    def developmental_report(self) -> dict[str, Any]:
        return self.cognition.developmental_audit()

    def set_personality_profile(self, changes: dict[str, str], *, reviewer: str) -> dict[str, Any]:
        return self.cognition.set_personality_profile(changes, reviewer=reviewer)

    def propose_learning_change(self, title: str, observation: str,
                                tests: list[str], rollback: str) -> dict[str, Any]:
        return self.cognition.propose_learning_change(title, observation, tests, rollback)

    def review_learning_change(self, proposal_id: int, decision: str, *,
                               reviewer: str, note: str) -> dict[str, Any]:
        return self.cognition.review_learning_change(proposal_id, decision, reviewer=reviewer, note=note)

    def learning_proposals(self) -> list[dict[str, Any]]:
        return self.cognition.learning_proposals()

    def close(self) -> None:
        self.store.close()