from tests.conftest import PASSWORD, make_client, signup


def test_register_login_refresh_logout(client):
    headers = signup(client, "Ravi@Example.com")
    me = client.get("/api/me", headers=headers).json()
    assert me["email"] == "ravi@example.com"  # stored lowercase
    assert "password" not in str(me).lower()

    old_cookie = client.cookies.get("ct_refresh")
    r = client.post("/api/auth/refresh")
    assert r.status_code == 200
    new_cookie = client.cookies.get("ct_refresh")
    assert new_cookie and new_cookie != old_cookie

    # The rotated-out refresh token no longer works.
    with make_client() as other:
        other.cookies.set("ct_refresh", old_cookie, path="/api/auth")
        assert other.post("/api/auth/refresh").status_code == 401

    assert client.post("/api/auth/logout").status_code == 204
    with make_client() as other:
        other.cookies.set("ct_refresh", new_cookie, path="/api/auth")
        assert other.post("/api/auth/refresh").status_code == 401


def test_duplicate_email_is_friendly(client):
    signup(client, "a@example.com")
    r = client.post(
        "/api/auth/register",
        json={"email": "A@example.com", "password": PASSWORD, "age_confirmed": True, "accept_policy": True},
    )
    assert r.status_code == 409
    assert "already exists" in r.json()["detail"]


def test_register_requires_age_and_policy(client):
    base = {"email": "b@example.com", "password": PASSWORD}
    assert client.post("/api/auth/register", json={**base, "age_confirmed": False, "accept_policy": True}).status_code == 422
    assert client.post("/api/auth/register", json={**base, "age_confirmed": True, "accept_policy": False}).status_code == 422


def test_short_password_rejected(client):
    r = client.post(
        "/api/auth/register",
        json={"email": "c@example.com", "password": "short", "age_confirmed": True, "accept_policy": True},
    )
    assert r.status_code == 422


def test_login_errors_do_not_reveal_accounts(client):
    signup(client, "d@example.com")
    wrong_pw = client.post("/api/auth/login", json={"email": "d@example.com", "password": "nope-nope"})
    no_user = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "nope-nope"})
    assert wrong_pw.status_code == no_user.status_code == 401
    assert wrong_pw.json() == no_user.json()


def test_failed_logins_are_rate_limited(client):
    signup(client, "e@example.com")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "e@example.com", "password": "bad-password"})
    r = client.post("/api/auth/login", json={"email": "e@example.com", "password": PASSWORD})
    assert r.status_code == 429


def test_protected_routes_need_token(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/dashboard", headers={"Authorization": "Bearer garbage"}).status_code == 401
