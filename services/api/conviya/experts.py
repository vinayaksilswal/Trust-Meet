"""Expert Sessions: onboarding, the public directory, and calls billed by the minute.

Onboarding: a signed-in adult applies with a profile and a per-minute rate. The application is
reviewed in the operator console; only approved experts are listed or can take calls.

Calls: the client needs enough balance for MIN_MINUTES at the expert's rate to ask for a call.
The expert has REQUEST_SECONDS to accept. Each started minute is charged in advance from the
client's wallet, and the expert's share (the rate less Trust Meet's fee) is added to their
earnings. Charging happens whenever either side checks the call (about every 3 seconds while it
is open) and in the maintenance sweep. A call ends when either side ends it, when the client's
balance cannot pay for the next minute, after MAX_MINUTES, or when one side has not checked in
for PRESENCE_SECONDS; minutes after the last time both were present are never charged.
"""

import csv
import io
from datetime import datetime, timedelta, timezone
from math import ceil
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from . import meta
from .config import settings
from .conversations import EligibleUser, ReportInput, blocked, close_configured_media, configured_media_grant
from .eligibility import eligible
from .experts_models import OPEN_CALL_STATES, ExpertAlert, ExpertCall, ExpertPayout, ExpertProfile, ExpertReport
from .identity import CurrentUser, Db, notify
from .models import User
from .runtime import now, require_maintenance, throttle
from .wallet import balance, change, locked_wallet, rupees


router = APIRouter(prefix="/experts", tags=["experts"])
calls = APIRouter(prefix="/expert-calls", tags=["experts"])

CATEGORIES = {
    "wellness": "Mental wellness", "health": "Healthcare", "career": "Business and careers",
    "fitness": "Fitness and nutrition", "legal": "Legal and finance", "learning": "Learning and coaching",
    "astrology": "Astrology",
}
Category = Literal["wellness", "health", "career", "fitness", "legal", "learning", "astrology"]
MIN_RATE_INR, MAX_RATE_INR = 5, 200
MIN_MINUTES = 5
MAX_MINUTES = 120
REQUEST_SECONDS = 60
PRESENCE_SECONDS = 45
ONLINE_SECONDS = 60
MIN_PAYOUT_INR = 100
ALERT_DAYS = 14
IST = timezone(timedelta(hours=5, minutes=30))

Text = lambda low, high: Annotated[str, StringConstraints(strip_whitespace=True, min_length=low, max_length=high)]  # noqa: E731
Language = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=20)]
Hours = Annotated[str, StringConstraints(strip_whitespace=True, max_length=60, pattern=r"^[A-Za-z0-9 :,.&/()+\-–]*$")]
Upi = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9.\-_]{2,64}@[A-Za-z]{2,32}$")]


class Application(BaseModel):
    name: Text(2, 60)
    headline: Text(8, 80)
    category: Category
    bio: Text(80, 1500)
    languages: list[Language] = Field(min_length=1, max_length=5)
    experience_years: int = Field(ge=0, le=60)
    qualifications: Text(10, 1000)
    payout_upi: Upi
    rate_inr: int = Field(ge=MIN_RATE_INR, le=MAX_RATE_INR)
    usual_hours: Hours = ""
    agree: Literal[True]


class Availability(BaseModel):
    available: bool


class AlertChoice(BaseModel):
    on: bool


class Rating(BaseModel):
    rating: int = Field(ge=1, le=5)


def require_experts():
    if not settings.enable_experts:
        raise HTTPException(503, "Expert Sessions are not available yet.")


def share_of(amount: int, fee_percent: int) -> int:
    """The expert's part of a charge, in paise. Trust Meet's fee is rounded in the expert's favour."""
    return amount - amount * fee_percent // 100


def online(profile: ExpertProfile, busy: bool = False) -> bool:
    return (profile.available and not busy and profile.seen_at is not None
            and profile.seen_at > now() - timedelta(seconds=ONLINE_SECONDS))


