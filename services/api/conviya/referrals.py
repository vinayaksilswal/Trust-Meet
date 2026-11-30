"""Invite links: give a day, get a day.

Every account has a short invite code. A new account (created within the last 7 days) can claim
one code once. When the invited person passes the 18+ check, both people receive one day of
premium access (the same access a paid day pass gives). Rewards are capped per inviter per day and
in total, so throwaway sign-ups cannot farm unlimited premium time.
"""

from datetime import timedelta
import secrets
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .communities_models import Referral, ReferralCode
from .eligibility import eligible
from .identity import CurrentUser, Db
from .models import PremiumAccess, User
from .runtime import now, throttle


router = APIRouter(prefix="/referrals", tags=["referrals"])
Code = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[a-z0-9]{8}$")]
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # No 0/o or 1/l/i, so codes survive being read aloud.
REWARD = timedelta(days=1)
DAILY_CAP = 10
TOTAL_CAP = 30
CLAIM_WINDOW = timedelta(days=7)


class Claim(BaseModel):
    code: Code


async def code_for(db: AsyncSession, user_id: UUID) -> str:
    existing = await db.get(ReferralCode, user_id)
    if existing:
        return existing.code
    for _ in range(5):
        code = "".join(secrets.choice(ALPHABET) for _ in range(8))
        saved = await db.scalar(insert(ReferralCode).values(user_id=user_id, code=code)
                                .on_conflict_do_nothing().returning(ReferralCode.code))
        if saved:
            await db.commit()
            return saved
        existing = await db.get(ReferralCode, user_id)  # Created concurrently by another request.
        if existing:
            return existing.code
    raise HTTPException(503, "Invite links are temporarily unavailable.")


async def extend_premium(db: AsyncSession, user_id: UUID):
    access = await db.get(PremiumAccess, user_id, with_for_update=True)
    if access:
        access.ends_at = max(access.ends_at, now()) + REWARD
    else:
        db.add(PremiumAccess(user_id=user_id, ends_at=now() + REWARD))


async def reward(db: AsyncSession, invitee: User) -> bool:
    """Grant both sides their day once the invitee is a verified adult. Idempotent; the caller commits."""
    referral = await db.get(Referral, invitee.id, with_for_update=True)
    if not referral or referral.rewarded_at or not await eligible(db, invitee):
        return False
    inviter = await db.get(User, referral.inviter_id, with_for_update=True)
    if not inviter or inviter.status != "active":
        return False
    rewarded = select(func.count()).select_from(Referral).where(
        Referral.inviter_id == inviter.id, Referral.rewarded_at.is_not(None))
    if (await db.scalar(rewarded) >= TOTAL_CAP or
            await db.scalar(rewarded.where(Referral.rewarded_at > now() - timedelta(days=1))) >= DAILY_CAP):
        return False
    await extend_premium(db, inviter.id)
    await extend_premium(db, invitee.id)
    referral.rewarded_at = now()
    return True


@router.get("")
async def overview(user: CurrentUser, db: Db):
    code = await code_for(db, user.id)
    invited = await db.scalar(select(func.count()).select_from(Referral).where(Referral.inviter_id == user.id))
    rewarded = await db.scalar(select(func.count()).select_from(Referral).where(
        Referral.inviter_id == user.id, Referral.rewarded_at.is_not(None)))
    claimed = await db.get(Referral, user.id)
    return {
        "code": code, "path": f"/invite/{code}", "invited": invited, "rewarded": rewarded,
        "days_earned": rewarded, "cap": TOTAL_CAP, "claimed": claimed is not None,
        "can_claim": claimed is None and user.created_at > now() - CLAIM_WINDOW,
    }


@router.post("/claim")
async def claim(payload: Claim, user: CurrentUser, db: Db):
    await throttle("referral-claim", str(user.id), 10, 3600)
    if user.created_at <= now() - CLAIM_WINDOW:
        raise HTTPException(409, "Invite codes can only be used by new accounts.")
    owner = await db.scalar(select(ReferralCode).where(ReferralCode.code == payload.code))
    if not owner:
        raise HTTPException(404, "That invite code doesn't exist.")
    if owner.user_id == user.id:
        raise HTTPException(422, "You can't use your own invite code.")
    added = await db.scalar(insert(Referral).values(invitee_id=user.id, inviter_id=owner.user_id)
                            .on_conflict_do_nothing().returning(Referral.invitee_id))
    if not added:
        await db.rollback()
        raise HTTPException(409, "This account already used an invite code.")
    rewarded = await reward(db, user)
    await db.commit()
    return {"claimed": True, "rewarded": rewarded}
