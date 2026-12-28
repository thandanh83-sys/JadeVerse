import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from tools.validate_moc_benchmark import (
    HUMAN_REVIEW_CHECKS,
    human_review_digest,
    validate_benchmark_rows,
)
from tools.review_moc_benchmark import preflight_rows


class MocBenchmarkContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "data").mkdir()
        self.source_path = self.root / "data" / "work.json"
        self.source_path.write_text(
            json.dumps({
                "id": "work-a",
                "title": "Tác phẩm kiểm thử",
                "content": "Một đoạn nguồn đã kiểm chứng.",
            }, ensure_ascii=False),
            encoding="utf-8",
        )

    def tearDown(self):
        self.temp.cleanup()

    def case(self):
        excerpt = "Một đoạn nguồn đã kiểm chứng."
        return {
            "query_id": "case-1",
            "query": "Tác phẩm kiểm thử",
            "category": "lookup",
            "evidence_mode": "record",
            "relevant_records": [{
                "id": "work-a",
                "work_id": "work-a",
                "path": "data/work.json",
                "source_excerpt": excerpt,
                "source_excerpt_sha256": hashlib.sha256(
                    excerpt.encode("utf-8")
                ).hexdigest(),
            }],
            "forbidden_record_ids": ["work-b"],
            "expect_abstain": False,
            "acceptance": "work-a must be returned with its source path.",
            "generator": "unit-test-generator",
        }

    def preflight(self, case=None):
        prepared, report = preflight_rows(
            [case or self.case()],
            self.root,
            expected_total=1,
            expected_distribution={"lookup": 1},
        )
        return prepared[0], report

    def human_approve(self, case, **overrides):
        case["human_review"] = {
            "decision": "approved",
            "reviewer": "github:test-reviewer",
            "reviewed_at": "2026-12-28T10:00:00+07:00",
            "rationale": (
                "I independently read the source record and checked the query, "
                "relevance, answerability, forbidden IDs and acceptance rule."
            ),
            "checks": list(HUMAN_REVIEW_CHECKS),
        }
        case["human_review"].update(overrides)
        case["human_review_attestation_sha256"] = human_review_digest(case)
        return case

    def validate(self, rows, *, human=True):
        return validate_benchmark_rows(
            rows,
            self.root,
            expected_total=1,
            expected_distribution={"lookup": 1},
            require_human_review=human,
        )

    def test_human_approved_case_requires_exact_excerpt_and_content_bound_attestation(self):
        case, preflight_report = self.preflight()
        self.assertTrue(preflight_report["ok"], preflight_report["errors"])
        self.human_approve(case)
        report = self.validate([case])
        self.assertTrue(report["ok"], report["errors"])
        self.assertEqual(report["source_excerpt_checks"], 1)
        self.assertEqual(report["human_approved_case_count"], 1)

    def test_moc_preflight_does_not_create_human_approval(self):
        case, report = self.preflight()
        self.assertTrue(report["ok"], report["errors"])
        self.assertNotIn("human_review", case)
        self.assertNotIn("review_status", case)
        self.assertEqual(report["human_approved_case_count"], 0)
        strict = self.validate([case])
        self.assertFalse(strict["ok"])
        self.assertIn("missing_human_review", {item["code"] for item in strict["errors"]})

    def test_wrong_source_excerpt_fails_preflight(self):
        case = self.case()
        case["relevant_records"][0]["source_excerpt"] = (
            "Đoạn văn bản không tồn tại trong nguồn."
        )
        case["relevant_records"][0]["source_excerpt_sha256"] = hashlib.sha256(
            case["relevant_records"][0]["source_excerpt"].encode("utf-8")
        ).hexdigest()
        _, report = self.preflight(case)
        self.assertFalse(report["ok"])
        self.assertIn("source_excerpt_not_found", {x["code"] for x in report["errors"]})

    def test_excerpt_in_another_record_of_same_file_is_rejected(self):
        document = {
            "id": "work-a",
            "title": "Tác phẩm kiểm thử",
            "content": "Nội dung khác.",
            "related": {
                "id": "work-b",
                "content": "Một đoạn nguồn đã kiểm chứng.",
            },
        }
        self.source_path.write_text(
            json.dumps(document, ensure_ascii=False),
            encoding="utf-8",
        )
        _, report = self.preflight()
        self.assertFalse(report["ok"])
        self.assertIn(
            "source_excerpt_not_in_cited_record",
            {x["code"] for x in report["errors"]},
        )

    def test_abstention_case_cannot_claim_relevant_records(self):
        case = self.case()
        case["expect_abstain"] = True
        _, report = self.preflight(case)
        self.assertFalse(report["ok"])
        self.assertIn(
            "abstention_has_relevant_records",
            {x["code"] for x in report["errors"]},
        )

    def test_machine_critic_cannot_be_the_human_reviewer(self):
        case, _ = self.preflight()
        self.human_approve(case, reviewer="moc-benchmark-critic")
        report = self.validate([case])
        self.assertIn(
            "invalid_human_reviewer",
            {x["code"] for x in report["errors"]},
        )

    def test_generator_cannot_approve_its_own_case(self):
        case, _ = self.preflight()
        self.human_approve(case, reviewer="unit-test-generator")
        report = self.validate([case])
        self.assertIn(
            "invalid_human_reviewer",
            {x["code"] for x in report["errors"]},
        )

    def test_human_review_requires_timezone_aware_timestamp(self):
        case, _ = self.preflight()
        self.human_approve(case, reviewed_at="2026-12-28T10:00:00")
        report = self.validate([case])
        self.assertIn(
            "invalid_human_review_timestamp",
            {x["code"] for x in report["errors"]},
        )

    def test_editing_query_after_review_invalidates_attestation_and_preflight(self):
        case, _ = self.preflight()
        self.human_approve(case)
        case["query"] = "A different query after review"
        report = self.validate([case])
        codes = {item["code"] for item in report["errors"]}
        self.assertIn("preflight_payload_mismatch", codes)
        self.assertIn("human_review_attestation_mismatch", codes)

    def test_review_requires_all_human_checks(self):
        case, _ = self.preflight()
        self.human_approve(case, checks=["source_evidence"])
        report = self.validate([case])
        self.assertIn(
            "human_review_checks_incomplete",
            {x["code"] for x in report["errors"]},
        )


if __name__ == "__main__":
    unittest.main()
