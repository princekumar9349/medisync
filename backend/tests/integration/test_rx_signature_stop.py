"""Signatures on prescriptions, and stopping a medicine without losing the record."""
import base64
import io

from bson import ObjectId
from PIL import Image

from services.auth_service import create_access_token


def _user(db, role="patient", **extra):
    _id = ObjectId()
    db["users"].insert_one({"_id": _id, "email": f"{_id}@medisync.app", "name": "Meera", "role": role, **extra})
    return str(_id), {"Authorization": "Bearer " + create_access_token({"sub": str(_id), "email": "t@medisync.app"})}


def _png():
    out = io.BytesIO()
    Image.new("RGB", (900, 300), "white").save(out, format="PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def _issued(client, mock_mongo):
    db = mock_mongo["medisync_db"]
    doctor_id, doctor = _user(db, "doctor")
    patient_id, patient = _user(db, assigned_doctors=[doctor_id])
    client.put("/rx/template", json={"registration_number": "MCI-1"}, headers=doctor)
    assert client.put("/rx/signature", json={"image": _png()}, headers=doctor).status_code == 200
    body = {"patient_id": patient_id, "diagnosis": "Cold", "medicines": [
        {"name": "Cetirizine", "dosage": "10 mg", "night": True},
        {"name": "Paracetamol", "dosage": "500 mg", "morning": True},
    ]}
    rx = client.post("/rx", json=body, headers=doctor).json()
    return db, doctor, patient, rx


def test_signature_is_validated_and_printed(client, mock_mongo):
    _, doctor, patient, rx = _issued(client, mock_mongo)
    assert rx["signed"] is True and "signature" not in rx
    assert "signature" not in client.get("/rx", headers=patient).json()["prescriptions"][0]
    assert "<img src='data:image/png;base64," in client.get(f"/rx/{rx['id']}/html", headers=patient).text
    bad = "data:image/png;base64," + base64.b64encode(b"<svg onload=alert(1)>").decode()
    assert client.put("/rx/signature", json={"image": bad}, headers=doctor).status_code == 400
    assert client.put("/rx/signature", json={"image": _png()}, headers=patient).status_code == 403


def test_stopping_keeps_the_prescription(client, mock_mongo):
    db, doctor, patient, rx = _issued(client, mock_mongo)
    url = f"/rx/{rx['id']}/medicines/0/stop"
    assert client.post(url, json={"reason": "Side effect"}, headers=patient).status_code == 403
    assert client.post(url, json={"reason": ""}, headers=doctor).status_code == 422
    stopped = client.post(url, json={"reason": "Side effect"}, headers=doctor)
    assert stopped.status_code == 200, stopped.text
    medicines = stopped.json()["medicines"]
    assert len(medicines) == 2 and medicines[0]["stop_reason"] == "Side effect" and "stopped_on" not in medicines[1]
    pillbox = db["prescriptions"].find_one({"digital_rx_id": rx["id"]})["medicines"]
    assert [m["name"] for m in pillbox] == ["Paracetamol"]
    assert "STOPPED" in client.get(f"/rx/{rx['id']}/html", headers=patient).text
    assert client.post(url, json={"reason": "again"}, headers=doctor).status_code == 409
    assert any("stop taking Cetirizine" in m["message"] for m in db["doctor_chats"].find({}))


def test_old_delete_cannot_remove_a_digital_medicine(client, mock_mongo):
    db, doctor, _, _ = _issued(client, mock_mongo)
    patient_id = db["prescriptions"].find_one({})["user_id"]
    r = client.request("DELETE", "/doctor/medicine/delete", json={"patient_id": patient_id, "medicine_index": 0}, headers=doctor)
    assert r.status_code == 409


def test_nurse_knows_stopped_medicines(client, mock_mongo):
    from api.voice_assistant import _build_core_ai_prompt, _get_stopped_medicines

    db, doctor, _, rx = _issued(client, mock_mongo)
    client.post(f"/rx/{rx['id']}/medicines/0/stop", json={"reason": "Side effect"}, headers=doctor)
    patient_id = db["digital_prescriptions"].find_one({})["patient_id"]
    stopped = _get_stopped_medicines(patient_id)
    assert "Cetirizine" in stopped[0]
    assert "Asha" in _build_core_ai_prompt([], [], stopped)
