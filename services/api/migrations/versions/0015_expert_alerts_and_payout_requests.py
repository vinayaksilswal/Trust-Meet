"""Let clients ask to hear when an expert is online, and let experts ask to be paid."""

from alembic import op
import sqlalchemy as sa


revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("expert_profiles", sa.Column("payout_requested_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "expert_alerts",
        sa.Column("expert_id", sa.Uuid(), sa.ForeignKey("expert_profiles.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade():
    op.drop_table("expert_alerts")
    op.drop_column("expert_profiles", "payout_requested_at")
