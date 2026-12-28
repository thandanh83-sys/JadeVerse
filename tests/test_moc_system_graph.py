"""Tests for Mộc's separate repository-wide System Graph."""
import hashlib
import json
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path

from moc.agent.system_graph import MocSystemGraph


class MocSystemGraphTests(unittest.TestCase):
    def _fixture(self, root: Path):
        (root / "docs").mkdir()
        (root / "data" / "manifests").mkdir(parents=True)
        (root / "data" / "ai").mkdir(parents=True)
        file_map = {
            "files": [
                {"id": "file:./moc/agent/local_agent.py", "path": "./moc/agent/local_agent.py",
                 "category": "application-code", "format": "py",
                 "mocFootprint": {"role": "central-intelligence", "runtime": "local"}},
                {"id": "file:./data/van/works.json", "path": "./data/van/works.json",
                 "category": "data", "format": "json",
                 "mocFootprint": {"role": "knowledge-substrate", "runtime": "data"}},
            ],
            "directories": [{"id": "dir:./moc/agent", "path": "./moc/agent/"},
                            {"id": "dir:./data/van", "path": "./data/van/"}],
            "references": [{"from": "file:./moc/agent/local_agent.py",
                            "to": "file:./data/van/works.json",
                            "relation": "path-reference", "specifier": "data/van/works.json"}],
            "unresolvedReferences": [{"source": "./moc/agent/local_agent.py",
                                      "specifier": "missing.py"}],
        }
        data_map = {
            "files": [{"id": "file:./data/van/works.json",
                       "path": "./data/van/works.json", "category": "work-catalog",
                       "recordCount": 1, "sha256": "abc"}],
            "directories": [{"id": "dir:./data", "path": "./data/"}],
            "records": [{"id": "record:work:one", "recordType": "work",
                         "recordId": "one", "label": "Tác phẩm Một",
                         "sourceFile": "file:./data/van/works.json",
                         "fields": ["id", "title"]}],
            "edges": [],
            "unresolvedReferences": [{"type": "blocked-work-reference",
                                      "record": "record:work:one",
                                      "issues": ["needs-review"]}],
        }
        (root / "docs" / "repository-file-map.json").write_text(
            json.dumps(file_map, ensure_ascii=False), encoding="utf-8")
        (root / "data" / "manifests" / "system-map.json").write_text(
            json.dumps(data_map, ensure_ascii=False), encoding="utf-8")
        (root / "data" / "ai" / "capability-catalog.json").write_text(
            json.dumps({"currentNgocThanhCapabilities": [
                {"id": "text-retrieval", "name": "Text Retrieval"}]}),
            encoding="utf-8")

    def test_rebuild_imports_files_capabilities_records_and_unresolved_nodes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            db = sqlite3.connect(":memory:")
            graph = MocSystemGraph(db)
            report = graph.rebuild(root)
            self.assertEqual(report["repository_files"], 2)
            self.assertEqual(report["repository_references"], 1)
            self.assertEqual(report["data_records"], 1)
            self.assertEqual(report["runtime_entrypoints"], 1)
            summary = graph.summary()
            self.assertGreaterEqual(summary["nodes_by_type"]["file"], 2)
            self.assertEqual(summary["nodes_by_type"]["data_record"], 1)
            self.assertGreaterEqual(summary["nodes_by_type"]["unresolved_reference"], 2)
            self.assertGreaterEqual(summary["nodes_by_type"]["capability"], 2)
            self.assertEqual(summary["policy"],
                             "separate_system_graph_read_only_for_literary_retrieval")
            self.assertEqual(summary["body_inventory"]["tracked_files"], 2)

    def test_route_finder_uses_real_entrypoint_and_declared_dependency_edges(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            db = sqlite3.connect(":memory:")
            graph = MocSystemGraph(db)
            graph.rebuild(root)
            route = graph.find_path(
                "agent:local-runtime", "file:./data/van/works.json", max_hops=4
            )
            self.assertEqual(route["status"], "found", route)
            self.assertEqual(route["hop_count"], 2)
            self.assertEqual(route["nodes"][0]["id"], "agent:local-runtime")
            self.assertTrue(any(
                step["relation"] == "static_reference" for step in route["steps"]
            ))
            self.assertFalse(route["execution_claim"])
            db.close()

    def test_query_route_planner_returns_only_existing_component_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            db = sqlite3.connect(":memory:")
            graph = MocSystemGraph(db)
            graph.rebuild(root)
            result = graph.plan_route(
                "works.json", start_id="agent:local-runtime", max_hops=4
            )
            self.assertEqual(result["status"], "routes_found", result)
            self.assertEqual(
                result["routes"][0]["route"]["target_id"],
                "file:./data/van/works.json",
            )
            self.assertTrue(result["route_policy"]["only_declared_repository_relations"])
            missing = graph.plan_route("qzxv739204", start_id="agent:local-runtime")
            self.assertEqual(missing["status"], "no_match")
            db.close()

    def test_repository_coverage_audit_checks_bytes_and_manifest_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            source_a = root / "moc/agent/local_agent.py"
            source_b = root / "data/van/works.json"
            source_a.parent.mkdir(parents=True, exist_ok=True)
            source_b.parent.mkdir(parents=True, exist_ok=True)
            source_a.write_text("agent source", encoding="utf-8")
            source_b.write_text('{"works":[]}', encoding="utf-8")
            file_map_path = root / "docs/repository-file-map.json"
            file_map = json.loads(file_map_path.read_text(encoding="utf-8"))
            file_map["files"][0]["sha256"] = hashlib.sha256(source_a.read_bytes()).hexdigest()
            file_map["files"][1]["sha256"] = hashlib.sha256(source_b.read_bytes()).hexdigest()
            file_map_path.write_text(json.dumps(file_map, ensure_ascii=False), encoding="utf-8")
            graph = MocSystemGraph(sqlite3.connect(":memory:"))
            graph.rebuild(root)
            audit = graph.audit_repository_coverage(root)
            self.assertEqual(audit["status"], "manifest_only", audit)
            self.assertEqual(audit["missing_on_disk"], [])
            self.assertEqual(audit["hash_mismatches"], [])
            source_a.write_text("changed bytes", encoding="utf-8")
            changed = graph.audit_repository_coverage(root)
            self.assertEqual(changed["status"], "incomplete", changed)
            self.assertEqual(changed["hash_mismatches"][0]["path"], "moc/agent/local_agent.py")

    def test_repository_coverage_audit_compares_exact_git_tracked_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            source_a = root / "moc/agent/local_agent.py"
            source_b = root / "data/van/works.json"
            source_a.parent.mkdir(parents=True, exist_ok=True)
            source_b.parent.mkdir(parents=True, exist_ok=True)
            source_a.write_text("agent source", encoding="utf-8")
            source_b.write_text('{"works":[]}', encoding="utf-8")
            file_map_path = root / "docs/repository-file-map.json"
            file_map = json.loads(file_map_path.read_text(encoding="utf-8"))
            file_map["files"][0]["sha256"] = hashlib.sha256(source_a.read_bytes()).hexdigest()
            file_map["files"][1]["sha256"] = hashlib.sha256(source_b.read_bytes()).hexdigest()
            file_map_path.write_text(json.dumps(file_map, ensure_ascii=False), encoding="utf-8")
            subprocess.run(["git", "init", str(root)], check=True, capture_output=True)
            subprocess.run([
                "git", "-C", str(root), "add",
                "moc/agent/local_agent.py", "data/van/works.json",
            ], check=True, capture_output=True)
            graph = MocSystemGraph(sqlite3.connect(":memory:"))
            graph.rebuild(root)
            audit = graph.audit_repository_coverage(root)
            self.assertEqual(audit["status"], "complete", audit)
            self.assertEqual(audit["actual_tracked_file_count"], 2)
            self.assertEqual(audit["missing_manifest_entries"], [])
            self.assertEqual(audit["extra_manifest_entries"], [])
            self.assertEqual(audit["coverage_ratio"], 1.0)

    def test_gitlinks_are_modeled_as_submodules_not_missing_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            source_a = root / "moc/agent/local_agent.py"
            source_b = root / "data/van/works.json"
            source_a.parent.mkdir(parents=True, exist_ok=True)
            source_b.parent.mkdir(parents=True, exist_ok=True)
            source_a.write_text("agent source", encoding="utf-8")
            source_b.write_text('{"works":[]}', encoding="utf-8")
            subprocess.run(["git", "init", str(root)], check=True, capture_output=True)
            subprocess.run([
                "git", "-C", str(root), "add",
                "moc/agent/local_agent.py", "data/van/works.json",
            ], check=True, capture_output=True)
            gitlink_sha = "a" * 40
            subprocess.run([
                "git", "-C", str(root), "update-index", "--add", "--cacheinfo",
                "160000", gitlink_sha, "third_party/claude-skills",
            ], check=True, capture_output=True)
            graph = MocSystemGraph(sqlite3.connect(":memory:"))
            report = graph.rebuild(root)
            self.assertEqual(report["submodules"], 1)
            node = graph.db.execute(
                "SELECT properties_json FROM moc_system_graph_nodes "
                "WHERE node_id='submodule:./third_party/claude-skills'"
            ).fetchone()
            self.assertIsNotNone(node)
            properties = json.loads(node["properties_json"])
            self.assertEqual(properties["commit_sha"], gitlink_sha)
            self.assertFalse(properties["contents_indexed"])
            audit = graph.audit_repository_coverage(root)
            self.assertEqual(audit["status"], "complete", audit)
            self.assertEqual(audit["gitlink_paths"], ["third_party/claude-skills"])

    def test_integrity_report_requires_runtime_anchors_and_no_dangling_edges(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            db = sqlite3.connect(":memory:")
            graph = MocSystemGraph(db)
            graph.rebuild(root)
            report = graph.integrity_report()
            self.assertTrue(report["ok"], report)
            self.assertEqual(report["dangling_edge_count"], 0)
            db.close()

    def test_export_is_utf8_json_and_keeps_edge_provenance(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self._fixture(root)
            db = sqlite3.connect(":memory:")
            graph = MocSystemGraph(db)
            graph.rebuild(root)
            target = root / "graph.json"
            graph.export(target, "all")
            payload = json.loads(target.read_text(encoding="utf-8"))
            self.assertTrue(any(n["label"] == "Tác phẩm Một" for n in payload["nodes"]))
            self.assertTrue(any(e["relation"] == "static_reference" for e in payload["edges"]))
            self.assertTrue(any(n["node_type"] == "unresolved_reference" for n in payload["nodes"]))


if __name__ == "__main__":
    unittest.main()
