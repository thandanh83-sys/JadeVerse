"""Federated retrieval adapter for Mộc.

Keeps the frozen Store v1.2 literary scorer as the only literary ranker.
Internal repository files and conversation turns are returned in isolated
EvidencePack lanes and can never be promoted into literary evidence. The
canonical result stream orders evidence lanes first; score comparisons remain
within each lane because their score scales are intentionally incomparable.
"""
from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from time import perf_counter
from pathlib import PurePosixPath
from typing import Any, Mapping

from .language import normalize_text, tokenize_text
from .store import (
    EPS, bm25_mml_scores, levenshtein_score, levenshtein_similarity, q10,
    simhash64, simhash_similarity, NO_VERIFIED_RELATIONSHIP,
)

MAX_LITERARY = 8
MAX_INTERNAL = 8
MAX_CONVERSATION = 5
# Scan a bounded long-history window, then retain only the best five turns.
MAX_CONVERSATION_SCAN = 1_000
MAX_UNIFIED_RESULTS = MAX_LITERARY + MAX_INTERNAL + MAX_CONVERSATION
MAX_QUERY_VARIANTS = 3


def _preserved_phrase_tokens(value: str) -> list[str]:
    """Return the Store-tokenized words while preserving Vietnamese accents."""
    normalized = unicodedata.normalize("NFC", str(value or "")).lower()
    folded_kept = set(tokenize_text(normalized))
    return [
        token for token in re.findall(r"[^\W_]+", normalized, flags=re.UNICODE)
        if normalize_text(token) in folded_kept
    ]


def _body_phrase_matches(query: str, document: str) -> bool:
    query_has_diacritics = any(ord(char) > 127 for char in query)
    if query_has_diacritics:
        needle = _preserved_phrase_tokens(query)
        haystack = _preserved_phrase_tokens(document)
    else:
        needle = tokenize_text(query)
        haystack = tokenize_text(document)
    if not needle:
        return False
    width = len(needle)
    return any(
        haystack[index:index + width] == needle
        for index in range(max(0, len(haystack) - width + 1))
    )


def _character_ngram_jaccard(left: str, right: str, n: int = 3) -> float:
    """Candidate-only title similarity; never contributes a Store ranking score."""
    left_text = normalize_text(left).replace(" ", "")
    right_text = normalize_text(right).replace(" ", "")
    if not left_text or not right_text or len(left_text) < n or len(right_text) < n:
        return 0.0
    left_grams = {left_text[index:index + n] for index in range(len(left_text) - n + 1)}
    right_grams = {right_text[index:index + n] for index in range(len(right_text) - n + 1)}
    union = left_grams | right_grams
    return len(left_grams & right_grams) / max(len(union), 1)


RELATIONSHIP_QUERY = re.compile(
    r"\b(lien he|quan he|relationship|path|duong di|ket noi|graph|do thi)\b"
)
IDENTIFIER = re.compile(r"\b[A-Za-z_][A-Za-z0-9_]{2,}\b")
FOLLOW_UP_QUERY = re.compile(
    r"\b(con|ba|ong|ay|do|nua|them|khac|tiep|another|other|those|that|them|it)\b"
)
GENERIC_RETRIEVAL_TERMS = frozenset({
    "tac", "pham", "bai", "tho", "van", "noi", "dung", "tim",
    "thong", "tin", "danh", "gia", "toan", "lay", "xuat", "ban",
    "nguoi", "hinh", "anh", "qua", "so", "sanh", "tap", "the",
    "loai", "con", "ba", "voi", "nua", "khac", "mot", "nhung", "cac", "ii",
})


AUTHOR_UNCERTAINTY_MARKERS = (
    "quy thuoc", "tranh luan", "chua xac dinh", "nghi van",
    "tac pham duoc gan", "gan cho", "attributed", "disputed",
    "uncertain", "possibly", "traditional attribution", "contested",
)


def _author_attribution_uncertain(author: Any, status: Any = "") -> bool:
    normalized = normalize_text(f"{author or ''} {status or ''}")
    return any(marker in normalized for marker in AUTHOR_UNCERTAINTY_MARKERS)


def normalize_path(value: Any) -> str:
    """Portable lookup key; original path is always retained separately."""
    raw = str(value or "").strip().replace("\\", "/")
    if not raw:
        return ""
    raw = re.sub(r"/+", "/", raw)
    while raw.startswith("./"):
        raw = raw[2:]
    raw = re.sub(r"/\./", "/", raw)
    raw = raw.rstrip("/") if raw not in {"/"} else raw
    # Preserve case: case-sensitive filesystems may contain distinct paths
    # such as SRC/Readme.md and src/Readme.md. Callers retain original paths.
    return raw


def path_parts(value: Any) -> tuple[str, str, str, str]:
    normalized = normalize_path(value)
    if not normalized:
        return "", "", "", ""
    path = PurePosixPath(normalized)
    filename = path.name
    extension = path.suffix.casefold()
    directory = "" if str(path.parent) == "." else str(path.parent)
    return normalized, filename, extension or "[no-extension]", directory


