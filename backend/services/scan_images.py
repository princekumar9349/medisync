"""
services/scan_images.py — permanent storage for scanned prescription photos.

The original photo is kept in MongoDB next to the prescription it produced, so
the patient, their caretaker and their doctors can always compare the saved
medicines with what was actually written on paper.
"""

from datetime import datetime
from typing import Iterable, Optional

from bson import ObjectId, Binary

from db import database
from core.schemas import TokenData
from ocr.shorthand import parse_indian_shorthand

SLOTS = ("morning", "afternoon", "night")


def detect_content_type(data: bytes) -> str:
    if data[:4] == b"%PDF":
        return "application/pdf"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    return "image/jpeg"


def store_images(owner_id: str, images: Iterable[bytes]) -> list[str]:
    """Save the uploaded files for good. Returns their ids (empty when not stored)."""
    col = database.get_scan_images()
    if col is None or not owner_id or owner_id == "anonymous":
        return []
    ids = []
    for data in images:
        res = col.insert_one({
            "owner_id": owner_id,
            "content_type": detect_content_type(data),
            "size": len(data),
            "data": Binary(data),
            "created_at": datetime.utcnow(),
        })
        ids.append(str(res.inserted_id))
    return ids


def owned_image_ids(owner_id: str, image_ids: list[str]) -> list[str]:
    """Keep only the ids that really belong to this patient (drops duplicates)."""
    col = database.get_scan_images()
    if col is None:
        return []
    valid = [ObjectId(i) for i in dict.fromkeys(image_ids) if ObjectId.is_valid(i)]
    if not valid:
        return []
    found = {str(d["_id"]) for d in col.find({"_id": {"$in": valid}, "owner_id": owner_id}, {"_id": 1})}
    return [i for i in dict.fromkeys(image_ids) if i in found]


def get_image(image_id: str) -> Optional[dict]:
    col = database.get_scan_images()
    if col is None or not ObjectId.is_valid(image_id):
        return None
    return col.find_one({"_id": ObjectId(image_id)})


def can_view(user: TokenData, owner_id: str) -> bool:
    """The patient and their caretaker (same user id), or a doctor on the patient's panel."""
    if user.user_id == owner_id:
        return True
    # Only doctors can be on a patient's panel, so being on it is the proof (the token has no role)
    users = database.get_users()
    if users is None or not ObjectId.is_valid(owner_id):
        return False
    patient = users.find_one({"_id": ObjectId(owner_id)}, {"assigned_doctors": 1})
    return bool(patient) and user.user_id in patient.get("assigned_doctors", [])


def _text(value, limit: int) -> str:
    return str(value or "").strip()[:limit]


def clean_medicine(raw: dict) -> Optional[dict]:
    """
    Turn a medicine that the patient has checked into the shape the pillbox uses.
    The schedule always comes from what the patient confirmed: the three time
    boxes, else the shorthand (1-0-1, BD...) else the AI's suggestion.
    """
    name = _text(raw.get("name"), 120)
    if not name:
        return None

    explicit = [s for s in SLOTS if raw.get(s)]
    if not explicit and isinstance(raw.get("schedule"), list):
        explicit = [s for s in SLOTS if s in raw["schedule"]]
    if not explicit:
        explicit = [s for s in parse_indian_shorthand(_text(raw.get("shorthand") or raw.get("timing"), 40)) if s in SLOTS]
    if not explicit and isinstance(raw.get("inferred_timing"), list):
        explicit = [s for s in SLOTS if s in raw["inferred_timing"]]
    schedule = explicit or ["morning"]

    out = {
        "name": name,
        "dosage": _text(raw.get("dosage"), 60),
        "timing": _text(raw.get("timing") or raw.get("shorthand"), 60),
        "duration": _text(raw.get("duration"), 60),
        "instructions": _text(raw.get("instructions"), 300),
        "schedule": schedule,
        "morning": "morning" in schedule,
        "afternoon": "afternoon" in schedule,
        "night": "night" in schedule,
    }
    if raw.get("is_critical"):
        out["is_critical"] = True
    return out
