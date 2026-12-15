"""Scanned prescriptions: the photo is kept for good, the patient must confirm what the AI
read, and only the patient, their caretaker and their doctors can see the photo."""
import io

from PIL import Image

from core.config import settings
from tests.integration.test_main_flows import PASSWORD, register, people, fresh_rate_limits  # noqa: F401


def _photo(color=(200, 30, 30)):
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), color).save(buf, "PNG")
    return buf.getvalue()


def _scan(client, headers, monkeypatch):
    monkeypatch.setattr(settings, "OCR_CACHE_ENABLED", False, raising=False)
    # Don't call a real AI: the upload is stored before the background job runs
    import api.scan as scan_module

    async def _no_ai(*a, **k):
        return None
    monkeypatch.setattr(scan_module, "process_prescription_async", _no_ai)
    res = client.post("/scan", headers=headers, files=[("files", ("rx.png", _photo(), "image/png"))])
    assert res.status_code == 200, res.text
    status = client.get(f"/scan/status/{res.json()['job_id']}", headers=headers).json()
    assert len(status["image_ids"]) == 1
    return status["image_ids"][0]


def test_photo_is_kept_and_visible_to_the_right_people(client, people, monkeypatch):
    patient, doctor = people["patient"], people["doctor"]
    image_id = _scan(client, patient, monkeypatch)

    seen = client.get(f"/scan/images/{image_id}", headers=patient)
    assert seen.status_code == 200
    assert seen.headers["content-type"] == "image/png"
    assert seen.content == _photo()

    # The patient's doctor can compare it with the saved medicines
    assert client.get(f"/scan/images/{image_id}", headers=doctor).status_code == 200

    # The caretaker (read-only) can see it too
    assert client.put("/auth/set-caretaker-pin", headers=patient, json={"caretaker_pin": "482913"}).status_code == 200
    login = client.post("/auth/caretaker-login", json={"patient_id": people["patient_code"], "caretaker_pin": "482913"})
    caretaker = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert client.get(f"/scan/images/{image_id}", headers=caretaker).status_code == 200

    # Strangers, other patients and signed-out visitors cannot
    other_doctor, _ = register(client, "Other Doc", "other.doc@medisync.app", "doctor")
    other_patient, _ = register(client, "Other Pat", "other.pat@medisync.app", "patient")
    assert client.get(f"/scan/images/{image_id}", headers=other_doctor).status_code == 404
    assert client.get(f"/scan/images/{image_id}", headers=other_patient).status_code == 404
    assert client.get(f"/scan/images/{image_id}").status_code in (401, 403)
    assert client.get("/scan/images/not-an-id", headers=patient).status_code == 404


def test_saving_needs_the_patient_to_confirm(client, people, monkeypatch):
    patient = people["patient"]
    image_id = _scan(client, patient, monkeypatch)
    body = {"medicines": [{"name": "Paracetamol"}], "image_ids": [image_id]}

    assert client.post("/user-prescriptions", headers=patient, json=body).status_code == 400
    assert client.get("/pillbox", headers=patient).json()["summary"]["total"] == 0

    ok = client.post("/user-prescriptions", headers=patient, json={**body, "verified": True})
    assert ok.status_code == 200, ok.text
    assert ok.json()["image_ids"] == [image_id]


def test_edited_schedule_is_what_gets_saved(client, people, monkeypatch):
    patient = people["patient"]
    image_id = _scan(client, patient, monkeypatch)
    meds = [
        {"name": "  Amoxicillin 500  ", "dosage": "500 mg", "morning": True, "night": True, "shorthand": "1-0-0"},
        {"name": "Cetirizine", "shorthand": "0-0-1"},          # no boxes ticked: shorthand decides
        {"name": "Vitamin D", "inferred_timing": ["afternoon"]},  # AI guess is the last resort
        {"name": "   "},                                          # nameless rows are dropped
    ]
    res = client.post("/user-prescriptions", headers=patient,
                      json={"medicines": meds, "image_ids": [image_id], "verified": True})
    assert res.status_code == 200, res.text

    slots = client.get("/pillbox", headers=patient).json()["slots"]
    where = {m["name"]: slot for slot, items in slots.items() for m in items}
    assert where["Amoxicillin 500"] in ("morning", "night")
    assert sorted(m["name"] for m in slots["morning"]) == ["Amoxicillin 500"]
    assert sorted(m["name"] for m in slots["night"]) == ["Amoxicillin 500", "Cetirizine"]
    assert [m["name"] for m in slots["afternoon"]] == ["Vitamin D"]

    # Only nameless rows: nothing to save
    assert client.post("/user-prescriptions", headers=patient,
                       json={"medicines": [{"name": " "}]}).status_code == 400


def test_someone_elses_photo_cannot_be_attached(client, people, monkeypatch):
    patient = people["patient"]
    image_id = _scan(client, patient, monkeypatch)
    thief, _ = register(client, "Other Pat", "thief.pat@medisync.app", "patient")
    res = client.post("/user-prescriptions", headers=thief,
                      json={"medicines": [{"name": "X"}], "image_ids": [image_id], "verified": True})
    assert res.status_code == 200
    assert res.json()["image_ids"] == []  # not theirs, so not linked


def test_history_and_doctor_view_show_the_scan(client, people, monkeypatch):
    patient, doctor, pid = people["patient"], people["doctor"], people["patient_id"]
    image_id = _scan(client, patient, monkeypatch)
    client.post("/user-prescriptions", headers=patient, json={
        "medicines": [{"name": "Paracetamol", "dosage": "500 mg", "morning": True}],
        "image_ids": [image_id], "verified": True})

    mine = client.get("/user-prescriptions", headers=patient).json()["prescriptions"][0]
    assert mine["image_ids"] == [image_id] and mine["verified_by_patient"] is True

    scans = client.get(f"/doctor/patient/{pid}", headers=doctor).json()["scans"]
    assert scans[0]["image_ids"] == [image_id]
    assert scans[0]["verified_by_patient"] is True
    assert scans[0]["medicines"][0]["name"] == "Paracetamol"