def _json_object(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    try:
        parsed = json.loads(value or "{}") if isinstance(value, str) else {}
    except (TypeError, ValueError, json.JSONDecodeError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _stable_work_id(raw: Mapping[str, Any], fallback: str = "") -> str:
    """Normalize source IDs that may themselves be stored as path#id."""
    for key in ("_moc_source_id", "workId", "work_id", "id"):
        value = str(raw.get(key) or "").strip()
        if value:
            return value.rsplit("#", 1)[-1]
    return str(fallback or "").strip().rsplit("#", 1)[-1]


def _first_string(raw: Mapping[str, Any], keys: tuple[str, ...]) -> str:
    for key in keys:
        value = raw.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def _path_field(raw_json: Any, keys: tuple[str, ...]) -> str:
    return normalize_path(_first_string(_json_object(raw_json), keys))


def _internal_path_field(value: Any, part: str) -> str:
    _normalized, filename, _extension, directory = path_parts(value)
    return {"path": _normalized, "filename": filename, "directory": directory}.get(part, "")


def _aliases(raw: Mapping[str, Any], stored: Any = "") -> list[str]:
    value = raw.get("aliases", raw.get("alias", stored or []))
    if isinstance(value, str):
        values = value.split("|")
    elif isinstance(value, list):
        values = value
    else:
        values = []
    return list(dict.fromkeys(
        str(item).strip() for item in values
        if isinstance(item, str) and item.strip()
    ))


class UnifiedCandidateMerger:
    """Merge branch hits by (source_store, canonical_id), retaining provenance."""

    @staticmethod
    def merge(*lanes: list[dict[str, Any]]) -> list[dict[str, Any]]:
        merged: dict[tuple[str, str], dict[str, Any]] = {}
        for lane in lanes:
            for candidate in lane:
                key = (
                    str(candidate.get("source_store") or ""),
                    str(candidate.get("canonical_id") or ""),
                )
                if not all(key):
                    continue
                current = merged.get(key)
                if current is None:
                    current = dict(candidate)
                    current["matched_branches"] = list(dict.fromkeys(candidate.get("matched_branches", [])))
                    current["provenance"] = list(dict.fromkeys(candidate.get("provenance", [])))
                    merged[key] = current
                    continue
                old_tier = int(current.get("tier", 99))
                new_tier = int(candidate.get("tier", 99))
                old_score = float(current.get("score", 0.0))
                new_score = float(candidate.get("score", 0.0))
                if new_tier < old_tier or (new_tier == old_tier and new_score > old_score):
                    current["match_type"] = candidate.get("match_type", current.get("match_type"))
                    current["record"] = candidate.get("record", current.get("record"))
                current["tier"] = min(old_tier, new_tier)
                current["score"] = max(old_score, new_score)
                current["matched_branches"] = list(dict.fromkeys(
                    current.get("matched_branches", []) + candidate.get("matched_branches", [])
                ))
                current["provenance"] = list(dict.fromkeys(
                    current.get("provenance", []) + candidate.get("provenance", [])
                ))
                for field in (
                    "source_path", "repository_path", "content_path", "metadata_path",
                    "matched_author", "attribution_status", "answer_qualification",
                ):
                    if not current.get(field) and candidate.get(field):
                        current[field] = candidate[field]
        return list(merged.values())


def _requested_source_types(query: str) -> tuple[str, ...]:
    """Detect explicitly requested source facets without changing retrieval scores."""
    normalized = normalize_text(query)
    patterns = {
        "assessment": ("danh gia", "nhan xet"),
        "text": ("toan van", "van ban", "nguyen van", "noi dung day du"),
        "catalog": ("danh muc", "muc luc"),
    }
    found: list[tuple[int, str]] = []
    for source_type, phrases in patterns.items():
        positions = [normalized.find(phrase) for phrase in phrases if normalized.find(phrase) >= 0]
        if positions:
            found.append((min(positions), source_type))
    return tuple(source_type for _, source_type in sorted(found))


def _literary_source_type(item: Mapping[str, Any]) -> str:
    path = str(
        item.get("source_path") or item.get("repository_path")
        or item.get("canonical_id") or ""
    ).replace("\\", "/").casefold()
    path = "/" + path.lstrip("/")
    if "/phan-loai/" in path:
        return "classification"
    if "/van-ban/" in path:
        return "text"
    if "/danh-gia/" in path:
        return "assessment"
    if "/danh-muc" in path:
        return "catalog"
    return "other"


def _source_record_priority(
    item: Mapping[str, Any], requested_source_types: tuple[str, ...] = ()
) -> int:
    source_type = _literary_source_type(item)
    if source_type in requested_source_types:
        return requested_source_types.index(source_type)
    default_priority = {
        "text": 0, "assessment": 1, "catalog": 2,
        "classification": 3, "other": 4,
    }
    return len(requested_source_types) + default_priority[source_type]


def _collapse_literary_records(
    items: list[dict[str, Any]],
    work_identity: Any,
    requested_source_types: tuple[str, ...] = (),
) -> list[dict[str, Any]]:
    """Deduplicate by work normally; preserve requested source facets when explicit."""
    def candidate_key(item: Mapping[str, Any]) -> tuple[Any, ...]:
        return (
            0 if "exact_path" in item.get("matched_branches", []) else 1,
            _source_record_priority(item, requested_source_types),
            int(item.get("tier", 99)),
            -q10(float(item.get("score", 0.0)), 6),
            str(item.get("canonical_id") or ""),
        )

    def keep_best(target: dict[Any, dict[str, Any]], key: Any, item: dict[str, Any]) -> None:
        current = target.get(key)
        if current is None or candidate_key(item) < candidate_key(current):
            target[key] = item

    if len(requested_source_types) >= 2:
        allowed_types = set(requested_source_types)
        # The canonical catalogue entry anchors identity/metadata when a user
        # explicitly asks for both the assessment and the full text.
        if {"assessment", "text"}.issubset(allowed_types):
            allowed_types.add("catalog")
        best_by_work_source: dict[tuple[str, str], dict[str, Any]] = {}
        for item in items:
            source_type = _literary_source_type(item)
            exact_path = "exact_path" in item.get("matched_branches", [])
            if source_type in allowed_types:
                key = (work_identity(item), source_type)
            elif exact_path:
                key = (work_identity(item), "exact:" + str(item.get("canonical_id") or ""))
            else:
                continue
            keep_best(best_by_work_source, key, item)
        return list(best_by_work_source.values())

    best_by_work: dict[str, dict[str, Any]] = {}
    for item in items:
        keep_best(best_by_work, work_identity(item), item)
    return list(best_by_work.values())


class UnifiedRetrieval:
    """Combines Mộc's existing literary pipeline with isolated local-file/context lanes."""

    def __init__(
        self,
        connection: sqlite3.Connection,
        literary_index: Any,
        feedback_counts_provider: Any = None,
        now_provider: Any = None,
        *,
        datahub_ablation: bool = False,
    ):
        self.db = connection
        self.index = literary_index
        self.feedback_counts_provider = feedback_counts_provider
        self.now_provider = now_provider
        # The normal constructor is always ON. The only OFF path is an
        # explicit, immutable evaluation instance created for paired CI.
        self._include_datahub_metadata = not bool(datahub_ablation)
        self.last_datahub_query_constraints: list[str] = []
        self.last_datahub_metadata_candidate_ids: list[str] = []
        self._datahub_metadata_snapshot: dict[str, Any] | None = None
        self._ensure_schema()

    @property
    def include_datahub_metadata(self) -> bool:
        """Read-only policy: ON by default; OFF only on an explicit CI ablation instance."""
        return self._include_datahub_metadata

    def _ensure_schema(self) -> None:
        knowledge_columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")
        }
        for name in ("source_path_norm", "content_path_norm", "metadata_path_norm"):
            if name not in knowledge_columns:
                self.db.execute(f"ALTER TABLE knowledge ADD COLUMN {name} TEXT NOT NULL DEFAULT ''")
        file_columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(internal_files)")
        }
        for name in ("path_norm", "filename_norm", "directory_norm"):
            if name not in file_columns:
                self.db.execute(f"ALTER TABLE internal_files ADD COLUMN {name} TEXT NOT NULL DEFAULT ''")
        self.db.create_function(
            "moc_source_path_norm", 1,
            lambda value: _path_field(value, (
                "_moc_source_path", "_moc_repo_path", "source_path", "sourcePath", "sourceFile", "filePath", "file", "path"
            )), deterministic=True,
        )
        self.db.create_function(
            "moc_content_path_norm", 1,
            lambda value: _path_field(value, (
                "content_path", "contentPath", "contentFile", "textFile", "text_path", "textPath",
                "textRecordFile", "text_record_file"
            )), deterministic=True,
        )
        self.db.create_function(
            "moc_metadata_path_norm", 1,
            lambda value: _path_field(value, (
                "metadata_path", "metadataPath", "metadataFile", "metadata_file"
            )), deterministic=True,
        )
        self.db.create_function(
            "moc_internal_path_norm", 1,
            lambda value: _internal_path_field(value, "path"), deterministic=True,
        )
        self.db.create_function(
            "moc_internal_filename_norm", 1,
            lambda value: _internal_path_field(value, "filename"), deterministic=True,
        )
        self.db.create_function(
            "moc_internal_directory_norm", 1,
            lambda value: _internal_path_field(value, "directory"), deterministic=True,
        )
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS moc_datahub_revision(
              singleton INTEGER PRIMARY KEY CHECK(singleton=1),
              revision INTEGER NOT NULL DEFAULT 0
            );
            INSERT OR IGNORE INTO moc_datahub_revision(singleton,revision) VALUES(1,0);
            CREATE TRIGGER IF NOT EXISTS trg_moc_datahub_revision_insert
            AFTER INSERT ON knowledge
            BEGIN
                UPDATE moc_datahub_revision SET revision=revision+1 WHERE singleton=1;
            END;
            CREATE TRIGGER IF NOT EXISTS trg_moc_datahub_revision_update
            AFTER UPDATE ON knowledge
            BEGIN
                UPDATE moc_datahub_revision SET revision=revision+1 WHERE singleton=1;
            END;
            CREATE TRIGGER IF NOT EXISTS trg_moc_datahub_revision_delete
            AFTER DELETE ON knowledge
            BEGIN
                UPDATE moc_datahub_revision SET revision=revision+1 WHERE singleton=1;
            END;
            CREATE INDEX IF NOT EXISTS idx_knowledge_source_path_norm ON knowledge(source_path_norm);
            CREATE INDEX IF NOT EXISTS idx_knowledge_content_path_norm ON knowledge(content_path_norm);
            CREATE INDEX IF NOT EXISTS idx_knowledge_metadata_path_norm ON knowledge(metadata_path_norm);
            CREATE INDEX IF NOT EXISTS idx_internal_files_path_norm ON internal_files(path_norm);
            CREATE INDEX IF NOT EXISTS idx_internal_files_filename_norm ON internal_files(filename_norm);
            CREATE INDEX IF NOT EXISTS idx_internal_files_directory_norm ON internal_files(directory_norm);

            CREATE TRIGGER IF NOT EXISTS trg_unified_knowledge_paths_insert
            AFTER INSERT ON knowledge
            BEGIN
                UPDATE knowledge SET
                    source_path_norm=moc_source_path_norm(NEW.raw_json),
                    content_path_norm=moc_content_path_norm(NEW.raw_json),
                    metadata_path_norm=moc_metadata_path_norm(NEW.raw_json)
                WHERE id=NEW.id;
            END;
            CREATE TRIGGER IF NOT EXISTS trg_unified_knowledge_paths_update
            AFTER UPDATE OF raw_json ON knowledge
            BEGIN
                UPDATE knowledge SET
                    source_path_norm=moc_source_path_norm(NEW.raw_json),
                    content_path_norm=moc_content_path_norm(NEW.raw_json),
                    metadata_path_norm=moc_metadata_path_norm(NEW.raw_json)
                WHERE id=NEW.id;
            END;
            CREATE TRIGGER IF NOT EXISTS trg_unified_internal_path_insert
            AFTER INSERT ON internal_files
            BEGIN
                UPDATE internal_files SET
                    path_norm=moc_internal_path_norm(NEW.path),
                    filename_norm=moc_internal_filename_norm(NEW.path),
                    directory_norm=moc_internal_directory_norm(NEW.path)
                WHERE path=NEW.path;
            END;
            CREATE TRIGGER IF NOT EXISTS trg_unified_internal_path_update
            AFTER UPDATE OF path ON internal_files
            BEGIN
                UPDATE internal_files SET
                    path_norm=moc_internal_path_norm(NEW.path),
                    filename_norm=moc_internal_filename_norm(NEW.path),
                    directory_norm=moc_internal_directory_norm(NEW.path)
                WHERE path=NEW.path;
            END;
        """)
        for row in self.db.execute("SELECT id,raw_json FROM knowledge").fetchall():
            raw = _json_object(row["raw_json"])
            source = _first_string(raw, (
                "_moc_source_path", "_moc_repo_path", "source_path", "sourcePath", "sourceFile",
                "filePath", "file", "path",
            ))
            content = _first_string(raw, (
                "content_path", "contentPath", "contentFile", "textFile",
                "text_path", "textPath", "textRecordFile", "text_record_file",
            ))
            metadata = _first_string(raw, (
                "metadata_path", "metadataPath", "metadataFile",
                "metadata_file", "file",
            ))
            self.db.execute("""
                UPDATE knowledge SET source_path_norm=?,content_path_norm=?,metadata_path_norm=?
                WHERE id=?
            """, (normalize_path(source), normalize_path(content),
                  normalize_path(metadata), row["id"]))
        for row in self.db.execute("SELECT path FROM internal_files").fetchall():
            normalized, filename, _extension, directory = path_parts(row["path"])
            self.db.execute("""
                UPDATE internal_files SET path_norm=?,filename_norm=?,directory_norm=?
                WHERE path=?
            """, (normalized, filename, directory, row["path"]))
        self.db.commit()

    @staticmethod
    def route_query(query: str) -> dict[str, Any]:
        raw = str(query or "").strip()
        internal_requested = "/" in raw or "\\" in raw
        relationship = bool(RELATIONSHIP_QUERY.search(normalize_text(raw)))
        variants = [raw] if raw else []
        if raw and not internal_requested:
            comparison_parts = re.split(r"\s+(?:and|và|or|hoặc)\s+", raw, flags=re.IGNORECASE)
            if len(comparison_parts) > 1 and re.search(r"so sanh|doi chieu|compare", normalize_text(raw)):
                comparison_parts[0] = re.sub(
                    r"^\s*(?:so\s+s(?:á|a)nh|đối\s+chiếu|doi\s+chieu|compare)\s+",
                    "", comparison_parts[0], flags=re.IGNORECASE,
                )
                variants.extend(part.strip() for part in comparison_parts if part.strip())
            else:
                variants.extend(part.strip() for part in re.split(r"[;,，]", raw) if part.strip())
        unique: list[str] = []
        seen: set[str] = set()
        for variant in variants:
            key = normalize_text(variant)
            if key and key not in seen:
                unique.append(variant)
                seen.add(key)
            if len(unique) >= MAX_QUERY_VARIANTS:
                break
        return {
            "internal_file_branch": internal_requested,
            "relationship_mode": relationship,
            "graph_hops": 3 if relationship else 2,
            "query_variants": unique,
            "max_query_variants": MAX_QUERY_VARIANTS,
        }

    @staticmethod
    def _passes_query_evidence_gate(
        item: dict[str, Any],
        query_variants: list[str],
        *,
        relationship_mode: bool = False,
    ) -> bool:
        """Reject lexical noise without changing Store v1.2 scores or order.

        Exact anchors and aliases remain admissible. Graph-only neighbours are
        admitted only for explicit relationship queries; typo fallback remains
        available as a lower tier. Other candidates must match at least one
        specific query term (two when the query has three or more specific terms).
        """
        branches = set(item.get("matched_branches", []))
        record = item.get("record", {})
        if not isinstance(record, Mapping):
            record = {}

        source_path = str(
            item.get("source_path") or item.get("repository_path")
            or item.get("canonical_id") or ""
        ).replace("\\", "/").casefold()
        query_specificity = max(
            (len(set(tokenize_text(variant)) - GENERIC_RETRIEVAL_TERMS)
             for variant in query_variants),
            default=0,
        )
        if "/tu-dien/" in ("/" + source_path.lstrip("/")) and query_specificity >= 4:
            # Dictionary entries may answer short lexical lookups, but must not
            # masquerade as literary source evidence for a multi-token verse.
            return False

        # Only genuinely exact anchors bypass lexical evidence checks.
        # Store exact-score candidates can also arise from a title embedded in
        # a longer query (e.g. "Truyện Kiều tập 99"), so verify the whole query.
        if branches & {"exact_path", "datahub_exact_id", "datahub_exact_title"}:
            return True
        if item.get("match_type") == "exact_alias":
            return True
        if "body_phrase" in branches:
            record_text = " ".join(
                str(record.get(key) or "") for key in ("title", "author", "body")
            )
            return any(
                _body_phrase_matches(variant, record_text)
                for variant in query_variants
            )
        if "exact" in branches:
            exact_values = {
                normalize_text(str(item.get("canonical_id") or "").rsplit("#", 1)[-1].replace("-", " ")),
                normalize_text(str(record.get("title") or "")),
            }
            if any(normalize_text(value) in exact_values for value in query_variants if normalize_text(value)):
                return True
        if relationship_mode and "verified_graph" in branches and not (
            branches & {"bm25_mml", "metadata_jaccard", "partial_title", "levenshtein", "alias"}
        ):
            return True
        # Exact metadata phrases are valid structured constraints. Partial
        # title phrases and record-kind labels are not sufficient evidence.
        if branches & {
            "datahub_author", "datahub_genre", "datahub_edition",
            "datahub_status", "datahub_script", "datahub_form",
            "datahub_disputed_author",
        }:
            return True
        # Multiple exact title phrases joined by "and/và" are a comparison,
        # not a partial-title false positive such as "Truyện Kiều tập 99".
        if "datahub_title" in branches and re.search(
            r"\b(?:and|va)\b", normalize_text(" ".join(query_variants))
        ):
            return True
        if "levenshtein" in branches:
            title_norm = normalize_text(str(record.get("title") or ""))
            id_norm = normalize_text(
                str(item.get("canonical_id") or "").rsplit("#", 1)[-1].replace("-", " ")
            )
            typo_similarity = max(
                levenshtein_similarity(normalize_text(variant), candidate)
                for variant in query_variants
                for candidate in (title_norm, id_norm)
                if candidate
            ) if any((title_norm, id_norm)) else 0.0
            return typo_similarity >= 0.80
        if "bm25_mml" in branches and not (
            branches & {"exact", "exact_path", "exact_alias", "datahub_exact_id", "datahub_exact_title"}
        ):
            # A partial lexical hit can contain one typo in an otherwise exact
            # short title. Admit it only when character trigrams strongly match
            # the title; this is candidate validation, not a score or Lev bonus.
            for variant in query_variants:
                specific_tokens = set(tokenize_text(variant)) - GENERIC_RETRIEVAL_TERMS
                if 2 <= len(specific_tokens) <= 3 and _character_ngram_jaccard(
                    variant, str(record.get("title") or "")
                ) >= 0.60:
                    return True
        record_text = " ".join(
            str(record.get(key) or "") for key in ("title", "author", "body")
        )
        for variant in query_variants:
            query_tokens = set(tokenize_text(variant))
            specific_ascii = query_tokens - GENERIC_RETRIEVAL_TERMS
            if not specific_ascii:
                continue
            # Store v1.2 deliberately folds accents for BM25. This admission
            # check restores Vietnamese tone distinctions so "trắng" cannot
            # be treated as "trăng" merely because their folded forms collide.
            tone_aware = any(ord(char) > 127 for char in variant)
            if tone_aware:
                variant_tokens = {
                    token for token in re.findall(
                        r"[^\W_]+", unicodedata.normalize("NFC", variant).casefold(),
                        flags=re.UNICODE,
                    )
                    if normalize_text(token) in specific_ascii
                }
                record_tokens = set(re.findall(
                    r"[^\W_]+", unicodedata.normalize("NFC", record_text).casefold(),
                    flags=re.UNICODE,
                ))
                # If a folded spelling exists in the record, its Vietnamese
                # tone/diacritic form must match exactly. This blocks trắng/trăng,
                # đêm/đếm and mây/mấy collisions even when other words overlap.
                folded_record_tokens: dict[str, set[str]] = {}
                for token in record_tokens:
                    folded_record_tokens.setdefault(normalize_text(token), set()).add(token)
                for query_token in variant_tokens:
                    matching_forms = folded_record_tokens.get(normalize_text(query_token), set())
                    if matching_forms and query_token not in matching_forms:
                        return False
                # For phrase-like Vietnamese queries, require adjacent token
                # evidence as well as a bag-of-words overlap. This prevents
                # unrelated poems mentioning "trăng" elsewhere from matching
                # a clue whose actual phrase is "thân em vừa trắng...".
                phrase_tokens = re.findall(
                    r"[^\W_]+", unicodedata.normalize("NFC", variant).casefold(),
                    flags=re.UNICODE,
                )
                document_phrase_tokens = re.findall(
                    r"[^\W_]+", unicodedata.normalize("NFC", record_text).casefold(),
                    flags=re.UNICODE,
                )
                if len(phrase_tokens) >= 4:
                    query_bigrams = set(zip(phrase_tokens, phrase_tokens[1:]))
                    document_bigrams = set(zip(document_phrase_tokens, document_phrase_tokens[1:]))
                    minimum_bigrams = max(2, (len(query_bigrams) + 2) // 3)
                    if len(query_bigrams & document_bigrams) < minimum_bigrams:
                        continue
            else:
                variant_tokens = specific_ascii
                record_tokens = set(tokenize_text(record_text))
                phrase_tokens = tokenize_text(variant)
                document_phrase_tokens = tokenize_text(record_text)
                if len(phrase_tokens) >= 4:
                    query_bigrams = set(zip(phrase_tokens, phrase_tokens[1:]))
                    document_bigrams = set(zip(
                        document_phrase_tokens, document_phrase_tokens[1:]
                    ))
                    minimum_bigrams = max(2, (len(query_bigrams) + 1) // 2)
                    if len(query_bigrams & document_bigrams) < minimum_bigrams:
                        continue
            overlap = len(variant_tokens & record_tokens)
            required = (
                len(variant_tokens) if len(variant_tokens) <= 3
                else max(3, (len(variant_tokens) + 1) // 2)
            )
            if overlap >= required:
                return True
        return False

    def _contextual_query_variants(
        self, query: str, evidence_ids: list[Any]
    ) -> tuple[list[str], str]:
        """Build bounded follow-up subqueries from structured prior evidence."""
        variants = [str(query or "").strip()]
        wanted = {
            str(value or "").strip().rsplit("#", 1)[-1]
            for value in evidence_ids[:5]
            if str(value or "").strip()
        }
        if not wanted:
            return [value for value in variants if value], ""

        rows = self.db.execute(
            "SELECT id,title,author,raw_json FROM knowledge ORDER BY id"
        ).fetchall()
        titles: list[str] = []
        authors: list[str] = []
        for row in rows:
            raw = _json_object(row["raw_json"])
            stable_ids = {
                str(row["id"]).rsplit("#", 1)[-1],
                _stable_work_id(raw),
            }
            if not (wanted & stable_ids):
                continue
            title = str(row["title"] or "").strip()
            author = str(row["author"] or raw.get("author") or "").strip()
            if title and title not in titles:
                titles.append(title)
            author_norm = normalize_text(author)
            # Do not turn a disputed/qualified attribution into a hard
            # author constraint for later turns. Other verified records for
            # the same referenced works may still establish a clear author.
            uncertain_author = any(marker in author_norm for marker in (
                "quy thuoc", "tranh luan", "chua xac dinh", "nghi van",
            ))
            if author and not uncertain_author and author not in authors:
                authors.append(author)

        # "Other works by this author" needs an author anchor. Pronoun
        # questions about the referenced work ("who wrote it?", "how many
        # lines?") must stay anchored to that work and must not fan out to
        # every other title by the same author.
        is_other_work_followup = bool(re.search(
            r"\b(khac|nua|them|another|other)\b", normalize_text(query)
        ))
        anchor_values = authors[:1] + titles[:1] if is_other_work_followup else titles[:1]
        for value in anchor_values:
            if value and normalize_text(value) not in {
                normalize_text(existing) for existing in variants
            }:
                variants.append(value)
            if len(variants) >= MAX_QUERY_VARIANTS:
                break
        unique_authors = {normalize_text(value) for value in authors if normalize_text(value)}
        author_constraint = authors[0] if len(unique_authors) == 1 else ""
        return variants[:MAX_QUERY_VARIANTS], author_constraint

    def _literary_lane(self, query: str, pipeline: dict[str, Any]) -> list[dict[str, Any]]:
        data = pipeline.get("score_data", {})
        exact = data.get("exact_scores", {})
        bm25 = data.get("bm25_scores", {})
        lev = data.get("lev_scores", {})
        jaccard = data.get("jaccard_scores", {})
        breakdowns = pipeline.get("breakdowns", {})
        graph_ids = {hit.record_id for hit in pipeline.get("graph_hits", [])}
        body_phrase_ids = set(data.get("body_phrase_ids", set()))
        # Preserve any explicit Store candidate rows, then add the remaining
        # local records solely for Store-owned Levenshtein fallback generation.
        supplied_rows = list(data.get("corpus_rows") or [])
        rows_by_id = {str(row["id"]): row for row in supplied_rows}
        for row in self.db.execute("SELECT * FROM knowledge ORDER BY id").fetchall():
            rows_by_id.setdefault(str(row["id"]), row)
        candidates: dict[str, dict[str, Any]] = {}

        def add(record_id: str, match_type: str, tier: int, score: float,
                branch: str, row: Any) -> None:
            if not record_id or row is None:
                return
            entry = candidates.get(record_id)
            if entry is None:
                entry = {
                    "source_store": "literary",
                    "canonical_id": record_id,
                    "tier": tier,
                    "match_type": match_type,
                    "score": float(score),
                    "record": dict(row),
                    "matched_branches": [],
                    "provenance": [],
                }
                candidates[record_id] = entry
            else:
                previous_tier = entry["tier"]
                if tier < previous_tier or (
                    tier == previous_tier and float(score) > entry["score"]
                ):
                    entry["match_type"] = match_type
                entry["tier"] = min(previous_tier, tier)
                entry["score"] = max(entry["score"], float(score))
            if branch not in entry["matched_branches"]:
                entry["matched_branches"].append(branch)
            if branch not in entry["provenance"]:
                entry["provenance"].append(branch)

        for record_id, row in rows_by_id.items():
            exact_score = float(exact.get(record_id, 0.0))
            bm25_score = float(bm25.get(record_id, 0.0))
            lev_score = float(lev.get(record_id, 0.0))
            raw_record = _json_object(row["raw_json"])
            exact_metadata_values = {
                normalize_text(str(value))
                for value in (
                    row["title"], row["author"],
                    raw_record.get("title"), raw_record.get("author"),
                    raw_record.get("genre"), raw_record.get("genreName"),
                    raw_record.get("edition"), raw_record.get("sourceEdition"),
                    raw_record.get("verificationStatus"), raw_record.get("textStatus"),
                )
                if value not in (None, "")
            }
            query_norm = normalize_text(query)
            title_norm = normalize_text(str(row["title"] or ""))
            if (
                lev_score <= 0.0
                and exact_score <= 0.0
                and bm25_score < EPS
                and query_norm not in exact_metadata_values
                and abs(len(query_norm) - len(title_norm)) <= 3
            ):
                # Reuse the frozen Store v1.2 fallback function only. A short
                # title-length window keeps typo candidate generation bounded.
                lev_score = levenshtein_score(query, row)
            breakdown = breakdowns.get(record_id, {})
            final_score = float(breakdown.get("total", exact_score + bm25_score + lev_score))
            if exact_score >= 5.0:
                add(record_id, "exact_id_or_title", 1, final_score, "exact", row)
            elif exact_score > 0:
                add(record_id, "partial_title", 2, final_score, "partial_title", row)
            if bm25_score > EPS:
                add(record_id, "bm25_mml", 2, final_score, "bm25_mml", row)
            if record_id in body_phrase_ids:
                # Candidate-only exact contiguous phrase evidence. Its score
                # remains the frozen Store output (possibly zero); this branch
                # never manufactures a relevance bonus.
                add(record_id, "body_phrase", 2, final_score, "body_phrase", row)
            if record_id in graph_ids:
                add(record_id, "verified_graph", 3, final_score, "verified_graph", row)
            if record_id in candidates and float(jaccard.get(record_id, 0.0)) > 0.0:
                add(record_id, "metadata_jaccard", 2, final_score, "metadata_jaccard", row)
            if lev_score > 0:
                add(record_id, "lev_fallback", 4, final_score, "levenshtein", row)

            raw = _json_object(row["raw_json"])
            aliases = _aliases(raw, row["aliases"] if "aliases" in row.keys() else "")
            q_norm = normalize_text(query)
            if q_norm and any(normalize_text(alias) == q_norm for alias in aliases):
                add(record_id, "exact_alias", 2, final_score, "alias", row)
            elif q_norm and any(q_norm in normalize_text(alias) for alias in aliases if normalize_text(alias)):
                add(record_id, "partial_alias", 2, final_score, "alias", row)

        q_path = normalize_path(query)
        if q_path:
            path_variants = {q_path}
            if q_path.startswith("data/"):
                path_variants.add(q_path[5:])
            else:
                path_variants.add("data/" + q_path)
            path_values = sorted(path_variants)
            placeholders = ",".join("?" for _ in path_values)
            path_rows = self.db.execute(f"""
                SELECT * FROM knowledge
                WHERE source_path_norm IN ({placeholders})
                ORDER BY id
            """, tuple(path_values)).fetchall()
            for row in path_rows:
                record_id = str(row["id"])
                add(record_id, "exact_path", 1, 5.0, "exact_path", row)
                candidates[record_id]["score"] = max(5.0, candidates[record_id]["score"])

        output = list(candidates.values())
        output.sort(key=lambda item: (
            item["tier"],
            0 if "exact_path" in item["matched_branches"] else 1,
            -q10(item["score"], 6),
            item["canonical_id"],
        ))
        for item in output:
            raw = _json_object(item["record"].get("raw_json"))
            item["source_path"] = _first_string(
                raw, ("_moc_repo_path", "_moc_source_path", "source_path", "sourcePath", "sourceFile", "filePath", "file", "path"),
            )
            item["repository_path"] = _first_string(raw, ("_moc_repo_path",))
            item["content_path"] = _first_string(raw, (
                "content_path", "contentPath", "contentFile", "textFile",
                "text_path", "textPath", "textRecordFile", "text_record_file",
            ))
            item["metadata_path"] = _first_string(raw, ("metadata_path", "metadataPath", "metadataFile", "metadata_file", "file"))
        return output

    def _datahub_metadata_lane(
        self, query: str, pipeline: dict[str, Any]
    ) -> list[dict[str, Any]]:
        """Use exact metadata phrases as candidate constraints, never as a ranker."""
        q_norm = normalize_text(query)
        if not q_norm:
            return []
        cache_key = (
            int(self.db.execute(
                "SELECT revision FROM moc_datahub_revision WHERE singleton=1"
            ).fetchone()[0]),
            int(self.db.execute("PRAGMA data_version").fetchone()[0]),
        )
        cached_snapshot = self._datahub_metadata_snapshot
        if cached_snapshot is not None and cached_snapshot.get("key") == cache_key:
            (
                columns, rows, work_metadata, row_work_ids, row_raw,
                work_author_uncertain, author_ids_by_name, author_phrases,
                metadata_phrase_index, disputed_author_ids_by_work,
            ) = cached_snapshot["value"]
        else:
            columns = {
                row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")
            }
            rows = self.db.execute("SELECT * FROM knowledge ORDER BY id").fetchall()

            def values_for_row(row: Any, raw: Mapping[str, Any]) -> list[tuple[str, list[Any]]]:
                def collect(*values: Any) -> list[Any]:
                    output: list[Any] = []
                    for value in values:
                        if isinstance(value, (list, tuple, set)):
                            output.extend(value)
                        elif isinstance(value, str) and "|" in value:
                            output.extend(part.strip() for part in value.split("|") if part.strip())
                        elif value not in (None, ""):
                            output.append(value)
                    return output

                author_values = collect(
                    row["author"] if "author" in columns else None, raw.get("author")
                )
                author_status = " ".join(
                    str(raw.get(key) or "")
                    for key in ("authorshipStatus", "attributionStatus", "_moc_authorship_status")
                )
                author_uncertain = _author_attribution_uncertain(
                    " ".join(map(str, author_values)), author_status
                )
                disputed_author_ids = collect(
                    raw.get("traditionalAttributionId"), raw.get("traditional_attribution_id")
                )
                if author_uncertain:
                    author_values = []
                    disputed_author_ids.extend(collect(raw.get("authorId"), raw.get("author_id")))

                return [
                    ("title", collect(row["title"], raw.get("title"))),
                    ("author", author_values),
                    ("disputed_author_ids", disputed_author_ids),
                    ("genre", collect(
                        row["genre"] if "genre" in columns else None,
                        raw.get("genreIds"), raw.get("genre_ids"), raw.get("genre"),
                        raw.get("genreId"), raw.get("genre_id"),
                        raw.get("categoryId"), raw.get("category_id"),
                        raw.get("the_loai"), raw.get("theLoai"),
                    )),
                    ("edition", collect(
                        row["edition"] if "edition" in columns else None,
                        raw.get("edition"), raw.get("sourceEdition"), raw.get("source_edition"),
                    )),
                    ("status", collect(
                        row["status"] if "status" in columns else None,
                        raw.get("referenceStatus"), raw.get("verificationStatus"),
                        raw.get("textStatus"), raw.get("text_status"),
                    )),
                    ("record_kind", collect(
                        row["record_kind"] if "record_kind" in columns else None,
                        raw.get("recordKind"), raw.get("record_kind"),
                    )),
                    ("script", collect(raw.get("script"), raw.get("writingSystem"))),
                    ("form", collect(raw.get("loai_hinh"), raw.get("form"), raw.get("genreName"))),
                ]

            # Merge metadata for all files belonging to the same stable work ID.
            # A catalogue row can inherit verified author/genre fields from its
            # paired evaluation or text record without borrowing those files' paths.
            work_metadata: dict[str, dict[str, list[Any]]] = {}
            row_work_ids: dict[str, str] = {}
            row_raw: dict[str, dict[str, Any]] = {}
            work_author_uncertain: set[str] = set()

            # Pass 1 discovers uncertainty across every source copy before author
            # IDs are classified. This is independent of SQLite row order.
            for row in rows:
                record_id = str(row["id"])
                raw = _json_object(row["raw_json"] if "raw_json" in columns else "{}")
                row_raw[record_id] = raw
                work_id = _stable_work_id(raw, record_id)
                row_work_ids[record_id] = work_id
                author_status = " ".join(
                    str(raw.get(key) or "")
                    for key in ("authorshipStatus", "attributionStatus", "_moc_authorship_status")
                )
                if _author_attribution_uncertain(
                    row["author"] if "author" in columns else raw.get("author"),
                    author_status,
                ):
                    work_author_uncertain.add(work_id)

            # Pass 2 merges metadata only after the work-level uncertainty set is final.
            for row in rows:
                record_id = str(row["id"])
                raw = row_raw[record_id]
                work_id = row_work_ids[record_id]
                field_map = work_metadata.setdefault(work_id, {})
                for field_name, values in values_for_row(row, raw):
                    field_map.setdefault(field_name, []).extend(values)
                if work_id in work_author_uncertain:
                    author_id = raw.get("authorId") or raw.get("author_id")
                    if author_id:
                        field_map.setdefault("disputed_author_ids", []).append(author_id)

            # One qualified source copy is enough to prevent another copy of the
            # same work from turning an uncertain attribution into a confirmed one.
            # Keep the author ID in a separate disputed channel so the work remains
            # discoverable with an explicit qualification.
            for work_id in work_author_uncertain:
                work_metadata.setdefault(work_id, {})["author"] = []

            author_phrases: set[str] = set()
            author_ids_by_name: dict[str, set[str]] = {}
            for row in rows:
                raw = row_raw.get(str(row["id"]), {})
                author_id = str(raw.get("authorId") or raw.get("author_id") or "").strip()
                author_value = str(
                    row["author"] if "author" in columns else raw.get("author") or ""
                ).strip()
                attribution_status = " ".join(
                    str(raw.get(key) or "")
                    for key in ("authorshipStatus", "attributionStatus", "_moc_authorship_status")
                )
                if author_id and author_value:
                    uncertain_work = row_work_ids.get(str(row["id"])) in work_author_uncertain
                    uncertain_row = _author_attribution_uncertain(author_value, attribution_status)
                    base_author = author_value
                    if uncertain_work or uncertain_row:
                        base_author = re.sub(r"\s*\([^()]*\)\s*$", "", author_value).strip()
                    if base_author:
                        # This lookup map is used to resolve a disputed author ID;
                        # confirmed author fields remain cleared for uncertain works.
                        author_ids_by_name.setdefault(normalize_text(base_author), set()).add(
                            normalize_text(author_id)
                        )

            author_phrases = {
                normalize_text(value)
                for field_map in work_metadata.values()
                for value in field_map.get("author", [])
                if normalize_text(value)
            }
            metadata_phrase_index: list[tuple[str, str, str]] = []
            seen_metadata_phrases: set[tuple[str, str, str]] = set()
            disputed_author_ids_by_work: dict[str, set[str]] = {}
            for work_id, field_map in work_metadata.items():
                disputed_author_ids_by_work[work_id] = {
                    normalize_text(value)
                    for value in field_map.get("disputed_author_ids", [])
                    if normalize_text(value)
                }
                for field_name, values in field_map.items():
                    for value in values:
                        value_norm = normalize_text(value)
                        if len(value_norm) < 3:
                            continue
                        if field_name == "title" and value_norm in author_phrases:
                            continue
                        key = (value_norm, field_name, work_id)
                        if key not in seen_metadata_phrases:
                            seen_metadata_phrases.add(key)
                            metadata_phrase_index.append(key)

            self._datahub_metadata_snapshot = {
                "key": cache_key,
                "value": (
                    columns, rows, work_metadata, row_work_ids, row_raw,
                    work_author_uncertain, author_ids_by_name, author_phrases,
                    metadata_phrase_index, disputed_author_ids_by_work,
                ),
            }

        breakdowns = pipeline.get("breakdowns", {})
        score_data = pipeline.get("score_data", {})
        exact_scores = score_data.get("exact_scores", {})

        def normalized_phrase_in_query(value_norm: str) -> bool:
            if len(value_norm) < 3:
                return False
            start = 0
            while True:
                index = q_norm.find(value_norm, start)
                if index < 0:
                    return False
                end = index + len(value_norm)
                left_boundary = index == 0 or not q_norm[index - 1].isalnum()
                right_boundary = end == len(q_norm) or not q_norm[end].isalnum()
                if left_boundary and right_boundary:
                    return True
                start = index + 1

        # Follow-up pronouns must not turn prior answer titles into hard constraints.
        follow_up = bool(FOLLOW_UP_QUERY.search(normalize_text(query)))
        query_author_names = [
            name for name in author_ids_by_name if normalized_phrase_in_query(name)
        ]
        query_author_ids = set().union(*(
            author_ids_by_name[name] for name in query_author_names
        )) if query_author_names else set()
        query_author_name = query_author_names[0] if query_author_names else ""

        # Resolve metadata phrases once per query, not once per row.
        matched_fields_by_work: dict[str, set[str]] = {}
        query_constraints: set[str] = set()
        for value_norm, field_name, work_id in metadata_phrase_index:
            if follow_up and field_name == "title":
                continue
            if normalized_phrase_in_query(value_norm):
                matched_fields_by_work.setdefault(work_id, set()).add(field_name)
                query_constraints.add(field_name)
        self.last_datahub_query_constraints = sorted(query_constraints)

        output: list[dict[str, Any]] = []
        for row in rows:
            record_id = str(row["id"])
            raw = row_raw.get(record_id, {})
            matches: list[tuple[str, int, float]] = []

            id_norm = str(row["id_norm"] or "") if "id_norm" in columns else normalize_text(record_id)
            title_norm = str(row["title_norm"] or "") if "title_norm" in columns else normalize_text(row["title"])
            source_ids = {
                normalize_text(str(raw.get(key) or "").rsplit("#", 1)[-1])
                for key in ("_moc_source_id", "id", "workId", "work_id")
                if raw.get(key) not in (None, "")
            }
            if id_norm == q_norm or q_norm in source_ids:
                matches.append(("datahub_exact_id", 1, 5.0))
            if title_norm == q_norm and q_norm not in author_phrases:
                matches.append(("datahub_exact_title", 1, 5.0))

            work_id = row_work_ids.get(record_id, record_id.rsplit("#", 1)[-1])
            matched_fields = set(matched_fields_by_work.get(work_id, ()))
            for field_name in (
                "title", "author", "disputed_author_ids", "genre", "edition",
                "status", "record_kind", "script", "form",
            ):
                if field_name in matched_fields:
                    matches.append(("datahub_" + field_name, 1, 0.0))

            disputed_author_ids = disputed_author_ids_by_work.get(work_id, set())
            disputed_author_match = bool(
                query_author_ids and query_author_ids.intersection(disputed_author_ids)
            )
            if disputed_author_match:
                # Keep disputed traditional attribution discoverable, but label
                # it explicitly and rank it below confirmed author matches.
                matched_fields.add("author")
                matches.append(("datahub_disputed_author", 3, 0.0))

            if query_constraints and not query_constraints.issubset(matched_fields):
                # Exact title constraints are alternatives when comparing works;
                # a row only needs to match one of the title phrases in the query.
                if not (query_constraints == {"title"} and "title" in matched_fields):
                    continue
            if not matches:
                continue

            breakdown = breakdowns.get(record_id, {})
            store_score = float(breakdown.get("total", exact_scores.get(record_id, 0.0)))
            branches = list(dict.fromkeys(item[0] for item in matches))
            exact_anchor = any(
                branch in {"datahub_exact_id", "datahub_exact_title"}
                for branch in branches
            )
            score = 5.0 if exact_anchor else store_score
            output.append({
                "source_store": "literary",
                "canonical_id": record_id,
                # Only exact ID/title anchors are Tier 1. Metadata constraints
                # admit candidates but must not silently outrank Store-scored matches.
                "tier": 1 if exact_anchor else (
                    3 if "datahub_disputed_author" in branches else 2
                ),
                "match_type": branches[0],
                "matched_author": query_author_name if disputed_author_match else "",
                "attribution_status": "disputed" if disputed_author_match else "",
                "answer_qualification": (
                    "traditional_attribution_disputed" if disputed_author_match else ""
                ),
                "score": score,
                "record": dict(row),
                "repository_path": _first_string(raw, ("_moc_repo_path",)),
                "source_path": _first_string(raw, ("_moc_source_path",)),
                "content_path": _first_string(raw, ("content_path", "contentPath", "contentFile", "textFile", "text_path", "textPath")),
                "metadata_path": _first_string(raw, ("metadata_path", "metadataPath", "metadataFile", "metadata_file", "file")),
                "matched_branches": branches,
                "provenance": ["datahub_metadata:" + branch.removeprefix("datahub_") for branch in branches],
            })

        output.sort(key=lambda item: (
            item["tier"], -q10(item["score"], 6), item["canonical_id"]
        ))
        self.last_datahub_metadata_candidate_ids = [
            str(item.get("canonical_id") or "") for item in output
        ]
        return output

    def _internal_lane(self, query: str) -> list[dict[str, Any]]:
        rows = self.db.execute("""
            SELECT path,extension,content,content_sha256,byte_size,redactions,
                   path_norm,filename_norm,directory_norm
            FROM internal_files ORDER BY path
        """).fetchall()
        if not rows or not str(query or "").strip():
            return []
        q = normalize_text(query)
        q_path = normalize_path(query)
        q_filename = q_path
        q_tokens = tokenize_text(query)
        synthetic = [{
            "id": str(row["path"]),
            "title": PurePosixPath(str(row["path"])).name,
            "author": str(row["extension"]),
            "body": str(row["content"]),
        } for row in rows]
        bm25 = bm25_mml_scores(synthetic, query) if q_tokens else {}
        exact_path_ids = {
            str(row["path"]) for row in self.db.execute(
                "SELECT path FROM internal_files WHERE path_norm=?", (q_path,)
            ).fetchall()
        } if q_path else set()
        exact_filename_ids = {
            str(row["path"]) for row in self.db.execute(
                "SELECT path FROM internal_files WHERE filename_norm=?", (q_filename,)
            ).fetchall()
        } if q_filename else set()
        candidates: dict[str, dict[str, Any]] = {}

        def add(row: Any, match_type: str, tier: int, score: float, branch: str) -> None:
            path = str(row["path"])
            entry = candidates.get(path)
            if entry is None:
                entry = {
                    "source_store": "internal_files",
                    "canonical_id": path,
                    "tier": tier,
                    "match_type": match_type,
                    "score": float(score),
                    "record": {
                        "path": path, "extension": row["extension"],
                        "content_sha256": row["content_sha256"],
                        "byte_size": int(row["byte_size"]),
                        "redactions": int(row["redactions"]),
                        "content": row["content"],
                    },
                    "matched_branches": [],
                    "provenance": [],
                }
                candidates[path] = entry
            else:
                previous_tier = entry["tier"]
                previous_score = entry["score"]
                if tier < previous_tier or (
                    tier == previous_tier and float(score) > previous_score
                ):
                    entry["match_type"] = match_type
                entry["tier"] = min(previous_tier, tier)
                entry["score"] = max(previous_score, float(score))
            if branch not in entry["matched_branches"]:
                entry["matched_branches"].append(branch)
            if branch not in entry["provenance"]:
                entry["provenance"].append(branch)

        for row in rows:
            path = str(row["path"])
            normalized, filename, _extension, _directory = path_parts(path)
            normalized = str(row["path_norm"] or normalized)
            filename = str(row["filename_norm"] or filename)
            if path in exact_path_ids:
                add(row, "exact_path", 1, 5.0, "exact_path")
                continue
            if path in exact_filename_ids or (q and q == normalize_text(filename)):
                add(row, "exact_filename", 2, 4.0, "filename")
                continue
            content_text = str(row["content"] or "")
            symbol_hits = [
                token for token in IDENTIFIER.findall(query)
                if re.search(rf"(?<![A-Za-z0-9_]){re.escape(token)}(?![A-Za-z0-9_])", content_text)
            ]
            if symbol_hits:
                add(row, "symbol", 3, 1.0 + 0.1 * len(symbol_hits), "symbol")
                continue
            score = float(bm25.get(path, 0.0))
            if score > EPS:
                add(row, "bm25_mml", 3, score, "bm25_mml")
                continue
            content_norm = normalize_text(content_text)
            if q and q in normalize_text(filename + " " + row["extension"]):
                add(row, "partial_filename_or_extension", 4, 1.0, "partial")
                continue
            if q and any(token in content_norm.split() for token in q_tokens):
                add(row, "content_token", 3, 0.5, "content_token")
                continue
            if q and len(q) >= 4:
                similarity = levenshtein_similarity(q, normalize_text(filename))
                if similarity >= 0.80:
                    add(row, "levenshtein_filename", 4, 2.0 * similarity, "levenshtein")

        output = list(candidates.values())
        output.sort(key=lambda item: (
            item["tier"], -q10(item["score"], 6), item["canonical_id"]
        ))
        return output[:MAX_INTERNAL]

    def _conversation_lane(self, query: str) -> list[dict[str, Any]]:
        query_tokens = set(tokenize_text(query))
        if not query_tokens:
            return []
        specific_query_tokens = query_tokens - GENERIC_RETRIEVAL_TERMS
        turn_columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(turns)")
        }
        evidence_projection = "evidence_ids" if "evidence_ids" in turn_columns else "'[]' AS evidence_ids"
        rows = self.db.execute(f"""
            SELECT id,query,answer,intent,{evidence_projection},created_at FROM turns
            ORDER BY id DESC LIMIT ?
        """, (MAX_CONVERSATION_SCAN,)).fetchall()

        # Pronoun-only follow-ups ("còn tác phẩm nào khác của bà?") contain
        # almost no discriminative lexical terms. In that case, anchor to the
        # newest turn carrying structured evidence IDs instead of matching
        # generic words against old assistant prose.
        use_evidence_anchor = False
        explicit_followup_anchor = bool(re.search(
            r"\b(bai do|tac pham do|doan trich do|cua ai|khac cua cung tac gia|cung tac gia|another work|other works)\b",
            normalize_text(query),
        ))
        if not specific_query_tokens or explicit_followup_anchor:
            evidenced_rows = []
            for row in rows:
                try:
                    evidence_ids = json.loads(row["evidence_ids"] or "[]")
                except (TypeError, ValueError, json.JSONDecodeError):
                    evidence_ids = []
                if isinstance(evidence_ids, list) and evidence_ids:
                    evidenced_rows.append((row, evidence_ids))
            if evidenced_rows:
                rows = [item[0] for item in evidenced_rows[:MAX_CONVERSATION]]
                use_evidence_anchor = True

        candidates = []
        for row in rows:
            turn_text = " ".join((
                str(row["query"] or ""), str(row["answer"] or ""),
                str(row["intent"] or ""),
            ))
            turn_tokens = set(tokenize_text(turn_text))
            if use_evidence_anchor:
                try:
                    evidence_ids = json.loads(row["evidence_ids"] or "[]")
                except (TypeError, ValueError, json.JSONDecodeError):
                    evidence_ids = []
                similarity = 1.0 if isinstance(evidence_ids, list) and evidence_ids else 0.0
            else:
                left_tokens = specific_query_tokens or query_tokens
                right_tokens = (
                    turn_tokens - GENERIC_RETRIEVAL_TERMS
                    if specific_query_tokens else turn_tokens
                )
                union = left_tokens | right_tokens
                similarity = len(left_tokens & right_tokens) / len(union) if union else 0.0
            if similarity <= 0:
                continue
            candidates.append({
                "source_store": "conversation",
                "canonical_id": str(row["id"]),
                "tier": 2,
                "match_type": "conversation_context",
                "score": similarity,
                "record": dict(row),
                "matched_branches": ["conversation_context"],
                "provenance": ["turns", "conversation_context"],
            })
        candidates.sort(key=lambda item: (
            -q10(item["score"], 6), -int(item["canonical_id"])
            if str(item["canonical_id"]).isdigit() else str(item["canonical_id"])
        ))
        return candidates[:MAX_CONVERSATION]

    def _simhash_suggestions(self, query: str) -> list[dict[str, Any]]:
        """Return lexical-neighbour suggestions only; never assert variant_of."""
        if not tokenize_text(query):
            return []
        columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")
        }
        if "simhash64" not in columns:
            return []
        query_hash = simhash64(query)
        rows = self.db.execute("""
            SELECT id,title,simhash64 FROM knowledge
            WHERE COALESCE(simhash64,0) != 0
            ORDER BY id
        """).fetchall()
        ranked = [{
            "canonical_id": str(row["id"]),
            "title": str(row["title"]),
            "similarity": simhash_similarity(query_hash, int(row["simhash64"])),
            "relationship_claimed": False,
        } for row in rows]
        ranked.sort(key=lambda item: (-q10(item["similarity"], 6), item["canonical_id"]))
        return ranked[:3]

    def retrieve(self, query: str) -> dict[str, Any]:
        retrieval_started = perf_counter()
        branch_latency = {
            "literary_pipeline_ms": 0.0,
            "datahub_metadata_ms": 0.0,
            "internal_files_ms": 0.0,
            "conversation_context_ms": 0.0,
        }
        raw_query = str(query or "").strip()
        route = self.route_query(raw_query)
        literary_hits: list[dict[str, Any]] = []
        internal_hits: list[dict[str, Any]] = []
        branch_started = perf_counter()
        conversation = self._conversation_lane(raw_query)
        branch_latency["conversation_context_ms"] += (perf_counter() - branch_started) * 1000.0
        contextual_query_used = False
        contextual_query_source_turn = None
        excluded_prior_work_ids: set[str] = set()
        contextual_author_constraint = ""
        if conversation and FOLLOW_UP_QUERY.search(normalize_text(raw_query)):
            context_record = conversation[0].get("record", {})
            if isinstance(context_record, Mapping):
                evidence_ids = context_record.get("evidence_ids", [])
                if isinstance(evidence_ids, str):
                    try:
                        evidence_ids = json.loads(evidence_ids)
                    except (TypeError, ValueError, json.JSONDecodeError):
                        evidence_ids = []
                if isinstance(evidence_ids, list):
                    if re.search(
                        r"\b(khac|nua|them|another|other)\b",
                        normalize_text(raw_query),
                    ):
                        for evidence_id in evidence_ids:
                            value = str(evidence_id or "").strip()
                            if value:
                                excluded_prior_work_ids.add(value.rsplit("#", 1)[-1])

                # Resolve follow-ups from structured evidence IDs and the
                # referenced records' title/author fields. Never append prior
                # assistant prose or whole conversation turns to the BM25 query.
                contextual_variants, resolved_author = self._contextual_query_variants(
                    raw_query, evidence_ids if isinstance(evidence_ids, list) else []
                )
                if re.search(r"\b(khac|nua|them|another|other)\b", normalize_text(raw_query)):
                    contextual_author_constraint = resolved_author
                if len(contextual_variants) > 1:
                    route["query_variants"] = contextual_variants[:MAX_QUERY_VARIANTS]
                    contextual_query_used = True
                    contextual_query_source_turn = conversation[0]["canonical_id"]
        feedback_counts = (
            self.feedback_counts_provider()
            if callable(self.feedback_counts_provider) else {}
        )
        if callable(self.now_provider):
            ranking_now = self.now_provider()
        else:
            from datetime import datetime, timezone
            ranking_now = datetime.now(timezone.utc)
        for variant in route["query_variants"]:
            branch_started = perf_counter()
            # Keep feedback/time decay inside the frozen Store v1.2 scorer.
            # Older injected test/adaptor indexes remain supported if they only
            # expose run_pipeline(query).
            import inspect
            parameters = inspect.signature(self.index.run_pipeline).parameters
            supports_kwargs = any(
                parameter.kind == inspect.Parameter.VAR_KEYWORD
                for parameter in parameters.values()
            )
            pipeline_kwargs = {}
            if supports_kwargs or "feedback_counts" in parameters:
                pipeline_kwargs["feedback_counts"] = feedback_counts
            if supports_kwargs or "now" in parameters:
                pipeline_kwargs["now"] = ranking_now
            pipeline = self.index.run_pipeline(variant, **pipeline_kwargs)
            variant_literary = self._literary_lane(variant, pipeline)
            branch_latency["literary_pipeline_ms"] += (perf_counter() - branch_started) * 1000.0
            metadata_hits = []
            if self.include_datahub_metadata:
                branch_started = perf_counter()
                metadata_hits = self._datahub_metadata_lane(variant, pipeline)
                if metadata_hits:
                    metadata_ids = {hit["canonical_id"] for hit in metadata_hits}
                    variant_literary = [
                        hit for hit in variant_literary
                        if hit["canonical_id"] in metadata_ids
                        or any(
                            branch in {"exact", "exact_path", "exact_alias", "alias"}
                            or (route["relationship_mode"] and branch == "verified_graph")
                            for branch in hit.get("matched_branches", [])
                        )
                    ]
                    variant_literary.extend(metadata_hits)
                branch_latency["datahub_metadata_ms"] += (perf_counter() - branch_started) * 1000.0
            branch_started = perf_counter()
            variant_internal = self._internal_lane(variant)
            branch_latency["internal_files_ms"] += (perf_counter() - branch_started) * 1000.0
            for hit in variant_literary + variant_internal:
                marker = "query:" + variant
                if marker not in hit["provenance"]:
                    hit["provenance"].append(marker)
            literary_hits.extend(variant_literary)
            internal_hits.extend(variant_internal)
        literary = UnifiedCandidateMerger.merge(literary_hits)
        internal = UnifiedCandidateMerger.merge(internal_hits)

        uncertain_author_work_ids: set[str] = set()
        for row in self.db.execute("SELECT id,author,raw_json FROM knowledge").fetchall():
            raw = _json_object(row["raw_json"])
            work_id = _stable_work_id(raw, str(row["id"]))
            status = " ".join(
                str(raw.get(key) or "")
                for key in ("authorshipStatus", "attributionStatus", "_moc_authorship_status")
            )
            if _author_attribution_uncertain(row["author"], status):
                uncertain_author_work_ids.add(work_id)

        def is_verified_author_record(item: dict[str, Any]) -> bool:
            record = item.get("record", {})
            if not isinstance(record, Mapping):
                return True
            raw = _json_object(record.get("raw_json"))
            work_id = _stable_work_id(raw, str(item.get("canonical_id") or ""))
            attribution_status = " ".join(
                str(raw.get(key) or "")
                for key in ("authorshipStatus", "attributionStatus", "_moc_authorship_status")
            )
            return (
                work_id not in uncertain_author_work_ids
                and not _author_attribution_uncertain(record.get("author"), attribution_status)
            )

        # A true title typo should be resolved by the Store's title/ID
        # Levenshtein candidate, not by unrelated BM25 documents that happen
        # to mention the same words in their body text.
        has_exact_t1_candidate = any(
            int(item.get("tier", 99)) == 1
            and set(item.get("matched_branches", [])) & {
                "exact", "exact_path", "datahub_exact_id", "datahub_exact_title"
            }
            for item in literary
        )
        if not has_exact_t1_candidate:
            lev_anchor_ids: set[str] = set()
            for item in literary:
                if "levenshtein" not in item.get("matched_branches", []):
                    continue
                record = item.get("record", {})
                if not isinstance(record, Mapping):
                    continue
                title_norm = normalize_text(str(record.get("title") or ""))
                id_norm = normalize_text(
                    str(item.get("canonical_id") or "").rsplit("#", 1)[-1].replace("-", " ")
                )
                if any(
                    levenshtein_similarity(normalize_text(variant), candidate) >= 0.80
                    for variant in route["query_variants"]
                    for candidate in (title_norm, id_norm) if candidate
                ):
                    lev_anchor_ids.add(str(item.get("canonical_id") or ""))
            if lev_anchor_ids:
                literary = [
                    item for item in literary
                    if str(item.get("canonical_id") or "") in lev_anchor_ids
                ]

        work_lookup_query = bool(re.search(r"\b(tac pham|tap tho|bai tho|poem|literary work)\b", normalize_text(raw_query)))
        def is_author_profile(item: dict[str, Any]) -> bool:
            record = item.get("record", {})
            kind = str(record.get("record_kind") or "").casefold() if isinstance(record, Mapping) else ""
            path = str(
                item.get("source_path") or item.get("repository_path")
                or item.get("canonical_id") or ""
            ).replace("\\", "/").casefold()
            return (
                kind in {"author", "author_profile", "tac_gia", "tac-gia"}
                or "/tac-gia/" in ("/" + path.lstrip("/"))
            )

        known_author_values = {
            normalize_text(str(row["author"] or "").split(";", 1)[0].split("(", 1)[0])
            for row in self.db.execute(
                "SELECT DISTINCT author FROM knowledge WHERE COALESCE(author,'') <> ''"
            ).fetchall()
        }
        author_scope_query = (
            normalize_text(raw_query)
            if normalize_text(raw_query) in known_author_values else ""
        )
        if author_scope_query:
            for item in literary:
                if "datahub_disputed_author" in item.get("matched_branches", []):
                    # A disputed traditional attribution remains discoverable,
                    # but it must rank below confirmed author matches.
                    item["tier"] = max(3, int(item.get("tier", 99)))
                    item["attribution_status"] = "disputed"
                    item["answer_qualification"] = "traditional_attribution_disputed"
        literary = [
            item for item in literary
            if self._passes_query_evidence_gate(
                item, route["query_variants"],
                relationship_mode=route["relationship_mode"],
            )
            and str(item.get("canonical_id") or "").rsplit("#", 1)[-1]
                not in excluded_prior_work_ids
            and (
                not contextual_author_constraint
                or normalize_text(
                    str(item.get("record", {}).get("author") or "").split(";", 1)[0].split("(", 1)[0]
                ) == normalize_text(contextual_author_constraint)
            )
            and (
                not author_scope_query
                or (
                    (
                        normalize_text(str(item.get("matched_author") or ""))
                        == author_scope_query
                        or normalize_text(
                            str(item.get("record", {}).get("author") or "").split(";", 1)[0].split("(", 1)[0]
                        ) == author_scope_query
                    )
                    and (
                        is_verified_author_record(item)
                        or "datahub_disputed_author" in item.get("matched_branches", [])
                    )
                )
            )
            and (
                not contextual_author_constraint
                or is_verified_author_record(item)
            )
            and not (work_lookup_query and is_author_profile(item))
        ]
        has_primary_work_source = any(
            "/tac-pham/" in (
                "/" + str(item.get("source_path") or item.get("repository_path")
                            or item.get("canonical_id") or "").replace("\\", "/").lstrip("/").casefold()
            )
            for item in literary
        )
        if has_primary_work_source:
            literary = [
                item for item in literary
                if "/tac-pham/" in (
                    "/" + str(item.get("source_path") or item.get("repository_path")
                                or item.get("canonical_id") or "").replace("\\\\", "/").lstrip("/").casefold()
                )
            ]
        def work_identity(item: dict[str, Any]) -> str:
            record = item.get("record", {})
            raw = _json_object(record.get("raw_json")) if isinstance(record, Mapping) else {}
            source_path = str(
                item.get("source_path") or item.get("repository_path")
                or raw.get("_moc_source_path") or raw.get("_moc_repo_path") or ""
            ).strip().replace("\\", "/")
            canonical_id = str(item.get("canonical_id") or "")
            # Repository ingestion keys each source record as path#stable_id.
            # Use that stable suffix as a deterministic fallback when source
            # metadata is incomplete or inconsistent across catalog/text files.
            stable_id = canonical_id.rsplit("#", 1)[-1]
            if not source_path:
                return "record:" + canonical_id
            if "/tac-pham/" in ("/" + source_path.lstrip("/").casefold()):
                return "work:" + _stable_work_id(raw, stable_id)
            return "record:" + canonical_id

        requested_source_types = _requested_source_types(raw_query)
        literary = _collapse_literary_records(
            literary, work_identity, requested_source_types
        )

        literary.sort(key=lambda item: (
            0 if "exact_path" in item.get("matched_branches", []) else 1,
            _source_record_priority(item, requested_source_types),
            item["tier"],
            -q10(item["score"], 6),
            item["canonical_id"],
        ))
        internal.sort(key=lambda item: (item["tier"], -q10(item["score"], 6), item["canonical_id"]))
        literary = literary[:MAX_LITERARY]
        internal = internal[:MAX_INTERNAL]
        # One canonical result stream. The legacy evidence lanes remain as
        # typed projections for callers that still enforce source-specific policy.
        for hit in literary:
            hit["evidence_type"] = "literary"
        for hit in internal:
            hit["evidence_type"] = "internal_file"
        for hit in conversation:
            hit["evidence_type"] = "conversation"
        unified_results = UnifiedCandidateMerger.merge(
            literary, internal, conversation
        )
        # Keep one canonical stream without comparing incomparable score scales:
        # literary scores follow Store v1.2; internal and conversation lanes retain
        # their own tier/score ordering and are placed after literary evidence.
        evidence_order = {"literary": 0, "internal_file": 1, "conversation": 2}
        unified_results.sort(key=lambda item: (
            evidence_order.get(str(item.get("evidence_type") or ""), 99),
            0 if "exact_path" in item.get("matched_branches", []) else 1,
            _source_record_priority(item, requested_source_types) if item.get("evidence_type") == "literary" else 3,
            int(item.get("tier", 99)),
            -q10(float(item.get("score", 0.0)), 6),
            str(item.get("canonical_id") or ""),
        ))
        unified_results = unified_results[:MAX_UNIFIED_RESULTS]

        branches = {
            "exact": any(
                any(branch in {"exact", "datahub_exact_id", "datahub_exact_title"}
                    for branch in hit["matched_branches"])
                for hit in literary
            ),
            "exact_path": any("exact_path" in hit["matched_branches"] for hit in literary + internal),
            "bm25_mml": any("bm25_mml" in hit["matched_branches"] for hit in literary + internal),
            "alias": any("alias" in hit["matched_branches"] for hit in literary),
            "verified_graph": any("verified_graph" in hit["matched_branches"] for hit in literary),
            "metadata_jaccard": any("metadata_jaccard" in hit["matched_branches"] for hit in literary),
            "datahub_metadata": any(
                any(branch.startswith("datahub_") for branch in hit["matched_branches"])
                for hit in literary
            ),
            "internal_files": bool(internal),
            "conversation_context": bool(conversation),
        }
        unique_keys = {
            (hit["source_store"], hit["canonical_id"])
            for hit in literary + internal + conversation
        }
        # Count raw per-variant candidate observations before merging. Counting
        # matched_branches after merging loses repeated hits across query variants.
        branch_observations = len(literary_hits) + len(internal_hits) + len(conversation)
        duplicates = max(0, branch_observations - len(unique_keys))
        evidence_count = len(literary) + len(internal) + len(conversation)
        graph_found = branches["verified_graph"]
        graph_status = (
            "verified_paths_found" if graph_found else
            "no_verified_relationship" if route["relationship_mode"] else
            "not_requested"
        )
        graph_message = None
        if route["relationship_mode"] and not graph_found:
            message_fn = getattr(self.index, "graph_no_path_message", None)
            graph_message = message_fn() if callable(message_fn) else NO_VERIFIED_RELATIONSHIP
        return {
            "query": raw_query,
            "route": route,
            # Canonical API: all evidence types in one deterministic result stream.
            "results": unified_results,
            "ranking_policy": "evidence_lane_then_tier_then_q10_score_then_canonical_id",
            "graph_status": graph_status,
            "graph_message": graph_message,
            # Backward-compatible typed views; these are projections, not separate engines.
            "literary_evidence": literary,
            "internal_references": internal,
            "conversation_context": conversation,
            "diagnostics": {
                "branch_hit_rate": (
                    sum(bool(value) for value in branches.values()) / len(branches)
                    if branches else 0.0
                ),
                "branch_hits": branches,
                "branch_hit_rate_by_branch": {
                    name: 1.0 if hit else 0.0 for name, hit in branches.items()
                },
                "multi_query_count": len(route["query_variants"]),
                "contextual_query_used": contextual_query_used,
                "contextual_query_source_turn": contextual_query_source_turn,
                "excluded_prior_work_ids": sorted(excluded_prior_work_ids),
                "dedup_ratio": duplicates / branch_observations if branch_observations else 0.0,
                # DataHub is a metadata/content hydrator, not a second candidate ranker.
                # Recall gain requires a labelled baseline/ground-truth evaluation;
                # never report an unmeasured value as a factual zero.
                "recall_gain_from_datahub": None,
                "recall_gain_status": "not_measured_without_ground_truth",
                "datahub_enabled": self.include_datahub_metadata,
                "datahub_query_constraints": list(self.last_datahub_query_constraints),
                "datahub_metadata_candidate_ids": list(self.last_datahub_metadata_candidate_ids),
                "candidate_observations_before_dedup": branch_observations,
                "unique_candidates_after_dedup": len(unique_keys),
                "datahub_enriched_candidates": sum(
                    1 for hit in literary
                    if any(branch.startswith("datahub_") for branch in hit.get("matched_branches", []))
                    or hit.get("source_path") or hit.get("content_path") or hit.get("metadata_path")
                    or hit["record"].get("source_url")
                ),
                "zero_evidence_rate": 1.0 if evidence_count == 0 else 0.0,
                "zero_literary_evidence_rate": 1.0 if not literary else 0.0,
                "literary_candidates": len(literary),
                "internal_candidates": len(internal),
                "conversation_candidates": len(conversation),
                "unified_candidates": len(unified_results),
                # Timings are observational only; they never enter Store scores.
                "branch_latency_ms": {
                    name: round(value, 3) for name, value in branch_latency.items()
                },
                "latency_ms": round((perf_counter() - retrieval_started) * 1000.0, 3),
                "simhash_suggestions": self._simhash_suggestions(raw_query),
            },
        }
