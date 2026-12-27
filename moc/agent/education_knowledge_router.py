"""Deterministic router for Mộc's staged educational curriculum.

This module retrieves authored curriculum outlines only. It is not an
exhaustive knowledge base, a semantic proof engine, or an assessment/diagnostic
system. It uses existing curriculum modules without changing literary Store v1.2.
"""
from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from typing import Any, Mapping, Sequence

from .lifelong_knowledge_curriculum import LifelongKnowledgeCurriculum
from .preschool_curriculum import PreschoolCurriculumEngine
from .primary_curriculum import PrimaryCurriculumEngine
from .lower_secondary_curriculum import LowerSecondaryCurriculumEngine
from .upper_secondary_curriculum import UpperSecondaryCurriculumEngine
from .university_curriculum import UniversityCurriculumEngine


VERSION = "moc.education-router.v1"
REPOSITORY_BASE = "https://github.com/thandanh83-sys/JadeVerse/blob/main/"
MODULES = {
    "lifelong": "moc/agent/lifelong_knowledge_curriculum.py",
    "preschool": "moc/agent/preschool_curriculum.py",
    "primary": "moc/agent/primary_curriculum.py",
    "lower_secondary": "moc/agent/lower_secondary_curriculum.py",
    "upper_secondary": "moc/agent/upper_secondary_curriculum.py",
    "university": "moc/agent/university_curriculum.py",
}

_STAGE_ALIASES = {
    "babble": ("bap be", "am tiet dau tien", "tien ngon ngu"),
    "first_words": ("tu don", "tu dau tien", "goi ten"),
    "short_phrases": ("cum tu", "cau ngan", "ghep tu"),
    "preschool": ("mam non", "mau giao", "tre mam non"),
    "primary": ("tieu hoc",),
    "lower_secondary": ("thcs", "trung hoc co so", "cap 2"),
    "upper_secondary": ("thpt", "trung hoc pho thong", "cap 3"),
}
_ACADEMIC_CUES = (
    "bai hoc", "hoc ve", "kien thuc", "on tap", "chu de", "mon hoc",
    "bai tap", "luyen tap", "giai thich", "day minh", "hoc phan",
    "giao trinh", "de cuong", "phuong phap", "nghien cuu", "khoa hoc",
    "tom tat kien thuc", "he thong kien thuc",
)
_LEVEL_CUES = (
    "bap be", "tu don", "cum tu", "mam non", "mau giao", "tieu hoc",
    "thcs", "trung hoc co so", "thpt", "trung hoc pho thong",
    "dai hoc", "sinh vien", "lop ",
)
_INTERNAL_SYSTEM_CUES = (
    "moc duoc lap trinh", "moc duoc xay dung", "moc hoat dong nhu the nao",
    "ma nguon", "source code", "kien truc noi bo", "cau truc he thong",
    "runtime", "repository", "github", "api cua moc", "agent cua moc",
    "file code", "thu muc code", "trien khai moc", "co che noi bo",
    "quy trinh noi bo", "huong dan code", "cach moc duoc tao ra",
)
_LITERAL_LITERATURE_CUES = (
    "tho", "ca dao", "luc bat", "bai tho", "tac pham",
    "doan tho", "cau tho", "nha tho", "tac gia",
)
_INTERNAL_IMPLEMENTATION_CUES = (
    "moc duoc lap trinh", "moc duoc xay dung", "moc duoc tao ra",
    "moc hoat dong nhu the nao", "cach moc hoat dong", "cach tao ra moc",
    "cach lap trinh moc", "moc su dung api", "moc co su dung api",
    "moc duoc trien khai", "moc duoc cai dat",
    "ma nguon cua moc", "source code cua moc", "api noi bo cua moc",
    "kien truc noi bo cua moc", "cau truc repository jadeverse",
    "he thong noi bo cua moc", "runtime noi bo cua moc",
    "mo hinh noi bo cua moc", "moc dung cong nghe gi",
)
_STOP = {
    "va", "la", "cua", "cho", "trong", "mot", "nhung", "cac", "toi",
    "ban", "gi", "nao", "hay", "ve", "voi", "tu", "the", "nay", "do",
    "can", "minh", "giup", "moc", "lop", "nam", "dai", "hoc", "thcs",
    "thpt", "cap", "bai", "chu", "de", "mon", "kien", "thuc", "on",
    "tap", "giai", "thich", "day", "luyen", "phuong", "phap", "co",
    "so", "nhap", "mon", "can", "ban", "nang", "cao",
}

