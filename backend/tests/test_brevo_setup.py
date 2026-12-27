import pytest

from app.brevo_setup import FOLDER, URL, configure
from app.campaign import CampaignError


def test_setup_repeat_and_secret_handling(capsys):
    folders, hooks = [], []
    secret = "x" * 40

    def provider(path, body=None):
        if path.startswith("contacts/folders?"):
            return {"folders": folders, "count": len(folders)}
        if path == "contacts/folders":
            assert body == {"name": FOLDER}
            folders.append(dict(body, id=9))
            return {"id": 9}
        if path == "webhooks?type=marketing":
            return {"webhooks": hooks}
        assert path == "webhooks" and body["url"] == URL
        assert body["events"] == ["unsubscribed"] and not body["batched"]
        hooks.append(body)
        return {"id": 3}

    configure(secret, provider)
    configure(secret, provider)
    with pytest.raises(CampaignError):
        configure("y" * 40, provider)
    assert len(folders) == len(hooks) == 1
    assert secret not in capsys.readouterr().out
