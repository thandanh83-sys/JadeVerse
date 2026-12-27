"""Staged Vietnamese speech-expression development for Mộc.

This is a text curriculum and governed progression profile, not audio
perception, phoneme production, consciousness, or autonomous self-training.
"""
from __future__ import annotations

import hashlib
import re
import sqlite3
import unicodedata
from typing import Any

from .preschool_curriculum import PreschoolCurriculumEngine
from .primary_curriculum import PrimaryCurriculumEngine
from .lower_secondary_curriculum import LowerSecondaryCurriculumEngine


STAGES: tuple[dict[str, Any], ...] = (
    {
        "id": "babble",
        "label": "Bập bẹ và âm tiết đầu tiên",
        "goal": "Làm quen nhịp âm và những âm tiết ngắn, dễ nhận biết.",
        "vocabulary": ["a", "ba", "ma", "mẹ"],
        "practice": ["a…", "ba…", "ma…", "ba mẹ"],
        "expression_rule": "Chỉ dùng âm tiết ngắn trong bài luyện; không thay câu trả lời kiến thức bằng tiếng bập bẹ.",
    },
    {
        "id": "first_words",
        "label": "Những từ đầu tiên",
        "goal": "Nhận diện và dùng từ đơn đúng ngữ cảnh.",
        "vocabulary": ["Mộc", "ba", "mẹ", "chào", "ạ", "vâng", "không"],
        "practice": ["Mộc", "ba", "mẹ", "chào", "ạ"],
        "expression_rule": "Ưu tiên từ đơn rõ nghĩa; chưa ghép câu dài.",
    },
    {
        "id": "two_word_phrases",
        "label": "Ghép hai từ",
        "goal": "Ghép từ thành cụm ngắn có ý nghĩa.",
        "vocabulary": ["Mộc chào", "ba mẹ", "Mộc học", "Mộc biết"],
        "practice": ["Mộc chào", "ba mẹ", "Mộc học"],
        "expression_rule": "Dùng cụm hai đến ba từ; giữ trật tự từ tiếng Việt.",
    },
    {
        "id": "simple_sentences",
        "label": "Câu ngắn đầu tiên",
        "goal": "Diễn đạt một ý đơn giản bằng câu hoàn chỉnh.",
        "vocabulary": ["Mộc đang học nói.", "Mộc chưa biết.", "Bạn nói lại nhé."],
        "practice": ["Mộc đang học nói.", "Mộc chưa biết.", "Bạn nói lại nhé."],
        "expression_rule": "Mỗi câu chỉ diễn đạt một ý; biết nói rõ khi chưa hiểu.",
    },
    {
        "id": "natural_dialogue",
        "label": "Hội thoại tự nhiên",
        "goal": "Chào hỏi, lắng nghe, trả lời, hỏi lại và tự sửa lời.",
        "vocabulary": ["Mộc hiểu rồi.", "Mộc cần kiểm tra lại.", "Bạn muốn nói về điều gì?"],
        "practice": ["Mộc hiểu rồi.", "Mộc cần kiểm tra lại.", "Bạn muốn nói về điều gì?"],
        "expression_rule": "Nói tự nhiên theo ngữ cảnh, không kéo dài câu và không hỏi máy móc.",
    },
)
STAGE_IDS = tuple(stage["id"] for stage in STAGES)


def _normalize_phrase(value: str) -> str:
    value = unicodedata.normalize("NFC", str(value or "")).casefold().strip()
    value = re.sub(r"[.!?…,:;]+", "", value)
    return re.sub(r"\s+", " ", value)


