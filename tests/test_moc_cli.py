"""Command-line contract tests for non-interactive Mộc audit commands."""

import json
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock
from types import SimpleNamespace

from moc.agent.local_agent import MocLocalAgent
from pathlib import Path


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


class MocAuditCliTests(unittest.TestCase):
    def _run_audit(self, flag: str):
        with tempfile.TemporaryDirectory(prefix="moc-audit-cli-") as directory:
            database = Path(directory) / "audit.sqlite3"
            result = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "moc.agent",
                    "--db",
                    str(database),
                    flag,
                ],
                cwd=REPOSITORY_ROOT,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("Mộc Local Agent — nhập câu hỏi", result.stdout)
        self.assertNotIn("Mộc đang đồng bộ toàn bộ tệp dữ liệu văn học", result.stdout)
        self.assertNotIn("Mộc đang đọc mã nguồn và tài liệu", result.stdout)
        return result, json.loads(result.stdout)

    def test_read_only_profiles_and_learning_catalogues_are_non_interactive(self):
        for flag in (
            "--body-profile",
            "--vietnamese-writing-lessons",
            "--cognitive-graph-summary",
        ):
            with self.subTest(flag=flag):
                result, report = self._run_audit(flag)
                if flag == "--vietnamese-writing-lessons":
                    if isinstance(report, dict):
                        self.assertEqual(report["version"], "moc.vietnamese-writing-lessons.v1")
                        self.assertEqual(report["count"], len(report["lessons"]))
                        self.assertEqual(report["policy"], "read_only_catalogue_no_auto_correction")
                        lessons = report["lessons"]
                    else:
                        lessons = report
                    self.assertIsInstance(lessons, list)
                    self.assertEqual(len(lessons), 8)
                else:
                    self.assertIsInstance(report, dict)
                self.assertNotIn("Mộc Local Agent — nhập câu hỏi", result.stdout)

    def test_one_shot_query_bootstraps_before_returning_an_answer(self):
        with tempfile.TemporaryDirectory(prefix="moc-once-bootstrap-") as directory:
            root = Path(directory)
            data_root = root / "empty-data"
            data_root.mkdir()
            database = root / "memory.sqlite3"
            missing_repository = root / "missing-repository"
            result = subprocess.run(
                [
                    sys.executable, "-m", "moc.agent",
                    "--db", str(database),
                    "--data-root", str(data_root),
                    "--repository-root", str(missing_repository),
                    "--once", "Xin chào",
                ],
                cwd=REPOSITORY_ROOT,
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Mộc đang đồng bộ toàn bộ tệp dữ liệu văn học", result.stdout)
        self.assertNotIn("Mộc Local Agent — nhập câu hỏi", result.stdout)
        self.assertTrue(
            any('"answer"' in line for line in result.stdout.splitlines()),
            result.stdout,
        )

    def test_cognitive_orchestrator_manifest_is_machine_readable(self):
        result, report = self._run_audit("--cognitive-orchestrator-manifest")
        self.assertEqual(report["version"], "moc.cognitive-orchestrator.v1")
        self.assertEqual(report["mode"], "single_deterministic_orchestrator")
        self.assertFalse(report["model_weights"])
        self.assertFalse(report["external_inference"])
        self.assertEqual(report["authority"]["literary_content_and_ranking"], "current_retrieval_adapter")
        self.assertIn("deduction_and_exact_calculation", report["components"])
        self.assertIn("retrieval_adapter_is_replaceable_and_not_a_core_boundary", report["invariants"])
        self.assertEqual(result.stderr, "")

    def test_graph_audit_is_machine_readable_and_non_interactive(self):
        result, report = self._run_audit("--graph-audit")
        self.assertTrue(report["ok"])
        self.assertEqual(report["violation_count"], 0)
        self.assertEqual(report["node_count"], 0)
        self.assertEqual(result.stderr, "")

    def test_graph_summary_is_machine_readable_and_non_interactive(self):
        result, report = self._run_audit("--graph-summary")
        self.assertEqual(report["version"], "moc.graph-summary.v1")
        self.assertEqual(report["node_count"], 0)
        self.assertEqual(report["edge_count"], 0)
        self.assertEqual(report["policy"], "read_only_summary_no_graph_mutation")
        self.assertEqual(result.stderr, "")

    def test_graph_rebuild_is_explicit_and_non_interactive(self):
        result, report = self._run_audit("--graph-rebuild")
        self.assertEqual(report, {"fts_records": 0, "relation_edges": 0})
        self.assertEqual(result.stderr, "")

    def test_graph_export_nodes_writes_utf8_machine_readable_file(self):
        with tempfile.TemporaryDirectory(prefix="moc-graph-export-") as directory:
            database = Path(directory) / "graph.sqlite3"
            destination = Path(directory) / "nested" / "nodes.json"
            result = subprocess.run(
                [sys.executable, "-m", "moc.agent", "--db", str(database),
                 "--graph-export-nodes", str(destination)],
                cwd=REPOSITORY_ROOT, capture_output=True, text=True, timeout=30, check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            report = json.loads(destination.read_text(encoding="utf-8"))
            self.assertEqual(report["version"], "moc.graph-nodes.v1")
            self.assertEqual(report["node_count"], 0)
            self.assertEqual(report["items"], [])

    def test_graph_export_edges_preserves_verification_field(self):
        with tempfile.TemporaryDirectory(prefix="moc-graph-export-") as directory:
            database = Path(directory) / "graph.sqlite3"
            destination = Path(directory) / "edges.json"
            result = subprocess.run(
                [sys.executable, "-m", "moc.agent", "--db", str(database),
                 "--graph-export-edges", str(destination)],
                cwd=REPOSITORY_ROOT, capture_output=True, text=True, timeout=30, check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            report = json.loads(destination.read_text(encoding="utf-8"))
            self.assertEqual(report["version"], "moc.graph-edges.v1")
            self.assertEqual(report["edge_count"], 0)
            self.assertEqual(report["items"], [])

    def test_feedback_audit_is_machine_readable_and_non_interactive(self):
        result, report = self._run_audit("--feedback-audit")
        self.assertTrue(report["ok"])
        self.assertEqual(report["audit_entries"], 0)
        self.assertEqual(report["record_targets"], 0)
        self.assertEqual(report["orphan_targets"], 0)
        self.assertEqual(result.stderr, "")



class MocFullStoreDeploymentTests(unittest.TestCase):
    def _agent(self, body_status="complete", internal_files=3, reflected_files=3):
        agent = MocLocalAgent.__new__(MocLocalAgent)
        agent.ingest_all = Mock(return_value={
            "files_found": 5, "files_read": 3,
            "empty_placeholders_skipped": 2, "records_read": 7,
        })
        reflection = {
            "status": "completed",
            "files_seen": reflected_files,
            "files_reflected": reflected_files,
            "all_files_accounted_for": True,
            "unreadable_files": 0,
        }
        body_report = {
            "status": body_status,
            "reflection": reflection,
            "body": {"graph_integrity": {"ok": True}},
        }
        agent.body = SimpleNamespace(
            repository_root=None,
            synchronize=Mock(return_value=body_report),
        )
        agent.store = SimpleNamespace(
            unified_retrieval=SimpleNamespace(include_datahub_metadata=True)
        )
        agent.stats = Mock(return_value={
            "knowledge_records": 7,
            "internal_files": internal_files,
            "conversation_turns": 0,
            "feedback_records": 0,
            "preferences": 0,
            "security_events": 0,
        })
        return agent

    def test_deploy_store_builds_one_verified_sqlite_snapshot(self):
        agent = self._agent()
        report = agent.deploy_store("data", ".")
        self.assertEqual(report["status"], "complete")
        self.assertTrue(report["verification"]["data_file_accounting_complete"])
        self.assertTrue(report["verification"]["repository_reflection_complete"])
        self.assertTrue(report["verification"]["repository_index_count_matches_reflection"])
        self.assertTrue(report["verification"]["system_graph_integrity_ok"])
        self.assertTrue(report["verification"]["datahub_mandatory_on"])
        self.assertTrue(report["verification"]["literary_and_internal_lanes_separate"])
        self.assertFalse(report["verification"]["store_v1_2_ranking_modified"])
        agent.ingest_all.assert_called_once_with("data")
        agent.body.synchronize.assert_called_once_with()

    def test_deploy_store_fails_closed_on_incomplete_repository_index(self):
        agent = self._agent(internal_files=2, reflected_files=3)
        report = agent.deploy_store("data", ".")
        self.assertEqual(report["status"], "incomplete")
        self.assertFalse(report["verification"]["repository_index_count_matches_reflection"])

    def test_deploy_store_fails_closed_when_body_sync_is_incomplete(self):
        agent = self._agent(body_status="incomplete")
        report = agent.deploy_store("data", ".")
        self.assertEqual(report["status"], "incomplete")


if __name__ == "__main__":
    unittest.main()