def public(profile: ExpertProfile, busy: bool, stats: tuple[float | None, int] = (None, 0)):
    rating, ratings = stats
    return {
        "id": profile.id, "name": profile.name, "headline": profile.headline, "category": profile.category,
        "category_label": CATEGORIES.get(profile.category, profile.category), "bio": profile.bio,
        "languages": profile.languages, "experience_years": profile.experience_years,
        "rate_inr": rupees(profile.rate_paise), "online": online(profile, busy), "busy": busy,
        "minutes_total": profile.minutes_total, "usual_hours": profile.usual_hours,
        "rating": round(rating, 1) if rating else None, "ratings": ratings,
    }


async def busy_experts(db: AsyncSession, expert_ids: list[UUID]) -> set[UUID]:
    if not expert_ids:
        return set()
    return set(await db.scalars(select(ExpertCall.expert_id).where(
        ExpertCall.expert_id.in_(expert_ids), ExpertCall.state.in_(OPEN_CALL_STATES))))


async def rating_stats(db: AsyncSession, expert_ids: list[UUID]) -> dict[UUID, tuple[float, int]]:
    if not expert_ids:
        return {}
    rows = await db.execute(select(ExpertCall.expert_id, func.avg(ExpertCall.rating), func.count(ExpertCall.rating))
                            .where(ExpertCall.expert_id.in_(expert_ids), ExpertCall.rating.is_not(None))
                            .group_by(ExpertCall.expert_id))
    return {expert_id: (float(average), count) for expert_id, average, count in rows}


# ---------- Directory ----------

@router.get("")
async def directory(db: Db, category: Category | None = None):
    require_experts()
    query = select(ExpertProfile).join(User, User.id == ExpertProfile.user_id).where(
        ExpertProfile.status == "approved", User.status == "active")
    if category:
        query = query.where(ExpertProfile.category == category)
    profiles = (await db.scalars(query.order_by(ExpertProfile.seen_at.desc().nulls_last()).limit(200))).all()
    ids = [profile.id for profile in profiles]
    busy, stats = await busy_experts(db, ids), await rating_stats(db, ids)
    experts = [public(profile, profile.id in busy, stats.get(profile.id, (None, 0))) for profile in profiles]
    experts.sort(key=lambda item: (not item["online"], item["busy"], -(item["rating"] or 0), -item["minutes_total"]))
    return {"categories": [{"id": key, "label": label} for key, label in CATEGORIES.items()],
            "fee_percent": settings.expert_fee_percent, "min_minutes": MIN_MINUTES, "experts": experts}


# ---------- Onboarding (the expert's own profile) ----------

def own(profile: ExpertProfile | None, stats: tuple[float | None, int] = (None, 0)):
    if not profile:
        return None
    return {
        **public(profile, False, stats), "status": profile.status, "review_note": profile.review_note,
        "qualifications": profile.qualifications, "payout_upi": profile.payout_upi, "available": profile.available,
        "earned_inr": rupees(profile.earned_paise), "paid_out_inr": rupees(profile.paid_out_paise),
        "owed_inr": rupees(profile.earned_paise - profile.paid_out_paise),
        "payout_requested_at": profile.payout_requested_at, "min_payout_inr": MIN_PAYOUT_INR,
    }


@router.get("/me")
async def my_profile(user: CurrentUser, db: Db):
    require_experts()
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id))
    if profile and profile.status == "approved":
        profile.seen_at = now()
        await db.commit()
    incoming = None
    if profile:
        call = await db.scalar(select(ExpertCall).where(ExpertCall.expert_user_id == user.id,
                                                        ExpertCall.state.in_(OPEN_CALL_STATES)))
        if call:
            await settle(db, call)
            await db.commit()
            if call.state in OPEN_CALL_STATES:
                incoming = await describe(db, call, user.id)
    stats = (await rating_stats(db, [profile.id])).get(profile.id, (None, 0)) if profile else (None, 0)
    return {"profile": own(profile, stats), "incoming": incoming, "fee_percent": settings.expert_fee_percent,
            "rate_range_inr": [MIN_RATE_INR, MAX_RATE_INR],
            "categories": [{"id": key, "label": label} for key, label in CATEGORIES.items()]}


