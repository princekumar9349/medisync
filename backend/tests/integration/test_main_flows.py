"""End-to-end flows through the real API: accounts, linking, prescriptions, doses, chat,
caretaker access, emergencies, and who is allowed to call what."""
import re

import pytest

from core.config import settings
from security import rate_limit

PASSWORD = "Str0ng!Passw0rd"

# Endpoints that are meant to work without a signed-in user
PUBLIC = {
    "/", "/health", "/ready",
    "/auth/register", "/auth/login", "/auth/login/patient", "/auth/caretaker-login",
    "/auth/forgot-password", "/auth/reset-password",
    "/voice-ai/webhook", "/voice-ai/transcript", "/voice-ai/process",  # phone provider callbacks
    "/device/ping",
}
# Checked separately below: these have their own rules instead of the usual sign-in
OWN_RULES = {"/scan", "/scan/analyze", "/scan/status/{job_id}", "/device/schedule", "/device/confirm-taken"}


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Each test signs up its own accounts; don't let earlier tests use up the limit."""
    rate_limit.backend._store.clear()


def register(client, name, email, role):
    res = client.post("/auth/register", json={"name": name, "email": email, "password": PASSWORD,
                                              "role": role, "age": 40, "gender": "male"})
    assert res.status_code in (200, 201), res.text
    login = client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert login.status_code == 200, login.text
    headers = {"Authorization": "Bearer " + login.json()["access_token"]}
    me = client.get("/me", headers=headers).json()
    return headers, me


@pytest.fixture
def people(client, mock_mongo):
    patient, patient_me = register(client, "Ravi Kumar", "ravi.flow@medisync.app", "patient")
    doctor, doctor_me = register(client, "Meera Shah", "meera.flow@medisync.app", "doctor")
    users = mock_mongo["medisync_db"]["users"]
    users.update_one({"email": "meera.flow@medisync.app"}, {"$set": {"doctor_verified": True}})
    linked = client.post("/doctor/register-doctor", headers=patient,
                         json={"doctor_patient_id": doctor_me["patient_id"]})
    assert linked.status_code == 200, linked.text
    record = users.find_one({"email": "ravi.flow@medisync.app"})
    return {"patient": patient, "patient_id": str(record["_id"]), "patient_code": patient_me["patient_id"],
            "doctor": doctor}


def test_prescription_from_doctor_to_patient_and_chat(client, people):
    doctor, patient, pid = people["doctor"], people["patient"], people["patient_id"]
    assert client.put("/rx/template", headers=doctor, json={
        "clinic_name": "City Care", "registration_number": "BR-1"}).status_code == 200

    issued = client.post("/rx", headers=doctor, json={
        "patient_id": pid, "diagnosis": "Viral fever",
        "medicines": [{"name": "Paracetamol 500mg", "dosage": "1 tab", "morning": True, "duration_days": 3}]})
    assert issued.status_code == 201, issued.text
    rx_id = issued.json()["id"]

    assert client.get(f"/rx/{rx_id}", headers=patient).json()["diagnosis"] == "Viral fever"
    page = client.get(f"/rx/{rx_id}/html", headers=patient)
    assert page.status_code == 200 and "Paracetamol 500mg" in page.text and "City Care" in page.text

    assert client.post(f"/rx/{rx_id}/share", headers=patient, json={"note": "Please check"}).status_code == 200
    assert client.post("/doctor/reply", headers=doctor,
                       json={"patient_id": pid, "message": "Looks fine."}).status_code == 200
    assert client.get("/chat-unread", headers=patient).json()["unread"] >= 1
    thread = client.get("/doctor/messages", headers=patient).json()["messages"]
    assert [m["message"] for m in thread][-1] == "Looks fine."
    assert client.get("/chat-unread", headers=patient).json()["unread"] == 0


def test_pillbox_dose_and_symptom(client, people):
    patient = people["patient"]
    saved = client.post("/user-prescriptions", headers=patient, json={
        "medicines": [{"name": "Vitamin D", "dosage": "1 tab", "timing": "morning", "duration": "5 days"}]})
    assert saved.status_code in (200, 201), saved.text
    pillbox = client.get("/pillbox", headers=patient)
    assert pillbox.status_code == 200 and "Vitamin D" in pillbox.text

    med_ids = re.findall(r'"(?:med_id|id)":\s*"([^"]+)"', pillbox.text)
    assert med_ids, pillbox.text
    done = client.post("/mark-done", headers=patient, json={"med_id": med_ids[0], "status": "taken"})
    # Which dose windows are open depends on the time of day the test runs
    assert done.status_code == 200 or "window" in done.json()["detail"], done.text

    symptom = client.post("/symptoms", headers=patient, json={"symptom": "Headache", "severity": 3})
    assert symptom.status_code in (200, 201), symptom.text
    assert client.get("/medicine/analytics", headers=patient).status_code == 200
    assert client.get("/insights", headers=patient).status_code == 200


