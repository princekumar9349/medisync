"""
api/rx.py — Digital prescriptions.

  GET/PUT /rx/template        Doctor's prescription format
  GET/PUT/DELETE /rx/signature  Photo of the doctor's signature
  POST    /rx                 Doctor issues a prescription to an assigned patient
  GET     /rx                 List (patient and caretaker: own; doctor: ?patient_id=)
  GET     /rx/{id}            One prescription
  GET     /rx/{id}/html       Printable version
  POST    /rx/{id}/share      Post it into the doctor-patient chat
  POST    /rx/{id}/cancel     Issuing doctor withdraws it
  POST    /rx/{id}/medicines/{n}/stop  Stop one medicine, with a reason

Issued prescriptions are never edited: a mistake is cancelled and a new one issued.
"""
import logging
import secrets
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse

from core.audit import log_audit_event
from core.schemas.rx import RxCancel, RxCreate, RxSavedMedicines, RxShare, RxSignature, RxStop, RxTemplate
from core.schemas import TokenData
from db import database
from security.access import ensure_assigned
from security.rate_limit import RateLimiter
from services import chat_events, signature
from services.auth_service import get_current_user, require_doctor, require_patient
from services.rx_render import render_html

logger = logging.getLogger("Medisync.Rx")
router = APIRouter(prefix="/rx", tags=["Digital Prescriptions"])

IST = timezone(timedelta(hours=5, minutes=30))


def _collections():
    rx, users = database.get_digital_prescriptions(), database.get_users()
    if rx is None or users is None:
        raise HTTPException(status_code=503, detail="Database unavailable.")
    return rx, users


def _user(users, user_id: str, projection=None) -> dict:
    if not ObjectId.is_valid(user_id):
        return {}
    return users.find_one({"_id": ObjectId(user_id)}, projection) or {}


def _public(doc: dict) -> dict:
    out = {k: v for k, v in doc.items() if k not in ("_id", "signature")}  # the image is only in the printout
    out["id"] = str(doc["_id"])
    return out


def _load_authorized(rx_id: str, current_user: TokenData) -> dict:
    """The patient (or their caretaker), the issuing doctor, or another assigned doctor."""
    col, users = _collections()
    doc = col.find_one({"_id": ObjectId(rx_id)}) if ObjectId.is_valid(rx_id) else None
    if doc:
        me = current_user.user_id
        if me in (doc["patient_id"], doc["doctor_id"]):
            return doc
        if _user(users, me, {"role": 1}).get("role") == "doctor":
            if me in _user(users, doc["patient_id"], {"assigned_doctors": 1}).get("assigned_doctors", []):
                return doc
    # Same answer for missing and forbidden: no probing for ids
    raise HTTPException(status_code=404, detail="Prescription not found.")


def _post_to_chat(doc: dict, sender: str, doctor_id: str, note: str) -> None:
    chats = database.get_doctor_chats()
    if chats is None:
        return
    text = f"Prescription {doc['rx_number']} — {doc['diagnosis']}"
    message = f"{note}\n{text}" if note else text
    chats.insert_one({
        "user_id": doc["patient_id"],
        "doctor_id": doctor_id,
        "message": message,
        "prescription_id": str(doc["_id"]),
        "sender": sender,
        "read": False,
        "timestamp": datetime.utcnow(),
    })
    if sender == "doctor":
        chat_events.from_doctor(doc["patient_id"], doctor_id, message)
    else:
        chat_events.from_patient(doc["patient_id"], message, doctor_ids=[doctor_id])


# ─── Doctor's format ──────────────────────────────────────────────────────────

