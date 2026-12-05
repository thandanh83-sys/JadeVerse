#!/usr/bin/env python3
"""Regression tests for Vietnamese normalization shared by data tools."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from tools.build_data_map import norm as map_norm
from tools.validate_data import norm as validation_norm


class VietnameseNormalizationTests(unittest.TestCase):
    def test_map_normalization_preserves_d_stroke_as_d(self):
        self.assertEqual(map_norm("Đặng Trần Côn"), "dang tran con")
        self.assertEqual(map_norm("đạo"), "dao")

    def test_validation_normalization_preserves_d_stroke_as_d(self):
        self.assertEqual(validation_norm("Đặng Trần Côn"), "dang tran con")
        self.assertEqual(validation_norm("đạo"), "dao")

    def test_both_helpers_normalize_accented_vietnamese_consistently(self):
        value = "Đặng Trần Côn"
        self.assertEqual(map_norm(value), validation_norm(value))


if __name__ == "__main__":
    unittest.main()
