"""
security/access.py — object-level authorization (who may act on whose data).
"""
from bson import ObjectId
from fastapi import HTTPException

from db import database
from models.schemas import TokenData


def _find_user(user_id: str, projection: dict | None = None):
    users_col = database.get_users()
    if users_col is None:
        raise HTTPException(status_code=503, detail="Database unavailable.")
    if not user_id or not ObjectId.is_valid(user_id):
        return None
    return users_col.find_one({"_id": ObjectId(user_id)}, projection)


def ensure_assigned(doctor_id: str, patient_id: str) -> dict:
    """Return the patient document if this doctor is on the patient's panel."""
    patient = _find_user(patient_id)
    if not patient or doctor_id not in patient.get("assigned_doctors", []):
        # Same answer for "no such patient" and "not yours": no enumeration.
        raise HTTPException(status_code=403, detail="Not authorized for this patient.")
    return patient


def ensure_self_or_assigned_doctor(current_user: TokenData, target_user_id: str) -> None:
    """Allow acting on yourself, or on a patient assigned to you as their doctor."""
    if target_user_id == current_user.user_id:
        return
    caller = _find_user(current_user.user_id, {"role": 1})
    if not caller or caller.get("role") != "doctor":
        raise HTTPException(status_code=403, detail="Not authorized for this user.")
    ensure_assigned(current_user.user_id, target_user_id)


def ensure_own_phone(user_id: str, phone_number: str) -> None:
    """Outbound calls may only target the caller's own or caregiver's number."""
    user = _find_user(user_id, {"phone": 1, "phone_verified": 1, "caregiver_phone": 1}) or {}
    allowed = {user.get("caregiver_phone")}
    if user.get("phone_verified"):
        allowed.add(user.get("phone"))
    if not phone_number or phone_number not in allowed:
        raise HTTPException(
            status_code=403,
            detail="Calls can only be placed to your verified phone or caregiver number.",
        )
