from __future__ import annotations

import argparse
import sys
import tempfile
import unittest
from pathlib import Path

MODEL_DIR = Path(__file__).resolve().parents[2] / "moc" / "native" / "om0" / "model"
sys.path.insert(0, str(MODEL_DIR))

from om0_preflight import DEFAULT_REPO_ROOT, validate_report_output_path
from teacher_data_pipeline import reject_output_overwrite
from om0_training import validate_training_output_path, validate_evaluation_output_path
from moc_native_lm import validate_generate_args


class OutputPathSafetyTests(unittest.TestCase):
    def test_preflight_default_repo_root_points_to_repository_root(self) -> None:
        self.assertEqual(DEFAULT_REPO_ROOT, Path(__file__).resolve().parents[2])

    def test_preflight_rejects_report_inside_corpus_directory(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            corpus = Path(temporary) / "corpus"
            corpus.mkdir()
            (corpus / "manifest.json").write_text("{}", encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_report_output_path(corpus, corpus / "report.json")
            with self.assertRaises(ValueError):
                validate_report_output_path(corpus, corpus / "manifest.json")
            validate_report_output_path(corpus, Path(temporary) / "report.json")

    def test_preflight_rejects_overwriting_single_file_or_default_manifest(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            corpus_file = Path(temporary) / "corpus.txt"
            corpus_file.write_text("source", encoding="utf-8")
            manifest = Path(temporary) / "manifest.json"
            manifest.write_text("{}", encoding="utf-8")
            with self.assertRaises(ValueError):
                validate_report_output_path(corpus_file, corpus_file)
            with self.assertRaises(ValueError):
                validate_report_output_path(corpus_file, manifest)
            validate_report_output_path(corpus_file, Path(temporary) / "report.json")

    def test_training_rejects_default_manifest_and_outputs_inside_corpus(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            corpus = root / "corpus"
            corpus.mkdir()
            (corpus / "manifest.json").write_text("{}", encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "outside the selected corpus"):
                validate_training_output_path(corpus, None, corpus / "checkpoint.pt")
            with self.assertRaisesRegex(ValueError, "manifest"):
                validate_training_output_path(corpus, None, corpus / "manifest.json")
            validate_training_output_path(corpus, None, root / "checkpoint.pt")

    def test_training_rejects_file_corpus_and_explicit_manifest_overwrites(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            corpus_file = root / "corpus.txt"
            manifest_file = root / "rights.json"
            corpus_file.write_text("approved source", encoding="utf-8")
            manifest_file.write_text("{}", encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "corpus"):
                validate_training_output_path(corpus_file, manifest_file, corpus_file)
            with self.assertRaisesRegex(ValueError, "manifest"):
                validate_training_output_path(corpus_file, manifest_file, manifest_file)
            validate_training_output_path(corpus_file, manifest_file, root / "checkpoint.pt")

    def test_evaluation_rejects_default_manifest_and_outputs_inside_corpus(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            corpus = root / "corpus"
            corpus.mkdir()
            checkpoint = root / "model.pt"
            checkpoint.write_bytes(b"checkpoint")
            (corpus / "manifest.json").write_text("{}", encoding="utf-8")

            with self.assertRaisesRegex(ValueError, "manifest"):
                validate_evaluation_output_path(
                    checkpoint, corpus, None, corpus / "manifest.json"
                )
            with self.assertRaisesRegex(ValueError, "outside the selected corpus"):
                validate_evaluation_output_path(
                    checkpoint, corpus, None, corpus / "report.json"
                )
            validate_evaluation_output_path(
                checkpoint, corpus, None, root / "report.json"
            )

    def test_evaluation_rejects_checkpoint_and_explicit_manifest_overwrites(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            checkpoint = root / "model.pt"
            corpus_file = root / "corpus.txt"
            manifest_file = root / "rights.json"
            for path in (checkpoint, corpus_file, manifest_file):
                path.write_text("protected", encoding="utf-8")

            for protected in (checkpoint, corpus_file, manifest_file):
                with self.assertRaises(ValueError):
                    validate_evaluation_output_path(
                        checkpoint, corpus_file, manifest_file, protected
                    )
            validate_evaluation_output_path(
                checkpoint, corpus_file, manifest_file, root / "report.json"
            )

    def test_teacher_generation_rejects_checkpoint_and_prompt_overwrite(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            checkpoint = root / "model.pt"
            prompts = root / "prompts.json"
            checkpoint.write_bytes(b"checkpoint")
            prompts.write_text("[]", encoding="utf-8")
            with self.assertRaises(ValueError):
                reject_output_overwrite(checkpoint, [checkpoint, prompts])
            with self.assertRaises(ValueError):
                reject_output_overwrite(prompts, [checkpoint, prompts])
            reject_output_overwrite(root / "samples.jsonl", [checkpoint, prompts])


class GenerationLimitTests(unittest.TestCase):
    def test_cli_rejects_generation_budget_above_shared_cap(self) -> None:
        with self.assertRaisesRegex(SystemExit, "between 0 and 4096"):
            validate_generate_args(argparse.Namespace(max_new_tokens=4097))

    def test_cli_rejects_boolean_generation_budget(self) -> None:
        with self.assertRaisesRegex(SystemExit, "between 0 and 4096"):
            validate_generate_args(argparse.Namespace(max_new_tokens=True))

    def test_cli_accepts_generation_budget_at_shared_cap(self) -> None:
        args = argparse.Namespace(max_new_tokens=4096)
        self.assertIs(validate_generate_args(args), args)


if __name__ == "__main__":
    unittest.main()
