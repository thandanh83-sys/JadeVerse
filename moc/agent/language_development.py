"""Deterministic Vietnamese letter and syllable tutor for Mộc.

This is orthographic teaching support, not an audio/phoneme perception system.
It teaches one grapheme at a time and keeps syllable composition deliberately
limited to explicitly supported beginner patterns.
"""
from __future__ import annotations

import unicodedata
from typing import Any

# Common Vietnamese letter names. Regional classroom variants may exist.
ALPHABET: tuple[dict[str, str], ...] = (
    {"letter": "a", "name": "a", "kind": "vowel"},
    {"letter": "ă", "name": "á", "kind": "vowel"},
    {"letter": "â", "name": "ớ", "kind": "vowel"},
    {"letter": "b", "name": "bê", "kind": "consonant"},
    {"letter": "c", "name": "xê", "kind": "consonant"},
    {"letter": "d", "name": "dê", "kind": "consonant"},
    {"letter": "đ", "name": "đê", "kind": "consonant"},
    {"letter": "e", "name": "e", "kind": "vowel"},
    {"letter": "ê", "name": "ê", "kind": "vowel"},
    {"letter": "g", "name": "giê", "kind": "consonant"},
    {"letter": "h", "name": "hát", "kind": "consonant"},
    {"letter": "i", "name": "i", "kind": "vowel"},
    {"letter": "k", "name": "ca", "kind": "consonant"},
    {"letter": "l", "name": "e-lờ", "kind": "consonant"},
    {"letter": "m", "name": "em-mờ", "kind": "consonant"},
    {"letter": "n", "name": "en-nờ", "kind": "consonant"},
    {"letter": "o", "name": "o", "kind": "vowel"},
    {"letter": "ô", "name": "ô", "kind": "vowel"},
    {"letter": "ơ", "name": "ơ", "kind": "vowel"},
    {"letter": "p", "name": "pê", "kind": "consonant"},
    {"letter": "q", "name": "quy", "kind": "consonant"},
    {"letter": "r", "name": "e-rờ", "kind": "consonant"},
    {"letter": "s", "name": "ét-xì", "kind": "consonant"},
    {"letter": "t", "name": "tê", "kind": "consonant"},
    {"letter": "u", "name": "u", "kind": "vowel"},
    {"letter": "ư", "name": "ư", "kind": "vowel"},
    {"letter": "v", "name": "vê", "kind": "consonant"},
    {"letter": "x", "name": "ích-xì", "kind": "consonant"},
    {"letter": "y", "name": "i dài", "kind": "vowel"},
)

BEGINNER_ONSETS = frozenset({"b", "m"})
BEGINNER_VOWELS = frozenset({"a", "e", "i", "o", "u"})
TONES = {
    "ngang": "",
    "sắc": "\u0301",
    "huyền": "\u0300",
    "hỏi": "\u0309",
    "ngã": "\u0303",
    "nặng": "\u0323",
}
TONE_ALIASES = {
    "ngang": "ngang", "sắc": "sắc", "sac": "sắc",
    "huyền": "huyền", "huyen": "huyền",
    "hỏi": "hỏi", "hoi": "hỏi",
    "ngã": "ngã", "nga": "ngã",
    "nặng": "nặng", "nang": "nặng",
}


def _clean(value: str) -> str:
    return unicodedata.normalize("NFC", str(value or "").strip().lower())


class VietnameseAlphabetTutor:
    """A small, testable tutor for Vietnamese graphemes and beginner syllables."""

    version = "moc.vi-alphabet-tutor.v1"

    def alphabet(self) -> list[dict[str, str]]:
        return [dict(item) for item in ALPHABET]

    def profile(self) -> dict[str, Any]:
        return {"version": self.version, "modality": "orthographic_text", "total_letters": len(ALPHABET), "letter_by_letter_lessons": True, "supported_onsets": sorted(BEGINNER_ONSETS), "supported_vowels": sorted(BEGINNER_VOWELS), "supported_tones": list(TONES), "audio_perception": False, "automatic_mastery": False, "curriculum_scope": "Vietnamese alphabet and beginner syllable blending"}

    def lesson(self, position: int = 1) -> dict[str, Any]:
        if not isinstance(position, int) or isinstance(position, bool):
            raise ValueError("MOC_LANGUAGE_LESSON_POSITION_INVALID")
        if not 1 <= position <= len(ALPHABET):
            raise ValueError("MOC_LANGUAGE_LESSON_POSITION_OUT_OF_RANGE")
        item = dict(ALPHABET[position - 1])
        return {
            "version": self.version,
            "lesson_number": position,
            "total_letters": len(ALPHABET),
            "letter": item["letter"],
            "letter_name": item["name"],
            "kind": item["kind"],
            "learning_goal": "Nhận diện mặt chữ và gọi đúng tên chữ.",
            "note": "Tên chữ và âm dùng khi ghép tiếng là hai khái niệm khác nhau.",
            "mastery_required": "Người học tự đọc đúng và phân biệt được chữ này.",
        }

    def identify(self, letter: str) -> dict[str, str]:
        value = _clean(letter)
        for index, item in enumerate(ALPHABET, start=1):
            if value == item["letter"]:
                return {"letter": item["letter"], "name": item["name"],
                        "kind": item["kind"], "position": str(index)}
        raise ValueError("MOC_LANGUAGE_LETTER_UNKNOWN")

    def blend(self, onset: str, vowel: str, tone: str = "ngang") -> dict[str, str]:
        """Compose only beginner CV syllables whose rules are explicitly enabled."""
        initial = _clean(onset)
        nucleus = _clean(vowel)
        tone_key = TONE_ALIASES.get(_clean(tone))
        if initial not in BEGINNER_ONSETS:
            raise ValueError("MOC_LANGUAGE_ONSET_NOT_YET_TAUGHT")
        if nucleus not in BEGINNER_VOWELS:
            raise ValueError("MOC_LANGUAGE_VOWEL_NOT_YET_TAUGHT")
        if tone_key is None:
            raise ValueError("MOC_LANGUAGE_TONE_UNKNOWN")
        combining_tone = TONES[tone_key]
        syllable = unicodedata.normalize("NFC", nucleus + combining_tone)
        return {
            "onset": initial,
            "vowel": nucleus,
            "tone": tone_key,
            "syllable": initial + syllable,
            "rule": "phụ âm đầu + nguyên âm + thanh điệu",
            "scope": "beginner_cv_only",
        }

    def check_letter(self, letter: str, learner_answer: str) -> dict[str, Any]:
        expected = self.identify(letter)
        answer = _clean(learner_answer)
        correct = answer in {expected["letter"], expected["name"]}
        return {
            "correct": correct,
            "letter": expected["letter"],
            "expected_name": expected["name"],
            "feedback": "Đúng." if correct else "Chưa đúng; hãy xem lại tên chữ.",
            "advance_automatically": False,
        }
