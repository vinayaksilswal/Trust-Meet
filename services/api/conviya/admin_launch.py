"""Operator console: is the live site ready to take paid traffic?

The console runs on the operator's machine with its own settings, so facts about the live website
(payments switched on, legal pages filled in, search engines allowed) are checked by fetching the
public site itself, never assumed from local configuration. Facts about people (moderators,
approved experts, unanswered reports) come from the shared database.
"""

from datetime import timedelta
from urllib.parse import urlsplit

from aiohttp import ClientError, ClientSession, ClientTimeout
from sqlalchemy import func, select

from .admin import Admin, router
from .config import settings
from .experts_models import ExpertProfile
from .identity import Db
from .models import Report, StaffRole
from .runtime import now


async def fetch(client: ClientSession, path: str) -> tuple[int | None, str]:
    try:
        async with client.get(settings.web_origin + path, allow_redirects=True) as response:
            return response.status, (await response.text())[:400_000]
    except (ClientError, TimeoutError, OSError, UnicodeDecodeError):
        return None, ""


def check(key: str, label: str, ok: bool | None, detail: str, fix: str = "", blocking: bool = True):
    return {"key": key, "label": label, "ok": ok, "detail": detail, "fix": "" if ok else fix, "blocking": blocking}


@router.get("/launch")
async def launch(admin: Admin, db: Db):
    site = settings.web_origin
    host = urlsplit(site).hostname or ""
    async with ClientSession(timeout=ClientTimeout(total=10), headers={"User-Agent": "TrustMeetConsole/1.0"}) as client:
        terms_status, terms = await fetch(client, "/terms")
        _, robots = await fetch(client, "/robots.txt")
        catalog_status, catalog = await fetch(client, "/api/billing/catalog")
        experts_status, _ = await fetch(client, "/api/experts")
    reachable = terms_status == 200
    billing_on = '"enabled":true' in catalog.replace(" ", "")
    plus_on = '"plus_available":true' in catalog.replace(" ", "")
    blocked = any(line.strip().casefold() == "disallow: /" for line in robots.splitlines())

    moderators = await db.scalar(select(func.count()).select_from(StaffRole)) or 0
    approved = await db.scalar(select(func.count()).select_from(ExpertProfile).where(ExpertProfile.status == "approved")) or 0
    waiting = await db.scalar(select(func.count()).select_from(ExpertProfile).where(ExpertProfile.status == "pending")) or 0
    stale = await db.scalar(select(func.count()).select_from(Report).where(
        Report.state == "open", Report.created_at < now() - timedelta(hours=24))) or 0

    checks = [
        check("site", "The live site answers", reachable, f"{site} returned {terms_status or 'no answer'}.",
              "Check the deployment in Vercel, and that WEB_ORIGIN in this console's settings is the live address."),
        check("legal", "Business details on legal pages", reachable and "[Registered" not in terms and "[support" not in terms,
              "Terms, Contact and Refunds show your registered name, address and support email." if "[Registered" not in terms
              else "Terms, Contact and Refunds still show placeholders like [Registered business name].",
              "In Vercel, set NEXT_PUBLIC_OPERATOR_NAME, NEXT_PUBLIC_OPERATOR_ADDRESS, NEXT_PUBLIC_SUPPORT_EMAIL, "
              "NEXT_PUBLIC_SUPPORT_PHONE, NEXT_PUBLIC_GRIEVANCE_OFFICER, NEXT_PUBLIC_GRIEVANCE_EMAIL and "
              "NEXT_PUBLIC_JURISDICTION, then redeploy. Meta and Razorpay both review these pages."),
        check("domain", "Your own domain", not host.endswith(".vercel.app") and host not in {"localhost", "127.0.0.1"},
              f"The site runs at {host}.",
              "Add your domain in Vercel, then set NEXT_PUBLIC_SITE_URL and WEB_ORIGIN to it. Meta domain verification needs it."),
        check("payments", "Payments switched on", catalog_status == 200 and billing_on,
              "Passes and wallet top-ups can be bought." if billing_on else "Nobody can pay yet.",
              "Set ENABLE_BILLING=true with Razorpay live keys and the webhook secret in Vercel (docs/PAYMENTS.md)."),
        check("plus", "Plus monthly plan", catalog_status == 200 and plus_on,
              "The Plus subscription can be bought." if plus_on else "Plus is not on sale.",
              "Create the monthly plan in Razorpay at your Plus price and set RAZORPAY_PLUS_PLAN_ID.", blocking=False),
        check("search", "Search engines allowed", bool(robots) and not blocked,
              "robots.txt allows crawling." if not blocked else "robots.txt blocks every search engine.",
              "Set NEXT_PUBLIC_SITE_INDEXABLE=true once the domain is live, then submit the sitemap in Search Console.",
              blocking=False),
        check("moderation", "Moderators appointed", moderators >= 2, f"{moderators} staff account(s).",
              "Grant at least two people: python -m conviya.moderation_ops grant --role moderator. Paid traffic brings reports fast."),
        check("reports", "Reports answered within a day", stale == 0,
              "No report has waited more than 24 hours." if stale == 0 else f"{stale} report(s) have waited more than 24 hours.",
              "Clear the Reports tab, suspected-minor reports first."),
        check("experts", "Experts to call", experts_status == 200 and approved >= 5,
              f"{approved} approved, {waiting} waiting for review.",
              "Recruit and approve at least 5 experts (ideally 10 to 20) before advertising Expert Sessions; see the Experts tab.",
              blocking=False),
    ]
    blockers = [item for item in checks if item["blocking"] and not item["ok"]]
    return {"site": site, "ready": not blockers, "blockers": len(blockers), "checks": checks, "checked_at": now()}
