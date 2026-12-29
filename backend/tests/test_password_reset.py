"""Password reset with an emailed 6-digit code (spec R1)."""
from datetime import datetime, timedelta, timezone

import pytest

from app import mailer
from app.config import get_settings
from app.models import EmailOtp, User
from tests.conftest import PASSWORD, make_client

EMAIL = "reset@example.com"
NEW_PASSWORD = "brand-new-pass-77"
REG = {"email": EMAIL, "password": PASSWORD, "age_confirmed": True, "accept_policy": True}


@pytest.fixture(autouse=True)
def mail(monkeypatch):
    """Collect emails instead of sending them. Returns {"reset": [(to, code)], "verify": [...]}."""
    monkeypatch.setattr(get_settings(), "otp_resend_seconds", 0)
    sent: dict[str, list[tuple[str, str]]] = {"reset": [], "verify": []}
    monkeypatch.setattr(mailer, "send_reset_code", lambda to, code: sent["reset"].append((to, code)))
    monkeypatch.setattr(mailer, "send_otp", lambda to, code: sent["verify"].append((to, code)))
    return sent


def _other(code: str) -> str:
    return "000000" if code != "000000" else "111111"


def _reset(client, code, password=NEW_PASSWORD, email=EMAIL):
    return client.post("/api/auth/reset-password", json={"email": email, "code": code, "password": password})


def test_unknown_email_gets_the_same_answer_and_no_email(client, mail):
    r = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert r.status_code == 202 and r.json() == {"status": "sent_if_account_exists"}
    assert mail["reset"] == []


def test_known_email_gets_the_same_answer_and_a_code(client, mail):
    client.post("/api/auth/register", json=REG)
    r = client.post("/api/auth/forgot-password", json={"email": "  Reset@Example.com "})
    assert r.status_code == 202 and r.json() == {"status": "sent_if_account_exists"}
    assert len(mail["reset"]) == 1
    to, code = mail["reset"][0]
    assert to == EMAIL and len(code) == 6 and code.isdigit()


def test_correct_code_sets_new_password_and_signs_in(client, mail):
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    r = _reset(client, mail["reset"][-1][1])
    assert r.status_code == 200 and r.json()["access_token"]
    assert "ct_refresh" in r.cookies
    assert client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD}).status_code == 401
    assert client.post("/api/auth/login", json={"email": EMAIL, "password": NEW_PASSWORD}).status_code == 200


def test_code_works_only_once(client, mail):
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    code = mail["reset"][-1][1]
    assert _reset(client, code).status_code == 200
    assert _reset(client, code, password="another-pass-88").status_code == 400


def test_wrong_code_rejected_and_locks_after_max_attempts(client, mail, monkeypatch):
    monkeypatch.setattr(get_settings(), "login_failures_per_minute", 100)  # isolate the per-code lockout
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    good = mail["reset"][-1][1]
    for _ in range(get_settings().otp_max_attempts):
        assert _reset(client, _other(good)).status_code == 400
    # Even the right code no longer works; a new one must be requested.
    assert _reset(client, good).status_code == 400
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    assert _reset(client, mail["reset"][-1][1]).status_code == 200


def test_expired_code_rejected(client, mail, db):
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    otp = db.query(EmailOtp).filter_by(purpose="reset").one()
    otp.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    assert _reset(client, mail["reset"][-1][1]).status_code == 400
    # The old password still works: nothing changed.
    assert client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD}).status_code == 200


def test_unknown_email_cannot_reset(client):
    assert _reset(client, "123456", email="nobody@example.com").status_code == 400


def test_reset_signs_out_every_other_device(client, mail):
    """A phone that was signed in before the reset can't refresh its session afterwards."""
    with make_client() as phone:
        r = phone.post("/api/auth/register", json=REG)
        assert phone.post("/api/auth/refresh").status_code == 200  # the phone's session works
        client.post("/api/auth/forgot-password", json={"email": EMAIL})
        assert _reset(client, mail["reset"][-1][1]).status_code == 200
        assert phone.post("/api/auth/refresh").status_code == 401
    # The device that did the reset stays signed in.
    assert client.post("/api/auth/refresh").status_code == 200


def test_short_new_password_rejected_and_code_kept(client, mail):
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    code = mail["reset"][-1][1]
    assert _reset(client, code, password="short").status_code == 422
    assert _reset(client, code).status_code == 200  # a validation error doesn't use up the code


def test_codes_only_work_for_their_own_purpose(client, mail, monkeypatch):
    monkeypatch.setattr(get_settings(), "email_verification", True)
    client.post("/api/auth/register", json=REG)  # sends a sign-up code
    verify_code = mail["verify"][-1][1]
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    reset_code = mail["reset"][-1][1]
    # A sign-up code can't reset a password, and a reset code can't confirm sign-up.
    if verify_code != reset_code:
        assert _reset(client, verify_code).status_code == 400
        assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": reset_code}).status_code == 400
    # Requesting a reset didn't cancel the sign-up code.
    assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": verify_code}).status_code == 200


def test_reset_confirms_an_unverified_email(client, mail, monkeypatch, db):
    monkeypatch.setattr(get_settings(), "email_verification", True)
    client.post("/api/auth/register", json=REG)
    client.post("/api/auth/forgot-password", json={"email": EMAIL})
    assert _reset(client, mail["reset"][-1][1]).status_code == 200
    assert db.query(User).filter_by(email=EMAIL).one().email_verified_at is not None
    # Signing in now goes straight in, with no extra verification code.
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": NEW_PASSWORD})
    assert r.status_code == 200 and r.json()["access_token"]


def test_reset_requests_are_rate_limited(client):
    limit = get_settings().login_failures_per_minute
    for _ in range(limit):
        assert client.post("/api/auth/forgot-password", json={"email": EMAIL}).status_code == 202
    assert client.post("/api/auth/forgot-password", json={"email": EMAIL}).status_code == 429
