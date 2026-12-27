"""Tests for the offline interactive 3D System Graph exporter."""
import json
import re
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path

from moc.agent.system_graph_3d import _build_moc_intelligence_graph, export_system_graph_3d


class SystemGraph3DTests(unittest.TestCase):

    def test_intelligence_graph_uses_runtime_registry_and_skill_catalog_counts(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data" / "ai").mkdir(parents=True)
            (root / "js" / "ai" / "capabilities").mkdir(parents=True)
            security_root = root / "moc" / "agent" / "security_skills"
            for skill_id in (
                "detecting-indirect-prompt-injection", "securing-agent-tool-boundary",
                "protecting-secrets-and-sensitive-data", "hardening-ci-cd-supply-chain",
                "verifying-output-and-audit-integrity", "responding-to-security-incidents",
            ):
                (security_root / skill_id).mkdir(parents=True)
            catalog_ids = [
                "literary-knowledge", "literature", "poetics", "history",
                "literary-analysis", "khuc-tan-thuong", "goi-mo",
                "character-analysis", "comparison", "translation", "fortune",
            ]
            (root / "data" / "ai" / "capability-catalog.json").write_text(
                json.dumps({"currentNgocThanhCapabilities": [
                    {"id": item, "source": "catalog-source.js"} for item in catalog_ids
                ]}, ensure_ascii=False), encoding="utf-8")
            skills = [{
                "id": f"domain/skill-{index:02d}",
                "name": f"Skill {index:02d}",
                "domain": "engineering",
                "moc": {
                    "capabilityFamily": "engineering-quality",
                    "activationStatus": "native-implemented",
                    "nativeImplementation": True,
                    "nativeImplementationPath": f"js/ai/native-skills/skill-{index:02d}.js",
                },
            } for index in range(91)]
            (root / "data" / "ai" / "claude-skills-index.json").write_text(
                json.dumps({"skills": skills}, ensure_ascii=False), encoding="utf-8")
            runtime_ids = [
                "literature", "poetics", "analysis", "fortune", "knowledge", "history",
                "translation", "character", "comparison", "khuc-tan-thuong", "goi-mo",
                "programming", "math-simulator", "visualization",
            ]
            registry = "const moduleMap = Object.freeze({\n" + "".join(
                f"    '{item}': {item.title().replace('-', '')}Capability,\n"
                for item in runtime_ids
            ) + "});\n"
            (root / "js" / "ai" / "capabilities" / "index.js").write_text(
                registry, encoding="utf-8")
            graph = _build_moc_intelligence_graph(root)
            self.assertEqual(graph["status"], "complete")
            self.assertEqual(graph["counts"]["stages"], 6)
            self.assertEqual(graph["counts"]["capabilities"], 14)
            self.assertEqual(graph["counts"]["catalog_capabilities"], 11)
            self.assertEqual(graph["counts"]["skills"], 91)
            self.assertEqual(graph["counts"]["security_skills"], 6)
            self.assertEqual(graph["counts"]["total_skill_nodes"], 97)
            self.assertEqual(
                sum(node["type"] == "moc_orchestrator" for node in graph["nodes"]), 1)
            self.assertTrue(all(
                edge["src_id"] in {node["id"] for node in graph["nodes"]}
                and edge["dst_id"] in {node["id"] for node in graph["nodes"]}
                for edge in graph["edges"]
            ))

    def test_exports_self_contained_html_with_graph_data_and_controls(self):
        db = sqlite3.connect(":memory:")
        db.executescript("""
            CREATE TABLE moc_system_graph_nodes(
              node_id TEXT PRIMARY KEY,node_type TEXT,label TEXT,
              properties_json TEXT,source_sha256 TEXT);
            CREATE TABLE moc_system_graph_edges(
              edge_id INTEGER PRIMARY KEY,src_id TEXT,dst_id TEXT,relation TEXT,
              properties_json TEXT,source_key TEXT);
        """)
        db.execute("INSERT INTO moc_system_graph_nodes VALUES(?,?,?,?,?)",
                   ("system:jadeverse", "system", "JadeVerse", '{"scope":"local"}', "abc"))
        db.execute("INSERT INTO moc_system_graph_nodes VALUES(?,?,?,?,?)",
                   ("file:./moc/a.py", "file", "moc/a.py", "{}", "def"))
        db.execute("INSERT INTO moc_system_graph_edges VALUES(?,?,?,?,?,?)",
                   (1, "system:jadeverse", "file:./moc/a.py", "contains_file", "{}", "edge"))
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / "viewer.html"
            report = export_system_graph_3d(db, target)
            html = target.read_text(encoding="utf-8")
            self.assertEqual(report["node_count"], 2)
            self.assertEqual(report["edge_count"], 1)
            self.assertIn("MỘC · SYSTEM GRAPH 3D", html)
            self.assertIn("modeFiles", html)
            self.assertIn("modeMoc", html)
            self.assertIn("simPlay", html)
            self.assertIn("execution_order", html)
            self.assertIn("intelligence", html)
            self.assertIn("system:jadeverse", html)
            self.assertIn("contains_file", html)
            self.assertIn("pointerdown", html)
            self.assertIn("wheel", html)
            for control in ("zoomIn", "zoomOut", "neighbors", "toggleEdges",
                            "centerSelected", "clearSelection", "exportJson",
                            "exportPng", "relationFilter", "typeFilter", "reset"):
                with self.subTest(control=control):
                    self.assertIn('id="' + control + '"', html)
            self.assertIn("application/json;charset=utf-8", html)
            self.assertIn("image/png", html)
            self.assertNotIn("https://", html)
            if shutil.which("node"):
                scripts = re.findall(r"<script>(.*?)</script>", html, re.S)
                self.assertEqual(len(scripts), 1)
                script_path = Path(temp) / "viewer.js"
                script_path.write_text(scripts[0], encoding="utf-8")
                syntax_check = subprocess.run(
                    ["node", "--check", str(script_path)],
                    check=False, capture_output=True, text=True,
                )
                self.assertEqual(syntax_check.returncode, 0, syntax_check.stderr)
        db.close()


if __name__ == "__main__":
    unittest.main()
