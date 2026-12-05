#!/usr/bin/env python3
"""Regression tests for OM-0 model configuration validation."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from runtime.model.om0_model import ByteTokenizer, ModelConfig, OpenMindDecoderLM, torch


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


    def test_tokenizer_rejects_boolean_and_out_of_range_token_ids(self):
        tokenizer = ByteTokenizer()
        with self.assertRaises(TypeError):
            tokenizer.decode([True])
        with self.assertRaises(ValueError):
            tokenizer.decode([ByteTokenizer.VOCAB_SIZE])
        with self.assertRaises(TypeError):
            tokenizer.allowed_next_token_ids([False])
        with self.assertRaises(TypeError):
            tokenizer.complete_prefix_length([True])
        with self.assertRaises(ValueError):
            tokenizer.complete_prefix_length([ByteTokenizer.VOCAB_SIZE])

    def test_decode_can_render_known_special_tokens_when_requested(self):
        tokenizer = ByteTokenizer()
        self.assertEqual(
            tokenizer.decode(
                [ByteTokenizer.BOS_ID, ord("A"), ByteTokenizer.EOS_ID],
                skip_special=False,
            ),
            "<BOS>A<EOS>",
        )

    @unittest.skipIf(torch is None, "PyTorch is not installed")
    def test_generate_rejects_boolean_and_non_finite_parameters(self):
        model = OpenMindDecoderLM(ModelConfig(
            max_seq_len=8, d_model=16, n_layers=1, n_heads=2
        ))
        input_ids = torch.tensor([[ByteTokenizer.BOS_ID, ord("A")]], dtype=torch.long)
        invalid = (
            {"max_new_tokens": True},
            {"top_k": True},
            {"temperature": float("nan")},
            {"temperature": float("inf")},
            {"eos_token_id": True},
        )
        for overrides in invalid:
            with self.subTest(overrides=overrides):
                with self.assertRaises((TypeError, ValueError)):
                    model.generate(input_ids, **overrides)

    @unittest.skipIf(torch is None, "PyTorch is not installed")
    def test_forward_rejects_tokens_outside_vocabulary(self):
        model = OpenMindDecoderLM(ModelConfig(
            max_seq_len=8, d_model=16, n_layers=1, n_heads=2
        ))
        invalid_ids = torch.tensor([[ByteTokenizer.VOCAB_SIZE]], dtype=torch.long)
        with self.assertRaises(ValueError):
            model(invalid_ids)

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
