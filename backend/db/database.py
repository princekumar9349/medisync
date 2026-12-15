"""
db/database.py — MongoDB connection singleton for Medisync.

Works with a local MongoDB, a self-hosted MongoDB on AWS EC2, or Atlas.
TLS behaviour comes from the connection settings:
  - mongodb://localhost...         plain (local development / same Docker network)
  - ?tls=true + MONGO_TLS_CA_FILE  self-hosted server with your own CA
  - mongodb+srv://...              Atlas (TLS verified with the certifi bundle)

Certificate validation is never silently disabled.
"""

import os
import logging
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.collection import Collection
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("Medisync.DB")

# ─── Connection ───────────────────────────────────────────────────────────────

MONGO_URI: str = os.getenv("MONGO_URI") or "mongodb://localhost:27017"
MONGO_DB_NAME: str = os.getenv("MONGO_DB_NAME") or "medisync_db"

# Singleton state
_client: MongoClient | None = None
_db = None
MONGO_AVAILABLE: bool = False


def _client_options() -> dict:
    options = {
        "serverSelectionTimeoutMS": 5000,
        "connectTimeoutMS": 10000,
        "socketTimeoutMS": 20000,
        "maxPoolSize": int(os.getenv("MONGO_MAX_POOL_SIZE", "50")),
        "retryWrites": True,
        "appname": "medisync-api",
    }
    ca_file = os.getenv("MONGO_TLS_CA_FILE", "")
    if ca_file:
        options.update(tls=True, tlsCAFile=ca_file)
    elif MONGO_URI.startswith("mongodb+srv://"):
        import certifi
        options.update(tlsCAFile=certifi.where())
    return options


def connect() -> None:
    """Connect to MongoDB. In production/staging a failure aborts startup."""
    global _client, _db, MONGO_AVAILABLE

    try:
        _client = MongoClient(MONGO_URI, **_client_options())
        _client.admin.command("ping")
        _db = _client[MONGO_DB_NAME]
        MONGO_AVAILABLE = True
        logger.info(f"MongoDB connected — database: {MONGO_DB_NAME}")
        _ensure_indexes()
    except Exception as err:
        if _client is not None:
            _client.close()
        _client, _db, MONGO_AVAILABLE = None, None, False
        # Only the error type: driver messages can echo connection details.
        logger.error(f"MongoDB unavailable ({type(err).__name__}).")
        if os.getenv("ENV", "development").lower() in ("production", "staging"):
            raise RuntimeError("Cannot start without a database connection.") from err


# ─── Indexes ──────────────────────────────────────────────────────────────────

