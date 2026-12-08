"""Meta Conversions API: sent only when configured and consented, with personal details hashed."""

import asyncio
import hashlib
from types import SimpleNamespace
from uuid import uuid4

import httpx
from starlette.requests import Request

from conviya import meta
from conviya.config import Settings
from test_admin import client, eventually
from test_moderation import adult, console_client, local_database, make_staff
from test_foundation import origin, password


def request(cookie: str = ""):
    headers = [(b"user-agent", b"Mozilla/5.0 test"), (b"referer", b"http://localhost:3000/pricing")]
    if cookie:
        headers.append((b"cookie", cookie.encode()))
    return Request({"type": "http", "method": "POST", "path": "/", "headers": headers,
                    "client": ("203.0.113.9", 5000), "query_string": b""})


class Recorder:
    def __init__(self):
        self.sent = []

    def __call__(self, *args, **kwargs):
        recorder = self

        class Session:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *exc):
                return False

            def post(self, url, json, **kwargs):
                recorder.sent.append((url, json))

                class Response:
                    status = 200

                    async def __aenter__(self):
                        return self

                    async def __aexit__(self, *exc):
                        return False
                return Response()
        return Session()


def test_events_need_configuration_and_consent_and_hash_personal_details(monkeypatch):
    recorder = Recorder()
    monkeypatch.setattr(meta, "ClientSession", recorder)
    user_id = uuid4()

    def send(req):
        asyncio.run(meta.send(req, "Purchase", "pay_123", SimpleNamespace(email=" Asha@Example.com ", id=user_id), 39, "1-day pass"))

    monkeypatch.setattr(meta, "settings", Settings(_env_file=None))
    send(request("trust-meet-consent=all"))
    assert recorder.sent == []  # Not configured.

    monkeypatch.setattr(meta, "settings", Settings(_env_file=None, meta_pixel_id="1234567890", meta_capi_token="token"))
    send(request())
    send(request("trust-meet-consent=essential"))
    assert recorder.sent == []  # No consent.

    send(request("trust-meet-consent=all; _fbp=fb.1.1.2; _fbc=fb.1.1.abc"))
    url, body = recorder.sent[0]
    assert url.endswith("/1234567890/events") and body["access_token"] == "token"
    event = body["data"][0]
    assert event["event_name"] == "Purchase" and event["event_id"] == "pay_123"
    assert event["custom_data"] == {"currency": "INR", "value": 39, "content_name": "1-day pass"}
    assert event["event_source_url"] == "http://localhost:3000/pricing"
    data = event["user_data"]
    assert data["em"] == [hashlib.sha256(b"asha@example.com").hexdigest()]
    assert "asha" not in str(data).lower()
    assert data["fbp"] == "fb.1.1.2" and data["fbc"] == "fb.1.1.abc"
    assert data["client_user_agent"] == "Mozilla/5.0 test"


def test_sign_ups_record_their_ad_source_for_the_funnel(console):
    database = local_database()
    boss_site = client()
    try:
        boss = adult(boss_site)
        make_staff(database, boss["id"], "admin")
        admin = console_client(boss)
        tag = "fb" + uuid4().hex[:8]

        def signups():
            sources = {item["source"]: item for item in admin.get("admin/funnel?days=7").json()["sources"]}
            return sources.get(tag, {}).get("signups", 0)

        with httpx.Client(base_url=origin + "/api", headers={"Origin": origin}, timeout=30) as site:
            email = f"ad-{uuid4().hex[:10]}@example.com"
            created = site.post("auth/register", json={"email": email, "password": password, "display_name": "Ad Visitor",
                                                       "source": {"source": tag, "medium": "paid", "campaign": "Launch Dec"}})
            assert created.status_code == 202
            # Unsafe tags are refused rather than stored.
            assert site.post("auth/register", json={"email": "x" + email, "password": password, "display_name": "Ad Visitor",
                                                    "source": {"source": "<script>"}}).status_code == 422
        assert eventually(lambda: signups() == 1)
        only = admin.get(f"admin/funnel?days=7&source={tag}").json()
        assert only["source"] == tag and only["steps"][0]["count"] == 1
        assert admin.get("admin/funnel?days=7&source=direct").status_code == 200
    finally:
        boss_site.close()
