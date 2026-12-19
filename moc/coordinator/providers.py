"""Small standard-library clients for Gemini and Groq APIs."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request


class ProviderError(RuntimeError):
    pass


def _post_json(
    url: str, payload: dict, headers: dict[str, str], timeout: int,
    secret: str = "", provider: str = "AI provider", max_attempts: int = 3,
) -> dict:
    """POST JSON with bounded retries for transient provider/network failures."""
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        url, data=data, headers={**headers, "Content-Type": "application/json"},
        method="POST",
    )
    transient_statuses = {408, 409, 425, 429, 500, 502, 503, 504}
    for attempt in range(max(1, max_attempts)):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read().decode("utf-8")
                return json.loads(raw)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:2000]
            if secret:
                detail = detail.replace(secret, "[REDACTED]")
            quota_exhausted = exc.code == 429 and (
                "RESOURCE_EXHAUSTED" in detail or "quota" in detail.lower()
            )
            if exc.code in transient_statuses and not quota_exhausted and attempt + 1 < max_attempts:
                retry_after = exc.headers.get("Retry-After") if exc.headers else None
                try:
                    delay = min(15, max(1, int(retry_after))) if retry_after else min(8, 2 ** attempt)
                except (TypeError, ValueError):
                    delay = min(8, 2 ** attempt)
                time.sleep(delay)
                continue
            raise ProviderError(f"{provider} HTTP {exc.code}: {detail}") from None
        except (urllib.error.URLError, TimeoutError) as exc:
            if attempt + 1 < max_attempts:
                time.sleep(min(8, 2 ** attempt))
                continue
            reason = getattr(exc, "reason", None)
            safe_reason = str(reason or type(exc).__name__)
            if secret:
                safe_reason = safe_reason.replace(secret, "[REDACTED]")
            raise ProviderError(f"Không thể gọi {provider}: {safe_reason}") from None
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise ProviderError(f"{provider} trả về JSON/UTF-8 không hợp lệ: {type(exc).__name__}") from None
    raise ProviderError(f"{provider}: hết số lần thử.")


def _gemini_text(result: dict) -> str:
    """Extract candidate text and explain blocked/empty responses without leaking data."""
    candidates = result.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        feedback = result.get("promptFeedback")
        reason = feedback.get("blockReason") if isinstance(feedback, dict) else None
        suffix = f"; prompt block reason: {reason}" if reason else "; response has no candidates"
        raise ProviderError("Gemini không trả về candidate văn bản" + suffix)

    candidate = candidates[0]
    if not isinstance(candidate, dict):
        raise ProviderError("Gemini trả về candidate không hợp lệ.")
    finish = candidate.get("finishReason")
    if finish == "MAX_TOKENS":
        raise ProviderError("Gemini finishReason=MAX_TOKENS: đã chạm giới hạn maxOutputTokens; nội dung bị cắt và không được chấp nhận là báo cáo hoàn chỉnh.")

    content = candidate.get("content")
    parts = content.get("parts") if isinstance(content, dict) else None
    if isinstance(parts, list):
        chunks = [
            part["text"] for part in parts
            if isinstance(part, dict) and part.get("thought") is not True
            and isinstance(part.get("text"), str) and part.get("text").strip()
        ]
        text = "\n".join(chunks).strip()
        if text:
            return text

    if isinstance(finish, str):
        raise ProviderError(
            "Gemini không tạo nội dung văn bản; finishReason=" + finish
        )
    raise ProviderError("Gemini trả về candidate nhưng không có phần văn bản hợp lệ.")


class GeminiAgent:
    name = "Gemini"

    def __init__(self, api_key: str, model: str, timeout: int = 90):
        self.api_key, self.model, self.timeout = api_key, model, timeout

    def generate(self, prompt: str, system: str = "") -> str:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            + urllib.parse.quote(self.model, safe="") + ":generateContent"
        )
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 8192},
        }
        if system:
            payload["systemInstruction"] = {"parts": [{"text": system}]}
        result = _post_json(
            url,
            payload,
            {"x-goog-api-key": self.api_key}, self.timeout, self.api_key, "Gemini",
        )
        return _gemini_text(result)


class GroqAgent:
    name = "Groq"

    def __init__(self, api_key: str, model: str, timeout: int = 90):
        self.api_key, self.model, self.timeout = api_key, model, timeout

    def generate(self, prompt: str, system: str = "") -> str:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})
        result = _post_json(
            "https://api.groq.com/openai/v1/chat/completions",
            {"model": self.model, "messages": messages, "temperature": 0.2, "max_tokens": 2048},
            {"Authorization": "Bearer " + self.api_key}, self.timeout, self.api_key, "Groq",
        )
        try:
            content = result["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError("empty response")
            return content.strip()
        except (KeyError, IndexError, TypeError, ValueError):
            raise ProviderError("Groq trả về cấu trúc hoặc nội dung không hợp lệ.") from None
