"""
api/realtime.py — Live updates.

  WS  /ws/events     Send {"token": "<jwt>"} first, then receive events
  GET /chat-unread   Unread doctor-chat messages for the caller
"""
import asyncio
import json
import logging

from bson import ObjectId
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from core.schemas import TokenData
from db import database
from security.sessions import SessionManager
from services.auth_service import decode_access_token, get_current_user
from services.realtime import hub

logger = logging.getLogger("Medisync.Realtime")
router = APIRouter(tags=["Realtime"])
AUTH_TIMEOUT_SECONDS = 10


@router.websocket("/ws/events")
async def events(websocket: WebSocket):
    await websocket.accept()
    # The token travels in the first message, not the URL, so it never reaches access logs
    try:
        first = await asyncio.wait_for(websocket.receive_text(), AUTH_TIMEOUT_SECONDS)
        user = decode_access_token(str(json.loads(first).get("token", "")))
    except WebSocketDisconnect:
        return
    except Exception:
        user = None
    if user is None or user.role == "caretaker" or (
        user.session_id and not SessionManager.is_session_valid(user.session_id)
    ):
        await websocket.close(code=1008)
        return

    for stale in hub.add(user.user_id, websocket):
        await stale.close(code=1001)
    try:
        await websocket.send_json({"type": "ready"})
        while True:
            if await websocket.receive_text() == "ping":
                await websocket.send_json({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        hub.remove(user.user_id, websocket)


@router.get("/chat-unread", summary="Unread doctor-chat messages")
def chat_unread(current_user: TokenData = Depends(get_current_user)):
    chats, users = database.get_doctor_chats(), database.get_users()
    if chats is None or users is None or not ObjectId.is_valid(current_user.user_id):
        return {"unread": 0}
    me = users.find_one({"_id": ObjectId(current_user.user_id)}, {"role": 1}) or {}
    if me.get("role") == "doctor":
        patients = [str(u["_id"]) for u in users.find({"assigned_doctors": current_user.user_id}, {"_id": 1})]
        query = {"user_id": {"$in": patients}, "sender": "user", "read": False}
    else:
        query = {"user_id": current_user.user_id, "sender": {"$ne": "user"}, "read": False}
    return {"unread": chats.count_documents(query)}
