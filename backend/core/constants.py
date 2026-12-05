"""Shared constant values."""


class EscalationLevel:
    SAFE = "SAFE"                 # T-15
    DUE_SOON = "DUE_SOON"         # T-5
    CRITICAL = "CRITICAL"         # T=0
    MISSED = "MISSED"             # T+10
    ESCALATED_SOFT = "ESCALATED_SOFT"  # T+15 (Caregiver Info)
    ESCALATED_HIGH = "ESCALATED_HIGH"  # T+30 (Caregiver Action/Voice)

class EscalationStatus:
    TRIGGERED = "triggered"
    DELIVERED = "delivered"
    ACKNOWLEDGED = "acknowledged"
    FAILED = "failed"


class NotificationType:
    MEDICINE_REMINDER = "medicine_reminder"
    CAREGIVER_ALERT = "caretaker_alert"
    EMERGENCY = "emergency"
    AI_WARNING = "ai_warning"
    SYSTEM_INFO = "system"
