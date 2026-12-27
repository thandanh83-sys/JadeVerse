import hashlib
import tempfile
import unittest
from pathlib import Path

from tools.validate_moc_benchmark import validate_benchmark_rows, review_digest
from tools.review_moc_benchmark import review_rows


class MocBenchmarkContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "data").mkdir()
        (self.root / "data" / "work.json").write_text(
            '{"id":"work-a","title":"Tác phẩm kiểm thử","content":"Một đoạn nguồn đã kiểm chứng."}',
            encoding="utf-8",
        )

    def tearDown(self):
        self.temp.cleanup()

    def test_valid_case_requires_exact_source_excerpt_and_acceptance_rule(self):
        rows = [{
            "query_id": "case-1",
            "query": "Tác phẩm kiểm thử",
            "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [{
                "id": "work-a",
                "work_id": "work-a",
                "path": "data/work.json",
                "source_excerpt": "Một đoạn nguồn đã kiểm chứng.",
                "source_excerpt_sha256": hashlib.sha256("Một đoạn nguồn đã kiểm chứng.".encode("utf-8")).hexdigest(),
            }],
            "forbidden_record_ids": ["work-b"],
            "expect_abstain": False,
            "acceptance": "work-a must be returned with its source path.",
            "review_status": "moc_approved",
            "reviewed_at": "2026-12-26T10:00:00+07:00",
            "generator": "unit-test-generator", "reviewer": "moc-benchmark-critic", "reviewer_version": "1.0.0", "review_checks": ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"], "review_reason": "Critic checks passed.",
        }]
        for case in rows:
            if case.get("reviewer") == "moc-benchmark-critic":
                case["review_attestation_sha256"] = review_digest(case)
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertTrue(report["ok"], report["errors"])
        self.assertEqual(report["source_excerpt_checks"], 1)

    def test_wrong_source_excerpt_fails_closed(self):
        rows = [{
            "query_id": "case-1", "query": "Tác phẩm kiểm thử", "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [{
                "id": "work-a", "work_id": "work-a", "path": "data/work.json",
                "source_excerpt": "Đoạn văn bản không tồn tại trong nguồn.",
                "source_excerpt_sha256": hashlib.sha256("Đoạn văn bản không tồn tại trong nguồn.".encode("utf-8")).hexdigest(),
            }],
            "forbidden_record_ids": [], "expect_abstain": False,
            "acceptance": "Exact source excerpt must be present.",
            "review_status": "moc_approved",
            "reviewed_at": "2026-12-26T10:00:00+07:00",
            "generator": "unit-test-generator", "reviewer": "moc-benchmark-critic", "reviewer_version": "1.0.0", "review_checks": ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"], "review_reason": "Critic checks passed.",
        }]
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertFalse(report["ok"])
        self.assertIn("source_excerpt_not_found", {x["code"] for x in report["errors"]})

    def test_excerpt_in_another_record_of_same_file_is_rejected(self):
        document = {
            "id": "work-a", "title": "Tác phẩm kiểm thử", "content": "Nội dung khác.",
            "related": {"id": "work-b", "content": "Một đoạn nguồn đã kiểm chứng."},
        }
        (self.root / "data" / "work.json").write_text(
            __import__("json").dumps(document, ensure_ascii=False), encoding="utf-8"
        )
        excerpt = "Một đoạn nguồn đã kiểm chứng."
        rows = [{
            "query_id": "case-cross-record", "query": "Tác phẩm kiểm thử", "category": "lookup",
            "evidence_mode": "record", "relevant_records": [{
                "id": "work-a", "work_id": "work-a", "path": "data/work.json",
                "source_excerpt": excerpt,
                "source_excerpt_sha256": hashlib.sha256(excerpt.encode("utf-8")).hexdigest(),
            }],
            "forbidden_record_ids": [], "expect_abstain": False,
            "acceptance": "Excerpt must belong to work-a.",
            "review_status": "moc_approved", "reviewed_at": "2026-12-26T10:00:00+07:00",
            "generator": "unit-test-generator", "reviewer": "moc-benchmark-critic", "reviewer_version": "1.0.0", "review_checks": ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"], "review_reason": "Critic checks passed.",
        }]
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertIn("source_excerpt_not_in_cited_record", {x["code"] for x in report["errors"]})

    def test_abstention_case_cannot_claim_relevant_records(self):
        rows = [{
            "query_id": "case-1", "query": "Không có dữ liệu", "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [{"id": "work-a", "work_id": "work-a", "path": "data/work.json",
                                  "source_excerpt": "Một đoạn nguồn đã kiểm chứng.",
                                  "source_excerpt_sha256": hashlib.sha256("Một đoạn nguồn đã kiểm chứng.".encode("utf-8")).hexdigest()}],
            "forbidden_record_ids": [], "expect_abstain": True,
            "acceptance": "Must abstain.",
            "review_status": "moc_approved",
            "reviewed_at": "2026-12-26T10:00:00+07:00",
            "generator": "unit-test-generator", "reviewer": "moc-benchmark-critic", "reviewer_version": "1.0.0", "review_checks": ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"], "review_reason": "Critic checks passed.",
        }]
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertIn("abstention_has_relevant_records", {x["code"] for x in report["errors"]})


    def test_approved_case_requires_reviewer_identity(self):
        rows = [{
            "query_id": "case-reviewer", "query": "Không có dữ liệu", "category": "lookup",
            "evidence_mode": "record", "relevant_records": [], "forbidden_record_ids": [],
            "expect_abstain": True, "acceptance": "Must abstain.",
            "review_status": "moc_approved", "reviewed_at": "2026-12-26T10:00:00+07:00",
            "generator": "unit-test-generator", "reviewer": "   ", "reviewer_version": "1.0.0", "review_checks": ["schema"], "review_reason": "test",
        }]
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertIn("invalid_reviewer", {x["code"] for x in report["errors"]})

    def test_approved_case_requires_timezone_aware_iso_timestamp(self):
        rows = [{
            "query_id": "case-timezone", "query": "Không có dữ liệu", "category": "lookup",
            "evidence_mode": "record", "relevant_records": [], "forbidden_record_ids": [],
            "expect_abstain": True, "acceptance": "Must abstain.",
            "review_status": "moc_approved", "reviewed_at": "2026-12-26T10:00:00",
            "generator": "unit-test-generator", "reviewer": "moc-benchmark-critic", "reviewer_version": "1.0.0", "review_checks": ["schema", "source_path", "source_excerpt_hash", "source_excerpt_record_binding", "abstention_consistency", "acceptance_rule"], "review_reason": "Critic checks passed.",
        }]
        report = validate_benchmark_rows(
            rows, self.root, expected_total=1, expected_distribution={"lookup": 1}
        )
        self.assertIn("review_timestamp_missing_timezone", {x["code"] for x in report["errors"]})


    def test_moc_critic_approves_only_a_complete_draft(self):
        draft = [{
            "query_id": "critic-case",
            "query": "Truy vấn không có dữ liệu",
            "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [],
            "forbidden_record_ids": [],
            "expect_abstain": True,
            "acceptance": "Mộc must abstain without source evidence.",
            "generator": "moc-case-generator-v1",
        }]
        reviewed, report = review_rows(draft, self.root)
        self.assertTrue(report["ok"], report["errors"])
        self.assertEqual(report["approved_case_count"], 1)
        self.assertEqual(reviewed[0]["review_status"], "moc_approved")
        self.assertEqual(reviewed[0]["reviewer"], "moc-benchmark-critic")
        self.assertNotEqual(reviewed[0]["generator"], reviewed[0]["reviewer"])

    def test_moc_critic_rejects_incomplete_draft(self):
        draft = [{
            "query_id": "critic-bad-case",
            "query": "Truy vấn không có dữ liệu",
            "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [],
            "forbidden_record_ids": [],
            "expect_abstain": True,
            "generator": "moc-case-generator-v1",
        }]
        reviewed, report = review_rows(draft, self.root)
        self.assertFalse(report["ok"])
        self.assertEqual(report["approved_case_count"], 0)
        self.assertEqual(report["rejected_case_count"], 1)
        self.assertEqual(reviewed[0]["review_status"], "moc_rejected")

if __name__ == "__main__":
    unittest.main()
