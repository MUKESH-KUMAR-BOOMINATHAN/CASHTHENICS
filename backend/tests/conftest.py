import os
import tempfile
from pathlib import Path

# Must be set before the app (and its engine) is imported.
_TMP = Path(tempfile.mkdtemp(prefix="cashthenics-test-"))
os.environ["CT_DATABASE_URL"] = f"sqlite:///{(_TMP / 'test.db').as_posix()}"
os.environ["CT_ENV"] = "test"
os.environ["CT_FRONTEND_DIST"] = str(_TMP / "no-dist")
# Environment variables beat backend/.env, so a developer's local production settings
# (e.g. secure cookies for a tunnel) never leak into the tests.
os.environ["CT_COOKIE_SECURE"] = "false"
os.environ["CT_JWT_SECRET"] = "test-only-secret-not-used-anywhere-else-0123456789"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import login_limiter  # noqa: E402

PASSWORD = "correct-horse-42"


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    login_limiter.reset()
    yield


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


def make_client() -> TestClient:
    return TestClient(app)


def signup(client: TestClient, email: str, **profile) -> dict:
    r = client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "age_confirmed": True, "accept_policy": True},
    )
    assert r.status_code == 201, r.text
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    body = {
        "display_name": "Test",
        "monthly_salary": "30000",
        "salary_day": 1,
        "rent": "8000",
        "mess_cost": "3000",
        "other_fixed": "1000",
        "savings_target": "3000",
        "timezone": "Asia/Kolkata",
    }
    body.update(profile)
    r = client.put("/api/me/profile", json=body, headers=headers)
    assert r.status_code == 200, r.text
    return headers


@pytest.fixture
def client():
    with make_client() as c:
        yield c


@pytest.fixture
def auth(client):
    return signup(client, "asha@example.com")
