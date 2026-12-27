"""Vietnamese orthography and Unicode integrity safeguards for Mộc.

The module preserves original wording, normalizes canonical Unicode text to NFC,
and flags suspicious encoding. It is intentionally not a comprehensive spell
checker: unknown words, names, regional forms, quotations and historical forms
must not be auto-corrected without evidence or editorial review.
"""
from __future__ import annotations

import json
import re
import unicodedata
from typing import Any


VIETNAMESE_ALPHABET = tuple("a ă â b c d đ e ê g h i k l m n o ô ơ p q r s t u ư v x y".split())
TONE_NAMES = ("ngang", "sắc", "huyền", "hỏi", "ngã", "nặng")
TONE_MARKS = {
    "ngang": "",
    "sắc": "\u0301",
    "huyền": "\u0300",
    "hỏi": "\u0309",
    "ngã": "\u0303",
    "nặng": "\u0323",
}

# Strong, common byte-misdecoding signatures in Vietnamese UTF-8 text.
# These are diagnostics only; the program never guesses a reverse encoding.
MOJIBAKE_SIGNATURES = (
    "Ã¡", "Ã ", "Ã£", "Ã¢", "Ãª", "Ã¨", "Ã¬", "Ã³", "Ã´", "Ãµ",
    "Ã¹", "Ãº", "Ã½", "Ä‘", "Äƒ", "Æ¡", "Æ°", "áº", "á»",
    "â€™", "â€œ", "â€", "â€“", "â€”", "Â ",
)
HIGH_CONFIDENCE_MOJIBAKE_SIGNATURES = ("Ä‘", "Äƒ", "Æ¡", "Æ°", "áº", "á»", "â€", "Â ")

# Conservative, common spelling candidates. Suggestions are never applied
# automatically because quoted text, names and context can change interpretation.
COMMON_SPELLING_CANDIDATES = (
    ("chuẩn đoán", "chẩn đoán"),
    ("sát nhập", "sáp nhập"),
    ("sản suất", "sản xuất"),
    ("xắp xếp", "sắp xếp"),
)

_PUNCTUATION_SPACE = re.compile(r"[ \t]+([,.;:!?])")
_REPEATED_HORIZONTAL_SPACE = re.compile(r"[ \t]{2,}")
_WORD = re.compile(r"\w+", re.UNICODE)


def normalize_vietnamese_text(value: str) -> str:
    """Return display text in canonical NFC without stripping Vietnamese marks."""
    if not isinstance(value, str):
        raise TypeError("MOC_VI_TEXT_MUST_BE_STRING")
    # Strict encoding rejects unpaired UTF-16 surrogate code points.
    value.encode("utf-8", errors="strict")
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    if text.startswith("\ufeff"):
        text = text[1:]
    return unicodedata.normalize("NFC", text)


