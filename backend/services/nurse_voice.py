"""Natural speech for the assistant, using Gemini's text-to-speech voices."""
import base64
import io
import logging
import os
import wave
from collections import OrderedDict

import requests

from chatbot.llm_client import GEMINI_API_KEY

logger = logging.getLogger("Medisync.NurseVoice")

MODEL = os.getenv("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
VOICE = os.getenv("NURSE_VOICE", "Sulafat")  # a warm voice
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
STYLE = "Say this warmly and gently, like a kind nurse speaking to a patient, at a relaxed pace:"

_cache: "OrderedDict[str, bytes]" = OrderedDict()  # repeated phrases such as greetings
_CACHE_SIZE = 40


def _wav(pcm: bytes, rate: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(rate)
        f.writeframes(pcm)
    return out.getvalue()


def synthesize(text: str) -> bytes:
    """Return WAV audio. Raises on any provider failure so the app can fall back."""
    if text in _cache:
        _cache.move_to_end(text)
        return _cache[text]
    response = requests.post(
        URL,
        headers={"x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json"},
        json={
            "contents": [{"parts": [{"text": f"{STYLE} {text}"}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}},
            },
        },
        timeout=25,
    )
    response.raise_for_status()
    part = response.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
    mime = part.get("mimeType", "")
    rate = int(mime.split("rate=")[1].split(";")[0]) if "rate=" in mime else 24000
    audio = _wav(base64.b64decode(part["data"]), rate)
    _cache[text] = audio
    while len(_cache) > _CACHE_SIZE:
        _cache.popitem(last=False)
    return audio
