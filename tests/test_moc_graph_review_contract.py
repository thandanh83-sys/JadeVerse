import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from tools.validate_moc_graph_review import validate_graph_review_ledger


class MocGraphReviewContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "data").mkdir()
        self.source_path = self.root / "data" / "work.json"
        self.excerpt = "Tác phẩm được nguồn xác nhận."
        self.source_path.write_text(
            json.dumps({"id": "work-a", "author": "Tác giả A", "note": self.excerpt}, ensure_ascii=False),
            encoding="utf-8",
        )
        self.queue = {
            "version": "moc.graph-unverified-review.v1",
            "review_queue_count": 2,
            "policy": "read_only_export_no_automatic_verification",
            "items": [self.queue_item("edge-1"), self.queue_item("edge-2")],
        }

    def tearDown(self):
        self.temp.cleanup()

    @staticmethod
    def queue_item(edge_id):
        return {
            "edge_id": edge_id,
            "source": {
                "node_type": "author", "node_id": "author-a",
                "repository_path": None, "source_id": None,
            },
            "relationship": "author_of",
            "target": {
                "node_type": "record", "node_id": "work-a",
                "repository_path": "data/work.json", "source_id": "work-a",
            },
            "verification": {"status": "unverified", "decision": None},
        }

    def review_row(self, edge_id="edge-1"):
        return {
            "review_schema": "moc.graph-review.v1",
            "edge_id": edge_id,
            "source_node_id": "author-a",
            "relationship": "author_of",
            "target_node_id": "work-a",
            "decision": "verified",
            "reviewer": "reviewer-42",
            "reviewed_at": "2026-12-26T10:00:00+07:00",
            "source_refs": [{
                "path": "data/work.json",
                "record_id": "work-a",
                "field_or_span": "note",
                "excerpt": self.excerpt,
                "excerpt_sha256": hashlib.sha256(self.excerpt.encode("utf-8")).hexdigest(),
            }],
            "rationale": "Nguồn gắn tác giả A trực tiếp với bản ghi work-a.",
            "conflict_status": "none",
        }

    def test_valid_partial_review_is_accepted_without_graph_promotion(self):
        before = json.dumps(self.queue, ensure_ascii=False, sort_keys=True)
        report = validate_graph_review_ledger(self.queue, [self.review_row()], self.root)
        after = json.dumps(self.queue, ensure_ascii=False, sort_keys=True)
        self.assertTrue(report["ok"], report["errors"])
        self.assertEqual(report["reviewed_edge_count"], 1)
        self.assertEqual(report["missing_edge_count"], 1)
        self.assertEqual(before, after, "review ledger validation must not mutate Graph queue state")
        self.assertEqual(report["policy"], "read_only_validate_never_promote")

    def test_require_complete_rejects_missing_edge_decisions(self):
        report = validate_graph_review_ledger(
            self.queue, [self.review_row()], self.root, require_complete=True
        )
        self.assertFalse(report["ok"])
        self.assertIn("incomplete_review_coverage", {item["code"] for item in report["errors"]})

    def test_edge_endpoint_or_relationship_mismatch_is_rejected(self):
        row = self.review_row()
        row["target_node_id"] = "wrong-work"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("edge_identity_mismatch", {item["code"] for item in report["errors"]})

    def test_reviewer_and_zoned_timestamp_are_required(self):
        row = self.review_row()
        row["reviewer"] = " "
        row["reviewed_at"] = "2026-12-26T10:00:00"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        codes = {item["code"] for item in report["errors"]}
        self.assertIn("missing_reviewer", codes)
        self.assertIn("review_timestamp_missing_timezone", codes)

    def test_source_excerpt_hash_must_match_exact_text(self):
        row = self.review_row()
        row["source_refs"][0]["excerpt_sha256"] = "0" * 64
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_excerpt_hash_mismatch", {item["code"] for item in report["errors"]})

    def test_excerpt_must_exist_in_the_cited_source_file(self):
        row = self.review_row()
        row["source_refs"][0]["excerpt"] = "Một đoạn khác không nằm trong file nguồn."
        row["source_refs"][0]["excerpt_sha256"] = hashlib.sha256(
            row["source_refs"][0]["excerpt"].encode("utf-8")
        ).hexdigest()
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_excerpt_not_found", {item["code"] for item in report["errors"]})

    def test_excerpt_in_another_record_of_same_file_is_rejected(self):
        document = json.loads(self.source_path.read_text(encoding="utf-8"))
        document["note"] = "Nội dung bản ghi gốc không chứa đoạn trích."
        document["related"] = {"id": "other-work", "note": self.excerpt}
        self.source_path.write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")
        row = self.review_row()
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_excerpt_not_in_cited_record", {item["code"] for item in report["errors"]})

    def test_excerpt_must_be_in_the_declared_field(self):
        row = self.review_row()
        row["source_refs"][0]["field_or_span"] = "author"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_excerpt_not_in_cited_field", {item["code"] for item in report["errors"]})

    def test_missing_declared_field_is_rejected(self):
        row = self.review_row()
        row["source_refs"][0]["field_or_span"] = "content.missing"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_field_not_found", {item["code"] for item in report["errors"]})

    def test_character_span_field_reference_is_supported(self):
        row = self.review_row()
        row["source_refs"][0]["field_or_span"] = f"note[0:{len(self.excerpt)}]"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertTrue(report["ok"], report["errors"])

    def test_source_reference_must_match_record_endpoint_of_edge(self):
        document = {
            "id": "work-a", "author": "Tác giả A", "note": self.excerpt,
            "related": {"id": "work-b", "note": self.excerpt},
        }
        self.source_path.write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")
        row = self.review_row()
        row["source_refs"][0]["record_id"] = "work-b"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_record_not_edge_endpoint", {item["code"] for item in report["errors"]})

    def test_source_path_must_match_record_endpoint_of_edge(self):
        second_path = self.root / "data" / "duplicate.json"
        second_path.write_text(
            json.dumps({"id": "work-a", "note": self.excerpt}, ensure_ascii=False),
            encoding="utf-8",
        )
        row = self.review_row()
        row["source_refs"][0]["path"] = "data/duplicate.json"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("source_path_not_edge_endpoint", {item["code"] for item in report["errors"]})

    def test_excerpt_cannot_be_borrowed_from_unrelated_record(self):
        document = {"id": "work-a", "author": "Tác giả A", "note": "Nội dung bản ghi A."}
        document["related"] = {"id": "work-b", "note": self.excerpt}
        self.source_path.write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")
        report = validate_graph_review_ledger(self.queue, [self.review_row()], self.root)
        self.assertIn("source_excerpt_not_in_cited_record", {item["code"] for item in report["errors"]})

    def test_unresolved_conflict_cannot_be_marked_verified(self):
        row = self.review_row()
        row["conflict_status"] = "unresolved"
        report = validate_graph_review_ledger(self.queue, [row], self.root)
        self.assertIn("unresolved_conflict_cannot_verify", {item["code"] for item in report["errors"]})

    def test_duplicate_decisions_for_same_edge_are_rejected(self):
        report = validate_graph_review_ledger(
            self.queue, [self.review_row(), self.review_row()], self.root
        )
        self.assertIn("duplicate_edge_decision", {item["code"] for item in report["errors"]})

    def test_decision_for_an_edge_outside_the_frozen_queue_is_rejected(self):
        report = validate_graph_review_ledger(
            self.queue, [self.review_row("edge-not-in-queue")], self.root
        )
        self.assertIn("edge_not_in_queue", {item["code"] for item in report["errors"]})

    def test_incomplete_queue_verification_shape_fails_closed(self):
        broken = dict(self.queue)
        broken["items"] = [dict(self.queue["items"][0])]
        broken["items"][0]["verification"] = None
        report = validate_graph_review_ledger(broken, [], self.root)
        self.assertFalse(report["ok"])
        self.assertIn("queue_edge_not_unverified", {item["code"] for item in report["errors"]})


if __name__ == "__main__":
    unittest.main()