@router.get("/template", summary="Doctor's prescription format")
def get_template(current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    saved = _user(users, current_user.user_id, {"rx_template": 1}).get("rx_template") or {}
    return RxTemplate(**saved).model_dump()


@router.put("/template", summary="Save the doctor's prescription format")
def save_template(template: RxTemplate, current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    users.update_one({"_id": ObjectId(current_user.user_id)}, {"$set": {"rx_template": template.model_dump()}})
    return template.model_dump()


@router.get("/medicines", summary="Doctor's saved medicines")
def get_saved_medicines(current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    return {"medicines": _user(users, current_user.user_id, {"rx_medicines": 1}).get("rx_medicines", [])}


@router.put("/medicines", summary="Replace the doctor's saved medicines")
def save_medicines(payload: RxSavedMedicines, current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    medicines = [m.model_dump() for m in payload.medicines]
    users.update_one({"_id": ObjectId(current_user.user_id)}, {"$set": {"rx_medicines": medicines}})
    return {"medicines": medicines}


@router.get("/signature", summary="The doctor's saved signature")
def get_signature(current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    return {"image": _user(users, current_user.user_id, {"rx_signature": 1}).get("rx_signature")}


@router.put("/signature", summary="Upload a photo of the doctor's signature",
            dependencies=[Depends(RateLimiter(max_requests=20, window_seconds=3600, prefix="rx_signature"))])
def save_signature(payload: RxSignature, current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    image = signature.normalise(payload.image)
    users.update_one({"_id": ObjectId(current_user.user_id)}, {"$set": {"rx_signature": image}})
    log_audit_event("signature_updated", current_user.user_id, "doctor")
    return {"image": image}


@router.delete("/signature", summary="Remove the saved signature")
def delete_signature(current_user: TokenData = Depends(require_doctor)):
    _, users = _collections()
    users.update_one({"_id": ObjectId(current_user.user_id)}, {"$unset": {"rx_signature": ""}})
    return {"image": None}


# ─── Issue ────────────────────────────────────────────────────────────────────

@router.post("", status_code=201, summary="Issue a digital prescription",
             dependencies=[Depends(RateLimiter(max_requests=120, window_seconds=3600, prefix="rx_issue"))])
def issue(payload: RxCreate, current_user: TokenData = Depends(require_doctor)):
    col, users = _collections()
    patient = ensure_assigned(current_user.user_id, payload.patient_id)
    doctor = _user(users, current_user.user_id, {"name": 1, "specialization": 1, "rx_template": 1, "rx_signature": 1})
    template = RxTemplate(**(doctor.get("rx_template") or {}))
    if not template.registration_number.strip():
        raise HTTPException(status_code=400, detail="Add your medical registration number in Prescription Format first.")

    now = datetime.utcnow()
    today = datetime.now(IST)
    data = payload.model_dump(mode="json")
    doc = {
        **data,
        "rx_number": f"RX-{today:%Y%m%d}-{secrets.token_hex(3).upper()}",
        "doctor_id": current_user.user_id,
        # Snapshots: later profile or format changes must not alter issued documents
        "doctor": {"name": doctor.get("name", ""), "specialization": doctor.get("specialization") or ""},
        "patient": {k: patient.get(k) for k in ("name", "patient_id", "age", "gender")},
        "template": template.model_dump(),
        "signature": doctor.get("rx_signature"),
        "signed": bool(doctor.get("rx_signature")),
        "status": "active",
        "issued_on": today.strftime("%d %b %Y"),
        "created_at": now,
    }
    doc["_id"] = col.insert_one(doc).inserted_id
    rx_id = str(doc["_id"])

    # Add the scheduled medicines to the patient's pillbox. SOS-only ones have no slot.
    scheduled = []
    for index, med in enumerate(data["medicines"]):
        slots = [s for s in ("morning", "afternoon", "night") if med[s]]
        if slots:
            scheduled.append({
                **med,
                "rx_index": index,
                "schedule": slots,
                "duration": f"{med['duration_days']} days",
                "expiry_date": now + timedelta(days=med["duration_days"]),
            })
    prescriptions = database.get_prescriptions()
    if prescriptions is not None and scheduled:
        prescriptions.insert_one({
            "user_id": payload.patient_id, "medicines": scheduled,
            "possible_condition": payload.diagnosis, "doctor_advice": [payload.advice] if payload.advice else [],
            "digital_rx_id": rx_id, "created_at": now,
        })

    _post_to_chat(doc, "doctor", current_user.user_id, "")
    log_audit_event("prescription_issued", current_user.user_id, "doctor", target_id=payload.patient_id,
                    details={"rx_number": doc["rx_number"]})
    return _public(doc)


# ─── Read ─────────────────────────────────────────────────────────────────────

@router.get("", summary="List digital prescriptions")
def list_prescriptions(
    patient_id: str | None = Query(None, max_length=40),
    limit: int = Query(30, ge=1, le=100),
    skip: int = Query(0, ge=0),
    current_user: TokenData = Depends(get_current_user),
):
    col, users = _collections()
    role = current_user.role or _user(users, current_user.user_id, {"role": 1}).get("role")
    if role == "doctor":
        if patient_id:
            ensure_assigned(current_user.user_id, patient_id)
            query = {"patient_id": patient_id}
        else:
            query = {"doctor_id": current_user.user_id}
    else:
        query = {"patient_id": current_user.user_id}
    docs = col.find(query, {"signature": 0}).sort("created_at", -1).skip(skip).limit(limit)
    return {"prescriptions": [_public(d) for d in docs]}


@router.get("/{rx_id}", summary="One digital prescription")
def get_one(rx_id: str, current_user: TokenData = Depends(get_current_user)):
    return _public(_load_authorized(rx_id, current_user))


@router.get("/{rx_id}/html", response_class=HTMLResponse, summary="Printable prescription")
def printable(rx_id: str, current_user: TokenData = Depends(get_current_user)):
    return HTMLResponse(
        render_html(_load_authorized(rx_id, current_user)),
        headers={"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:"},
    )


# ─── Share / cancel ───────────────────────────────────────────────────────────

@router.post("/{rx_id}/share", summary="Share into the doctor-patient chat")
def share(rx_id: str, payload: RxShare, current_user: TokenData = Depends(require_patient)):
    doc = _load_authorized(rx_id, current_user)
    if current_user.user_id != doc["patient_id"]:
        _post_to_chat(doc, "doctor", current_user.user_id, payload.note)
        return {"shared": True}

    doctor_id = payload.doctor_id or doc["doctor_id"]
    _, users = _collections()
    if doctor_id not in _user(users, current_user.user_id, {"assigned_doctors": 1}).get("assigned_doctors", []) \
            and doctor_id != doc["doctor_id"]:
        raise HTTPException(status_code=403, detail="Connect to that doctor first.")
    _post_to_chat(doc, "user", doctor_id, payload.note)
    return {"shared": True}


@router.post("/{rx_id}/cancel", summary="Cancel a prescription you issued")
def cancel(rx_id: str, payload: RxCancel, current_user: TokenData = Depends(require_doctor)):
    doc = _load_authorized(rx_id, current_user)
    if doc["doctor_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Only the issuing doctor can cancel this prescription.")
    col, _ = _collections()
    col.update_one({"_id": doc["_id"], "status": "active"}, {"$set": {
        "status": "cancelled", "cancel_reason": payload.reason, "cancelled_at": datetime.utcnow(),
    }})
    prescriptions = database.get_prescriptions()
    if prescriptions is not None:
        prescriptions.delete_many({"user_id": doc["patient_id"], "digital_rx_id": rx_id})
    log_audit_event("prescription_cancelled", current_user.user_id, "doctor", target_id=doc["patient_id"],
                    details={"rx_number": doc["rx_number"], "reason": payload.reason})
    return {"cancelled": True}


# ─── Stop one medicine ────────────────────────────────────────────────────────

@router.post("/{rx_id}/medicines/{index}/stop", summary="Stop a medicine; the prescription is kept")
def stop_medicine(rx_id: str, index: int, payload: RxStop, current_user: TokenData = Depends(require_doctor)):
    doc = _load_authorized(rx_id, current_user)
    if doc["doctor_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="Only the issuing doctor can stop this medicine.")
    if doc["status"] != "active":
        raise HTTPException(status_code=409, detail="This prescription is cancelled.")
    if not 0 <= index < len(doc["medicines"]):
        raise HTTPException(status_code=404, detail="Medicine not found.")

    col, _ = _collections()
    now = datetime.utcnow()
    field = f"medicines.{index}"
    changed = col.update_one(
        {"_id": doc["_id"], f"{field}.stopped_on": {"$exists": False}},  # first reason wins
        {"$set": {
            f"{field}.stopped_on": datetime.now(IST).strftime("%d %b %Y"),
            f"{field}.stopped_at": now,
            f"{field}.stop_reason": payload.reason.strip(),
        }},
    )
    if changed.modified_count != 1:
        raise HTTPException(status_code=409, detail="This medicine is already stopped.")

    medicine = doc["medicines"][index]
    # Remove it from the pillbox so no more reminders are sent
    prescriptions = database.get_prescriptions()
    if prescriptions is not None:
        for entry in prescriptions.find({"user_id": doc["patient_id"], "digital_rx_id": rx_id}):
            kept = [m for m in entry.get("medicines", []) if not (
                m.get("rx_index") == index
                or ("rx_index" not in m and (m.get("name"), m.get("dosage")) == (medicine["name"], medicine.get("dosage")))
            )]
            prescriptions.update_one({"_id": entry["_id"]}, {"$set": {"medicines": kept}})

    _post_to_chat(doc, "doctor", current_user.user_id,
                  f"Please stop taking {medicine['name']}. Reason: {payload.reason.strip()}")
    log_audit_event("medicine_stopped", current_user.user_id, "doctor", target_id=doc["patient_id"],
                    details={"rx_number": doc["rx_number"], "medicine": medicine["name"], "reason": payload.reason})
    return _public(col.find_one({"_id": doc["_id"]}))
