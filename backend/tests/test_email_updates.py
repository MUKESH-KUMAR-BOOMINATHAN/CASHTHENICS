from sqlalchemy import select

from app.models import Consent
from .conftest import PASSWORD, signup


def test_preferences(client, auth, db):
    path = "/api/me/email-updates"
    assert client.get("/api/me", headers=auth).json()["email_updates"] is False
    assert not client.get("/api/me", headers=auth).json()["show_email_invite"]
    db.scalar(select(Consent).where(Consent.type == "privacy_and_terms")).version = "2026-11-v1"
    db.commit()
    assert client.get("/api/me", headers=auth).json()["show_email_invite"]
    assert client.put(path, json={"enabled": True}).status_code == 401
    for bad in [{"enabled": "true"}, {"enabled": True, "user_id": 2}]:
        assert client.put(path, headers=auth, json=bad).status_code == 422
    other = signup(client, "other@example.com")
    for enabled in [True, True, False, False, True]:
        result = client.put(path, headers=auth, json={"enabled": enabled}).json()
        assert result["email_updates"] is enabled
        assert not result["show_email_invite"]
        assert not client.get("/api/me", headers=other).json()["email_updates"]
    history = client.get("/api/privacy/export", headers=auth).json()["consents"]
    records = sorted((c for c in history if c["type"] == "email_updates"), key=lambda c: c["id"])
    assert len(records) == 2
    assert records[0]["revoked_at"] and records[1]["revoked_at"] is None


def test_signup_updates(client):
    payload = dict(email="opt@example.com", password=PASSWORD, age_confirmed=True, accept_policy=True)
    assert client.post("/api/auth/register", json=dict(payload, email_updates=1)).status_code == 422
    token = client.post("/api/auth/register", json=dict(payload, email_updates=True)).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/me", headers=headers).json()["email_updates"]
    summary = client.get("/api/privacy/summary", headers=headers).json()
    assert any(c["type"] == "email_updates" and c["version"] == "v1-signup" for c in summary["consents"])
