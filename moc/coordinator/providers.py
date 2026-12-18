"""Small standard-library clients for Gemini and Groq APIs."""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request


class ProviderError(RuntimeError):
    pass


def _post_json(url: str, payload: dict, headers: dict[str, str], timeout: int) -> dict:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        url, data=data, headers={**headers, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:3000]
        raise ProviderError(f"HTTP {exc.code}: {detail}") from exc
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise ProviderError(f"Không thể gọi nhà cung cấp AI: {exc}") from exc


class GeminiAgent:
    name = "Gemini"

    def __init__(self, api_key: str, model: str, timeout: int = 90):
        self.api_key, self.model, self.timeout = api_key, model, timeout

    def generate(self, prompt: str, system: str = "") -> str:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            + urllib.parse.quote(self.model, safe="")
            + ":generateContent?key=" + urllib.parse.quote(self.api_key, safe="")
        )
        parts = ([{"text": system + "\n\n"}] if system else []) + [{"text": prompt}]
        result = _post_json(
            url, {"contents": [{"role": "user", "parts": parts}],
                  "generationConfig": {"temperature": 0.2}},
            {}, self.timeout,
        )
        try:
            return "".join(
                part.get("text", "")
                for part in result["candidates"][0]["content"]["parts"]
            ).strip()
        except (KeyError, IndexError, TypeError) as exc:
            raise ProviderError(f"Gemini trả về cấu trúc không hợp lệ: {result}") from exc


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
            {"model": self.model, "messages": messages, "temperature": 0.2},
            {"Authorization": "Bearer " + self.api_key}, self.timeout,
        )
        try:
            return result["choices"][0]["message"]["content"].strip()
        except (KeyError, IndexError, TypeError, AttributeError) as exc:
            raise ProviderError(f"Groq trả về cấu trúc không hợp lệ: {result}") from exc
