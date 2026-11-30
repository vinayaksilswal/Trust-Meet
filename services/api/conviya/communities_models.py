from datetime import datetime
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base


CATEGORIES = ("entertainment", "sports", "tech", "careers", "education", "gaming", "music", "lifestyle",
              "wellness", "culture", "other")


class Community(Base):
    __tablename__ = "communities"
    __table_args__ = (
        sa.CheckConstraint("slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'", name="community_slug"),
        sa.CheckConstraint("status IN ('active', 'hidden')", name="community_status"),
        sa.CheckConstraint("category IN (" + ", ".join(f"'{value}'" for value in CATEGORIES) + ")", name="community_category"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    slug: Mapped[str] = mapped_column(sa.String(32), unique=True)
    name: Mapped[str] = mapped_column(sa.String(60))
    description: Mapped[str] = mapped_column(sa.String(300))
    category: Mapped[str] = mapped_column(sa.String(16))
    created_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))
    official: Mapped[bool] = mapped_column(server_default=sa.false())
    status: Mapped[str] = mapped_column(sa.String(8), server_default="active")
    member_count: Mapped[int] = mapped_column(server_default="0")
    post_count: Mapped[int] = mapped_column(server_default="0")
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())


class CommunityMember(Base):
    __tablename__ = "community_members"
    __table_args__ = (
        sa.CheckConstraint("role IN ('owner', 'mod', 'member')", name="community_member_role"),
        sa.CheckConstraint("state IN ('active', 'banned')", name="community_member_state"),
    )

    community_id: Mapped[UUID] = mapped_column(sa.ForeignKey("communities.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(sa.String(8), server_default="member")
    state: Mapped[str] = mapped_column(sa.String(8), server_default="active")
    joined_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())


class CommunityPost(Base):
    __tablename__ = "community_posts"
    __table_args__ = (sa.Index("ix_community_posts_feed", "community_id", "created_at"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    community_id: Mapped[UUID] = mapped_column(sa.ForeignKey("communities.id", ondelete="CASCADE"))
    author_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(sa.String(140))
    body: Mapped[str] = mapped_column(sa.Text, server_default="")
    score: Mapped[int] = mapped_column(server_default="0")
    comment_count: Mapped[int] = mapped_column(server_default="0")
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())
    removed_at: Mapped[datetime | None]
    removed_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))


class PostVote(Base):
    __tablename__ = "post_votes"
    __table_args__ = (sa.CheckConstraint("value IN (-1, 1)", name="post_vote_value"),)

    post_id: Mapped[UUID] = mapped_column(sa.ForeignKey("community_posts.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    value: Mapped[int] = mapped_column(sa.SmallInteger)


class PostComment(Base):
    __tablename__ = "post_comments"
    __table_args__ = (sa.Index("ix_post_comments_thread", "post_id", "created_at"),)

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    post_id: Mapped[UUID] = mapped_column(sa.ForeignKey("community_posts.id", ondelete="CASCADE"))
    author_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    body: Mapped[str] = mapped_column(sa.String(2000))
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())
    removed_at: Mapped[datetime | None]
    removed_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))


class ContentReport(Base):
    __tablename__ = "content_reports"
    __table_args__ = (
        sa.CheckConstraint("kind IN ('post', 'comment')", name="content_report_kind"),
        sa.UniqueConstraint("kind", "target_id", "reporter_id", name="one_report_per_content"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    kind: Mapped[str] = mapped_column(sa.String(8))
    target_id: Mapped[UUID]
    author_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"), index=True)
    reporter_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    category: Mapped[str] = mapped_column(sa.String(24))
    state: Mapped[str] = mapped_column(sa.String(12), server_default="open")
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now(), index=True)
    reviewed_by: Mapped[UUID | None] = mapped_column(sa.ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None]


class ReferralCode(Base):
    __tablename__ = "referral_codes"

    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    code: Mapped[str] = mapped_column(sa.String(12), unique=True)


class Referral(Base):
    __tablename__ = "referrals"
    __table_args__ = (sa.CheckConstraint("invitee_id <> inviter_id", name="referral_other_user"),)

    # Each account can be referred once.
    invitee_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    inviter_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())
    rewarded_at: Mapped[datetime | None]
