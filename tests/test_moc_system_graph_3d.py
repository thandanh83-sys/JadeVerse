"""Tests for the offline interactive 3D System Graph exporter."""
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from moc.agent.system_graph_3d import export_system_graph_3d


class SystemGraph3DTests(unittest.TestCase):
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
        db.close()


if __name__ == "__main__":
    unittest.main()
