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


WRITING_LESSONS = (
    {
        "id": "alphabet-and-letter-distinction",
        "title": "Bảng chữ cái và chữ đ",
        "rules": [
            "Tiếng Việt dùng 29 chữ cái cơ bản.",
            "Các chữ có dấu phụ gồm ă, â, ê, ô, ơ, ư; đ là một chữ cái riêng.",
            "Không thay đ bằng d và không xóa dấu trong văn bản hiển thị.",
        ],
        "examples": ["a, ă, â", "d và đ", "e và ê", "o, ô và ơ", "u và ư"],
        "practice": "Phân loại các chữ cái tiếng Việt có dấu phụ và giải thích vì sao đ khác d.",
        "check": "Chữ đ có thể được thay bằng chữ d mà vẫn giữ nguyên chính tả không?",
        "answer": "Không. Đ và d là hai chữ cái khác nhau.",
    },
    {
        "id": "six-tones-and-diacritics",
        "title": "Sáu thanh điệu và dấu thanh",
        "rules": [
            "Tiếng Việt có sáu thanh: ngang, sắc, huyền, hỏi, ngã, nặng.",
            "Thanh ngang không có dấu; năm thanh còn lại có dấu riêng.",
            "Dấu phụ tạo chữ ă, â, ê, ô, ơ, ư khác với dấu thanh.",
            "Không tự chuyển vị trí dấu thanh khi chưa có quy tắc và nguồn kiểm chứng.",
        ],
        "examples": ["ma, má, mà, mả, mã, mạ", "a, ă, â", "o, ô, ơ"],
        "practice": "Nêu tên sáu thanh và phân biệt dấu phụ của chữ cái với dấu thanh.",
        "check": "Thanh ngang được viết bằng dấu nào?",
        "answer": "Thanh ngang không có dấu thanh.",
    },
    {
        "id": "syllable-structure",
        "title": "Cấu tạo tiếng tiếng Việt",
        "rules": [
            "Một tiếng thường được phân tích theo âm đầu, vần và thanh điệu.",
            "Không đồng nhất một tiếng với một từ; từ có thể gồm một hoặc nhiều tiếng.",
            "Giữ đúng phần vần và dấu thanh; không tự thêm hoặc bỏ chữ.",
        ],
        "examples": ["tiếng: t + iếng + sắc", "Việt: v + iêt + nặng", "học: h + oc + nặng"],
        "practice": "Phân tích âm đầu, vần và thanh của các tiếng ba, mẹ, tiếng.",
        "check": "Một tiếng tiếng Việt thường được phân tích thành những thành phần nào?",
        "answer": "Âm đầu, vần và thanh điệu; một số tiếng không có âm đầu.",
    },
    {
        "id": "consonant-spelling-patterns",
        "title": "Tổ hợp phụ âm và quy tắc chính tả",
        "rules": [
            "Ghi nhớ các tổ hợp như ch, gh, gi, kh, ng, ngh, nh, ph, qu, th, tr.",
            "Một số quy tắc phân bố: k thường đứng trước e, ê, i; gh trước e, ê, i; ngh trước e, ê, i.",
            "Các cặp ch/tr, s/x, d/gi/r có thể gần nhau trong phát âm vùng miền; phải dựa vào từ đúng và từ điển, không đoán theo âm nghe được.",
            "Không tự sửa tên riêng, từ cổ hoặc trích dẫn nếu chưa kiểm tra nguồn.",
        ],
        "examples": ["kể, kê, kim", "ghế, ghi", "nghe, nghỉ", "chân và trân; sửa và sữa"],
        "practice": "Tìm từ điển để kiểm tra các từ có ch/tr, s/x và d/gi/r; ghi lại từ và nguồn.",
        "check": "Có thể luôn phân biệt ch/tr chỉ bằng phát âm của mọi vùng miền không?",
        "answer": "Không. Cần học chính tả của từng từ và kiểm tra từ điển đáng tin cậy.",
    },
    {
        "id": "syllable-spacing-and-word-boundaries",
        "title": "Khoảng trắng và ranh giới từ",
        "rules": [
            "Chữ Quốc ngữ thường đặt khoảng trắng giữa các tiếng.",
            "Một từ có thể gồm nhiều tiếng viết cách nhau, ví dụ học sinh và sinh viên.",
            "Không tự ghép mọi tiếng thành một chuỗi hoặc tách từ theo cảm tính.",
        ],
        "examples": ["học sinh", "sinh viên", "đất nước", "bảo vệ môi trường"],
        "practice": "Phân biệt tiếng, từ và cụm từ trong bốn ví dụ đã cho.",
        "check": "Có phải mỗi khoảng trắng luôn tương ứng với ranh giới giữa hai từ không?",
        "answer": "Không. Trong tiếng Việt, khoảng trắng thường phân cách tiếng; một từ có thể gồm nhiều tiếng.",
    },
    {
        "id": "capitalization-and-punctuation",
        "title": "Viết hoa và dấu câu",
        "rules": [
            "Viết hoa chữ cái đầu câu và tên riêng theo quy tắc phù hợp.",
            "Dùng dấu chấm, phẩy, chấm hỏi, chấm than và hai chấm đúng chức năng.",
            "Không đặt khoảng trắng trước dấu câu; thường đặt một khoảng trắng sau dấu câu khi câu tiếp tục.",
            "Giữ nguyên định dạng có chủ đích trong thơ, trích dẫn và mã nguồn.",
        ],
        "examples": ["Hôm nay trời đẹp.", "Bạn đã đọc sách chưa?", "Lan, Minh và An."],
        "practice": "Sửa khoảng trắng trước dấu câu và viết hoa đầu câu trong một đoạn văn ngắn.",
        "check": "Có đặt khoảng trắng trước dấu phẩy trong câu thông thường không?",
        "answer": "Không.",
    },
    {
        "id": "unicode-nfc-and-utf8",
        "title": "Unicode NFC và UTF-8",
        "rules": [
            "Một chữ có dấu có thể được lưu dưới dạng ký tự dựng sẵn hoặc ký tự nền cộng dấu kết hợp.",
            "Chuẩn hóa NFC giúp các chuỗi tương đương có dạng mã thống nhất.",
            "Dùng UTF-8 khi đọc và ghi tệp; giải mã nghiêm ngặt để phát hiện byte không hợp lệ.",
            "Không dùng NFKC để thay thế NFC cho văn bản tiếng Việt thông thường vì chuẩn hóa tương thích có thể làm mất phân biệt.",
            "Không tự giải mã mojibake bằng cách đoán bảng mã; phải kiểm tra tệp nguồn.",
        ],
        "examples": ["Tiếng Việt", "Đặng Thị Ánh", "ă â ê ô ơ ư"],
        "practice": "Chuẩn hóa một chuỗi có dấu kết hợp về NFC rồi kiểm tra vòng mã hóa UTF-8.",
        "check": "Dạng chuẩn hóa được dùng cho văn bản tiếng Việt hiển thị trong Mộc là gì?",
        "answer": "Unicode NFC.",
    },
    {
        "id": "proofreading-and-source-check",
        "title": "Quy trình soát lỗi trước khi xuất bản",
        "rules": [
            "Kiểm tra đủ dấu phụ, dấu thanh, chữ đ và viết hoa tên riêng.",
            "Kiểm tra chính tả từng từ bằng từ điển đáng tin cậy khi có nghi vấn.",
            "Đối chiếu tên riêng, tác phẩm cổ và trích dẫn với nguồn gốc.",
            "Phân biệt lỗi Unicode, lỗi gõ, lỗi chính tả, lỗi ngữ pháp và cách diễn đạt.",
            "Không tự sửa từ chưa biết, tên riêng hoặc dị bản khi chưa đủ dữ liệu.",
        ],
        "examples": ["chẩn đoán (không phải chuẩn đoán)", "sáp nhập (không phải sát nhập)", "sản xuất (không phải sản suất)"],
        "practice": "Soát một đoạn văn theo danh sách kiểm tra và ghi rõ các điểm chưa xác minh.",
        "check": "Khi Mộc không biết một tên riêng hoặc từ cổ, cần làm gì?",
        "answer": "Giữ nguyên, đánh dấu cần kiểm chứng và tra nguồn đáng tin cậy; không tự đoán.",
    },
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
            "lesson_count": len(WRITING_LESSONS),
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

    def lessons(self) -> list[dict[str, Any]]:
        return json.loads(json.dumps(WRITING_LESSONS, ensure_ascii=False))

    def lesson(self, lesson_id: str) -> dict[str, Any]:
        key = str(lesson_id or "").strip()
        for lesson in WRITING_LESSONS:
            if lesson["id"] == key:
                return json.loads(json.dumps(lesson, ensure_ascii=False))
        raise ValueError("MOC_VI_WRITING_LESSON_UNKNOWN")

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