# Domain detection is intentionally explicit and conservative. Aliases are
# curriculum vocabulary, not a claim that every query in a domain is covered.
_DOMAIN_HINTS = (
    ("digital_computing_data_ai", (
        "tin hoc", "lap trinh", "thuat toan", "du lieu", "tri tue nhan tao",
        "machine learning", "hoc may", "co so du lieu", "may tinh", "python",
        "javascript", "phan mem", "mang may tinh",
    )),
    ("math_logic", (
        "toan hoc", "toan", "dai so", "giai tich", "ham so", "dao ham",
        "tich phan", "hinh hoc", "xac suat", "thong ke", "phan so",
        "phuong trinh", "bat phuong trinh", "logic", "to hop", "ma tran",
    )),
    ("science_inquiry", (
        "khoa hoc tu nhien", "vat ly", "vat li", "hoa hoc", "sinh hoc",
        "hoa hoc", "co hoc", "nhiet hoc", "dien hoc", "di truyen",
        "te bao", "he mat troi", "vu tru", "khi hau", "sinh thai",
        "anh sang", "bau troi", "nguyen tu", "phan tu", "phan ung hoa hoc",
        "bang tuan hoan", "quang hop", "ho hap", "nang luong", "van toc",
        "gia toc", "luc hoc", "dien truong", "tu truong", "song am",
        "ky thuat", "co khi", "dien tu", "cong nghe ky thuat", "xay dung",
    )),
    ("languages_intercultural", (
        "ngoai ngu", "tieng anh", "tieng phap", "tieng trung", "tieng nhat",
        "tieng han", "tieng duc", "tieng nga", "tieng tay ban nha",
        "dich thuat", "ngon ngu thu hai",
    )),
    ("literacy_literature_media", (
        "doc hieu", "van hoc", "truyen thong", "bao chi", "nghi luan",
        "thi phap", "the loai van hoc", "phan tich van ban",
    )),
    ("language_communication", (
        "tieng viet", "ngu phap", "tu vung", "ngu am", "am vi", "ngu dung",
        "viet hoc thuat", "giao tiep", "ngon ngu hoc",
    )),
    ("society_history_civics", (
        "lich su", "dia ly", "dia li", "cong dan", "xa hoi hoc",
        "chinh tri hoc", "phap luat", "luat hoc", "quan tri cong",
    )),
    ("health_wellbeing_safety", (
        "suc khoe", "dinh duong", "an toan", "tam ly hoc", "y sinh",
        "sinh ly hoc", "ve sinh", "cham soc suc khoe", "y hoc", "duoc hoc",
        "dieu duong", "y te", "y khoa",
    )),
    ("arts_design_creativity", (
        "my thuat", "mi thuat", "am nhac", "hoi hoa", "thiet ke",
        "sang tao", "kien truc", "nhiep anh", "dien anh",
    )),
    ("finance_economy_environment", (
        "tai chinh", "kinh te", "ke toan", "ngan hang", "doanh nghiep",
        "marketing", "moi truong", "phat trien ben vung", "kinh te luong",
    )),
    ("learning_research_ethics", (
        "hoc cach hoc", "tu hoc", "tu duy phan bien", "nghien cuu",
        "dao duc hoc thuat", "phuong phap luan", "liem chinh hoc thuat",
        "su pham", "giao duc", "day hoc",
    )),
)

