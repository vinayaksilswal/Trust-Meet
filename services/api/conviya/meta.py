"""Meta Conversions API: tells Meta about sign-ups and purchases, so ads can be measured and optimised.

Only sent when META_PIXEL_ID and META_CAPI_TOKEN are set, and only for people who accepted
advertising cookies on the website (the `trust-meet-consent=all` cookie). Personal details are
SHA-256 hashed before they leave, as Meta requires. Each event carries the same event ID the
browser pixel uses, so Meta counts a purchase once even when both report it.
Failures are logged and never affect the user's request.
"""

import hashlib
import logging
from uuid import UUID

from aiohttp import ClientError, ClientSession, ClientTimeout
from fastapi import Request

from .config import settings
from .runtime import client_country, now


logger = logging.getLogger(__name__)
GRAPH = "https://graph.facebook.com/v21.0"
CONSENT_COOKIE = "trust-meet-consent"


def enabled() -> bool:
    return bool(settings.meta_pixel_id and settings.meta_capi_token)


def consented(request: Request | None) -> bool:
    return request is not None and request.cookies.get(CONSENT_COOKIE) == "all"


def hashed(value: str) -> str:
    return hashlib.sha256(value.strip().casefold().encode()).hexdigest()


def user_data(request: Request, email: str, user_id: UUID) -> dict:
    data = {"em": [hashed(email)], "external_id": [hashed(str(user_id))]}
    ip = getattr(request.state, "trusted_client_ip", None) or (request.client.host if request.client else None)
    if ip:
        data["client_ip_address"] = ip
    agent = request.headers.get("user-agent")
    if agent:
        data["client_user_agent"] = agent[:512]
    for cookie in ("_fbp", "_fbc"):
        value = request.cookies.get(cookie)
        if value and len(value) < 256:
            data[cookie[1:]] = value
    country = client_country(request)
    if country:
        data["country"] = [hashed(country)]
    return data


async def send(request: Request | None, name: str, event_id: str, user,
               value: float | None = None, content: str | None = None):
    """Report one event, if Meta is configured and this person consented. Never raises."""
    if not enabled() or not consented(request):
        return
    event = {
        "event_name": name, "event_time": int(now().timestamp()), "event_id": event_id[:64],
        "action_source": "website", "user_data": user_data(request, user.email, user.id),
    }
    origin = settings.web_origin
    referer = request.headers.get("referer", "")
    event["event_source_url"] = referer if referer.startswith(origin + "/") else origin + "/"
    custom = {}
    if value is not None:
        custom |= {"currency": "INR", "value": round(value, 2)}
    if content:
        custom["content_name"] = content
    if custom:
        event["custom_data"] = custom
    body = {"data": [event], "access_token": settings.meta_capi_token}
    if settings.meta_test_event_code:
        body["test_event_code"] = settings.meta_test_event_code
    try:
        async with ClientSession(timeout=ClientTimeout(total=3)) as client:
            async with client.post(f"{GRAPH}/{settings.meta_pixel_id}/events", json=body, allow_redirects=False) as response:
                if response.status >= 300:
                    logger.warning("Meta Conversions API refused %s (status %s)", name, response.status)
    except (ClientError, TimeoutError, OSError) as exc:
        logger.warning("Meta Conversions API unreachable for %s (%s)", name, type(exc).__name__)
