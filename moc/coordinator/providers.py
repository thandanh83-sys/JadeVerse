"""Small standard-library clients for Gemini and Groq APIs."""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
import time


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
            if exc.code in transient_statuses and attempt + 1 < max_attempts:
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
            # Do not include request URLs: Gemini credentials must never appear in logs.
            reason = getattr(exc, "reason", None)
            safe_reason = str(reason or type(exc).__name__)
            if secret:
                safe_reason = safe_reason.replace(secret, "[REDACTED]")
            raise ProviderError(f"Không thể gọi {provider}: {safe_reason}") from None
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise ProviderError(f"{provider} trả về JSON/UTF-8 không hợp lệ: {type(exc).__name__}") from None
    raise ProviderError(f"{provider}: hết số lần thử.")


class GeminiAgent:
    name = "Gemini"

    def __init__(self, api_key: str, model: str, timeout: int = 90):
        self.api_key, self.model, self.timeout = api_key, model, timeout

    def generate(self, prompt: str, system: str = "") -> str:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            + urllib.parse.quote(self.model, safe="") + ":generateContent"
        )
        parts = ([{"text": system + "\n\n"}] if system else []) + [{"text": prompt}]
        result = _post_json(
            url,
            {"contents": [{"role": "user", "parts": parts}],
             "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048}},
            {"x-goog-api-key": self.api_key}, self.timeout, self.api_key, "Gemini",
        )
        try:
            text = "".join(
                part.get("text", "")
                for part in result["candidates"][0]["content"]["parts"]
            ).strip()
            if not text:
                raise ValueError("empty response")
            return text
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise ProviderError("Gemini trả về cấu trúc hoặc nội dung không hợp lệ.") from None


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
