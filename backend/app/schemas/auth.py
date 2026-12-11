"""Schemas for authentication, account management, plans and billing."""

import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from backend.app.core.security import MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH

# Pragmatic email check (RFC 5322 is not worth enforcing; deliverability is what matters).
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_email(value: str) -> str:
    cleaned = (value or "").strip().lower()
    if len(cleaned) > 320 or not _EMAIL_RE.match(cleaned):
        raise ValueError("Please enter a valid email address.")
    return cleaned


def _validate_password(value: str) -> str:
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters long.")
    if len(value) > MAX_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at most {MAX_PASSWORD_LENGTH} characters long.")
    if value.strip() != value or not value.strip():
        raise ValueError("Password must not start or end with whitespace.")
    return value


class RegisterRequest(BaseModel):
    email: str = Field(..., description="Account email address")
    password: str = Field(..., description=f"Password ({MIN_PASSWORD_LENGTH}-{MAX_PASSWORD_LENGTH} characters)")
    name: str | None = Field(default=None, max_length=120, description="Display name")

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_password(v)


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=320)
    password: str = Field(..., max_length=MAX_PASSWORD_LENGTH)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return (v or "").strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., max_length=320)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return (v or "").strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=2048)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return _validate_password(v)


class AuthOptionsResponse(BaseModel):
    password_reset: bool


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., max_length=MAX_PASSWORD_LENGTH)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return _validate_password(v)


class DeleteAccountRequest(BaseModel):
    password: str = Field(..., max_length=MAX_PASSWORD_LENGTH)


class UserResponse(BaseModel):
    id: str
    email: str
    name: str | None = None
    plan: str
    subscription_status: str | None = None
    created_at: datetime


class PlanResponse(BaseModel):
    id: str
    name: str
    monthly_scans: int
    allowed_modes: list[str]
    max_active_scans: int
    max_schedules: int = 0
    price_label: str
    features: list[str]


class UsageResponse(BaseModel):
    plan: PlanResponse
    period_start: datetime
    period_end: datetime
    scans_used: int
    scans_remaining: int
    active_scans: int


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: UserResponse


class MeResponse(BaseModel):
    user: UserResponse
    usage: UsageResponse


class BillingConfigResponse(BaseModel):
    enabled: bool
    plans: list[PlanResponse]


class BillingSessionResponse(BaseModel):
    url: str
