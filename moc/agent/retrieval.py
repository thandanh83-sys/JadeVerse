"""Mộc v1.2 retrieval: FTS5 candidate generation, one Python scorer, typed BFS.

The DB adapter preserves the existing knowledge table and migrates legacy
relations/graph tables in place. FTS5 is an internal-content index synchronised
by SQLite triggers; it never supplies a relevance score.
"""
from __future__ import annotations

import json
import math
import re
import sqlite3
from collections import Counter, defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Iterable

from .language import normalize_text, query_features, tokenize_text
from .store import (
    ALLOWED_EDGE_TYPES, ALLOWED_NODE_TYPES, B_TOTAL_DEFAULT, EPS,
    EDGE_WEIGHTS, GRAPH_GAMMA, GRAPH_MAX_HOPS, GRAPH_MAX_SEEDS,
    GRAPH_SHORTEST_MAX_HOPS, GRAPH_TOP_K_PATHS, JACCARD_MIN,
    MAX_PRIMARY_RECORDS, MAX_RELATED_RECORDS, NO_VERIFIED_RELATIONSHIP,
    SHARED_INTER_MIN, BIGRAM_SEPARATOR, bm25_mml_scores, exact_match_score,
    fuzzy_metadata_similarity, levenshtein_score, metadata_jaccard,
    path_id, path_score, q10, rank_breakdowns, score0_seeds,
    softmax_evidence_budget, prepare_bm25_corpus,
)

# Module-level alias keeps function defaults and the v1.2 constant name explicit.
MAX_GRAPH_SEEDS = GRAPH_MAX_SEEDS


def normalize_vi(text: str) -> str:
    return normalize_text(text)


def tokenize_vi(text: str) -> list[str]:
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
    rel_paths: list[list[tuple[str, str, str]]] = field(default_factory=list)
    edge_paths: list[tuple[int, ...]] = field(default_factory=list)


