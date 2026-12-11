"""Password hashing and access-token utilities.

Passwords are hashed with scrypt (Python stdlib) using a per-password random salt.
Access tokens are short-lived HS256 JWTs that embed the user's ``token_version`` so
that changing a password (or deleting an account) revokes all existing sessions.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt

from backend.app.core import settings

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 32
_JWT_ALGORITHM = "HS256"
_JWT_ISSUER = "crashai"

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


class TokenError(Exception):
    """Raised when an access token is missing, malformed, expired, or forged."""


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64d(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def hash_password(password: str) -> str:
    """Return a self-describing scrypt hash: ``scrypt$n$r$p$salt$hash``."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64e(salt)}${_b64e(digest)}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification of a password against a stored scrypt hash."""
    try:
        scheme, n, r, p, salt_b64, digest_b64 = stored_hash.split("$")
        if scheme != "scrypt":
            return False
        expected = _b64d(digest_b64)
        candidate = hashlib.scrypt(
            password.encode("utf-8"),
            salt=_b64d(salt_b64),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(expected),
        )
        return hmac.compare_digest(candidate, expected)
    except (ValueError, TypeError):
        return False


# A valid hash of a random value, used to equalize timing when an email is unknown.
_DUMMY_HASH = hash_password(secrets.token_urlsafe(16))


def burn_password_check(password: str) -> None:
    """Spend the same CPU time as a real verification (mitigates user enumeration)."""
    verify_password(password, _DUMMY_HASH)


def create_access_token(user_id: str, token_version: int) -> tuple[str, datetime]:
    """Create a signed access token. Returns ``(token, expires_at)``."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=settings.jwt_expiry_hours())
    payload: dict[str, Any] = {
        "sub": user_id,
        "ver": token_version,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "iss": _JWT_ISSUER,
        "typ": "access",
    }
    token = jwt.encode(payload, settings.jwt_secret(), algorithm=_JWT_ALGORITHM)
    return token, expires_at


def decode_access_token(token: str) -> dict[str, Any]:
    """Validate and decode an access token, raising :class:`TokenError` on any problem."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret(),
            algorithms=[_JWT_ALGORITHM],
            issuer=_JWT_ISSUER,
            options={"require": ["sub", "exp", "iat", "ver"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise TokenError("Your session has expired. Please sign in again.") from exc
    except jwt.PyJWTError as exc:
        raise TokenError("Invalid authentication token.") from exc

    if payload.get("typ") != "access":
        raise TokenError("Invalid authentication token.")
    return payload


# ---------------------------------------------------------------------------
# Password reset tokens
# ---------------------------------------------------------------------------
RESET_TOKEN_MINUTES = 30


def _password_fingerprint(password_hash: str) -> str:
    """A short digest of the stored hash. Changing the password changes it, so a reset link works once."""
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def create_password_reset_token(user_id: str, token_version: int, password_hash: str) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": user_id,
        "ver": token_version,
        "pwf": _password_fingerprint(password_hash),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=RESET_TOKEN_MINUTES)).timestamp()),
        "iss": _JWT_ISSUER,
        "typ": "reset",
    }
    return jwt.encode(payload, settings.jwt_secret(), algorithm=_JWT_ALGORITHM)


def decode_password_reset_token(token: str) -> dict[str, Any]:
    """Validate a reset token's signature, expiry and type. Raises :class:`TokenError`."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret(),
            algorithms=[_JWT_ALGORITHM],
            issuer=_JWT_ISSUER,
            options={"require": ["sub", "exp", "iat", "ver", "pwf"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError("This reset link is invalid or has expired.") from exc
    if payload.get("typ") != "reset":
        raise TokenError("This reset link is invalid or has expired.")
    return payload


def reset_token_matches(payload: dict[str, Any], token_version: int, password_hash: str) -> bool:
    return payload.get("ver") == token_version and hmac.compare_digest(
        str(payload.get("pwf", "")), _password_fingerprint(password_hash)
    )
