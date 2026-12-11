#!/usr/bin/env python3
"""Regression tests for per-file Mộc ownership and role classification."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from build_repository_map import moc_footprint  # noqa: E402


class MocFootprintTests(unittest.TestCase):
    def test_shared_capability_semantics_is_not_misclassified_as_an_owned_capability(self):
        self.assertEqual(
            moc_footprint("js/ai/capabilities/semantics.js"),
            {
                "owner": "moc",
                "role": "shared-capability-semantics",
                "relation": "reused-by-capabilities-and-request-understanding",
                "runtime": "active",
            },
        )

    def test_regular_capability_remains_owned_and_invoked_through_registry(self):
        self.assertEqual(
            moc_footprint("js/ai/capabilities/literature.js")["role"],
            "owned-capability",
        )


if __name__ == "__main__":
    unittest.main()