def test_caretaker_access(client, people):
    patient, code = people["patient"], people["patient_code"]
    assert client.put("/auth/set-caretaker-pin", headers=patient,
                      json={"caretaker_pin": "482913"}).status_code == 200
    assert client.post("/auth/caretaker-login",
                       json={"patient_id": code, "caretaker_pin": "000000"}).status_code == 401
    ok = client.post("/auth/caretaker-login", json={"patient_id": code, "caretaker_pin": "482913"})
    assert ok.status_code == 200, ok.text
    caretaker = {"Authorization": "Bearer " + ok.json()["access_token"]}
    assert client.get("/pillbox", headers=caretaker).status_code == 200
    # A caretaker can look, but cannot use doctor features
    assert client.get("/doctor/patients", headers=caretaker).status_code == 403


def test_emergency_from_trigger_to_resolved(client, people):
    patient, doctor = people["patient"], people["doctor"]
    assert client.post("/doctor/emergency/trigger", headers=patient,
                       json={"note": "chest pain"}).status_code in (200, 201)
    active = client.get("/doctor/emergency/active", headers=doctor).json()["emergencies"]
    assert len(active) == 1
    emergency_id = active[0]["emergency_id"]
    assert client.put(f"/doctor/emergency/accept?emergency_id={emergency_id}",
                      headers=doctor, json={"emergency_id": emergency_id}).status_code == 200
    assert client.put("/doctor/emergency/resolve", headers=doctor,
                      json={"emergency_id": emergency_id}).status_code == 200
    assert client.get("/doctor/emergency/active", headers=doctor).json()["emergencies"] == []


def test_patients_and_strangers_are_kept_out(client, people):
    patient, pid = people["patient"], people["patient_id"]
    for path in ("/doctor/patients", "/doctor/inbox", f"/doctor/patient/{pid}", "/doctor/dashboard"):
        assert client.get(path, headers=patient).status_code == 403, path

    stranger, _ = register(client, "Other Doctor", "other.flow@medisync.app", "doctor")
    for path in (f"/doctor/patient/{pid}", f"/doctor/patient-thread/{pid}", f"/doctor/notes/{pid}"):
        assert client.get(path, headers=stranger).status_code in (403, 404), path


def test_every_private_endpoint_needs_a_sign_in(client):
    open_endpoints = []
    for path, operations in client.app.openapi()["paths"].items():
        if path in PUBLIC | OWN_RULES:
            continue
        url = re.sub(r"\{[^}]+\}", "1", path)
        for method in operations:
            res = client.request(method.upper(), url, json={})
            if res.status_code not in (401, 403):
                open_endpoints.append(f"{method.upper()} {path} -> {res.status_code}")
    assert open_endpoints == []


def test_scan_needs_a_sign_in_in_production(client, monkeypatch):
    monkeypatch.setattr(type(settings), "anonymous_scan_enabled", property(lambda self: False))
    photo = ("rx.png", b"\x89PNG\r\n\x1a\n" + b"0" * 64, "image/png")
    assert client.post("/scan", files={"files": photo}).status_code == 401
    assert client.get("/scan/status/507f1f77bcf86cd799439011").status_code == 401


def test_device_endpoints_need_the_device_key(client, monkeypatch):
    schedule = "/device/schedule?patient_id=P-1"
    taken = "/device/confirm-taken?patient_id=P-1&medicine_name=x"

    monkeypatch.setattr(settings, "ESP_DEVICE_KEY", "")
    assert client.get(schedule).status_code == 503  # switched off until a key is set
    assert client.post(taken).status_code == 503

    monkeypatch.setattr(settings, "ESP_DEVICE_KEY", "secret-device-key")
    assert client.get(schedule + "&key=wrong").status_code == 401
    assert client.post(taken + "&key=wrong").status_code == 401
