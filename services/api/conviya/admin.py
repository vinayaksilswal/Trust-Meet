"""Admin portal API: operations, analytics and site controls.

Only accounts with the `admin` staff role can use it, and that role is granted only from the
operator CLI (`python -m conviya.moderation_ops grant --role admin`), never through the web, so a
compromised browser session cannot promote itself. Everyone else gets a 404, so the portal is not
advertised. Every change made here is written to the audit log (`moderation_actions`).

Days in analytics are calendar days in India Standard Time.
"""

from datetime import timedelta
from time import perf_counter
from typing import Annotated, Literal
from uuid import UUID

from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from redis.exceptions import RedisError
from sqlalchemy import Date, and_, cast, extract, func, or_, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from . import funnel, realtimekit
from .communities_models import Community, CommunityMember, CommunityPost, ContentReport, PostComment, Referral
from .config import settings
from .entitlements import is_plus, premium_until
from .identity import CurrentUser, Db
from .migrate import ALEMBIC_INI
from .models import (Conversation, Eligibility, ModerationAction, Participant, PassOrder, PremiumAccess, Report,
                     SiteSetting, StaffRole, Subscription, User)
from .moderation import URGENT, person, record, reinstate_user, suspend_user, target_for
from .presence import online_count
from .rooms_models import PrivateRoom, RoomReport
from .runtime import MAINTENANCE_KEY, cache, now, throttle
from .site import KEY as CONTROLS_KEY, Controls, controls, forget
from .wallet import balance as wallet_balance, rupees


router = APIRouter(prefix="/admin", tags=["admin"])
IST = "Asia/Kolkata"
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


async def require_admin(user: CurrentUser, db: Db) -> User:
    role = await db.get(StaffRole, user.id)
    if not role or role.role != "admin":
        raise HTTPException(404, "Endpoint not found.")
    return user


Admin = Annotated[User, Depends(require_admin)]


async def count(db: AsyncSession, model, *where) -> int:
    return await db.scalar(select(func.count()).select_from(model).where(*where)) or 0


def ist_day(column):
    return cast(func.timezone(IST, column), Date)


async def daily(db: AsyncSession, column, since, *where, value=None) -> dict[str, int]:
    day = ist_day(column)
    rows = await db.execute(select(day, value if value is not None else func.count())
                            .where(column >= since, *where).group_by(day))
    return {str(key): int(total or 0) for key, total in rows.all()}


@router.get("/overview")
async def overview(admin: Admin, db: Db):
    stamp = now()
    day, week, month = stamp - timedelta(days=1), stamp - timedelta(days=7), stamp - timedelta(days=30)
    try:
        online = await online_count()
    except RedisError:
        online = None
    new_week = await count(db, User, User.created_at > week)
    invited_week = await count(db, Referral, Referral.created_at > week)
    minutes = await db.scalar(select(func.avg(extract("epoch", Conversation.ended_at - Conversation.started_at) / 60)).where(
        Conversation.started_at > week, Conversation.ended_at.is_not(None)))
    active_plus = await db.scalar(select(func.count()).select_from(Subscription).where(Subscription.status.in_(("active", "pending"))))
    return {
        "users": {
            "total": await count(db, User), "verified": await count(db, Eligibility, Eligibility.is_adult.is_(True)),
            "new_24h": await count(db, User, User.created_at > day), "new_7d": new_week,
            "suspended": await count(db, User, User.status == "suspended"),
        },
        "activity": {
            "online_now": online,
            "active_calls": await count(db, Conversation, Conversation.state == "active", Conversation.expires_at > stamp),
            "calls_24h": await count(db, Conversation, Conversation.started_at > day),
            "calls_7d": await count(db, Conversation, Conversation.started_at > week),
            "avg_call_minutes_7d": round(float(minutes), 1) if minutes is not None else None,
            "live_lounges": await count(db, PrivateRoom, PrivateRoom.community_id.is_not(None), PrivateRoom.closed_at.is_(None),
                                        PrivateRoom.ends_at > stamp),
            "open_private_rooms": await count(db, PrivateRoom, PrivateRoom.community_id.is_(None), PrivateRoom.closed_at.is_(None),
                                              PrivateRoom.ends_at > stamp),
        },
        "communities": {
            "total": await count(db, Community, Community.status == "active"),
            "posts_24h": await count(db, CommunityPost, CommunityPost.created_at > day),
            "comments_24h": await count(db, PostComment, PostComment.created_at > day),
            "joins_7d": await count(db, CommunityMember, CommunityMember.joined_at > week),
        },
        "growth": {
            "invites_claimed_7d": invited_week,
            "invites_rewarded_7d": await count(db, Referral, Referral.rewarded_at > week),
            # Share of last week's sign-ups that came through an invite link.
            "invited_share_7d": round(invited_week / new_week, 3) if new_week else None,
        },
        "revenue": {
            "active_plus": active_plus,
            "estimated_mrr_inr": active_plus * settings.plus_price_inr,
            "passes_30d": await count(db, PassOrder, PassOrder.paid_at > month),
            "pass_revenue_30d_inr": (await db.scalar(select(func.coalesce(func.sum(PassOrder.amount_paise), 0))
                                                     .where(PassOrder.paid_at > month))) // 100,
            "premium_active": await count(db, PremiumAccess, PremiumAccess.ends_at > stamp),
        },
        "safety": {
            "open_reports": (await count(db, Report, Report.state == "open") + await count(db, RoomReport, RoomReport.state == "open")
                             + await count(db, ContentReport, ContentReport.state == "open")),
            "urgent_reports": (await count(db, Report, Report.state == "open", Report.category.in_(URGENT))
                               + await count(db, ContentReport, ContentReport.state == "open", ContentReport.category.in_(URGENT))),
            "actions_24h": await count(db, ModerationAction, ModerationAction.created_at > day),
        },
        "generated_at": stamp,
    }


