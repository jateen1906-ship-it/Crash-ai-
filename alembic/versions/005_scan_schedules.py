"""Weekly auto-scans: scan_schedules table and scans.schedule_id

Revision ID: 005_scan_schedules
Revises: 004_scan_soft_delete
Create Date: 2026-12-12 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "005_scan_schedules"
down_revision: Union[str, None] = "004_scan_soft_delete"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "scan_schedules",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.String(64), nullable=False),
        sa.Column("agent_id", sa.String(64), nullable=False),
        sa.Column("target_type", sa.String(32), nullable=False, server_default="demo"),
        sa.Column("target_name", sa.String(128), nullable=True),
        sa.Column("custom_target_config", sa.JSON(), nullable=True),
        sa.Column("scan_mode", sa.String(32), nullable=False),
        sa.Column("categories", sa.JSON(), nullable=True),
        sa.Column("interval_days", sa.Integer(), nullable=False, server_default="7"),
        sa.Column("notify", sa.String(16), nullable=False, server_default="changes"),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("next_run_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_scan_id", sa.String(64), nullable=True),
        sa.Column("last_score", sa.Float(), nullable=True),
        sa.Column("last_status", sa.String(32), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_scan_schedules_user_id", "scan_schedules", ["user_id"])
    op.create_index("ix_scan_schedules_next_run_at", "scan_schedules", ["next_run_at"])
    with op.batch_alter_table("scans") as batch_op:
        batch_op.add_column(sa.Column("schedule_id", sa.String(64), nullable=True))
        batch_op.create_index("ix_scans_schedule_id", ["schedule_id"])


def downgrade() -> None:
    with op.batch_alter_table("scans") as batch_op:
        batch_op.drop_index("ix_scans_schedule_id")
        batch_op.drop_column("schedule_id")
    op.drop_index("ix_scan_schedules_next_run_at", table_name="scan_schedules")
    op.drop_index("ix_scan_schedules_user_id", table_name="scan_schedules")
    op.drop_table("scan_schedules")
