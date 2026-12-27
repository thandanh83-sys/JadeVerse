import json
import unittest

from moc.agent.vietnamese_writing import (
    COMMON_SPELLING_CANDIDATES,
    TONE_NAMES,
    VIETNAMESE_ALPHABET,
    VietnameseWritingEngine,
    normalize_vietnamese_text,
)


class VietnameseWritingEngineTests(unittest.TestCase):
    def setUp(self):
        self.engine = VietnameseWritingEngine()

    def test_profile_declares_29_letters_six_tones_nfc_and_utf8(self):
        profile = self.engine.profile()
        self.assertEqual(len(VIETNAMESE_ALPHABET), 29)
        self.assertEqual(profile["alphabet_count"], 29)
        self.assertEqual(len(TONE_NAMES), 6)
        self.assertEqual(profile["canonical_unicode_form"], "NFC")
        self.assertEqual(profile["text_encoding"], "UTF-8")
        self.assertTrue(profile["preserve_vietnamese_diacritics"])
        self.assertTrue(profile["preserve_d_distinction"])
        self.assertFalse(profile["remove_diacritics_from_display_text"])

    def test_nfc_composes_decomposed_vietnamese_without_losing_marks(self):
        decomposed = "Tie\u0302\u0301ng Vie\u0323\u0302t"
        normalized = normalize_vietnamese_text(decomposed)
        self.assertEqual(normalized, "Tiếng Việt")
        self.assertEqual(normalized, normalize_vietnamese_text(normalized))

    def test_normalization_preserves_case_d_and_full_vietnamese_letters(self):
        text = "Đặng Thị Ánh — ă â ê ô ơ ư"
        self.assertEqual(normalize_vietnamese_text(text), text)
        self.assertNotEqual(normalize_vietnamese_text("đ"), normalize_vietnamese_text("d"))

    def test_newlines_and_leading_bom_are_safely_normalized(self):
        self.assertEqual(
            normalize_vietnamese_text("\ufeffTiếng Việt\r\nchính xác\rđúng dấu"),
            "Tiếng Việt\nchính xác\nđúng dấu",
        )

    def test_valid_vietnamese_text_is_clean_and_utf8_round_trips(self):
        text = "Mộc viết tiếng Việt đúng dấu, đúng chữ và rõ nghĩa."
        report = self.engine.inspect(text)
        self.assertEqual(report["status"], "clean")
        self.assertTrue(report["safe_to_publish"])
        self.assertTrue(report["utf8_round_trip"])
        self.assertEqual(report["normalized_text"], text)

    def test_nfd_text_is_normalized_and_not_treated_as_corruption(self):
        report = self.engine.inspect("Tie\u0302\u0301ng Vie\u0323\u0302t")
        self.assertEqual(report["status"], "normalized")
        self.assertTrue(report["safe_to_publish"])
        self.assertIn("unicode_not_nfc", [issue["code"] for issue in report["issues"]])
        self.assertEqual(report["normalized_text"], "Tiếng Việt")

    def test_replacement_character_blocks_output(self):
        report = self.engine.prepare_output("Tiếng Vi\ufffdt")
        self.assertTrue(report["blocked"])
        self.assertFalse(report["safe_to_publish"])
        self.assertIn("replacement_character", [issue["code"] for issue in report["issues"]])
        self.assertIn("cần kiểm tra lại nguồn", report["output_text"])

    def test_multiple_mojibake_signatures_require_source_review_and_block_output(self):
        report = self.engine.prepare_output("Tiáº¿ng Viá»‡t Ä‘ang bá»‹ lá»—i")
        self.assertTrue(report["blocked"])
        self.assertEqual(report["status"], "review_required")
        self.assertIn("possible_mojibake", [issue["code"] for issue in report["issues"]])
        self.assertNotIn("Tiáº¿ng", report["output_text"])

    def test_single_high_confidence_vietnamese_mojibake_signature_blocks_output(self):
        report = self.engine.prepare_output("Tiáº¿ng")
        self.assertTrue(report["blocked"])
        self.assertEqual(report["status"], "review_required")

    def test_eight_orthography_lessons_cover_core_writing_skills(self):
        lessons = self.engine.lessons()
        self.assertEqual(len(lessons), 8)
        self.assertEqual(len({lesson["id"] for lesson in lessons}), 8)
        for lesson in lessons:
            with self.subTest(lesson=lesson["id"]):
                self.assertTrue(lesson["rules"])
                self.assertTrue(lesson["examples"])
                self.assertTrue(lesson["practice"])
                self.assertTrue(lesson["check"])
                self.assertTrue(lesson["answer"])

    def test_individual_lesson_lookup_returns_a_defensive_copy(self):
        lesson = self.engine.lesson("unicode-nfc-and-utf8")
        self.assertIn("NFC", " ".join(lesson["rules"]))
        lesson["rules"].append("mutation")
        fresh = self.engine.lesson("unicode-nfc-and-utf8")
        self.assertNotIn("mutation", fresh["rules"])
        with self.assertRaisesRegex(ValueError, "LESSON_UNKNOWN"):
            self.engine.lesson("not-a-lesson")

    def test_single_ambiguous_signature_is_only_a_warning(self):
        report = self.engine.inspect("Ví dụ một dấu hiệu đơn lẻ: Ã¡")
        self.assertFalse(report["needs_manual_review"])
        self.assertTrue(report["safe_to_publish"])
        self.assertIn("possible_mojibake", [issue["code"] for issue in report["issues"]])

    def test_mojibake_is_never_guessed_or_auto_decoded(self):
        text = "Tiáº¿ng Viá»‡t"
        report = self.engine.inspect(text)
        self.assertEqual(report["normalized_text"], text)
        self.assertFalse(self.engine.profile()["auto_decode_mojibake"])

    def test_unpaired_surrogate_is_rejected(self):
        report = self.engine.inspect("chữ\ud800lỗi")
        self.assertEqual(report["status"], "invalid_unicode")
        self.assertFalse(report["utf8_round_trip"])
        self.assertFalse(report["safe_to_publish"])

    def test_unexpected_control_characters_are_flagged(self):
        report = self.engine.inspect("Tiếng Việt\x00bị lỗi")
        self.assertFalse(report["safe_to_publish"])
        self.assertIn(
            "unexpected_control_characters",
            [issue["code"] for issue in report["issues"]],
        )

    def test_punctuation_and_repeated_spaces_are_reported_without_auto_rewrite(self):
        text = "Xin chào ,  Mộc !"
        report = self.engine.inspect(text)
        codes = {issue["code"] for issue in report["issues"]}
        self.assertIn("space_before_punctuation", codes)
        self.assertIn("repeated_horizontal_space", codes)
        self.assertEqual(report["normalized_text"], text)

    def test_curated_spelling_candidates_are_suggestions_not_automatic_edits(self):
        text = "Cần chuẩn đoán, sát nhập và sản suất đúng quy trình."
        report = self.engine.inspect(text)
        self.assertEqual(len(COMMON_SPELLING_CANDIDATES), 4)
        self.assertEqual(len(report["spelling_candidates"]), 3)
        self.assertEqual(report["normalized_text"], text)
        self.assertTrue(all(
            item["policy"] == "review_in_context_do_not_auto_replace"
            for item in report["spelling_candidates"]
        ))

    def test_unknown_names_and_words_are_not_marked_as_spelling_errors(self):
        report = self.engine.inspect("Nguyễn Ái Quốc đọc Chinh Phụ Ngâm.")
        self.assertEqual(report["spelling_candidates"], [])
        self.assertTrue(report["safe_to_publish"])

    def test_non_string_input_is_rejected(self):
        with self.assertRaisesRegex(TypeError, "MUST_BE_STRING"):
            self.engine.inspect(None)

    def test_json_serialization_keeps_vietnamese_visible_and_utf8_encoded(self):
        payload = {"answer": "Tiếng Việt có dấu: Đặng, ă, ơ, ư."}
        encoded = self.engine.json_utf8(payload, indent=2)
        self.assertIsInstance(encoded, bytes)
        decoded = encoded.decode("utf-8")
        self.assertIn("Tiếng Việt", decoded)
        self.assertIn("Đặng", decoded)
        self.assertNotIn("\\u0110", decoded)
        self.assertEqual(json.loads(decoded), payload)

    def test_prepare_output_normalizes_good_text_before_publish(self):
        report = self.engine.prepare_output("Tie\u0302\u0301ng Vie\u0323\u0302t")
        self.assertFalse(report["blocked"])
        self.assertEqual(report["output_text"], "Tiếng Việt")
        self.assertEqual(report["output_text"], normalize_vietnamese_text(report["output_text"]))


if __name__ == "__main__":
    unittest.main()
