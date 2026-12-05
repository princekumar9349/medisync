"""Regression tests for the access-control holes fixed in the security hardening."""
from bson import ObjectId

from services.auth_service import create_access_token


def _user(db, role="patient", **extra):
    _id = ObjectId()
    db["users"].insert_one({
        "_id": _id, "email": f"{_id}@medisync.app", "name": "Test", "role": role,
        "patient_id": f"P-{str(_id)[-6:]}", **extra,
    })
    return str(_id), {"Authorization": "Bearer " + create_access_token({"sub": str(_id), "email": "t@medisync.app"})}


def test_patient_cannot_use_doctor_routes(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    victim, _ = _user(db)
    _, attacker = _user(db)
    assert client.get("/doctor/all-patients", headers=attacker).status_code == 403
    assert client.get(f"/doctor/patient/{victim}", headers=attacker).status_code == 403
    assert client.post("/doctor/assign-patient", json={"patient_user_id": victim}, headers=attacker).status_code == 403


def test_doctor_viewing_a_stranger_does_not_grant_access(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    victim, _ = _user(db)
    _, doctor = _user(db, role="doctor")
    assert client.get(f"/doctor/patient/{victim}", headers=doctor).status_code == 403
    assert not db["users"].find_one({"_id": ObjectId(victim)}).get("assigned_doctors")


def test_patient_id_login_is_off_by_default(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    db["users"].insert_one({"email": "a@medisync.app", "role": "patient", "patient_id": "P-000001"})
    assert client.post("/auth/login/patient", json={"patient_id": "P-000001"}).status_code == 403


def test_caretaker_token_is_read_only(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    patient, _ = _user(db)
    token = create_access_token({"sub": patient, "email": "t@medisync.app", "role": "caretaker"})
    headers = {"Authorization": f"Bearer {token}"}
    assert client.put("/me", json={"name": "Changed"}, headers=headers).status_code in (401, 403)


def test_unauthenticated_push_and_call_routes_are_closed(client):
    push = {"expo_push_token": "x", "title": "t", "body": "b"}
    assert client.post("/notify", json=push).status_code in (401, 403)
    call = {"user_id": "u", "phone_number": "+910000000000", "med_id": "m", "medicine_name": "m", "slot": "morning"}
    assert client.post("/voice-ai/initiate", json=call).status_code in (401, 403)


def test_user_cannot_notify_another_user(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    victim, _ = _user(db)
    _, attacker = _user(db)
    body = {"user_id": victim, "title": "t", "body": "b"}
    assert client.post("/notifications/send", json=body, headers=attacker).status_code == 403


def test_device_api_has_no_default_key(client):
    r = client.get("/device/schedule", params={"patient_id": "P-1", "key": "medisync-esp-2024"})
    assert r.status_code in (401, 503)


def test_sos_trigger_and_analytics_work(client, mock_mongo):
    _, patient = _user(mock_mongo["medisync_db"])
    assert client.post("/doctor/emergency/trigger", json={"note": "help"}, headers=patient).status_code == 200
    assert client.get("/analytics/me/timeline", headers=patient).status_code == 200
