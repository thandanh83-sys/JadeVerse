"""Deterministic graph reasoning utilities for Mộc.

Only explicit, provenance-bearing graph edges are traversed. This module does
not infer facts from labels or turn lexical similarity into truth.
"""
from __future__ import annotations

import json
import sqlite3
from collections import deque
from typing import Any


class MocCognitiveReasoner:
    """Explainable path, prerequisite, contradiction, and integrity analysis."""

    VERIFIED = "verified"
    CONTRADICTION_RELATIONS = frozenset({
        "contradicts", "contradiction_of", "conflicts_with",
    })

    def __init__(self, db: sqlite3.Connection):
        self.db = db
        self.db.row_factory = sqlite3.Row

    @staticmethod
    def _json_object(value: Any) -> dict[str, Any]:
        try:
            parsed = json.loads(value or "{}") if isinstance(value, str) else value
        except (TypeError, ValueError):
            return {}
        return parsed if isinstance(parsed, dict) else {}

    def _node(self, node_id: str) -> dict[str, Any] | None:
        row = self.db.execute(
            "SELECT * FROM moc_cognitive_nodes WHERE node_id=?", (node_id,)
        ).fetchone()
        if row is None:
            return None
        result = dict(row)
        result["content"] = self._json_object(result.pop("content_json"))
        result["provenance"] = self._json_object(result.pop("provenance_json"))
        return result

    def trace_paths(
        self, source_id: str, target_id: str, *, max_hops: int = 4,
        include_unverified: bool = False, max_paths: int = 5,
    ) -> dict[str, Any]:
        """Find deterministic directed paths; verified-only is the default."""
        source_id, target_id = str(source_id).strip(), str(target_id).strip()
        if not source_id or not target_id:
            return {"status": "invalid_ids", "paths": []}
        source, target = self._node(source_id), self._node(target_id)
        if source is None or target is None:
            return {"status": "node_not_found", "missing_ids": [
                node_id for node_id, node in ((source_id, source), (target_id, target))
                if node is None
            ], "paths": []}
        max_hops = max(0, min(int(max_hops), 8))
        max_paths = max(1, min(int(max_paths), 20))
        if source_id == target_id:
            return {"status": "matched", "paths": [{
                "node_ids": [source_id], "edges": [], "hops": 0,
            }], "verified_only": not include_unverified}

        sql = "SELECT * FROM moc_cognitive_edges WHERE src_id=?"
        if not include_unverified:
            sql += " AND verification_status='verified'"
        sql += " ORDER BY relation,dst_id,edge_id"
        queue = deque([(source_id, [source_id], [])])
        paths: list[dict[str, Any]] = []
        while queue and len(paths) < max_paths:
            current, node_path, edge_path = queue.popleft()
            if len(edge_path) >= max_hops:
                continue
            for row in self.db.execute(sql, (current,)):
                next_id = str(row["dst_id"])
                if next_id in node_path:
                    continue
                edge = dict(row)
                edge["provenance"] = self._json_object(edge.pop("provenance_json"))
                next_edges = edge_path + [edge]
                next_nodes = node_path + [next_id]
                if next_id == target_id:
                    paths.append({
                        "node_ids": next_nodes, "edges": next_edges,
                        "hops": len(next_edges),
                    })
                    if len(paths) >= max_paths:
                        break
                else:
                    queue.append((next_id, next_nodes, next_edges))
        return {
            "status": "matched" if paths else "no_path",
            "source": source, "target": target, "paths": paths,
            "verified_only": not include_unverified,
            "policy": "directed_explicit_edges_only_no_similarity_inference",
        }

    def prerequisite_plan(self, target_id: str) -> dict[str, Any]:
        """Return prerequisites connected by verified prerequisite_of edges.

        Edge direction is prerequisite -> dependent. Other relation names are
        deliberately ignored because their direction may be ambiguous.
        """
        target_id = str(target_id).strip()
        target = self._node(target_id)
        if target is None:
            return {"status": "node_not_found", "target_id": target_id, "ordered_ids": []}
        adjacency: dict[str, list[str]] = {}
        indegree: dict[str, int] = {}
        rows = self.db.execute(
            """SELECT src_id,dst_id FROM moc_cognitive_edges
               WHERE relation='prerequisite_of' AND verification_status='verified'
               ORDER BY src_id,dst_id"""
        ).fetchall()
        for row in rows:
            src, dst = str(row["src_id"]), str(row["dst_id"])
            adjacency.setdefault(src, []).append(dst)
        # Walk backwards from target to collect all explicit prerequisites.
        required = {target_id}
        stack = [target_id]
        while stack:
            current = stack.pop()
            for row in self.db.execute(
                """SELECT src_id FROM moc_cognitive_edges
                   WHERE dst_id=? AND relation='prerequisite_of'
                     AND verification_status='verified'
                   ORDER BY src_id""", (current,)
            ):
                parent = str(row["src_id"])
                if parent not in required:
                    required.add(parent)
                    stack.append(parent)
        for node_id in required:
            indegree[node_id] = 0
        for src in required:
            for dst in adjacency.get(src, []):
                if dst in required:
                    indegree[dst] += 1
        ready = sorted(node_id for node_id, degree in indegree.items() if degree == 0)
        ordered: list[str] = []
        while ready:
            current = ready.pop(0)
            ordered.append(current)
            for nxt in sorted(adjacency.get(current, [])):
                if nxt not in indegree:
                    continue
                indegree[nxt] -= 1
                if indegree[nxt] == 0:
                    ready.append(nxt)
                    ready.sort()
        cycle_nodes = sorted(node_id for node_id, degree in indegree.items() if degree > 0)
        return {
            "status": "cycle_detected" if cycle_nodes else "matched",
            "target_id": target_id,
            "ordered_ids": ordered if not cycle_nodes else [],
            "cycle_nodes": cycle_nodes,
            "nodes": [node for node_id in ordered if (node := self._node(node_id))],
            "relation_contract": "prerequisite_of: source is prerequisite, destination is dependent",
        }

    def contradictions(self, *, include_unverified: bool = True) -> dict[str, Any]:
        """List only explicitly asserted contradiction/conflict edges."""
        names = sorted(self.CONTRADICTION_RELATIONS)
        placeholders = ",".join("?" for _ in names)
        sql = (
            "SELECT * FROM moc_cognitive_edges WHERE relation IN (" + placeholders + ")"
        )
        params: list[Any] = list(names)
        if not include_unverified:
            sql += " AND verification_status='verified'"
        sql += " ORDER BY relation,src_id,dst_id"
        rows = self.db.execute(sql, params).fetchall()
        items = []
        for row in rows:
            item = dict(row)
            item["provenance"] = self._json_object(item.pop("provenance_json"))
            items.append(item)
        return {
            "status": "clear" if not items else "conflicts_found",
            "count": len(items), "conflicts": items,
            "policy": "explicit_conflict_edges_only_no_automatic_conflict_inference",
        }

    def audit(self) -> dict[str, Any]:
        """Check graph referential integrity and evidence metadata completeness."""
        node_count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_cognitive_nodes"
        ).fetchone()[0])
        edge_count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_cognitive_edges"
        ).fetchone()[0])
        orphan_edges = int(self.db.execute(
            """SELECT COUNT(*) FROM moc_cognitive_edges e
               LEFT JOIN moc_cognitive_nodes s ON s.node_id=e.src_id
               LEFT JOIN moc_cognitive_nodes d ON d.node_id=e.dst_id
               WHERE s.node_id IS NULL OR d.node_id IS NULL"""
        ).fetchone()[0])
        nodes_without_provenance = int(self.db.execute(
            """SELECT COUNT(*) FROM moc_cognitive_nodes
               WHERE trim(provenance_json) IN ('', '{}', 'null')"""
        ).fetchone()[0])
        edges_without_provenance = int(self.db.execute(
            """SELECT COUNT(*) FROM moc_cognitive_edges
               WHERE trim(provenance_json) IN ('', '{}', 'null')"""
        ).fetchone()[0])
        invalid_edge_status = int(self.db.execute(
            """SELECT COUNT(*) FROM moc_cognitive_edges
               WHERE verification_status NOT IN
                 ('verified','unverified','rejected','disputed')"""
        ).fetchone()[0])
        isolated_nodes = int(self.db.execute(
            """SELECT COUNT(*) FROM moc_cognitive_nodes n
               WHERE NOT EXISTS (SELECT 1 FROM moc_cognitive_edges e
                 WHERE e.src_id=n.node_id OR e.dst_id=n.node_id)"""
        ).fetchone()[0])
        issues = []
        for code, count in (
            ("orphan_edges", orphan_edges),
            ("nodes_without_provenance", nodes_without_provenance),
            ("edges_without_provenance", edges_without_provenance),
            ("invalid_edge_status", invalid_edge_status),
        ):
            if count:
                issues.append({"code": code, "count": count})
        return {
            "status": "passed" if not issues else "review_required",
            "node_count": node_count, "edge_count": edge_count,
            "orphan_edges": orphan_edges,
            "nodes_without_provenance": nodes_without_provenance,
            "edges_without_provenance": edges_without_provenance,
            "invalid_edge_status": invalid_edge_status,
            "isolated_nodes": isolated_nodes,
            "issues": issues,
            "note": "isolated_nodes are informational; a valid node may have no edges",
        }
