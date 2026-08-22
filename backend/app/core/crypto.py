"""Application-level symmetric credential encryption for custom target secrets."""

import base64
import hashlib
import os
from cryptography.fernet import Fernet, InvalidToken

_fernet_instance: Fernet | None = None


def _get_fernet() -> Fernet:
    """Initialize or retrieve singleton Fernet cipher based on environment configuration."""
    global _fernet_instance
    if _fernet_instance is None:
        raw_key = os.environ.get("CRASHAI_CREDENTIAL_ENCRYPTION_KEY", "").strip()
        if raw_key:
            # Check if already a valid 32-byte urlsafe base64 key
            try:
                decoded = base64.urlsafe_b64decode(raw_key.encode("utf-8"))
                if len(decoded) == 32:
                    _fernet_instance = Fernet(raw_key.encode("utf-8"))
                    return _fernet_instance
            except Exception:
                pass
            
            # Derive deterministic 32-byte key from string passphrase
            digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
            b64_key = base64.urlsafe_b64encode(digest)
            _fernet_instance = Fernet(b64_key)
        else:
            # Fallback deterministic development key
            dev_salt = b"crashai-default-credential-encryption-key-salt-v1"
            digest = hashlib.sha256(dev_salt).digest()
            b64_key = base64.urlsafe_b64encode(digest)
            _fernet_instance = Fernet(b64_key)

    return _fernet_instance


def encrypt_secret(plaintext: str | None) -> str | None:
    """Encrypt a secret string at rest using Fernet symmetric encryption.
    
    Args:
        plaintext: The sensitive token or API key to encrypt.
        
    Returns:
        Urlsafe base64-encoded encrypted token string, or None if input was None/empty.
    """
    if not plaintext:
        return plaintext

    fernet = _get_fernet()
    encrypted_bytes = fernet.encrypt(plaintext.encode("utf-8"))
    return encrypted_bytes.decode("utf-8")


def decrypt_secret(ciphertext: str | None) -> str | None:
    """Decrypt an encrypted secret string immediately before outbound usage.
    
    Args:
        ciphertext: The encrypted string to decrypt.
        
    Returns:
        Original plaintext secret string, or None if input was None/empty.
        
    Raises:
        ValueError: If decryption fails due to invalid key or corrupted token.
    """
    if not ciphertext:
        return ciphertext

    fernet = _get_fernet()
    try:
        decrypted_bytes = fernet.decrypt(ciphertext.encode("utf-8"))
        return decrypted_bytes.decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Failed to decrypt target credential. Key mismatch or corrupted data.") from exc