@router.post("/me")
async def apply(payload: Application, request: Request, user: EligibleUser, db: Db):
    """Apply, or update an application or profile. Only the rate, usual hours and availability skip review."""
    require_experts()
    await throttle("experts:apply", str(user.id), 20, 3600)
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id).with_for_update())
    if profile and profile.status == "suspended":
        raise HTTPException(403, "This expert profile is suspended. Contact support.")
    values = payload.model_dump(exclude={"agree", "rate_inr", "usual_hours"})
    values["languages"] = list(dict.fromkeys(language.title() for language in payload.languages))
    if profile:
        reviewed = {key: getattr(profile, key) for key in values}
        for key, value in values.items():
            setattr(profile, key, value)
        # Any change people see, other than the rate, goes back to review.
        if profile.status == "rejected" or reviewed != values:
            profile.status, profile.available = "pending", False
        profile.rate_paise = payload.rate_inr * 100
        profile.usual_hours = payload.usual_hours
        profile.updated_at = now()
    else:
        profile = ExpertProfile(user_id=user.id, rate_paise=payload.rate_inr * 100, usual_hours=payload.usual_hours,
                                status="pending", **values)
        db.add(profile)
        await db.commit()
        await meta.send(request, "SubmitApplication", f"expert-{profile.id}", user, content="Expert application")
        return own(profile)
    await db.commit()
    return own(profile)


@router.post("/me/availability")
async def set_availability(payload: Availability, tasks: BackgroundTasks, user: EligibleUser, db: Db):
    require_experts()
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id).with_for_update())
    if not profile or profile.status != "approved":
        raise HTTPException(409, "Your expert profile is not approved yet.")
    going_online = payload.available and not profile.available
    profile.available, profile.seen_at = payload.available, now()
    waiting = []
    if going_online:
        # Each alert is sent once and then removed, so going on and off line cannot spam anyone.
        waiting = (await db.execute(delete(ExpertAlert).where(ExpertAlert.expert_id == profile.id)
                                    .returning(ExpertAlert.user_id, ExpertAlert.created_at))).all()
    await db.commit()
    fresh = [user_id for user_id, created_at in waiting if created_at > now() - timedelta(days=ALERT_DAYS)]
    if fresh:
        emails = (await db.scalars(select(User.email).where(User.id.in_(fresh), User.status == "active"))).all()
        subject = f"{profile.name} is online now on Trust Meet"
        body = (f"{profile.name} ({profile.headline}) just went online and can take a video call now.\n\n"
                f"Call now: {settings.web_origin}/experts/{profile.id}\n\n"
                f"The rate is ₹{profile.rate_paise // 100} per minute, paid from your Trust Meet wallet. "
                "Experts can go offline at any time, so call soon.\n\n"
                "You asked us to tell you once. We will not email you about this expert again unless you ask.")
        for email in emails:
            tasks.add_task(notify, email, subject, body)
    return own(profile)


@router.post("/me/payout-request")
async def request_payout(user: EligibleUser, db: Db):
    require_experts()
    await throttle("experts:payout", str(user.id), 10, 3600)
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id).with_for_update())
    if not profile or profile.status != "approved":
        raise HTTPException(409, "Your expert profile is not approved yet.")
    if profile.earned_paise - profile.paid_out_paise < MIN_PAYOUT_INR * 100:
        raise HTTPException(409, f"You can ask for a payout once you are owed at least ₹{MIN_PAYOUT_INR}.")
    profile.payout_requested_at = profile.payout_requested_at or now()
    await db.commit()
    return own(profile)


