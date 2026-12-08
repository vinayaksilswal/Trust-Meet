"""Conversion funnel: from sign-up to first call to first payment.

Most steps are read from tables the product already keeps (users, eligibility, participants,
orders, subscriptions, wallet top-ups). The one step nothing else records, seeing the paid offer, is stored once
per account in `funnel_events`.
"""

from datetime import timedelta

from sqlalchemy import Date, cast, distinct, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .entitlements import PAID_STATES
from .experts_models import WalletTopup
from .models import Conversation, Eligibility, FunnelEvent, Participant, PassOrder, SignupSource, Subscription, User
from .runtime import now

OFFER_SEEN = "offer_seen"
IST = "Asia/Kolkata"


async def record(db: AsyncSession, user_id, name: str = OFFER_SEEN) -> None:
    """Keep the first time this account reached `name`; later repeats change nothing."""
    await db.execute(insert(FunnelEvent).values(user_id=user_id, name=name).on_conflict_do_nothing())


DIRECT = "direct"


async def cohort(db: AsyncSession, days: int, source: str | None = None) -> dict:
    """Of the accounts created in the last `days` days (from one ad source, if given), how many reached each step.

    `source` is a UTM source such as "facebook", or "direct" for accounts that arrived without one.
    """
    since = now() - timedelta(days=days)
    people_query = select(User.id).where(User.created_at >= since)
    if source == DIRECT:
        people_query = people_query.where(User.id.not_in(select(SignupSource.user_id)))
    elif source:
        people_query = people_query.where(User.id.in_(select(SignupSource.user_id).where(SignupSource.source == source)))
    people = people_query.scalar_subquery()

    calls = (select(Participant.user_id, func.count().label("calls"),
                    func.count(distinct(cast(func.timezone(IST, Conversation.started_at), Date))).label("days"))
             .join(Conversation, Conversation.id == Participant.conversation_id)
             .where(Participant.user_id.in_(people), Conversation.started_at.is_not(None))
             .group_by(Participant.user_id).subquery())

    async def total(statement) -> int:
        return int(await db.scalar(statement) or 0)

    paid_pass = select(PassOrder.user_id).where(PassOrder.paid_at.is_not(None))
    paid_wallet = select(WalletTopup.user_id).where(WalletTopup.paid_at.is_not(None))
    paid_plus = select(Subscription.user_id).where(or_(Subscription.status.in_(PAID_STATES), Subscription.current_end.is_not(None)))
    steps = [
        ("signed_up", "Signed up", await total(select(func.count()).where(User.id.in_(people)))),
        ("verified", "Confirmed 18+", await total(select(func.count()).select_from(Eligibility)
                                                  .where(Eligibility.user_id.in_(people), Eligibility.is_adult.is_(True)))),
        ("first_call", "Had a first call", await total(select(func.count()).select_from(calls))),
        ("engaged", "Had 3 or more calls", await total(select(func.count()).select_from(calls).where(calls.c.calls >= 3))),
        ("returned", "Came back another day", await total(select(func.count()).select_from(calls).where(calls.c.days >= 2))),
        ("offer_seen", "Saw the paid offer", await total(select(func.count()).select_from(FunnelEvent)
                                                         .where(FunnelEvent.user_id.in_(people), FunnelEvent.name == OFFER_SEEN))),
        ("checkout", "Opened checkout", await total(select(func.count(distinct(User.id))).where(User.id.in_(people), or_(
            User.id.in_(select(PassOrder.user_id)), User.id.in_(select(Subscription.user_id)),
            User.id.in_(select(WalletTopup.user_id)))))),
        ("paid", "Paid", await total(select(func.count()).where(User.id.in_(people), or_(User.id.in_(paid_pass), User.id.in_(paid_plus),
                                                                                   User.id.in_(paid_wallet))))),
    ]
    counts = {key: count for key, _, count in steps}
    labels = {key: label for key, label, _ in steps}
    first = counts["signed_up"]
    result = []
    for key, label, count in steps:
        # The step each one follows from. Steps are not all nested (someone can see the offer
        # without coming back another day), so each is compared with the step it really follows.
        base = BASE.get(key)
        result.append({"key": key, "label": label, "count": count,
                       "of_signups": round(count / first, 4) if first else None,
                       "base": base, "base_label": labels.get(base),
                       "of_base": round(count / counts[base], 4) if base and counts[base] else None})
    paid_any = or_(User.id.in_(paid_pass), User.id.in_(paid_plus), User.id.in_(paid_wallet))
    everyone = select(User.id).where(User.created_at >= since)
    name = func.coalesce(SignupSource.source, DIRECT)
    by_source = (await db.execute(
        select(name, func.count(User.id), func.count(User.id).filter(paid_any))
        .select_from(User).outerjoin(SignupSource, SignupSource.user_id == User.id)
        .where(User.id.in_(everyone)).group_by(name).order_by(func.count(User.id).desc()).limit(20))).all()
    return {"days": days, "source": source, "steps": result, "generated_at": now(),
            "sources": [{"source": label, "signups": signups, "paid": paid,
                         "paid_rate": round(paid / signups, 4) if signups else None} for label, signups, paid in by_source]}


BASE = {"verified": "signed_up", "first_call": "verified", "engaged": "first_call", "returned": "first_call",
        "checkout": "offer_seen", "paid": "checkout"}