_TRACK_DOMAIN = {
    "humanities_languages": "literacy_literature_media",
    "social_sciences_psychology": "society_history_civics",
    "law_public_policy": "society_history_civics",
    "business_economics": "finance_economy_environment",
    "mathematics_statistics": "math_logic",
    "natural_sciences": "science_inquiry",
    "computer_science_ai": "digital_computing_data_ai",
    "engineering_technology": "science_inquiry",
    "health_biomedical": "health_wellbeing_safety",
    "education_pedagogy": "learning_research_ethics",
    "agriculture_environment": "science_inquiry",
    "arts_media_design": "arts_design_creativity",
    "architecture_built_environment": "arts_design_creativity",
}

_UNIVERSITY_TRACK = {
    "language_communication": "humanities_languages",
    "literacy_literature_media": "humanities_languages",
    "math_logic": "mathematics_statistics",
    "science_inquiry": "natural_sciences",
    "society_history_civics": "social_sciences_psychology",
    "languages_intercultural": "humanities_languages",
    "digital_computing_data_ai": "computer_science_ai",
    "arts_design_creativity": "arts_media_design",
    "health_wellbeing_safety": "health_biomedical",
    "finance_economy_environment": "business_economics",
    "learning_research_ethics": "education_pedagogy",
}

_SUBJECT_IDS = {
    "primary": {
        "language_communication": "vietnamese",
        "literacy_literature_media": "vietnamese",
        "math_logic": "mathematics",
        "science_inquiry": None,
        "society_history_civics": "history_geography",
        "languages_intercultural": "foreign_language_1",
        "digital_computing_data_ai": "informatics_technology",
        "arts_design_creativity": "arts",
        "health_wellbeing_safety": "physical_education",
        "finance_economy_environment": "natural_social_science",
        "learning_research_ethics": "ethics",
    },
    "lower_secondary": {
        "language_communication": "literature",
        "literacy_literature_media": "literature",
        "math_logic": "mathematics",
        "science_inquiry": "natural_science",
        "society_history_civics": "history_geography",
        "languages_intercultural": "foreign_language_1",
        "digital_computing_data_ai": "informatics",
        "arts_design_creativity": "arts",
        "health_wellbeing_safety": "physical_education",
        "finance_economy_environment": "civic_education",
        "learning_research_ethics": "civic_education",
    },
    "upper_secondary": {
        "language_communication": "literature",
        "literacy_literature_media": "literature",
        "math_logic": "mathematics",
        "science_inquiry": "physics",
        "society_history_civics": "history",
        "languages_intercultural": "foreign_language_1",
        "digital_computing_data_ai": "informatics",
        "arts_design_creativity": "fine_arts",
        "health_wellbeing_safety": "physical_education",
        "finance_economy_environment": "economics_law",
        "learning_research_ethics": "experiential_career",
    },
}
_PRESCHOOL_AREA = {
    "language_communication": "language",
    "literacy_literature_media": "language",
    "math_logic": "cognition",
    "science_inquiry": "cognition",
    "society_history_civics": "social_emotional",
    "languages_intercultural": "language",
    "digital_computing_data_ai": "cognition",
    "arts_design_creativity": "aesthetic",
    "health_wellbeing_safety": "physical",
    "finance_economy_environment": "cognition",
    "learning_research_ethics": "learning_approach",
}


def normalize_query(value: str) -> str:
    text = str(value or "").replace("Đ", "D").replace("đ", "d")
    text = unicodedata.normalize("NFD", text).casefold()
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", text)).strip()


def _contains_phrase(query: str, phrase: str) -> bool:
    return bool(re.search(r"(?<![a-z0-9])" + re.escape(phrase) + r"(?![a-z0-9])", query))


def _text_values(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value] if value.strip() else []
    if isinstance(value, Mapping):
        output: list[str] = []
        for item in value.values():
            output.extend(_text_values(item))
        return output
    if isinstance(value, (list, tuple)):
        output = []
        for item in value:
            output.extend(_text_values(item))
        return output
    if isinstance(value, (int, float)):
        return [str(value)]
    return []