@router.get("/me/payouts")
async def my_payouts(user: CurrentUser, db: Db):
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id))
    if not profile:
        return []
    rows = (await db.scalars(select(ExpertPayout).where(ExpertPayout.expert_id == profile.id)
                             .order_by(ExpertPayout.created_at.desc()).limit(50))).all()
    return [{"amount_inr": rupees(row.amount_paise), "reference": row.reference, "created_at": row.created_at} for row in rows]


def cell(value) -> str:
    """A CSV cell that a spreadsheet will not run as a formula."""
    text = str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/me/statement")
async def statement(user: CurrentUser, db: Db):
    """Every paid call and payout, for the expert's own accounts and taxes."""
    profile = await db.scalar(select(ExpertProfile).where(ExpertProfile.user_id == user.id))
    if not profile:
        raise HTTPException(404, "You do not have an expert profile.")
    calls_made = (await db.execute(select(ExpertCall, User.display_name).join(User, User.id == ExpertCall.client_id)
                                   .where(ExpertCall.expert_id == profile.id, ExpertCall.minutes_charged > 0)
                                   .order_by(ExpertCall.created_at).limit(10_000))).all()
    payouts = (await db.scalars(select(ExpertPayout).where(ExpertPayout.expert_id == profile.id)
                                .order_by(ExpertPayout.created_at).limit(10_000))).all()
    rows = [(call.accepted_at or call.created_at, ["Call", client, call.minutes_charged, f"{rupees(call.rate_paise):.2f}",
             f"{rupees(call.charged_paise):.2f}", f"{rupees(call.charged_paise - call.expert_share_paise):.2f}",
             f"{rupees(call.expert_share_paise):.2f}", "", str(call.id)]) for call, client in calls_made]
    rows += [(payout.created_at, ["Payout", "", "", "", "", "", "", f"{rupees(payout.amount_paise):.2f}", payout.reference])
             for payout in payouts]
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Date (IST)", "Type", "Client", "Minutes", "Rate per minute (INR)", "Client paid (INR)",
                     "Trust Meet fee (INR)", "Your earnings (INR)", "Paid to you (INR)", "Reference"])
    for stamp, values in sorted(rows, key=lambda row: row[0]):
        writer.writerow([stamp.astimezone(IST).strftime("%Y-%m-%d %H:%M")] + [cell(value) for value in values])
    writer.writerow([])
    writer.writerow(["Total earned", "", "", profile.minutes_total, "", "", "", f"{rupees(profile.earned_paise):.2f}",
                     f"{rupees(profile.paid_out_paise):.2f}", f"Still owed {rupees(profile.earned_paise - profile.paid_out_paise):.2f}"])
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="trust-meet-earnings-{now().astimezone(IST):%Y-%m-%d}.csv"'})


@router.get("/{expert_id}")
async def expert(expert_id: UUID, db: Db):
    require_experts()
    profile = await db.get(ExpertProfile, expert_id)
    owner = profile and await db.get(User, profile.user_id)
    if not profile or profile.status != "approved" or not owner or owner.status != "active":
        raise HTTPException(404, "Expert not found.")
    busy = expert_id in await busy_experts(db, [expert_id])
    return public(profile, busy, (await rating_stats(db, [expert_id])).get(expert_id, (None, 0)))


@router.get("/{expert_id}/alert")
async def alert_status(expert_id: UUID, user: CurrentUser, db: Db):
    return {"on": await db.get(ExpertAlert, (expert_id, user.id)) is not None}


@router.post("/{expert_id}/alert")
async def set_alert(expert_id: UUID, payload: AlertChoice, user: CurrentUser, db: Db):
    """Ask (or stop asking) to be emailed the next time this expert goes online."""
    require_experts()
    await throttle("experts:alert", str(user.id), 60, 3600)
    if payload.on:
        profile = await db.get(ExpertProfile, expert_id)
        if not profile or profile.status != "approved" or profile.user_id == user.id:
            raise HTTPException(404, "Expert not found.")
        await db.execute(insert(ExpertAlert).values(expert_id=expert_id, user_id=user.id).on_conflict_do_nothing())
    else:
        await db.execute(delete(ExpertAlert).where(ExpertAlert.expert_id == expert_id, ExpertAlert.user_id == user.id))
    await db.commit()
    return {"on": payload.on}


