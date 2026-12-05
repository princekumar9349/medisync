"""Mark a doctor account as verified:  python scripts/verify_doctor.py <email>"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from db import database  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    database.connect()
    users = database.get_users()
    if users is None:
        print("Database unavailable.")
        return 1
    result = users.update_one(
        {"email": sys.argv[1].lower(), "role": "doctor"}, {"$set": {"doctor_verified": True}}
    )
    print("Verified." if result.matched_count else "No doctor account with that email.")
    return 0 if result.matched_count else 1


if __name__ == "__main__":
    raise SystemExit(main())
