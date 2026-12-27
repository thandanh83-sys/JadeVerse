"""Run Mộc's deterministic benchmark critic over draft JSONL cases.

This validates provenance and contract consistency; it is not independent
semantic ground truth and never derives labels from retrieval rankings.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from validate_moc_benchmark import (
        REVIEWER_ID, REVIEWER_VERSION, REVIEW_CHECKS,
        review_digest, validate_benchmark_rows,
    )
except ModuleNotFoundError:
    from tools.validate_moc_benchmark import (
        REVIEWER_ID, REVIEWER_VERSION, REVIEW_CHECKS,
        review_digest, validate_benchmark_rows,
    )


def review_rows(rows: list[dict[str, Any]], repo_root: str | Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    reviewed: list[dict[str, Any]] = []
    now = datetime.now(timezone.utc).isoformat()
    for source in rows:
        case = dict(source)
        case["review_status"] = "moc_approved"
        case["reviewer"] = REVIEWER_ID
        case["reviewer_version"] = REVIEWER_VERSION
        case["review_checks"] = list(REVIEW_CHECKS)
        case["reviewed_at"] = now
        case["review_reason"] = (
            "Deterministic critic passed schema, source path, exact excerpt hash, "
            "record binding, abstention consistency, and acceptance-rule checks."
        )
        case["review_attestation_sha256"] = review_digest(case)
        reviewed.append(case)

    distribution = dict(Counter(str(row.get("category") or "") for row in reviewed))
    report = validate_benchmark_rows(
        reviewed, repo_root, expected_total=len(reviewed),
        expected_distribution=distribution,
    )
    report["approved_case_count"] = len(reviewed) if report["ok"] else 0
    report["rejected_case_count"] = 0 if report["ok"] else len(reviewed)
    report["reviewer"] = REVIEWER_ID
    report["reviewer_version"] = REVIEWER_VERSION
    report["independence_notice"] = "Mộc self-review is not independent human ground truth."
    if not report["ok"]:
        for case in reviewed:
            case["review_status"] = "moc_rejected"
            case["review_reason"] = "Rejected: deterministic critic validation failed."
            case.pop("review_attestation_sha256", None)
    return reviewed, report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--in-place", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        rows = [json.loads(line) for line in args.benchmark.read_text(encoding="utf-8").splitlines() if line.strip()]
    except (OSError, json.JSONDecodeError) as exc:
        print(json.dumps({"ok": False, "error": "benchmark_unreadable_or_invalid_jsonl", "detail": str(exc)}))
        return 2
    reviewed, report = review_rows(rows, args.repo_root)
    if report["ok"]:
        destination = args.benchmark if args.in_place else (args.output or args.benchmark.with_name(args.benchmark.stem + ".moc-reviewed.jsonl"))
        destination.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in reviewed), encoding="utf-8")
        report["output"] = str(destination)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