@router.get("/timeseries")
async def timeseries(admin: Admin, db: Db, days: Annotated[int, Query(ge=7, le=90)] = 30):
    today = (await db.scalar(select(cast(func.timezone(IST, func.now()), Date))))
    first = today - timedelta(days=days - 1)
    since = now() - timedelta(days=days + 1)
    metrics = {
        "signups": await daily(db, User.created_at, since),
        "verified": await daily(db, Eligibility.checked_at, since, Eligibility.is_adult.is_(True)),
        "calls": await daily(db, Conversation.started_at, since),
        "posts": await daily(db, CommunityPost.created_at, since),
        "comments": await daily(db, PostComment.created_at, since),
        "community_joins": await daily(db, CommunityMember.joined_at, since),
        "invites": await daily(db, Referral.created_at, since),
        "pass_revenue_inr": {key: amount // 100 for key, amount in (await daily(
            db, PassOrder.paid_at, since, value=func.sum(PassOrder.amount_paise))).items()},
    }
    labels = [str(first + timedelta(days=offset)) for offset in range(days)]
    return {"days": labels, "series": {name: [values.get(label, 0) for label in labels] for name, values in metrics.items()}}


@router.get("/funnel")
async def funnel_report(admin: Admin, db: Db, days: Annotated[int, Query(ge=7, le=90)] = 30,
                        source: Annotated[str, Query(max_length=64, pattern=r"^[a-z0-9._+ -]*$")] = ""):
    """Of the accounts created in the last `days` days, how many reached each step to payment."""
    return await funnel.cohort(db, days, source or None)


@router.get("/health")
async def health(admin: Admin, db: Db):
    revision = await db.scalar(text("SELECT version_num FROM alembic_version"))
    try:
        head = ScriptDirectory.from_config(Config(str(ALEMBIC_INI))).get_current_head()
    except Exception:  # The migration scripts are not shipped with every deployment.
        head = None
    redis_ms, heartbeat_ttl = None, None
    try:
        started = perf_counter()
        await cache.ping()
        redis_ms = round((perf_counter() - started) * 1000, 1)
        heartbeat_ttl = await cache.ttl(MAINTENANCE_KEY)
    except RedisError:
        pass
    if settings.media_provider == "realtimekit":
        try:
            media = await realtimekit.preset_readiness()
        except Exception:
            media = "unavailable"
    else:
        media = "configured" if settings.livekit_ws_url else "missing"
    heartbeat = heartbeat_ttl is not None and heartbeat_ttl > 0
    checks = {
        "database": {"ok": head is None or revision == head, "revision": revision, "expected": head},
        "redis": {"ok": redis_ms is not None, "latency_ms": redis_ms},
        # The maintenance daemon refreshes this key every 30 seconds while its sweep succeeds. Calls are
        # refused while it is missing, so this is the first thing to check when calls fail.
        "maintenance": {"ok": heartbeat or not settings.public_conversations, "heartbeat": heartbeat,
                        "seconds_left": heartbeat_ttl if heartbeat else None, "required": settings.public_conversations},
        "media": {"ok": media in {"ready", "configured"}, "provider": settings.media_provider, "status": media},
    }
    return {
        "ok": all(check["ok"] for check in checks.values()), "checks": checks,
        "flags": {
            "environment": settings.environment, "conversations": settings.enable_conversations,
            "matchmaking": settings.enable_matchmaking, "private_rooms": settings.enable_private_rooms,
            "public_conversations": settings.public_conversations, "billing": settings.enable_billing,
        },
        "checked_at": now(),
    }


