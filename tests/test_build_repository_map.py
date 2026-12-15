#!/usr/bin/env python3
"""Regression tests for per-file Mộc ownership and role classification."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from build_repository_map import SCHEMA_VERSION, json_references, moc_footprint, read_repository_bytes  # noqa: E402


class MocFootprintTests(unittest.TestCase):
    def test_repository_map_schema_version_matches_current_format(self):
        self.assertEqual(SCHEMA_VERSION, 2)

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

    def test_repository_map_reads_symlink_text_without_following_target(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            outside = root.parent / (root.name + "-outside-secret.txt")
            outside.write_text("private target content", encoding="utf-8")
            link = root / "tracked-link.txt"
            try:
                link.symlink_to(outside)
            except (OSError, NotImplementedError):
                self.skipTest("Symlinks are unavailable")
            raw, is_symlink = read_repository_bytes(link)
            self.assertTrue(is_symlink)
            self.assertEqual(raw.decode("utf-8"), str(outside))
            self.assertNotIn(b"private target content", raw)
            outside.unlink(missing_ok=True)

    def test_json_version_manifest_path_keys_are_discovered(self):
        document = {
            "hashAlgorithm": "git-blob-sha1",
            "files": {
                "./data/van/the-loai/thi-ca/example.json": "0" * 40,
                "./data/van/tac-gia/example.json": "1" * 40,
            },
        }
        references = json_references("data/manifests/data-version.json", json.dumps(document))
        self.assertIn(("./data/van/the-loai/thi-ca/example.json", "json-path-literal"), references)
        self.assertIn(("./data/van/tac-gia/example.json", "json-path-literal"), references)

    def test_json_source_path_references_are_discovered(self):
        document = {
            "guidance": [
                {"localPath": "docs/SINGLE_INTELLIGENCE_ARCHITECTURE.md", "content": "# embedded text"}
            ]
        }
        references = json_references("data/ai/capability-catalog.json", json.dumps(document))
        self.assertIn(("docs/SINGLE_INTELLIGENCE_ARCHITECTURE.md", "json-path-literal"), references)

    def test_regular_capability_remains_owned_and_invoked_through_registry(self):
        self.assertEqual(
            moc_footprint("js/ai/capabilities/literature.js")["role"],
            "owned-capability",
        )


if __name__ == "__main__":
    unittest.main()
