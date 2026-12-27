"""Explicit operator setup for a Render service with a private Brevo key."""
from .campaign import CampaignError, brevo
from .config import get_settings

FOLDER = "Cashthenics updates"
URL = "https://cashthenics.onrender.com/api/webhooks/brevo"


def folder_id(call):
    offset = 0
    while True:
        page = call(f"contacts/folders?limit=10&offset={offset}")
        folders = page.get("folders", [])
        for folder in folders:
            if folder["name"] == FOLDER:
                return int(folder["id"])
        offset += len(folders)
        if offset >= page["count"]:
            return int(call("contacts/folders", {"name": FOLDER})["id"])
        if not folders:
            raise CampaignError("Incomplete folder list.")


def configure(secret, call=brevo):
    if len(secret) < 32:
        raise CampaignError("Missing webhook credentials.")
    folder = folder_id(call)
    print(f"Brevo setup folder={folder}", flush=True)
    hooks = call("webhooks?type=marketing").get("webhooks", [])
    matches = [hook for hook in hooks if hook["url"] == URL]
    if not matches:
        call("webhooks", {"url": URL, "type": "marketing", "events": ["unsubscribed"],
                          "description": FOLDER, "batched": False,
                          "auth": {"type": "bearer", "token": secret}})
        hooks = call("webhooks?type=marketing")["webhooks"]
        matches = [hook for hook in hooks if hook["url"] == URL]
    if len(matches) != 1:
        raise CampaignError("Expected one matching webhook.")
    hook = matches[0]
    if hook.get("batched") or not {"unsubscribed", "unsubscribe"}.intersection(hook["events"]):
        raise CampaignError("Check unsubscribe event configuration.")
    auth = hook.get("auth") or {}
    if auth.get("type") != "bearer" or auth.get("token") != secret:
        raise CampaignError("Webhook credentials could not be verified.")
    print("Brevo setup verified unsubscribe webhook", flush=True)


def setup():
    try:
        configure(get_settings().brevo_webhook_secret)
    except CampaignError as exc:
        print(f"Brevo setup stopped: {exc}", flush=True)
    except Exception as exc:
        # Keep the service available and never log provider payloads.
        print(f"Brevo setup stopped: {type(exc).__name__}", flush=True)
