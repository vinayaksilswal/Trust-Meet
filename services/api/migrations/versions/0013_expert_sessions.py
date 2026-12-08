"""Expert Sessions: wallets, expert profiles, per-minute expert calls, payouts and reports."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY


revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def now():
    return sa.func.now()


def upgrade():
    op.create_table(
        "wallets",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("balance_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=now(), nullable=False),
        sa.CheckConstraint("balance_paise >= 0", name="wallet_not_negative"),
    )
    op.create_table(
        "wallet_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("ref", sa.String(64), nullable=False),
        sa.Column("note", sa.String(120), server_default="", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False, index=True),
        sa.CheckConstraint("kind IN ('topup', 'call', 'credit', 'debit')", name="wallet_entry_kind"),
        sa.UniqueConstraint("user_id", "kind", "ref", name="one_wallet_entry_per_ref"),
    )
    op.create_table(
        "wallet_topups",
        sa.Column("order_id", sa.String(40), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False, index=True),
        sa.Column("paid_at", sa.DateTime(timezone=True)),
        sa.Column("payment_id", sa.String(40)),
    )
    op.create_table(
        "expert_profiles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("headline", sa.String(80), nullable=False),
        sa.Column("category", sa.String(16), nullable=False, index=True),
        sa.Column("bio", sa.Text(), nullable=False),
        sa.Column("languages", ARRAY(sa.String(20)), nullable=False),
        sa.Column("experience_years", sa.Integer(), nullable=False),
        sa.Column("qualifications", sa.Text(), nullable=False),
        sa.Column("payout_upi", sa.String(100), nullable=False),
        sa.Column("rate_paise", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(10), server_default="pending", nullable=False, index=True),
        sa.Column("review_note", sa.String(500), server_default="", nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("available", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("seen_at", sa.DateTime(timezone=True)),
        sa.Column("earned_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("paid_out_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("minutes_total", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=now(), nullable=False),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected', 'suspended')", name="expert_status"),
        sa.CheckConstraint("rate_paise BETWEEN 500 AND 20000", name="expert_rate_range"),
    )
    op.create_table(
        "expert_calls",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("expert_id", sa.Uuid(), sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("expert_user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("client_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("rate_paise", sa.Integer(), nullable=False),
        sa.Column("fee_percent", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(10), nullable=False),
        sa.Column("end_reason", sa.String(16)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False, index=True),
        sa.Column("accepted_at", sa.DateTime(timezone=True)),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.Column("client_seen_at", sa.DateTime(timezone=True)),
        sa.Column("expert_seen_at", sa.DateTime(timezone=True)),
        sa.Column("minutes_charged", sa.Integer(), server_default="0", nullable=False),
        sa.Column("charged_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("expert_share_paise", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("rating", sa.Integer()),
        sa.Column("media_closed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("state IN ('requested', 'active', 'ended', 'declined', 'missed', 'cancelled')",
                           name="expert_call_state"),
        sa.CheckConstraint("client_id <> expert_user_id", name="expert_call_other_person"),
    )
    open_states = sa.text("state IN ('requested', 'active')")
    op.create_index("one_open_call_per_client", "expert_calls", ["client_id"], unique=True, postgresql_where=open_states)
    op.create_index("one_open_call_per_expert", "expert_calls", ["expert_user_id"], unique=True, postgresql_where=open_states)
    op.create_table(
        "expert_payouts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("expert_id", sa.Uuid(), sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("reference", sa.String(80), nullable=False),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False),
    )
    op.create_table(
        "expert_reports",
        sa.Column("call_id", sa.Uuid(), sa.ForeignKey("expert_calls.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("reporter_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("category", sa.String(24), nullable=False),
        sa.Column("state", sa.String(12), server_default="open", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=now(), nullable=False, index=True),
    )


def downgrade():
    for table in ("expert_reports", "expert_payouts", "expert_calls", "expert_profiles",
                  "wallet_topups", "wallet_entries", "wallets"):
        op.drop_table(table)
