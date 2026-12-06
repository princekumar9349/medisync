import os
import json
import time
import requests
import logging
from typing import Optional

logger = logging.getLogger("Medisync.LLMProvider")

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
# Specific model names (e.g. gemini-2.5-flash) get closed to new Google accounts and then answer
# 404, so the defaults are Google's "-latest" aliases.
#   GEMINI_MODEL       chat and voice: needs to be fast
#   GEMINI_SCAN_MODEL  prescription photos: accuracy matters more than speed
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
GEMINI_SCAN_MODEL = os.getenv("GEMINI_SCAN_MODEL", "gemini-flash-latest")
_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"


def gemini_url(model: str) -> str:
    return f"{_BASE_URL}/{model}:generateContent"


GEMINI_API_URL = gemini_url(GEMINI_MODEL)


def post_with_retry(url: str, payload: dict, timeout: int, attempts: int = 3) -> requests.Response:
    """POST to Gemini, retrying briefly when Google is busy (429/500/503)."""
    headers = {"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY}
    for attempt in range(attempts):
        resp = requests.post(url, headers=headers, json=payload, timeout=timeout)
        if resp.status_code not in (429, 500, 503) or attempt == attempts - 1:
            return resp
        time.sleep(1.5 * (attempt + 1))
    return resp


GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = "llama-3.3-70b-versatile"
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"

def _clean_json(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```json"): raw = raw[7:]
    elif raw.startswith("```"): raw = raw[3:]
    if raw.endswith("```"): raw = raw[:-3]
    return raw.strip()

def call_groq(system_prompt: str, user_text: str, temperature: float = 0.3, expect_json: bool = False) -> Optional[dict | str]:
    """Single-shot call to Groq. Exposes exceptions to the Gateway.
    NOTE: Groq models have been decommissioned for this account. Re-routing all calls to Gemini.
    """
    logger.warning("Routing call_groq to call_gemini because Groq models are decommissioned.")
    return call_gemini(system_prompt, user_text, temperature=temperature, expect_json=expect_json)

def call_gemini(
    system_prompt: str,
    user_text: str,
    temperature: float = 0.0,
    expect_json: bool = True,
) -> Optional[dict | str]:
    """Single-shot call to Gemini text model. Exposes exceptions to the Gateway."""
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY missing")

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": f"{system_prompt}\n\n---\n\n{user_text}"}
                ]
            }
        ],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": 2048,
        },
    }

    if expect_json:
        payload["generationConfig"]["responseMimeType"] = "application/json"

    resp = post_with_retry(GEMINI_API_URL, payload, timeout=25)
    resp.raise_for_status()
    data = resp.json()
    
    raw_content = data["candidates"][0]["content"]["parts"][0]["text"]

    if expect_json:
        cleaned = _clean_json(raw_content)
        return json.loads(cleaned)
    else:
        return raw_content

def call_gemini_vision(
    system_prompt: str,
    image_bytes: bytes,
    mime_type: str = "image/jpeg",
    model: Optional[str] = None,
) -> Optional[dict]:
    """Single-shot call to Gemini Vision model. Exposes exceptions to the Gateway."""
    import base64
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY missing")

    img_b64 = base64.b64encode(image_bytes).decode("utf-8")
    payload = {
        "contents": [{"parts": [{"text": system_prompt}, {"inlineData": {"mimeType": mime_type, "data": img_b64}}] }],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 4096, "responseMimeType": "application/json"},
    }

    resp = post_with_retry(gemini_url(model or GEMINI_MODEL), payload, timeout=45)
    resp.raise_for_status()
    data = resp.json()
    raw_content = data["candidates"][0]["content"]["parts"][0]["text"]
    
    return json.loads(_clean_json(raw_content))

def transcribe_audio(audio_bytes: bytes, mime_type: str = "audio/mp4") -> str:
    """Speech to text with Gemini. Returns "" when nothing intelligible was said."""
    result = call_gemini_vision(
        'Transcribe the speech in this audio exactly (English, Hindi or Hinglish). '
        'Return JSON {"transcript": "..."} and use an empty string if there is no speech.',
        audio_bytes,
        mime_type,
    )
    return str((result or {}).get("transcript") or "").strip()
