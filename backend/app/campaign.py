"""Operator CLI. Never schedule a send from the web process."""
import argparse
import json
import sys
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError

from .config import get_settings
from .db import SessionLocal
from .models import Consent, EmailCampaign, User, utcnow

SLUG = "cashthenics-new-year-2027"
SUBJECT = "Your 2027 resolution can be as small as a ₹20 chai ☕"


class CampaignError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # Never forward api-key to another host.


def brevo(path, payload=None):
    request = Request("https://api.brevo.com/v3/" + path,
                      data=None if payload is None else json.dumps(payload).encode(),
                      headers={"api-key": get_settings().brevo_api_key, "Content-Type": "application/json",
                               "Accept": "application/json"})
    try:
        with build_opener(NoRedirect).open(request, timeout=15) as response:
            return json.loads(response.read() or b"{}")
    except HTTPError as exc:
        if exc.code == 404 and path.startswith("contacts/") and path.count("/") == 1 and payload is None:
            return None
        raise CampaignError(f"Brevo returned HTTP {exc.code}. Check the provider dashboard.") from None
    except (OSError, HTTPException, ValueError):
        raise CampaignError("Brevo connection or response error. Check provider status.") from None


def audience(db):
    return set(db.scalars(select(User.email).join(Consent).where(
        User.email_verified_at.is_not(None), Consent.type == "email_updates",
        Consent.revoked_at.is_(None), Consent.version.in_(["v1-app", "v1-signup"])
    )))


def prepare(db, call, settings):
    row = db.get(EmailCampaign, SLUG)
    if not row:
        row = EmailCampaign(slug=SLUG)
        db.add(row)
        db.flush()
    if row.attempted_at:
        raise CampaignError("Dispatch already attempted. Check Brevo.")
    if not row.list_id:
        row.list_id = call("contacts/lists", {"name": SLUG, "folderId": settings.brevo_folder_id})["id"]
    if not row.campaign_id:
        row.campaign_id = call("emailCampaigns", {
            "name": SLUG, "sender": {"name": settings.mail_from_name, "email": settings.mail_from},
            "subject": SUBJECT, "recipients": {"listIds": [row.list_id]},
            "htmlContent": Path(__file__).with_name("new_year.html").read_text(encoding="utf-8"),
        })["id"]
    db.commit()
    return row


def members(call, path):
    result = {}
    offset = 0
    while True:
        page = call(f"{path}?limit=500&offset={offset}")
        for contact in page["contacts"]:
            result[contact["email"].lower()] = contact
        offset += len(page["contacts"])
        if len(result) != offset or offset > page["count"] or (offset < page["count"] and not page["contacts"]):
            raise CampaignError("Inconsistent Brevo list. Retry after updates settle.")
        if offset == page["count"]:
            return result


def allowed(contact):
    # Conservatively exclude any prior list unsubscribe. Never reset a provider suppression.
    return contact.get("emailBlacklisted") is False and not contact.get("listUnsubscribed")


def sync(db, call, row):
    path = f"contacts/lists/{row.list_id}/contacts"
    current = members(call, path)
    eligible = audience(db)
    target = set()
    for email in sorted(eligible):
        contact = current.get(email) or call("contacts/" + quote(email, safe=""))
        if contact is not None and (not allowed(contact) or contact["email"].lower() != email):
            continue
        if email not in current:
            call("contacts", {"email": email, "listIds": [row.list_id], "updateEnabled": True})
        target.add(email)
    for email in current.keys() - target:
        call(path + "/remove", {"emails": [email]})
    actual = members(call, path)
    if actual.keys() != target or not all(map(allowed, actual.values())) or not target <= audience(db):
        raise CampaignError("Audience changed. Run sync again before sending.")
    print(f"Eligible: {len(eligible)}. Ready: {len(target)}. Excluded by provider checks: {len(eligible - target)}.")
    return target


def run(db, action, confirm=None, call=brevo):
    if action == "preview":
        print(SUBJECT)
        print(f"Verified opt-ins before provider checks: {len(audience(db))}")
        return
    settings = get_settings()
    if not (settings.brevo_api_key and settings.mail_from and settings.brevo_folder_id > 0
            and len(settings.brevo_webhook_secret) >= 32):
        raise CampaignError("Missing Brevo settings. See docs/EMAIL_UPDATES.md.")
    if action == "draft":
        row = prepare(db, call, settings)
        print(f"Brevo campaign {row.campaign_id}, dedicated list {row.list_id}. No send requested.")
        return
    # Serialize list writers until the send claim is durable.
    row = db.scalar(select(EmailCampaign).where(EmailCampaign.slug == SLUG).with_for_update())
    if not row or not row.campaign_id or not row.list_id or row.attempted_at:
        raise CampaignError("No available draft or dispatch already attempted.")
    if action == "send" and confirm != row.campaign_id:
        raise CampaignError("Confirm the exact draft ID with --confirm ID.")
    path = f"emailCampaigns/{row.campaign_id}"
    def check_draft():
        draft = call(path)
        recipients = draft["recipients"]
        if (draft["status"] != "draft" or draft["name"] != SLUG or recipients.get("lists") != [row.list_id]
                or recipients.get("segments") or draft.get("scheduledAt")):
            raise CampaignError("Unexpected campaign status or recipients. Inspect Brevo.")

    check_draft()
    target = sync(db, call, row)
    if action != "send":
        return
    if not target:
        raise CampaignError("No eligible recipients.")
    check_draft()
    if not target <= audience(db):
        raise CampaignError("Consent changed. Sync again.")
    claimed = db.execute(update(EmailCampaign).where(
        EmailCampaign.slug == SLUG, EmailCampaign.attempted_at.is_(None)
    ).values(attempted_at=utcnow()))
    if claimed.rowcount != 1:
        raise CampaignError("Another process claimed this campaign.")
    db.commit()  # Never retry an ambiguous send, even after a crash or timeout.
    call(path + "/sendNow", {})
    row.accepted_at = utcnow()
    db.commit()
    print("Brevo accepted the send request. Check delivery in Brevo.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=SUBJECT)
    parser.add_argument("action", choices=["preview", "draft", "sync", "send"], nargs="?", default="preview")
    parser.add_argument("--confirm", type=int)
    args = parser.parse_args()
    try:
        with SessionLocal() as session:
            run(session, args.action, args.confirm)
    except CampaignError as error:
        sys.exit(str(error))
    except (SQLAlchemyError, KeyError, TypeError, ValueError, AttributeError, OSError):
        sys.exit("Check migrations, configuration and Brevo status before retrying.")