def _unit_search_text(unit: Mapping[str, Any]) -> str:
    keys = (
        "id", "title", "name", "stage_label", "domain_name", "area_label",
        "subject_name", "track_name", "topics", "concepts", "strands",
        "learning_outcomes", "outcomes", "example", "practice", "task",
        "check", "guide", "explanation", "description",
    )
    return " ".join(part for key in keys for part in _text_values(unit.get(key)))


def _normalise_unit(
    row: Mapping[str, Any],
    *,
    stage: str,
    stage_label: str,
    domain: str,
    domain_name: str,
    source_key: str,
) -> dict[str, Any]:
    item = dict(row)
    title = str(item.get("title") or item.get("name") or item.get("id") or "Học phần")
    concepts = (item.get("concepts") or item.get("topics") or item.get("strands")
                or item.get("objectives") or item.get("objective") or item.get("learning_objective") or [])
    outcomes = item.get("learning_outcomes") or item.get("outcomes") or item.get("developmental_goals") or []
    example = str(item.get("example") or item.get("demonstration") or item.get("illustration") or "")
    practice = str(item.get("practice") or item.get("task") or item.get("activity") or item.get("activities") or "")
    digest_payload = json.dumps(item, ensure_ascii=False, sort_keys=True, default=str, separators=(",", ":"))
    digest = hashlib.sha256(digest_payload.encode("utf-8")).hexdigest()
    path = MODULES[source_key]
    return {
        "id": str(item.get("id") or f"{stage}--{domain}"),
        "stage": str(item.get("stage") or stage),
        "stage_label": str(item.get("stage_label") or stage_label),
        "domain": domain,
        "domain_name": domain_name,
        "subject": item.get("subject"),
        "subject_name": item.get("subject_name"),
        "track": item.get("track"),
        "track_name": item.get("track_name"),
        "grade": item.get("grade"),
        "year": item.get("year"),
        "title": title,
        "concepts": _text_values(concepts),
        "learning_outcomes": _text_values(outcomes),
        "example": example,
        "practice": practice,
        "check": str(item.get("check") or item.get("assessment") or item.get("reflection_prompt") or ""),
        "guide": str(item.get("guide") or item.get("explanation") or item.get("caregiver_tip") or item.get("teacher_note") or ""),
        "assessment_policy": str(item.get("assessment_policy") or "human_review_required_no_automatic_mastery"),
        "source_path": path,
        "source_url": REPOSITORY_BASE + path,
        "unit_sha256": digest,
        "source_scope": "repository_authored_curriculum_outline_not_external_fact_verification",
        "raw_curriculum_fields": item,
    }


