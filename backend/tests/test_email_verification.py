"""First-time login requires a one-time code emailed to the address."""
import pytest

from app import mailer
from app.config import get_settings
from app.models import EmailOtp, User
from tests.conftest import PASSWORD

EMAIL = "new@example.com"
REG = {"email": EMAIL, "password": PASSWORD, "age_confirmed": True, "accept_policy": True}


@pytest.fixture(autouse=True)
def verification_on(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "email_verification", True)
    monkeypatch.setattr(s, "otp_resend_seconds", 0)
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(mailer, "send_otp", lambda to, code: sent.append((to, code)))
    return sent


def test_register_does_not_sign_in_until_code_entered(client, verification_on):
    r = client.post("/api/auth/register", json=REG)
    assert r.status_code == 202
    assert r.json() == {"verification_required": True, "email": EMAIL}
    assert "ct_refresh" not in r.cookies
    assert len(verification_on) == 1


def test_correct_code_signs_in_and_marks_verified(client, verification_on, db):
    client.post("/api/auth/register", json=REG)
    code = verification_on[-1][1]
    r = client.post("/api/auth/verify-email", json={"email": EMAIL, "code": code})
    assert r.status_code == 200 and r.json()["access_token"]
    assert db.query(User).filter_by(email=EMAIL).one().email_verified_at is not None
    # The code is single use.
    assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": code}).status_code == 400


def test_login_before_verification_resends_code_and_gives_no_session(client, verification_on):
    client.post("/api/auth/register", json=REG)
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 202 and "access_token" not in r.json()
    assert len(verification_on) == 2


def test_wrong_password_still_401_and_sends_nothing(client, verification_on):
    client.post("/api/auth/register", json=REG)
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": "wrong-password-1"})
    assert r.status_code == 401
    assert len(verification_on) == 1


def test_wrong_code_rejected_and_locks_after_max_attempts(client, verification_on, monkeypatch):
    monkeypatch.setattr(get_settings(), "login_failures_per_minute", 100)  # isolate per-code lockout
    client.post("/api/auth/register", json=REG)
    good = verification_on[-1][1]
    bad = "000000" if good != "000000" else "111111"
    for _ in range(get_settings().otp_max_attempts):
        assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": bad}).status_code == 400
    # Even the right code no longer works: the user must request a new one.
    assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": good}).status_code == 400
    client.post("/api/auth/resend-code", json={"email": EMAIL})
    fresh = verification_on[-1][1]
    assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": fresh}).status_code == 200


def test_expired_code_rejected(client, verification_on, db):
    from datetime import datetime, timedelta, timezone

    client.post("/api/auth/register", json=REG)
    otp = db.query(EmailOtp).one()
    otp.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    r = client.post("/api/auth/verify-email", json={"email": EMAIL, "code": verification_on[-1][1]})
    assert r.status_code == 400


def test_newer_code_invalidates_older(client, verification_on):
    client.post("/api/auth/register", json=REG)
    first = verification_on[-1][1]
    client.post("/api/auth/resend-code", json={"email": EMAIL})
    second = verification_on[-1][1]
    if first != second:
        assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": first}).status_code == 400
    assert client.post("/api/auth/verify-email", json={"email": EMAIL, "code": second}).status_code == 200


def test_resend_does_not_reveal_whether_email_exists(client, verification_on):
    r = client.post("/api/auth/resend-code", json={"email": "nobody@example.com"})
    assert r.status_code == 202 and r.json() == {"status": "sent_if_account_exists"}
    assert verification_on == []


def test_code_is_stored_hashed(client, verification_on, db):
    client.post("/api/auth/register", json=REG)
    assert db.query(EmailOtp).one().code_hash != verification_on[-1][1]
