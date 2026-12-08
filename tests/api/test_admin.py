import time
from uuid import uuid4

import httpx

from test_foundation import origin
from test_moderation import adult, console_client, local_database, make_staff, password


def client():
    return httpx.Client(base_url=origin + "/api", headers={"Origin": origin}, timeout=30)


def eventually(check):
    # The console and the API are separate processes, and the API caches site controls for 5 seconds.
    for _ in range(40):
        if check():
            return True
        time.sleep(0.25)
    return check()


def test_the_website_has_no_admin_or_moderation_routes():
    database = local_database()
    site = client()
    try:
        account = adult(site)
        make_staff(database, account["id"], "admin")
        me = site.get("me").json()
        assert "admin" not in me and "moderator" not in me
        for path in ("admin/overview", "admin/settings", "moderation/reports", "moderation/overview"):
            assert site.get(path).status_code == 404
        assert site.post("admin/settings", json={}).status_code == 404
        assert site.post("console/login", json={"email": account["email"], "password": password}).status_code == 404
    finally:
        site.close()


def test_the_console_answers_only_staff_on_this_machine(console):
    database = local_database()
    member, moderator_site, admin_site = client(), client(), client()
    try:
        people = [adult(person) for person in (member, moderator_site, admin_site)]
        rejected = httpx.post(console + "/console/login", headers={"Origin": console},
                              json={"email": people[0]["email"], "password": password})
        assert rejected.status_code == 401  # Ordinary accounts cannot sign in.
        assert httpx.get(console + "/admin/overview").status_code == 401
        # Another host name (DNS rebinding) or a foreign origin is refused before any route runs.
        assert httpx.get(console + "/console/session", headers={"Host": "evil.example"}).status_code == 421
        assert httpx.post(console + "/console/login", headers={"Origin": "https://evil.example"},
                          json={"email": people[0]["email"], "password": password}).status_code == 403

        make_staff(database, people[1]["id"], "moderator")
        make_staff(database, people[2]["id"], "admin")
        moderator, admin = console_client(people[1]), console_client(people[2])
        assert moderator.get("console/session").json()["role"] == "moderator"
        assert admin.get("console/session").json()["role"] == "admin"
        for path in ("admin/overview", "admin/health", "admin/users", "admin/settings"):
            assert moderator.get(path).status_code == 404
            assert admin.get(path).status_code == 200
        assert moderator.get("moderation/reports").status_code == 200
        index = admin.get("/")
        assert index.status_code == 200 and "frame-ancestors 'none'" in index.headers["content-security-policy"]
        assert admin.post("console/logout", json={}).status_code == 204
        assert admin.get("admin/overview").status_code == 401
        moderator.close()
        admin.close()
    finally:
        for person in (member, moderator_site, admin_site):
            person.close()


def test_admins_see_analytics_and_manage_accounts_and_communities(console):
    database = local_database()
    admin_site, member = client(), client()
    try:
        people = [adult(admin_site), adult(member)]
        make_staff(database, people[0]["id"], "admin")
        admin = console_client(people[0])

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
        assert admin_site.post("communities", json={"slug": slug, "name": "Admin Test", "category": "other",
                                                    "description": "Created to test admin community controls."}).status_code == 201
        assert admin.post(f"admin/communities/{slug}", json={"status": "hidden"}).json()["status"] == "hidden"
        assert member.get(f"communities/{slug}").status_code == 404
        assert any(row["slug"] == slug for row in admin.get("admin/communities", params={"status": "hidden"}).json()["communities"])
        assert admin.post(f"admin/communities/{slug}", json={"status": "active", "official": True}).json() == {"official": True, "status": "active"}
        assert member.get(f"communities/{slug}").json()["official"] is True
        assert admin.get("admin/billing").status_code == 200
        admin.close()
    finally:
        admin_site.close()
        member.close()


def test_site_controls_pause_features_and_show_an_announcement(console):
    database = local_database()
    admin_site, member = client(), client()
    admin = None
    try:
        people = [adult(admin_site), adult(member)]
        make_staff(database, people[0]["id"], "admin")
        admin = console_client(people[0])
        member.post("communities/cricket/join")
        paused = {"announcement": "Maintenance tonight", "announcement_tone": "warning", "signups_open": False,
                  "matchmaking_open": False, "posting_open": False, "lounges_open": False}
        assert admin.post("admin/settings", json=paused).json()["controls"] == paused
        assert eventually(lambda: client().get("site").json() == paused)
        register = client().post("auth/register", json={"email": f"p-{uuid4().hex[:8]}@example.com",
                                                         "password": "test only long password 23!", "display_name": "Paused"})
        assert register.status_code == 503
        assert member.post("communities/cricket/posts", json={"title": "Paused post"}).status_code == 503
        search = {"search_id": str(uuid4()), "mode": "text", "start": True}
        assert member.post("matchmaking/search", json=search).status_code == 503
        log = admin.get("admin/audit").json()["actions"]
        assert log[0]["action"] == "settings_update" and "signups_open" in log[0]["note"]
    finally:
        if admin:
            admin.post("admin/settings", json={})  # Restore the defaults for the rest of the suite.
            admin.close()
        admin_site.close()
        member.close()
    assert eventually(lambda: client().get("site").json()["signups_open"] is True)


def test_the_funnel_follows_new_accounts_from_sign_up_to_the_paid_offer(console):
    database = local_database()
    newcomer, admin_site = client(), client()
    try:
        boss = adult(admin_site)
        make_staff(database, boss["id"], "admin")
        admin = console_client(boss)

        def steps():
            return {step["key"]: step for step in admin.get("admin/funnel?days=7").json()["steps"]}

        before = steps()
        adult(newcomer)
        # Seeing the offer is kept once per account, however often it is shown.
        assert newcomer.post("billing/offer-seen", json={}).status_code == 204
        assert newcomer.post("billing/offer-seen", json={}).status_code == 204
        after = steps()
        for key in ("signed_up", "verified", "offer_seen"):
            assert after[key]["count"] == before[key]["count"] + 1, key
        assert after["paid"]["count"] == before["paid"]["count"]
        assert list(after) == ["signed_up", "verified", "first_call", "engaged", "returned", "offer_seen", "checkout", "paid"]
        assert 0 < after["verified"]["of_signups"] <= 1
        assert after["checkout"]["base"] == "offer_seen" and after["offer_seen"]["base"] is None
        # Only signed-in accounts are counted, and only admins can read the funnel.
        assert client().post("billing/offer-seen", json={}).status_code == 401
        assert admin_site.get("admin/funnel").status_code == 404
        assert admin.get("admin/funnel?days=3").status_code == 422
    finally:
        newcomer.close()
        admin_site.close()


def test_the_launch_check_reads_the_live_site_and_names_what_blocks_paid_traffic(console):
    database = local_database()
    admin_site = client()
    try:
        boss = adult(admin_site)
        make_staff(database, boss["id"], "admin")
        report = console_client(boss).get("admin/launch").json()
        checks = {item["key"]: item for item in report["checks"]}
        assert set(checks) == {"site", "legal", "domain", "payments", "plus", "search", "moderation", "reports", "experts"}
        assert checks["site"]["ok"]  # The local website answers.
        # Locally there is no domain, no payments and placeholder legal details, so it is not ready, and says how to fix it.
        assert not report["ready"] and report["blockers"] >= 2
        for key in ("domain", "payments", "legal"):
            assert not checks[key]["ok"] and checks[key]["fix"]
        assert admin_site.get("admin/launch").status_code == 404
    finally:
        admin_site.close()
