"""Run Mộc's deterministic source-integrity preflight over benchmark drafts.

This tool never approves ground truth. A separate person must review each
case, enter a human_review declaration, and bind it with human_review_digest.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    from validate_moc_benchmark import (
        PREFLIGHT_CHECKS,
        PREFLIGHTER_ID,
        PREFLIGHTER_VERSION,
        review_digest,
        validate_benchmark_rows,
    )
except ModuleNotFoundError:
    from tools.validate_moc_benchmark import (
        PREFLIGHT_CHECKS,
        PREFLIGHTER_ID,
        PREFLIGHTER_VERSION,
        review_digest,
        validate_benchmark_rows,
    )


def preflight_rows(
    rows: list[dict[str, Any]],
    repo_root: str | Path,
    *,
    expected_total: int = 1000,
    expected_distribution: dict[str, int] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    prepared = [dict(row) if isinstance(row, dict) else row for row in rows]
    report = validate_benchmark_rows(
        prepared,
        repo_root,
        expected_total=expected_total,
        expected_distribution=expected_distribution,
        require_human_review=False,
    )
    now = datetime.now(timezone.utc).isoformat()
    for case in prepared:
        if not isinstance(case, dict):
            continue
        case.pop("moc_preflight", None)
        case["moc_preflight"] = {
            "version": "moc.benchmark-preflight.v1",
            "status": "passed" if report["ok"] else "failed",
            "reviewer": PREFLIGHTER_ID,
            "reviewer_version": PREFLIGHTER_VERSION,
            "checks": list(PREFLIGHT_CHECKS),
            "preflighted_at": now,
            "payload_sha256": review_digest(case),
            "source_excerpt_checks": report["source_excerpt_checks"],
        }

    report["preflighted_case_count"] = len(prepared) if report["ok"] else 0
    report["human_approved_case_count"] = 0
    report["preflight_agent"] = PREFLIGHTER_ID
    report["preflight_version"] = PREFLIGHTER_VERSION
    report["approval_notice"] = (
        "Mộc preflight validates structure and source provenance only. "
        "It does not judge query relevance and cannot approve human ground truth."
    )
    return prepared, report


# Retain the old callable name for callers, but it now means source preflight only.
def review_rows(
    rows: list[dict[str, Any]],
    repo_root: str | Path,
    *,
    expected_total: int = 1000,
    expected_distribution: dict[str, int] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    return preflight_rows(
        rows,
        repo_root,
        expected_total=expected_total,
        expected_distribution=expected_distribution,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", required=True, type=Path)
    parser.add_argument("--repo-root", type=Path, default=Path.cwd())
    parser.add_argument("--in-place", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()

    try:
        rows = [
            json.loads(line)
            for line in args.benchmark.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
    except (OSError, json.JSONDecodeError) as exc:
        print(json.dumps({
            "ok": False,
            "error": "benchmark_unreadable_or_invalid_jsonl",
            "detail": str(exc),
        }, ensure_ascii=False))
        return 2

    preflighted, report = preflight_rows(rows, args.repo_root)
    if report["ok"]:
        destination = (
            args.benchmark
            if args.in_place
            else (args.output or args.benchmark.with_name(
                args.benchmark.stem + ".moc-preflight.jsonl"
            ))
        )
        destination.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in preflighted),
            encoding="utf-8",
        )
        report["output"] = str(destination)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
