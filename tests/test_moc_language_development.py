import unittest

from moc.agent.language_development import VietnameseAlphabetTutor


class VietnameseAlphabetTutorTests(unittest.TestCase):
    def setUp(self):
        self.tutor = VietnameseAlphabetTutor()

    def test_vietnamese_alphabet_has_29_unique_letters(self):
        letters = [item["letter"] for item in self.tutor.alphabet()]
        self.assertEqual(len(letters), 29)
        self.assertEqual(len(set(letters)), 29)
        self.assertEqual(letters[0], "a")
        self.assertEqual(letters[-1], "y")

    def test_lesson_teaches_one_letter_at_a_time(self):
        lesson = self.tutor.lesson(1)
        self.assertEqual(lesson["letter"], "a")
        self.assertEqual(lesson["lesson_number"], 1)
        self.assertEqual(lesson["total_letters"], 29)
        self.assertIn("Tên chữ và âm", lesson["note"])

    def test_identify_normalizes_unicode(self):
        self.assertEqual(self.tutor.identify("Đ")["name"], "đê")
        self.assertEqual(self.tutor.identify("Ê")["kind"], "vowel")

    def test_beginner_blending_builds_ba_and_me(self):
        self.assertEqual(self.tutor.blend("b", "a")["syllable"], "ba")
        self.assertEqual(self.tutor.blend("m", "e")["syllable"], "me")

    def test_blending_applies_vietnamese_tone_marks(self):
        self.assertEqual(self.tutor.blend("b", "a", "sắc")["syllable"], "bá")
        self.assertEqual(self.tutor.blend("m", "e", "huyền")["syllable"], "mè")
        self.assertEqual(self.tutor.blend("b", "a", "nặng")["syllable"], "bạ")

    def test_unknown_letters_and_unsupported_patterns_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "LETTER_UNKNOWN"):
            self.tutor.identify("w")
        with self.assertRaisesRegex(ValueError, "ONSET_NOT_YET_TAUGHT"):
            self.tutor.blend("tr", "a")
        with self.assertRaisesRegex(ValueError, "VOWEL_NOT_YET_TAUGHT"):
            self.tutor.blend("b", "ă")

    def test_letter_check_does_not_claim_mastery_or_advance(self):
        result = self.tutor.check_letter("a", "a")
        self.assertTrue(result["correct"])
        self.assertFalse(result["advance_automatically"])
        self.assertFalse(self.tutor.check_letter("a", "b")["correct"])

    def test_invalid_lesson_position_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "OUT_OF_RANGE"):
            self.tutor.lesson(30)


if __name__ == "__main__":
    unittest.main()
