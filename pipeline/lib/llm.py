"""Provider-agnostic LLM client with disk caching."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent.parent.parent
CACHE_DIR = ROOT / ".cache" / "llm"


def _cache_key(model: str, system: str, prompt: str) -> str:
    payload = json.dumps({"model": model, "system": system, "prompt": prompt}, sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def call_llm(
    prompt: str,
    system: str = "You are a helpful assistant.",
    model: str | None = None,
    use_cache: bool = True,
    timeout: int = 30,
) -> str | None:
    """Call an OpenAI-compatible API or local Ollama if configured, with disk caching.

    Returns None when no LLM provider is configured/reachable so callers can fall back cleanly.
    """
    api_key = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("LLM_BASE_URL")
    if not base_url and os.getenv("GEMINI_API_KEY"):
        base_url = "https://generativelanguage.googleapis.com/v1beta/openai"
    elif not base_url:
        base_url = "https://api.openai.com/v1"

    resolved_model = model or os.getenv("LLM_MODEL") or (
        "gemini-2.5-flash" if os.getenv("GEMINI_API_KEY") else "gpt-4o-mini"
    )

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / f"{_cache_key(resolved_model, system, prompt)}.json"
    if use_cache and cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))["response"]

    if api_key:
        try:
            resp = requests.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": resolved_model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.3,
                },
                timeout=timeout,
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"]
            cache_file.write_text(
                json.dumps({"model": resolved_model, "response": text}, ensure_ascii=False),
                encoding="utf-8",
            )
            return text
        except Exception:
            return None

    # Try local Ollama if available
    ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
    ollama_model = os.getenv("OLLAMA_MODEL")
    if ollama_model:
        try:
            resp = requests.post(
                f"{ollama_url.rstrip('/')}/api/chat",
                json={
                    "model": ollama_model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "stream": False,
                },
                timeout=timeout,
            )
            resp.raise_for_status()
            text = resp.json()["message"]["content"]
            cache_file.write_text(
                json.dumps({"model": ollama_model, "response": text}, ensure_ascii=False),
                encoding="utf-8",
            )
            return text
        except Exception:
            return None

    return None


def parse_json_response(raw: str | None) -> dict[str, Any] | None:
    """Extract JSON object from an LLM response string."""
    if not raw:
        return None
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:]).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                return None
    return None
