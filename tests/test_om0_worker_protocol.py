#!/usr/bin/env python3
"""Regression tests for the private OM-0 worker protocol."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from runtime.model.om0_worker import MAX_LINE_BYTES, _finish_reason


class WorkerProtocolTests(unittest.TestCase):
    def test_request_limit_matches_the_documented_one_mib(self):
        self.assertEqual(MAX_LINE_BYTES, 1024 * 1024)

    def test_eos_reports_stop(self):
        self.assertEqual(_finish_reason([65, 66, 258]), "stop")

    def test_token_budget_exhaustion_reports_length(self):
        self.assertEqual(_finish_reason([65, 66, 67]), "length")

    def test_empty_generation_reports_length(self):
        self.assertEqual(_finish_reason([]), "length")


if __name__ == "__main__":
    unittest.main()
