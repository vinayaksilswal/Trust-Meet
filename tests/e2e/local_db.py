"""Test-only helper for browser tests: approve an expert or credit a wallet in the LOCAL database.

Usage: python tests/e2e/local_db.py approve <email> | credit <email> <rupees>
Refuses to run against anything but a database on this machine.
"""

import os
import sys

import psycopg
from sqlalchemy.engine import make_url

url = make_url(os.environ["DATABASE_URL"])
if url.host not in {"127.0.0.1", "localhost", "::1"}:
    sys.exit("Refusing: DATABASE_URL is not a local database.")
database = url.set(drivername="postgresql").render_as_string(hide_password=False)
command, email, *rest = sys.argv[1:]
with psycopg.connect(database) as db:
    user = db.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
    if not user:
        sys.exit("No such account.")
    if command == "approve":
        db.execute("UPDATE expert_profiles SET status = 'approved', reviewed_at = now() WHERE user_id = %s", user)
    elif command == "credit":
        paise = int(rest[0]) * 100
        db.execute("INSERT INTO wallets (user_id, balance_paise) VALUES (%s, %s) ON CONFLICT (user_id) "
                   "DO UPDATE SET balance_paise = wallets.balance_paise + EXCLUDED.balance_paise", (user[0], paise))
        db.execute("INSERT INTO wallet_entries (id, user_id, kind, amount_paise, ref, note) "
                   "VALUES (gen_random_uuid(), %s, 'credit', %s, gen_random_uuid()::text, 'Test credit')", (user[0], paise))
    else:
        sys.exit("Unknown command.")
