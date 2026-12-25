"""Deterministic Mộc lexical retrieval and typed verified knowledge graph.

FTS5 generates candidates only. Python's BM25-MML scorer in store.py
computes every lexical score identically for FTS5 and scan fallback.
"""
from __future__ import annotations

import json
import sqlite3
from collections import Counter, defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Iterable

from .language import levenshtein_similarity, normalize_text, query_features, tokenize_text
from .store import (
    ALLOWED_EDGE_TYPES, ALLOWED_NODE_TYPES, GRAPH_GAMMA,
    GRAPH_MAX_HOPS, GRAPH_MAX_SEEDS, GRAPH_SHORTEST_MAX_HOPS,
    GRAPH_TOP_K_PATHS, JACCARD_MIN, MAX_PRIMARY_RECORDS,
    MAX_RELATED_RECORDS, NO_VERIFIED_RELATIONSHIP, SHARED_INTER_MIN,
    bm25_mml_scores, exact_match_score, fuzzy_metadata_similarity,
    metadata_jaccard,
)


def normalize_vi(text: str) -> str:
    """Backward-compatible Vietnamese ASCII-fold normalizer."""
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


class MocKnowledgeIndex:
    """FTS5 candidate filter + BM25-MML + typed, verified graph traversal."""

    MAX_PRIMARY_RECORDS = MAX_PRIMARY_RECORDS
    MAX_GRAPH_SEEDS = GRAPH_MAX_SEEDS
    MAX_RELATED_RECORDS = MAX_RELATED_RECORDS
    MAX_GRAPH_HOPS = GRAPH_MAX_HOPS
    SHARED_TERMS_JACCARD_MIN = JACCARD_MIN
    SHARED_TERMS_INTERSECTION_MIN = SHARED_INTER_MIN
    SHARED_TERMS_CANDIDATE_LIMIT = 64

    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn
        self.conn.row_factory = sqlite3.Row
        self.fts5_enabled = self._init_schema()
        self.last_fuzzy_suggestions: list[RetrievalHit] = []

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
                src_id TEXT NOT NULL,
                rel_type TEXT NOT NULL,
                dst_id TEXT NOT NULL,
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

    def _knowledge_rows(self) -> list[sqlite3.Row]:
        columns = {row["name"] for row in self.conn.execute("PRAGMA table_info(knowledge)")}
        if "record_kind" in columns:
            return self.conn.execute(
                "SELECT id,title,author,body,raw_json,record_kind FROM knowledge "
                "WHERE record_kind != 'poetry_collection' ORDER BY id"
            ).fetchall()
        return self.conn.execute(
            "SELECT id,title,author,body,raw_json FROM knowledge ORDER BY id"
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
        status = str(raw.get("referenceStatus") or raw.get("verificationStatus") or "").strip().lower()
        record_status = str(raw.get("recordStatus") or "").strip().lower()
        authorship = str(raw.get("authorshipStatus") or raw.get("attributionStatus") or "").strip().lower()
        return (
            status == "verified" or status.startswith("verified_")
        ) and "disputed" not in record_status and "disputed" not in authorship

    def rebuild_fts_index(self) -> int:
        if not self.fts5_enabled:
            return 0
        self.conn.execute("DELETE FROM knowledge_fts")
        rows = self._knowledge_rows()
        self.conn.executemany(
            "INSERT INTO knowledge_fts(id,title_norm,author_norm,body_norm) VALUES(?,?,?,?)",
            [(row["id"], normalize_vi(row["title"]), normalize_vi(row["author"]),
              normalize_vi(row["body"] or "")) for row in rows],
        )
        self.conn.commit()
        return len(rows)

    def _record_aliases(self, raw: dict[str, Any]) -> list[str]:
        aliases = raw.get("aliases", raw.get("alias", []))
        if isinstance(aliases, str):
            aliases = [aliases]
        if not isinstance(aliases, list):
            return []
        return [str(value) for value in aliases if isinstance(value, str) and value.strip()]

    def _shared_term_edges(
        self, rows: list[sqlite3.Row], raw_by_id: dict[str, dict[str, Any]]
    ) -> list[tuple[str, str, str, float, str, int]]:
        """Generate symmetric title+aliases edges; author and body are excluded."""
        terms: dict[str, set[str]] = {}
        postings: dict[str, list[str]] = defaultdict(list)
        for row in rows:
            values = [str(row["title"] or "")]
            values.extend(self._record_aliases(raw_by_id[row["id"]]))
            token_set = {token for value in values for token in tokenize_text(value)}
            terms[row["id"]] = token_set
            for token in token_set:
                postings[token].append(row["id"])

        edges: dict[tuple[str, str, str], tuple[str, str, str, float, str, int]] = {}
        for source_id in sorted(terms):
            counts: Counter[str] = Counter()
            for token in terms[source_id]:
                for target_id in postings.get(token, []):
                    if target_id != source_id:
                        counts[target_id] += 1
            candidates = sorted(counts, key=lambda target: (-counts[target], target))[
                :self.SHARED_TERMS_CANDIDATE_LIMIT
            ]
            for target_id in candidates:
                intersection = counts[target_id]
                if intersection < self.SHARED_TERMS_INTERSECTION_MIN:
                    continue
                similarity = jaccard_similarity(terms[source_id], terms[target_id])
                if similarity < self.SHARED_TERMS_JACCARD_MIN:
                    continue
                note = (
                    f"Title+aliases lexical overlap only; Jaccard={similarity:.6f}; "
                    f"intersection={intersection}; not a literary fact."
                )
                for src, dst in ((source_id, target_id), (target_id, source_id)):
                    edges[(src, "shared_terms", dst)] = (
                        src, "shared_terms", dst, similarity, note, 1
                    )
        return list(edges.values())

    def rebuild_typed_graph(self) -> int:
        rows = self._knowledge_rows()
        raw_by_id = {row["id"]: self._raw(row) for row in rows}
        nodes: dict[str, tuple[str, str]] = {}
        edges: dict[tuple[str, str, str], tuple[str, str, str, float, str, int]] = {}
        known_record_ids = {row["id"] for row in rows}
        source_id_map: dict[str, list[str]] = defaultdict(list)
        author_names: dict[str, str] = {}

        for row in rows:
            raw = raw_by_id[row["id"]]
            source_id = str(raw.get("_moc_source_id") or raw.get("id") or "").strip()
            if source_id:
                source_id_map[source_id].append(row["id"])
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
            src: str, rel: str, dst: str, weight: float = 1.0,
            note: str = "", verified: int = 0,
        ) -> None:
            if rel not in ALLOWED_EDGE_TYPES or src == dst or src not in nodes or dst not in nodes:
                return
            key = (src, rel, dst)
            edges[key] = (
                src, rel, dst, max(0.0, min(1.0, float(weight))),
                note[:500], 1 if verified else 0,
            )

        for row in rows:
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
                add_edge(record_id, "written_by", node_id, 1.0,
                         f"Explicit authorId relation; metadata verified={verified}", verified)
                add_edge(node_id, "author_of", record_id, 1.0,
                         f"Explicit authorId relation; metadata verified={verified}", verified)

            genre_ids = self._values(raw.get("genreIds", raw.get("genre_ids")))
            genre_ids.extend(self._values(raw.get("categoryId", raw.get("category_id"))))
            genre_ids.extend(self._values(raw.get("genreId", raw.get("genre_id"))))
            for genre_id in dict.fromkeys(genre_ids):
                node_id = "genre:" + genre_id
                add_node(node_id, "genre", genre_id)
                add_edge(record_id, "in_genre", node_id, 1.0,
                         f"Explicit genre/category identifier; metadata verified={verified}", verified)

            editions = self._values(raw.get("edition"))
            editions.extend(self._values(raw.get("sourceEdition", raw.get("source_edition"))))
            edition_verified = (
                str(raw.get("editionReferenceStatus") or "").lower() == "verified"
                or verified
            )
            for edition in dict.fromkeys(editions):
                node_id = "edition:" + normalize_vi(edition)
                add_node(node_id, "edition", edition)
                add_edge(record_id, "has_edition", node_id, 1.0,
                         f"Explicit edition field; metadata verified={edition_verified}",
                         edition_verified)

            for field_name in (
                "recordStatus", "referenceStatus", "contentReferenceStatus",
                "verificationStatus", "textStatus", "text_status",
            ):
                statuses = self._values(raw.get(field_name))
                for status in statuses:
                    node_id = "status:" + normalize_vi(status)
                    add_node(node_id, "status", status)
                    add_edge(record_id, "has_status", node_id, 1.0,
                             f"Explicit metadata field {field_name}", 1)

            for field_name, rel_type in (
                ("variantOf", "variant_of"), ("variant_of", "variant_of"),
                ("nextPoem", "next_poem"), ("next_poem", "next_poem"),
                ("prevPoem", "prev_poem"), ("prev_poem", "prev_poem"),
            ):
                for target in self._values(raw.get(field_name)):
                    target_ids = [target] if target in known_record_ids else source_id_map.get(target, [])
                    if len(target_ids) == 1:
                        add_edge(record_id, rel_type, target_ids[0], 1.0,
                                 f"Explicit ID relation in {field_name}", verified)

        # Verified author-profile work declarations supplement records lacking
        # authorId fields; unresolved or ambiguous IDs are never linked.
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
                if not isinstance(work, dict) or str(work.get("referenceStatus") or "").lower() != "verified":
                    continue
                target = str(work.get("id") or "").strip()
                target_ids = [target] if target in known_record_ids else source_id_map.get(target, [])
                if len(target_ids) != 1:
                    continue
                target_id = target_ids[0]
                add_edge(author_node, "author_of", target_id, 1.0,
                         "Verified explicit author-profile works[] entry", 1)
                add_edge(target_id, "written_by", author_node, 1.0,
                         "Verified explicit author-profile works[] entry", 1)

        for edge in self._shared_term_edges(rows, raw_by_id):
            edges[(edge[0], edge[1], edge[2])] = edge

        self.conn.execute("DELETE FROM graph_edges")
        self.conn.execute("DELETE FROM graph_nodes")
        if nodes:
            self.conn.executemany(
                "INSERT INTO graph_nodes(node_id,node_type,display_name) VALUES(?,?,?)",
                [(node_id, node_type, display) for node_id, (node_type, display) in sorted(nodes.items())],
            )
        if edges:
            self.conn.executemany(
                """INSERT INTO graph_edges
                   (src_id,rel_type,dst_id,weight,evidence_note,verified)
                   VALUES(?,?,?,?,?,?)""",
                list(edges.values()),
            )
        self.conn.commit()
        return len(edges)

    def rebuild_relations_from_corpus(self) -> int:
        """Compatibility entry point: rebuild the typed graph from source metadata."""
        return self.rebuild_typed_graph()

    @staticmethod
    def _fts_query(tokens: list[str]) -> str:
        return " OR ".join(
            '"' + token.replace('"', '""') + '"*'
            for token in dict.fromkeys(tokens) if token
        )

    def score_query(self, query: str) -> dict[str, Any]:
        """Return lexical maps; FTS changes candidates, never the Python scorer."""
        rows = self._knowledge_rows()
        exact_scores = {
            row["id"]: score for row in rows
            if (score := exact_match_score(query, row)) > 0.0
        }
        query_tokens, _bigrams, _original = query_features(query)
        candidate_ids: set[str] | None = None
        if self.fts5_enabled and query_tokens:
            fts_query = self._fts_query(query_tokens)
            if fts_query:
                found = self.conn.execute(
                    "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH ?",
                    (fts_query,),
                ).fetchall()
                candidate_ids = {row["id"] for row in found}
        bm25_scores = bm25_mml_scores(rows, query, candidate_ids=candidate_ids)
        jaccard_scores = {row["id"]: metadata_jaccard(query_tokens, row) for row in rows}
        fuzzy_scores: dict[str, float] = {}
        if not exact_scores and not any(value > 1e-9 for value in bm25_scores.values()):
            for row in rows:
                similarity = fuzzy_metadata_similarity(query, row)
                if similarity >= 0.80:
                    fuzzy_scores[row["id"]] = similarity
        return {
            "rows": rows,
            "exact_scores": exact_scores,
            "bm25_scores": bm25_scores,
            "jaccard_scores": jaccard_scores,
            "fuzzy_scores": fuzzy_scores,
            "candidate_ids": candidate_ids,
        }

    @staticmethod
    def hits_from_score_data(data: dict[str, Any], limit: int = 8) -> list[RetrievalHit]:
        rows = data["rows"]
        exact_scores = data["exact_scores"]
        bm25_scores = data["bm25_scores"]
        hits: list[RetrievalHit] = []
        for row in rows:
            record_id = row["id"]
            exact = exact_scores.get(record_id, 0.0)
            bm25 = bm25_scores.get(record_id, 0.0)
            if exact > 0.0 or bm25 > 1e-9:
                method = "exact-match" if exact >= 5.0 else (
                    "title-phrase" if exact > 0 else "bm25-mml"
                )
                hits.append(RetrievalHit(record_id, exact + bm25, method))
        hits.sort(key=lambda hit: (-hit.score, hit.record_id))
        if hits:
            return hits[:max(0, limit)]
        fuzzy = [
            RetrievalHit(record_id, similarity, "fuzzy-suggestion")
            for record_id, similarity in data["fuzzy_scores"].items()
        ]
        fuzzy.sort(key=lambda hit: (-hit.score, hit.record_id))
        return fuzzy[:max(0, limit)]

    def search_bm25(self, query: str, limit: int = 8,
                    exact_boost: float = 5.0) -> list[RetrievalHit]:
        data = self.score_query(query)
        self.last_fuzzy_suggestions = [
            RetrievalHit(record_id, score, "fuzzy-suggestion")
            for record_id, score in sorted(
                data["fuzzy_scores"].items(), key=lambda item: (-item[1], item[0])
            )[:max(0, limit)]
        ]
        return self.hits_from_score_data(data, limit)

    def _search_python(
        self, q_tokens: list[str], limit: int,
        k1: float = 1.5, b: float = 0.75,
        candidate_ids: set[str] | None = None,
        method: str = "python-bm25-mml",
    ) -> list[RetrievalHit]:
        """Compatibility helper routed to the single BM25-MML scorer."""
        scores = bm25_mml_scores(self._knowledge_rows(), " ".join(q_tokens), candidate_ids)
        hits = [RetrievalHit(key, value, method) for key, value in scores.items()]
        return sorted(hits, key=lambda hit: (-hit.score, hit.record_id))[:max(0, limit)]

    def expand_graph(
        self, seed_ids: list[str], max_seeds: int = GRAPH_MAX_SEEDS,
        max_related: int = MAX_RELATED_RECORDS, max_hops: int = GRAPH_MAX_HOPS,
        allowed_rel_types: set[str] | None = None,
    ) -> list[GraphHit]:
        seeds = list(dict.fromkeys(str(value) for value in seed_ids if value))[:max_seeds]
        if not seeds or max_related <= 0 or max_hops <= 0:
            return []
        seed_set = set(seeds)
        placeholders = ",".join("?" for _ in seeds)
        valid_seeds = {
            row["node_id"] for row in self.conn.execute(
                "SELECT node_id FROM graph_nodes WHERE node_type='record' "
                f"AND node_id IN ({placeholders})", seeds
            )
        }
        if not valid_seeds:
            return []
        rel_filter = allowed_rel_types & ALLOWED_EDGE_TYPES if allowed_rel_types else ALLOWED_EDGE_TYPES
        if not rel_filter:
            return []
        paths_by_record: dict[str, list[tuple[float, int, list[tuple[str, str, str]], str]]] = defaultdict(list)
        rels = sorted(rel_filter)
        for seed in sorted(valid_seeds):
            queue = deque([(seed, 0, 1.0, [], frozenset({seed}))])
            while queue:
                current, hop, score, path, visited = queue.popleft()
                if hop >= max_hops:
                    continue
                sql = (
                    "SELECT e.dst_id,e.rel_type,e.weight,n.node_type,n.display_name "
                    "FROM graph_edges e JOIN graph_nodes n ON n.node_id=e.dst_id "
                    "WHERE e.src_id=? AND e.verified=1 AND e.rel_type IN ("
                    + ",".join("?" for _ in rels) + ") "
                    "ORDER BY e.weight DESC,e.rel_type,e.dst_id"
                )
                for edge in self.conn.execute(sql, (current, *rels)):
                    dst = edge["dst_id"]
                    if dst in visited:
                        continue
                    next_hop = hop + 1
                    weight = max(0.0, min(1.0, float(edge["weight"])))
                    next_score = score * weight * (GRAPH_GAMMA ** hop)
                    next_path = path + [(current, edge["rel_type"], dst)]
                    next_visited = visited | {dst}
                    if edge["node_type"] == "record" and dst not in seed_set:
                        paths_by_record[dst].append((
                            next_score, next_hop, next_path, edge["display_name"]
                        ))
                    if next_hop < max_hops:
                        queue.append((dst, next_hop, next_score, next_path, next_visited))

        results: list[GraphHit] = []
        for record_id, paths in paths_by_record.items():
            paths.sort(key=lambda item: (-item[0], item[1], tuple(item[2])))
            selected = paths[:GRAPH_TOP_K_PATHS]
            aggregated = sum(item[0] for item in selected)
            if aggregated <= 0:
                continue
            results.append(GraphHit(
                record_id=record_id, title=selected[0][3],
                hop=min(item[1] for item in selected), score=aggregated,
                rel_path=selected[0][2],
                rel_paths=[item[2] for item in selected],
            ))
        return sorted(
            results, key=lambda hit: (-hit.score, hit.hop, hit.record_id)
        )[:max_related]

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
        if not self.conn.execute(
            "SELECT 1 FROM graph_nodes WHERE node_id=?", (source_id,)
        ).fetchone():
            return None
        allowed = sorted(allowed_rel_types & ALLOWED_EDGE_TYPES) if allowed_rel_types else sorted(ALLOWED_EDGE_TYPES)
        if not allowed:
            return None
        queue = deque([(source_id, [])])
        visited_depth = {source_id: 0}
        while queue:
            current, path = queue.popleft()
            if len(path) >= max_hops:
                continue
            sql = (
                "SELECT dst_id,rel_type FROM graph_edges "
                "WHERE src_id=? AND verified=1 AND rel_type IN ("
                + ",".join("?" for _ in allowed) + ") ORDER BY dst_id,rel_type"
            )
            for row in self.conn.execute(sql, (current, *allowed)):
                next_id = row["dst_id"]
                next_path = path + [(current, row["rel_type"], next_id)]
                if next_id == target_id:
                    return next_path
                depth = len(next_path)
                if depth < visited_depth.get(next_id, max_hops + 1):
                    visited_depth[next_id] = depth
                    queue.append((next_id, next_path))
        return None

    def hybrid_retrieve(self, query: str) -> tuple[list[RetrievalHit], list[GraphHit]]:
        data = self.score_query(query)
        primary = self.hits_from_score_data(data, self.MAX_PRIMARY_RECORDS)
        seeds = [hit.record_id for hit in primary if hit.method != "fuzzy-suggestion"]
        related = self.expand_graph(seeds[:self.MAX_GRAPH_SEEDS])
        return primary, related
