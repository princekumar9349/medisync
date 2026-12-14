"""
voice_assistant.py — MEDISYNC CORE AI Voice Processing Endpoint
POST /voice-ai/process

Flow:
  1. Receive audio file from mobile app
  2. Groq Whisper transcribes it, then Groq answers (Gemini is the backup)
  3. Return structured JSON action to mobile
"""

import asyncio
import base64
import os
import json
import re
import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException

from pydantic import BaseModel, Field

from services import nurse_voice
from services.auth_service import get_current_user, require_patient
from chatbot.llm_client import call_llm, transcribe_audio
from db.database import get_digital_prescriptions, get_prescriptions
from core.schemas import TokenData
from security.rate_limit import RateLimiter

router = APIRouter(tags=["Voice AI Processor"])
MAX_AUDIO_BYTES = 10 * 1024 * 1024
IST = timezone(timedelta(hours=5, minutes=30))
logger = logging.getLogger("Medisync.VoiceAI.Processor")

# ── Fetch user medicines from DB ───────────────────────────────────────────────
def _get_user_medicines(user_id: str) -> list:
    try:
        rx_col = get_prescriptions()
        if rx_col is None:
            return []
        docs = list(rx_col.find({"user_id": user_id, "is_active": {"$ne": False}}, {"medicines": 1}))
        medicines = []
        for doc in docs:
            for med in doc.get("medicines", []):
                medicines.append({
                    "name":      med.get("name", "?"),
                    "dosage":    med.get("dosage", "?"),
                    "morning":   med.get("morning", False),
                    "afternoon": med.get("afternoon", False),
                    "night":     med.get("night", False),
                    "instructions": med.get("instructions", ""),
                })
        logger.info(f"[VoiceAI] Loaded {len(medicines)} medicines for user {user_id}")
        return medicines
    except Exception as e:
        logger.warning(f"[VoiceAI] Could not fetch medicines: {e}")
        return []


def _get_stopped_medicines(user_id: str) -> list:
    col = get_digital_prescriptions()
    if col is None:
        return []
    return [
        f"{m['name']} (stopped {m['stopped_on']}: {m.get('stop_reason', '')})"
        for doc in col.find({"patient_id": user_id}, {"medicines": 1}).sort("created_at", -1).limit(10)
        for m in doc.get("medicines", []) if m.get("stopped_on")
    ]


# ── MEDISYNC CORE AI System Prompt ────────────────────────────────────────────
def _build_core_ai_prompt(medicines: list, history: list, stopped: list | None = None) -> str:
    stopped_list = "\n".join(f"  - {s}" for s in stopped or []) or "  (none)"
    med_list = "\n".join(
        f"  - {m.get('name','?')} | {m.get('dosage','?')} | "
        f"Morning:{m.get('morning',False)} Afternoon:{m.get('afternoon',False)} Night:{m.get('night',False)}"
        f" | {m.get('instructions','')}"
        for m in medicines
    ) or "  (No medicines loaded)"

    now_str = datetime.now(IST).strftime("%I:%M %p, %A")

    history_str = ""
    if history:
        lines = []
        for h in [x for x in history if isinstance(x, dict)][-4:]:
            lines.append(f"User: {h.get('user','')}")
            lines.append(f"Assistant: {h.get('assistant','')}")
        history_str = "RECENT CONVERSATION:\n" + "\n".join(lines) + "\n\n"

    return f"""You are Asha, a caring nurse inside the MediSync app. You are an AI assistant and say so honestly if asked.

Current Time (India): {now_str}

{history_str}PATIENT'S CURRENT MEDICINES:
{med_list}

MEDICINES THE DOCTOR HAS STOPPED (the patient must NOT take these):
{stopped_list}

HOW YOU SPEAK:
- Like a kind, patient nurse talking in person. Warm, respectful ("ji" when speaking Hindi), never robotic.
- Reply in the language of the user's latest words. If they used English, reply ONLY in English.
  If Hindi, reply in Hindi (Devanagari). Use Hinglish only when the user mixed Hindi and English.
- At most 2 or 3 short sentences. Everyday words that both an elderly person and a young adult understand.
- No lists, no markdown, no emojis, no abbreviations: the reply is read aloud.
- If the user feels unwell, show care first, then ask one simple follow-up question.

MEMORY RULES:
- Use conversation history to resolve pronouns: "usko", "usme", "wahi medicine", etc.

AUTHORIZED ACTIONS:
  [MEDICATION] show_medicines, next_medicine, missed_medicines, medicine_details, medicine_reminder_help
  [PILLBOX] navigate_screen with screen "pillbox" to mark a dose
  [NAVIGATION] navigate_screen → screens: home, history, pillbox, medicines, prescriptions, scan, chat, profile, analytics, notifications, symptoms, settings, caregiver_settings, privacy, calling_settings
  [CHAT] open_chat
  [SYMPTOM] show_symptoms (use navigate_screen with screen "symptoms" to report one)
  [EMERGENCY] emergency_alert, sos_mode
  [ANALYTICS] show_adherence, show_analytics
  [MISC] answer, clarify

HEALTHCARE SAFETY:
1. NEVER invent medicines, doses or schedules.
2. You can only answer and open screens. NEVER say you noted, saved, recorded, sent or reminded anything.
   Instead say you are opening the right screen so the patient can do it.
3. NEVER diagnose or change a dose. Advise speaking to the doctor.
4. For chest pain, trouble breathing, heavy bleeding, fainting or thoughts of self-harm: use action emergency_alert and tell them to call 112 now.
5. Ask a clarifying question if confidence is below 0.60.

CONFIDENCE: >0.90 proceed | 0.75-0.89 proceed | 0.60-0.74 clarify if critical | <0.60 MUST clarify

STRICT JSON OUTPUT ONLY — no markdown, no explanation outside JSON:
{{"action":"<action>","screen":"<screen_or_null>","slot":<number_or_null>,"medicine":"<medicine_or_null>","payload":<object_or_null>,"response":"<what Asha says aloud>","confidence":<0.0-1.0>,"priority":"<low|medium|high|critical>","requires_confirmation":<bool>}}""".strip()