class MocKnowledgeIndex:
    """Single lexical scorer + verified typed graph + v1.2 top/related pipeline."""

    MAX_PRIMARY_RECORDS = MAX_PRIMARY_RECORDS
    MAX_GRAPH_SEEDS = GRAPH_MAX_SEEDS
    MAX_RELATED_RECORDS = MAX_RELATED_RECORDS
    MAX_GRAPH_HOPS = GRAPH_MAX_HOPS
    GRAPH_SHORTEST_MAX_HOPS = GRAPH_SHORTEST_MAX_HOPS
    SHARED_TERMS_JACCARD_MIN = JACCARD_MIN
    SHARED_TERMS_INTERSECTION_MIN = SHARED_INTER_MIN
    SHARED_TERMS_CANDIDATE_LIMIT = 64

    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row
        self.conn.create_function(
            "moc_norm", 1, normalize_text, deterministic=True
        )
        self.fts5_enabled = self._init_schema()
        self.last_fuzzy_suggestions: list[RetrievalHit] = []
        self.last_pipeline: dict[str, Any] = {}
        # The cache is valid only while the knowledge revision and SQLite
        # external-write version remain unchanged. Standalone/legacy indexes
        # without the DataHub revision table use an uncached safe fallback.
        self._corpus_snapshot: dict[str, Any] | None = None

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
            CREATE TABLE IF NOT EXISTS graph_nodes (
                node_id TEXT PRIMARY KEY,
                node_type TEXT NOT NULL,
                display_name TEXT NOT NULL DEFAULT ''
            );
            CREATE INDEX IF NOT EXISTS idx_graph_node_type ON graph_nodes(node_type);
            CREATE TABLE IF NOT EXISTS graph_edges (
                edge_id INTEGER,
                src_type TEXT NOT NULL DEFAULT 'record'
                    CHECK(src_type IN ('record','author','genre','edition','status')),
                src_id TEXT NOT NULL,
                dst_type TEXT NOT NULL DEFAULT 'record'
                    CHECK(dst_type IN ('record','author','genre','edition','status')),
                dst_id TEXT NOT NULL,
                rel_type TEXT NOT NULL,
                weight REAL NOT NULL DEFAULT 1.0,
                evidence_note TEXT NOT NULL DEFAULT '',
                verified INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(src_id, rel_type, dst_id),
                CHECK(rel_type IN (
                    'author_of','written_by','in_genre','has_edition','variant_of',
                    'next_poem','prev_poem','has_status','shared_terms'
                ))
            );
            CREATE INDEX IF NOT EXISTS idx_graph_edges_src
                ON graph_edges(src_id, verified, rel_type);
            CREATE INDEX IF NOT EXISTS idx_graph_edges_dst
                ON graph_edges(dst_id, verified, rel_type);
            CREATE TABLE IF NOT EXISTS corpus_stats (
                key TEXT PRIMARY KEY,
                value REAL NOT NULL
            );
        """)
        relation_columns = {
            row["name"] for row in self.conn.execute("PRAGMA table_info(relations)")
        }
        if "verified" not in relation_columns:
            self.conn.execute(
                "ALTER TABLE relations ADD COLUMN verified INTEGER NOT NULL DEFAULT 0"
            )
        edge_columns = {
            row["name"] for row in self.conn.execute("PRAGMA table_info(graph_edges)")
        }
        if "edge_id" not in edge_columns:
            self.conn.execute("ALTER TABLE graph_edges ADD COLUMN edge_id INTEGER")
        if "src_type" not in edge_columns:
            self.conn.execute(
                "ALTER TABLE graph_edges ADD COLUMN src_type TEXT NOT NULL DEFAULT 'record'"
            )
        if "dst_type" not in edge_columns:
            self.conn.execute(
                "ALTER TABLE graph_edges ADD COLUMN dst_type TEXT NOT NULL DEFAULT 'record'"
            )
        self.conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_graph_edge_id ON graph_edges(edge_id)"
        )
        self.conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_graph_edge_types "
            "ON graph_edges(src_type,dst_type,verified)"
        )

        # FTS5 is intentionally an internal index so old database layouts can
        # migrate without replacing the canonical knowledge table.
        has_knowledge = self.conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge'"
        ).fetchone()
        if not has_knowledge:
            return False
        try:
            self.conn.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts
                USING fts5(id UNINDEXED,title_norm,author_norm,body_norm,
                           tokenize='unicode61 remove_diacritics 2')""")
            self.conn.executescript("""
                DROP TRIGGER IF EXISTS trg_knowledge_fts_insert;
                DROP TRIGGER IF EXISTS trg_knowledge_fts_delete;
                DROP TRIGGER IF EXISTS trg_knowledge_fts_update;

                CREATE TRIGGER IF NOT EXISTS trg_knowledge_fts_insert
                AFTER INSERT ON knowledge BEGIN
                    INSERT INTO knowledge_fts(rowid,id,title_norm,author_norm,body_norm)
                    VALUES(NEW.rowid,NEW.id,moc_norm(NEW.title),
                           moc_norm(NEW.author),moc_norm(NEW.body));
                END;
                CREATE TRIGGER IF NOT EXISTS trg_knowledge_fts_delete
                AFTER DELETE ON knowledge BEGIN
                    DELETE FROM knowledge_fts WHERE rowid=OLD.rowid;
                END;
                CREATE TRIGGER IF NOT EXISTS trg_knowledge_fts_update
                AFTER UPDATE OF id,title,author,body ON knowledge BEGIN
                    DELETE FROM knowledge_fts WHERE rowid=OLD.rowid;
                    INSERT INTO knowledge_fts(rowid,id,title_norm,author_norm,body_norm)
                    VALUES(NEW.rowid,NEW.id,moc_norm(NEW.title),
                           moc_norm(NEW.author),moc_norm(NEW.body));
                END;
            """)
            self.conn.commit()
            return True
        except sqlite3.OperationalError:
            self.conn.commit()
            return False

    def _knowledge_rows(self) -> list[sqlite3.Row]:
        columns = {
            row["name"] for row in self.conn.execute("PRAGMA table_info(knowledge)")
        }
        if "record_kind" in columns:
            return self.conn.execute(
                "SELECT rowid AS _rowid_,* FROM knowledge "
                "WHERE record_kind != 'poetry_collection' ORDER BY id"
            ).fetchall()
        return self.conn.execute(
            "SELECT rowid AS _rowid_,* FROM knowledge ORDER BY id"
        ).fetchall()

    @staticmethod
    def _raw(row: sqlite3.Row) -> dict[str, Any]:
        try:
            value = json.loads(row["raw_json"] or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return value if isinstance(value, dict) else {}

    @staticmethod
    def _values(value: Any) -> list[str]:
        if value is None:
            return []
        candidates = value if isinstance(value, list) else [value]
        result = []
        for item in candidates:
            if isinstance(item, dict):
                item = item.get("id")
            text = str(item or "").strip()
            if text:
                result.append(text)
        return list(dict.fromkeys(result))

    @staticmethod
    def _metadata_verified(raw: dict[str, Any]) -> bool:
        values = [
            str(raw.get(key) or "").strip().lower()
            for key in (
                "referenceStatus", "verificationStatus", "recordStatus",
                "authorshipStatus", "attributionStatus",
            )
        ]
        if any("disputed" in value for value in values):
            return False
        return any(value == "verified" or value.startswith("verified_") for value in values)

    def rebuild_fts_index(self) -> int:
        if not self.fts5_enabled:
            return 0
        self.conn.execute("DELETE FROM knowledge_fts")
        rows = self._knowledge_rows()
        self.conn.executemany(
            """INSERT INTO knowledge_fts(rowid,id,title_norm,author_norm,body_norm)
               VALUES(?,?,?,?,?)""",
            [
                (
                    int(row["_rowid_"]), row["id"],
                    normalize_vi(row["title"]), normalize_vi(row["author"] or ""),
                    normalize_vi(row["body"] or ""),
                )
                for row in rows
            ],
        )
        self.conn.commit()
        self.rebuild_corpus_stats(rows)
        return len(rows)

    def rebuild_corpus_stats(self, rows: list[sqlite3.Row] | None = None) -> int:
        """Batch cache N, field avgdl and corpus-wide document frequency."""
        source_rows = rows if rows is not None else self._knowledge_rows()
        fields = ("title", "author", "body")
        totals = {field: 0 for field in fields}
        dfs: Counter[str] = Counter()
        for row in source_rows:
            present: set[str] = set()
            for field in fields:
                tokens = tokenize_text(str(row[field] or ""))
                totals[field] += len(tokens)
                present.update(tokens)
            for term in present:
                dfs[term] += 1
        n_docs = len(source_rows)
        stats: dict[str, float] = {"N": float(n_docs)}
        for field in fields:
            stats[f"avgdl_{field}"] = max(totals[field] / max(n_docs, 1), 1.0)
        stats.update({f"df:{term}": float(value) for term, value in dfs.items()})
        self.conn.execute("DELETE FROM corpus_stats")
        self.conn.executemany(
            "INSERT INTO corpus_stats(key,value) VALUES(?,?)",
            list(stats.items()),
        )
        self.conn.commit()
        return len(stats)

    def load_corpus_stats(self) -> dict[str, float]:
        return {
            str(row["key"]): float(row["value"])
            for row in self.conn.execute("SELECT key,value FROM corpus_stats")
        }

    def _record_aliases(self, raw: dict[str, Any]) -> list[str]:
        aliases = raw.get("aliases", raw.get("alias", []))
        if isinstance(aliases, str):
            aliases = aliases.split("|")
        if not isinstance(aliases, list):
            return []
        return [
            str(value) for value in aliases
            if isinstance(value, str) and value.strip()
        ]

    def _shared_term_edges(
        self, rows: list[sqlite3.Row], raw_by_id: dict[str, dict[str, Any]]
    ) -> list[tuple[str, str, str, float, str, int]]:
        """Symmetric computed edges from title+aliases only; author/body excluded."""
        terms: dict[str, set[str]] = {}
        postings: dict[str, list[str]] = defaultdict(list)
        for row in rows:
            fields = [str(row["title"] or "")]
            fields.extend(self._record_aliases(raw_by_id[row["id"]]))
            token_set = {token for field in fields for token in tokenize_text(field)}
            terms[row["id"]] = token_set
            for token in token_set:
                postings[token].append(row["id"])

        edges: dict[tuple[str, str, str], tuple[str, str, str, float, str, int]] = {}
        for source_id in sorted(terms):
            intersections: Counter[str] = Counter()
            for token in terms[source_id]:
                for target_id in postings.get(token, []):
                    if target_id != source_id:
                        intersections[target_id] += 1
            candidates = sorted(
                intersections, key=lambda target: (-intersections[target], target)
            )[:self.SHARED_TERMS_CANDIDATE_LIMIT]
            for target_id in candidates:
                intersection = intersections[target_id]
                if intersection < self.SHARED_TERMS_INTERSECTION_MIN:
                    continue
                union = terms[source_id] | terms[target_id]
                similarity = intersection / max(len(union), 1)
                if similarity < self.SHARED_TERMS_JACCARD_MIN:
                    continue
                note = (
                    "Title+aliases lexical overlap only; deterministic and verified; "
                    f"Jaccard={similarity:.6f}; intersection={intersection}; "
                    "not a literary or authorship claim."
                )
                for src, dst in ((source_id, target_id), (target_id, source_id)):
                    edges[(src, "shared_terms", dst)] = (
                        src, "shared_terms", dst, similarity, note, 1
                    )
        return list(edges.values())

    def rebuild_typed_graph(self) -> int:
        # Graph identity covers every knowledge row, including collection
        # metadata. BM25 intentionally excludes poetry_collection records, but
        # that retrieval exclusion must not remove their typed record nodes.
        all_rows = self.conn.execute(
            "SELECT rowid AS _rowid_,* FROM knowledge ORDER BY id"
        ).fetchall()
        rows = [
            row for row in all_rows
            if "record_kind" not in row.keys() or row["record_kind"] != "poetry_collection"
        ]
        raw_by_id = {row["id"]: self._raw(row) for row in all_rows}
        nodes: dict[str, tuple[str, str]] = {}
        edges: dict[
            tuple[str, str, str], tuple[str, str, str, float, str, int]
        ] = {}
        known_ids = {row["id"] for row in all_rows}
        source_ids: dict[str, list[str]] = defaultdict(list)
        author_names: dict[str, str] = {}

        for row in rows:
            raw = raw_by_id[row["id"]]
            source_id = str(raw.get("_moc_source_id") or raw.get("id") or "").strip()
            if source_id:
                source_ids[source_id].append(row["id"])
            source_path = str(raw.get("_moc_source_path") or "")
            if source_path.startswith("van/tac-gia/"):
                display = str(row["title"] or "").strip()
                prefix = "Chân Dung Tác Giả:"
                if display.lower().startswith(prefix.lower()):
                    display = display[len(prefix):].strip()
                if display:
                    author_names[normalize_vi(display)] = source_id or row["id"]

        def add_node(node_id: str, node_type: str, display: str) -> None:
            if node_type in ALLOWED_NODE_TYPES:
                nodes[node_id] = (node_type, display)

        def add_edge(
            src: str, rel: str, dst: str, weight: float,
            note: str, verified: bool,
        ) -> None:
            if rel not in ALLOWED_EDGE_TYPES or src == dst:
                return
            if src not in nodes or dst not in nodes:
                return
            edges[(src, rel, dst)] = (
                src, rel, dst, max(0.0, min(1.0, float(weight))),
                note[:500], 1 if verified else 0,
            )

        for row in all_rows:
            add_node(row["id"], "record", str(row["title"] or row["id"]))

        for row in rows:
            record_id = row["id"]
            raw = raw_by_id[record_id]
            verified = self._metadata_verified(raw)

            author_ids = self._values(raw.get("authorId", raw.get("author_id")))
            author_name = str(row["author"] or raw.get("author") or "").strip()
            if not author_ids and author_name:
                mapped = author_names.get(normalize_vi(author_name))
                if mapped:
                    author_ids = [mapped]
            for author_id in author_ids:
                node_id = "author:" + author_id
                add_node(node_id, "author", author_name or author_id)
                add_edge(
                    record_id, "written_by", node_id, EDGE_WEIGHTS["written_by"],
                    "Explicit author identifier; metadata marked verified", verified,
                )
                add_edge(
                    node_id, "author_of", record_id, EDGE_WEIGHTS["author_of"],
                    "Explicit author identifier; metadata marked verified", verified,
                )

            genre_ids = self._values(raw.get("genreIds", raw.get("genre_ids")))
            genre_ids.extend(self._values(raw.get("categoryId", raw.get("category_id"))))
            genre_ids.extend(self._values(raw.get("genreId", raw.get("genre_id"))))
            for genre_id in dict.fromkeys(genre_ids):
                node_id = "genre:" + genre_id
                add_node(node_id, "genre", genre_id)
                note = "Explicit record-to-genre membership; metadata verification required"
                add_edge(record_id, "in_genre", node_id, EDGE_WEIGHTS["in_genre"], note, verified)

            editions = self._values(raw.get("edition"))
            editions.extend(self._values(raw.get("sourceEdition", raw.get("source_edition"))))
            edition_verified = (
                str(raw.get("editionReferenceStatus") or "").strip().lower() == "verified"
            )
            for edition in dict.fromkeys(editions):
                node_id = "edition:" + normalize_vi(edition)
                add_node(node_id, "edition", edition)
                note = "Explicit record-to-edition metadata; editionReferenceStatus verified"
                add_edge(record_id, "has_edition", node_id, EDGE_WEIGHTS["has_edition"],
                         note, edition_verified)

            status_values = []
            for key in (
                "recordStatus", "referenceStatus", "contentReferenceStatus",
                "verificationStatus", "textStatus", "text_status",
            ):
                status_values.extend(self._values(raw.get(key)))
            if not status_values:
                status_values.extend(self._values(
                    row["text_status"] if "text_status" in row.keys() else None
                ))
            for status in dict.fromkeys(status_values):
                node_id = "status:" + normalize_vi(status)
                add_node(node_id, "status", status)
                note = "Explicit directed record-to-status metadata"
                add_edge(record_id, "has_status", node_id, EDGE_WEIGHTS["has_status"], note, verified)

            for field_name, rel_type in (
                ("variantOf", "variant_of"), ("variant_of", "variant_of"),
                ("nextPoem", "next_poem"), ("next_poem", "next_poem"),
                ("prevPoem", "prev_poem"), ("prev_poem", "prev_poem"),
            ):
                for target in self._values(raw.get(field_name)):
                    targets = [target] if target in known_ids else source_ids.get(target, [])
                    if len(targets) == 1:
                        weight = EDGE_WEIGHTS[rel_type]
                        add_edge(
                            record_id, rel_type, targets[0], weight,
                            f"Explicit record ID relation in {field_name}", verified,
                        )

        # Only verified explicit work declarations create author-profile edges.
        for row in rows:
            raw = raw_by_id[row["id"]]
            if not str(raw.get("_moc_source_path") or "").startswith("van/tac-gia/"):
                continue
            author_source_id = str(raw.get("_moc_source_id") or raw.get("id") or "").strip()
            if not author_source_id:
                continue
            author_node = "author:" + author_source_id
            add_node(author_node, "author", str(row["title"] or author_source_id))
            works = raw.get("works", [])
            if not isinstance(works, list):
                continue
            for work in works:
                if not isinstance(work, dict):
                    continue
                if str(work.get("referenceStatus") or "").strip().lower() != "verified":
                    continue
                target = str(work.get("id") or "").strip()
                targets = [target] if target in known_ids else source_ids.get(target, [])
                if len(targets) != 1:
                    continue
                target_id = targets[0]
                add_edge(author_node, "author_of", target_id, 1.0,
                         "Verified explicit author-profile works[] entry", True)
                add_edge(target_id, "written_by", author_node, 1.0,
                         "Verified explicit author-profile works[] entry", True)

        for edge in self._shared_term_edges(rows, raw_by_id):
            edges[(edge[0], edge[1], edge[2])] = edge

        self.conn.execute("DELETE FROM graph_edges")
        self.conn.execute("DELETE FROM graph_nodes")
        if nodes:
            self.conn.executemany(
                "INSERT INTO graph_nodes(node_id,node_type,display_name) VALUES(?,?,?)",
                [
                    (node_id, node_type, display)
                    for node_id, (node_type, display) in sorted(nodes.items())
                ],
            )
        ordered_edges = sorted(edges.values(), key=lambda edge: (edge[0], edge[1], edge[2]))
        if ordered_edges:
            self.conn.executemany(
                """INSERT INTO graph_edges
                   (edge_id,src_type,src_id,dst_type,dst_id,rel_type,
                    weight,evidence_note,verified)
                   VALUES(?,?,?,?,?,?,?,?,?)""",
                [
                    (
                        index, nodes[src][0], src, nodes[dst][0], dst,
                        rel, weight, note, verified,
                    )
                    for index, (src, rel, dst, weight, note, verified)
                    in enumerate(ordered_edges, 1)
                ],
            )
        self.conn.commit()
        return len(ordered_edges)

    def rebuild_relations_from_corpus(self) -> int:
        return self.rebuild_typed_graph()

    @staticmethod
    def _fts_query(tokens: list[str], bigrams: list[tuple[str, str]]) -> str:
        terms = [
            '"' + token.replace('"', '""') + '"*'
            for token in dict.fromkeys(tokens) if token
        ]
        terms.extend(
            '"' + " ".join(pair).replace('"', '""') + '"'
            for pair in bigrams
        )
        return " OR ".join(dict.fromkeys(terms))

    def _knowledge_revision_key(self) -> tuple[int, int] | None:
        try:
            row = self.conn.execute(
                "SELECT revision FROM moc_datahub_revision WHERE singleton=1"
            ).fetchone()
            if row is None:
                return None
            revision = int(row[0])
            data_version = int(self.conn.execute("PRAGMA data_version").fetchone()[0])
            return revision, data_version
        except sqlite3.Error:
            return None

    def _query_corpus_snapshot(
        self,
    ) -> tuple[list[sqlite3.Row], dict[str, Any], dict[str, float]]:
        key = self._knowledge_revision_key()
        cached = self._corpus_snapshot
        if key is not None and cached is not None and cached.get("key") == key:
            return cached["rows"], cached["prepared_documents"], cached["corpus_stats"]

        rows = self._knowledge_rows()
        prepared_documents, corpus_stats = prepare_bm25_corpus(rows)
        if key is not None:
            self._corpus_snapshot = {
                "key": key,
                "rows": rows,
                "prepared_documents": prepared_documents,
                "corpus_stats": corpus_stats,
            }
        return rows, prepared_documents, corpus_stats

    def score_query(self, query: str) -> dict[str, Any]:
        """Build C0/C1; all BM25 and Lev scores are Python calculations."""
        q_norm = normalize_vi(query)
        if not q_norm:
            rows = self._knowledge_rows()
            return {
                "rows": [], "corpus_rows": rows, "exact_scores": {},
                "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                "candidate_ids": set(), "c0_ids": set(), "q_norm": "",
                "query_tokens": [], "query_bigrams": [], "empty_query": True,
            }

        rows, prepared_documents, corpus_stats = self._query_corpus_snapshot()
        query_tokens, query_bigrams, _original = query_features(query)
        exact_all = {
            str(row["id"]): score for row in rows
            if (score := exact_match_score(query, row)) > 0.0
        }
        # A full ID/title identity match is a direct lookup, not a broad FTS query.
        # Keep the candidate set precise while retaining the exact score unchanged.
        direct_ids = {
            record_id for record_id, score in exact_all.items()
            if score >= 5.0
        }
        c0_ids: set[str] = set(direct_ids or exact_all)

        if not direct_ids and (query_tokens or query_bigrams):
            if self.fts5_enabled:
                expression = self._fts_query(query_tokens, query_bigrams)
                if expression:
                    try:
                        found = self.conn.execute(
                            "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ?",
                            (expression,),
                        ).fetchall()
                        c0_ids.update(str(row["id"]) for row in found)
                    except sqlite3.OperationalError:
                        # FTS parse/runtime failure degrades to a deterministic scan.
                        c0_ids.update(str(row["id"]) for row in rows)
            else:
                c0_ids.update(str(row["id"]) for row in rows)

        # B11: typo fallback must inspect the whole corpus, not only FTS hits.
        # G11: when Q is empty, only exact ID/title matching is permitted.
        if not c0_ids and query_tokens and q_norm:
            c0_ids = {str(row["id"]) for row in rows}

        candidate_rows = [row for row in rows if str(row["id"]) in c0_ids]
        if not candidate_rows:
            return {
                "rows": [], "corpus_rows": rows, "exact_scores": {},
                "bm25_scores": {}, "lev_scores": {}, "jaccard_scores": {},
                "candidate_ids": set(), "c0_ids": c0_ids, "q_norm": q_norm,
                "query_tokens": query_tokens, "query_bigrams": query_bigrams,
                "empty_query": False,
            }

        candidate_ids = {str(row["id"]) for row in candidate_rows}
        # Corpus tokens and BM25 statistics are revision-cached; the BM25
        # equations and the candidate policy remain unchanged.
        # FTS5 remains a fast candidate hint, but it must not hide relevant
        # records when some query terms tokenize differently. Score BM25 over
        # the complete corpus with the frozen Store function, then admit every
        # positive lexical candidate to the same Store ranking pipeline.
        bm25_candidate_ids = (
            candidate_ids if direct_ids
            else {str(row["id"]) for row in rows}
        )
        bm25_scores = (
            bm25_mml_scores(
                rows, query, candidate_ids=bm25_candidate_ids,
                corpus_stats=corpus_stats, prepared_documents=prepared_documents
            )
            if query_tokens else {}
        )
        if not direct_ids:
            candidate_ids.update(
                record_id for record_id, score in bm25_scores.items()
                if float(score) > EPS
            )
            candidate_rows = [
                row for row in rows if str(row["id"]) in candidate_ids
            ]

        # Preserve contiguous body-phrase hits as candidates even when FTS5
        # tokenization or a zero-IDF term omits them. This is candidate
        # generation only: the frozen Store score is never rewritten.
        phrase_tokens = tokenize_text(query)
        body_phrase_ids: set[str] = set()
        if len(phrase_tokens) >= 2:
            # SQLite performs the exact Unicode substring scan in C; avoid
            # re-tokenizing every long poem in Python on every query.
            body_phrase_ids = {
                str(row["id"])
                for row in self.conn.execute(
                    "SELECT id FROM knowledge WHERE instr(lower(COALESCE(body,'')), lower(?)) > 0",
                    (query,),
                ).fetchall()
            }
            candidate_ids.update(body_phrase_ids)
            candidate_rows = [
                row for row in rows if str(row["id"]) in candidate_ids
            ]

        exact_scores = {
            key: exact_all[key] for key in candidate_ids if key in exact_all
        }
        lev_scores: dict[str, float] = {}
        if query_tokens:
            for row in candidate_rows:
                record_id = str(row["id"])
                if (
                    exact_scores.get(record_id, 0.0) <= 0.0
                    and bm25_scores.get(record_id, 0.0) < EPS
                ):
                    lev_scores[record_id] = levenshtein_score(query, row)
        jaccard_scores = {
            str(row["id"]): metadata_jaccard(query_tokens, row)
            for row in candidate_rows
        }
        return {
            "rows": candidate_rows,
            "corpus_rows": rows,
            "exact_scores": exact_scores,
            "bm25_scores": bm25_scores,
            "lev_scores": lev_scores,
            "jaccard_scores": jaccard_scores,
            "candidate_ids": candidate_ids,
            "c0_ids": c0_ids,
            "body_phrase_ids": body_phrase_ids,
            "q_norm": q_norm,
            "query_tokens": query_tokens,
            "query_bigrams": query_bigrams,
            "empty_query": False,
        }

    @staticmethod
    def hits_from_score_data(data: dict[str, Any], limit: int = 8) -> list[RetrievalHit]:
        hits: list[RetrievalHit] = []
        for row in data["rows"]:
            record_id = str(row["id"])
            exact = float(data["exact_scores"].get(record_id, 0.0))
            bm25 = float(data["bm25_scores"].get(record_id, 0.0))
            lev = float(data.get("lev_scores", {}).get(record_id, 0.0))
            if exact <= 0 and bm25 <= EPS and lev <= 0:
                continue
            if exact >= 5.0:
                method = "exact-match"
            elif exact > 0:
                method = "title-phrase"
            elif bm25 > EPS:
                method = "bm25-mml"
            else:
                method = "levenshtein"
            hits.append(RetrievalHit(record_id, exact + bm25 + lev, method))
        hits.sort(key=lambda hit: (-q10(hit.score, 6), hit.record_id))
        return hits[:max(0, min(int(limit), MAX_PRIMARY_RECORDS))]

    def search_bm25(
        self, query: str, limit: int = 8, exact_boost: float = 5.0
    ) -> list[RetrievalHit]:
        data = self.score_query(query)
        hits = self.hits_from_score_data(data, limit)
        self.last_fuzzy_suggestions = [
            hit for hit in hits if hit.method == "levenshtein"
        ]
        return hits

    def _search_python(
        self, q_tokens: list[str], limit: int,
        k1: float = 1.5, b: float = 0.75,
        candidate_ids: set[str] | None = None,
        method: str = "python-bm25-mml",
    ) -> list[RetrievalHit]:
        rows = self._knowledge_rows()
        scores = bm25_mml_scores(rows, " ".join(q_tokens), candidate_ids)
        hits = [RetrievalHit(key, value, method) for key, value in scores.items()]
        return sorted(hits, key=lambda hit: (-q10(hit.score, 6), hit.record_id))[:max(0, limit)]

    @staticmethod
    def detect_graph_hops(query: str, seed_count: int) -> int:
        normalized = normalize_vi(query)
        # Match Unified Retrieval intent vocabulary for deterministic path mode.
        path_mode = bool(
            re.search(
                r"\b(?:quan he|lien he|relationship|path|duong di|ket noi|"
                r"tac gia|tac pham|the loai|phien ban)\b", normalized
            )
            or int(seed_count) >= 2
        )
        return GRAPH_SHORTEST_MAX_HOPS if path_mode else GRAPH_MAX_HOPS

    def _ensure_edge_ids(self) -> None:
        rows = self.conn.execute(
            "SELECT src_id,rel_type,dst_id,edge_id FROM graph_edges "
            "ORDER BY src_id,rel_type,dst_id"
        ).fetchall()
        if any(row["edge_id"] is None or int(row["edge_id"] or 0) <= 0 for row in rows):
            for index, row in enumerate(rows, 1):
                self.conn.execute(
                    "UPDATE graph_edges SET edge_id=? "
                    "WHERE src_id=? AND rel_type=? AND dst_id=?",
                    (index, row["src_id"], row["rel_type"], row["dst_id"]),
                )
            self.conn.commit()

    def expand_graph(
        self, seed_ids: list[str], max_seeds: int = GRAPH_MAX_SEEDS,
        max_related: int = MAX_RELATED_RECORDS, max_hops: int = GRAPH_MAX_HOPS,
        allowed_rel_types: set[str] | None = None,
    ) -> list[GraphHit]:
        seed_limit = max(0, min(int(max_seeds), MAX_GRAPH_SEEDS))
        related_limit = max(0, min(int(max_related), MAX_RELATED_RECORDS))
        hop_limit = max(0, min(int(max_hops), GRAPH_SHORTEST_MAX_HOPS))
        seeds = list(dict.fromkeys(str(value) for value in seed_ids if value))[:seed_limit]
        if not seeds or related_limit <= 0 or hop_limit <= 0:
            return []
        placeholders = ",".join("?" for _ in seeds)
        valid_seeds = {
            row["node_id"] for row in self.conn.execute(
                "SELECT node_id FROM graph_nodes WHERE node_type='record' "
                f"AND node_id IN ({placeholders})", seeds
            )
        }
        if not valid_seeds:
            return []
        allowed = (
            allowed_rel_types & ALLOWED_EDGE_TYPES
            if allowed_rel_types is not None else ALLOWED_EDGE_TYPES
        )
        rels = sorted(allowed)
        if not rels:
            return []
        self._ensure_edge_ids()

        seed_set = set(valid_seeds)
        paths_by_record: dict[
            str, list[tuple[float, int, list[tuple[str, str, str]], tuple[int, ...], str]]
        ] = defaultdict(list)

        # Q2: visited is global per seed (not per queued path). BFS therefore
        # chooses one deterministic shortest path per reached node per seed.
        for seed in sorted(valid_seeds):
            visited = {seed}
            queue = deque([(seed, 0, 1.0, [], [])])
            while queue:
                current, depth, running_score, rel_path, edge_ids = queue.popleft()
                if depth >= hop_limit:
                    continue
                sql = (
                    "SELECT e.edge_id,e.dst_id,e.rel_type,e.weight,"
                    "n.node_type,n.display_name "
                    "FROM graph_edges e JOIN graph_nodes n ON n.node_id=e.dst_id "
                    "WHERE e.src_id=? AND e.verified=1 AND e.rel_type IN ("
                    + ",".join("?" for _ in rels) + ") "
                    "ORDER BY e.weight DESC,e.rel_type,e.dst_id,e.edge_id"
                )
                for edge in self.conn.execute(sql, (current, *rels)):
                    dst = str(edge["dst_id"])
                    if dst in visited:
                        continue
                    visited.add(dst)
                    next_depth = depth + 1
                    weight = max(0.0, min(1.0, float(edge["weight"])))
                    # First edge has no hop decay; every subsequent edge
                    # contributes exactly one gamma, giving gamma^(L-1).
                    hop_factor = 1.0 if depth == 0 else GRAPH_GAMMA
                    next_score = running_score * weight * hop_factor
                    next_path = rel_path + [(current, edge["rel_type"], dst)]
                    next_edge_ids = edge_ids + [int(edge["edge_id"] or 0)]
                    if edge["node_type"] == "record" and dst not in seed_set:
                        paths_by_record[dst].append((
                            next_score, next_depth, next_path,
                            path_id(next_edge_ids), edge["display_name"],
                        ))
                    if next_depth < hop_limit:
                        queue.append((
                            dst, next_depth, next_score, next_path, next_edge_ids
                        ))

        results: list[GraphHit] = []
        for record_id, paths in paths_by_record.items():
            paths.sort(key=lambda item: (-item[0], item[3]))
            selected = paths[:GRAPH_TOP_K_PATHS]
            total = sum(item[0] for item in selected)
            if total <= 0:
                continue
            results.append(GraphHit(
                record_id=record_id,
                title=selected[0][4],
                hop=min(item[1] for item in selected),
                score=total,
                rel_path=selected[0][2],
                rel_paths=[item[2] for item in selected],
                edge_paths=[item[3] for item in selected],
            ))
        return sorted(
            results, key=lambda hit: (-q10(hit.score, 6), hit.hop, hit.record_id)
        )[:related_limit]

    def graph_integrity_report(self, max_violations: int = 100) -> dict[str, Any]:
        """Audit typed graph endpoints and provenance without mutating graph data."""
        limit = max(1, min(int(max_violations), 1000))
        node_rows = self.conn.execute(
            "SELECT node_id,node_type,display_name FROM graph_nodes ORDER BY node_id"
        ).fetchall()
        nodes = {str(row["node_id"]): row for row in node_rows}
        knowledge_ids = {
            str(row["id"]) for row in self.conn.execute("SELECT id FROM knowledge")
        }
        violations: list[dict[str, str]] = []

        def add(code: str, subject: str, detail: str) -> None:
            violations.append({"code": code, "subject": subject, "detail": detail})

        for node_id, node in nodes.items():
            node_type = str(node["node_type"] or "")
            if node_type not in ALLOWED_NODE_TYPES:
                add("invalid_node_type", node_id, node_type)
            if node_type == "record" and node_id not in knowledge_ids:
                add("orphan_record_node", node_id, "record node has no knowledge row")

        missing_record_nodes = sorted(
            record_id for record_id in knowledge_ids
            if record_id not in nodes or str(nodes[record_id]["node_type"]) != "record"
        )
        for record_id in missing_record_nodes:
            add("missing_record_node", record_id, "knowledge row has no typed record node")

        edge_rows = self.conn.execute(
            """SELECT edge_id,src_type,src_id,dst_type,dst_id,rel_type,
                      weight,evidence_note,verified
               FROM graph_edges ORDER BY src_id,rel_type,dst_id"""
        ).fetchall()
        unverified = 0
        unverified_by_type: Counter[str] = Counter()
        unverified_samples: list[dict[str, Any]] = []
        for edge in edge_rows:
            edge_id = str(edge["edge_id"] or "")
            src, dst = str(edge["src_id"]), str(edge["dst_id"])
            subject = f"{src} -[{edge['rel_type']}]-> {dst}"
            if not int(edge["verified"] or 0):
                unverified += 1
                unverified_by_type[str(edge["rel_type"])] += 1
                if len(unverified_samples) < 100:
                    unverified_samples.append({
                        "src_id": src,
                        "rel_type": str(edge["rel_type"]),
                        "dst_id": dst,
                        "weight": float(edge["weight"]),
                        "evidence_note": str(edge["evidence_note"] or ""),
                    })
            src_node, dst_node = nodes.get(src), nodes.get(dst)
            if src_node is None:
                add("missing_source_node", subject, "source endpoint is absent")
            elif str(src_node["node_type"]) != str(edge["src_type"]):
                add("source_type_mismatch", subject, "edge source type differs from node type")
            if dst_node is None:
                add("missing_target_node", subject, "target endpoint is absent")
            elif str(dst_node["node_type"]) != str(edge["dst_type"]):
                add("target_type_mismatch", subject, "edge target type differs from node type")
            if str(edge["rel_type"]) not in ALLOWED_EDGE_TYPES:
                add("invalid_relationship_type", subject, str(edge["rel_type"]))
            weight = float(edge["weight"])
            if not math.isfinite(weight) or not 0.0 <= weight <= 1.0:
                add("invalid_edge_weight", subject, str(weight))
            if not str(edge["evidence_note"] or "").strip():
                add("missing_edge_provenance", subject, "evidence_note is empty")
            if src == dst:
                add("self_loop", subject, "self-referential edge is not accepted")

        total_records = len(knowledge_ids)
        present_records = total_records - len(missing_record_nodes)
        return {
            "ok": not violations,
            "node_count": len(node_rows),
            "edge_count": len(edge_rows),
            "knowledge_record_count": total_records,
            "record_node_count": sum(
                1 for node in node_rows if str(node["node_type"]) == "record"
            ),
            "record_node_coverage": (
                present_records / total_records if total_records else 1.0
            ),
            "unverified_edge_count": unverified,
            "unverified_edge_counts_by_type": dict(sorted(unverified_by_type.items())),
            "unverified_edge_samples": unverified_samples,
            "violation_count": len(violations),
            "violations": violations[:limit],
            "violations_truncated": max(0, len(violations) - limit),
        }

    def unverified_edges_review_queue(self) -> list[dict[str, Any]]:
        """Export every unverified edge for human review without changing graph state.

        The queue carries endpoint identity and source paths, but deliberately
        contains no preselected verification decision and no source body text.
        """
        rows = self.conn.execute(
            """SELECT e.edge_id,e.src_type,e.src_id,e.dst_type,e.dst_id,
                      e.rel_type,e.weight,e.evidence_note,
                      src.display_name AS src_display,dst.display_name AS dst_display,
                      src_k.title AS src_title,src_k.author AS src_author,
                      src_k.raw_json AS src_raw,
                      dst_k.title AS dst_title,dst_k.author AS dst_author,
                      dst_k.raw_json AS dst_raw
               FROM graph_edges e
               LEFT JOIN graph_nodes src ON src.node_id=e.src_id
               LEFT JOIN graph_nodes dst ON dst.node_id=e.dst_id
               LEFT JOIN knowledge src_k
                 ON e.src_type='record' AND e.src_id=src_k.id
               LEFT JOIN knowledge dst_k
                 ON e.dst_type='record' AND e.dst_id=dst_k.id
               WHERE e.verified=0
               ORDER BY e.rel_type,e.src_id,e.dst_id,e.edge_id"""
        ).fetchall()

        def endpoint(row: Any, prefix: str, node_type: str, node_id: str) -> dict[str, Any]:
            raw_value = row[f"{prefix}_raw"]
            try:
                raw = json.loads(raw_value or "{}") if isinstance(raw_value, str) else {}
            except (TypeError, ValueError, json.JSONDecodeError):
                raw = {}
            if not isinstance(raw, dict):
                raw = {}
            return {
                "node_type": node_type,
                "node_id": node_id,
                "display_name": row[f"{prefix}_display"],
                "record_title": row[f"{prefix}_title"],
                "record_author": row[f"{prefix}_author"],
                "record_kind": raw.get("recordKind") or raw.get("_moc_record_kind"),
                "source_path": raw.get("_moc_source_path"),
                "repository_path": raw.get("_moc_repo_path"),
                "source_id": raw.get("_moc_source_id"),
            }

        queue = []
        for row in rows:
            source_id = str(row["src_id"] or "")
            target_id = str(row["dst_id"] or "")
            queue.append({
                "edge_id": row["edge_id"],
                "source": endpoint(row, "src", str(row["src_type"]), source_id),
                "relationship": str(row["rel_type"]),
                "target": endpoint(row, "dst", str(row["dst_type"]), target_id),
                "weight": float(row["weight"]),
                "evidence_note": str(row["evidence_note"] or ""),
                "verification": {
                    "status": "unverified",
                    "decision": None,
                    "reviewer": None,
                    "reviewed_at": None,
                },
            })
        return queue

    @staticmethod
    def graph_no_path_message() -> str:
        return NO_VERIFIED_RELATIONSHIP

    def find_shortest_path(
        self, source_id: str, target_id: str,
        max_hops: int = GRAPH_SHORTEST_MAX_HOPS,
        allowed_rel_types: set[str] | None = None,
    ) -> list[tuple[str, str, str]] | None:
        if source_id == target_id:
            return []
        if max_hops <= 0:
            return None
        allowed = (
            allowed_rel_types & ALLOWED_EDGE_TYPES
            if allowed_rel_types is not None else ALLOWED_EDGE_TYPES
        )
        rels = sorted(allowed)
        if not rels:
            return None
        self._ensure_edge_ids()
        queue = deque([(source_id, [])])
        visited = {source_id}
        while queue:
            current, path = queue.popleft()
            if len(path) >= max_hops:
                continue
            sql = (
                "SELECT dst_id,rel_type FROM graph_edges "
                "WHERE src_id=? AND verified=1 AND rel_type IN ("
                + ",".join("?" for _ in rels) + ") "
                "ORDER BY dst_id,rel_type,edge_id"
            )
            for row in self.conn.execute(sql, (current, *rels)):
                dst = row["dst_id"]
                if dst in visited:
                    continue
                next_path = path + [(current, row["rel_type"], dst)]
                if dst == target_id:
                    return next_path
                visited.add(dst)
                queue.append((dst, next_path))
        return None

    def run_pipeline(
        self,
        query: str,
        feedback_counts: dict[str, tuple[int, int]] | None = None,
        now: Any = None,
    ) -> dict[str, Any]:
        """Execute v1.2 pipeline: C0/C1, score0, BFS, C, rank, top-K, softmax."""
        data = self.score_query(query)
        if data["empty_query"] or not data["rows"]:
            result = {
                "score_data": data, "seeds": [], "hops": GRAPH_MAX_HOPS,
                "graph_hits": [], "breakdowns": {}, "top_ids": [],
                "related_ids": [], "budgets": {}, "candidate_ids": [],
            }
            self.last_pipeline = result
            return result

        c1_ids = [str(row["id"]) for row in data["rows"]]
        if data["query_tokens"]:
            seeds = score0_seeds(
                c1_ids, data["exact_scores"], data["bm25_scores"],
                data["lev_scores"], MAX_GRAPH_SEEDS,
            )
            hops = self.detect_graph_hops(query, len(seeds))
            direct_identity = any(
                score >= 5.0 for score in data["exact_scores"].values()
            )
            # A full ID/title lookup remains an exact evidence lookup; do not
            # broaden it into adjacent works merely because titles overlap.
            graph_hits = [] if direct_identity else self.expand_graph(
                seeds, max_seeds=MAX_GRAPH_SEEDS,
                max_related=MAX_RELATED_RECORDS, max_hops=hops,
            )
        else:
            # G11/G20: with Q empty, retain exact lookup but skip BM25, Lev and BFS.
            seeds = []
            hops = GRAPH_MAX_HOPS
            graph_hits = []
        graph_scores = {hit.record_id: hit.score for hit in graph_hits}

        c_ids = list(dict.fromkeys(c1_ids + [
            hit.record_id for hit in graph_hits if hit.record_id not in set(c1_ids)
        ]))
        corpus_by_id = {
            str(row["id"]): row for row in data["corpus_rows"]
        }
        candidate_rows = [corpus_by_id[key] for key in c_ids if key in corpus_by_id]
        counts = feedback_counts or {}
        feedback_map = {
            key: counts.get(key, (0, 0)) for key in c_ids
        }
        breakdowns = rank_breakdowns(
            candidate_rows, query, data["exact_scores"], data["bm25_scores"],
            graph_scores, feedback_map, lev_scores=data["lev_scores"], now=now,
        )
        ranked_ids = sorted(
            breakdowns,
            key=lambda key: (-q10(breakdowns[key]["total"], 6), key),
        )
        # G22/X.2.7: no top records when every final score is zero.
        if not ranked_ids or max(
            (breakdowns[key]["total"] for key in ranked_ids), default=0.0
        ) <= 0.0:
            ranked_ids = []
        top_ids = ranked_ids[:MAX_PRIMARY_RECORDS]
        related_ids = ranked_ids[
            MAX_PRIMARY_RECORDS:MAX_PRIMARY_RECORDS + MAX_RELATED_RECORDS
        ]
        budgets_list = softmax_evidence_budget(
            [breakdowns[key]["total"] for key in top_ids], B_TOTAL_DEFAULT
        )
        budgets = dict(zip(top_ids, budgets_list))
        result = {
            "score_data": data,
            "seeds": seeds,
            "hops": hops,
            "graph_hits": graph_hits,
            "breakdowns": breakdowns,
            "top_ids": top_ids,
            "related_ids": related_ids,
            "budgets": budgets,
            "candidate_ids": c_ids,
        }
        self.last_pipeline = result
        return result

    def hybrid_retrieve(self, query: str) -> tuple[list[RetrievalHit], list[GraphHit]]:
        pipeline = self.run_pipeline(query)
        scores = pipeline["breakdowns"]
        primary = [
            RetrievalHit(key, scores[key]["total"], "ranked")
            for key in pipeline["top_ids"]
        ]
        graph_by_id = {hit.record_id: hit for hit in pipeline["graph_hits"]}
        related = [
            graph_by_id.get(key, GraphHit(
                record_id=key, title=key, hop=0, score=0.0
            ))
            for key in pipeline["related_ids"]
        ]
        return primary, related
