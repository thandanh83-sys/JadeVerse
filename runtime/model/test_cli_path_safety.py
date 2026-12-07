from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from om0_preflight import validate_report_output_path
from teacher_data_pipeline import reject_output_overwrite


class OutputPathSafetyTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
