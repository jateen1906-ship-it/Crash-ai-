"""Application-level symmetric credential encryption for custom target secrets."""

import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken

_fernet_instance: Fernet | None = None
_fernet_key_source: str | None = None


def _get_fernet() -> Fernet:
    """Initialize or retrieve the Fernet cipher based on environment configuration.

    In production, ``CRASHAI_CREDENTIAL_ENCRYPTION_KEY`` is mandatory: falling back to
    a key that is public in the source code would make encryption at rest meaningless.
    """
    global _fernet_instance, _fernet_key_source
    raw_key = os.environ.get("CRASHAI_CREDENTIAL_ENCRYPTION_KEY", "").strip()

    # Rebuild the cipher if the configured key changed (e.g. in tests).
    if _fernet_instance is not None and _fernet_key_source == raw_key:
        return _fernet_instance

    if raw_key:
        fernet: Fernet | None = None
        # Accept a ready-made 32-byte urlsafe base64 Fernet key as-is.
        try:
            decoded = base64.urlsafe_b64decode(raw_key.encode("utf-8"))
            if len(decoded) == 32:
                fernet = Fernet(raw_key.encode("utf-8"))
        except Exception:
            fernet = None
        if fernet is None:
            # Derive a deterministic 32-byte key from an arbitrary passphrase.
            digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
            fernet = Fernet(base64.urlsafe_b64encode(digest))
    else:
        if os.environ.get("CRASHAI_ENV", "development").strip().lower() == "production":
            raise RuntimeError(
                "CRASHAI_CREDENTIAL_ENCRYPTION_KEY must be set when CRASHAI_ENV=production."
            )
        # Development-only fallback key.
        dev_salt = b"crashai-default-credential-encryption-key-salt-v1"
        fernet = Fernet(base64.urlsafe_b64encode(hashlib.sha256(dev_salt).digest()))

    _fernet_instance = fernet
    _fernet_key_source = raw_key
    return fernet


def encrypt_secret(plaintext: str | None) -> str | None:
    """Encrypt a secret string at rest using Fernet symmetric encryption.

    Returns a urlsafe base64-encoded token string, or the input unchanged if it is empty.
    """
    if not plaintext:
        return plaintext

    fernet = _get_fernet()
    return fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str | None) -> str | None:
    """Decrypt an encrypted secret string immediately before outbound usage.

    Raises:
        ValueError: If decryption fails due to invalid key or corrupted token.
    """
    if not ciphertext:
        return ciphertext

    fernet = _get_fernet()
    try:
        return fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError(
            "Failed to decrypt the stored target credential. The encryption key may have changed; "
            "please start a new scan with your credentials."
        ) from exc