def account_row(user: User, verified: bool, plan: str, reports: int):
    return person(user) | {"verified": verified, "plan": plan, "reports": reports, "gender": user.gender}


@router.get("/users")
async def users(admin: Admin, db: Db,
                q: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254)] = "",
                status: Literal["", "active", "suspended"] = "",
                page: Annotated[int, Query(ge=0, le=200)] = 0):
    query = select(User, Eligibility.is_adult, Subscription.status, PremiumAccess.ends_at).outerjoin(
        Eligibility, Eligibility.user_id == User.id).outerjoin(Subscription, Subscription.user_id == User.id).outerjoin(
        PremiumAccess, PremiumAccess.user_id == User.id)
    if q:
        pattern = "%" + q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(User.email.like(pattern, escape="\\"), func.lower(User.display_name).like(pattern, escape="\\")))
    if status:
        query = query.where(User.status == status)
    rows = (await db.execute(query.order_by(User.created_at.desc()).offset(page * 50).limit(51))).all()
    ids = [row[0].id for row in rows]
    reports = dict((await db.execute(select(Report.subject_id, func.count()).where(Report.subject_id.in_(ids))
                                     .group_by(Report.subject_id))).all()) if ids else {}
    stamp = now()

    def plan(subscription_status, premium_ends):
        if subscription_status in ("active", "pending"):
            return "plus"
        return "pass" if premium_ends and premium_ends > stamp else "free"
    return {"users": [account_row(user, bool(adult), plan(sub, ends), reports.get(user.id, 0)) for user, adult, sub, ends in rows[:50]],
            "more": len(rows) > 50}


@router.get("/users/{user_id}")
async def user_detail(user_id: UUID, admin: Admin, db: Db):
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(404, "Account not found.")
    eligibility = await db.get(Eligibility, user.id)
    subscription = await db.get(Subscription, user.id)
    staff = await db.get(StaffRole, user.id)
    memberships = (await db.execute(select(Community.slug, Community.name, CommunityMember.role, CommunityMember.state)
                                    .join(CommunityMember).where(CommunityMember.user_id == user.id)
                                    .order_by(Community.name))).all()
    reporter = aliased(User)
    reports = (await db.execute(select(Report, reporter.display_name).join(reporter, reporter.id == Report.reporter_id)
                                .where(Report.subject_id == user.id).order_by(Report.created_at.desc()).limit(20))).all()
    invited_by = await db.scalar(select(User.display_name).join(Referral, Referral.inviter_id == User.id)
                                 .where(Referral.invitee_id == user.id))
    actions = (await db.execute(select(ModerationAction, User.email).join(User, User.id == ModerationAction.moderator_id)
                                .where(ModerationAction.subject_id == user.id)
                                .order_by(ModerationAction.created_at.desc()).limit(20))).all()
    return {
        "account": person(user) | {"gender": user.gender, "staff_role": staff.role if staff else None},
        "eligibility": {"verified": bool(eligibility and eligibility.is_adult), "checked_at": eligibility.checked_at if eligibility else None},
        "plan": {"plus": is_plus(subscription), "subscription_status": subscription.status if subscription else None,
                 "renews_at": subscription.current_end if subscription else None, "premium_until": await premium_until(db, user.id)},
        "activity": {
            "calls": await count(db, Participant, Participant.user_id == user.id, Participant.media_granted_at.is_not(None)),
            "posts": await count(db, CommunityPost, CommunityPost.author_id == user.id),
            "comments": await count(db, PostComment, PostComment.author_id == user.id),
            "invited": await count(db, Referral, Referral.inviter_id == user.id),
            "invited_by": invited_by,
        },
        "wallet_inr": rupees(await wallet_balance(db, user.id)),
        "communities": [{"slug": slug, "name": name, "role": role, "state": state} for slug, name, role, state in memberships],
        "reports": [{"category": report.category, "state": report.state, "created_at": report.created_at, "reporter": name}
                    for report, name in reports],
        "actions": [{"action": action.action, "note": action.note, "created_at": action.created_at, "by": email}
                    for action, email in actions],
    }


