"""Universal, provenance-aware cognitive knowledge graph for Mộc.

This is a symbolic graph substrate, not a neural model or a claim of consciousness.
It is separate from Store v1.2 and never promotes generated answers into knowledge.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import unicodedata
from collections import Counter, deque
from typing import Any, Callable, Iterable, Mapping


class MocCognitiveGraph:
    VERSION = "moc.cognitive-graph.v1"
    VERIFIED = {"verified", "complete", "approved"}

    def __init__(self, db: sqlite3.Connection):
        self.db = db
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS moc_cognitive_nodes(
          node_id TEXT PRIMARY KEY, node_type TEXT NOT NULL, label TEXT NOT NULL,
          domain TEXT NOT NULL DEFAULT 'general', stage TEXT,
          epistemic_status TEXT NOT NULL DEFAULT 'unknown',
          content_json TEXT NOT NULL DEFAULT '{}',
          provenance_json TEXT NOT NULL DEFAULT '{}',
          source_sha256 TEXT NOT NULL DEFAULT '');
        CREATE INDEX IF NOT EXISTS idx_moc_cognitive_nodes_type
          ON moc_cognitive_nodes(node_type);
        CREATE INDEX IF NOT EXISTS idx_moc_cognitive_nodes_domain
          ON moc_cognitive_nodes(domain,stage);
        CREATE TABLE IF NOT EXISTS moc_cognitive_edges(
          edge_id INTEGER PRIMARY KEY AUTOINCREMENT,
          src_id TEXT NOT NULL, dst_id TEXT NOT NULL, relation TEXT NOT NULL,
          verification_status TEXT NOT NULL DEFAULT 'unverified',
          provenance_json TEXT NOT NULL DEFAULT '{}', source_key TEXT NOT NULL UNIQUE);
        CREATE INDEX IF NOT EXISTS idx_moc_cognitive_edges_src
          ON moc_cognitive_edges(src_id,relation);
        CREATE INDEX IF NOT EXISTS idx_moc_cognitive_edges_dst
          ON moc_cognitive_edges(dst_id,relation);
        CREATE TABLE IF NOT EXISTS moc_cognitive_meta(
          key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """)
        self.db.commit()

    @staticmethod
    def _json(value: Any) -> str:
        return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)

    @staticmethod
    def _tokens(value: str) -> set[str]:
        text = str(value or "").casefold().replace("đ", "d")
        text = unicodedata.normalize("NFD", text)
        text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
        return set(re.findall(r"[a-z0-9]{2,}", text))

    @staticmethod
    def _first(item: Mapping[str, Any], *keys: str) -> str:
        for key in keys:
            value = item.get(key)
            if isinstance(value, (str, int, float)) and str(value).strip():
                return str(value).strip()
        return ""

    def store_snapshot(self) -> tuple[int, str]:
        """Return a deterministic digest of Store-owned knowledge rows."""
        if not self._table_exists("knowledge"):
            return 0, hashlib.sha256(b"[]").hexdigest()
        columns = {
            row["name"] for row in self.db.execute("PRAGMA table_info(knowledge)")
        }
        fields = [
            name for name in (
                "id", "title", "author", "body", "raw_json", "status",
                "completeness", "record_kind", "sha256", "updated_at",
            ) if name in columns
        ]
        digest = hashlib.sha256()
        count = 0
        query = "SELECT " + ",".join(fields) + " FROM knowledge ORDER BY id"
        for row in self.db.execute(query):
            payload = [row[name] for name in fields]
            digest.update(self._json(payload).encode("utf-8"))
            digest.update(b"\\n")
            count += 1

        # Store's Typed Graph is also canonical Store state; fingerprint it
        # without changing its schema, verification flags, or ranking rules.
        for table, order_fields in (
            ("graph_nodes", ("node_type", "node_id")),
            ("graph_edges", ("src_type", "src_id", "rel_type", "dst_type", "dst_id")),
        ):
            if not self._table_exists(table):
                continue
            table_columns = [
                row["name"] for row in self.db.execute(f"PRAGMA table_info({table})")
            ]
            if not table_columns:
                continue
            ordering = [name for name in order_fields if name in table_columns]
            order_sql = " ORDER BY " + ",".join(ordering) if ordering else ""
            digest.update(("table:" + table + "\\n").encode("utf-8"))
            for row in self.db.execute(
                "SELECT * FROM " + table + order_sql
            ):
                digest.update(self._json([row[name] for name in table_columns]).encode("utf-8"))
                digest.update(b"\\n")
        return count, digest.hexdigest()

    def rebuild(self, curriculum: Any = None) -> dict[str, Any]:
        nodes: dict[str, tuple[str, str, str, str | None, str, dict[str, Any], dict[str, Any], str]] = {}
        edges: dict[str, tuple[str, str, str, str, dict[str, Any]]] = {}
        known_ids: set[str] = set()

        def add_node(nid: str, kind: str, label: str, *, domain: str = "general",
                     stage: str | None = None, status: str = "unknown",
                     content: Any = None, provenance: Any = None, digest: str = "") -> None:
            if not nid or not label:
                return
            known_ids.add(nid)
            nodes[nid] = (kind, label, domain, stage, status,
                          content if isinstance(content, dict) else {"value": content},
                          provenance if isinstance(provenance, dict) else {"source": provenance},
                          digest)

        def add_edge(src: str, dst: str, relation: str, *, status: str = "unverified",
                     provenance: Any = None) -> None:
            if src not in nodes or dst not in nodes or src == dst:
                return
            props = provenance if isinstance(provenance, dict) else {"source": provenance}
            raw = self._json([src, dst, relation, status, props])
            key = hashlib.sha256(raw.encode("utf-8")).hexdigest()
            edges[key] = (src, dst, relation, status, props)

        add_node("brain:moc", "cognitive_root", "Mộc — mạng nhận thức", domain="system",
                 status="verified", content={"architecture": "deterministic_symbolic_graph",
                 "llm": False, "gpu": False, "learned_weights": False},
                 provenance={"source": "implementation_contract"})

        # Literary records remain in their own evidence lane.
        if self._table_exists("knowledge"):
            cols = {r["name"] for r in self.db.execute("PRAGMA table_info(knowledge)")}
            selected = ["id", "title", "author", "body", "raw_json"]
            selected += [c for c in ("status", "completeness", "record_kind", "sha256") if c in cols]
            for row in self.db.execute("SELECT " + ",".join(selected) + " FROM knowledge"):
                raw = self._object(row["raw_json"])
                rid = str(row["id"])
                status = str(row["status"] if "status" in row.keys() else "unknown")
                digest = str(row["sha256"] if "sha256" in row.keys() else "")
                add_node("literary:record:" + rid, "literary_record", str(row["title"] or rid),
                         domain="literature", status=status,
                         content={"record_id": rid, "author": row["author"], "body_available": bool(row["body"]),
                                  "record_kind": row["record_kind"] if "record_kind" in row.keys() else "unknown",
                                  "completeness": row["completeness"] if "completeness" in row.keys() else "unknown"},
                         provenance={"lane": "literary_evidence", "raw_source": raw.get("_moc_source_path"),
                                     "source_url": raw.get("sourceUrl") or raw.get("source_url")}, digest=digest)
                add_edge("brain:moc", "literary:record:" + rid, "contains_literary_evidence",
                         status="verified", provenance={"source": "knowledge_store"})
                author = str(row["author"] or "").strip()
                if author:
                    aid = "literary:author:" + hashlib.sha256(author.casefold().encode()).hexdigest()[:20]
                    add_node(aid, "author", author, domain="literature", status="unknown",
                             provenance={"source": "knowledge.author"})
                    add_edge("literary:record:" + rid, aid, "authored_by",
                             status="unverified", provenance={"source": "knowledge.author"})
                for genre in raw.get("genreIds", raw.get("genre_ids", [])) if isinstance(raw.get("genreIds", raw.get("genre_ids", [])), list) else []:
                    gid = "literary:genre:" + str(genre)
                    add_node(gid, "genre", str(genre), domain="literature",
                             provenance={"source": "knowledge.raw_json"})
                    add_edge("literary:record:" + rid, gid, "classified_as",
                             status="unverified", provenance={"source": "knowledge.raw_json"})

        # Existing verified/unverified typed graph is copied with its verification flag intact.
        if self._table_exists("graph_nodes") and self._table_exists("graph_edges"):
            for row in self.db.execute("SELECT node_id,node_type,display_name FROM graph_nodes"):
                nid = "typed:" + str(row["node_type"]) + ":" + str(row["node_id"])
                add_node(nid, "typed_" + str(row["node_type"]), str(row["display_name"]),
                         domain="literature", provenance={"source": "typed_graph"})
                if str(row["node_type"]) == "record":
                    literary_id = "literary:record:" + str(row["node_id"])
                    add_edge(literary_id, nid, "typed_graph_projection", status="verified",
                             provenance={"source": "exact_record_id_match"})
            for row in self.db.execute("SELECT src_type,src_id,dst_type,dst_id,rel_type,verified,evidence_note FROM graph_edges"):
                src = "typed:" + str(row["src_type"]) + ":" + str(row["src_id"])
                dst = "typed:" + str(row["dst_type"]) + ":" + str(row["dst_id"])
                add_edge(src, dst, "literary_" + str(row["rel_type"]),
                         status="verified" if int(row["verified"] or 0) else "unverified",
                         provenance={"source": "typed_graph", "evidence_note": row["evidence_note"]})

        # Curriculum nodes are imported through the existing deterministic curriculum APIs.
        curriculum_counts = self._ingest_curriculum(curriculum, add_node, add_edge, known_ids) if curriculum else {}

        # Append-only episodic memory stores feature metadata, never raw dialogue.
        episode_count = self._ingest_episodes(add_node, add_edge)

        # Repository/system architecture is a distinct internal lane, never public factual evidence.
        if self._table_exists("moc_system_graph_nodes") and self._table_exists("moc_system_graph_edges"):
            for row in self.db.execute("SELECT node_id,node_type,label,properties_json,source_sha256 FROM moc_system_graph_nodes"):
                nid = "system:" + str(row["node_id"])
                add_node(nid, "system_" + str(row["node_type"]), str(row["label"]), domain="internal_system",
                         status="unknown", content=self._object(row["properties_json"]),
                         provenance={"lane": "internal_system", "source": "system_graph"},
                         digest=str(row["source_sha256"] or ""))
                add_edge("brain:moc", nid, "indexes_internal_component", status="verified",
                         provenance={"lane": "internal_system", "source": "system_graph"})
            for row in self.db.execute("SELECT src_id,dst_id,relation,properties_json FROM moc_system_graph_edges"):
                add_edge("system:" + str(row["src_id"]), "system:" + str(row["dst_id"]),
                         "system_" + str(row["relation"]), status="unverified",
                         provenance={"lane": "internal_system", "properties": self._object(row["properties_json"])})

        with self.db:
            self.db.execute("DELETE FROM moc_cognitive_edges")
            self.db.execute("DELETE FROM moc_cognitive_nodes")
            self.db.executemany("""INSERT INTO moc_cognitive_nodes
              (node_id,node_type,label,domain,stage,epistemic_status,content_json,provenance_json,source_sha256)
              VALUES(?,?,?,?,?,?,?,?,?)""",
              [(nid, *value[:5], self._json(value[5]), self._json(value[6]), value[7])
               for nid, value in sorted(nodes.items())])
            self.db.executemany("""INSERT INTO moc_cognitive_edges
              (src_id,dst_id,relation,verification_status,provenance_json,source_key)
              VALUES(?,?,?,?,?,?)""",
              [(src, dst, rel, status, self._json(props), key)
               for key, (src, dst, rel, status, props) in sorted(edges.items())])
            store_record_count, store_snapshot_sha256 = self.store_snapshot()
            meta = {"version": self.VERSION, "node_count": str(len(nodes)),
                    "edge_count": str(len(edges)), "curriculum": self._json(curriculum_counts),
                    "store_record_count": str(store_record_count),
                    "store_snapshot_sha256": store_snapshot_sha256,
                    "policy": "provenance_required_no_answer_to_knowledge_promotion"}
            self.db.executemany("INSERT OR REPLACE INTO moc_cognitive_meta(key,value) VALUES(?,?)",
                                list(meta.items()))
        return {"version": self.VERSION, "node_count": len(nodes), "edge_count": len(edges),
                "nodes_by_type": self._counts("node_type"), "edges_by_relation": self._counts("relation"),
                "curriculum": curriculum_counts, "episodic_events": episode_count,
                "store_record_count": store_record_count,
                "store_snapshot_sha256": store_snapshot_sha256,
                "store_v12_modified": False}

    def _ingest_curriculum(self, engine: Any, add_node: Callable, add_edge: Callable, known_ids: set[str]) -> dict[str, int]:
        groups = [
            ("preschool", "preschool_stages", "preschool_areas", "preschool_lessons", "stage", "area"),
            ("primary", None, "primary_subjects", "primary_units", "grade", "subject"),
            ("lower_secondary", None, "lower_secondary_subjects", "lower_secondary_units", "grade", "subject"),
            ("upper_secondary", None, "upper_secondary_subjects", "upper_secondary_units", "grade", "subject"),
            ("university", "university_years", "university_tracks", "university_units", "year", "track"),
            ("lifelong", "lifelong_knowledge_stages", "lifelong_knowledge_domains", "lifelong_knowledge_units", "stage", "domain"),
        ]
        totals = Counter()
        for key, stage_method, domain_method, unit_method, stage_field, domain_field in groups:
            if not hasattr(engine, unit_method):
                continue
            stages = getattr(engine, stage_method)() if stage_method else []
            domains = getattr(engine, domain_method)() if domain_method else []
            units = getattr(engine, unit_method)()
            unit_index = {
                self._first(unit, "id", "unit_id", "lesson_id", "code"): unit
                for unit in units if isinstance(unit, Mapping)
                and self._first(unit, "id", "unit_id", "lesson_id", "code")
            }
            for item in stages:
                if not isinstance(item, Mapping): continue
                ident = self._first(item, "id", "stage_id", "year_id", "grade_id", "year", "grade", "stage")
                label = self._first(item, "name", "title", "label", "id") or ident
                if ident:
                    add_node(f"curriculum:{key}:stage:{ident}", "learning_stage", label,
                             domain=key, status="verified", content=dict(item),
                             provenance={"source": f"{stage_method}()"})
                    add_edge("brain:moc", f"curriculum:{key}:stage:{ident}", "has_learning_stage", status="verified")
                    totals["stages"] += 1
            for item in domains:
                if not isinstance(item, Mapping): continue
                ident = self._first(item, "id", "subject_id", "track_id", "area_id", "domain_id")
                label = self._first(item, "name", "title", "label", "id") or ident
                if ident:
                    add_node(f"curriculum:{key}:domain:{ident}", "knowledge_domain", label,
                             domain=key, status="verified", content=dict(item),
                             provenance={"source": f"{domain_method}()"})
                    add_edge("brain:moc", f"curriculum:{key}:domain:{ident}", "covers_domain", status="verified")
                    totals["domains"] += 1
            for item in units:
                if not isinstance(item, Mapping): continue
                ident = self._first(item, "id", "unit_id", "lesson_id", "code")
                if not ident: continue
                label = self._first(item, "title", "name", "label", "topic") or ident
                stage = self._first(item, stage_field, stage_field + "_id", "grade", "year")
                domain = self._first(item, domain_field, domain_field + "_id", "subject", "track", "area")
                uid = f"curriculum:{key}:unit:{ident}"
                add_node(uid, "learning_unit", label, domain=key, stage=stage or None,
                         status="verified", content=dict(item),
                         provenance={"source": f"{unit_method}()", "catalog": key})
                add_edge("brain:moc", uid, "contains_learning_unit", status="verified")
                # Resolve only explicit prerequisite IDs from the same catalog.
                raw_prerequisites = (
                    item.get("prerequisite_ids")
                    or item.get("prerequisites")
                    or item.get("requires_units")
                    or []
                )
                prerequisite_values = (
                    raw_prerequisites if isinstance(raw_prerequisites, list)
                    else [raw_prerequisites]
                )
                for position, prerequisite in enumerate(prerequisite_values):
                    prerequisite_id = (
                        self._first(prerequisite, "id", "unit_id", "lesson_id", "code")
                        if isinstance(prerequisite, Mapping)
                        else str(prerequisite or "").strip()
                    )
                    if not prerequisite_id:
                        continue
                    prerequisite_node = f"curriculum:{key}:unit:{prerequisite_id}"
                    if prerequisite_id in unit_index:
                        prerequisite_item = unit_index[prerequisite_id]
                        if prerequisite_node not in known_ids:
                            prerequisite_label = self._first(
                                prerequisite_item, "title", "name", "label", "topic"
                            ) or prerequisite_id
                            add_node(
                                prerequisite_node, "learning_unit", prerequisite_label,
                                domain=key,
                                stage=self._first(
                                    prerequisite_item, stage_field,
                                    stage_field + "_id", "grade", "year"
                                ) or None,
                                status="verified", content=dict(prerequisite_item),
                                provenance={"source": f"{unit_method}()",
                                            "catalog": key},
                            )
                        add_edge(
                            prerequisite_node, uid, "prerequisite_of",
                            status="verified",
                            provenance={"source": f"{unit_method}()",
                                        "field": "prerequisites",
                                        "position": position,
                                        "catalog": key},
                        )
                    else:
                        unresolved_id = (
                            f"unresolved:prerequisite:{key}:"
                            + hashlib.sha256(
                                f"{ident}:{position}:{prerequisite_id}".encode("utf-8")
                            ).hexdigest()[:16]
                        )
                        add_node(
                            unresolved_id, "unresolved_reference",
                            f"Chưa tìm thấy tiên quyết: {prerequisite_id}",
                            domain=key, status="unverified",
                            content={"referenced_unit_id": prerequisite_id,
                                     "dependent_unit_id": ident},
                            provenance={"source": f"{unit_method}()",
                                        "field": "prerequisites",
                                        "catalog": key},
                        )
                        add_edge(uid, unresolved_id, "has_unresolved_prerequisite",
                                 status="unverified")
                        totals["unresolved_prerequisites"] += 1
                stage_id = f"curriculum:{key}:stage:{stage}"
                if stage and stage_id not in known_ids:
                    add_node(stage_id, "learning_stage", stage, domain=key, status="verified",
                             provenance={"source": "curriculum_unit.stage_field"})
                    totals["stages"] += 1
                if stage:
                    add_edge(stage_id, uid, "stage_contains_unit", status="verified")
                domain_id = f"curriculum:{key}:domain:{domain}"
                if domain and domain_id not in known_ids:
                    add_node(domain_id, "knowledge_domain", domain, domain=key, status="verified",
                             provenance={"source": "curriculum_unit.domain_field"})
                    totals["domains"] += 1
                if domain:
                    add_edge(domain_id, uid, "domain_contains_unit", status="verified")
                # Promote only explicitly structured curriculum fields into typed subnodes.
                structured_fields = (
                    ("topics", "concept", "unit_covers_concept", True),
                    ("concepts", "concept", "unit_covers_concept", True),
                    ("learning_outcomes", "learning_outcome", "unit_declares_outcome", False),
                    ("learning_objectives", "learning_objective", "unit_declares_objective", False),
                    ("objective", "learning_objective", "unit_declares_objective", False),
                    ("example", "example", "unit_has_example", False),
                    ("examples", "example", "unit_has_example", False),
                    ("practice", "learning_activity", "unit_has_activity", False),
                    ("task", "learning_activity", "unit_has_activity", False),
                    ("check_question", "assessment_question", "unit_has_assessment", False),
                    ("check", "assessment_question", "unit_has_assessment", False),
                    ("explanation", "explanatory_note", "unit_has_explanation", False),
                    ("guide", "explanatory_note", "unit_has_explanation", False),
                )
                for field_name, child_type, relation, canonical_concept in structured_fields:
                    raw_values = item.get(field_name)
                    if raw_values is None:
                        continue
                    values = raw_values if isinstance(raw_values, list) else [raw_values]
                    for position, raw_value in enumerate(values):
                        if isinstance(raw_value, Mapping):
                            child_label = self._first(raw_value, "label", "name", "title", "text", "description")
                            child_content = dict(raw_value)
                        else:
                            child_label = str(raw_value or "").strip()
                            child_content = {"value": child_label}
                        if not child_label:
                            continue
                        if canonical_concept:
                            normalized_label = child_label.casefold().replace("đ", "d")
                            normalized_label = unicodedata.normalize("NFD", normalized_label)
                            normalized_label = "".join(
                                ch for ch in normalized_label if unicodedata.category(ch) != "Mn"
                            )
                            canonical_key = " ".join(
                                re.findall(r"[a-z0-9]{2,}", normalized_label)
                            ) or child_label.casefold()
                            child_id = "concept:" + hashlib.sha256(canonical_key.encode("utf-8")).hexdigest()[:20]
                            if child_id not in known_ids:
                                add_node(child_id, "concept", child_label, domain="cross_domain",
                                         status="catalogued",
                                         content={"canonical_key": canonical_key},
                                         provenance={"source": "explicit_curriculum_concept"})
                        else:
                            identity = self._json([key, ident, field_name, position, child_label])
                            child_id = "curriculum:" + key + ":" + child_type + ":" + hashlib.sha256(
                                identity.encode("utf-8")).hexdigest()[:20]
                            add_node(child_id, child_type, child_label, domain=key, stage=stage or None,
                                     status="catalogued",
                                     content={"source_unit": ident, "source_field": field_name,
                                              "value": child_content},
                                     provenance={"source": f"{unit_method}()", "field": field_name})
                        add_edge(uid, child_id, relation, status="verified",
                                 provenance={"source": f"{unit_method}()", "unit_id": ident,
                                             "field": field_name, "position": position})
                totals["units"] += 1
        return dict(totals)

    @staticmethod
    def _safe_episode_payload(raw: Any) -> dict[str, Any]:
        payload = MocCognitiveGraph._object(raw)
        allowed = {
            "turn_id", "query_sha256", "intent", "decision", "evidence_record_ids",
            "raw_dialogue_stored", "literary_evidence", "reviewer_label",
            "fields", "profile_sha256", "proposal_id", "status",
            "prediction_error_codes", "requested_facet_count", "entity_types",
            "evidence_state", "cycles_completed",
        }
        return {key: payload[key] for key in sorted(allowed) if key in payload}

    def _episode_integrity(self, row: Any, previous_hash: str) -> bool:
        if str(row["previous_hash"]) != previous_hash:
            return False
        expected = hashlib.sha256(self._json({
            "event_type": row["event_type"],
            "payload_json": row["payload_json"],
            "previous_hash": row["previous_hash"],
            "created_at": row["created_at"],
        }).encode("utf-8")).hexdigest()
        return expected == str(row["event_hash"])

    def _ingest_episodes(self, add_node: Callable, add_edge: Callable) -> int:
        if not self._table_exists("moc_life_events"):
            return 0
        previous_hash = "MOC-DEVELOPMENTAL-GENESIS"
        previous_id = None
        previous_valid = True
        count = 0
        rows = self.db.execute(
            "SELECT event_id,event_type,payload_json,previous_hash,event_hash,created_at "
            "FROM moc_life_events ORDER BY event_id"
        ).fetchall()
        for row in rows:
            valid = self._episode_integrity(row, previous_hash) and previous_valid
            eid = f"memory:episode:{int(row['event_id'])}"
            add_node(eid, "episodic_event", str(row["event_type"]),
                     domain="episodic_memory", status="recorded" if valid else "tampered",
                     content={"event_type": row["event_type"],
                              "created_at": row["created_at"],
                              "features": self._safe_episode_payload(row["payload_json"])},
                     provenance={"source": "moc_life_events",
                                  "event_hash": row["event_hash"],
                                  "previous_hash": row["previous_hash"],
                                  "hash_chain_valid": valid})
            add_edge("brain:moc", eid, "records_episode",
                     status="verified" if valid else "unverified",
                     provenance={"source": "append_only_event_log"})
            if previous_id:
                add_edge(previous_id, eid, "precedes_episode",
                         status="verified" if valid else "unverified",
                         provenance={"source": "event_id_order"})
            previous_id = eid
            previous_hash = str(row["event_hash"])
            previous_valid = valid
            count += 1
        return count

    def sync_latest_episode(self) -> dict[str, Any]:
        """Incrementally mirror the latest feature-only event into episodic memory."""
        if not self._table_exists("moc_life_events"):
            return {"status": "unavailable", "stored": False}
        row = self.db.execute(
            "SELECT event_id,event_type,payload_json,previous_hash,event_hash,created_at "
            "FROM moc_life_events ORDER BY event_id DESC LIMIT 1"
        ).fetchone()
        if row is None:
            return {"status": "empty", "stored": False}
        previous = self.db.execute(
            "SELECT event_id,event_hash FROM moc_life_events WHERE event_id<? ORDER BY event_id DESC LIMIT 1",
            (row["event_id"],),
        ).fetchone()
        previous_hash = str(previous["event_hash"]) if previous else "MOC-DEVELOPMENTAL-GENESIS"
        valid = self._episode_integrity(row, previous_hash)
        eid = f"memory:episode:{int(row['event_id'])}"
        content = {"event_type": row["event_type"], "created_at": row["created_at"],
                   "features": self._safe_episode_payload(row["payload_json"])}
        provenance = {"source": "moc_life_events", "event_hash": row["event_hash"],
                      "previous_hash": row["previous_hash"], "event_integrity_valid": valid}
        with self.db:
            self.db.execute("""INSERT OR REPLACE INTO moc_cognitive_nodes
              (node_id,node_type,label,domain,stage,epistemic_status,content_json,provenance_json,source_sha256)
              VALUES(?,?,?,?,?,?,?,?,?)""",
              (eid, "episodic_event", str(row["event_type"]), "episodic_memory", None,
               "recorded" if valid else "tampered", self._json(content), self._json(provenance), ""))
            self._upsert_edge("brain:moc", eid, "records_episode",
                              "verified" if valid else "unverified",
                              {"source": "append_only_event_log"})
            if previous:
                previous_id = f"memory:episode:{int(previous['event_id'])}"
                self._upsert_edge(previous_id, eid, "precedes_episode",
                                  "verified" if valid else "unverified",
                                  {"source": "event_id_order"})
        return {"status": "recorded" if valid else "tampered", "stored": True,
                "node_id": eid, "event_integrity_valid": valid}

    def _upsert_edge(self, src: str, dst: str, relation: str, status: str,
                     provenance: Mapping[str, Any]) -> None:
        if self.db.execute("SELECT 1 FROM moc_cognitive_nodes WHERE node_id=?", (src,)).fetchone() is None:
            return
        if self.db.execute("SELECT 1 FROM moc_cognitive_nodes WHERE node_id=?", (dst,)).fetchone() is None:
            return
        props = dict(provenance)
        key = hashlib.sha256(self._json([src, dst, relation, status, props]).encode("utf-8")).hexdigest()
        self.db.execute("""INSERT OR REPLACE INTO moc_cognitive_edges
          (src_id,dst_id,relation,verification_status,provenance_json,source_key)
          VALUES(?,?,?,?,?,?)""",
          (src, dst, relation, status, self._json(props), key))

    def _table_exists(self, name: str) -> bool:
        return self.db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone() is not None

    def is_store_snapshot_current(self) -> bool:
        """Detect Store corpus changes without mutating Store tables or scores."""
        if not self._table_exists("moc_cognitive_meta"):
            return False
        stored = self.db.execute(
            "SELECT value FROM moc_cognitive_meta WHERE key='store_snapshot_sha256'"
        ).fetchone()
        if stored is None:
            return False
        _count, current_digest = self.store_snapshot()
        return str(stored["value"]) == current_digest

    @staticmethod
    def _object(value: Any) -> dict[str, Any]:
        try:
            result = json.loads(value or "{}") if isinstance(value, str) else value
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return result if isinstance(result, dict) else {}

    def _counts(self, column: str) -> dict[str, int]:
        if column not in {"node_type", "relation"}:
            raise ValueError("unsupported count column")
        table = "moc_cognitive_nodes" if column == "node_type" else "moc_cognitive_edges"
        return {str(r[column]): int(r["n"]) for r in self.db.execute(
            f"SELECT {column},COUNT(*) AS n FROM {table} GROUP BY {column} ORDER BY {column}")}

    def summary(self) -> dict[str, Any]:
        meta = {
            str(row["key"]): str(row["value"])
            for row in self.db.execute("SELECT key,value FROM moc_cognitive_meta")
        }
        current_count, current_digest = self.store_snapshot()
        store_snapshot_current = (
            meta.get("store_snapshot_sha256", "") == current_digest
        )
        return {"version": self.VERSION,
                "node_count": int(self.db.execute("SELECT COUNT(*) FROM moc_cognitive_nodes").fetchone()[0]),
                "edge_count": int(self.db.execute("SELECT COUNT(*) FROM moc_cognitive_edges").fetchone()[0]),
                "nodes_by_type": self._counts("node_type"), "edges_by_relation": self._counts("relation"),
                "store_record_count": current_count,
                "store_snapshot_current": store_snapshot_current,
                "indexed_store_record_count": int(meta.get("store_record_count", "0")),
                "policy": "store_v1.2_is_content_and_ranking_authority_graph_is_context_only"}

    def retrieve_subgraph(self, query: str, *, limit: int = 8, max_hops: int = 2,
                          domains: Iterable[str] | None = None,
                          include_unverified: bool = False) -> dict[str, Any]:
        terms = self._tokens(query)
        if not terms:
            return {"version": self.VERSION, "status": "empty_query", "seeds": [], "nodes": [], "edges": []}
        limit = max(1, min(int(limit), 50))
        max_hops = max(0, min(int(max_hops), 4))
        allowed = set(domains or ())
        scored = []
        for row in self.db.execute("SELECT * FROM moc_cognitive_nodes"):
            if allowed and row["domain"] not in allowed:
                continue
            content = self._object(row["content_json"])
            haystack = self._tokens(row["label"] + " " + self._json(content))
            overlap = len(terms & haystack)
            if overlap:
                scored.append((overlap / len(terms), overlap, row["node_id"]))
        scored.sort(key=lambda x: (-x[0], -x[1], x[2]))
        seeds = [x[2] for x in scored[:limit]]
        if not seeds:
            return {"version": self.VERSION, "status": "no_match", "seeds": [], "nodes": [], "edges": []}
        visited = set(seeds)
        queue = deque((seed, 0) for seed in seeds)
        selected_edges = {}
        while queue:
            current, depth = queue.popleft()
            if depth >= max_hops:
                continue
            edge_sql = "SELECT * FROM moc_cognitive_edges WHERE (src_id=? OR dst_id=?)"
            edge_sql += " AND relation NOT IN ('contains_literary_evidence','contains_learning_unit','has_learning_stage','covers_domain','records_episode','indexes_internal_component')"
            if not include_unverified:
                edge_sql += " AND verification_status='verified'"
            edge_sql += " ORDER BY relation,edge_id"
            for edge in self.db.execute(edge_sql, (current, current)):
                other = edge["dst_id"] if edge["src_id"] == current else edge["src_id"]
                selected_edges[edge["edge_id"]] = dict(edge)
                if other not in visited and len(visited) < 120:
                    visited.add(other)
                    queue.append((other, depth + 1))
        nodes = []
        for nid in sorted(visited):
            row = self.db.execute("SELECT * FROM moc_cognitive_nodes WHERE node_id=?", (nid,)).fetchone()
            if row:
                item = dict(row)
                item["content"] = self._object(item.pop("content_json"))
                item["provenance"] = self._object(item.pop("provenance_json"))
                nodes.append(item)
        edges = []
        for edge in selected_edges.values():
            edge["provenance"] = self._object(edge.pop("provenance_json"))
            edges.append(edge)
        return {"version": self.VERSION, "status": "matched", "seeds": seeds,
                "nodes": nodes, "edges": sorted(edges, key=lambda x: (x["src_id"], x["relation"], x["dst_id"])),
                "truth_policy": "retrieval_is_not_proof; inspect node provenance and epistemic_status",
                "unverified_edges_included": bool(include_unverified)}

    def expand_from_seed_ids(
        self, seed_ids: Iterable[str], *, max_hops: int = 2,
        include_unverified: bool = False, max_nodes: int = 80,
        domains: Iterable[str] | None = None,
    ) -> dict[str, Any]:
        """Expand an exact, caller-supplied set of canonical graph node IDs.

        Store remains the authority for lexical retrieval and ranking. This
        method only projects those exact hits into the graph and returns
        provenance-bearing context; it never scores or replaces Store hits.
        """
        requested = list(dict.fromkeys(
            str(value).strip() for value in seed_ids
            if isinstance(value, str) and value.strip()
        ))
        max_hops = max(0, min(int(max_hops), 4))
        max_nodes = max(1, min(int(max_nodes), 120))
        allowed = set(domains or ())
        existing: list[str] = []
        missing: list[str] = []
        for node_id in requested:
            row = self.db.execute(
                "SELECT domain FROM moc_cognitive_nodes WHERE node_id=?",
                (node_id,),
            ).fetchone()
            if row is None or (allowed and row["domain"] not in allowed):
                missing.append(node_id)
            else:
                existing.append(node_id)
        if not existing:
            return {
                "version": self.VERSION,
                "status": "no_seed_nodes",
                "requested_seed_ids": requested,
                "seeds": [],
                "missing_seed_ids": missing,
                "nodes": [],
                "edges": [],
                "ranking_authority": "store_v1.2",
                "role": "graph_context_only_not_evidence_or_relevance_score",
            }

        visited = set(existing)
        queue = deque((node_id, 0) for node_id in existing)
        selected_edges: dict[int, dict[str, Any]] = {}
        structural_relations = (
            "contains_literary_evidence", "contains_learning_unit",
            "has_learning_stage", "covers_domain", "records_episode",
            "indexes_internal_component",
        )
        while queue and len(visited) < max_nodes:
            current, depth = queue.popleft()
            if depth >= max_hops:
                continue
            sql = (
                "SELECT * FROM moc_cognitive_edges "
                "WHERE (src_id=? OR dst_id=?)"
            )
            params: list[Any] = [current, current]
            if structural_relations:
                placeholders = ",".join("?" for _ in structural_relations)
                sql += f" AND relation NOT IN ({placeholders})"
                params.extend(structural_relations)
            if not include_unverified:
                sql += " AND verification_status='verified'"
            sql += " ORDER BY relation,edge_id"
            for row in self.db.execute(sql, params):
                edge = dict(row)
                other = edge["dst_id"] if edge["src_id"] == current else edge["src_id"]
                other_row = self.db.execute(
                    "SELECT domain FROM moc_cognitive_nodes WHERE node_id=?",
                    (other,),
                ).fetchone()
                if other_row is None or (allowed and other_row["domain"] not in allowed):
                    continue
                selected_edges[int(edge["edge_id"])] = edge
                if other not in visited and len(visited) < max_nodes:
                    visited.add(other)
                    queue.append((other, depth + 1))

        nodes = []
        for node_id in sorted(visited):
            row = self.db.execute(
                "SELECT * FROM moc_cognitive_nodes WHERE node_id=?", (node_id,)
            ).fetchone()
            if row is None:
                continue
            item = dict(row)
            item["content"] = self._object(item.pop("content_json"))
            item["provenance"] = self._object(item.pop("provenance_json"))
            nodes.append(item)
        edges = []
        for edge in selected_edges.values():
            edge["provenance"] = self._object(edge.pop("provenance_json"))
            edges.append(edge)
        return {
            "version": self.VERSION,
            "status": "matched",
            "requested_seed_ids": requested,
            "seeds": existing,
            "missing_seed_ids": missing,
            "nodes": nodes,
            "edges": sorted(
                edges, key=lambda item: (
                    item["src_id"], item["relation"], item["dst_id"], item["edge_id"]
                )
            ),
            "unverified_edges_included": bool(include_unverified),
            "ranking_authority": "store_v1.2",
            "role": "graph_context_only_not_evidence_or_relevance_score",
        }

    def export(self, destination: str) -> dict[str, Any]:
        nodes = []
        for row in self.db.execute("SELECT * FROM moc_cognitive_nodes ORDER BY domain,node_type,node_id"):
            item = dict(row)
            item["content"] = self._object(item.pop("content_json"))
            item["provenance"] = self._object(item.pop("provenance_json"))
            nodes.append(item)
        edges = []
        for row in self.db.execute("SELECT * FROM moc_cognitive_edges ORDER BY src_id,relation,dst_id"):
            item = dict(row)
            item["provenance"] = self._object(item.pop("provenance_json"))
            edges.append(item)
        from pathlib import Path
        path = Path(destination)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(self._json({"version": self.VERSION, "nodes": nodes, "edges": edges}) + "\n",
                        encoding="utf-8")
        return {"path": str(path), "node_count": len(nodes), "edge_count": len(edges), "encoding": "UTF-8"}
