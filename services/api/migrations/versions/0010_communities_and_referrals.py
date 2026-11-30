"""Add communities (members, posts, votes, comments, content reports), community lounges and referrals.

Seeds a set of official starter communities so the directory is never empty on launch.
"""

from uuid import uuid4

from alembic import op
import sqlalchemy as sa


revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

CATEGORIES = ("entertainment", "sports", "tech", "careers", "education", "gaming", "music", "lifestyle",
              "wellness", "culture", "other")

STARTERS = [
    ("cricket", "Cricket Adda", "sports", "Match-day banter, fantasy picks and hot takes on Indian and world cricket."),
    ("bollywood", "Bollywood & OTT", "entertainment", "New releases, OTT binges, songs and the films everyone is arguing about."),
    ("coding", "Coders of India", "tech", "Developers, DSA grinders and side-project builders helping each other ship."),
    ("startups", "Startup Founders", "careers", "Founders, operators and dreamers trading ideas, feedback and hiring leads."),
    ("upsc-exams", "UPSC & Govt Exams", "education", "Study partners, strategy and motivation for UPSC, SSC, banking and state exams."),
    ("college-life", "College Life", "education", "Hostel stories, placements, fests and finding your people across campuses."),
    ("gaming", "BGMI & Valorant", "gaming", "Find a squad, share clips and talk tactics for BGMI, Valorant and more."),
    ("music", "Music & Jamming", "music", "Indie, Punjabi, lo-fi, classical. Share what you are listening to and jam live."),
    ("fitness", "Fitness Accountability", "lifestyle", "Gym partners, home workouts, running clubs and diet check-ins."),
    ("travel-india", "Travel India", "lifestyle", "Trip plans, budget hacks and hidden spots from Kashmir to Kanyakumari."),
    ("peer-support", "Peer Support Circle", "wellness", "A kind space to vent and listen. Peer support only, not a substitute for professional help."),
    ("anime", "Anime & Manga", "culture", "Seasonal anime, manga recs and watch-party lounges."),
    ("english-practice", "English Speaking Practice", "education", "Practise spoken English with friendly people. All levels welcome."),
    ("tech-careers", "Jobs & Tech Careers", "careers", "Resume reviews, interview prep, referrals and salary talk."),
]


def upgrade():
    op.create_table(
        "communities",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("slug", sa.String(32), nullable=False, unique=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("description", sa.String(300), nullable=False),
        sa.Column("category", sa.String(16), nullable=False),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("users.id")),
        sa.Column("official", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("status", sa.String(8), server_default="active", nullable=False),
        sa.Column("member_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("post_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'", name="community_slug"),
        sa.CheckConstraint("status IN ('active', 'hidden')", name="community_status"),
        sa.CheckConstraint("category IN (" + ", ".join(f"'{value}'" for value in CATEGORIES) + ")", name="community_category"),
    )
    op.create_table(
        "community_members",
        sa.Column("community_id", sa.Uuid(), sa.ForeignKey("communities.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role", sa.String(8), server_default="member", nullable=False),
        sa.Column("state", sa.String(8), server_default="active", nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("role IN ('owner', 'mod', 'member')", name="community_member_role"),
        sa.CheckConstraint("state IN ('active', 'banned')", name="community_member_state"),
    )
    op.create_index("ix_community_members_user_id", "community_members", ["user_id"])
    op.create_table(
        "community_posts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("community_id", sa.Uuid(), sa.ForeignKey("communities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(140), nullable=False),
        sa.Column("body", sa.Text(), server_default="", nullable=False),
        sa.Column("score", sa.Integer(), server_default="0", nullable=False),
        sa.Column("comment_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.Column("removed_by", sa.Uuid(), sa.ForeignKey("users.id")),
    )
    op.create_index("ix_community_posts_feed", "community_posts", ["community_id", "created_at"])
    op.create_index("ix_community_posts_author_id", "community_posts", ["author_id"])
    op.create_table(
        "post_votes",
        sa.Column("post_id", sa.Uuid(), sa.ForeignKey("community_posts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("value", sa.SmallInteger(), nullable=False),
        sa.CheckConstraint("value IN (-1, 1)", name="post_vote_value"),
    )
    op.create_table(
        "post_comments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("post_id", sa.Uuid(), sa.ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("body", sa.String(2000), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.Column("removed_by", sa.Uuid(), sa.ForeignKey("users.id")),
    )
    op.create_index("ix_post_comments_thread", "post_comments", ["post_id", "created_at"])
    op.create_index("ix_post_comments_author_id", "post_comments", ["author_id"])
    op.create_table(
        "content_reports",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("target_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("reporter_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("category", sa.String(24), nullable=False),
        sa.Column("state", sa.String(12), server_default="open", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_by", sa.Uuid(), sa.ForeignKey("users.id")),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("kind IN ('post', 'comment')", name="content_report_kind"),
        sa.UniqueConstraint("kind", "target_id", "reporter_id", name="one_report_per_content"),
    )
    op.create_index("ix_content_reports_author_id", "content_reports", ["author_id"])
    op.create_index("ix_content_reports_created_at", "content_reports", ["created_at"])
    op.add_column("private_rooms", sa.Column("community_id", sa.Uuid(), sa.ForeignKey("communities.id", ondelete="CASCADE")))
    op.create_index("ix_private_rooms_community_id", "private_rooms", ["community_id"])
    op.create_table(
        "referral_codes",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("code", sa.String(12), nullable=False, unique=True),
    )
    op.create_table(
        "referrals",
        sa.Column("invitee_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("inviter_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("rewarded_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("invitee_id <> inviter_id", name="referral_other_user"),
    )
    op.create_index("ix_referrals_inviter_id", "referrals", ["inviter_id"])

    communities = sa.table("communities", sa.column("id", sa.Uuid()), sa.column("slug", sa.String()),
                           sa.column("name", sa.String()), sa.column("description", sa.String()),
                           sa.column("category", sa.String()), sa.column("official", sa.Boolean()))
    op.bulk_insert(communities, [
        {"id": uuid4(), "slug": slug, "name": name, "category": category, "description": description, "official": True}
        for slug, name, category, description in STARTERS
    ])


def downgrade():
    op.drop_table("referrals")
    op.drop_table("referral_codes")
    op.drop_index("ix_private_rooms_community_id", table_name="private_rooms")
    op.drop_column("private_rooms", "community_id")
    op.drop_table("content_reports")
    op.drop_table("post_comments")
    op.drop_table("post_votes")
    op.drop_table("community_posts")
    op.drop_table("community_members")
    op.drop_table("communities")
