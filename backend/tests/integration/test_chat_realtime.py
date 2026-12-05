"""Doctor-patient chat: live delivery, notifications, ordering and timestamps."""
from datetime import datetime, timedelta

from bson import ObjectId

from services.auth_service import create_access_token


def _user(db, role="patient", **extra):
    _id = ObjectId()
    db["users"].insert_one({"_id": _id, "email": f"{_id}@medisync.app", "name": "Ravi", "role": role, **extra})
    token = create_access_token({"sub": str(_id), "email": "t@medisync.app"})
    return str(_id), token, {"Authorization": f"Bearer {token}"}


def _pair(mock_mongo):
    db = mock_mongo["medisync_db"]
    doctor_id, doctor_token, doctor = _user(db, "doctor")
    patient_id, patient_token, patient = _user(db, assigned_doctors=[doctor_id])
    return db, (doctor_id, doctor_token, doctor), (patient_id, patient_token, patient)


def test_messages_arrive_live_both_ways(client, mock_mongo):
    db, (doctor_id, doctor_token, doctor), (patient_id, patient_token, patient) = _pair(mock_mongo)
    with client.websocket_connect("/ws/events") as doc_ws, client.websocket_connect("/ws/events") as pat_ws:
        doc_ws.send_json({"token": doctor_token})
        pat_ws.send_json({"token": patient_token})
        assert doc_ws.receive_json()["type"] == "ready"
        assert pat_ws.receive_json()["type"] == "ready"

        assert client.post("/doctor/message", json={"message": "hello doctor"}, headers=patient).status_code == 201
        event = doc_ws.receive_json()
        assert (event["from"], event["patient_id"], event["preview"]) == ("user", patient_id, "hello doctor")
        assert pat_ws.receive_json()["type"] == "chat"
        assert db["notifications"].count_documents({"user_id": doctor_id, "type": "patient_message"}) == 1
        assert client.get("/chat-unread", headers=doctor).json()["unread"] == 1

        assert client.post("/doctor/reply", json={"patient_id": patient_id, "message": "hi"}, headers=doctor).status_code == 200
        event = pat_ws.receive_json()
        assert (event["from"], event["preview"]) == ("doctor", "hi")
        assert client.get("/chat-unread", headers=patient).json()["unread"] == 1


def test_socket_rejects_bad_token(client, mock_mongo):
    with client.websocket_connect("/ws/events") as ws:
        ws.send_json({"token": "nonsense"})
        assert ws.receive()["type"] == "websocket.close"


def test_long_thread_shows_newest_and_marks_utc(client, mock_mongo):
    db, _, (patient_id, _, patient) = _pair(mock_mongo)
    start = datetime(2026, 1, 1)
    db["doctor_chats"].insert_many([
        {"user_id": patient_id, "sender": "user", "message": f"m{i}", "read": True,
         "timestamp": start + timedelta(minutes=i)} for i in range(60)
    ])
    messages = client.get("/doctor/messages", headers=patient).json()["messages"]
    assert (messages[0]["message"], messages[-1]["message"]) == ("m10", "m59")
    assert messages[-1]["timestamp"].endswith(("Z", "+00:00"))


def test_doctor_saved_medicines(client, mock_mongo):
    _, (_, _, doctor), (_, _, patient) = _pair(mock_mongo)
    body = {"medicines": [{"name": "Cetirizine", "dosage": "10 mg", "night": True}]}
    assert client.put("/rx/medicines", json=body, headers=doctor).status_code == 200
    assert client.get("/rx/medicines", headers=doctor).json()["medicines"][0]["name"] == "Cetirizine"
    assert client.get("/rx/medicines", headers=patient).status_code == 403
