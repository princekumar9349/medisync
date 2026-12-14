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
#   GEMINI_MODEL        backup for chat and voice when Groq fails
#   GEMINI_SCAN_MODELS  prescription photos, tried in order until one answers
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
# Lite models read a prescription in 3-5 s. The "thinking" flash models took 40-75 s in testing,
# longer than the app waits, which made scans fail.
GEMINI_SCAN_MODELS = [m.strip() for m in os.getenv(
    "GEMINI_SCAN_MODELS", "gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-flash-lite-latest"
).split(",") if m.strip()]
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


# Groq answers chat and voice first: under a second in testing.
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_STT_MODEL = os.getenv("GROQ_STT_MODEL", "whisper-large-v3")  # better Hindi than -turbo
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_STT_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
_AUDIO_EXT = {"audio/mp4": "m4a", "audio/m4a": "m4a", "audio/wav": "wav", "audio/x-wav": "wav",
              "audio/webm": "webm", "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/ogg": "ogg"}

def _clean_json(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```json"): raw = raw[7:]
    elif raw.startswith("```"): raw = raw[3:]
    if raw.endswith("```"): raw = raw[:-3]
    return raw.strip()

def call_groq(system_prompt: str, user_text: str, temperature: float = 0.3, expect_json: bool = False) -> Optional[dict | str]:
    """Single-shot call to Groq. Raises on failure so callers can fall back."""
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY missing")
    if expect_json and "json" not in system_prompt.lower():
        system_prompt += "\nReply with a single JSON object."
    payload = {
        "model": GROQ_MODEL,
        "temperature": temperature,
        "max_completion_tokens": 2000,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_text or "Proceed."},
        ],
    }
    if GROQ_MODEL.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"
    if expect_json:
        payload["response_format"] = {"type": "json_object"}
    resp = requests.post(GROQ_API_URL, headers={"Authorization": f"Bearer {GROQ_API_KEY}"}, json=payload, timeout=15)
    resp.raise_for_status()
    content = resp.json()["choices"][0]["message"]["content"]
    if not content:
        raise ValueError("Empty reply from Groq")
    return json.loads(_clean_json(content)) if expect_json else content.strip()


def call_llm(system_prompt: str, user_text: str, temperature: float = 0.3, expect_json: bool = False) -> Optional[dict | str]:
    """Groq first, Gemini if Groq is unavailable. Raises only when both fail."""
    try:
        return call_groq(system_prompt, user_text, temperature=temperature, expect_json=expect_json)
    except Exception as e:
        logger.warning(f"Groq failed ({type(e).__name__} {_status(e)}); using Gemini.")
        return call_gemini(system_prompt, user_text, temperature=temperature, expect_json=expect_json)


def _status(error: Exception) -> str:
    """HTTP status for logs. Never log the exception text: it can carry request details."""
    return str(getattr(getattr(error, "response", None), "status_code", ""))


def call_gemini_scan(prompt: str, images: list, mime_type: str = "image/jpeg") -> dict:
    """Read prescription photos, moving to the next model if one is closed, busy or slow."""
    import base64
    if not GEMINI_API_KEY:
        raise ValueError("GEMINI_API_KEY missing")
    parts = [{"text": prompt}] + [
        {"inlineData": {"mimeType": mime_type, "data": base64.b64encode(image).decode("utf-8")}} for image in images
    ]
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 8192, "responseMimeType": "application/json"},
    }
    last_error: Exception = RuntimeError("No scan model configured")
    for model in GEMINI_SCAN_MODELS:
        try:
            resp = post_with_retry(gemini_url(model), payload, timeout=30, attempts=1)
            resp.raise_for_status()
            answer = resp.json()["candidates"][0]["content"]["parts"]
            return json.loads(_clean_json("".join(p.get("text", "") for p in answer if not p.get("thought"))))
        except Exception as e:
            last_error = e
            logger.warning(f"Scan model {model} failed ({type(e).__name__} {_status(e)}).")
    raise last_error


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

def _transcribe_groq(audio_bytes: bytes, mime_type: str) -> str:
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY missing")
    extension = _AUDIO_EXT.get(mime_type, "m4a")
    resp = requests.post(
        GROQ_STT_URL,
        headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
        files={"file": (f"voice.{extension}", audio_bytes, mime_type)},
        data={"model": GROQ_STT_MODEL, "response_format": "verbose_json", "temperature": "0"},
        timeout=20,
    )
    resp.raise_for_status()
    data = resp.json()
    # Whisper invents words ("Thank you") for silence: drop text it rates as probably not speech
    segments = data.get("segments") or []
    if segments and all(s.get("no_speech_prob", 0) > 0.6 for s in segments):
        return ""
    return str(data.get("text") or "").strip()


def transcribe_audio(audio_bytes: bytes, mime_type: str = "audio/mp4") -> str:
    """Speech to text: Groq Whisper, then Gemini. Returns "" when nothing intelligible was said."""
    try:
        return _transcribe_groq(audio_bytes, mime_type)
    except Exception as e:
        logger.warning(f"Groq speech-to-text failed ({type(e).__name__} {_status(e)}); using Gemini.")
    result = call_gemini_vision(
        'Transcribe the speech in this audio exactly (English, Hindi or Hinglish). '
        'Return JSON {"transcript": "..."} and use an empty string if there is no speech.',
        audio_bytes,
        mime_type,
    )
    return str((result or {}).get("transcript") or "").strip()
