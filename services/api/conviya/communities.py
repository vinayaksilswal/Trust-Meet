"""Communities: topic hubs with a members-only feed, live lounges and in-community matching.

Directory and community pages are public so shared links work for people who are not signed
in yet. Posts and comments are user-generated, so reading them requires a signed-in account
that has passed the 18+ check, and writing requires community membership. Posts and comments
can be reported to the staff moderation queue, and each community's owner and moderators can
remove content and ban members from their own community.
"""

from datetime import timedelta
import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, extract, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from .communities_models import CATEGORIES, Community, CommunityMember, CommunityPost, ContentReport, PostComment, PostVote
from .conversations import EligibleUser, Mode, ReportInput, blocked
from .eligibility import eligible
from .identity import CurrentUser, Db, current_user
from .models import Block, User
from .rooms import check_capacity, require_rooms
from .rooms_models import PrivateRoom, RoomMember
from .runtime import now, throttle
from .site import require_open


router = APIRouter(prefix="/communities", tags=["communities"])
Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$")]
Category = Literal[CATEGORIES]  # type: ignore[valid-type]
RESERVED = {"new", "mine", "create", "admin", "official", "moderation", "support", "trust-meet", "trustmeet", "staff", "help"}
# Sharing a phone number with strangers is the most common route to off-platform scams.
PHONE = re.compile(r"(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)")
MAX_OPEN_LOUNGES = 20
PAGE = 25


class CommunityInput(BaseModel):
    slug: Slug
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=60)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=300)]
    category: Category


class PostInput(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=140)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""


