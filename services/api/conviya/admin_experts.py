"""Operator console: review expert applications, record payouts, and adjust wallets.

Admins only, like the rest of the admin portal; every change is written to the audit log.
Payouts are made outside Trust Meet (for example by UPI from the business bank account) and
recorded here, so what each expert is still owed stays correct.
"""

from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import BackgroundTasks, HTTPException
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, select

from .admin import Admin, Note, router
from .experts import CATEGORIES, OPEN_CALL_STATES, own, rating_stats
from .experts_models import ExpertCall, ExpertPayout, ExpertProfile, ExpertReport, WalletTopup
from .config import settings
from .identity import Db, notify
from .models import User
from .moderation import record
from .runtime import now, throttle
from .wallet import change, locked_wallet, rupees


class Review(BaseModel):
    decision: Literal["approve", "reject", "suspend"]
    note: Note = ""


class Payout(BaseModel):
    amount_inr: int = Field(ge=1, le=1_000_000)
    reference: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=80)]


class WalletAdjustment(BaseModel):
    amount_inr: int = Field(ge=-100_000, le=100_000)
    note: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=100)]


@router.get("/experts")
async def experts(admin: Admin, db: Db, status: Literal["", "pending", "approved", "rejected", "suspended"] = ""):
    query = select(ExpertProfile, User.email).join(User, User.id == ExpertProfile.user_id)
    if status:
        query = query.where(ExpertProfile.status == status)
    rows = (await db.execute(query.order_by(ExpertProfile.status != "pending", ExpertProfile.payout_requested_at.is_(None),
                                            ExpertProfile.created_at.desc()).limit(200))).all()
    stats = await rating_stats(db, [profile.id for profile, _ in rows])
    reports = dict((await db.execute(select(ExpertCall.expert_id, func.count()).join(ExpertReport, ExpertReport.call_id == ExpertCall.id)
                                     .where(ExpertReport.reporter_id == ExpertCall.client_id)
                                     .group_by(ExpertCall.expert_id))).all())
    totals = (await db.execute(select(func.coalesce(func.sum(ExpertCall.charged_paise), 0),
                                      func.coalesce(func.sum(ExpertCall.expert_share_paise), 0),
                                      func.coalesce(func.sum(ExpertCall.minutes_charged), 0))
                               .where(ExpertCall.minutes_charged > 0))).one()
    owed = await db.scalar(select(func.coalesce(func.sum(ExpertProfile.earned_paise - ExpertProfile.paid_out_paise), 0)))
    topups = await db.scalar(select(func.coalesce(func.sum(WalletTopup.amount_paise), 0)).where(WalletTopup.paid_at.is_not(None)))
    counts = dict((await db.execute(select(ExpertProfile.status, func.count()).group_by(ExpertProfile.status))).all())
    requested = await db.scalar(select(func.count()).select_from(ExpertProfile)
                                .where(ExpertProfile.payout_requested_at.is_not(None)))
    live = await db.scalar(select(func.count()).select_from(ExpertCall).where(ExpertCall.state.in_(OPEN_CALL_STATES)))
    return {
        "summary": {
            "pending": counts.get("pending", 0), "approved": counts.get("approved", 0), "open_calls": live or 0,
            "payout_requests": requested or 0,
            "call_revenue_inr": rupees(totals[0]), "platform_fee_inr": rupees(totals[0] - totals[1]),
            "minutes": int(totals[2]), "owed_inr": rupees(owed or 0), "topups_inr": rupees(topups or 0),
        },
        "experts": [{**own(profile, stats.get(profile.id, (None, 0))), "email": email, "created_at": profile.created_at, "reviewed_at": profile.reviewed_at,
                     "category_label": CATEGORIES.get(profile.category, profile.category),
                     "reports": reports.get(profile.id, 0)} for profile, email in rows],
    }


async def find(db: Db, expert_id: UUID) -> ExpertProfile:
    profile = await db.get(ExpertProfile, expert_id, with_for_update=True)
    if not profile:
        raise HTTPException(404, "Expert not found.")
    return profile


