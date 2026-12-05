"""
services/scheduler.py — Background reminder system for Medisync.

Uses APScheduler to run periodic jobs:
  - check_and_send_reminders(): Runs every 30 minutes
    → Scans active prescriptions for upcoming/missed doses
    → Logs reminder events to dose_logs
    → Future-ready hook for push notifications

Usage:
    from services.scheduler import start_scheduler
    start_scheduler()   # called once at app startup
"""

import logging
from datetime import datetime, timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from db import database

logger = logging.getLogger("Medisync.Scheduler")

# Singleton scheduler instance
_scheduler = BackgroundScheduler(timezone="UTC")


# ─── Core Job ─────────────────────────────────────────────────────────────────

def check_and_send_reminders() -> None:
    """
    Periodic job that runs every 15 minutes.

    Escalation Logic:
      - 15 min late: Standard push notification
      - 30 min late: Persistent voice reminder (push)
      - 60 min late: AI Automated phone call
      - Repeated misses (3+ in 24h): Caregiver SMS escalation
    """
    prescriptions_col = database.get_prescriptions()
    dose_logs_col = database.get_dose_logs()
    users_col = database.get_users()

    if prescriptions_col is None or dose_logs_col is None or users_col is None:
        logger.debug("Scheduler: MongoDB unavailable — skipping reminder check.")
        return

    now = datetime.utcnow()

    # Slot → approximate UTC hours (real apps use user timezone, using dummy mapping here)
    SLOT_HOURS = {
        "morning": 7,
        "afternoon": 13,
        "night": 21,
    }

    logger.info(f"Scheduler running reminder check at {now.strftime('%H:%M UTC')}")

    try:
        from bson import ObjectId

        # Only slots that can fire right now (escalation windows: -16 to +32 min)
        due_slots = []
        for name, hour in SLOT_HOURS.items():
            offset = (now - now.replace(hour=hour, minute=0, second=0, microsecond=0)).total_seconds() / 60.0
            if -16 <= offset < 32:
                due_slots.append(name)

        active_prescriptions = list(
            prescriptions_col.find(
                {"medicines.schedule": {"$in": due_slots}},
                {"_id": 1, "user_id": 1, "medicines": 1},
            )
        ) if due_slots else []

        # Load every affected user with one query
        user_ids = {
            p["user_id"] for p in active_prescriptions
            if p.get("user_id") and ObjectId.is_valid(p["user_id"])
        }
        users_by_id = {
            str(u["_id"]): u
            for u in users_col.find(
                {"_id": {"$in": [ObjectId(i) for i in user_ids]}}, {"password_hash": 0}
            )
        } if user_ids else {}

        for prescription in active_prescriptions:
            user_id = prescription.get("user_id")
            user = users_by_id.get(user_id)
            if not user:
                continue

            prefs = user.get("calling_preferences", {})
            phone = user.get("phone")
            phone_verified = user.get("phone_verified", False)
            caregiver_phone = user.get("caregiver_phone")

            for med in prescription.get("medicines", []):
                med_name = med.get("name", "Unknown")
                expiry = med.get("expiry_date")

                if expiry and expiry < now:
                    continue

                for slot in med.get("schedule", []):
                    if slot not in due_slots:
                        continue

                    slot_time_today = now.replace(
                        hour=SLOT_HOURS[slot], minute=0, second=0, microsecond=0
                    )

                    # Delegate to the new domain-driven escalation engine
                    from escalation.engine import evaluate_dose
                    is_critical = med.get("priority") == "critical"
                    fcm_tokens = [t["token"] for t in user.get("fcm_tokens", []) if "token" in t]
                    evaluate_dose(
                        user_id=str(user_id),
                        med_name=med_name,
                        slot=slot,
                        med_id=str(prescription["_id"]),
                        slot_time=slot_time_today,
                        now=now,
                        is_critical=is_critical,
                        caregiver_phone=caregiver_phone,
                        expo_push_token=user.get("expo_push_token"),
                        fcm_tokens=fcm_tokens
                    )

        _check_caregiver_escalations(users_col, dose_logs_col, now)

    except Exception as e:
        logger.error(f" Scheduler error: {e}", exc_info=True)


