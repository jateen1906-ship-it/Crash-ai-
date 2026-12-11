"""Transactional email through Resend's HTTP API (https://resend.com).

Configured with ``RESEND_API_KEY`` and ``CRASHAI_EMAIL_FROM``. When either is
missing, email is off: callers check :func:`settings.email_enabled` and the
frontend hides features that depend on it.
"""

from __future__ import annotations

import html
import logging

import httpx

from backend.app.core import settings

logger = logging.getLogger("crashai.email")

RESEND_URL = "https://api.resend.com/emails"


async def send_email(to: str, subject: str, text: str, html_body: str) -> bool:
    """Send one email. Returns False (and logs) on failure; never raises."""
    if not settings.email_enabled():
        logger.warning("Email is not configured; skipped sending %r.", subject)
        return False
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                RESEND_URL,
                headers={"Authorization": f"Bearer {settings.resend_api_key()}"},
                json={"from": settings.email_from(), "to": [to], "subject": subject, "text": text, "html": html_body},
            )
        if resp.status_code >= 400:
            logger.error("Email provider rejected %r: HTTP %s %s", subject, resp.status_code, resp.text[:300])
            return False
        return True
    except httpx.HTTPError as exc:
        logger.error("Email delivery failed for %r: %s", subject, exc)
        return False


async def send_password_reset(to: str, link: str, minutes: int) -> bool:
    text = (
        "Someone asked to reset the password for your CrashAI account.\n\n"
        f"Choose a new password here (the link works once, for {minutes} minutes):\n{link}\n\n"
        "If this wasn't you, ignore this email. Your password stays the same."
    )
    safe_link = html.escape(link, quote=True)
    html_body = f"""<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
  <p style="font-size:16px;font-weight:600;margin:0 0 16px">Reset your CrashAI password</p>
  <p style="font-size:14px;line-height:1.6;margin:0 0 20px">Someone asked to reset the password for your CrashAI account. The link below works once, for {minutes} minutes.</p>
  <p style="margin:0 0 24px"><a href="{safe_link}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:999px">Choose a new password</a></p>
  <p style="font-size:12px;line-height:1.6;color:#64748b;margin:0">If this wasn't you, ignore this email. Your password stays the same.</p>
</div>"""
    return await send_email(to, "Reset your CrashAI password", text, html_body)
