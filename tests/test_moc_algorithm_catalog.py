import importlib.util
import unittest

from moc.agent.algorithm_catalog import CAPABILITIES, capability_catalog


class AlgorithmCatalogTests(unittest.TestCase):
    def test_capability_ids_are_unique(self):
        ids = [item["id"] for item in CAPABILITIES]
        self.assertEqual(len(ids), len(set(ids)))

    def test_every_catalog_module_exists(self):
        modules = {item["module"] for item in CAPABILITIES}
        for module in modules:
            with self.subTest(module=module):
                self.assertIsNotNone(importlib.util.find_spec("moc.agent." + module))

    def test_catalog_is_pre_core_and_not_production_integrated(self):
        catalog = capability_catalog()
        self.assertEqual(catalog["capability_count"], len(CAPABILITIES))
        self.assertEqual(catalog["promotion_status"], "pre_core_algorithm_foundation")
        self.assertFalse(catalog["production_integrated"])
        self.assertFalse(catalog["runtime"]["gpu"])
        self.assertFalse(catalog["runtime"]["llm"])


if __name__ == "__main__":
    unittest.main()
