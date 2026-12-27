"""Brevo marketing events. Never log addresses or authentication headers."""
from datetime import datetime, timezone
from secrets import compare_digest

from fastapi import APIRouter, Header, HTTPException, Response
from sqlalchemy import select, update

from ..config import get_settings
from ..deps import DB
from ..models import Consent, EmailCampaign, User, utcnow

router = APIRouter()


@router.post("/api/webhooks/brevo", status_code=204)
def unsubscribe(body: dict, db: DB, authorization: str = Header(default="")) -> Response:
    secret = get_settings().brevo_webhook_secret
    if len(secret) < 32 or not compare_digest(authorization.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(401, "Invalid webhook credentials.")
    if body.get("event") not in ("unsubscribe", "unsubscribed"):
        return Response(status_code=204)
    try:
        campaign_id = int(body["camp_id"])
        email = body["email"].strip().lower()
        when = datetime.fromtimestamp(int(body["ts_event"]), timezone.utc)
    except (AttributeError, KeyError, TypeError, ValueError, OSError, OverflowError):
        raise HTTPException(400, "Invalid unsubscribe event.") from None
    campaign = db.scalar(select(EmailCampaign).where(EmailCampaign.campaign_id == campaign_id))
    if campaign:
        user_id = db.scalar(select(User.id).where(User.email == email).with_for_update())
        if user_id is not None:
            db.execute(update(Consent).where(
                Consent.user_id == user_id, Consent.type == "email_updates",
                Consent.revoked_at.is_(None), Consent.granted_at <= when.replace(microsecond=999999)
            ).values(revoked_at=utcnow()))
            db.commit()
    return Response(status_code=204)