class CommentInput(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class VoteInput(BaseModel):
    value: Literal[-1, 0, 1]


class LoungeInput(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    mode: Mode = "audio"
    capacity: int = Field(default=8, ge=2, le=12)
    duration_minutes: Literal[30, 60, 120] = 60


async def viewer(request: Request, db: Db) -> User | None:
    try:
        return await current_user(request, db)
    except HTTPException:
        return None


def no_phone_numbers(*texts: str):
    if any(PHONE.search(text) for text in texts):
        raise HTTPException(422, "For your safety, phone numbers are not allowed. Keep the conversation on Trust Meet.")


def escaped(text: str):
    return "%" + text.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


async def load(db: Db, slug: str, *, lock=False) -> Community:
    query = select(Community).where(Community.slug == slug, Community.status == "active")
    community = await db.scalar(query.with_for_update() if lock else query)
    if not community:
        raise HTTPException(404, "Community not found.")
    return community


async def membership(db: Db, community: Community, user: User | None) -> CommunityMember | None:
    return await db.get(CommunityMember, (community.id, user.id)) if user else None


async def require_member(db: Db, community: Community, user: User) -> CommunityMember:
    member = await membership(db, community, user)
    if not member or member.state != "active":
        raise HTTPException(403, "Join this community to take part.")
    return member


def moderates(member: CommunityMember | None) -> bool:
    return bool(member and member.state == "active" and member.role in {"owner", "mod"})


async def live_lounges(db: Db, ids: list[UUID]) -> dict[UUID, int]:
    if not ids:
        return {}
    rows = await db.execute(select(PrivateRoom.community_id, func.count()).where(
        PrivateRoom.community_id.in_(ids), PrivateRoom.closed_at.is_(None), PrivateRoom.ends_at > now(),
    ).group_by(PrivateRoom.community_id))
    return dict(rows.all())


def summary(community: Community, live: int = 0, member: CommunityMember | None = None):
    return {
        "slug": community.slug, "name": community.name, "description": community.description,
        "category": community.category, "official": community.official, "member_count": community.member_count,
        "post_count": community.post_count, "live_lounges": live, "created_at": community.created_at,
        "joined": bool(member and member.state == "active"),
    }


def hidden_authors(user: User):
    """Authors the viewer blocked or who blocked the viewer."""
    return select(Block.blocked_id).where(Block.user_id == user.id).union(
        select(Block.user_id).where(Block.blocked_id == user.id))


@router.get("")
async def directory(request: Request, db: Db,
                    q: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = "",
                    category: Literal[("",) + CATEGORIES] = "",  # type: ignore[valid-type]
                    sort: Literal["popular", "new"] = "popular",
                    limit: Annotated[int, Query(ge=1, le=60)] = 60):
    query = select(Community).where(Community.status == "active")
    if q:
        pattern = escaped(q)
        query = query.where(or_(func.lower(Community.name).like(pattern, escape="\\"),
                                Community.slug.like(pattern, escape="\\"),
                                func.lower(Community.description).like(pattern, escape="\\")))
    if category:
        query = query.where(Community.category == category)
    order = ((Community.created_at.desc(),) if sort == "new"
             else (Community.member_count.desc(), Community.post_count.desc(), Community.official.desc(), Community.name))
    communities = (await db.scalars(query.order_by(*order).limit(limit))).all()
    user = await viewer(request, db)
    joined = set()
    if user and communities:
        joined = set(await db.scalars(select(CommunityMember.community_id).where(
            CommunityMember.user_id == user.id, CommunityMember.state == "active",
            CommunityMember.community_id.in_([item.id for item in communities]))))
    live = await live_lounges(db, [item.id for item in communities])
    return {"communities": [summary(item, live.get(item.id, 0)) | {"joined": item.id in joined} for item in communities],
            "categories": list(CATEGORIES)}


@router.get("/mine")
async def mine(user: CurrentUser, db: Db):
    rows = (await db.execute(select(Community, CommunityMember).join(CommunityMember).where(
        CommunityMember.user_id == user.id, CommunityMember.state == "active", Community.status == "active",
    ).order_by(Community.name))).all()
    live = await live_lounges(db, [community.id for community, _ in rows])
    return {"communities": [summary(community, live.get(community.id, 0), member) | {"role": member.role}
                            for community, member in rows]}


@router.post("", status_code=201)
async def create(payload: CommunityInput, user: EligibleUser, db: Db):
    await throttle("community-create", str(user.id), 3, 86400)
    if payload.slug in RESERVED:
        raise HTTPException(409, "That address is reserved. Choose another.")
    no_phone_numbers(payload.name, payload.description)
    created = await db.scalar(insert(Community).values(
        slug=payload.slug, name=payload.name, description=payload.description, category=payload.category,
        created_by=user.id, member_count=1,
    ).on_conflict_do_nothing(index_elements=[Community.slug]).returning(Community.id))
    if not created:
        raise HTTPException(409, "That address is taken. Choose another.")
    db.add(CommunityMember(community_id=created, user_id=user.id, role="owner"))
    await db.commit()
    community = await load(db, payload.slug)
    return summary(community, 0, await membership(db, community, user)) | {"role": "owner"}


@router.get("/{slug}")
async def detail(slug: Slug, request: Request, db: Db):
    community = await load(db, slug)
    user = await viewer(request, db)
    member = await membership(db, community, user)
    live = await live_lounges(db, [community.id])
    return summary(community, live.get(community.id, 0), member) | {
        "role": member.role if member and member.state == "active" else None,
        "banned": bool(member and member.state == "banned"),
    }


@router.post("/{slug}/join")
async def join(slug: Slug, user: EligibleUser, db: Db):
    await throttle("community-join", str(user.id), 60, 3600)
    community = await load(db, slug)
    member = await membership(db, community, user)
    if member and member.state == "banned":
        raise HTTPException(403, "You can't join this community.")
    if not member:
        added = await db.scalar(insert(CommunityMember).values(community_id=community.id, user_id=user.id)
                                .on_conflict_do_nothing().returning(CommunityMember.user_id))
        if added:
            await db.execute(update(Community).where(Community.id == community.id)
                             .values(member_count=Community.member_count + 1))
        await db.commit()
    return {"joined": True}


@router.post("/{slug}/leave")
async def leave(slug: Slug, user: CurrentUser, db: Db):
    community = await load(db, slug)
    member = await membership(db, community, user)
    if member and member.role == "owner":
        raise HTTPException(409, "Owners can't leave their own community.")
    removed = await db.scalar(delete(CommunityMember).where(
        CommunityMember.community_id == community.id, CommunityMember.user_id == user.id,
        CommunityMember.state == "active",
    ).returning(CommunityMember.user_id))
    if removed:
        await db.execute(update(Community).where(Community.id == community.id)
                         .values(member_count=func.greatest(Community.member_count - 1, 0)))
    await db.commit()
    return {"joined": False}


def post_view(post: CommunityPost, author: str, my_vote: int | None, user: User, can_moderate: bool):
    return {
        "id": post.id, "title": post.title, "body": post.body, "score": post.score,
        "comment_count": post.comment_count, "created_at": post.created_at, "author": author,
        "my_vote": my_vote or 0, "mine": post.author_id == user.id, "can_remove": can_moderate or post.author_id == user.id,
    }


@router.get("/{slug}/posts")
async def feed(slug: Slug, user: EligibleUser, db: Db, sort: Literal["hot", "new", "top"] = "hot",
               page: Annotated[int, Query(ge=0, le=20)] = 0):
    community = await load(db, slug)
    member = await membership(db, community, user)
    age_hours = extract("epoch", func.now() - CommunityPost.created_at) / 3600
    order = {
        "new": (CommunityPost.created_at.desc(),),
        "top": (CommunityPost.score.desc(), CommunityPost.created_at.desc()),
        "hot": (((CommunityPost.score + CommunityPost.comment_count / 2.0 + 1) / func.power(age_hours + 2, 1.5)).desc(),
                CommunityPost.created_at.desc()),
    }[sort]
    rows = (await db.execute(
        select(CommunityPost, User.display_name, PostVote.value)
        .join(User, User.id == CommunityPost.author_id)
        .outerjoin(PostVote, (PostVote.post_id == CommunityPost.id) & (PostVote.user_id == user.id))
        .where(CommunityPost.community_id == community.id, CommunityPost.removed_at.is_(None),
               CommunityPost.author_id.not_in(hidden_authors(user)))
        .order_by(*order).offset(page * PAGE).limit(PAGE)
    )).all()
    can_moderate = moderates(member)
    return {"posts": [post_view(post, author, vote, user, can_moderate) for post, author, vote in rows],
            "more": len(rows) == PAGE}


@router.post("/{slug}/posts", status_code=201)
async def publish(slug: Slug, payload: PostInput, user: EligibleUser, db: Db):
    await throttle("community-post", str(user.id), 10, 3600)
    await throttle("community-post-day", str(user.id), 30, 86400)
    await require_open(db, "posting_open")
    community = await load(db, slug)
    member = await require_member(db, community, user)
    no_phone_numbers(payload.title, payload.body)
    post = CommunityPost(community_id=community.id, author_id=user.id, title=payload.title, body=payload.body)
    db.add(post)
    await db.execute(update(Community).where(Community.id == community.id).values(post_count=Community.post_count + 1))
    await db.commit()
    await db.refresh(post)
    return post_view(post, user.display_name, 0, user, moderates(member))


async def load_post(db: Db, community: Community, post_id: UUID, *, lock=False) -> CommunityPost:
    query = select(CommunityPost).where(CommunityPost.id == post_id, CommunityPost.community_id == community.id,
                                        CommunityPost.removed_at.is_(None))
    post = await db.scalar(query.with_for_update() if lock else query)
    if not post:
        raise HTTPException(404, "Post not found.")
    return post


@router.get("/{slug}/posts/{post_id}")
async def thread(slug: Slug, post_id: UUID, user: EligibleUser, db: Db):
    community = await load(db, slug)
    member = await membership(db, community, user)
    post = await load_post(db, community, post_id)
    if await blocked(db, user.id, post.author_id):
        raise HTTPException(404, "Post not found.")
    author = await db.get(User, post.author_id)
    vote = await db.get(PostVote, (post.id, user.id))
    can_moderate = moderates(member)
    rows = (await db.execute(
        select(PostComment, User.display_name).join(User, User.id == PostComment.author_id)
        .where(PostComment.post_id == post.id, PostComment.removed_at.is_(None),
               PostComment.author_id.not_in(hidden_authors(user)))
        .order_by(PostComment.created_at).limit(300)
    )).all()
    return {
        "post": post_view(post, author.display_name if author else "Member", vote.value if vote else 0, user, can_moderate),
        "comments": [{"id": comment.id, "body": comment.body, "author": name, "created_at": comment.created_at,
                      "mine": comment.author_id == user.id, "can_remove": can_moderate or comment.author_id == user.id}
                     for comment, name in rows],
    }


@router.post("/{slug}/posts/{post_id}/vote")
async def vote(slug: Slug, post_id: UUID, payload: VoteInput, user: EligibleUser, db: Db):
    await throttle("community-vote", str(user.id), 300, 3600)
    community = await load(db, slug)
    post = await load_post(db, community, post_id, lock=True)
    current = await db.get(PostVote, (post.id, user.id))
    previous = current.value if current else 0
    if payload.value == 0 and current:
        await db.delete(current)
    elif payload.value and current:
        current.value = payload.value
    elif payload.value:
        db.add(PostVote(post_id=post.id, user_id=user.id, value=payload.value))
    post.score += payload.value - previous
    await db.commit()
    return {"score": post.score, "my_vote": payload.value}


@router.post("/{slug}/posts/{post_id}/comments", status_code=201)
async def comment(slug: Slug, post_id: UUID, payload: CommentInput, user: EligibleUser, db: Db):
    await throttle("community-comment", str(user.id), 30, 3600)
    await require_open(db, "posting_open")
    community = await load(db, slug)
    await require_member(db, community, user)
    post = await load_post(db, community, post_id)
    if await blocked(db, user.id, post.author_id):
        raise HTTPException(404, "Post not found.")
    no_phone_numbers(payload.body)
    item = PostComment(post_id=post.id, author_id=user.id, body=payload.body)
    db.add(item)
    await db.execute(update(CommunityPost).where(CommunityPost.id == post.id)
                     .values(comment_count=CommunityPost.comment_count + 1))
    await db.commit()
    await db.refresh(item)
    return {"id": item.id, "body": item.body, "author": user.display_name, "created_at": item.created_at,
            "mine": True, "can_remove": True}


@router.post("/{slug}/posts/{post_id}/remove", status_code=204)
async def remove_post(slug: Slug, post_id: UUID, user: EligibleUser, db: Db):
    community = await load(db, slug)
    member = await membership(db, community, user)
    post = await load_post(db, community, post_id, lock=True)
    if post.author_id != user.id and not moderates(member):
        raise HTTPException(404, "Post not found.")
    post.removed_at, post.removed_by = now(), user.id
    await db.execute(update(Community).where(Community.id == community.id)
                     .values(post_count=func.greatest(Community.post_count - 1, 0)))
    await db.commit()


@router.post("/{slug}/comments/{comment_id}/remove", status_code=204)
async def remove_comment(slug: Slug, comment_id: UUID, user: EligibleUser, db: Db):
    community = await load(db, slug)
    member = await membership(db, community, user)
    row = (await db.execute(select(PostComment).join(CommunityPost, CommunityPost.id == PostComment.post_id).where(
        PostComment.id == comment_id, PostComment.removed_at.is_(None), CommunityPost.community_id == community.id,
    ).with_for_update(of=PostComment))).scalar()
    if not row or (row.author_id != user.id and not moderates(member)):
        raise HTTPException(404, "Comment not found.")
    row.removed_at, row.removed_by = now(), user.id
    await db.execute(update(CommunityPost).where(CommunityPost.id == row.post_id)
                     .values(comment_count=func.greatest(CommunityPost.comment_count - 1, 0)))
    await db.commit()


async def file_report(db: Db, kind: str, target_id: UUID, author_id: UUID, reporter: User, category: str):
    if author_id == reporter.id:
        raise HTTPException(422, "You can't report your own content.")
    await db.execute(insert(ContentReport).values(kind=kind, target_id=target_id, author_id=author_id,
                                                  reporter_id=reporter.id, category=category).on_conflict_do_nothing())
    await db.commit()
    return {"message": "Thanks. Our moderators will review it."}


@router.post("/{slug}/posts/{post_id}/report", status_code=202)
async def report_post(slug: Slug, post_id: UUID, payload: ReportInput, user: EligibleUser, db: Db):
    await throttle("content-report", str(user.id), 30, 3600)
    post = await load_post(db, await load(db, slug), post_id)
    return await file_report(db, "post", post.id, post.author_id, user, payload.category)


@router.post("/{slug}/comments/{comment_id}/report", status_code=202)
async def report_comment(slug: Slug, comment_id: UUID, payload: ReportInput, user: EligibleUser, db: Db):
    await throttle("content-report", str(user.id), 30, 3600)
    community = await load(db, slug)
    row = (await db.execute(select(PostComment).join(CommunityPost, CommunityPost.id == PostComment.post_id).where(
        PostComment.id == comment_id, PostComment.removed_at.is_(None), CommunityPost.community_id == community.id,
    ))).scalar()
    if not row:
        raise HTTPException(404, "Comment not found.")
    return await file_report(db, "comment", row.id, row.author_id, user, payload.category)


@router.post("/{slug}/members/{user_id}/ban", status_code=204)
async def ban(slug: Slug, user_id: UUID, user: EligibleUser, db: Db):
    community = await load(db, slug, lock=True)
    actor = await membership(db, community, user)
    if not moderates(actor):
        raise HTTPException(404, "Community not found.")
    target = await db.get(CommunityMember, (community.id, user_id), with_for_update=True)
    if user_id == user.id or (target and (target.role == "owner" or (target.role == "mod" and actor.role != "owner"))):
        raise HTTPException(403, "You can't ban this member.")
    if not await db.get(User, user_id):
        raise HTTPException(404, "Member not found.")
    if target and target.state == "active":
        await db.execute(update(Community).where(Community.id == community.id)
                         .values(member_count=func.greatest(Community.member_count - 1, 0)))
    if target:
        target.state, target.role = "banned", "member"
    else:
        db.add(CommunityMember(community_id=community.id, user_id=user_id, state="banned"))
    await db.commit()


@router.get("/{slug}/lounges")
async def lounges(slug: Slug, user: EligibleUser, db: Db):
    community = await load(db, slug)
    approved = (select(RoomMember.room_id, func.count().label("people")).where(RoomMember.state == "approved")
                .group_by(RoomMember.room_id).subquery())
    rows = (await db.execute(
        select(PrivateRoom, User.display_name, approved.c.people).join(User, User.id == PrivateRoom.owner_id)
        .outerjoin(approved, approved.c.room_id == PrivateRoom.id)
        .where(PrivateRoom.community_id == community.id, PrivateRoom.closed_at.is_(None), PrivateRoom.ends_at > now(),
               PrivateRoom.owner_id.not_in(hidden_authors(user)))
        .order_by(PrivateRoom.starts_at.desc()).limit(MAX_OPEN_LOUNGES)
    )).all()
    return {"lounges": [{
        "id": room.id, "title": room.title, "mode": room.mode, "capacity": room.capacity, "people": people or 0,
        "host": host, "ends_at": room.ends_at, "locked": room.locked, "mine": room.owner_id == user.id,
    } for room, host, people in rows]}


@router.post("/{slug}/lounges", status_code=201)
async def open_lounge(slug: Slug, payload: LoungeInput, user: EligibleUser, db: Db):
    require_rooms()
    await throttle("community-lounge", str(user.id), 6, 3600)
    await require_open(db, "lounges_open")
    community = await load(db, slug, lock=True)
    await require_member(db, community, user)
    no_phone_numbers(payload.title)
    open_count = await db.scalar(select(func.count()).select_from(PrivateRoom).where(
        PrivateRoom.community_id == community.id, PrivateRoom.closed_at.is_(None), PrivateRoom.ends_at > now()))
    if open_count >= MAX_OPEN_LOUNGES:
        raise HTTPException(409, "This community has too many live lounges. Join one of them instead.")
    stamp = now()
    room = PrivateRoom(owner_id=user.id, title=payload.title, mode=payload.mode, capacity=payload.capacity,
                       password_hash=None, approval_required=False, starts_at=stamp,
                       ends_at=stamp + timedelta(minutes=payload.duration_minutes), community_id=community.id)
    db.add(room)
    await db.flush()
    db.add(RoomMember(room_id=room.id, user_id=user.id, state="approved"))
    await db.commit()
    return {"id": room.id}


@router.post("/{slug}/lounges/{room_id}/join")
async def join_lounge(slug: Slug, room_id: UUID, user: EligibleUser, db: Db):
    require_rooms()
    await throttle("room-join", str(user.id), 20, 300)
    await require_open(db, "lounges_open")
    community = await load(db, slug)
    await require_member(db, community, user)
    room = await db.scalar(select(PrivateRoom).where(PrivateRoom.id == room_id, PrivateRoom.community_id == community.id)
                           .with_for_update())
    if not room or room.closed_at or room.ends_at <= now():
        raise HTTPException(404, "This lounge has ended.")
    member = await db.get(RoomMember, (room.id, user.id))
    if member and member.state == "approved":
        return {"id": room.id}
    host = await db.get(User, room.owner_id)
    if (room.locked or (member and member.state == "removed") or not host or not await eligible(db, host)
            or await blocked(db, user.id, room.owner_id)):
        raise HTTPException(404, "This lounge is unavailable.")
    await check_capacity(db, room)
    if member:
        member.state, member.updated_at = "approved", now()
    else:
        db.add(RoomMember(room_id=room.id, user_id=user.id, state="approved"))
    await db.commit()
    return {"id": room.id}
