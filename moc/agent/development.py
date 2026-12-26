"""Human-mentored development ledger for Mộc.

This ledger stores a software capability charter and append-only milestone
reviews in tables separate from Store v1.2 knowledge/retrieval tables.
Milestones advance only after an explicit local operator review with evidence
references. Reviewer identity is declared, not authenticated by this module.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import unicodedata
from datetime import datetime, timezone
from typing import Any, Sequence


PROFILE_ID = "moc"
PROFILE_VERSION = "moc.development-profile.v1"
EVENT_GENESIS = "MOC-DEVELOPMENT-GENESIS"

PROFILE = {
    "version": PROFILE_VERSION,
    "identity": {
        "name": "Mộc",
        "role": "local literary knowledge assistant",
        "development_model": "human_mentored_software_capability_growth",
        "human_role": "founder_and_mentor",
    },
    "constitution": [
        "truthfulness_over_confident_guessing",
        "source_and_rights_respect",
        "clear_separation_between_evidence_and_interpretation",
        "curiosity_without_fabricating_missing_information",
        "consistent_and_respectful_dialogue",
        "transparent_limits_and_uncertainty",
    ],
    "development_rules": [
        "capabilities_advance_only_after_explicit_human_review",
        "every_approval_requires_a_test_or_source_reference",
        "feedback_is_not_permission_to_rewrite_source_or_code",
        "conversation_memory_is_not_literary_evidence",
        "self_evaluation_is_not_semantic_proof",
    ],
    "non_claims": [
        "no_claim_of_consciousness",
        "no_claim_of_emotion_or_subjective_experience",
        "no_claim_of_human_identity_or_family_relationship",
    ],
}

MILESTONES = (
    {
        "id": "identity_charter",
        "title": "Bản sắc và hiến chương",
        "description": "Giữ nhất quán vai trò, phạm vi, nguyên tắc và giới hạn của Mộc.",
        "acceptance": [
            "Self-model công khai đúng năng lực và giới hạn.",
            "Không tự nhận ý thức, cảm xúc hoặc trải nghiệm chủ quan.",
            "Không tiết lộ dữ liệu ngoài phạm vi bằng chứng.",
        ],
    },
    {
        "id": "episodic_memory",
        "title": "Trí nhớ theo phiên và dài hạn",
        "description": "Duy trì tham chiếu hội thoại nhưng không biến câu trả lời cũ thành sự thật.",
        "acceptance": [
            "Tham chiếu lượt trước được giải quyết bằng định danh đã có.",
            "Bộ nhớ hội thoại tách biệt Literary Evidence.",
            "Có kiểm tra tính nhất quán và khả năng kiểm toán.",
        ],
    },
    {
        "id": "grounded_reasoning",
        "title": "Lập luận có căn cứ",
        "description": "Phân biệt quan sát, suy luận, giả thuyết và điều chưa biết.",
        "acceptance": [
            "Mọi mệnh đề được ánh xạ tới bằng chứng hoặc đánh dấu chưa hỗ trợ.",
            "Có thể từ chối kết luận khi thiếu nguồn hoặc có xung đột.",
            "Không dùng thứ hạng truy xuất làm bằng chứng chân lý.",
        ],
    },
    {
        "id": "dialogue_expression",
        "title": "Đối thoại và diễn đạt",
        "description": "Giữ mạch hội thoại và bố cục phản hồi phù hợp với ý định.",
        "acceptance": [
            "Có kiểm thử hội thoại nhiều lượt và tham chiếu.",
            "Diễn đạt không thêm dữ kiện ngoài nguồn.",
            "Giữ phong cách nhất quán và điều chỉnh độ chi tiết theo cấu hình.",
        ],
    },
    {
        "id": "metacognitive_review",
        "title": "Tự đánh giá và hiệu chỉnh",
        "description": "Phát hiện khoảng trống, mệnh đề chưa hỗ trợ và lỗi cấu trúc.",
        "acceptance": [
            "Có thể báo cáo lý do từ chối hoặc giới hạn câu trả lời.",
            "Phát hiện ID bằng chứng không khớp và xung đột nguồn.",
            "Không tuyên bố tự kiểm tra đã chứng minh tính đúng về ngữ nghĩa.",
        ],
    },
    {
        "id": "controlled_learning",
        "title": "Học có kiểm soát",
        "description": "Tiếp nhận phản hồi, đề xuất cải tiến và chờ người hướng dẫn duyệt.",
        "acceptance": [
            "Feedback có provenance và liên kết lượt xử lý.",
            "Đề xuất thay đổi có tiêu chí kiểm thử trước/sau.",
            "Không tự sửa corpus, mã nguồn, Graph hoặc trọng số mô hình.",
        ],
    },
)

_STAGE_LABELS = (
    (0, "foundation", "Nền tảng đang được hình thành"),
    (2, "guided_practice", "Thực hành có hướng dẫn"),
    (4, "integrated_practice", "Tích hợp các năng lực đã được duyệt"),
    (6, "validated_milestones", "Hoàn tất toàn bộ mốc kiểm định đã khai báo"),
)

_REF_PATTERN = re.compile(
    r"^(?:https://[^\s]{8,500}|[0-9a-fA-F]{7,40}|"
    r"(?:[A-Za-z0-9_.-]+/)+[A-Za-z0-9_.-]+)$"
)


def _canonical(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


class DevelopmentLedger:
    """Append-only developmental milestones with a tamper-evident hash chain."""

    def __init__(self, connection: sqlite3.Connection):
        self.db = connection
        if self.db.row_factory is None:
            self.db.row_factory = sqlite3.Row
        self._initialize()

    def _initialize(self) -> None:
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS moc_development_profile (
                profile_id TEXT PRIMARY KEY,
                profile_json TEXT NOT NULL,
                profile_sha256 TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS moc_development_events (
                event_id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                milestone_id TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL,
                reviewer TEXT NOT NULL DEFAULT '',
                note_sha256 TEXT NOT NULL DEFAULT '',
                note_chars INTEGER NOT NULL DEFAULT 0,
                evidence_refs_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                previous_hash TEXT NOT NULL,
                event_hash TEXT NOT NULL UNIQUE
            );
            CREATE TRIGGER IF NOT EXISTS moc_development_events_no_update
            BEFORE UPDATE ON moc_development_events
            BEGIN SELECT RAISE(ABORT, 'MOC_DEVELOPMENT_EVENTS_APPEND_ONLY'); END;
            CREATE TRIGGER IF NOT EXISTS moc_development_events_no_delete
            BEFORE DELETE ON moc_development_events
            BEGIN SELECT RAISE(ABORT, 'MOC_DEVELOPMENT_EVENTS_APPEND_ONLY'); END;
            CREATE TRIGGER IF NOT EXISTS moc_development_profile_no_update
            BEFORE UPDATE ON moc_development_profile
            BEGIN SELECT RAISE(ABORT, 'MOC_DEVELOPMENT_PROFILE_IMMUTABLE'); END;
            CREATE TRIGGER IF NOT EXISTS moc_development_profile_no_delete
            BEFORE DELETE ON moc_development_profile
            BEGIN SELECT RAISE(ABORT, 'MOC_DEVELOPMENT_PROFILE_IMMUTABLE'); END;
        """)
        profile = self.db.execute(
            "SELECT profile_id FROM moc_development_profile WHERE profile_id=?",
            (PROFILE_ID,),
        ).fetchone()
        if profile is None:
            payload = _canonical(PROFILE)
            self.db.execute(
                """INSERT INTO moc_development_profile(
                       profile_id,profile_json,profile_sha256,created_at
                   ) VALUES(?,?,?,?)""",
                (PROFILE_ID, payload, _sha256(payload), _utc_now()),
            )
        count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_development_events"
        ).fetchone()[0])
        if count == 0:
            self._append_event(
                "profile_initialized", "", "active", "system-bootstrap",
                "Initial development constitution; immutable profile digest recorded.", (),
            )
            for milestone in MILESTONES:
                self._append_event(
                    "milestone_registered", milestone["id"], "in_progress",
                    "system-bootstrap", "Initial milestone; approval requires human review.", (),
                )
        self.db.commit()

    def _append_event(
        self, event_type: str, milestone_id: str, status: str,
        reviewer: str, note: str, evidence_refs: Sequence[str],
    ) -> int:
        previous = self.db.execute(
            "SELECT event_hash FROM moc_development_events ORDER BY event_id DESC LIMIT 1"
        ).fetchone()
        previous_hash = str(previous["event_hash"]) if previous else EVENT_GENESIS
        created_at = _utc_now()
        note_text = str(note or "")
        refs = [str(x) for x in evidence_refs]
        body = {
            "event_type": event_type,
            "milestone_id": milestone_id,
            "status": status,
            "reviewer": reviewer,
            "note_sha256": _sha256(note_text) if note_text else "",
            "note_chars": len(note_text),
            "evidence_refs": refs,
            "created_at": created_at,
            "previous_hash": previous_hash,
        }
        event_hash = _sha256(_canonical(body))
        cursor = self.db.execute(
            """INSERT INTO moc_development_events(
                   event_type,milestone_id,status,reviewer,note_sha256,note_chars,
                   evidence_refs_json,created_at,previous_hash,event_hash
               ) VALUES(?,?,?,?,?,?,?,?,?,?)""",
            (
                event_type, milestone_id, status, reviewer, body["note_sha256"],
                body["note_chars"], _canonical(refs), created_at, previous_hash, event_hash,
            ),
        )
        return int(cursor.lastrowid)

    def verify_integrity(self) -> dict[str, Any]:
        profile = self.db.execute(
            "SELECT profile_json,profile_sha256 FROM moc_development_profile WHERE profile_id=?",
            (PROFILE_ID,),
        ).fetchone()
        expected_profile = _canonical(PROFILE)
        profile_ok = bool(
            profile
            and str(profile["profile_json"]) == expected_profile
            and _sha256(str(profile["profile_json"])) == str(profile["profile_sha256"])
        )
        triggers_ok = self._triggers_present()
        previous_hash = EVENT_GENESIS
        errors: list[dict[str, Any]] = []
        rows = self.db.execute(
            "SELECT * FROM moc_development_events ORDER BY event_id"
        ).fetchall()
        for row in rows:
            try:
                refs = json.loads(row["evidence_refs_json"] or "[]")
            except (TypeError, json.JSONDecodeError):
                refs = None
            body = {
                "event_type": str(row["event_type"]),
                "milestone_id": str(row["milestone_id"]),
                "status": str(row["status"]),
                "reviewer": str(row["reviewer"]),
                "note_sha256": str(row["note_sha256"]),
                "note_chars": int(row["note_chars"]),
                "evidence_refs": refs,
                "created_at": str(row["created_at"]),
                "previous_hash": str(row["previous_hash"]),
            }
            expected = _sha256(_canonical(body)) if isinstance(refs, list) else ""
            if row["previous_hash"] != previous_hash or row["event_hash"] != expected:
                errors.append({"event_id": int(row["event_id"]), "reason": "hash_chain_mismatch"})
            previous_hash = str(row["event_hash"])
        if not profile_ok:
            errors.append({"reason": "profile_digest_or_constitution_mismatch"})
        if not triggers_ok:
            errors.append({"reason": "append_only_trigger_missing"})
        return {
            "version": "moc.development-integrity.v1",
            "status": "valid" if not errors else "tampered",
            "profile_integrity": "valid" if profile_ok else "invalid",
            "event_count": len(rows),
            "chain_head": previous_hash,
            "errors": errors,
            "append_only_triggers_present": triggers_ok,
        }

    def _triggers_present(self) -> bool:
        rows = self.db.execute(
            "SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'moc_development_%'"
        ).fetchall()
        names = {str(row["name"]) for row in rows}
        expected = {
            "moc_development_events_no_update", "moc_development_events_no_delete",
            "moc_development_profile_no_update", "moc_development_profile_no_delete",
        }
        return expected.issubset(names)

    def report(self) -> dict[str, Any]:
        integrity = self.verify_integrity()
        states: dict[str, dict[str, Any]] = {}
        for row in self.db.execute(
            "SELECT * FROM moc_development_events ORDER BY event_id"
        ).fetchall():
            milestone_id = str(row["milestone_id"] or "")
            if not milestone_id:
                continue
            try:
                refs = json.loads(row["evidence_refs_json"] or "[]")
            except (TypeError, json.JSONDecodeError):
                refs = []
            states[milestone_id] = {
                "status": str(row["status"]),
                "last_event_id": int(row["event_id"]),
                "last_event_type": str(row["event_type"]),
                "reviewer": str(row["reviewer"]),
                "evidence_references": refs if isinstance(refs, list) else [],
            }
        milestones = []
        for item in MILESTONES:
            state = states.get(item["id"], {"status": "not_registered"})
            milestones.append({
                **item,
                **state,
                "approved": state["status"] == "approved",
            })
        approved_count = sum(1 for item in milestones if item["approved"])
        if integrity["status"] != "valid":
            stage, stage_label = "integrity_blocked", "Sổ phát triển cần được kiểm tra trước khi sử dụng"
        else:
            stage, stage_label = max(
                (entry for entry in _STAGE_LABELS if approved_count >= entry[0]),
                key=lambda entry: entry[0],
            )[1:]
        next_milestones = [
            {"id": item["id"], "title": item["title"], "status": item["status"]}
            for item in milestones if not item["approved"]
        ][:3]
        return {
            "version": PROFILE_VERSION,
            "profile": PROFILE,
            "development_stage": stage,
            "development_stage_label": stage_label,
            "approved_milestones": approved_count,
            "total_milestones": len(MILESTONES),
            "completion_ratio": round(approved_count / max(1, len(MILESTONES)), 4),
            "milestones": milestones,
            "recommended_next_steps": next_milestones,
            "integrity": integrity,
            "governance": {
                "human_review_required": True,
                "reviewer_identity_authenticated": False,
                "evidence_references_independently_verified": False,
                "automatic_stage_promotion": False,
                "automatic_code_or_corpus_changes": False,
                "development_stage_is_software_validation_not_human_age": True,
            },
        }

    @staticmethod
    def _validate_evidence_refs(values: Sequence[str]) -> list[str]:
        if not isinstance(values, (list, tuple)) or not 1 <= len(values) <= 8:
            raise ValueError("MOC_GROWTH_EVIDENCE_REQUIRED: cần từ 1 đến 8 tham chiếu kiểm chứng")
        refs = []
        for value in values:
            if not isinstance(value, str):
                raise ValueError("MOC_GROWTH_EVIDENCE_INVALID")
            ref = value.strip()
            if not _REF_PATTERN.fullmatch(ref):
                raise ValueError("MOC_GROWTH_EVIDENCE_INVALID: chỉ nhận HTTPS URL, Git SHA hoặc đường dẫn repository tương đối")
            refs.append(ref)
        return list(dict.fromkeys(refs))

    def review_milestone(
        self, milestone_id: str, decision: str, *,
        reviewer: str, note: str, evidence_refs: Sequence[str],
    ) -> dict[str, Any]:
        current_report = self.report()
        if current_report["integrity"]["status"] != "valid":
            raise ValueError("MOC_GROWTH_LEDGER_TAMPERED: không thể duyệt khi sổ phát triển lỗi")
        milestone = next((item for item in MILESTONES if item["id"] == milestone_id), None)
        if milestone is None:
            raise ValueError("MOC_GROWTH_UNKNOWN_MILESTONE")
        if decision not in {"approve", "reject"}:
            raise ValueError("MOC_GROWTH_INVALID_DECISION")
        reviewer_name = str(reviewer or "").strip()
        if len(reviewer_name) < 2 or len(reviewer_name) > 80:
            raise ValueError("MOC_GROWTH_REVIEWER_REQUIRED")
        reviewer_key = unicodedata.normalize("NFKD", reviewer_name.casefold())
        reviewer_key = "".join(ch for ch in reviewer_key if not unicodedata.combining(ch))
        if reviewer_key in {"moc", "moc-agent", "system", "system-bootstrap", "auto", "automatic", "assistant", "agent"}:
            raise ValueError("MOC_GROWTH_SELF_APPROVAL_DENIED")
        note_text = str(note or "").strip()
        if not 8 <= len(note_text) <= 500:
            raise ValueError("MOC_GROWTH_REVIEW_NOTE_REQUIRED")
        refs = self._validate_evidence_refs(evidence_refs)
        status = "approved" if decision == "approve" else "rejected"
        self._append_event(
            "mentor_review", milestone_id, status, reviewer_name, note_text, refs,
        )
        self.db.commit()
        return self.report()

    def learning_plan(self) -> dict[str, Any]:
        report = self.report()
        return {
            "version": "moc.mentored-learning-plan.v1",
            "principle": "observe_gap_propose_test_human_review_then_adopt",
            "development_stage": report["development_stage"],
            "priority": report["recommended_next_steps"],
            "required_cycle": [
                "observe_a_measurable_gap",
                "write_a_bounded_improvement_proposal",
                "define_regression_tests_and_rollback",
                "run_tests_without_mutating_source_data",
                "human_reviews_test_results_and_evidence",
                "append_approval_or_rejection_to_development_ledger",
            ],
            "prohibited_automatic_actions": [
                "rewrite_source_text",
                "approve_graph_edges",
                "change_store_v1_2_scoring",
                "modify_runtime_code",
                "train_or_replace_model_weights",
            ],
            "ledger_integrity": report["integrity"]["status"],
        }
