"""Repository-wide deterministic system graph for Mộc.

This graph is deliberately separate from Store v1.2's literary retrieval graph.
It indexes repository files, subsystem branches, declared capabilities, data
records, and the static references already described by the committed maps.
It never executes repository content or promotes unresolved references.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
import subprocess
from collections import Counter
from pathlib import Path
from typing import Any


class MocSystemGraph:
    VERSION = "moc.system-graph.v1"
    FILE_MAP = Path("docs/repository-file-map.json")
    DATA_MAP = Path("data/manifests/system-map.json")
    CAPABILITY_CATALOG = Path("data/ai/capability-catalog.json")

    def __init__(self, db: sqlite3.Connection):
        self.db = db
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS moc_system_graph_nodes(
          node_id TEXT PRIMARY KEY, node_type TEXT NOT NULL,
          label TEXT NOT NULL, properties_json TEXT NOT NULL DEFAULT '{}',
          source_sha256 TEXT NOT NULL DEFAULT '');
        CREATE INDEX IF NOT EXISTS idx_moc_system_nodes_type
          ON moc_system_graph_nodes(node_type);
        CREATE TABLE IF NOT EXISTS moc_system_graph_edges(
          edge_id INTEGER PRIMARY KEY AUTOINCREMENT,
          src_id TEXT NOT NULL, dst_id TEXT NOT NULL, relation TEXT NOT NULL,
          properties_json TEXT NOT NULL DEFAULT '{}', source_key TEXT NOT NULL UNIQUE);
        CREATE INDEX IF NOT EXISTS idx_moc_system_edges_src
          ON moc_system_graph_edges(src_id, relation);
        CREATE INDEX IF NOT EXISTS idx_moc_system_edges_dst
          ON moc_system_graph_edges(dst_id, relation);
        CREATE TABLE IF NOT EXISTS moc_system_graph_meta(
          key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """)
        self.db.commit()

    @staticmethod
    def _read_json(path: Path) -> tuple[dict[str, Any], str]:
        raw = path.read_bytes()
        value = json.loads(raw.decode("utf-8"))
        if not isinstance(value, dict):
            raise ValueError(f"System graph source must be a JSON object: {path}")
        return value, hashlib.sha256(raw).hexdigest()

    @staticmethod
    def _subsystem(path: str) -> tuple[str, str]:
        first = path.split("/", 1)[0] if "/" in path else "(root)"
        mapping = {
            "js": ("web-runtime", "Website và JavaScript runtime"),
            "css": ("presentation", "CSS và giao diện"),
            "assets": ("assets", "Ảnh, font và tài nguyên"),
            "data": ("knowledge-data", "Kho dữ liệu và manifest"),
            "moc": ("moc-core", "Mộc và runtime native"),
            "tests": ("verification", "Kiểm thử và xác minh"),
            "docs": ("architecture-docs", "Tài liệu kiến trúc"),
            "tools": ("maintenance-tools", "Công cụ bảo trì"),
            ".github": ("automation", "CI/CD và tự động hóa"),
            "(root)": ("root-config", "Điểm vào và cấu hình gốc"),
        }
        return mapping.get(first, ("other", "Thành phần khác"))

    @staticmethod
    def _json(value: Any) -> str:
        return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))

    def rebuild(self, repository_root: str | Path = ".") -> dict[str, Any]:
        root = Path(repository_root).expanduser().resolve()
        file_map, file_map_sha = self._read_json(root / self.FILE_MAP)
        data_map, data_map_sha = self._read_json(root / self.DATA_MAP)
        catalog_path = root / self.CAPABILITY_CATALOG
        if catalog_path.is_file():
            catalog, catalog_sha = self._read_json(catalog_path)
        else:
            catalog, catalog_sha = {}, ""

        required_file_arrays = ("files", "directories", "references")
        required_data_arrays = ("files", "directories", "records", "edges")
        if any(not isinstance(file_map.get(key), list) for key in required_file_arrays):
            raise ValueError("Repository file map is missing required arrays.")
        if any(not isinstance(data_map.get(key), list) for key in required_data_arrays):
            raise ValueError("Data system map is missing required arrays.")

        nodes: dict[str, tuple[str, str, dict[str, Any], str]] = {}
        edges: dict[str, tuple[str, str, str, dict[str, Any]]] = {}

        def node(nid: str, kind: str, label: str, props: dict[str, Any] | None = None,
                 digest: str = "") -> None:
            if nid and kind and label:
                nodes[nid] = (kind, label, props or {}, digest)

        def edge(src: str, dst: str, relation: str, props: dict[str, Any] | None = None) -> None:
            if src in nodes and dst in nodes and src != dst:
                key = hashlib.sha256(
                    f"{src}\0{relation}\0{dst}\0{self._json(props or {})}".encode("utf-8")
                ).hexdigest()
                edges[key] = (src, dst, relation, props or {})

        node("system:jadeverse", "system", "JadeVerse — Ngọc Thanh",
             {"graph_version": self.VERSION, "repository": "thandanh83-sys/JadeVerse"})
        try:
            branch = subprocess.run(
                ["git", "-C", str(root), "branch", "--show-current"],
                capture_output=True, text=True, timeout=10, check=False,
            ).stdout.strip() or "unknown"
        except (OSError, subprocess.SubprocessError):
            branch = "unknown"
        node("git-branch:" + branch, "git_branch", branch,
             {"scope": "checked_out_snapshot", "file_map_sha256": file_map_sha})
        edge("system:jadeverse", "git-branch:" + branch, "contains_snapshot")

        directory_rows = file_map["directories"]
        for item in directory_rows:
            path = str(item.get("path", "")).strip("./")
            if not path:
                continue
            did = str(item.get("id") or "dir:./" + path)
            node(did, "directory", path, {"path": item.get("path"), "mocFootprint": item.get("mocFootprint")})
            edge("system:jadeverse", did, "contains_directory")

        subsystem_nodes: dict[str, str] = {}
        for item in file_map["files"]:
            path = str(item.get("path", "")).removeprefix("./")
            if not path:
                continue
            fid = str(item.get("id") or "file:./" + path)
            role = item.get("mocFootprint") if isinstance(item.get("mocFootprint"), dict) else {}
            category = str(item.get("category") or "unknown")
            node(fid, "file", path, {
                "path": path, "category": category, "format": item.get("format"),
                "bytes": item.get("bytes"), "sha256": item.get("sha256"),
                "mocFootprint": role,
            }, str(item.get("sha256") or ""))
            edge("git-branch:" + branch, fid, "contains_file")
            subsystem, subsystem_label = self._subsystem(path)
            sid = "subsystem:" + subsystem
            if sid not in subsystem_nodes:
                node(sid, "subsystem", subsystem_label, {"subsystem_key": subsystem})
                subsystem_nodes[subsystem] = sid
                edge("system:jadeverse", sid, "has_subsystem")
            edge(sid, fid, "contains_file")
            parent = path.rsplit("/", 1)[0] if "/" in path else ""
            if parent:
                edge("dir:./" + parent, fid, "contains_file")
            role_name = str(role.get("role") or "").strip()
            if role_name:
                cid = "capability-role:" + role_name
                node(cid, "capability", role_name.replace("-", " "),
                     {"role": role_name, "runtime": role.get("runtime"),
                      "relation": role.get("relation")})
                edge(cid, fid, "implemented_by")

        for item in directory_rows:
            path = str(item.get("path", "")).strip("./").rstrip("/")
            if "/" in path:
                parent = path.rsplit("/", 1)[0]
                edge("dir:./" + parent, str(item.get("id") or "dir:./" + path), "contains_directory")

        for item in file_map["references"]:
            src = str(item.get("from") or "")
            dst = str(item.get("to") or "")
            relation = str(item.get("relation") or "references")
            edge(src, dst, "static_reference", {
                "source_relation": relation, "specifier": item.get("specifier", "")
            })

        # Capability catalog entries are treated as declarations, not proof
        # that an optional model/provider is connected or operational.
        def walk_capabilities(value: Any, prefix: str = "catalog") -> None:
            if isinstance(value, dict):
                for key, child in value.items():
                    path_key = prefix + "." + str(key)
                    if key in {"currentNgocThanhCapabilities", "supportingEngines"} and isinstance(child, (dict, list)):
                        walk_capabilities(child, path_key)
                    elif isinstance(child, dict) and any(k in child for k in ("id", "name", "key", "capability")):
                        label = str(child.get("name") or child.get("label") or child.get("id") or child.get("key") or key)
                        cid = "capability-catalog:" + path_key
                        node(cid, "capability", label, {"catalog_path": path_key, "declaration": child})
                        edge("system:jadeverse", cid, "declares_capability")
                    elif isinstance(child, (dict, list)) and key not in {"importedRegistries"}:
                        walk_capabilities(child, path_key)
            elif isinstance(value, list):
                for index, child in enumerate(value):
                    walk_capabilities(child, f"{prefix}[{index}]")

        walk_capabilities(catalog)

        for item in data_map["files"]:
            fid = str(item.get("id") or "")
            if fid not in nodes:
                path = str(item.get("path") or fid)
                node(fid, "data_file", path, {"category": item.get("category"),
                     "recordCount": item.get("recordCount"), "sha256": item.get("sha256")},
                     str(item.get("sha256") or ""))
            edge("subsystem:knowledge-data", fid, "contains_data_file")

        for item in data_map["directories"]:
            did = str(item.get("id") or "")
            if did and did not in nodes:
                node(did, "directory", str(item.get("path") or did), {"path": item.get("path")})
            edge("subsystem:knowledge-data", did, "contains_directory")

        for item in data_map["records"]:
            rid = str(item.get("id") or "")
            if not rid:
                continue
            node(rid, "data_record", str(item.get("label") or item.get("recordId") or rid), {
                "record_type": item.get("recordType"), "record_id": item.get("recordId"),
                "source_file": item.get("sourceFile"), "fields": item.get("fields", []),
            })
            edge("subsystem:knowledge-data", rid, "contains_record")
            source = str(item.get("sourceFile") or "")
            if source.startswith("./"):
                source = "file:" + source
            if source:
                edge(rid, source, "stored_in")
        for item in data_map["edges"]:
            src, dst = str(item.get("from") or ""), str(item.get("to") or "")
            edge(src, dst, "data_relation", {
                "source_relation": item.get("relation"), "field": item.get("field")
            })

        for index, item in enumerate(data_map.get("unresolvedReferences", [])):
            uid = f"unresolved:data:{index:04d}"
            node(uid, "unresolved_reference", str(item.get("record") or item.get("type") or uid), item)
            edge("subsystem:knowledge-data", uid, "has_unresolved_reference")

        for index, item in enumerate(file_map.get("unresolvedReferences", [])):
            uid = f"unresolved:repository:{index:04d}"
            node(uid, "unresolved_reference", str(item.get("source") or uid), item)
            edge("system:jadeverse", uid, "has_unresolved_reference")

        with self.db:
            self.db.execute("DELETE FROM moc_system_graph_edges")
            self.db.execute("DELETE FROM moc_system_graph_nodes")
            self.db.executemany(
                """INSERT INTO moc_system_graph_nodes
                   (node_id,node_type,label,properties_json,source_sha256)
                   VALUES(?,?,?,?,?)""",
                [(nid, kind, label, self._json(props), digest)
                 for nid, (kind, label, props, digest) in sorted(nodes.items())],
            )
            self.db.executemany(
                """INSERT INTO moc_system_graph_edges
                   (src_id,dst_id,relation,properties_json,source_key)
                   VALUES(?,?,?,?,?)""",
                [(src, dst, rel, self._json(props), key)
                 for key, (src, dst, rel, props) in sorted(edges.items())],
            )
            meta = {
                "version": self.VERSION, "branch": branch,
                "file_map_sha256": file_map_sha, "data_map_sha256": data_map_sha,
                "capability_catalog_sha256": catalog_sha,
                "repository_file_count": str(len(file_map["files"])),
                "data_record_count": str(len(data_map["records"])),
            }
            self.db.executemany(
                "INSERT OR REPLACE INTO moc_system_graph_meta(key,value) VALUES(?,?)",
                list(meta.items()),
            )
        return {
            "version": self.VERSION, "branch": branch,
            "node_count": len(nodes), "edge_count": len(edges),
            "repository_files": len(file_map["files"]),
            "repository_references": len(file_map["references"]),
            "data_files": len(data_map["files"]),
            "data_records": len(data_map["records"]),
            "data_edges": len(data_map["edges"]),
            "unresolved_data_references": len(data_map.get("unresolvedReferences", [])),
            "file_map_sha256": file_map_sha, "data_map_sha256": data_map_sha,
        }

    def summary(self) -> dict[str, Any]:
        nodes = self.db.execute(
            "SELECT node_type,COUNT(*) AS n FROM moc_system_graph_nodes GROUP BY node_type"
        ).fetchall()
        edges = self.db.execute(
            "SELECT relation,COUNT(*) AS n FROM moc_system_graph_edges GROUP BY relation"
        ).fetchall()
        meta = {row["key"]: row["value"] for row in self.db.execute(
            "SELECT key,value FROM moc_system_graph_meta"
        )}
        return {
            "version": self.VERSION,
            "node_count": self.db.execute("SELECT COUNT(*) FROM moc_system_graph_nodes").fetchone()[0],
            "edge_count": self.db.execute("SELECT COUNT(*) FROM moc_system_graph_edges").fetchone()[0],
            "nodes_by_type": {row["node_type"]: row["n"] for row in nodes},
            "edges_by_relation": {row["relation"]: row["n"] for row in edges},
            "metadata": meta,
            "policy": "separate_system_graph_read_only_for_literary_retrieval",
        }

    def export(self, destination: str | Path, kind: str = "all") -> dict[str, Any]:
        path = Path(destination)
        path.parent.mkdir(parents=True, exist_ok=True)
        if kind in {"all", "nodes"}:
            nodes = [dict(row) for row in self.db.execute(
                "SELECT * FROM moc_system_graph_nodes ORDER BY node_type,node_id"
            )]
            for row in nodes:
                row["properties"] = json.loads(row.pop("properties_json"))
            if kind == "nodes":
                payload = {"version": self.VERSION, "node_count": len(nodes), "nodes": nodes}
            else:
                edges = [dict(row) for row in self.db.execute(
                    "SELECT * FROM moc_system_graph_edges ORDER BY src_id,relation,dst_id"
                )]
                for row in edges:
                    row["properties"] = json.loads(row.pop("properties_json"))
                payload = {"version": self.VERSION, "nodes": nodes, "edges": edges}
        elif kind == "edges":
            edges = [dict(row) for row in self.db.execute(
                "SELECT * FROM moc_system_graph_edges ORDER BY src_id,relation,dst_id"
            )]
            for row in edges:
                row["properties"] = json.loads(row.pop("properties_json"))
            payload = {"version": self.VERSION, "edge_count": len(edges), "edges": edges}
        else:
            raise ValueError("kind must be all, nodes, or edges")
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return {"path": str(path), "kind": kind,
                "node_count": len(payload.get("nodes", [])) if kind != "edges" else None,
                "edge_count": len(payload.get("edges", [])) if kind != "nodes" else None}