# ---------- Calls ----------

def media_room(call_id: UUID):
    return f"conviya-expert-{call_id}"


def role_in(call: ExpertCall, user_id: UUID) -> str:
    if call.client_id == user_id:
        return "client"
    if call.expert_user_id == user_id:
        return "expert"
    raise HTTPException(404, "Call not found.")


def present_until(call: ExpertCall) -> datetime:
    """The last moment both people were known to be on the call."""
    seen = [stamp for stamp in (call.client_seen_at, call.expert_seen_at) if stamp]
    return min(seen) if len(seen) == 2 else call.accepted_at


async def charge(db: AsyncSession, call: ExpertCall, minutes: int) -> int:
    """Charge up to `minutes` more minutes from the client's wallet. Returns how many were paid."""
    if minutes <= 0:
        return 0
    wallet = await locked_wallet(db, call.client_id)
    paid = min(minutes, wallet.balance_paise // call.rate_paise)
    if paid <= 0:
        return 0
    amount = paid * call.rate_paise
    profile = await db.get(ExpertProfile, call.expert_id, with_for_update=True)
    await change(db, wallet, "call", -amount, str(call.id), f"Call with {profile.name}"[:120])
    share = share_of(amount, call.fee_percent)
    call.minutes_charged += paid
    call.charged_paise += amount
    call.expert_share_paise += share
    profile.earned_paise += share
    profile.minutes_total += paid
    return paid


async def finish(db: AsyncSession, call: ExpertCall, reason: str, at: datetime | None = None):
    if call.state not in OPEN_CALL_STATES:
        return
    if call.state == "active":
        call.state = "ended"
    else:
        call.state = reason if reason in {"declined", "missed"} else "cancelled"
    call.end_reason = reason
    call.ended_at = at or now()


async def settle(db: AsyncSession, call: ExpertCall):
    """Bring a call up to date: expire unanswered requests, charge due minutes, end it if it must end.

    Callers must hold a lock on the call row (or be the only writer, as in a fresh request).
    """
    stamp = now()
    if call.state == "requested":
        if call.created_at <= stamp - timedelta(seconds=REQUEST_SECONDS):
            await finish(db, call, "missed")
        return
    if call.state != "active":
        return
    gone = present_until(call) <= stamp - timedelta(seconds=PRESENCE_SECONDS)
    until = present_until(call) if gone else stamp
    elapsed = max((until - call.accepted_at).total_seconds(), 0)
    due = min(max(ceil(elapsed / 60), 1), MAX_MINUTES)
    short = due - call.minutes_charged
    paid = await charge(db, call, short)
    covered_until = call.accepted_at + timedelta(minutes=call.minutes_charged)
    if gone:
        await finish(db, call, "left", min(until, covered_until))
    elif paid < short:
        await finish(db, call, "balance", covered_until)
    elif elapsed >= MAX_MINUTES * 60:
        await finish(db, call, "limit", covered_until)


async def close_media(db: AsyncSession, call: ExpertCall):
    if call.accepted_at and call.state not in OPEN_CALL_STATES and call.media_closed_at is None:
        if await close_configured_media(db, media_room(call.id), [call.client_id, call.expert_user_id]):
            call.media_closed_at = now()


async def describe(db: AsyncSession, call: ExpertCall, user_id: UUID):
    role = role_in(call, user_id)
    profile = await db.get(ExpertProfile, call.expert_id)
    client = await db.get(User, call.client_id)
    remaining = await balance(db, call.client_id)
    # When the call must end: the paid minutes, plus whatever the balance still covers.
    ends_at = None
    if call.state == "active":
        minutes = min(call.minutes_charged + remaining // call.rate_paise, MAX_MINUTES)
        ends_at = call.accepted_at + timedelta(minutes=minutes)
    elif call.state == "requested":
        ends_at = call.created_at + timedelta(seconds=REQUEST_SECONDS)
    return {
        "id": call.id, "role": role, "state": call.state, "end_reason": call.end_reason,
        "expert": {"id": profile.id, "name": profile.name, "headline": profile.headline},
        "partner": profile.name if role == "client" else client.display_name,
        "mode": "video", "rate_inr": rupees(call.rate_paise),
        "created_at": call.created_at, "accepted_at": call.accepted_at, "ended_at": call.ended_at, "ends_at": ends_at,
        "minutes": call.minutes_charged,
        "charged_inr": rupees(call.charged_paise) if role == "client" else None,
        "earned_inr": rupees(call.expert_share_paise) if role == "expert" else None,
        "balance_inr": rupees(remaining) if role == "client" else None,
        "rating": call.rating if role == "client" else None,
    }


async def locked_call(db: AsyncSession, call_id: UUID, user_id: UUID) -> ExpertCall:
    call = await db.scalar(select(ExpertCall).where(ExpertCall.id == call_id).with_for_update())
    if not call:
        raise HTTPException(404, "Call not found.")
    role_in(call, user_id)
    return call


def mark_seen(call: ExpertCall, user_id: UUID):
    if call.state != "active":
        return
    if call.client_id == user_id:
        call.client_seen_at = now()
    else:
        call.expert_seen_at = now()


@router.post("/{expert_id}/call", status_code=201)
async def request_call(expert_id: UUID, user: EligibleUser, db: Db):
    require_experts()
    await require_maintenance()
    await throttle("experts:call", str(user.id), 20, 3600)
    profile = await db.get(ExpertProfile, expert_id)
    host = profile and await db.get(User, profile.user_id)
    if not profile or profile.status != "approved" or not host or not await eligible(db, host):
        raise HTTPException(404, "Expert not found.")
    if profile.user_id == user.id:
        raise HTTPException(409, "You cannot call yourself.")
    if await blocked(db, user.id, profile.user_id):
        raise HTTPException(404, "Expert not found.")
    if not online(profile) or expert_id in await busy_experts(db, [expert_id]):
        raise HTTPException(409, f"{profile.name} is not available right now. Try again soon.")
    needed = profile.rate_paise * MIN_MINUTES
    if await balance(db, user.id) < needed:
        raise HTTPException(402, f"Add at least ₹{needed // 100:,} to your wallet for a {MIN_MINUTES}-minute call "
                                 f"at ₹{profile.rate_paise // 100}/min.")
    call = ExpertCall(expert_id=profile.id, expert_user_id=profile.user_id, client_id=user.id,
                      rate_paise=profile.rate_paise, fee_percent=settings.expert_fee_percent,
                      state="requested", created_at=now())
    db.add(call)
    try:
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        raise HTTPException(409, "You or this expert already have a call open.") from err
    return await describe(db, call, user.id)


@calls.get("/current")
async def current(user: CurrentUser, db: Db):
    require_experts()
    call = await db.scalar(select(ExpertCall).where(ExpertCall.client_id == user.id,
                                                    ExpertCall.state.in_(OPEN_CALL_STATES)).with_for_update())
    if not call:
        return None
    await settle(db, call)
    await close_media(db, call)
    await db.commit()
    return await describe(db, call, user.id)


@calls.get("/history")
async def history(user: CurrentUser, db: Db):
    rows = (await db.scalars(select(ExpertCall).where(
        (ExpertCall.client_id == user.id) | (ExpertCall.expert_user_id == user.id),
        ExpertCall.state.not_in(OPEN_CALL_STATES)).order_by(ExpertCall.created_at.desc()).limit(30))).all()
    return [await describe(db, call, user.id) for call in rows]


@calls.get("/{call_id}")
async def status(call_id: UUID, user: CurrentUser, db: Db):
    require_experts()
    call = await locked_call(db, call_id, user.id)
    mark_seen(call, user.id)
    await settle(db, call)
    await close_media(db, call)
    await db.commit()
    return await describe(db, call, user.id)


@calls.post("/{call_id}/accept")
async def accept(call_id: UUID, user: EligibleUser, db: Db):
    require_experts()
    await require_maintenance()
    call = await locked_call(db, call_id, user.id)
    await settle(db, call)
    if role_in(call, user.id) != "expert" or call.state != "requested":
        await db.commit()
        raise HTTPException(409, "This call request is no longer waiting.")
    call.state, call.accepted_at = "active", now()
    call.client_seen_at = call.expert_seen_at = call.accepted_at
    # The first minute is paid as the call starts.
    if await charge(db, call, 1) < 1:
        await finish(db, call, "balance", call.accepted_at)
    await db.commit()
    return await describe(db, call, user.id)


@calls.post("/{call_id}/decline")
async def decline(call_id: UUID, user: CurrentUser, db: Db):
    call = await locked_call(db, call_id, user.id)
    if call.state == "requested":
        await finish(db, call, "declined" if role_in(call, user.id) == "expert" else "cancelled")
    await db.commit()
    return await describe(db, call, user.id)


@calls.post("/{call_id}/end")
async def end(call_id: UUID, user: CurrentUser, db: Db):
    call = await locked_call(db, call_id, user.id)
    mark_seen(call, user.id)
    await settle(db, call)
    if call.state == "active":
        # The current minute is already paid for, so the call is not charged again.
        await finish(db, call, "client" if role_in(call, user.id) == "client" else "expert")
    elif call.state == "requested":
        await finish(db, call, "cancelled")
    await db.commit()
    await close_media(db, call)
    await db.commit()
    return await describe(db, call, user.id)


@calls.post("/{call_id}/media")
async def media(call_id: UUID, user: EligibleUser, db: Db):
    require_experts()
    await require_maintenance()
    await throttle("experts:media", str(user.id), 24, 300)
    call = await locked_call(db, call_id, user.id)
    mark_seen(call, user.id)
    await settle(db, call)
    await db.commit()
    if call.state != "active":
        raise HTTPException(409, "This call has ended.")
    described = await describe(db, call, user.id)
    grant = await configured_media_grant(db, media_room(call.id), user, "video", described["ends_at"])
    await db.commit()
    return grant


@calls.post("/{call_id}/rate", status_code=204)
async def rate(call_id: UUID, payload: Rating, user: CurrentUser, db: Db):
    call = await locked_call(db, call_id, user.id)
    if role_in(call, user.id) != "client" or call.state != "ended" or call.minutes_charged < 1:
        raise HTTPException(409, "Only a finished call can be rated.")
    call.rating = payload.rating
    await db.commit()


@calls.post("/{call_id}/report", status_code=202)
async def report(call_id: UUID, payload: ReportInput, user: CurrentUser, db: Db):
    await throttle("experts:report", str(user.id), 12, 3600)
    call = await db.get(ExpertCall, call_id)
    if not call:
        raise HTTPException(404, "Call not found.")
    role_in(call, user.id)
    await db.execute(insert(ExpertReport).values(call_id=call_id, reporter_id=user.id, category=payload.category)
                     .on_conflict_do_nothing())
    await db.commit()
    return {"message": "Your report was saved."}


async def sweep(db: AsyncSession):
    """Maintenance: settle open calls nobody is checking, and close media for finished ones."""
    open_calls = (await db.scalars(select(ExpertCall).where(ExpertCall.state.in_(OPEN_CALL_STATES))
                                   .order_by(ExpertCall.created_at).limit(50).with_for_update(skip_locked=True))).all()
    for call in open_calls:
        await settle(db, call)
    await db.commit()
    finished = (await db.scalars(select(ExpertCall).where(
        ExpertCall.state == "ended", ExpertCall.media_closed_at.is_(None))
        .order_by(ExpertCall.ended_at).limit(5).with_for_update(skip_locked=True))).all()
    for call in finished:
        await close_media(db, call)
    await db.commit()
