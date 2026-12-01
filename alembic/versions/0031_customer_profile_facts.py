"""Add nullable customer profile facts populated by deep ingest.

Additive: existing rows stay unknown (NULL). Revenue is BIGINT because annual
revenue in dollars routinely exceeds a 32-bit integer. Guarded by an inspector
check so a re-run is a no-op.
"""
import sqlalchemy as sa
from alembic import op

revision = "0031_customer_profile_facts"
down_revision = "0030_renormalize_customer_aliases"
branch_labels = None
depends_on = None

_COLUMNS = (
    ("headcount", sa.Integer()),
    ("annual_revenue_usd", sa.BigInteger()),
    ("revenue_band", sa.String(100)),
    ("industry", sa.String(255)),
    ("hq_location", sa.String(255)),
    ("provenance", sa.JSON()),
)


def _existing():
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("customers"):
        return None
    return {column["name"] for column in inspector.get_columns("customers")}


def upgrade():
    existing = _existing()
    if existing is None:
        return
    for name, type_ in _COLUMNS:
        if name not in existing:
            op.add_column("customers", sa.Column(name, type_, nullable=True))


def downgrade():
    existing = _existing()
    if existing is None:
        return
    # Native DROP COLUMN keeps the table's AUTOINCREMENT and constraints intact.
    for name, _ in reversed(_COLUMNS):
        if name in existing:
            op.drop_column("customers", name)