# ── CORE AI: hear and decide in one request ────────────────────────────────────
AUDIO_MIME = {".m4a": "audio/mp4", ".mp4": "audio/mp4", ".wav": "audio/wav", ".mp3": "audio/mp3", ".webm": "audio/webm"}


def _clarify(message: str, transcript: str = "") -> dict:
    return {
        "action": "clarify", "screen": None, "slot": None, "medicine": None,
        "payload": None, "confidence": 0.0, "priority": "low",
        "response": message, "transcript": transcript, "requires_confirmation": False,
    }


_HINGLISH = re.compile(
    r"\b(hai|hain|nahi|nahin|kya|kab|kaise|mera|meri|mere|mujhe|dawa|dawai|aaj|kal|abhi|karo|karna|leni|lena|"
    r"batao|dikhao|kholo|bhejo|ho|raha|rahi|thoda|bahut)\b", re.IGNORECASE)


def _reply_language(text: str) -> str:
    """Say which language to answer in; the model drifts to Hinglish otherwise."""
    if re.search(r"[\u0900-\u097F]", text):
        return "Reply in Hindi, in Devanagari script."
    if _HINGLISH.search(text):
        return "Reply in simple Hinglish (Hindi written in English letters)."
    return "Reply in plain English only. Do not use any Hindi words."


def _ask_model(user_id: str, history: list, audio: bytes | None = None, mime_type: str = "", text: str = "") -> dict:
    """Speech is transcribed first; then one model call with the patient's context."""
    try:
        if audio is not None:
            text = transcribe_audio(audio, mime_type)
        if not text.strip():
            return _clarify("Sorry ji, I could not hear you. Could you please say that again?")
        prompt = _build_core_ai_prompt(_get_user_medicines(user_id), history, _get_stopped_medicines(user_id))
        action = call_llm(prompt, f"The user says: {text}\n\n{_reply_language(text)}", temperature=0.4, expect_json=True)
    except Exception as e:
        # Only the type and status: exception text can include request details
        logger.error(f"[VoiceAI] AI request failed: {type(e).__name__} "
                     f"{getattr(getattr(e, 'response', None), 'status_code', '')}")
        return _clarify("Sorry ji, I cannot connect right now. Please try again in a moment.", text)
    if not isinstance(action, dict):
        return _clarify("Sorry ji, could you please say that again?", text)
    action["transcript"] = text
    action.setdefault("action", "clarify")
    action.setdefault("response", "")
    logger.info(f"[VoiceAI] Action={action.get('action')} conf={action.get('confidence')}")
    return action


# ── Main endpoint ──────────────────────────────────────────────────────────────
@router.post("/voice-ai/process", summary="Process voice command via MEDISYNC CORE AI",
             dependencies=[Depends(RateLimiter(max_requests=30, window_seconds=900, prefix="voice_ai"))])
async def process_voice_command(
    audio: UploadFile = File(..., description="Audio file from mobile (m4a/wav/webm)"),
    history: str = Form(None, max_length=8000),
    current_user: TokenData = Depends(get_current_user),
):
    """
    MEDISYNC CORE AI Voice Processing Endpoint.

    1. Receives audio from mobile app.
    2. Transcribes it, then answers with the nurse prompt.
    3. Returns structured JSON action for the mobile app to execute.
    """
    user_id = current_user.user_id

    # Parse conversation history from form field
    conv_history = []
    if history:
        try:
            import json as _json
            conv_history = _json.loads(history)
            if not isinstance(conv_history, list):
                conv_history = []
        except Exception:
            conv_history = []

    audio_bytes = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio file too large.")
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    suffix = os.path.splitext(audio.filename or "")[1].lower()
    # Trust the declared type first: an iPhone browser sends MP4 audio in a file named .webm
    declared = (audio.content_type or "").split(";")[0].strip().lower()
    declared = "audio/mp4" if declared == "audio/m4a" else declared
    mime_type = declared if declared in AUDIO_MIME.values() else AUDIO_MIME.get(suffix, "audio/mp4")

    return await asyncio.to_thread(_ask_model, user_id, conv_history, audio_bytes, mime_type)


class AskRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    history: list = Field(default_factory=list, max_length=8)


class SpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=600)


@router.post("/voice-ai/ask", summary="Ask the nurse a typed question",
             dependencies=[Depends(RateLimiter(max_requests=40, window_seconds=900, prefix="voice_ask"))])
def ask(payload: AskRequest, current_user: TokenData = Depends(get_current_user)):
    return _ask_model(current_user.user_id, payload.history, text=payload.text)


@router.post("/voice-ai/speak", summary="Speak a reply in the nurse's voice",
             dependencies=[Depends(RateLimiter(max_requests=60, window_seconds=900, prefix="voice_speak"))])
def speak(payload: SpeakRequest, current_user: TokenData = Depends(require_patient)):
    try:
        audio = nurse_voice.synthesize(payload.text.strip())
    except Exception as e:
        logger.warning(f"[VoiceAI] Speech failed: {type(e).__name__} "
                       f"{getattr(getattr(e, 'response', None), 'status_code', '')}")
        raise HTTPException(status_code=502, detail="Voice is unavailable.")
    return {"format": "wav", "audio_base64": base64.b64encode(audio).decode("ascii")}
