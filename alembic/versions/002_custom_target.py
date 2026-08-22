"""Custom target configuration migration

Revision ID: 002_custom_target
Revises: 001_initial_scans
Create Date: 2026-08-23 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "002_custom_target"
down_revision: Union[str, None] = "001_initial_scans"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("scans", sa.Column("target_type", sa.String(length=32), nullable=False, server_default="demo"))
    op.add_column("scans", sa.Column("target_name", sa.String(length=128), nullable=True))
    op.add_column("scans", sa.Column("custom_target_config", sa.JSON(), nullable=True))
    op.create_index(op.f("ix_scans_target_type"), "scans", ["target_type"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_scans_target_type"), table_name="scans")
    op.drop_column("scans", "custom_target_config")
    op.drop_column("scans", "target_name")
    op.drop_column("scans", "target_type")
