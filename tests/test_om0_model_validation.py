#!/usr/bin/env python3
"""Regression tests for OM-0 model configuration validation."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from runtime.model.om0_model import ByteTokenizer, ModelConfig


class ModelConfigValidationTests(unittest.TestCase):
    def test_default_and_rope_gqa_configs_are_valid(self):
        self.assertEqual(ModelConfig().validate().vocab_size, ByteTokenizer.VOCAB_SIZE)
        config = ModelConfig(
            max_seq_len=128,
            d_model=128,
            n_heads=4,
            n_kv_heads=2,
            position_embedding_type="rotary",
            rope_theta=10000.0,
        )
        self.assertIs(config.validate(), config)

    def test_integer_fields_reject_floats_and_booleans(self):
        invalid_configs = (
            {"vocab_size": 259.0},
            {"max_seq_len": 8.5},
            {"d_model": 16.0},
            {"n_layers": True},
            {"n_heads": 2.0},
        )
        for overrides in invalid_configs:
            with self.subTest(overrides=overrides):
                with self.assertRaises(ValueError):
                    ModelConfig(**overrides).validate()

    def test_optional_kv_head_count_rejects_boolean(self):
        with self.assertRaises(ValueError):
            ModelConfig(n_kv_heads=True).validate()

    def test_numeric_fields_reject_booleans_and_non_finite_values(self):
        invalid_configs = (
            {"dropout": True},
            {"dropout": float("nan")},
            {"rms_norm_eps": float("inf")},
            {"rope_theta": False},
            {"rope_theta": float("-inf")},
        )
        for overrides in invalid_configs:
            with self.subTest(overrides=overrides):
                with self.assertRaises(ValueError):
                    ModelConfig(**overrides).validate()

    def test_numeric_ranges_are_enforced(self):
        invalid_configs = (
            {"dropout": 1.0},
            {"dropout": -0.01},
            {"rms_norm_eps": 0.0},
            {"rope_theta": 0.0},
        )
        for overrides in invalid_configs:
            with self.subTest(overrides=overrides):
                with self.assertRaises(ValueError):
                    ModelConfig(**overrides).validate()


if __name__ == "__main__":
    unittest.main()
