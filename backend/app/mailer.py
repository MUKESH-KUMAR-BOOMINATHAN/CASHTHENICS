"""Transactional email over an HTTPS API (Brevo). No SMTP: Render's free tier blocks it."""

import json
import logging
import urllib.error
import urllib.request

from .config import get_settings

log = logging.getLogger("cashthenics")


class MailError(Exception):
    pass


def send_otp(to_email: str, code: str) -> None:
    s = get_settings()
    _send(
        to_email,
        code,
        f"Your Cashthenics code: {code}",
        f"Your Cashthenics verification code is {code}.\n\n"
        f"It expires in {s.otp_minutes} minutes. If you didn't create an account, you can ignore this email.",
    )


def send_reset_code(to_email: str, code: str) -> None:
    s = get_settings()
    _send(
        to_email,
        code,
        f"Reset your Cashthenics password: {code}",
        f"Your Cashthenics password reset code is {code}.\n\n"
        f"It expires in {s.otp_minutes} minutes. Entering it lets you choose a new password and signs you out "
        "on every other device.\n\n"
        "If you didn't ask to reset your password, you can ignore this email. Your password stays the same.",
    )


def _send(to_email: str, code: str, subject: str, text: str) -> None:
    s = get_settings()
    if not s.brevo_api_key:
        if s.env == "prod":
            raise MailError("mail is not configured")
        # Local development only: no provider configured, so show the code in the server log.
        log.warning("DEV ONLY: code for %s is %s (%s)", to_email, code, subject.split(":")[0])
        return
    payload = {
        "sender": {"email": s.mail_from, "name": s.mail_from_name},
        "to": [{"email": to_email}],
        "subject": subject,
        "textContent": text,
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode(),
        headers={"api-key": s.brevo_api_key, "content-type": "application/json", "accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:  # noqa: S310 (fixed https URL)
            if r.status >= 300:
                raise MailError(f"provider status {r.status}")
    except (urllib.error.URLError, TimeoutError) as e:
        log.error("OTP email failed: %s", type(e).__name__)  # never log the address or code
        raise MailError("send failed") from e
