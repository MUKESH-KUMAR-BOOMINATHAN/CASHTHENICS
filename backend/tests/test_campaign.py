from urllib.parse import unquote

import pytest
from sqlalchemy import select

from app.campaign import CampaignError, SLUG, run
from app.config import get_settings
from app.models import Consent, EmailCampaign, User, utcnow


class Provider:
    def __init__(self):
        self.contacts = {}
        self.blocked = {}
        self.sends = 0
        self.timeout = False
        self.recipients = {"lists": [7]}
        self.drafts = 0

    def __call__(self, path, body=None):
        if path == "contacts/lists":
            assert body["folderId"] == 1
            return {"id": 7}
        if path == "emailCampaigns":
            assert body["recipients"] == {"listIds": [7]}
            assert "{{ unsubscribe }}" in body["htmlContent"] and "scheduledAt" not in body
            self.drafts += 1
            return {"id": 42}
        if path == "emailCampaigns/42":
            return {"status": "draft", "name": SLUG, "recipients": self.recipients}
        if path == "emailCampaigns/42/sendNow":
            self.sends += 1
            if self.timeout:
                raise CampaignError("timeout")
            return {}
        if path.startswith("contacts/lists/7/contacts?"):
            return {"count": len(self.contacts), "contacts": list(self.contacts.values())}
        if path == "contacts/lists/7/contacts/remove":
            del self.contacts[body["emails"][0]]
            return {}
        if path == "contacts":
            email = body["email"]
            assert body == {"email": email, "listIds": [7], "updateEnabled": True}
            self.contacts[email] = {"email": email, "emailBlacklisted": False}
            return {}
        assert path.startswith("contacts/") and body is None
        return self.blocked.get(unquote(path[9:]))


@pytest.fixture
def provider(db, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "brevo_api_key", "test")
    monkeypatch.setattr(settings, "mail_from", "test@example.com")
    monkeypatch.setattr(settings, "brevo_folder_id", 1)
    monkeypatch.setattr(settings, "brevo_webhook_secret", "x" * 40)
    api = Provider()
    run(db, "draft", call=api)
    return api


def add(db, name, verified=True, opted=True):
    user = User(email=name + "@example.com", password_hash="test", email_verified_at=utcnow() if verified else None)
    db.add(user)
    db.flush()
    if opted:
        db.add(Consent(user_id=user.id, type="email_updates", version="v1-app"))
    db.commit()
    return user


def test_sync_and_send(db, provider, capsys):
    run(db, "draft", call=provider)
    assert provider.drafts == 1
    add(db, "unverified", verified=False)
    add(db, "no", opted=False)
    for name, reason in [("blocked", {"emailBlacklisted": True}),
                         ("removed", {"emailBlacklisted": False, "listUnsubscribed": [4]})]:
        user = add(db, name)
        provider.blocked[user.email] = {"email": user.email, **reason}
    keep = add(db, "keep+test")
    gone = add(db, "deleted")
    off = add(db, "off")
    run(db, "preview", call=lambda *args: pytest.fail("preview contacted Brevo"))
    run(db, "sync", call=provider)
    assert set(provider.contacts) == {keep.email, gone.email, off.email}
    db.delete(gone)
    db.scalar(select(Consent).where(Consent.user_id == off.id)).revoked_at = utcnow()
    db.commit()
    assert not provider.sends
    with pytest.raises(CampaignError):
        run(db, "send", 41, provider)
    run(db, "send", 42, provider)
    assert set(provider.contacts) == {keep.email}
    assert db.get(EmailCampaign, SLUG).accepted_at
    with pytest.raises(CampaignError):
        run(db, "send", 42, provider)
    assert provider.sends == 1
    assert "@example.com" not in capsys.readouterr().out


def test_fail_closed(db, provider):
    with pytest.raises(CampaignError, match="No eligible"):
        run(db, "send", 42, provider)
    add(db, "yes")
    provider.recipients["segments"] = [2]
    with pytest.raises(CampaignError, match="Unexpected"):
        run(db, "send", 42, provider)
    assert not provider.sends
    provider.recipients.pop("segments")
    provider.timeout = True
    with pytest.raises(CampaignError, match="timeout"):
        run(db, "send", 42, provider)
    db.rollback()
    with pytest.raises(CampaignError, match="already attempted"):
        run(db, "send", 42, provider)
    assert provider.sends == 1


def test_unsubscribe(client, db, provider):
    user = add(db, "listener")
    url = "/api/webhooks/brevo"
    body = dict(event="unsubscribe", email=user.email.upper(), ts_event=int(utcnow().timestamp()), camp_id=42)
    headers = {"Authorization": "Bearer " + "x" * 40}
    assert client.post(url, json=body).status_code == 401
    for change in [{"camp_id": 9}, {"ts_event": 1}, {"event": "click"}]:
        assert client.post(url, json={**body, **change}, headers=headers).status_code == 204
    assert db.scalar(select(Consent.revoked_at)) is None
    for _ in range(2):
        assert client.post(url, json=body, headers=headers).status_code == 204
    assert db.scalar(select(Consent.revoked_at)) is not None
