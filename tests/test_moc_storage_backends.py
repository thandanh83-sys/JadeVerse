from __future__ import annotations

import unittest

from moc.agent.storage_backends import get_storage_backend, list_storage_backends


class StorageBackendRegistryTests(unittest.TestCase):
    def test_sqlite_fts5_is_the_only_production_backend(self):
        backends = list_storage_backends()
        production = [item for item in backends if item["status"] == "production"]
        self.assertEqual([item["name"] for item in production], ["sqlite_fts5"])
        self.assertTrue(production[0]["automatic"])

    def test_experimental_backends_are_catalogued_but_never_automatic(self):
        backends = list_storage_backends()
        candidates = [item for item in backends if item["status"] == "experimental-candidate"]
        self.assertGreaterEqual(len(candidates), 1)
        self.assertTrue(all(item["automatic"] is False for item in candidates))

    def test_unknown_backend_is_not_resolved(self):
        self.assertIsNone(get_storage_backend("not-a-real-backend"))

    def test_lookup_returns_a_defensive_copy(self):
        first = get_storage_backend("sqlite_fts5")
        self.assertIsNotNone(first)
        first["status"] = "experimental-candidate"
        second = get_storage_backend("sqlite_fts5")
        self.assertEqual(second["status"], "production")


if __name__ == "__main__":
    unittest.main()
