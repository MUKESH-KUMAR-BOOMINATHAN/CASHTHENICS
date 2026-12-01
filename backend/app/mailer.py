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
    if not s.brevo_api_key:
        if s.env == "prod":
            raise MailError("mail is not configured")
        # Local development only: no provider configured, so show the code in the server log.
        log.warning("DEV ONLY: verification code for %s is %s", to_email, code)
        return
    payload = {
        "sender": {"email": s.mail_from, "name": s.mail_from_name},
        "to": [{"email": to_email}],
        "subject": f"Your Cashthenics code: {code}",
        "textContent": (
            f"Your Cashthenics verification code is {code}.\n\n"
            f"It expires in {s.otp_minutes} minutes. If you didn't create an account, you can ignore this email."
        ),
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