@router.post("/experts/{expert_id}/review")
async def review(expert_id: UUID, payload: Review, tasks: BackgroundTasks, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    profile = await find(db, expert_id)
    if profile.user_id == admin.id:
        raise HTTPException(403, "Ask another admin to review your own profile.")
    profile.status = {"approve": "approved", "reject": "rejected", "suspend": "suspended"}[payload.decision]
    profile.review_note, profile.reviewed_at = payload.note, now()
    if profile.status != "approved":
        profile.available = False
    await record(db, admin, f"expert_{payload.decision}"[:16], profile.user_id, str(profile.id), payload.note)
    await db.commit()
    owner = await db.get(User, profile.user_id)
    studio = f"{settings.web_origin}/experts/studio"
    if payload.decision == "approve":
        tasks.add_task(notify, owner.email, "You are approved as a Trust Meet expert", (
            f"Welcome, {profile.name}. Your expert profile is approved and listed on Trust Meet.\n\n"
            f"1. Open your studio and press Go online when you are free: {studio}\n"
            "2. Share your profile link with your clients and followers. The studio has a WhatsApp button.\n"
            "3. Keep the studio open while you are online so you hear incoming calls.\n\n"
            f"You earn {100 - settings.expert_fee_percent}% of every minute, and you can ask for a payout "
            "from the studio once you are owed ₹100 or more."))
    else:
        reason = f"\n\nNote from our team: {payload.note}" if payload.note else ""
        verb = "was not approved" if payload.decision == "reject" else "is suspended"
        tasks.add_task(notify, owner.email, "About your Trust Meet expert profile", (
            f"Hello {profile.name}. Your Trust Meet expert profile {verb}.{reason}\n\n"
            f"You can see the details in your studio: {studio}\n"
            "If you think this is a mistake, reply through the contact page on the site."))
    return own(profile)


@router.post("/experts/{expert_id}/payout")
async def payout(expert_id: UUID, payload: Payout, tasks: BackgroundTasks, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    profile = await find(db, expert_id)
    amount = payload.amount_inr * 100
    if amount > profile.earned_paise - profile.paid_out_paise:
        raise HTTPException(409, f"{profile.name} is owed {rupees(profile.earned_paise - profile.paid_out_paise):,.2f} rupees, less than this payout.")
    profile.paid_out_paise += amount
    profile.payout_requested_at = None
    db.add(ExpertPayout(expert_id=profile.id, amount_paise=amount, reference=payload.reference, created_by=admin.id))
    await record(db, admin, "expert_payout", profile.user_id, str(profile.id), f"₹{payload.amount_inr:,}. {payload.reference}")
    await db.commit()
    owner = await db.get(User, profile.user_id)
    tasks.add_task(notify, owner.email, f"Trust Meet paid you ₹{payload.amount_inr:,}", (
        f"Hello {profile.name}. We have sent ₹{payload.amount_inr:,} to your UPI ID {profile.payout_upi}.\n"
        f"Payment reference: {payload.reference}\n\n"
        f"Still owed to you: ₹{rupees(profile.earned_paise - profile.paid_out_paise):,.2f}\n"
        f"Download your full earnings statement from your studio: {settings.web_origin}/experts/studio\n\n"
        "If the money has not arrived within 2 working days, reply through the contact page on the site."))
    return own(profile)


@router.post("/users/{user_id}/wallet")
async def adjust_wallet(user_id: UUID, payload: WalletAdjustment, admin: Admin, db: Db):
    """Add to a wallet (goodwill or a refund for a bad call) or take from it (a refund paid back to the bank)."""
    await throttle("admin", str(admin.id), 300, 600)
    if payload.amount_inr == 0:
        raise HTTPException(422, "Enter an amount other than zero.")
    if not await db.get(User, user_id):
        raise HTTPException(404, "Account not found.")
    wallet = await locked_wallet(db, user_id)
    amount = payload.amount_inr * 100
    if wallet.balance_paise + amount < 0:
        raise HTTPException(409, f"The balance is only {rupees(wallet.balance_paise):,.2f} rupees.")
    await change(db, wallet, "credit" if amount > 0 else "debit", amount, uuid4().hex, payload.note)
    await record(db, admin, "wallet_adjust", user_id, None, f"₹{payload.amount_inr:,}. {payload.note}")
    await db.commit()
    return {"balance_inr": rupees(wallet.balance_paise)}