class EducationKnowledgeRouter:
    """Route explicit learning requests to staged, subject-aware curriculum data."""

    def __init__(self, curricula: Mapping[str, Any] | None = None) -> None:
        shared = curricula if isinstance(curricula, Mapping) else {}
        # LocalAgent injects the same instances used by SpeechDevelopmentEngine.
        # Standalone construction remains supported for tests and library callers.
        self.lifelong = shared.get("lifelong") or LifelongKnowledgeCurriculum()
        self.preschool = shared.get("preschool") or PreschoolCurriculumEngine()
        self.primary = shared.get("primary") or PrimaryCurriculumEngine()
        self.lower_secondary = shared.get("lower_secondary") or LowerSecondaryCurriculumEngine()
        self.upper_secondary = shared.get("upper_secondary") or UpperSecondaryCurriculumEngine()
        self.university = shared.get("university") or UniversityCurriculumEngine()
        self._domain_names = {row["id"]: row["name"] for row in self.lifelong.domains()}

    @staticmethod
    def _stage(query: str) -> tuple[str | None, dict[str, Any]]:
        grade = re.search(r"\blop\s*(12|11|10|[1-9])\b", query)
        if grade:
            number = int(grade.group(1))
            if number <= 5:
                return "primary", {"grade": number, "explicit": True}
            if number <= 9:
                return "lower_secondary", {"grade": number, "explicit": True}
            return "upper_secondary", {"grade": number, "explicit": True}
        year = re.search(r"\bdai hoc\s+nam\s*(1|2|3|4)\b", query)
        if not year:
            year = re.search(r"\bnam\s*(1|2|3|4)\s+dai hoc\b", query)
        if year:
            return "university", {"year": int(year.group(1)), "explicit": True}
        if "dai hoc" in query or "sinh vien" in query:
            return "university", {"year": None, "explicit": True}
        for stage, aliases in _STAGE_ALIASES.items():
            if any(_contains_phrase(query, alias) for alias in aliases):
                return stage, {"explicit": True}
        return None, {"explicit": False}

    @staticmethod
    def _domain(query: str) -> str | None:
        for domain, aliases in _DOMAIN_HINTS:
            if any(_contains_phrase(query, alias) for alias in aliases):
                return domain
        if any(_contains_phrase(query, alias) for alias in ("bap be", "tu don", "cum tu")):
            return "language_communication"
        return None

    @staticmethod
    def _subject_override(query: str, level: str | None, grade: int | None) -> str | None:
        if level == "upper_secondary":
            for key, aliases in (
                ("physics", ("vat ly", "vat li")), ("chemistry", ("hoa hoc",)),
                ("biology", ("sinh hoc",)), ("geography", ("dia ly", "dia li")),
                ("history", ("lich su",)), ("economics_law", ("kinh te va phap luat", "phap luat")),
                ("mathematics", ("toan", "dai so", "giai tich")),
                ("informatics", ("tin hoc", "lap trinh")),
                ("literature", ("ngu van", "van hoc", "ngu van")),
            ):
                if any(_contains_phrase(query, alias) for alias in aliases):
                    return key
        if level == "primary" and grade is not None and grade <= 3 and _contains_phrase(query, "khoa hoc"):
            return "natural_social_science"
        if level == "primary" and grade is not None and grade >= 4 and _contains_phrase(query, "khoa hoc"):
            return "science"
        return None

    @staticmethod
    def _is_internal_system_request(query: str) -> bool:
        if any(_contains_phrase(query, cue) for cue in _INTERNAL_SYSTEM_CUES):
            return True
        return "moc" in query and any(
            _contains_phrase(query, cue)
            for cue in ("lap trinh", "ma hoa", "viet code", "xay dung", "trien khai", "cai dat")
        )

    @staticmethod
    def _academic_signal(query: str, stage: str | None, domain: str | None) -> bool:
        if stage is not None or domain is not None:
            return True
        return any(_contains_phrase(query, cue) for cue in _ACADEMIC_CUES)

    @staticmethod
    def _is_literary_request(query: str, stage_explicit: bool) -> bool:
        if stage_explicit:
            return False
        return any(_contains_phrase(query, cue) for cue in _LITERAL_LITERATURE_CUES)

    @staticmethod
    def _score(query: str, unit: Mapping[str, Any]) -> tuple[float, int]:
        terms = {word for word in query.split() if len(word) > 1 and word not in _STOP}
        corpus = set(normalize_query(_unit_search_text(unit)).split())
        overlap = len(terms & corpus)
        phrase_bonus = sum(
            1 for phrase in ("dao ham", "tich phan", "xac suat", "phuong trinh", "doc hieu",
                             "tu duy phan bien", "tieng anh", "co so du lieu")
            if phrase in query and phrase in normalize_query(_unit_search_text(unit))
        )
        if not terms:
            return 0.0, overlap
        return overlap / len(terms) + min(phrase_bonus, 2) * 0.15, overlap

    def _collect(self, query: str, stage: str | None, info: Mapping[str, Any],
                 domain: str | None) -> tuple[list[dict[str, Any]], str]:
        rows: list[dict[str, Any]] = []
        source_key = "lifelong"
        if stage in {"babble", "first_words", "short_phrases"}:
            selected_domain = domain or "language_communication"
            for row in self.lifelong.units(stage=stage, domain=selected_domain):
                rows.append(_normalise_unit(row, stage=stage,
                    stage_label=str(row.get("stage_label") or stage),
                    domain=selected_domain, domain_name=self._domain_names[selected_domain],
                    source_key="lifelong"))
        elif stage == "preschool":
            area = _PRESCHOOL_AREA.get(domain or "")
            lessons = self.preschool.lessons(area=area)
            for row in lessons:
                rows.append(_normalise_unit(row, stage="preschool",
                    stage_label=str(row.get("stage_label") or "Mầm non"),
                    domain=domain or "learning_research_ethics",
                    domain_name=self._domain_names.get(domain or "learning_research_ethics", "Mầm non"),
                    source_key="preschool"))
            if not rows:
                for row in self.lifelong.units(stage="preschool", domain=domain):
                    rows.append(_normalise_unit(row, stage="preschool",
                        stage_label=str(row.get("stage_label") or "Mầm non"),
                        domain=str(domain), domain_name=self._domain_names[str(domain)],
                        source_key="lifelong"))
        elif stage in {"primary", "lower_secondary", "upper_secondary"}:
            engine = {
                "primary": self.primary,
                "lower_secondary": self.lower_secondary,
                "upper_secondary": self.upper_secondary,
            }[stage]
            grade = info.get("grade")
            subject = self._subject_override(query, stage, grade)
            if subject is None and domain is not None:
                subject = _SUBJECT_IDS.get(stage, {}).get(domain)
                if stage == "primary" and domain == "science_inquiry":
                    subject = "natural_social_science" if grade is not None and grade <= 3 else "science"
                elif stage == "upper_secondary" and domain == "science_inquiry":
                    # The upper-secondary curriculum separates physics, chemistry and biology.
                    subject = None
            units = engine.units(grade=grade, subject=subject)
            for row in units:
                row_domain = domain or self._domain_from_subject(str(row.get("subject") or ""))
                row_domain = row_domain or "learning_research_ethics"
                rows.append(_normalise_unit(row, stage=stage,
                    stage_label=str(row.get("grade_label") or f"Lớp {row.get('grade', grade or '')}"),
                    domain=row_domain,
                    domain_name=self._domain_names.get(row_domain, str(row.get("subject_name") or "Chương trình học")),
                    source_key=stage))
        elif stage == "university":
            year = info.get("year")
            track = self._university_track(query, domain)
            if track:
                units = self.university.units(year=year, track=track)
                track_name = next((x["name"] for x in self.university.tracks() if x["id"] == track), track)
                track_domain = domain or _TRACK_DOMAIN.get(track) or "learning_research_ethics"
                for row in units:
                    row = dict(row)
                    row["track_name"] = track_name
                    track_domain = domain or _TRACK_DOMAIN.get(track, "learning_research_ethics")
                    rows.append(_normalise_unit(row, stage=f"university_year{row['year']}",
                        stage_label=f"Đại học năm {row['year']}", domain=track_domain,
                        domain_name=self._domain_names.get(track_domain, track_name),
                        source_key="university"))
            elif year is not None:
                stage_id = f"university_year{year}"
                for row in self.lifelong.units(stage=stage_id, domain=domain):
                    rows.append(_normalise_unit(row, stage=str(row.get("stage") or stage_id),
                        stage_label=str(row.get("stage_label") or "Đại học"),
                        domain=str(row.get("domain") or domain),
                        domain_name=str(row.get("domain_name") or self._domain_names.get(str(domain), "Đại học")),
                        source_key="lifelong"))
        elif domain:
            for row in self.lifelong.units(domain=domain):
                rows.append(_normalise_unit(row, stage=str(row.get("stage") or ""),
                    stage_label=str(row.get("stage_label") or ""),
                    domain=domain, domain_name=self._domain_names[domain], source_key="lifelong"))
        return rows, source_key

    @staticmethod
    def _domain_from_subject(subject: str) -> str | None:
        mapping = {
            "vietnamese": "language_communication", "literature": "literacy_literature_media",
            "mathematics": "math_logic", "natural_social_science": "science_inquiry",
            "science": "science_inquiry", "natural_science": "science_inquiry",
            "physics": "science_inquiry", "chemistry": "science_inquiry", "biology": "science_inquiry",
            "history_geography": "society_history_civics", "history": "society_history_civics",
            "geography": "society_history_civics", "civic_education": "society_history_civics",
            "foreign_language_1": "languages_intercultural", "informatics": "digital_computing_data_ai",
            "informatics_technology": "digital_computing_data_ai", "technology": "digital_computing_data_ai",
            "arts": "arts_design_creativity", "music": "arts_design_creativity",
            "fine_arts": "arts_design_creativity", "physical_education": "health_wellbeing_safety",
            "economics_law": "finance_economy_environment", "ethics": "learning_research_ethics",
            "experiential_career": "learning_research_ethics",
        }
        return mapping.get(subject)

    @staticmethod
    def _university_track(query: str, domain: str | None) -> str | None:
        aliases = (
            ("engineering_technology", ("ky thuat", "dien tu", "co khi", "xay dung")),
            ("law_public_policy", ("luat hoc", "phap luat", "luat", "chinh sach cong", "quan tri cong")),
            ("social_sciences_psychology", ("xa hoi hoc", "tam ly hoc", "nhan hoc")),
            ("business_economics", ("quan tri kinh doanh", "kinh doanh", "tai chinh", "ke toan", "marketing")),
            ("mathematics_statistics", ("toan hoc", "thong ke", "toan va du lieu")),
            ("natural_sciences", ("vat ly", "vat li", "hoa hoc", "sinh hoc", "khoa hoc tu nhien")),
            ("computer_science_ai", ("khoa hoc may tinh", "lap trinh", "tri tue nhan tao", "ai", "du lieu", "tin hoc")),
            ("health_biomedical", ("y sinh", "khoa hoc suc khoe", "suc khoe", "y khoa", "y hoc", "duoc hoc", "dieu duong")),
            ("education_pedagogy", ("su pham", "giao duc", "phuong phap day hoc")),
            ("agriculture_environment", ("nong nghiep", "moi truong", "thuc pham", "chan nuoi", "trong trot")),
            ("arts_media_design", ("my thuat", "mi thuat", "thiet ke", "truyen thong", "nghe thuat")),
            ("architecture_built_environment", ("kien truc", "do thi", "xay dung")),
            ("humanities_languages", ("nhan van", "ngon ngu", "van hoc", "lich su", "dich thuat")),
        )
        for track, phrases in aliases:
            if any(_contains_phrase(query, phrase) for phrase in phrases):
                return track
        return _UNIVERSITY_TRACK.get(domain or "")

    def profile(self) -> dict[str, Any]:
        """Return the available curriculum inventory without claiming exhaustiveness."""
        return {
            "version": VERSION,
            "stage_count": self.lifelong.profile()["stage_count"],
            "domain_count": len(self._domain_names),
            "lifelong_unit_count": self.lifelong.profile()["unit_count"],
            "preschool_lesson_count": len(self.preschool.lessons()),
            "primary_grade_count": len(self.primary.grades()),
            "primary_unit_count": len(self.primary.units()),
            "lower_secondary_grade_count": len(self.lower_secondary.grades()),
            "lower_secondary_unit_count": len(self.lower_secondary.units()),
            "upper_secondary_grade_count": len(self.upper_secondary.grades()),
            "upper_secondary_unit_count": len(self.upper_secondary.units()),
            "university_track_count": len(self.university.tracks()),
            "university_unit_count": len(self.university.units()),
            "stages": self.lifelong.stages(),
            "domains": self.lifelong.domains(),
            "university_tracks": self.university.tracks(),
            "scope": "curriculum_maps_and_outlines_not_all_human_knowledge_or_complete_textbooks",
            "semantic_entailment": "not_proven",
            "automatic_mastery": False,
            "automatic_stage_promotion": False,
            "automatic_qualification": False,
        }

    def resolve(self, raw_query: str, *, limit: int = 3) -> dict[str, Any] | None:
        query = normalize_query(raw_query)
        if not query:
            return None
        if any(_contains_phrase(query, cue) for cue in _INTERNAL_IMPLEMENTATION_CUES):
            return None
        stage, info = self._stage(query)
        domain = self._domain(query)
        if not self._academic_signal(query, stage, domain):
            return None
        if self._is_literary_request(query, bool(info.get("explicit"))):
            return None
        if stage in {"babble", "first_words", "short_phrases"} and domain is None:
            domain = "language_communication"
        if domain is None and stage is None:
            return None
        # A bare university-level request has no subject/year anchor. Do not
        # silently substitute an arbitrary track or return unrelated courses.
        if (stage == "university" and info.get("year") is None and domain is None
                and self._university_track(query, domain) is None):
            return {
                "version": VERSION, "status": "no_curriculum_match",
                "query": str(raw_query), "stage": stage, "domain": None,
                "units": [], "route": "educational_curriculum",
                "semantic_entailment": "not_proven",
            }

        rows, source_key = self._collect(query, stage, info, domain)
        if not rows:
            return {
                "version": VERSION, "status": "no_curriculum_match",
                "query": str(raw_query), "stage": stage, "domain": domain,
                "units": [], "route": "educational_curriculum",
                "semantic_entailment": "not_proven",
            }

        ranked = []
        for row in rows:
            score, overlap = self._score(query, row)
            ranked.append((score, overlap, row))
        preferred_university_track = (
            self._university_track(query, domain) if stage == "university" else None
        )
        ranked.sort(key=lambda item: (
            0 if preferred_university_track and item[2].get("track") == preferred_university_track else 1,
            -item[0],
            -item[1],
            item[2]["id"],
        ))
        explicit_level = bool(info.get("explicit"))
        grade_only_overview = stage in {"primary", "lower_secondary", "upper_secondary"} and info.get("grade") is not None and domain is None
        if grade_only_overview:
            # Present a small cross-subject sample, not hundreds of units.
            selected = []
            seen_subjects = set()
            for _, _, row in ranked:
                subject = str(row.get("subject") or row.get("domain"))
                if subject not in seen_subjects:
                    selected.append(row)
                    seen_subjects.add(subject)
                if len(selected) >= min(limit, 4):
                    break
        elif domain is not None:
            selected = [row for score, overlap, row in ranked if overlap > 0 or score > 0][:limit]
        else:
            selected = [row for score, overlap, row in ranked if overlap > 0 or score > 0][:limit]
        if not selected and explicit_level:
            selected = [row for _, _, row in ranked[:limit]]
        if not selected:
            return {
                "version": VERSION, "status": "no_relevant_unit",
                "query": str(raw_query), "stage": stage, "domain": domain,
                "units": [], "route": "educational_curriculum",
                "semantic_entailment": "not_proven",
            }
        return {
            "version": VERSION, "status": "matched",
            "query": str(raw_query), "stage": stage, "stage_info": dict(info),
            "domain": domain, "domain_name": self._domain_names.get(domain or "", ""),
            "units": selected, "route": "educational_curriculum",
            "source_module_count": len({row["source_path"] for row in selected}),
            "semantic_entailment": "not_proven",
            "scope": "repository_curriculum_outline_only_not_exhaustive_knowledge",
            "automatic_mastery": False,
            "automatic_stage_promotion": False,
            "automatic_qualification": False,
            "source_is_external_verification": False,
        }
