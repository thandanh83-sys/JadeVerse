#!/usr/bin/env python3
"""Regression tests for Mộc's generated static-asset manifest."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import update_manifests  # noqa: E402
from update_manifests import build_js_ai, build_static_assets  # noqa: E402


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
        self.assertIn("./js/ai/capabilities/tasks/search.js", actual)
        self.assertIn("./js/ai/native-skills/workflow-toolkit.js", actual)


class BuildStaticAssetsTests(unittest.TestCase):
    def test_nested_game_ui_modules_are_in_the_core_precache_bucket(self):
        expected = {
            "./" + path.relative_to(ROOT).as_posix()
            for path in (ROOT / "js" / "games").rglob("*.js")
            if path.is_file()
            and not path.name.startswith(".")
            and not path.name.endswith((".tmp", ".bak", ".swp", "~"))
        }
        actual = set(build_static_assets()["js_core"])
        self.assertTrue(expected.issubset(actual))
        self.assertIn("./js/games/literature-games-ui.js", actual)


class ManifestSymlinkSafetyTests(unittest.TestCase):
    def test_manifest_scans_reject_symlinked_assets(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data = root / "data"
            data.mkdir()
            outside = root / "outside.json"
            outside.write_text("{}", encoding="utf-8")
            try:
                (data / "linked.json").symlink_to(outside)
            except (OSError, NotImplementedError):
                self.skipTest("File symlinks are unavailable")
            old_root = update_manifests.ROOT_DIR
            update_manifests.ROOT_DIR = root
            try:
                with self.assertRaises(ValueError):
                    update_manifests.scan_glob("data", "*.json")
            finally:
                update_manifests.ROOT_DIR = old_root

    def test_manifest_writes_refuse_symlink_destinations(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            manifests = root / "data" / "manifests"
            manifests.mkdir(parents=True)
            outside = root / "outside.json"
            original = '{"safe": true}'
            outside.write_text(original, encoding="utf-8")
            link = manifests / "static-assets.json"
            try:
                link.symlink_to(outside)
            except (OSError, NotImplementedError):
                self.skipTest("File symlinks are unavailable")
            old_root = update_manifests.ROOT_DIR
            update_manifests.ROOT_DIR = root
            try:
                with self.assertRaises(ValueError):
                    update_manifests.write_json(link, {"unsafe": True})
                self.assertEqual(outside.read_text(encoding="utf-8"), original)
            finally:
                update_manifests.ROOT_DIR = old_root


if __name__ == "__main__":
    unittest.main()
