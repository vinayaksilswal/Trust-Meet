"""Prepaid wallet for Expert Sessions.

Top-ups are Razorpay orders, credited once per order: either from the checkout callback or from
the signed `order.paid` webhook, whichever arrives first. Razorpay's own order record decides
whether it was paid. The balance never goes below zero (a database check enforces it).
"""

import logging
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from . import billing, meta
from .config import settings
from .eligibility import require_eligible
from .experts_models import Wallet, WalletEntry, WalletTopup
from .identity import CurrentUser, Db
from .runtime import now, throttle


router = APIRouter(prefix="/wallet", tags=["wallet"])
logger = logging.getLogger(__name__)
TOPUP_AMOUNTS_INR = (100, 250, 500, 1000, 2000)
TopupAmount = Literal[100, 250, 500, 1000, 2000]


class TopupChoice(BaseModel):
    amount_inr: TopupAmount


async def locked_wallet(db: AsyncSession, user_id: UUID) -> Wallet:
    """The user's wallet row, locked for this transaction. Created empty on first use."""
    await db.execute(insert(Wallet).values(user_id=user_id).on_conflict_do_nothing())
    return await db.get(Wallet, user_id, with_for_update=True, populate_existing=True)


async def balance(db: AsyncSession, user_id: UUID) -> int:
    wallet = await db.get(Wallet, user_id)
    return wallet.balance_paise if wallet else 0


async def change(db: AsyncSession, wallet: Wallet, kind: str, amount: int, ref: str, note: str = ""):
    """Apply `amount` (negative to spend) to a locked wallet and write it to the history.

    A call keeps one history line that grows as minutes are charged; other kinds happen once per ref.
    Returns False, changing nothing, if a one-off entry for this ref already exists.
    """
    if kind == "call":
        await db.execute(insert(WalletEntry).values(id=uuid4(), user_id=wallet.user_id, kind=kind, amount_paise=amount,
                                                    ref=ref, note=note)
                         .on_conflict_do_update(constraint="one_wallet_entry_per_ref",
                                                set_={"amount_paise": WalletEntry.amount_paise + amount}))
    else:
        inserted = await db.scalar(insert(WalletEntry).values(id=uuid4(), user_id=wallet.user_id, kind=kind,
                                                              amount_paise=amount, ref=ref, note=note)
                                   .on_conflict_do_nothing().returning(WalletEntry.id))
        if inserted is None:
            return False
    wallet.balance_paise += amount
    wallet.updated_at = now()
    return True


def rupees(paise: int) -> float:
    return paise / 100


async def credit_topup(db: AsyncSession, topup: WalletTopup, payment_id: str):
    """Credit a paid top-up once. Callers hold a lock on the top-up row."""
    if topup.paid_at is not None:
        return
    remote = await billing.razorpay("GET", f"/orders/{topup.order_id}")
    if remote.get("status") != "paid" or remote.get("amount_paid") != topup.amount_paise:
        raise billing.RazorpayError()
    wallet = await locked_wallet(db, topup.user_id)
    await change(db, wallet, "topup", topup.amount_paise, topup.order_id, "Wallet top-up")
    topup.paid_at = now()
    topup.payment_id = payment_id


@router.get("")
async def overview(user: CurrentUser, db: Db):
    entries = (await db.scalars(select(WalletEntry).where(WalletEntry.user_id == user.id)
                                .order_by(WalletEntry.created_at.desc()).limit(50))).all()
    return {
        "balance_inr": rupees(await balance(db, user.id)),
        "topups_enabled": billing.billing_enabled(),
        "amounts_inr": list(TOPUP_AMOUNTS_INR),
        "entries": [{"kind": entry.kind, "amount_inr": rupees(entry.amount_paise), "note": entry.note,
                     "created_at": entry.created_at} for entry in entries],
    }


@router.post("/topup")
async def topup(payload: TopupChoice, user: CurrentUser, db: Db):
    billing.require_billing()
    await require_eligible(user, db)
    await throttle("wallet:topup", str(user.id), 12, 3600)
    amount = payload.amount_inr * 100
    try:
        remote = await billing.razorpay("POST", "/orders", {
            "amount": amount, "currency": "INR", "receipt": uuid4().hex[:32],
            "notes": {"user_id": str(user.id), "purpose": "wallet"},
        })
    except billing.RazorpayError as err:
        logger.warning("Razorpay order creation failed (status %s)", err.status)
        raise HTTPException(503, "Payments are temporarily unavailable. Please try again.") from err
    order_id = remote.get("id")
    if not isinstance(order_id, str) or remote.get("amount") != amount:
        raise HTTPException(503, "Payments are temporarily unavailable. Please try again.")
    db.add(WalletTopup(order_id=order_id, user_id=user.id, amount_paise=amount))
    await db.commit()
    return {"order_id": order_id, "key_id": settings.razorpay_key_id, "amount": amount, "currency": "INR"}


@router.post("/topup/verify")
async def verify_topup(payload: billing.PassProof, request: Request, user: CurrentUser, db: Db):
    billing.require_billing()
    await throttle("billing:verify", str(user.id), 20, 3600)
    topup = await db.get(WalletTopup, payload.razorpay_order_id, with_for_update=True)
    message = f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}".encode()
    if (not topup or topup.user_id != user.id
            or not billing.signature_matches(settings.razorpay_key_secret, message, payload.razorpay_signature)):
        raise HTTPException(400, "We could not confirm this payment.")
    try:
        await credit_topup(db, topup, payload.razorpay_payment_id)
    except billing.RazorpayError as err:
        await db.rollback()
        raise HTTPException(503, "Payment received. Your balance will update in a few minutes.") from err
    await db.commit()
    await meta.send(request, "Purchase", payload.razorpay_payment_id, user,
                    topup.amount_paise / 100, "Wallet top-up")
    return {"balance_inr": rupees(await balance(db, user.id))}
