"""Let experts say when they are usually online."""

from alembic import op
import sqlalchemy as sa


revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("expert_profiles", sa.Column("usual_hours", sa.String(60), server_default="", nullable=False))


def downgrade():
    op.drop_column("expert_profiles", "usual_hours")
