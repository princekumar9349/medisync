"""
Live events to connected apps over WebSocket.

Connections are held in memory, which matches the single-worker deployment.
Running several API instances would need a shared broker (e.g. Redis pub/sub).
"""
import asyncio
import logging
from collections import defaultdict
from datetime import datetime, timezone

logger = logging.getLogger("Medisync.Realtime")
MAX_SOCKETS_PER_USER = 5


class Hub:
    def __init__(self):
        self._sockets: dict = defaultdict(list)
        self._loop: asyncio.AbstractEventLoop | None = None

    def add(self, user_id: str, socket) -> list:
        """Register a socket; returns older sockets that should now be closed."""
        self._loop = asyncio.get_running_loop()
        sockets = self._sockets[user_id]
        sockets.append(socket)
        overflow = sockets[:-MAX_SOCKETS_PER_USER]
        del sockets[:-MAX_SOCKETS_PER_USER]
        return overflow

    def remove(self, user_id: str, socket) -> None:
        sockets = self._sockets.get(user_id, [])
        if socket in sockets:
            sockets.remove(socket)
        if not sockets:
            self._sockets.pop(user_id, None)

    def publish(self, user_ids, event: dict) -> None:
        """Safe to call from request threads. Delivery is best effort."""
        if self._loop is None or self._loop.is_closed():
            return
        targets = [(uid, s) for uid in set(user_ids) for s in list(self._sockets.get(uid, []))]
        if targets:
            event = {**event, "at": datetime.now(timezone.utc).isoformat()}
            asyncio.run_coroutine_threadsafe(self._send(targets, event), self._loop)

    async def _send(self, targets, event):
        for user_id, socket in targets:
            try:
                await asyncio.wait_for(socket.send_json(event), timeout=5)
            except Exception:
                self.remove(user_id, socket)


hub = Hub()
