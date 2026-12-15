"""Invalidate earlier sessions after account security changes."""

import sqlalchemy as sa
from alembic import op

revision = "0032_token_version"
down_revision = "0031_customer_profile_facts"
branch_labels = None
depends_on = None


def _has_version():
    return any(col["name"] == "token_version" for col in sa.inspect(op.get_bind()).get_columns("users"))


def upgrade():
    if not _has_version():
        op.add_column("users", sa.Column("token_version", sa.Integer(), nullable=False, server_default="1"))


def downgrade():
    if _has_version():
        op.drop_column("users", "token_version")
