"""Repository-wide deterministic system graph for Mộc.

This graph is deliberately separate from Store v1.2's literary retrieval graph.
It indexes repository files, subsystem branches, declared capabilities, data
records, and the static references already described by the committed maps.
It never executes repository content or promotes unresolved references.
"""
from __future__ import annotations

import hashlib
import heapq
import json
import os
import re
import sqlite3
import subprocess
import unicodedata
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

        gitlinks: list[tuple[str, str]] = []
        try:
            staged = subprocess.run(
                ["git", "-C", str(root), "ls-files", "--stage", "-z"],
                capture_output=True, timeout=20, check=False,
            )
            if staged.returncode == 0:
                for entry in staged.stdout.split(b"\0"):
                    if not entry or b"\t" not in entry:
                        continue
                    metadata, raw_path = entry.split(b"\t", 1)
                    fields = metadata.split()
                    if len(fields) >= 3 and fields[0] == b"160000":
                        gitlinks.append((
                            raw_path.decode("utf-8", errors="surrogateescape").replace("\\", "/"),
                            fields[1].decode("ascii", errors="ignore"),
                        ))
        except (OSError, subprocess.SubprocessError):
            gitlinks = []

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

        for path, commit_sha in gitlinks:
            sid = "submodule:./" + path
            node(sid, "submodule", path, {
                "path": path, "git_mode": "160000",
                "commit_sha": commit_sha, "contents_indexed": False,
                "source": "git_index",
            }, commit_sha)
            edge("system:jadeverse", sid, "contains_submodule")
            edge("git-branch:" + branch, sid, "contains_submodule")
            parent = path.rsplit("/", 1)[0] if "/" in path else ""
            if parent:
                edge("dir:./" + parent, sid, "contains_submodule")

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


        # Runtime entrypoints anchor navigation in real repository files.
        # They are map nodes only; the graph never executes indexed source.
        runtime_specs = [
            ("agent:local-runtime", "Mộc Python Local Runtime", "moc/agent/local_agent.py", "python"),
        ]
        browser_entry = str(
            (file_map.get("mocSystem") or {}).get("singleOrchestrator")
            or "./js/ai/moc-master.js"
        ).replace("\\", "/")
        browser_entry = browser_entry.removeprefix("./").lstrip("/")
        runtime_specs.append((
            "agent:browser-runtime", "Mộc Browser Runtime", browser_entry, "browser"
        ))
        entrypoint_count = 0
        for runtime_id, label, path, runtime in runtime_specs:
            file_id = "file:./" + path
            if file_id not in nodes:
                continue
            node(runtime_id, "runtime_entrypoint", label, {
                "runtime": runtime, "entry_file": path,
                "source": "repository-file-map",
            })
            edge(runtime_id, file_id, "starts_at", {
                "entry_file": path, "runtime": runtime,
            })
            entrypoint_count += 1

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
                "runtime_entrypoint_count": str(entrypoint_count),
                "submodule_count": str(len(gitlinks)),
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
            "runtime_entrypoints": entrypoint_count,
            "submodules": len(gitlinks),
            "data_edges": len(data_map["edges"]),
            "unresolved_data_references": len(data_map.get("unresolvedReferences", [])),
            "file_map_sha256": file_map_sha, "data_map_sha256": data_map_sha,
        }


    @staticmethod
    def _search_tokens(value: str) -> set[str]:
        text = str(value or "").casefold().replace("đ", "d")
        text = unicodedata.normalize("NFD", text)
        text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
        return set(re.findall(r"[a-z0-9]{2,}", text))

    def ensure_current(self, repository_root: str | Path = ".") -> dict[str, Any]:
        """Rebuild the body topology only when its canonical source maps changed."""
        root = Path(repository_root).expanduser().resolve()
        file_map_path = root / self.FILE_MAP
        data_map_path = root / self.DATA_MAP
        catalog_path = root / self.CAPABILITY_CATALOG
        missing = [
            str(path.relative_to(root))
            for path in (file_map_path, data_map_path) if not path.is_file()
        ]
        if missing:
            return {"status": "missing_sources", "missing_sources": missing}
        current = {
            "file_map_sha256": hashlib.sha256(file_map_path.read_bytes()).hexdigest(),
            "data_map_sha256": hashlib.sha256(data_map_path.read_bytes()).hexdigest(),
            "capability_catalog_sha256": (
                hashlib.sha256(catalog_path.read_bytes()).hexdigest()
                if catalog_path.is_file() else ""
            ),
        }
        metadata = {
            row["key"]: row["value"]
            for row in self.db.execute("SELECT key,value FROM moc_system_graph_meta")
        }
        node_count = self.db.execute(
            "SELECT COUNT(*) FROM moc_system_graph_nodes"
        ).fetchone()[0]
        if node_count and all(metadata.get(key, "") == value for key, value in current.items()):
            return {"status": "current", "node_count": node_count}
        report = self.rebuild(root)
        return {"status": "rebuilt", **report}

    def body_inventory(self) -> dict[str, Any]:
        """Summarize every mapped repository file by its declared Mộc footprint."""
        roles: Counter[str] = Counter()
        categories: Counter[str] = Counter()
        runtimes: Counter[str] = Counter()
        missing_role = 0
        rows = self.db.execute(
            "SELECT properties_json FROM moc_system_graph_nodes WHERE node_type='file'"
        ).fetchall()
        submodule_count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_system_graph_nodes WHERE node_type='submodule'"
        ).fetchone()[0])
        for row in rows:
            properties = json.loads(row["properties_json"] or "{}")
            footprint = properties.get("mocFootprint")
            footprint = footprint if isinstance(footprint, dict) else {}
            role = str(footprint.get("role") or "").strip()
            category = str(properties.get("category") or "unknown")
            runtime = str(footprint.get("runtime") or "unspecified")
            if role:
                roles[role] += 1
            else:
                missing_role += 1
            categories[category] += 1
            runtimes[runtime] += 1
        return {
            "tracked_files": len(rows),
            "submodules": submodule_count,
            "tracked_components": len(rows) + submodule_count,
            "files_without_declared_role": missing_role,
            "files_by_role": dict(sorted(roles.items())),
            "files_by_category": dict(sorted(categories.items())),
            "files_by_runtime": dict(sorted(runtimes.items())),
            "unresolved_reference_nodes": self.db.execute(
                "SELECT COUNT(*) FROM moc_system_graph_nodes WHERE node_type='unresolved_reference'"
            ).fetchone()[0],
        }

    def search_components(self, query: str, limit: int = 8) -> dict[str, Any]:
        """Find repository components by path, label and declared structural role."""
        clean = str(query or "").strip()
        query_tokens = self._search_tokens(clean)
        if not query_tokens:
            return {"status": "empty_query", "matches": []}
        safe_limit = max(1, min(int(limit), 30))
        rows = self.db.execute(
            """SELECT node_id,node_type,label,properties_json
               FROM moc_system_graph_nodes
               WHERE node_type IN ('file','data_file','data_record','capability')
               ORDER BY node_type,node_id"""
        ).fetchall()
        matches = []
        for row in rows:
            properties = json.loads(row["properties_json"] or "{}")
            footprint = properties.get("mocFootprint")
            footprint = footprint if isinstance(footprint, dict) else {}
            searchable = " ".join(str(value) for value in (
                row["node_id"], row["label"], properties.get("path", ""),
                properties.get("category", ""), properties.get("format", ""),
                footprint.get("role", ""), footprint.get("relation", ""),
                footprint.get("runtime", ""),
            ))
            candidate_tokens = self._search_tokens(searchable)
            overlap = query_tokens & candidate_tokens
            if not overlap:
                continue
            coverage = len(overlap) / len(query_tokens)
            label_text = str(row["label"] or "").casefold().replace("\\", "/")
            query_text = clean.casefold().replace("\\", "/")
            phrase_bonus = 1.0 if query_text and query_text in label_text else 0.0
            score = coverage + phrase_bonus + (0.15 if row["node_type"] == "file" else 0.0)
            matches.append({
                "node_id": row["node_id"], "node_type": row["node_type"],
                "label": row["label"], "path": properties.get("path"),
                "role": footprint.get("role"), "category": properties.get("category"),
                "score": round(score, 6), "matched_terms": sorted(overlap),
            })
        matches.sort(key=lambda item: (-item["score"], item["node_type"], item["node_id"]))
        return {"status": "matched" if matches else "no_match",
                "query": clean, "matches": matches[:safe_limit]}

    def find_path(
        self, source_id: str, target_id: str, *, max_hops: int = 8,
    ) -> dict[str, Any]:
        """Find a bounded, provenance-carrying route through declared dependencies."""
        source = str(source_id or "").strip()
        target = str(target_id or "").strip()
        safe_hops = max(0, min(int(max_hops), 32))
        selected = self.db.execute(
            """SELECT node_id,node_type,label FROM moc_system_graph_nodes
               WHERE node_id IN (?,?)""", (source, target)
        ).fetchall()
        selected_by_id = {row["node_id"]: row for row in selected}
        missing = [node_id for node_id in (source, target) if node_id not in selected_by_id]
        if missing:
            return {"status": "missing_node", "missing_node_ids": missing,
                    "source_id": source, "target_id": target}
        if source == target:
            node = selected_by_id[source]
            return {"status": "found", "source_id": source, "target_id": target,
                    "hop_count": 0, "cost": 0.0,
                    "nodes": [{"id": source, "type": node["node_type"], "label": node["label"]}],
                    "steps": [], "route_semantics": "repository_structure_not_execution_trace",
                    "execution_claim": False}

        costs = {
            "starts_at": 0.2,
            "static_reference": 1.0,
            "data_relation": 1.2,
            "implemented_by": 1.3,
            "stored_in": 1.4,
        }
        reversible = {"static_reference", "data_relation", "implemented_by", "stored_in"}
        adjacency: dict[str, list[tuple[str, str, float, dict[str, Any], bool]]] = {}
        edges = self.db.execute(
            """SELECT src_id,dst_id,relation,properties_json
               FROM moc_system_graph_edges ORDER BY src_id,relation,dst_id"""
        ).fetchall()
        for edge in edges:
            relation = str(edge["relation"])
            if relation not in costs:
                continue
            properties = json.loads(edge["properties_json"] or "{}")
            weight = costs[relation]
            adjacency.setdefault(edge["src_id"], []).append(
                (edge["dst_id"], relation, weight, properties, False)
            )
            if relation in reversible:
                adjacency.setdefault(edge["dst_id"], []).append(
                    (edge["src_id"], relation, weight * 1.15, properties, True)
                )

        queue: list[tuple[float, int, str]] = [(0.0, 0, source)]
        best: dict[str, tuple[float, int]] = {source: (0.0, 0)}
        previous: dict[str, tuple[str, dict[str, Any]]] = {}
        while queue:
            cost, hops, current = heapq.heappop(queue)
            if (cost, hops) != best.get(current):
                continue
            if current == target:
                break
            if hops >= safe_hops:
                continue
            for next_id, relation, weight, properties, reverse in adjacency.get(current, []):
                candidate = (cost + weight, hops + 1)
                if candidate < best.get(next_id, (float("inf"), 10**9)):
                    best[next_id] = candidate
                    previous[next_id] = (current, {
                        "relation": relation, "direction": "reverse" if reverse else "forward",
                        "weight": weight, "provenance": properties,
                    })
                    heapq.heappush(queue, (candidate[0], candidate[1], next_id))

        if target not in best:
            return {
                "status": "unreachable", "source_id": source, "target_id": target,
                "max_hops": safe_hops,
                "reason": "No route exists within the accepted repository dependency relations and hop bound.",
                "route_semantics": "repository_structure_not_execution_trace",
            }

        reverse_nodes = [target]
        reverse_steps = []
        cursor = target
        while cursor != source:
            parent, step = previous[cursor]
            reverse_steps.append({"from": parent, "to": cursor, **step})
            reverse_nodes.append(parent)
            cursor = parent
        path_ids = list(reversed(reverse_nodes))
        steps = list(reversed(reverse_steps))
        placeholders = ",".join("?" for _ in path_ids)
        node_rows = self.db.execute(
            f"""SELECT node_id,node_type,label FROM moc_system_graph_nodes
                WHERE node_id IN ({placeholders})""", path_ids
        ).fetchall()
        node_by_id = {row["node_id"]: row for row in node_rows}
        return {
            "status": "found", "source_id": source, "target_id": target,
            "hop_count": len(steps), "cost": round(best[target][0], 6),
            "nodes": [{"id": node_id, "type": node_by_id[node_id]["node_type"],
                       "label": node_by_id[node_id]["label"]} for node_id in path_ids],
            "steps": steps,
            "route_semantics": "repository_structure_not_execution_trace",
            "execution_claim": False,
        }

    def plan_route(
        self, query: str, *, start_id: str = "agent:local-runtime",
        target_id: str | None = None, max_hops: int = 8,
        limit: int = 8,
    ) -> dict[str, Any]:
        """Resolve a task to repository nodes, then rank routes that actually exist."""
        if target_id:
            candidates = [{
                "node_id": str(target_id), "node_type": "explicit_target",
                "label": str(target_id), "score": 1.0,
            }]
            search = {"status": "explicit_target", "matches": candidates}
        else:
            search = self.search_components(query, limit=limit)
            candidates = search["matches"]
        if search["status"] in {"empty_query", "no_match"}:
            return {
                "status": search["status"], "query": str(query or ""),
                "start_id": start_id, "matched_components": [],
                "routes": [], "unreachable_components": [],
            }
        routes = []
        unreachable = []
        for candidate in candidates:
            route = self.find_path(start_id, candidate["node_id"], max_hops=max_hops)
            item = {"component": candidate, "route": route}
            if route["status"] == "found":
                routes.append(item)
            else:
                unreachable.append(item)
        routes.sort(key=lambda item: (
            item["route"]["cost"], -item["component"].get("score", 0),
            item["component"]["node_id"],
        ))
        return {
            "status": "routes_found" if routes else "no_route_found",
            "query": str(query or ""), "start_id": start_id,
            "matched_components": candidates,
            "routes": routes,
            "unreachable_components": unreachable,
            "route_policy": {
                "only_declared_repository_relations": True,
                "unresolved_references_used": False,
                "unverified_edges_promoted": False,
                "repository_structure_is_not_execution_trace": True,
            },
        }


    def audit_repository_coverage(self, repository_root: str | Path = ".") -> dict[str, Any]:
        """Compare the canonical file map with Git's tracked set and on-disk bytes."""
        root = Path(repository_root).expanduser().resolve()
        map_path = root / self.FILE_MAP
        if not map_path.is_file():
            return {"status": "missing_source_map", "missing_sources": [str(self.FILE_MAP)]}
        try:
            file_map, map_sha = self._read_json(map_path)
        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
            return {"status": "invalid_source_map", "error": type(exc).__name__}

        manifest_paths: dict[str, dict[str, Any]] = {}
        unsafe_paths: list[str] = []
        missing_on_disk: list[str] = []
        hash_mismatches: list[dict[str, str]] = []
        verified_hashes = 0
        for item in file_map.get("files", []):
            raw_path = str(item.get("path") or "").replace("\\", "/")
            path = raw_path.removeprefix("./").lstrip("/")
            parts = path.split("/")
            if not path or path.startswith("/") or any(part in {"", ".", ".."} for part in parts):
                unsafe_paths.append(raw_path)
                continue
            manifest_paths[path] = item
            absolute = root.joinpath(*parts)
            if not absolute.is_file():
                missing_on_disk.append(path)
                continue
            expected = str(item.get("sha256") or "").lower()
            if re.fullmatch(r"[0-9a-f]{64}", expected):
                try:
                    raw_bytes = (
                        os.readlink(absolute).encode("utf-8")
                        if absolute.is_symlink() else absolute.read_bytes()
                    )
                    actual = hashlib.sha256(raw_bytes).hexdigest()
                except OSError:
                    missing_on_disk.append(path)
                    continue
                if actual != expected:
                    hash_mismatches.append({
                        "path": path, "expected_sha256": expected,
                        "actual_sha256": actual,
                    })
                else:
                    verified_hashes += 1

        git_available = False
        actual_tracked: set[str] = set()
        git_error = ""
        try:
            completed = subprocess.run(
                ["git", "-C", str(root), "ls-files", "--stage", "-z"],
                capture_output=True, timeout=20, check=False,
            )
            if completed.returncode == 0:
                git_available = True
                gitlinks: set[str] = set()
                for entry in completed.stdout.split(b"\0"):
                    if not entry or b"\t" not in entry:
                        continue
                    metadata, raw_path = entry.split(b"\t", 1)
                    fields = metadata.split()
                    if len(fields) < 3:
                        continue
                    path_value = raw_path.decode("utf-8", errors="surrogateescape").replace("\\", "/")
                    if fields[0] == b"160000":
                        gitlinks.add(path_value)
                    else:
                        actual_tracked.add(path_value)
            else:
                git_error = completed.stderr.decode("utf-8", errors="replace")[:300]
        except (OSError, subprocess.SubprocessError) as exc:
            git_error = type(exc).__name__

        manifest_set = set(manifest_paths)
        missing_manifest_entries = sorted(actual_tracked - manifest_set) if git_available else []
        extra_manifest_entries = sorted(manifest_set - actual_tracked) if git_available else []
        complete = (
            not unsafe_paths and not missing_on_disk and not hash_mismatches
            and (not git_available or (
                not missing_manifest_entries and not extra_manifest_entries
            ))
        )
        return {
            "status": "complete" if complete and git_available else (
                "manifest_only" if complete else "incomplete"
            ),
            "repository_root": str(root),
            "file_map_sha256": map_sha,
            "manifest_file_count": len(manifest_paths),
            "git_available": git_available,
            "actual_tracked_file_count": len(actual_tracked) if git_available else None,
            "gitlink_count": len(gitlinks) if git_available else None,
            "gitlink_paths": sorted(gitlinks) if git_available else [],
            "missing_manifest_entries": missing_manifest_entries[:200],
            "extra_manifest_entries": extra_manifest_entries[:200],
            "missing_on_disk": sorted(set(missing_on_disk))[:200],
            "hash_mismatches": hash_mismatches[:200],
            "unsafe_paths": sorted(set(unsafe_paths))[:200],
            "verified_hash_count": verified_hashes,
            "coverage_ratio": (
                round((len(actual_tracked) - len(missing_manifest_entries)) /
                      max(1, len(actual_tracked)), 6)
                if git_available else None
            ),
            "git_error": git_error or None,
            "policy": "read_only_manifest_git_and_content_audit",
        }

    def integrity_report(self) -> dict[str, Any]:
        """Check graph endpoints and required root/runtime anchors."""
        dangling = self.db.execute(
            """SELECT e.src_id,e.dst_id,e.relation
               FROM moc_system_graph_edges e
               LEFT JOIN moc_system_graph_nodes s ON s.node_id=e.src_id
               LEFT JOIN moc_system_graph_nodes d ON d.node_id=e.dst_id
               WHERE s.node_id IS NULL OR d.node_id IS NULL
               ORDER BY e.src_id,e.relation,e.dst_id"""
        ).fetchall()
        node_count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_system_graph_nodes"
        ).fetchone()[0])
        edge_count = int(self.db.execute(
            "SELECT COUNT(*) FROM moc_system_graph_edges"
        ).fetchone()[0])
        roots = {
            row["node_id"] for row in self.db.execute(
                "SELECT node_id FROM moc_system_graph_nodes WHERE node_id IN "
                "('system:jadeverse','agent:local-runtime')"
            )
        }
        required = {"system:jadeverse", "agent:local-runtime"}
        missing_anchors = sorted(required - roots)
        ok = node_count > 0 and not dangling and not missing_anchors
        return {
            "status": "complete" if ok else "incomplete",
            "ok": ok,
            "node_count": node_count,
            "edge_count": edge_count,
            "dangling_edge_count": len(dangling),
            "dangling_edges": [dict(row) for row in dangling[:100]],
            "missing_required_anchors": missing_anchors,
            "policy": "read_only_graph_integrity_check",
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
            "body_inventory": self.body_inventory(),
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
