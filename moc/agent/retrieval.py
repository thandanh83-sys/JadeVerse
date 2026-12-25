"""Deterministic Vietnamese lexical and verified-graph retrieval for Mộc.

FTS5 is candidate generation only. All lexical scores are computed by the
single Python Okapi BM25+ implementation in this module.
"""
from __future__ import annotations

import json
import math
import re
import sqlite3
from collections import Counter, deque
from .language import (
    STOPWORDS, expand_bilingual_tokens, levenshtein_similarity,
    normalize_text, tokenize_text,
)
from dataclasses import dataclass, field
from typing import Any, Iterable

from .ranking import (
    BM25_B, BM25_DELTA, BM25_K1, FIELD_AUTHOR_WEIGHT,
    FIELD_BODY_WEIGHT, FIELD_TITLE_WEIGHT, GRAPH_GAMMA,
    GRAPH_MAX_HOPS, GRAPH_MAX_RELATED, GRAPH_MAX_SEEDS,
)

def normalize_vi(text: str) -> str:
    """Compatibility alias for deterministic Vietnamese-English ASCII folding."""
    return normalize_text(text)


def tokenize_vi(text: str) -> list[str]:
    """Tokenize corpus text without concept expansion."""
    return tokenize_text(text)


def jaccard_similarity(left: Iterable[str], right: Iterable[str]) -> float:
    a, b = set(left), set(right)
    union = a | b
    return len(a & b) / len(union) if union else 0.0


@dataclass(frozen=True)
class RetrievalHit:
    record_id: str
    score: float
    method: str


@dataclass
class GraphHit:
    record_id: str
    title: str
    hop: int
    score: float
    rel_path: list[tuple[str, str, str]] = field(default_factory=list)


