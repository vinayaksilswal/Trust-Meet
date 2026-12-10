"""Expert Sessions: a prepaid wallet, approved experts, and calls billed by the minute.

Money is kept in paise (1/100 rupee) as integers. The wallet is closed: its balance can only be
spent on Trust Meet. Every change to a balance writes a `wallet_entries` row, so the balance can
always be explained line by line.
"""

from datetime import datetime
from uuid import UUID, uuid4

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base


OPEN_CALL_STATES = ("requested", "active")


class Wallet(Base):
    __tablename__ = "wallets"
    __table_args__ = (sa.CheckConstraint("balance_paise >= 0", name="wallet_not_negative"),)

    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    balance_paise: Mapped[int] = mapped_column(sa.BigInteger, server_default="0")
    updated_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())


class WalletEntry(Base):
    """One line of wallet history. `ref` ties it to what caused it, at most once per kind."""

    __tablename__ = "wallet_entries"
    __table_args__ = (
        sa.CheckConstraint("kind IN ('topup', 'call', 'credit', 'debit')", name="wallet_entry_kind"),
        sa.UniqueConstraint("user_id", "kind", "ref", name="one_wallet_entry_per_ref"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(sa.String(8))
    amount_paise: Mapped[int] = mapped_column(sa.BigInteger)
    ref: Mapped[str] = mapped_column(sa.String(64))
    note: Mapped[str] = mapped_column(sa.String(120), server_default="")
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now(), index=True)


class WalletTopup(Base):
    __tablename__ = "wallet_topups"

    order_id: Mapped[str] = mapped_column(sa.String(40), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount_paise: Mapped[int] = mapped_column(sa.BigInteger)
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now(), index=True)
    paid_at: Mapped[datetime | None]
    payment_id: Mapped[str | None] = mapped_column(sa.String(40))


class ExpertProfile(Base):
    __tablename__ = "expert_profiles"
    __table_args__ = (
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected', 'suspended')", name="expert_status"),
        sa.CheckConstraint("rate_paise BETWEEN 500 AND 20000", name="expert_rate_range"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    name: Mapped[str] = mapped_column(sa.String(60))
    headline: Mapped[str] = mapped_column(sa.String(80))
    category: Mapped[str] = mapped_column(sa.String(16), index=True)
    bio: Mapped[str] = mapped_column(sa.Text)
    languages: Mapped[list[str]] = mapped_column(ARRAY(sa.String(20)))
    experience_years: Mapped[int]
    # Only operators see these two.
    qualifications: Mapped[str] = mapped_column(sa.Text)
    payout_upi: Mapped[str] = mapped_column(sa.String(100))
    rate_paise: Mapped[int]
    # When the expert is usually free, in their words, e.g. "Mon-Fri 8-10 pm".
    usual_hours: Mapped[str] = mapped_column(sa.String(60), server_default="")
    status: Mapped[str] = mapped_column(sa.String(10), server_default="pending", index=True)
    review_note: Mapped[str] = mapped_column(sa.String(500), server_default="")
    reviewed_at: Mapped[datetime | None]
    available: Mapped[bool] = mapped_column(server_default=sa.false())
    seen_at: Mapped[datetime | None]
    earned_paise: Mapped[int] = mapped_column(sa.BigInteger, server_default="0")
    paid_out_paise: Mapped[int] = mapped_column(sa.BigInteger, server_default="0")
    minutes_total: Mapped[int] = mapped_column(server_default="0")
    payout_requested_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())


class ExpertCall(Base):
    """A client's call with an expert. The rate and fee are copied in, so later changes do not apply."""

    __tablename__ = "expert_calls"
    __table_args__ = (
        sa.CheckConstraint("state IN ('requested', 'active', 'ended', 'declined', 'missed', 'cancelled')",
                           name="expert_call_state"),
        sa.CheckConstraint("client_id <> expert_user_id", name="expert_call_other_person"),
        sa.Index("one_open_call_per_client", "client_id", unique=True,
                 postgresql_where=sa.text("state IN ('requested', 'active')")),
        sa.Index("one_open_call_per_expert", "expert_user_id", unique=True,
                 postgresql_where=sa.text("state IN ('requested', 'active')")),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    expert_id: Mapped[UUID] = mapped_column(sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), index=True)
    expert_user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"))
    client_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    rate_paise: Mapped[int]
    fee_percent: Mapped[int]
    state: Mapped[str] = mapped_column(sa.String(10))
    end_reason: Mapped[str | None] = mapped_column(sa.String(16))
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now(), index=True)
    accepted_at: Mapped[datetime | None]
    ended_at: Mapped[datetime | None]
    client_seen_at: Mapped[datetime | None]
    expert_seen_at: Mapped[datetime | None]
    minutes_charged: Mapped[int] = mapped_column(server_default="0")
    charged_paise: Mapped[int] = mapped_column(sa.BigInteger, server_default="0")
    expert_share_paise: Mapped[int] = mapped_column(sa.BigInteger, server_default="0")
    rating: Mapped[int | None]
    media_closed_at: Mapped[datetime | None]


class ExpertPayout(Base):
    __tablename__ = "expert_payouts"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    expert_id: Mapped[UUID] = mapped_column(sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), index=True)
    amount_paise: Mapped[int] = mapped_column(sa.BigInteger)
    reference: Mapped[str] = mapped_column(sa.String(80))
    created_by: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())


class ExpertReport(Base):
    __tablename__ = "expert_reports"

    call_id: Mapped[UUID] = mapped_column(sa.ForeignKey("expert_calls.id", ondelete="CASCADE"), primary_key=True)
    reporter_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    category: Mapped[str] = mapped_column(sa.String(24))
    state: Mapped[str] = mapped_column(sa.String(12), server_default="open")
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now(), index=True)


class ExpertAlert(Base):
    """A client asked to be emailed the next time this expert goes online. Removed once sent."""

    __tablename__ = "expert_alerts"

    expert_id: Mapped[UUID] = mapped_column(sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=sa.func.now())
