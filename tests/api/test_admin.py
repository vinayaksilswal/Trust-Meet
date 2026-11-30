from uuid import uuid4

import httpx
import psycopg

from test_foundation import origin
from test_moderation import adult, local_database


def client():
    return httpx.Client(base_url=origin + "/api", headers={"Origin": origin}, timeout=30)


def staff(database, user_id, role):
    with psycopg.connect(database) as db:
        db.execute("INSERT INTO staff_roles (user_id, role, granted_by) VALUES (%s, %s, 'pytest') "
                   "ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role", (user_id, role))


def test_admin_portal_is_hidden_from_everyone_but_admins():
    database = local_database()
    member, moderator, admin = client(), client(), client()
    try:
        people = [adult(person) for person in (member, moderator, admin)]
        staff(database, people[1]["id"], "moderator")
        staff(database, people[2]["id"], "admin")
        for path in ("admin/overview", "admin/health", "admin/users", "admin/settings"):
            assert member.get(path).status_code == 404
            assert moderator.get(path).status_code == 404
            assert admin.get(path).status_code == 200
        assert admin.get("me").json()["admin"] is True and moderator.get("me").json()["admin"] is False
    finally:
        for person in (member, moderator, admin):
            person.close()


def test_admins_see_analytics_and_manage_accounts_and_communities():
    database = local_database()
    admin, member = client(), client()
    try:
        people = [adult(admin), adult(member)]
        staff(database, people[0]["id"], "admin")

        overview = admin.get("admin/overview").json()
        assert overview["users"]["total"] >= 2 and overview["users"]["verified"] >= 2
        series = admin.get("admin/timeseries", params={"days": 7}).json()
        assert len(series["days"]) == 7 and series["series"]["signups"][-1] >= 2
        health = admin.get("admin/health").json()
        assert health["checks"]["database"]["ok"] and health["checks"]["redis"]["ok"]

        found = admin.get("admin/users", params={"q": people[1]["email"]}).json()["users"]
        assert [row["id"] for row in found] == [people[1]["id"]] and found[0]["verified"]
        assert admin.post(f"admin/users/{people[1]['id']}/premium", json={"days": 7, "note": "captain"}).status_code == 200
        assert member.get("me").json()["premium_until"]
        assert admin.post(f"admin/users/{people[1]['id']}/premium/revoke", json={}).status_code == 200
        assert admin.post(f"admin/users/{people[1]['id']}/suspend", json={"note": "pytest"}).json() == {"status": "suspended"}
        assert member.get("me").status_code == 401
        assert admin.post(f"admin/users/{people[1]['id']}/reinstate", json={}).json() == {"status": "active"}
        assert admin.post(f"admin/users/{people[0]['id']}/suspend", json={}).status_code == 403  # Staff are managed from the CLI.
        detail = admin.get(f"admin/users/{people[1]['id']}").json()
        assert [row["action"] for row in detail["actions"][:4]] == ["reinstate", "suspend", "revoke_premium", "grant_premium"]

        slug = "a-" + uuid4().hex[:10]
        assert admin.post("communities", json={"slug": slug, "name": "Admin Test", "category": "other",
                                               "description": "Created to test admin community controls."}).status_code == 201
        assert admin.post(f"admin/communities/{slug}", json={"status": "hidden"}).json()["status"] == "hidden"
        assert member.get(f"communities/{slug}").status_code == 404
        assert any(row["slug"] == slug for row in admin.get("admin/communities", params={"status": "hidden"}).json()["communities"])
        assert admin.post(f"admin/communities/{slug}", json={"status": "active", "official": True}).json() == {"official": True, "status": "active"}
        assert member.get(f"communities/{slug}").json()["official"] is True
        assert admin.get("admin/billing").status_code == 200
    finally:
        admin.close()
        member.close()


def test_site_controls_pause_features_and_show_an_announcement():
    database = local_database()
    admin, member = client(), client()
    try:
        people = [adult(admin), adult(member)]
        staff(database, people[0]["id"], "admin")
        member.post("communities/cricket/join")
        paused = {"announcement": "Maintenance tonight", "announcement_tone": "warning", "signups_open": False,
                  "matchmaking_open": False, "posting_open": False, "lounges_open": False}
        assert admin.post("admin/settings", json=paused).json()["controls"] == paused
        assert client().get("site").json() == paused
        register = client().post("auth/register", json={"email": f"p-{uuid4().hex[:8]}@example.com",
                                                         "password": "test only long password 23!", "display_name": "Paused"})
        assert register.status_code == 503
        assert member.post("communities/cricket/posts", json={"title": "Paused post"}).status_code == 503
        search = {"search_id": str(uuid4()), "mode": "text", "start": True}
        assert member.post("matchmaking/search", json=search).status_code == 503
        log = admin.get("admin/audit").json()["actions"]
        assert log[0]["action"] == "settings_update" and "signups_open" in log[0]["note"]
    finally:
        admin.post("admin/settings", json={})  # Restore the defaults for the rest of the suite.
        admin.close()
        member.close()
    assert client().get("site").json()["signups_open"] is True