class SpeechDevelopmentEngine:
    """Persistent, human-reviewed stages for Mộc's text-based speech practice."""

    version = "moc.speech-development.v1"

    def __init__(self, db: sqlite3.Connection):
        self.db = db
        self.preschool_curriculum = PreschoolCurriculumEngine()
        self.primary_curriculum = PrimaryCurriculumEngine()
        self.lower_secondary_curriculum = LowerSecondaryCurriculumEngine()
        self.db.execute("""
            CREATE TABLE IF NOT EXISTS moc_speech_profile (
                profile_id INTEGER PRIMARY KEY CHECK(profile_id = 1),
                stage TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        self.db.execute("""
            CREATE TABLE IF NOT EXISTS moc_speech_events (
                event_id INTEGER PRIMARY KEY AUTOINCREMENT,
                from_stage TEXT NOT NULL,
                to_stage TEXT NOT NULL,
                reviewer TEXT NOT NULL,
                note_sha256 TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        self.db.execute(
            "INSERT OR IGNORE INTO moc_speech_profile(profile_id, stage) VALUES(1, ?)",
            (STAGE_IDS[0],),
        )
        self.db.commit()

    def _upper_secondary_engine(self) -> Any:
        engine = getattr(self, "_upper_secondary_curriculum", None)
        if engine is None:
            from .upper_secondary_curriculum import UpperSecondaryCurriculumEngine
            engine = UpperSecondaryCurriculumEngine()
            self._upper_secondary_curriculum = engine
        return engine

    def upper_secondary_profile(self) -> dict[str, Any]:
        return self._upper_secondary_engine().profile()

    def upper_secondary_grades(self) -> list[dict[str, Any]]:
        return self._upper_secondary_engine().grades()

    def upper_secondary_subjects(
        self, grade: int | None = None, status: str | None = None
    ) -> list[dict[str, Any]]:
        return self._upper_secondary_engine().subjects(grade=grade, status=status)

    def upper_secondary_units(
        self, grade: int | None = None, subject: str | None = None
    ) -> list[dict[str, Any]]:
        return self._upper_secondary_engine().units(grade=grade, subject=subject)

    def upper_secondary_unit(self, unit_id: str) -> dict[str, Any]:
        return self._upper_secondary_engine().unit(unit_id)

    def validate_upper_secondary_plan(
        self, selected_subjects: list[str], special_study_subjects: list[str]
    ) -> dict[str, Any]:
        return self._upper_secondary_engine().validate_study_plan(
            selected_subjects, special_study_subjects
        )

    def _university_engine(self) -> Any:
        engine = getattr(self, "_university_curriculum", None)
        if engine is None:
            from .university_curriculum import UniversityCurriculumEngine
            engine = UniversityCurriculumEngine()
            self._university_curriculum = engine
        return engine

    def university_profile(self) -> dict[str, Any]:
        return self._university_engine().profile()

    def university_years(self) -> list[dict[str, Any]]:
        return self._university_engine().years()

    def university_tracks(self) -> list[dict[str, Any]]:
        return self._university_engine().tracks()

    def university_units(
        self, year: int | None = None, track: str | None = None
    ) -> list[dict[str, Any]]:
        return self._university_engine().units(year=year, track=track)

    def university_unit(self, unit_id: str) -> dict[str, Any]:
        return self._university_engine().unit(unit_id)

    def university_learning_path(self, track: str) -> dict[str, Any]:
        return self._university_engine().learning_path(track)

    def _lifelong_knowledge_engine(self) -> Any:
        engine = getattr(self, "_lifelong_knowledge_curriculum", None)
        if engine is None:
            from .lifelong_knowledge_curriculum import LifelongKnowledgeCurriculum
            engine = LifelongKnowledgeCurriculum()
            self._lifelong_knowledge_curriculum = engine
        return engine

    def curriculum_engines(self) -> dict[str, Any]:
        """Expose the shared curriculum instances to the unified education router."""
        return {
            "lifelong": self._lifelong_knowledge_engine(),
            "preschool": self.preschool_curriculum,
            "primary": self.primary_curriculum,
            "lower_secondary": self.lower_secondary_curriculum,
            "upper_secondary": self._upper_secondary_engine(),
            "university": self._university_engine(),
        }

    def lifelong_knowledge_profile(self) -> dict[str, Any]:
        return self._lifelong_knowledge_engine().profile()

    def lifelong_knowledge_stages(self) -> list[dict[str, Any]]:
        return self._lifelong_knowledge_engine().stages()

    def lifelong_knowledge_domains(self) -> list[dict[str, Any]]:
        return self._lifelong_knowledge_engine().domains()

    def lifelong_knowledge_units(
        self, stage: str | None = None, domain: str | None = None
    ) -> list[dict[str, Any]]:
        return self._lifelong_knowledge_engine().units(stage=stage, domain=domain)

    def lifelong_knowledge_unit(self, unit_id: str) -> dict[str, Any]:
        return self._lifelong_knowledge_engine().unit(unit_id)

    def lifelong_knowledge_path(self, domain: str) -> dict[str, Any]:
        return self._lifelong_knowledge_engine().learning_path(domain)

    def lower_secondary_profile(self) -> dict[str, Any]:
        return self.lower_secondary_curriculum.profile()

    def lower_secondary_grades(self) -> list[dict[str, Any]]:
        return self.lower_secondary_curriculum.grades()

    def lower_secondary_subjects(
        self, grade: int | None = None, include_electives: bool = True
    ) -> list[dict[str, Any]]:
        return self.lower_secondary_curriculum.subjects(
            grade=grade, include_electives=include_electives
        )

    def lower_secondary_units(
        self, grade: int | None = None, subject: str | None = None
    ) -> list[dict[str, Any]]:
        return self.lower_secondary_curriculum.units(grade=grade, subject=subject)

    def lower_secondary_unit(self, unit_id: str) -> dict[str, Any]:
        return self.lower_secondary_curriculum.unit(unit_id)

    def check_lower_secondary_practice(
        self, unit_id: str, submitted: str
    ) -> dict[str, Any]:
        return self.lower_secondary_curriculum.check(unit_id, submitted)

    def primary_profile(self) -> dict[str, Any]:
        return self.primary_curriculum.profile()

    def primary_grades(self) -> list[dict[str, Any]]:
        return self.primary_curriculum.grades()

    def primary_subjects(self, grade: int | None = None) -> list[dict[str, Any]]:
        return self.primary_curriculum.subjects(grade=grade)

    def primary_units(
        self, grade: int | None = None, subject: str | None = None
    ) -> list[dict[str, Any]]:
        return self.primary_curriculum.units(grade=grade, subject=subject)

    def primary_unit(self, unit_id: str) -> dict[str, Any]:
        return self.primary_curriculum.unit(unit_id)

    def check_primary_practice(self, unit_id: str, submitted: str) -> dict[str, Any]:
        return self.primary_curriculum.check(unit_id, submitted)

    def preschool_profile(self) -> dict[str, Any]:
        return self.preschool_curriculum.profile()

    def preschool_stages(self) -> list[dict[str, Any]]:
        return self.preschool_curriculum.stages()

    def preschool_areas(self) -> list[dict[str, str]]:
        return self.preschool_curriculum.areas()

    def preschool_lessons(
        self, stage: str | None = None, area: str | None = None
    ) -> list[dict[str, Any]]:
        return self.preschool_curriculum.lessons(stage=stage, area=area)

    def preschool_lesson(self, lesson_id: str) -> dict[str, Any]:
        return self.preschool_curriculum.lesson(lesson_id)

    def check_preschool_practice(self, lesson_id: str, submitted: str) -> dict[str, Any]:
        return self.preschool_curriculum.check(lesson_id, submitted)

    def profile(self) -> dict[str, Any]:
        row = self.db.execute(
            "SELECT stage, updated_at FROM moc_speech_profile WHERE profile_id=1"
        ).fetchone()
        current = str(row["stage"] if isinstance(row, sqlite3.Row) else row[0])
        index = STAGE_IDS.index(current) if current in STAGE_IDS else 0
        return {
            "version": self.version,
            "identity": "Mộc",
            "persona_count": 1,
            "stage": STAGES[index]["id"],
            "stage_number": index + 1,
            "stage_count": len(STAGES),
            "stage_label": STAGES[index]["label"],
            "next_stage": STAGES[index + 1]["id"] if index + 1 < len(STAGES) else None,
            "updated_at": row["updated_at"] if isinstance(row, sqlite3.Row) else row[1],
            "progression": "human_review_required",
            "audio_perception": False,
            "automatic_stage_promotion": False,
        }

    def lesson(self) -> dict[str, Any]:
        profile = self.profile()
        stage = STAGES[profile["stage_number"] - 1]
        return {
            **profile,
            "goal": stage["goal"],
            "vocabulary": list(stage["vocabulary"]),
            "practice": list(stage["practice"]),
            "expression_rule": stage["expression_rule"],
            "scope_note": "Bài luyện văn bản; chưa nghe hoặc phân tích âm thanh giọng nói.",
        }

    def check_practice(self, expected: str, submitted: str) -> dict[str, Any]:
        target = _normalize_phrase(expected)
        attempt = _normalize_phrase(submitted)
        if not target:
            raise ValueError("MOC_SPEECH_EXPECTED_PHRASE_EMPTY")
        return {
            "correct": bool(attempt) and attempt == target,
            "expected": str(expected),
            "feedback": "Đúng rồi." if attempt == target else "Chưa khớp; Mộc thử lại từng âm hoặc từng từ nhé.",
            "stored_raw_attempt": False,
            "advances_stage": False,
        }

    def advance_stage(
        self, target_stage: str, *, reviewer: str, note: str, approved: bool = False
    ) -> dict[str, Any]:
        profile = self.profile()
        current = profile["stage"]
        if target_stage not in STAGE_IDS:
            raise ValueError("MOC_SPEECH_STAGE_UNKNOWN")
        next_stage = profile["next_stage"]
        if target_stage != next_stage:
            raise ValueError("MOC_SPEECH_STAGE_MUST_ADVANCE_ONE_STEP")
        if approved is not True:
            return {"status": "review_required", "stage": current, "proposed_stage": target_stage}
        reviewer_value = str(reviewer or "").strip()
        note_value = str(note or "").strip()
        if not reviewer_value or not note_value:
            raise ValueError("MOC_SPEECH_REVIEW_METADATA_REQUIRED")
        digest = hashlib.sha256(note_value.encode("utf-8")).hexdigest()
        self.db.execute(
            "UPDATE moc_speech_profile SET stage=?, updated_at=CURRENT_TIMESTAMP WHERE profile_id=1",
            (target_stage,),
        )
        self.db.execute(
            "INSERT INTO moc_speech_events(from_stage,to_stage,reviewer,note_sha256) VALUES(?,?,?,?)",
            (current, target_stage, reviewer_value[:120], digest),
        )
        self.db.commit()
        return {"status": "advanced", "from_stage": current, "stage": target_stage,
                "reviewer": reviewer_value[:120], "note_sha256": digest}

    def audit(self) -> dict[str, Any]:
        profile = self.profile()
        count = int(self.db.execute("SELECT COUNT(*) FROM moc_speech_events").fetchone()[0])
        return {
            "version": self.version,
            "profile": profile,
            "approved_transitions": count,
            "raw_practice_text_persisted": False,
            "automatic_stage_promotion": False,
        }
