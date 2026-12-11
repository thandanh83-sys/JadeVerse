#!/usr/bin/env python3
"""Regression tests for Mộc's generated static-asset manifest."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from update_manifests import build_js_ai  # noqa: E402


class BuildJsAiManifestTests(unittest.TestCase):
    def test_every_nested_ai_javascript_module_is_in_the_precache_bucket(self):
        expected = {
            "./" + path.relative_to(ROOT).as_posix()
            for path in (ROOT / "js" / "ai").rglob("*.js")
            if path.is_file()
            and not path.name.startswith(".")
            and not path.name.endswith((".tmp", ".bak", ".swp", "~"))
        }
        actual = set(build_js_ai())
        self.assertEqual(actual, expected)
        self.assertIn("./js/ai/agents/index.js", actual)
        self.assertIn("./js/ai/capabilities/tasks/search.js", actual)
        self.assertIn("./js/ai/native-skills/workflow-toolkit.js", actual)


if __name__ == "__main__":
    unittest.main()
