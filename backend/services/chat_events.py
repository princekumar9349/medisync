"""Everything that must happen when a doctor-patient chat message is stored."""
import logging

from bson import ObjectId

from db import database
from services.push_service import doctor_message_push, send_push_notification, _store_notification
from services.realtime import hub

logger = logging.getLogger("Medisync.ChatEvents")


def _user(user_id: str, projection: dict) -> dict:
    users = database.get_users()
    if users is None or not ObjectId.is_valid(user_id):
        return {}
    return users.find_one({"_id": ObjectId(user_id)}, projection) or {}


def from_doctor(patient_id: str, doctor_id: str, message: str) -> None:
    name = _user(doctor_id, {"name": 1}).get("name") or "Your doctor"
    hub.publish([patient_id, doctor_id], {
        "type": "chat", "from": "doctor", "patient_id": patient_id,
        "title": f"Dr. {name}", "preview": message[:120],
    })
    try:
        doctor_message_push(patient_user_id=patient_id, doctor_name=name,
                            message_preview=message, thread_id=doctor_id)
    except Exception as e:
        logger.warning(f"Patient notification failed (non-fatal): {type(e).__name__}")


def from_patient(patient_id: str, message: str, doctor_ids: list | None = None, urgent: bool = False) -> None:
    patient = _user(patient_id, {"name": 1, "assigned_doctors": 1})
    name = patient.get("name") or "Patient"
    doctors = doctor_ids if doctor_ids is not None else patient.get("assigned_doctors", [])
    title = f"Urgent: {name}" if urgent else name
    hub.publish([patient_id, *doctors], {
        "type": "chat", "from": "user", "patient_id": patient_id, "patient_name": name,
        "title": title, "preview": message[:120], "urgent": urgent,
    })
    for doctor_id in doctors:
        try:
            data = {"type": "patient_message", "patient_id": patient_id, "screen": "DoctorPatientChat"}
            _store_notification(user_id=doctor_id, notif_type="patient_message",
                                severity="high" if urgent else "medium", title=title, body=message[:120],
                                action_route="DoctorPatientChat",
                                metadata={"patient_id": patient_id, "patient_name": name})
            send_push_notification(user_id=doctor_id, title=title, body=message[:120], data=data,
                                   channel_id="doctor-messages")
        except Exception as e:
            logger.warning(f"Doctor notification failed (non-fatal): {type(e).__name__}")
