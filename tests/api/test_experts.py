"""Expert Sessions end to end: apply, approval, wallet credit, a call billed by the minute, payout."""

import psycopg
import pytest

from conviya.experts import share_of
from test_admin import client
from test_moderation import adult, console_client, local_database, make_staff


APPLICATION = {
    "name": "Asha Career Coach", "headline": "Career coaching for engineers", "category": "career",
    "bio": "I help software engineers plan their next move, prepare for interviews and negotiate offers. " * 2,
    "languages": ["english", "Hindi"], "experience_years": 8,
    "qualifications": "ICF certified coach. 8 years as an engineering manager.",
    "payout_upi": "asha.coach@okbank", "rate_inr": 10, "agree": True,
}


def wind_back(database, call_id, seconds):
    """Pretend the call started `seconds` ago, with both people still present now."""
    with psycopg.connect(database) as db:
        db.execute("UPDATE expert_calls SET accepted_at = now() - make_interval(secs => %s), "
                   "client_seen_at = now(), expert_seen_at = now() WHERE id = %s", (seconds, call_id))


def test_the_fee_is_rounded_in_the_experts_favour():
    assert share_of(1000, 20) == 800
    assert share_of(999, 20) == 800  # 199.8 paise of fee becomes 199.
    assert share_of(500, 0) == 500


def test_an_expert_is_approved_called_paid_by_the_minute_and_paid_out(console):
    database = local_database()
    expert_site, caller, admin_site = client(), client(), client()
    try:
        expert, person, boss = adult(expert_site), adult(caller), adult(admin_site)
        make_staff(database, boss["id"], "admin")
        admin = console_client(boss)

        # Onboarding: the application waits for review and is not listed.
        assert expert_site.post("experts/me", json=APPLICATION | {"agree": False}).status_code == 422
        assert expert_site.post("experts/me", json=APPLICATION | {"rate_inr": 500}).status_code == 422
        applied = expert_site.post("experts/me", json=APPLICATION)
        assert applied.status_code == 200, applied.text
        profile = applied.json()
        assert profile["status"] == "pending" and profile["languages"] == ["English", "Hindi"]
        expert_id = profile["id"]
        assert expert_id not in {item["id"] for item in client().get("experts").json()["experts"]}
        assert caller.get(f"experts/{expert_id}").status_code == 404
        assert expert_site.post("experts/me/availability", json={"available": True}).status_code == 409

        # Private details reach the console only; approval lists the expert.
        listed = {item["id"]: item for item in admin.get("admin/experts?status=pending").json()["experts"]}
        assert listed[expert_id]["payout_upi"] == "asha.coach@okbank"
        assert admin_site.get("admin/experts").status_code == 404
        assert admin.post(f"admin/experts/{expert_id}/review", json={"decision": "approve"}).status_code == 200
        assert expert_site.post("experts/me/availability", json={"available": True}).json()["available"]
        public = caller.get(f"experts/{expert_id}").json()
        assert public["online"] and public["rate_inr"] == 10 and "payout_upi" not in public and "qualifications" not in public

        # A call needs five minutes of balance.
        assert caller.post(f"experts/{expert_id}/call", json={}).status_code == 402
        assert admin.post(f"admin/users/{person['id']}/wallet", json={"amount_inr": 100, "note": "Launch credit"}).status_code == 200
        assert caller.get("wallet").json()["balance_inr"] == 100
        assert expert_site.post(f"experts/{expert_id}/call", json={}).status_code == 409  # Not yourself.

        requested = caller.post(f"experts/{expert_id}/call", json={})
        assert requested.status_code == 201, requested.text
        call = requested.json()
        assert call["state"] == "requested" and call["role"] == "client"
        assert caller.post(f"experts/{expert_id}/call", json={}).status_code == 409
        incoming = expert_site.get("experts/me").json()["incoming"]
        assert incoming["id"] == call["id"] and incoming["role"] == "expert"
        assert caller.post(f"expert-calls/{call['id']}/accept", json={}).status_code == 409  # Only the expert accepts.
        assert client().get(f"expert-calls/{call['id']}").status_code == 401

        # The first minute is paid as the call starts.
        active = expert_site.post(f"expert-calls/{call['id']}/accept", json={}).json()
        assert active["state"] == "active" and active["minutes"] == 1 and active["earned_inr"] == 8
        assert caller.get(f"expert-calls/{call['id']}").json()["balance_inr"] == 90
        assert caller.post(f"expert-calls/{call['id']}/media", json={}).status_code == 200

        # Two and a half minutes in, the third minute has started and is charged.
        wind_back(database, call["id"], 150)
        during = caller.get(f"expert-calls/{call['id']}").json()
        assert during["minutes"] == 3 and during["charged_inr"] == 30 and during["balance_inr"] == 70
        ended = caller.post(f"expert-calls/{call['id']}/end", json={}).json()
        assert ended["state"] == "ended" and ended["end_reason"] == "client" and ended["charged_inr"] == 30
        assert caller.post(f"expert-calls/{call['id']}/media", json={}).status_code == 409
        assert caller.post(f"expert-calls/{call['id']}/rate", json={"rating": 5}).status_code == 204
        history = caller.get("wallet").json()["entries"]
        assert [(entry["kind"], entry["amount_inr"]) for entry in history] == [("call", -30), ("credit", 100)]
        me = expert_site.get("experts/me").json()["profile"]
        assert me["earned_inr"] == 24 and me["owed_inr"] == 24 and me["minutes_total"] == 3 and me["rating"] == 5

        # A call stops when the balance cannot pay for the next minute: ₹70 buys 7 minutes.
        second = caller.post(f"experts/{expert_id}/call", json={}).json()
        expert_site.post(f"expert-calls/{second['id']}/accept", json={})
        wind_back(database, second["id"], 20 * 60)
        stopped = caller.get(f"expert-calls/{second['id']}").json()
        assert stopped["state"] == "ended" and stopped["end_reason"] == "balance"
        assert stopped["minutes"] == 7 and stopped["balance_inr"] == 0
        assert caller.post(f"experts/{expert_id}/call", json={}).status_code == 402

        # Payouts cannot exceed what is owed, and are recorded.
        owed = 24 + 56
        assert admin.post(f"admin/experts/{expert_id}/payout", json={"amount_inr": owed + 1, "reference": "UPI 1"}).status_code == 409
        paid = admin.post(f"admin/experts/{expert_id}/payout", json={"amount_inr": owed, "reference": "UPI 123456"}).json()
        assert paid["owed_inr"] == 0 and paid["paid_out_inr"] == owed

        # Editing what people see sends the profile back to review; the rate alone does not.
        assert expert_site.post("experts/me", json=APPLICATION | {"rate_inr": 12}).json()["status"] == "approved"
        assert expert_site.post("experts/me", json=APPLICATION | {"rate_inr": 12, "headline": "A new headline here"}).json()["status"] == "pending"
    finally:
        for person_client in (expert_site, caller, admin_site):
            person_client.close()


@pytest.mark.parametrize("amount", [0, 99, 5000])
def test_wallet_top_ups_only_come_in_the_offered_amounts(amount):
    site = client()
    try:
        adult(site)
        # Billing is off locally, so a valid amount is refused as unavailable, an invalid one as invalid.
        assert site.post("wallet/topup", json={"amount_inr": amount}).status_code == 422
        assert site.post("wallet/topup", json={"amount_inr": 100}).status_code == 503
    finally:
        site.close()
