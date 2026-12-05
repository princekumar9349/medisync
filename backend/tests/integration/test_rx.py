"""Digital prescriptions: who can issue, see, share and cancel them."""
from bson import ObjectId

from services.auth_service import create_access_token


def _user(db, role="patient", **extra):
    _id = ObjectId()
    db["users"].insert_one({"_id": _id, "email": f"{_id}@medisync.app", "name": "Asha", "role": role,
                            "patient_id": f"P-{str(_id)[-6:]}", **extra})
    return str(_id), {"Authorization": "Bearer " + create_access_token({"sub": str(_id), "email": "t@medisync.app"})}


def _setup(mock_mongo):
    db = mock_mongo["medisync_db"]
    doctor_id, doctor = _user(db, "doctor")
    patient_id, patient = _user(db, assigned_doctors=[doctor_id])
    return db, doctor, patient_id, patient


def _payload(patient_id, **extra):
    return {"patient_id": patient_id, "diagnosis": "Fever <script>alert(1)</script>",
            "medicines": [{"name": "Paracetamol", "dosage": "500 mg", "morning": True, "night": True}], **extra}


def test_registration_number_is_required(client, mock_mongo):
    _, doctor, patient_id, _p = _setup(mock_mongo)
    assert client.post("/rx", json=_payload(patient_id), headers=doctor).status_code == 400


def test_issue_view_print_and_cancel(client, mock_mongo):
    db, doctor, patient_id, patient = _setup(mock_mongo)
    assert client.put("/rx/template", json={"registration_number": "MCI-1", "clinic_name": "City Clinic"},
                      headers=doctor).status_code == 200
    created = client.post("/rx", json=_payload(patient_id), headers=doctor)
    assert created.status_code == 201, created.text
    rx_id = created.json()["id"]

    assert [r["id"] for r in client.get("/rx", headers=patient).json()["prescriptions"]] == [rx_id]
    page = client.get(f"/rx/{rx_id}/html", headers=patient)
    assert page.status_code == 200 and "City Clinic" in page.text
    assert "<script>alert" not in page.text
    assert db["prescriptions"].count_documents({"digital_rx_id": rx_id}) == 1
    assert db["doctor_chats"].count_documents({"prescription_id": rx_id}) == 1
    thread = client.get("/doctor/messages", headers=patient).json()
    assert thread["messages"][0]["prescription_id"] == rx_id

    assert client.post(f"/rx/{rx_id}/share", json={}, headers=patient).status_code == 200
    assert client.post(f"/rx/{rx_id}/cancel", json={"reason": "wrong dose"}, headers=patient).status_code == 403
    assert client.post(f"/rx/{rx_id}/cancel", json={"reason": "wrong dose"}, headers=doctor).status_code == 200
    assert db["prescriptions"].count_documents({"digital_rx_id": rx_id}) == 0
    assert "CANCELLED" in client.get(f"/rx/{rx_id}/html", headers=patient).text


def test_strangers_see_nothing(client, mock_mongo):
    db, doctor, patient_id, patient = _setup(mock_mongo)
    client.put("/rx/template", json={"registration_number": "MCI-1"}, headers=doctor)
    rx_id = client.post("/rx", json=_payload(patient_id), headers=doctor).json()["id"]
    _, other_patient = _user(db)
    _, other_doctor = _user(db, "doctor")
    for who in (other_patient, other_doctor):
        assert client.get(f"/rx/{rx_id}", headers=who).status_code == 404
        assert client.get(f"/rx/{rx_id}/html", headers=who).status_code == 404
    assert client.get(f"/rx?patient_id={patient_id}", headers=other_doctor).status_code == 403
    assert client.post("/rx", json=_payload(patient_id), headers=other_doctor).status_code == 403
    assert client.post("/rx", json=_payload(patient_id), headers=patient).status_code == 403