_INDEXES: list[tuple[str, list, dict]] = [
    ("users", [("email", ASCENDING)], {"unique": True}),
    ("users", [("patient_id", ASCENDING)], {}),
    ("users", [("assigned_doctors", ASCENDING)], {}),
    ("users", [("phone", ASCENDING)], {}),
    ("prescriptions", [("user_id", ASCENDING), ("created_at", DESCENDING)], {}),
    # Compound indexes for time-window dose log queries (core of analytics)
    ("dose_logs", [("user_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("dose_logs", [("user_id", ASCENDING), ("med_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("dose_logs", [("user_id", ASCENDING), ("medicine_name", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("escalation_history", [("user_id", ASCENDING), ("medicine_name", ASCENDING), ("triggeredAt", DESCENDING)], {}),
    ("insights", [("user_id", ASCENDING), ("generated_at", DESCENDING)], {}),
    ("symptoms", [("user_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("doctor_chats", [("user_id", ASCENDING), ("timestamp", ASCENDING)], {}),
    ("clinical_notes", [("doctor_id", ASCENDING), ("patient_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("followups", [("doctor_id", ASCENDING), ("status", ASCENDING), ("follow_up_date", ASCENDING)], {}),
    ("patient_memory", [("user_id", ASCENDING)], {"unique": True}),
    ("scan_intelligence", [("user_id", ASCENDING), ("scanned_at", DESCENDING)], {}),
    ("emergencies", [("user_id", ASCENDING), ("status", ASCENDING), ("created_at", DESCENDING)], {}),
    ("notifications", [("user_id", ASCENDING), ("read", ASCENDING), ("created_at", DESCENDING)], {}),
    ("notifications", [("user_id", ASCENDING), ("type", ASCENDING)], {}),
    # OTPs / reset codes are purged automatically once expired
    ("otps", [("expires_at", ASCENDING)], {"expireAfterSeconds": 0, "name": "otp_ttl"}),
    ("otps", [("user_id", ASCENDING)], {}),
    ("otps", [("email", ASCENDING), ("type", ASCENDING)], {}),
    # Security / audit
    ("audit_logs", [("timestamp", DESCENDING)], {}),
    ("audit_logs", [("actor_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("audit_logs", [("target_id", ASCENDING)], {}),
    ("audit_logs", [("patient_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("sessions", [("session_id", ASCENDING)], {"unique": True}),
    ("sessions", [("user_id", ASCENDING)], {}),
    ("sessions", [("expires_at", ASCENDING)], {"expireAfterSeconds": 0, "name": "session_ttl"}),
    # Analytics
    ("analytics_snapshots", [("user_id", ASCENDING)], {"unique": True}),
    ("analytics_snapshots", [("risk.score", DESCENDING), ("adherence.score_7d", ASCENDING)], {"name": "risk_ranking"}),
    ("patient_timelines", [("user_id", ASCENDING), ("timestamp", DESCENDING)], {}),
    ("ai_metrics", [("timestamp", ASCENDING)], {"expireAfterSeconds": 60 * 60 * 24 * 90, "name": "ai_metrics_ttl"}),
    ("ai_metrics", [("provider", ASCENDING), ("timestamp", DESCENDING)], {}),
    # Digital prescriptions
    ("digital_prescriptions", [("patient_id", ASCENDING), ("created_at", DESCENDING)], {}),
    ("digital_prescriptions", [("doctor_id", ASCENDING), ("created_at", DESCENDING)], {}),
    ("digital_prescriptions", [("rx_number", ASCENDING)], {"unique": True}),
    # OCR
    ("ocr_jobs", [("user_id", ASCENDING), ("created_at", DESCENDING)], {}),
    ("ocr_cache", [("image_hash", ASCENDING)], {"unique": True}),
    ("prescription_extractions", [("job_id", ASCENDING)], {"unique": True}),
    ("scan_images", [("owner_id", ASCENDING), ("created_at", DESCENDING)], {}),
]


def _ensure_indexes() -> None:
    """Create indexes (idempotent). One failure never blocks the others."""
    failed = 0
    for collection, keys, options in _INDEXES:
        try:
            _db[collection].create_index(keys, **options)
        except Exception as e:
            failed += 1
            logger.warning(f"Index creation failed on {collection} {keys}: {e}")
    logger.info(f"MongoDB indexes ensured ({len(_INDEXES) - failed}/{len(_INDEXES)}).")


# ─── Collection Accessors ─────────────────────────────────────────────────────

def _collection(name: str) -> Collection | None:
    return _db[name] if _db is not None else None

def get_users() -> Collection | None:
    return _collection("users")

def get_prescriptions() -> Collection | None:
    return _collection("prescriptions")

def get_digital_prescriptions() -> Collection | None:
    """Doctor-issued prescriptions (immutable apart from cancellation)."""
    return _collection("digital_prescriptions")

def get_medications() -> Collection | None:
    return _collection("medications")

def get_dose_logs() -> Collection | None:
    return _collection("dose_logs")

def get_insights() -> Collection | None:
    return _collection("insights")

def get_doctor_chats() -> Collection | None:
    return _collection("doctor_chats")

def get_symptoms() -> Collection | None:
    return _collection("symptoms")

def get_patient_memory() -> Collection | None:
    """Patient memory collection — accumulated across prescriptions for chatbot continuity."""
    return _collection("patient_memory")

def get_scan_intelligence() -> Collection | None:
    """Stores full /scan/analyze results (raw OCR + structured JSON) for auditability."""
    return _collection("scan_intelligence")

def get_otps() -> Collection | None:
    """Stores temporary OTPs for phone verification."""
    return _collection("otps")

def get_call_logs() -> Collection | None:
    """Stores logs of AI calls and Caregiver escalations."""
    return _collection("call_logs")

def get_emergencies() -> Collection | None:
    """Stores patient emergency SOS requests with status tracking."""
    return _collection("emergencies")

def get_notifications() -> Collection | None:
    """Notification inbox — stores all user notifications with read state and analytics."""
    return _collection("notifications")

# ─── Security & Audit Collection Accessors ───────────────────────────────────

def get_audit_logs() -> Collection | None:
    """Immutable audit trail for critical state mutations."""
    return _collection("audit_logs")

def get_sessions() -> Collection | None:
    """Stateful sessions (currently used for caregiver mode)."""
    return _collection("sessions")

# ─── Analytics Collection Accessors ──────────────────────────────────────────

def get_analytics_snapshots() -> Collection | None:
    """Pre-computed per-user analytics snapshots. Primary read target for all dashboard APIs."""
    return _collection("analytics_snapshots")

def get_ai_metrics() -> Collection | None:
    """Per-request AI observability. Written by the AI Gateway on every response."""
    return _collection("ai_metrics")

def get_patient_timelines() -> Collection | None:
    """Chronological event log per patient. Used for timeline visualization and future AI training."""
    return _collection("patient_timelines")

# ─── OCR System Accessors ────────────────────────────────────────────────────

def get_ocr_jobs() -> Collection | None:
    return _collection("ocr_jobs")

def get_ocr_cache() -> Collection | None:
    return _collection("ocr_cache")

def get_scan_images() -> Collection | None:
    """Original photos of scanned prescriptions (kept permanently)."""
    return _collection("scan_images")

def get_prescription_extractions() -> Collection | None:
    return _collection("prescription_extractions")

def ping() -> bool:
    """Live health check — used by /health-check endpoint."""
    if _client is None or not MONGO_AVAILABLE:
        return False
    try:
        _client.admin.command("ping")
        return True
    except Exception:
        return False