class MocKnowledgeIndex:
    """FTS5 candidate filter + one Python BM25+ scorer + verified graph paths."""

    MAX_PRIMARY_RECORDS = 8
    MAX_GRAPH_SEEDS = GRAPH_MAX_SEEDS
    MAX_RELATED_RECORDS = GRAPH_MAX_RELATED
    MAX_GRAPH_HOPS = GRAPH_MAX_HOPS
    SHARED_TERMS_JACCARD_MIN = 0.12
    SHARED_TERMS_INTERSECTION_MIN = 2
    SHARED_TERMS_CANDIDATE_LIMIT = 64

    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row
        self.fts5_enabled = self._init_schema()

    def _init_schema(self) -> bool:
        self.conn.executescript("""
            CREATE TABLE IF NOT EXISTS relations (
                src_id TEXT NOT NULL,
                rel_type TEXT NOT NULL,
                dst_id TEXT NOT NULL,
                weight REAL NOT NULL DEFAULT 1.0,
                evidence_note TEXT NOT NULL DEFAULT '',
                verified INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(src_id, rel_type, dst_id)
            );
            CREATE INDEX IF NOT EXISTS idx_rel_src ON relations(src_id, rel_type);
            CREATE INDEX IF NOT EXISTS idx_rel_dst ON relations(dst_id, rel_type);
        """)
        columns = {row["name"] for row in self.conn.execute("PRAGMA table_info(relations)")}
        if "verified" not in columns:
            self.conn.execute(
                "ALTER TABLE relations ADD COLUMN verified INTEGER NOT NULL DEFAULT 0"
            )
        self.conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_rel_verified_src "
            "ON relations(verified, src_id, rel_type)"
        )
        try:
            self.conn.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts
                USING fts5(id UNINDEXED, title_norm, author_norm, body_norm,
                           tokenize='unicode61')""")
            self.conn.commit()
            return True
        except sqlite3.OperationalError:
            self.conn.commit()
            return False

    def rebuild_fts_index(self) -> int:
        if not self.fts5_enabled:
            return 0
        self.conn.execute("DELETE FROM knowledge_fts")
        columns = {row["name"] for row in self.conn.execute("PRAGMA table_info(knowledge)")}
        if "record_kind" in columns:
            rows = self.conn.execute(
                "SELECT id,title,author,body FROM knowledge "
                "WHERE record_kind != 'poetry_collection'"
            ).fetchall()
        else:
            rows = self.conn.execute("SELECT id,title,author,body FROM knowledge").fetchall()
        self.conn.executemany(
            "INSERT INTO knowledge_fts(id,title_norm,author_norm,body_norm) VALUES(?,?,?,?)",
            [(r["id"], normalize_vi(r["title"]), normalize_vi(r["author"]),
              normalize_vi(r["body"])) for r in rows],
        )
        self.conn.commit()
        return len(rows)

    def _shared_term_edges(self, rows: list[sqlite3.Row]) -> list[tuple[Any, ...]]:
        """Create explicitly labelled, reproducible lexical-similarity edges.

        These edges assert shared indexed terms only, never authorship,
        influence, chronology, genre, or another literary fact.
        FTS5 bounds each record's candidate neighborhood before exact Jaccard.
        """
        if not self.fts5_enabled or len(rows) < 2:
            return []
        terms_by_id = {
            row["id"]: set(
                tokenize_vi(row["title"]) * FIELD_TITLE_WEIGHT
                + tokenize_vi(row["author"]) * FIELD_AUTHOR_WEIGHT
                + tokenize_vi(row["body"] or "") * FIELD_BODY_WEIGHT
            )
            for row in rows
        }
        edges: dict[tuple[str, str], tuple[Any, ...]] = {}
        for row in rows:
            source_id = row["id"]
            source_terms = terms_by_id[source_id]
            query_tokens = sorted(source_terms)
            if not query_tokens:
                continue
            query = self._fts_query(query_tokens)
            if not query:
                continue
            candidates = self.conn.execute(
                "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ? "
                "AND id != ? ORDER BY id LIMIT ?",
                (query, source_id, self.SHARED_TERMS_CANDIDATE_LIMIT),
            ).fetchall()
            for candidate in candidates:
                target_id = candidate["id"]
                target_terms = terms_by_id.get(target_id, set())
                intersection = len(source_terms & target_terms)
                if intersection < self.SHARED_TERMS_INTERSECTION_MIN:
                    continue
                similarity = jaccard_similarity(source_terms, target_terms)
                if similarity < self.SHARED_TERMS_JACCARD_MIN:
                    continue
                note = (
                    f"Lexical similarity only: Jaccard={similarity:.6f}; "
                    f"shared_terms={intersection}; not a factual literary relation"
                )
                edges[(source_id, target_id)] = (
                    source_id, "shared_terms", target_id, similarity, note, 1
                )
        return list(edges.values())

    def rebuild_relations_from_corpus(self) -> int:
        """Rebuild verified metadata and bounded lexical-similarity relations."""
        generated_types = (
            "same_author", "by_author", "has_genre", "part_of",
            "variant_of", "explicit_related", "shared_terms",
        )
        placeholders = ",".join("?" for _ in generated_types)
        self.conn.execute(
            f"DELETE FROM relations WHERE rel_type IN ({placeholders})",
            generated_types,
        )
        rows = self.conn.execute(
            "SELECT id,title,author,body,raw_json FROM knowledge ORDER BY id"
        ).fetchall()
        groups: dict[str, list[sqlite3.Row]] = {}
        known_ids = {row["id"] for row in rows}
        edges: dict[tuple[str, str, str], tuple[Any, ...]] = {}
        for row in rows:
            author_key = normalize_vi(row["author"] or "")
            if author_key:
                groups.setdefault(author_key, []).append(row)
        for group in groups.values():
            ids = sorted({row["id"] for row in group})
            # Sparse deterministic neighborhood avoids O(n^2) author cliques.
            # Each record receives at most MAX_RELATED_RECORDS outgoing links.
            if len(ids) > 1:
                for index, src in enumerate(ids):
                    for offset in range(1, min(self.MAX_RELATED_RECORDS, len(ids) - 1) + 1):
                        dst = ids[(index + offset) % len(ids)]
                        key = (src, "same_author", dst)
                        edges[key] = (
                            src, "same_author", dst, 1.0,
                            "Cùng giá trị trường tác giả trong metadata corpus", 1,
                        )

        relation_fields = (
            ("authorId", "by_author"), ("author_id", "by_author"),
            ("genreId", "has_genre"), ("genre_id", "has_genre"),
            ("collectionId", "part_of"), ("collection_id", "part_of"),
            ("variantOf", "variant_of"), ("variant_of", "variant_of"),
        )
        for row in rows:
            try:
                item = json.loads(row["raw_json"] or "{}")
            except (TypeError, ValueError):
                continue
            if not isinstance(item, dict):
                continue
            for field_name, rel_type in relation_fields:
                value = item.get(field_name)
                values = value if isinstance(value, list) else [value]
                for target in values:
                    target_id = str(target or "").strip()
                    if target_id in known_ids and target_id != row["id"]:
                        key = (row["id"], rel_type, target_id)
                        edges[key] = (
                            row["id"], rel_type, target_id, 1.0,
                            f"ID relation từ trường {field_name} trong metadata", 1,
                        )
            for field_name in ("relatedIds", "related_ids", "relatedWorks"):
                values = item.get(field_name, [])
                if isinstance(values, list):
                    for target in values:
                        target_id = (
                            str(target.get("id") or "").strip()
                            if isinstance(target, dict) else str(target or "").strip()
                        )
                        if target_id in known_ids and target_id != row["id"]:
                            key = (row["id"], "explicit_related", target_id)
                            edges[key] = (
                                row["id"], "explicit_related", target_id, 1.0,
                                f"ID relation từ trường {field_name} trong metadata", 1,
                            )

        for edge in self._shared_term_edges(rows):
            edges[(edge[0], edge[1], edge[2])] = edge
        if edges:
            self.conn.executemany(
                """INSERT OR REPLACE INTO relations
                   (src_id,rel_type,dst_id,weight,evidence_note,verified)
                   VALUES(?,?,?,?,?,?)""",
                list(edges.values()),
            )
        self.conn.commit()
        return len(edges)

    @staticmethod
    def _fts_query(tokens: list[str]) -> str:
        return " OR ".join(
            '"' + token.replace('"', '""') + '"*'
            for token in dict.fromkeys(tokens) if token
        )

    def search_bm25(self, query: str, limit: int = 8,
                    exact_boost: float = 50.0) -> list[RetrievalHit]:
        q_norm = normalize_vi(query)
        q_tokens = expand_bilingual_tokens(query)
        if not q_norm or limit <= 0:
            return []
        exact_rows = self.conn.execute(
            "SELECT id,title,author,raw_json FROM knowledge"
        ).fetchall()
        prefix_matches = [
            row for row in exact_rows
            if len(q_norm) >= 3
            and normalize_vi(row["id"].replace("-", " ")).startswith(q_norm)
            and normalize_vi(row["id"].replace("-", " ")) != q_norm
        ]
        if prefix_matches:
            prefix_matches.sort(key=lambda row: row["id"])
            return [RetrievalHit(row["id"], exact_boost * 0.9, "slug-prefix")
                    for row in prefix_matches[:limit]]
        exact = [
            row for row in exact_rows
            if q_norm in {
                normalize_vi(row["id"].replace("-", " ")),
                normalize_vi(row["title"]),
            }
        ]
        if exact:
            exact.sort(key=lambda row: row["id"])
            return [RetrievalHit(row["id"], exact_boost, "exact-match")
                    for row in exact[:limit]]
        phrase_matches = [
            row for row in exact_rows
            if normalize_vi(row["title"])
            and normalize_vi(row["title"]) in q_norm
        ]
        if phrase_matches:
            phrase_matches.sort(
                key=lambda row: (-len(normalize_vi(row["title"])), row["id"])
            )
            return [RetrievalHit(row["id"], exact_boost * 0.8, "title-phrase")
                    for row in phrase_matches[:limit]]
        if not q_tokens:
            return []
        candidate_ids: set[str] | None = None
        method = "python-bm25"
        if self.fts5_enabled:
            fts_query = self._fts_query(q_tokens)
            if fts_query:
                rows = self.conn.execute(
                    "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ?",
                    (fts_query,),
                ).fetchall()
                candidate_ids = {row["id"] for row in rows}
                method = "fts5-candidate+python-bm25"
        hits = self._search_python(
            q_tokens, limit, candidate_ids=candidate_ids, method=method
        )
        return hits if hits else self._search_fuzzy_metadata(query, exact_rows, limit)

    def _search_fuzzy_metadata(
        self, query: str, rows: list[sqlite3.Row], limit: int,
        threshold: float = 0.80, exact_boost: float = 50.0,
    ) -> list[RetrievalHit]:
        """Typo fallback on ID/title/author/aliases only, never body text."""
        needle = normalize_vi(query)
        if not needle or len(needle) > 80:
            return []
        matches: list[tuple[float, str]] = []
        for row in rows:
            fields = [
                normalize_vi(row["id"].replace("-", " ")),
                normalize_vi(row["title"]),
                normalize_vi(row["author"] or ""),
            ]
            try:
                metadata = json.loads(row["raw_json"] or "{}")
            except (TypeError, ValueError):
                metadata = {}
            if isinstance(metadata, dict):
                aliases = metadata.get("aliases", metadata.get("alias", []))
                if isinstance(aliases, str):
                    aliases = [aliases]
                if isinstance(aliases, list):
                    fields.extend(normalize_vi(value) for value in aliases
                                  if isinstance(value, str))
            similarity = max(
                (levenshtein_similarity(needle, value)
                 for value in fields if value and len(value) <= 256),
                default=0.0,
            )
            if similarity >= threshold:
                matches.append((similarity, row["id"]))
        matches.sort(key=lambda item: (-item[0], item[1]))
        return [RetrievalHit(record_id, round(exact_boost * similarity, 6), "fuzzy-match")
                for similarity, record_id in matches[:limit]]

    def _search_python(self, q_tokens: list[str], limit: int,
                       k1: float = BM25_K1, b: float = BM25_B,
                       candidate_ids: set[str] | None = None,
                       method: str = "python-bm25") -> list[RetrievalHit]:
        columns = {row["name"] for row in self.conn.execute("PRAGMA table_info(knowledge)")}
        if "record_kind" in columns:
            rows = self.conn.execute(
                "SELECT id,title,author,body FROM knowledge "
                "WHERE record_kind != 'poetry_collection'"
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT id,title,author,body FROM knowledge"
            ).fetchall()
        if not rows:
            return []
        docs: list[tuple[sqlite3.Row, Counter[str], int]] = []
        document_frequency: Counter[str] = Counter()
        total_length = 0
        unique_query_terms = set(q_tokens)
        for row in rows:
            weighted_terms = (
                tokenize_vi(row["title"]) * FIELD_TITLE_WEIGHT
                + tokenize_vi(row["author"]) * FIELD_AUTHOR_WEIGHT
                + tokenize_vi(row["body"] or "") * FIELD_BODY_WEIGHT
            )
            tf = Counter(weighted_terms)
            dl = len(weighted_terms)
            docs.append((row, tf, dl))
            total_length += dl
            document_frequency.update(term for term in unique_query_terms if tf[term] > 0)

        avgdl = total_length / max(len(docs), 1)
        hits: list[RetrievalHit] = []
        for row, tf, dl in docs:
            if candidate_ids is not None and row["id"] not in candidate_ids:
                continue
            score = 0.0
            for term in unique_query_terms:
                freq = tf.get(term, 0)
                if not freq:
                    continue
                df = document_frequency[term]
                idf = math.log(
                    1.0 + (len(docs) - df + 0.5) / (df + 0.5)
                )
                length_norm = 1.0 - b + b * (dl / max(avgdl, 1.0))
                denominator = freq + k1 * length_norm
                if denominator <= 0:
                    continue
                tf_sat = (freq * (k1 + 1.0)) / denominator
                score += idf * (tf_sat + BM25_DELTA)
            if score > 0.0:
                hits.append(RetrievalHit(row["id"], round(score, 6), method))
        hits.sort(key=lambda hit: (-hit.score, hit.record_id))
        return hits[:limit]

    def expand_graph(self, seed_ids: list[str],
                     max_seeds: int = GRAPH_MAX_SEEDS,
                     max_related: int = GRAPH_MAX_RELATED,
                     max_hops: int = GRAPH_MAX_HOPS,
                     allowed_rel_types: set[str] | None = None) -> list[GraphHit]:
        seeds = list(dict.fromkeys(str(s) for s in seed_ids if s))[:max_seeds]
        if not seeds or max_related <= 0 or max_hops <= 0:
            return []
        placeholders = ",".join("?" for _ in seeds)
        existing = {
            row["id"] for row in self.conn.execute(
                f"SELECT id FROM knowledge WHERE id IN ({placeholders})", seeds
            )
        }
        queue = deque((seed, 0, 1.0, []) for seed in seeds if seed in existing)
        best: dict[str, GraphHit] = {}
        best_score = {seed: 1.0 for seed in existing}
        while queue:
            current, hop, path_score, path = queue.popleft()
            if hop >= max_hops:
                continue
            sql = """SELECT r.dst_id,r.rel_type,r.weight,k.title
                     FROM relations r JOIN knowledge k ON k.id=r.dst_id
                     WHERE r.src_id=? AND r.verified=1"""
            params: tuple[Any, ...] = (current,)
            if allowed_rel_types:
                rels = sorted(allowed_rel_types)
                sql += " AND r.rel_type IN (" + ",".join("?" for _ in rels) + ")"
                params += tuple(rels)
            sql += " ORDER BY r.weight DESC,r.dst_id"
            for row in self.conn.execute(sql, params):
                dst = row["dst_id"]
                weight = max(0.0, min(1.0, float(row["weight"])))
                next_hop = hop + 1
                next_score = path_score * weight * (GRAPH_GAMMA ** hop)
                next_path = path + [(current, row["rel_type"], dst)]
                if dst not in existing and (
                    dst not in best or next_score > best[dst].score
                ):
                    best[dst] = GraphHit(
                        dst, row["title"], next_hop, round(next_score, 6), next_path
                    )
                if next_score > best_score.get(dst, -1.0) and next_hop < max_hops:
                    best_score[dst] = next_score
                    queue.append((dst, next_hop, next_score, next_path))
        return sorted(
            best.values(), key=lambda hit: (hit.hop, -hit.score, hit.record_id)
        )[:max_related]

    def find_shortest_path(
        self, source_id: str, target_id: str, max_hops: int = 3,
        allowed_rel_types: set[str] | None = None,
    ) -> list[tuple[str, str, str]] | None:
        """BFS over verified directed edges only; None means no verified path."""
        if source_id == target_id or max_hops <= 0:
            return [] if source_id == target_id else None
        queue = deque([(source_id, [])])
        visited_depth = {source_id: 0}
        while queue:
            current, path = queue.popleft()
            if len(path) >= max_hops:
                continue
            sql = (
                "SELECT dst_id,rel_type FROM relations "
                "WHERE src_id=? AND verified=1"
            )
            params: tuple[Any, ...] = (current,)
            if allowed_rel_types:
                rels = sorted(allowed_rel_types)
                sql += " AND rel_type IN (" + ",".join("?" for _ in rels) + ")"
                params += tuple(rels)
            sql += " ORDER BY dst_id,rel_type"
            for row in self.conn.execute(sql, params):
                next_id = row["dst_id"]
                next_path = path + [(current, row["rel_type"], next_id)]
                if next_id == target_id:
                    return next_path
                depth = len(next_path)
                if depth < visited_depth.get(next_id, max_hops + 1):
                    visited_depth[next_id] = depth
                    queue.append((next_id, next_path))
        return None

    def hybrid_retrieve(
        self, query: str
    ) -> tuple[list[RetrievalHit], list[GraphHit]]:
        primary = self.search_bm25(query, self.MAX_PRIMARY_RECORDS)
        seeds = [hit.record_id for hit in primary[:self.MAX_GRAPH_SEEDS]]
        related = self.expand_graph(
            seeds, self.MAX_GRAPH_SEEDS, self.MAX_RELATED_RECORDS,
            max_hops=self.MAX_GRAPH_HOPS,
        )
        return primary, related