def _check_caregiver_escalations(users_col, dose_logs_col, now: datetime) -> None:
    """SMS the caregiver when a patient has 3+ missed doses in 24h (once per day)."""
    from bson import ObjectId

    yesterday = now - timedelta(days=1)
    heavy = {
        row["_id"]: row["misses"]
        for row in dose_logs_col.aggregate([
            {"$match": {"status": {"$in": ["missed", "escalated_ai_call"]}, "timestamp": {"$gte": yesterday}}},
            {"$group": {"_id": "$user_id", "misses": {"$sum": 1}}},
            {"$match": {"misses": {"$gte": 3}}},
        ])
        if row["_id"] and ObjectId.is_valid(row["_id"])
    }
    if not heavy:
        return

    for user in users_col.find(
        {"_id": {"$in": [ObjectId(i) for i in heavy]}},
        {"name": 1, "caregiver_phone": 1, "calling_preferences": 1},
    ):
        user_id = str(user["_id"])
        caregiver_phone = user.get("caregiver_phone")
        if not caregiver_phone or not user.get("calling_preferences", {}).get("caregiver_escalation"):
            continue
        if dose_logs_col.find_one({
            "user_id": user_id,
            "status": "escalated_caregiver",
            "timestamp": {"$gte": yesterday},
        }):
            continue

        dose_logs_col.insert_one({
            "user_id": user_id,
            "med_id": "N/A",
            "medicine_name": "Multiple",
            "status": "escalated_caregiver",
            "timestamp": now,
            "note": f"{heavy[user_id]} misses in 24h",
        })
        logger.warning(f"Caregiver escalation triggered for user {user_id[:8]}!")

        from services.voice_provider import voice_client
        patient_name = user.get("name", "The patient")
        voice_client.send_sms(
            caregiver_phone,
            f"MediSync Alert: {patient_name} has missed multiple medication doses "
            "in the last 24 hours. Please check on them.",
        )
        call_logs_col = database.get_call_logs()
        if call_logs_col is not None:
            call_logs_col.insert_one({
                "user_id": user_id,
                "caregiver_phone": caregiver_phone,
                "timestamp": now,
                "type": "caregiver_sms",
            })


# ─── Startup ──────────────────────────────────────────────────────────────────

def start_scheduler() -> None:
    """
    Initialize and start the APScheduler background scheduler.

    Adds the reminder check job to run every 15 minutes.
    Safe to call multiple times (guards against double-start).
    """
    if _scheduler.running:
        logger.info("Scheduler already running — skipping start.")
        return

    _scheduler.add_job(
        func=check_and_send_reminders,
        trigger=IntervalTrigger(minutes=1),
        id="medication_reminder",
        name="Medication Dose Reminder Check",
        replace_existing=True,
        max_instances=1,
    )

    # Register analytics aggregation workers
    from analytics.workers.cron import register_analytics_jobs
    register_analytics_jobs(_scheduler)

    _scheduler.start()
    logger.info("Medication reminder scheduler started (every 1 minute).")


def stop_scheduler() -> None:
    """Gracefully shut down the scheduler (called on app shutdown)."""
    if _scheduler.running:
        _scheduler.shutdown(wait=False)
        logger.info(" Scheduler stopped.")


# ─── Push Notification Helper ─────────────────────────────────────────────────

def _send_push_to_user(user_id: str, med_name: str, slot: str, med_id: str, escalation_level: str) -> None:
    """
    Look up the user's Expo push token and send a real-time push notification.
    Silently skips if the user hasn't registered a push token.
    """
    try:
        users_col = database.get_users()
        if users_col is None:
            return

        from bson import ObjectId
        user = users_col.find_one({"_id": ObjectId(user_id)}, {"expo_push_token": 1, "fcm_tokens": 1})
        if not user:
            return

        title = "Medication Reminder"
        body = f"Time to take your {med_name} ({slot})."
        msg_type = "medicine_reminder"

        if escalation_level == "safe":
            title = f"💊 Upcoming: {med_name}"
            body = f"Your {slot} dose is due in 15 minutes."
        elif escalation_level == "due_soon":
            title = f"⏰ Due Soon: {med_name}"
            body = f"Please prepare to take your {slot} dose in 5 mins."
        elif escalation_level == "critical":
            title = f"❗ Due Now: {med_name}"
            body = f"It's time for your {slot} {med_name}!"
        elif escalation_level == "missed":
            title = f"⚠️ Missed Dose: {med_name}"
            body = f"You are 10 minutes late for {med_name}. Please log it."
        elif escalation_level == "voice_reminder":
            title = f"🚨 URGENT: Missed {med_name}!"
            body = f"You are 30+ minutes late. Please take it now."

        # Send via FCM explicitly if fcm_tokens exist
        from api.notifications import _send_fcm_push
        fcm_tokens = [t["token"] for t in user.get("fcm_tokens", []) if "token" in t]
        
        data_payload = {
            "type": msg_type,
            "medicineId": med_id,
            "med_name": med_name,
            "slot": slot,
            "escalation": escalation_level
        }

        if fcm_tokens:
            _send_fcm_push(fcm_tokens, title, body, data=data_payload)
            
        # Fallback to expo_push_token for older clients
        if user.get("expo_push_token"):
            from api.voice import send_push_sync
            send_push_sync(
                token=user["expo_push_token"],
                title=title,
                body=body,
                data=data_payload,
            )
    except Exception as e:
        logger.warning(f" Could not send push for user {str(user_id)[:8]}: {e}")