class VietnameseWritingEngine:
    """Unicode-safe Vietnamese writing checks and conservative orthography review."""

    version = "moc.vietnamese-writing.v1"

    def profile(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "alphabet": list(VIETNAMESE_ALPHABET),
            "alphabet_count": len(VIETNAMESE_ALPHABET),
            "tone_names": list(TONE_NAMES),
            "canonical_unicode_form": "NFC",
            "text_encoding": "UTF-8",
            "preserve_vietnamese_diacritics": True,
            "preserve_d_distinction": True,
            "remove_diacritics_from_display_text": False,
            "auto_decode_mojibake": False,
            "auto_correct_spelling": False,
            "dictionary_coverage": "limited_curated_common_error_candidates_not_a_complete_dictionary",
            "unknown_word_policy": "unknown_names_terms_regional_forms_and_historical_spellings_are_not_auto_marked_wrong",
            "rules": [
                "Giữ đúng 29 chữ cái tiếng Việt, gồm đ; không thay đ bằng d.",
                "Giữ đủ dấu thanh và dấu phụ của chữ cái; không xóa dấu trong văn bản hiển thị.",
                "Dùng Unicode NFC và mã hóa UTF-8 nghiêm ngặt.",
                "Tách từ/tiếng bằng khoảng trắng theo chính tả tiếng Việt; không tự ghép hoặc tách từ khi chưa đủ ngữ cảnh.",
                "Viết hoa đầu câu và tên riêng theo ngữ cảnh; giữ nguyên cách viết tên riêng có nguồn.",
                "Không tự giải mã chuỗi nghi lỗi vì không thể biết chắc bảng mã gốc.",
                "Không tự sửa từ lạ, tên riêng, trích dẫn hoặc văn bản cổ.",
            ],
            "retrieval_boundary": "The existing accent-folded search normalizer is retrieval-only and must never be used to render answers.",
        }

    @staticmethod
    def _mojibake_hits(text: str) -> list[str]:
        return [marker for marker in MOJIBAKE_SIGNATURES if marker in text]

    @staticmethod
    def _control_characters(text: str) -> list[str]:
        return sorted({
            f"U+{ord(character):04X}"
            for character in text
            if unicodedata.category(character) == "Cc"
            and character not in {"\n", "\t"}
        })

    @staticmethod
    def _spelling_candidates(text: str) -> list[dict[str, str]]:
        candidates = []
        for incorrect, suggested in COMMON_SPELLING_CANDIDATES:
            pattern = re.compile(
                rf"(?<!\w){re.escape(incorrect)}(?!\w)",
                flags=re.IGNORECASE | re.UNICODE,
            )
            if pattern.search(text):
                candidates.append({
                    "found": incorrect,
                    "suggestion": suggested,
                    "policy": "review_in_context_do_not_auto_replace",
                })
        return candidates

    def inspect(self, value: str) -> dict[str, Any]:
        """Inspect text and return a normalized copy plus conservative diagnostics."""
        if not isinstance(value, str):
            raise TypeError("MOC_VI_TEXT_MUST_BE_STRING")

        issues: list[dict[str, str]] = []
        try:
            value.encode("utf-8", errors="strict")
        except UnicodeEncodeError:
            return {
                "version": self.version,
                "status": "invalid_unicode",
                "normalized_text": "",
                "safe_to_publish": False,
                "needs_manual_review": True,
                "utf8_round_trip": False,
                "issues": [{
                    "code": "unpaired_surrogate",
                    "severity": "error",
                    "message": "Văn bản chứa mã Unicode không thể mã hóa UTF-8 hợp lệ.",
                }],
                "spelling_candidates": [],
            }

        text = value.replace("\r\n", "\n").replace("\r", "\n")
        if text.startswith("\ufeff"):
            text = text[1:]
            issues.append({
                "code": "leading_bom_removed",
                "severity": "info",
                "message": "Đã bỏ BOM ở đầu văn bản.",
            })

        normalized = unicodedata.normalize("NFC", text)
        if normalized != text:
            issues.append({
                "code": "unicode_not_nfc",
                "severity": "info",
                "message": "Đã chuẩn hóa chuỗi Unicode tương đương về NFC; dấu tiếng Việt được giữ nguyên.",
            })

        if "\ufffd" in normalized:
            issues.append({
                "code": "replacement_character",
                "severity": "error",
                "message": "Có ký tự thay thế U+FFFD; cần lấy lại văn bản từ nguồn gốc.",
            })

        mojibake_hits = self._mojibake_hits(normalized)
        if mojibake_hits:
            severity = "error" if len(mojibake_hits) >= 2 else "warning"
            issues.append({
                "code": "possible_mojibake",
                "severity": severity,
                "message": (
                    "Có dấu hiệu văn bản bị giải mã sai bảng mã. Không tự chuyển mã; "
                    "hãy đối chiếu và đọc lại tệp nguồn bằng UTF-8."
                ),
            })

        controls = self._control_characters(normalized)
        if controls:
            issues.append({
                "code": "unexpected_control_characters",
                "severity": "error",
                "message": "Văn bản chứa ký tự điều khiển không phù hợp: " + ", ".join(controls),
            })

        if _PUNCTUATION_SPACE.search(normalized):
            issues.append({
                "code": "space_before_punctuation",
                "severity": "warning",
                "message": "Có khoảng trắng thừa trước dấu câu; cần rà soát cách trình bày.",
            })
        if _REPEATED_HORIZONTAL_SPACE.search(normalized):
            issues.append({
                "code": "repeated_horizontal_space",
                "severity": "warning",
                "message": "Có nhiều khoảng trắng liên tiếp; cần rà soát cách trình bày.",
            })

        spelling_candidates = self._spelling_candidates(normalized)
        for candidate in spelling_candidates:
            issues.append({
                "code": "possible_spelling_error",
                "severity": "warning",
                "message": (
                    f"Từ/cụm '{candidate['found']}' có thể cần kiểm tra; "
                    f"gợi ý thường dùng: '{candidate['suggestion']}'."
                ),
            })

        fatal = any(issue["severity"] == "error" for issue in issues)
        review_required = (
            any(marker in normalized for marker in HIGH_CONFIDENCE_MOJIBAKE_SIGNATURES)
            or len(mojibake_hits) >= 2
        )
        status = (
            "invalid" if fatal
            else "review_required" if review_required
            else "normalized" if any(issue["severity"] == "info" for issue in issues)
            else "warning" if issues
            else "clean"
        )
        round_trip = False
        if not fatal:
            try:
                round_trip = normalized.encode("utf-8", errors="strict").decode(
                    "utf-8", errors="strict"
                ) == normalized
            except UnicodeError:
                round_trip = False
        if not round_trip and not fatal:
            issues.append({
                "code": "utf8_round_trip_failed",
                "severity": "error",
                "message": "Không thể xác nhận vòng mã hóa/giải mã UTF-8.",
            })
            fatal = True
            status = "invalid"

        return {
            "version": self.version,
            "status": status,
            "normalized_text": normalized,
            "safe_to_publish": not fatal and not review_required,
            "needs_manual_review": fatal or review_required,
            "utf8_round_trip": round_trip,
            "utf8_byte_length": len(normalized.encode("utf-8")) if not fatal else None,
            "issues": issues,
            "spelling_candidates": spelling_candidates,
            "spelling_scope": "advisory_only_not_a_complete_vietnamese_dictionary",
        }

    def prepare_output(self, value: str) -> dict[str, Any]:
        """Normalize valid output; fail closed on invalid Unicode or likely mojibake."""
        report = self.inspect(value)
        if report["safe_to_publish"]:
            report["output_text"] = report["normalized_text"]
            report["blocked"] = False
        else:
            report["output_text"] = (
                "Mộc phát hiện văn bản có dấu hiệu lỗi Unicode hoặc lỗi mã hóa. "
                "Nội dung chưa được xuất; cần kiểm tra lại nguồn gốc bằng UTF-8."
            )
            report["blocked"] = True
        return report

    def json_utf8(self, value: Any, *, indent: int | None = None) -> bytes:
        """Serialize JSON as readable UTF-8 and reject invalid Unicode."""
        serialized = json.dumps(
            value, ensure_ascii=False, allow_nan=False, indent=indent
        )
        return serialized.encode("utf-8", errors="strict")
