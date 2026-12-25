"""Bounded lexical and graph retrieval for Mộc; Python standard library only."""
from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from collections import Counter, deque
from dataclasses import dataclass, field
from typing import Any

from .ranking import BM25_K1, BM25_B, bm25_term_score


_STOPWORDS = {"va", "la", "cua", "cho", "trong", "mot", "nhung", "cac",
              "toi", "ban", "gi", "nao", "hay", "ve", "voi", "tu", "duoc",
              "den", "nay", "do", "co", "khong"}


def normalize_vi(text: str) -> str:
    value = str(text or "").replace("đ", "d").replace("Đ", "D").lower()
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9\s]+", " ", value).strip()


def tokenize_vi(text: str) -> list[str]:
    return [part for part in normalize_vi(text).split()
            if len(part) > 1 and part not in _STOPWORDS]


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
    """FTS5 BM25 with a smoothed Python fallback and bounded graph expansion."""

    MAX_PRIMARY_RECORDS = 8
    MAX_GRAPH_SEEDS = 5
    MAX_RELATED_RECORDS = 6

    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row
        self.fts5_enabled = self._init_schema()

    def _init_schema(self) -> bool:
        self.conn.executescript("""
            CREATE TABLE IF NOT EXISTS relations (
                src_id TEXT NOT NULL, rel_type TEXT NOT NULL, dst_id TEXT NOT NULL,
                weight REAL NOT NULL DEFAULT 1.0, evidence_note TEXT NOT NULL DEFAULT '',
                PRIMARY KEY(src_id, rel_type, dst_id)
            );
            CREATE INDEX IF NOT EXISTS idx_rel_src ON relations(src_id, rel_type);
            CREATE INDEX IF NOT EXISTS idx_rel_dst ON relations(dst_id, rel_type);
        """)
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
                "SELECT id,title,author,body FROM knowledge WHERE record_kind != 'poetry_collection'"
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

    def rebuild_relations_from_corpus(self) -> int:
        """Build only defensible author edges; never infer literary relations from word overlap."""
        self.conn.execute("DELETE FROM relations WHERE rel_type = 'same_author'")
        rows = self.conn.execute(
            "SELECT id,title,author,raw_json FROM knowledge"
        ).fetchall()
        groups: dict[str, list[sqlite3.Row]] = {}
        known_ids = {row["id"] for row in rows}
        edges = []
        for row in rows:
            key = normalize_vi(row["author"] or "")
            if key:
                groups.setdefault(key, []).append(row)
        for group in groups.values():
            ids = sorted({row["id"] for row in group})
            for src in ids:
                for dst in ids:
                    if src != dst:
                        edges.append((src, "same_author", dst, 1.0,
                                      "Cùng trường tác giả trong metadata corpus"))

        # Explicit ID references are stronger than lexical similarity. Only
        # create an edge when both endpoints already exist in knowledge.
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
                        edges.append((row["id"], rel_type, target_id, 1.0,
                                      f"ID relation từ trường {field_name} trong metadata"))
            for field_name in ("relatedIds", "related_ids", "relatedWorks"):
                values = item.get(field_name, [])
                if isinstance(values, list):
                    for target in values:
                        target_id = (str(target.get("id") or "").strip()
                                     if isinstance(target, dict) else str(target or "").strip())
                        if target_id in known_ids and target_id != row["id"]:
                            edges.append((row["id"], "explicit_related", target_id, 1.0,
                                          f"ID relation từ trường {field_name} trong metadata"))
        self.conn.executemany(
            """INSERT OR REPLACE INTO relations
               (src_id,rel_type,dst_id,weight,evidence_note) VALUES(?,?,?,?,?)""", edges)
        self.conn.commit()
        return len(edges)

    @staticmethod
    def _fts_query(tokens: list[str]) -> str:
        return " OR ".join('"' + token.replace('"', '""') + '"*'
                           for token in dict.fromkeys(tokens) if token)

    def search_bm25(self, query: str, limit: int = 8,
                    exact_boost: float = 50.0) -> list[RetrievalHit]:
        q_norm, q_tokens = normalize_vi(query), tokenize_vi(query)
        if not q_norm or limit <= 0:
            return []
        # Exact ID/title lookup bypasses tokenization so short IDs/titles and
        # stopword-only titles remain discoverable even when FTS has no terms.
        exact_rows = self.conn.execute("SELECT id,title FROM knowledge").fetchall()
        exact = [row for row in exact_rows
                 if q_norm in {normalize_vi(row["id"].replace("-", " ")),
                               normalize_vi(row["title"])}]
        if exact:
            exact.sort(key=lambda row: row["id"])
            return [RetrievalHit(row["id"], exact_boost, "exact-match")
                    for row in exact[:limit]]
        # If a query names one or more complete titles inside a longer request
        # (for example "so sánh Bài thơ A"), keep that exact-title set isolated
        # instead of letting shared generic words pull in unrelated records.
        phrase_matches = [row for row in exact_rows
                          if normalize_vi(row["title"])
                          and normalize_vi(row["title"]) in q_norm]
        if phrase_matches:
            phrase_matches.sort(key=lambda row: (-len(normalize_vi(row["title"])),
                                                  row["id"]))
            return [RetrievalHit(row["id"], exact_boost * 0.8, "title-phrase")
                    for row in phrase_matches[:limit]]
        if not q_tokens:
            return []
        candidate_ids = None
        if self.fts5_enabled:
            fts_query = self._fts_query(q_tokens)
            if fts_query:
                rows = self.conn.execute(
                    "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ? "
                    "ORDER BY bm25(knowledge_fts) LIMIT ?",
                    (fts_query, max(limit * 8, 64)),
                ).fetchall()
                candidate_ids = {row["id"] for row in rows}
                if not candidate_ids:
                    candidate_ids = None
        if candidate_ids is not None:
            fts_hits = self._search_python(
                q_norm, q_tokens, limit, exact_boost,
                candidate_ids=candidate_ids, method="fts5-candidate+okapi-bm25",
            )
            if fts_hits:
                return fts_hits
        return self._search_python(
            q_norm, q_tokens, limit, exact_boost,
            candidate_ids=None, method="python-bm25",
        )

    def _boost(self, score: float, q_norm: str, record_id: str, title: str,
               exact_boost: float) -> float:
        id_norm = normalize_vi(record_id.replace("-", " "))
        title_norm = normalize_vi(title)
        if q_norm in {id_norm, title_norm}:
            return score + exact_boost
        if title_norm and q_norm in title_norm:
            return score + exact_boost * 0.4
        return score

    def _search_fts5(self, q_norm: str, q_tokens: list[str], limit: int,
                     exact_boost: float) -> tuple[list[RetrievalHit], bool]:
        query = self._fts_query(q_tokens)
        if not query:
            return [], False
        rows = self.conn.execute("""
            SELECT k.id, k.title, -bm25(knowledge_fts,0.0,10.0,5.0,1.0) AS raw_score
            FROM knowledge_fts JOIN knowledge k ON k.id=knowledge_fts.id
            WHERE knowledge_fts MATCH ?
            ORDER BY raw_score DESC LIMIT ?
        """, (query, max(limit * 3, 24))).fetchall()
        raw_positive = any(float(row["raw_score"] or 0.0) > 0.0 for row in rows)
        hits = [RetrievalHit(row["id"],
                round(self._boost(max(0.0, float(row["raw_score"] or 0.0)),
                                  q_norm, row["id"], row["title"], exact_boost), 6),
                "fts5-bm25") for row in rows]
        hits.sort(key=lambda hit: (-hit.score, hit.record_id))
        return hits[:limit], raw_positive

    def _search_python(self, q_norm: str, q_tokens: list[str], limit: int,
                       exact_boost: float, k1: float = BM25_K1,
                       b: float = BM25_B, candidate_ids: set[str] | None = None,
                       method: str = "python-bm25") -> list[RetrievalHit]:
        columns = {row["name"] for row in self.conn.execute("PRAGMA table_info(knowledge)")}
        if "record_kind" in columns:
            rows = self.conn.execute(
                "SELECT id,title,author,body FROM knowledge WHERE record_kind != 'poetry_collection'"
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT id,title,author,body FROM knowledge").fetchall()
        if not rows:
            return []
        docs, df, total_len = [], Counter(), 0
        for row in rows:
            terms = (tokenize_vi(row["title"]) * 3
                     + tokenize_vi(row["author"]) * 2
                     + tokenize_vi(row["body"] or ""))
            tf, dl = Counter(terms), len(terms)
            docs.append((row, tf, dl))
            total_len += dl
            for term in set(q_tokens):
                if tf.get(term):
                    df[term] += 1
        avgdl = total_len / len(docs) if docs else 1.0
        hits = []
        for row, tf, dl in docs:
            score = 0.0
            for term in q_tokens:
                freq = tf.get(term, 0)
                if not freq:
                    continue
                doc_freq = df[term]
                score += bm25_term_score(
                    freq, doc_freq, len(docs), dl, avgdl, k1=k1, b=b
                )
            if candidate_ids is None or row["id"] in candidate_ids:
                if score > 0:
                    hits.append(RetrievalHit(row["id"], round(score, 6), method))
        hits.sort(key=lambda hit: (-hit.score, hit.record_id))
        return hits[:limit]

    def expand_graph(self, seed_ids: list[str], max_seeds: int = 5,
                     max_related: int = 6, max_hops: int = 2,
                     allowed_rel_types: set[str] | None = None) -> list[GraphHit]:
        seeds = list(dict.fromkeys(s for s in seed_ids if s))[:max_seeds]
        if not seeds or max_related <= 0 or max_hops <= 0:
            return []
        placeholders = ",".join("?" for _ in seeds)
        existing = {r["id"] for r in self.conn.execute(
            f"SELECT id FROM knowledge WHERE id IN ({placeholders})", seeds)}
        queue = deque((seed, 0, 1.0, []) for seed in seeds if seed in existing)
        best: dict[str, GraphHit] = {}
        best_score = {seed: 1.0 for seed in existing}
        while queue:
            current, hop, path_score, path = queue.popleft()
            if hop >= max_hops:
                continue
            sql = """SELECT r.dst_id,r.rel_type,r.weight,k.title
                     FROM relations r JOIN knowledge k ON k.id=r.dst_id
                     WHERE r.src_id=?"""
            params: tuple[Any, ...] = (current,)
            if allowed_rel_types:
                rels = sorted(allowed_rel_types)
                sql += " AND r.rel_type IN (" + ",".join("?" for _ in rels) + ")"
                params += tuple(rels)
            sql += " ORDER BY r.weight DESC,r.dst_id"
            for row in self.conn.execute(sql, params):
                dst = row["dst_id"]
                next_hop = hop + 1
                next_score = path_score * float(row["weight"]) * (0.7 ** hop)
                next_path = path + [(current, row["rel_type"], dst)]
                if dst not in existing and (dst not in best or next_score > best[dst].score):
                    best[dst] = GraphHit(dst, row["title"], next_hop,
                                         round(next_score, 6), next_path)
                if next_score > best_score.get(dst, -1.0) and next_hop < max_hops:
                    best_score[dst] = next_score
                    queue.append((dst, next_hop, next_score, next_path))
        return sorted(best.values(), key=lambda hit: (hit.hop, -hit.score,
                                                       hit.record_id))[:max_related]

    def hybrid_retrieve(self, query: str) -> tuple[list[RetrievalHit], list[GraphHit]]:
        primary = self.search_bm25(query, self.MAX_PRIMARY_RECORDS)
        seeds = [hit.record_id for hit in primary[:self.MAX_GRAPH_SEEDS]]
        related = self.expand_graph(seeds, self.MAX_GRAPH_SEEDS,
                                    self.MAX_RELATED_RECORDS, max_hops=3)
        return primary, related
