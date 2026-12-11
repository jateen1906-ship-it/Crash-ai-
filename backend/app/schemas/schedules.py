"""Request and response models for weekly auto-scans."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from backend.app.schemas.test_runs import CrashTestRequest

Notify = Literal["changes", "always"]


class ScheduleCreateRequest(BaseModel):
    scan: CrashTestRequest = Field(..., description="The same body you would send to start a scan")
    notify: Notify = Field(default="changes", description="'changes': email only when it gets worse; 'always': every run")


class ScheduleFromScanRequest(BaseModel):
    notify: Notify = "changes"


class ScheduleUpdateRequest(BaseModel):
    enabled: bool | None = None
    notify: Notify | None = None


class ScheduleResponse(BaseModel):
    id: str
    agent_id: str
    target_type: str
    target_name: str | None = None
    endpoint: str | None = None
    scan_mode: str
    interval_days: int
    notify: str
    enabled: bool
    next_run_at: datetime
    last_run_at: datetime | None = None
    last_scan_id: str | None = None
    last_score: float | None = None
    last_status: str | None = None
    created_at: datetime


class ScheduleListResponse(BaseModel):
    schedules: list[ScheduleResponse]
    limit: int = Field(..., description="How many auto-scans the user's plan allows")


class RunDueResponse(BaseModel):
    queued: int