class AccountDecision(BaseModel):
    note: Note = ""


class PremiumGrant(BaseModel):
    days: int = Field(ge=1, le=90)
    note: Note = ""


@router.post("/users/{user_id}/suspend")
async def suspend(user_id: UUID, payload: AccountDecision, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    target = await target_for(db, user_id, admin)
    if target.status != "suspended":
        await suspend_user(db, target, admin.email)
        await record(db, admin, "suspend", target.id, None, payload.note)
    await db.commit()
    return {"status": "suspended"}


@router.post("/users/{user_id}/reinstate")
async def reinstate(user_id: UUID, payload: AccountDecision, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    target = await target_for(db, user_id, admin)
    if target.status == "suspended":
        await reinstate_user(db, target)
        await record(db, admin, "reinstate", target.id, None, payload.note)
    await db.commit()
    return {"status": "active"}


@router.post("/users/{user_id}/premium")
async def grant_premium(user_id: UUID, payload: PremiumGrant, admin: Admin, db: Db):
    """Give premium matching days, for example as a goodwill credit or a Community Captain perk."""
    await throttle("admin", str(admin.id), 300, 600)
    if not await db.get(User, user_id):
        raise HTTPException(404, "Account not found.")
    access = await db.get(PremiumAccess, user_id, with_for_update=True)
    ends = (max(access.ends_at, now()) if access else now()) + timedelta(days=payload.days)
    if access:
        access.ends_at = ends
    else:
        db.add(PremiumAccess(user_id=user_id, ends_at=ends))
    await record(db, admin, "grant_premium", user_id, None, f"{payload.days} days. {payload.note}".strip())
    await db.commit()
    return {"premium_until": ends}


@router.post("/users/{user_id}/premium/revoke")
async def revoke_premium(user_id: UUID, payload: AccountDecision, admin: Admin, db: Db):
    """Ends granted and pass-based premium days. A Plus subscription is managed in Razorpay."""
    await throttle("admin", str(admin.id), 300, 600)
    access = await db.get(PremiumAccess, user_id, with_for_update=True)
    if access and access.ends_at > now():
        access.ends_at = now()
        await record(db, admin, "revoke_premium", user_id, None, payload.note)
    await db.commit()
    return {"premium_until": await premium_until(db, user_id)}


@router.get("/communities")
async def communities(admin: Admin, db: Db,
                      q: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = "",
                      status: Literal["", "active", "hidden"] = ""):
    owner = aliased(User)
    week = now() - timedelta(days=7)
    posts_week = (select(CommunityPost.community_id, func.count().label("posts")).where(CommunityPost.created_at > week)
                  .group_by(CommunityPost.community_id).subquery())
    reports_open = (select(CommunityPost.community_id, func.count().label("reports"))
                    .join(ContentReport, and_(ContentReport.kind == "post", ContentReport.target_id == CommunityPost.id))
                    .where(ContentReport.state == "open").group_by(CommunityPost.community_id).subquery())
    query = (select(Community, owner.email, posts_week.c.posts, reports_open.c.reports)
             .outerjoin(owner, owner.id == Community.created_by)
             .outerjoin(posts_week, posts_week.c.community_id == Community.id)
             .outerjoin(reports_open, reports_open.c.community_id == Community.id))
    if q:
        pattern = "%" + q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(func.lower(Community.name).like(pattern, escape="\\"), Community.slug.like(pattern, escape="\\")))
    if status:
        query = query.where(Community.status == status)
    rows = (await db.execute(query.order_by(Community.member_count.desc(), Community.name).limit(200))).all()
    return {"communities": [{
        "slug": item.slug, "name": item.name, "category": item.category, "official": item.official, "status": item.status,
        "member_count": item.member_count, "post_count": item.post_count, "posts_7d": posts or 0,
        "open_reports": reports or 0, "created_at": item.created_at, "owner": email,
    } for item, email, posts, reports in rows]}


class CommunityChange(BaseModel):
    official: bool | None = None
    status: Literal["active", "hidden"] | None = None
    note: Note = ""


@router.post("/communities/{slug}")
async def change_community(slug: Annotated[str, StringConstraints(max_length=32)], payload: CommunityChange, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    item = await db.scalar(select(Community).where(Community.slug == slug).with_for_update())
    if not item:
        raise HTTPException(404, "Community not found.")
    changes = []
    if payload.official is not None and payload.official != item.official:
        item.official = payload.official
        changes.append("official" if payload.official else "not official")
    if payload.status and payload.status != item.status:
        item.status = payload.status
        changes.append(payload.status)
    if changes:
        await record(db, admin, "community_update", item.created_by, None,
                     f"c/{slug}: {', '.join(changes)}. {payload.note}".strip())
    await db.commit()
    return {"official": item.official, "status": item.status}


@router.get("/billing")
async def billing(admin: Admin, db: Db):
    month = now() - timedelta(days=30)
    statuses = dict((await db.execute(select(Subscription.status, func.count()).group_by(Subscription.status))).all())
    subscriptions = (await db.execute(select(Subscription, User.email).join(User).order_by(Subscription.updated_at.desc())
                                      .limit(50))).all()
    orders = (await db.execute(select(PassOrder, User.email).join(User).order_by(PassOrder.created_at.desc()).limit(50))).all()
    revenue = func.coalesce(func.sum(PassOrder.amount_paise), 0)
    return {
        "enabled": settings.enable_billing, "plus_price_inr": settings.plus_price_inr,
        "subscriptions_by_status": statuses,
        "pass_revenue_inr": {"last_30d": (await db.scalar(select(revenue).where(PassOrder.paid_at > month))) // 100,
                             "all_time": (await db.scalar(select(revenue).where(PassOrder.paid_at.is_not(None)))) // 100},
        "subscriptions": [{"email": email, "status": item.status, "renews_at": item.current_end,
                           "cancel_requested": item.cancel_requested_at is not None, "updated_at": item.updated_at}
                          for item, email in subscriptions],
        "orders": [{"email": email, "pass": order.pass_id, "amount_inr": order.amount_paise // 100, "created_at": order.created_at,
                    "paid_at": order.paid_at} for order, email in orders],
    }


@router.get("/settings")
async def read_settings(admin: Admin, db: Db):
    row = await db.scalar(select(SiteSetting).where(SiteSetting.key == CONTROLS_KEY))
    editor = await db.scalar(select(User.email).where(User.id == row.updated_by)) if row and row.updated_by else None
    return {"controls": (await controls(db, fresh=True)).model_dump(),
            "updated_at": row.updated_at if row else None, "updated_by": editor}


@router.post("/settings")
async def write_settings(payload: Controls, admin: Admin, db: Db):
    await throttle("admin", str(admin.id), 300, 600)
    before = await controls(db, fresh=True)
    value = payload.model_dump()
    await db.execute(insert(SiteSetting).values(key=CONTROLS_KEY, value=value, updated_by=admin.id).on_conflict_do_update(
        index_elements=[SiteSetting.key], set_={"value": value, "updated_by": admin.id, "updated_at": func.now()}))
    changed = [f"{key}: {getattr(before, key)!r} → {getattr(payload, key)!r}" for key in value if getattr(before, key) != getattr(payload, key)]
    if changed:
        await record(db, admin, "settings_update", None, None, "; ".join(changed)[:500])
    await db.commit()
    forget()
    return {"controls": value}


@router.get("/audit")
async def audit(admin: Admin, db: Db, limit: Annotated[int, Query(ge=1, le=300)] = 150):
    staff, subject = aliased(User), aliased(User)
    rows = (await db.execute(select(ModerationAction, staff.email, subject).join(staff, staff.id == ModerationAction.moderator_id)
                             .outerjoin(subject, subject.id == ModerationAction.subject_id)
                             .order_by(ModerationAction.created_at.desc()).limit(limit))).all()
    return {"actions": [{"id": action.id, "action": action.action, "note": action.note, "created_at": action.created_at,
                         "by": email, "subject": person(target)} for action, email, target in rows]}
