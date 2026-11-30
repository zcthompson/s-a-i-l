"""Cookie-based session tests (H-2 rework).

Covers: login sets an httpOnly, SameSite=Strict, path-scoped session cookie;
/api/auth/me/ authenticates via the cookie alone (no Authorization header);
logout clears the cookie; the WebSocket handshake accepts the cookie when
no bearer token is sent.
"""

import backend.auth as _auth_mod

from backend.auth import COOKIE_NAME

# The conftest environment replaces hash_password with the constant fake hash,
# so real bcrypt verification never succeeds in tests (established pattern in
# test_auth.py / test_user_management.py).
_FAKE_HASH = "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ0123456"


def _mock_verify(plain_password, hashed_password):
    return hashed_password == _FAKE_HASH


_auth_mod.verify_password = _mock_verify

STRONG_PASSWORD = "any-pass"  # the seeded admin's password in the test env


def _set_cookie_headers(response) -> list[str]:
    """All Set-Cookie headers for the response (httpx gives a list)."""
    try:
        headers = response.headers.get_list("set-cookie")
    except AttributeError:  # older httpx
        raw = response.headers.get("set-cookie", "")
        headers = [raw] if raw else []
    return headers


def _extract_cookie(response) -> tuple[str, dict]:
    """Parse the sail_session Set-Cookie header from a response."""
    for header in _set_cookie_headers(response):
        if header.lower().startswith(f"{COOKIE_NAME}="):
            pairs = header.split(";")
            value = pairs[0].split("=", 1)[1].strip()
            attrs = {}
            for attr in pairs[1:]:
                if "=" in attr:
                    k, _, v = attr.partition("=")
                    attrs[k.strip().lower()] = v.strip()
                else:
                    attrs[attr.strip().lower()] = ""
            return value, attrs
    raise AssertionError(f"session cookie not present in Set-Cookie: {_set_cookie_headers(response)!r}")


def test_login_sets_http_only_session_cookie(client, db_session):
    r = client.post("/api/auth/login/", json={"username": "admin", "password": STRONG_PASSWORD})
    assert r.status_code == 200
    assert "token" in r.json()  # API clients keep the body token

    value, attrs = _extract_cookie(r)
    assert value
    assert attrs.get("httponly") is not None or "httponly" in attrs
    assert attrs.get("samesite", "").lower() == "strict"
    assert attrs.get("path", "").lower() == "/"
    # secure flag is off in the local dev topology (SAIL_COOKIE_SECURE unset)
    assert attrs.get("secure") in ("", None)


def test_me_works_with_cookie_only(client, db_session):
    r = client.post("/api/auth/login/", json={"username": "admin", "password": STRONG_PASSWORD})
    assert r.status_code == 200
    value, _ = _extract_cookie(r)

    r2 = client.get(
        "/api/auth/me/",
        headers={"Cookie": f"{COOKIE_NAME}={value}"},
    )
    assert r2.status_code == 200
    assert r2.json()["username"] == "admin"


def test_logout_clears_cookie(client, db_session):
    r = client.post("/api/auth/logout/")
    assert r.status_code == 204
    set_cookie = r.headers.get("set-cookie", "")
    assert COOKIE_NAME in set_cookie
    # Cleared cookie: max-age 0 or already-expired Expires.
    value_part = set_cookie.split(";", 1)[0]
    assert "max-age=0" in set_cookie or "expires=" in set_cookie
    assert "sail_session=\"" in value_part or "sail_session=;" in set_cookie or "sail_session=\"\"" in set_cookie or value_part.endswith("=")


def test_ws_accepts_cookie_without_bearer(client, db_session):
    r = client.post("/api/auth/login/", json={"username": "admin", "password": STRONG_PASSWORD})
    assert r.status_code == 200
    value, _ = _extract_cookie(r)

    with client.websocket_connect(
        "/api/notifications/ws/notifications",
        headers={"Cookie": f"{COOKIE_NAME}={value}"},
    ) as ws:
        ws.send_text('{"auth": null}')
        ws.send_text("ping")
        assert ws.receive_text() == "pong"


def test_me_rejects_invalid_cookie(client, db_session):
    r = client.get("/api/auth/me/", headers={"Cookie": f"{COOKIE_NAME}=not-a-real-jwt"})
    assert r.status_code == 401
