"""Authentication and account management routes."""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.exc import IntegrityError

from backend.app.core import settings
from backend.app.core.rate_limit import login_limiter, password_reset_limiter, register_limiter
from backend.app.core.security import (
    RESET_TOKEN_MINUTES,
    TokenError,
    burn_password_check,
    create_access_token,
    create_password_reset_token,
    decode_password_reset_token,
    hash_password,
    reset_token_matches,
    verify_password,
)
from backend.app.db.models import UserRecord
from backend.app.db.repository import UserRepository
from backend.app.dependencies import client_ip, enforce_rate_limit, get_current_user
from backend.app.schemas.auth import (
    AuthOptionsResponse,
    AuthResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MeResponse,
    RegisterRequest,
    ResetPasswordRequest,
    UpdateProfileRequest,
)
from backend.app.services import billing, email
from backend.app.services.accounts import compute_usage, user_to_response

logger = logging.getLogger("crashai.routes.auth")

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _issue_token(user: UserRecord) -> AuthResponse:
    token, expires_at = create_access_token(user.id, user.token_version)
    return AuthResponse(access_token=token, expires_at=expires_at, user=user_to_response(user))


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account",
)
async def register(payload: RegisterRequest, request: Request) -> AuthResponse:
    enforce_rate_limit(register_limiter, f"register:{client_ip(request)}", "Too many sign-up attempts.")

    if await UserRepository.get_by_email(payload.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "EMAIL_TAKEN", "message": "An account with this email already exists. Please sign in."},
        )

    try:
        user = await UserRepository.create_user(
            email=payload.email,
            password_hash=hash_password(payload.password),
            name=payload.name,
        )
    except IntegrityError as exc:
        # Lost a race with a concurrent registration for the same email.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "EMAIL_TAKEN", "message": "An account with this email already exists. Please sign in."},
        ) from exc

    logger.info("New account registered: %s", user.id)
    return _issue_token(user)


@router.post("/login", response_model=AuthResponse, summary="Sign in")
async def login(payload: LoginRequest, request: Request) -> AuthResponse:
    enforce_rate_limit(login_limiter, f"login-ip:{client_ip(request)}", "Too many sign-in attempts.")
    enforce_rate_limit(login_limiter, f"login-email:{payload.email}", "Too many sign-in attempts for this account.")

    user = await UserRepository.get_by_email(payload.email)
    if user is None:
        burn_password_check(payload.password)
        valid = False
    else:
        valid = verify_password(payload.password, user.password_hash)

    if not valid or user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Incorrect email or password."},
        )

    user = await UserRepository.update_user(user.id, last_login_at=datetime.now(timezone.utc)) or user
    return _issue_token(user)


@router.get("/options", response_model=AuthOptionsResponse, summary="Which account features are available")
async def auth_options() -> AuthOptionsResponse:
    return AuthOptionsResponse(password_reset=settings.email_enabled())


_INVALID_RESET = {"code": "INVALID_RESET_TOKEN", "message": "This reset link is invalid or has expired. Ask for a new one."}


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED, summary="Email a password reset link")
async def forgot_password(payload: ForgotPasswordRequest, request: Request) -> dict[str, str]:
    enforce_rate_limit(password_reset_limiter, f"reset-ip:{client_ip(request)}", "Too many reset requests. Try again later.")
    enforce_rate_limit(password_reset_limiter, f"reset-email:{payload.email}", "Too many reset requests. Try again later.")

    # Same answer whether or not the account exists, so this can't be used to find accounts.
    accepted = {"message": "If an account exists for that email, a reset link is on its way."}
    if not settings.email_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "EMAIL_UNAVAILABLE", "message": "Password reset by email isn't available yet. Please contact support."},
        )

    user = await UserRepository.get_by_email(payload.email)
    if user is None or not user.is_active:
        return accepted

    token = create_password_reset_token(user.id, user.token_version, user.password_hash)
    link = f"{settings.frontend_url()}/reset-password?token={token}"
    if not await email.send_password_reset(user.email, link, RESET_TOKEN_MINUTES):
        logger.error("Password reset email for account %s could not be sent.", user.id)
    return accepted


@router.post("/reset-password", response_model=AuthResponse, summary="Set a new password from a reset link")
async def reset_password(payload: ResetPasswordRequest, request: Request) -> AuthResponse:
    enforce_rate_limit(password_reset_limiter, f"reset-use:{client_ip(request)}", "Too many attempts. Try again later.")
    try:
        claims = decode_password_reset_token(payload.token)
    except TokenError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=_INVALID_RESET) from exc

    user = await UserRepository.get_by_id(str(claims["sub"]))
    if user is None or not user.is_active or not reset_token_matches(claims, user.token_version, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=_INVALID_RESET)

    await UserRepository.update_user(user.id, password_hash=hash_password(payload.new_password))
    # Signs out every other session, and makes this link (and any older one) stop working.
    refreshed = await UserRepository.bump_token_version(user.id) or user
    logger.info("Password reset completed for account %s", user.id)
    return _issue_token(refreshed)


@router.get("/me", response_model=MeResponse, summary="Current account, plan and usage")
async def me(user: UserRecord = Depends(get_current_user)) -> MeResponse:
    return MeResponse(user=user_to_response(user), usage=await compute_usage(user))


@router.patch("/me", response_model=MeResponse, summary="Update profile")
async def update_me(payload: UpdateProfileRequest, user: UserRecord = Depends(get_current_user)) -> MeResponse:
    updated = await UserRepository.update_user(user.id, name=(payload.name or "").strip() or None) or user
    return MeResponse(user=user_to_response(updated), usage=await compute_usage(updated))


@router.post("/change-password", response_model=AuthResponse, summary="Change password (signs out other sessions)")
async def change_password(payload: ChangePasswordRequest, user: UserRecord = Depends(get_current_user)) -> AuthResponse:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_PASSWORD", "message": "Your current password is incorrect."},
        )
    await UserRepository.update_user(user.id, password_hash=hash_password(payload.new_password))
    refreshed = await UserRepository.bump_token_version(user.id) or user
    return _issue_token(refreshed)


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT, summary="Sign out of all sessions")
async def logout_all(user: UserRecord = Depends(get_current_user)) -> Response:
    await UserRepository.bump_token_version(user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT, summary="Delete account and all scan data")
async def delete_me(payload: DeleteAccountRequest, user: UserRecord = Depends(get_current_user)) -> Response:
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_PASSWORD", "message": "Your password is incorrect."},
        )

    if user.stripe_subscription_id and user.subscription_status in billing.ACTIVE_SUBSCRIPTION_STATUSES:
        await billing.cancel_subscription_now(user.stripe_subscription_id)

    await UserRepository.delete_user_and_data(user.id)
    logger.info("Account deleted: %s", user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
