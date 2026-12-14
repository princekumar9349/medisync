"""Patient-doctor linking, and what the website needs to route and label doctors."""
from datetime import datetime

from bson import ObjectId

from services.auth_service import create_access_token


def _user(db, role, name, code, **extra):
    _id = ObjectId()
    db["users"].insert_one({"_id": _id, "email": f"{_id}@medisync.app", "name": name, "role": role,
                            "patient_id": code, "created_at": datetime.utcnow(), **extra})
    return str(_id), {"Authorization": "Bearer " + create_access_token({"sub": str(_id), "email": "t@medisync.app"})}


def test_patient_links_and_lists_doctor(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    _, patient = _user(db, "patient", "Ravi", "P-100001")
    doctor_id, doctor = _user(db, "doctor", "Meera", "D-200002", password_hash="secret")

    assert client.get("/doctor/my-doctors", headers=patient).json() == {"doctors": []}
    assert client.post("/doctor/register-doctor", json={"doctor_patient_id": "d-200002"},
                       headers=patient).status_code == 200

    doctors = client.get("/doctor/my-doctors", headers=patient).json()["doctors"]
    assert [(d["id"], d["doctor_code"], d["name"]) for d in doctors] == [(doctor_id, "D-200002", "Meera")]
    assert "password_hash" not in doctors[0] and "email" not in doctors[0]
    assert client.get("/doctor/profile", headers=doctor).json()["total_patients"] == 1


def test_active_emergency_names_the_patient(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    doctor_id, doctor = _user(db, "doctor", "Meera", "D-200002")
    _, patient = _user(db, "patient", "Ravi", "P-100001", assigned_doctors=[doctor_id])

    client.post("/doctor/emergency/trigger", json={"note": "help"}, headers=patient)

    emergencies = client.get("/doctor/emergency/active", headers=doctor).json()["emergencies"]
    assert emergencies[0]["patient_name"] == "Ravi"
    assert emergencies[0]["emergency_id"]


def test_me_carries_doctor_flags_only_for_doctors(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    _, patient = _user(db, "patient", "Ravi", "P-100001")
    _, doctor = _user(db, "doctor", "Meera", "D-200002")

    assert "verification_pending" not in client.get("/me", headers=patient).json()
    me = client.get("/me", headers=doctor).json()
    assert me["verification_pending"] is False and me["self_assign_enabled"] is True


def test_blank_and_oversized_chat_messages_are_rejected(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    doctor_id, doctor = _user(db, "doctor", "Meera", "D-200002")
    patient_id, patient = _user(db, "patient", "Ravi", "P-100001", assigned_doctors=[doctor_id])

    for bad in ("   ", "x" * 2001):
        assert client.post("/doctor/message", json={"message": bad}, headers=patient).status_code == 422
        assert client.post("/doctor/reply", json={"patient_id": patient_id, "message": bad},
                           headers=doctor).status_code == 422
    assert db["doctor_chats"].count_documents({}) == 0
