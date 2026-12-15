import logging
import runpy
from pathlib import Path

import jwt
import pytest
from backend.models.use_case import Customer, User
from backend.services.customers_service import build_customer_response
from backend.services.user_service import UserService
from fastapi import APIRouter
from fastapi.testclient import TestClient

from backend import auth, monitoring, rate_limit


def bearer(name):
    return {"Authorization": "Bearer " + auth.create_access_token({"sub": name})}


@pytest.mark.parametrize("state", ["missing", "inactive", "legacy", "reset", "reactivated"])
def test_invalid_session(client, db_session, state, caplog):
    user = db_session.query(User).filter_by(username="admin").one()
    headers = bearer("gone" if state == "missing" else "admin")
    if state == "legacy":
        headers["Authorization"] = "Bearer " + jwt.encode({"sub": "admin"}, auth.SECRET_KEY, algorithm=auth.ALGORITHM)
    elif state == "reset":
        UserService.reset_password(db_session, user.id, "Changed123!")
    elif state in ("inactive", "reactivated"):
        UserService.set_active(db_session, user.id, -1, False)
        if state == "reactivated":
            UserService.set_active(db_session, user.id, -1, True)
    assert client.get("/api/auth/me/", headers=headers).status_code == 401
    assert client.post("/api/auth/me/password/", headers=headers,
                       json={"old_password": "old", "new_password": "Changed123!"}).status_code == 401
    assert "rejected" in caplog.text


@pytest.mark.parametrize("field", ["approved", "is_active"])
def test_denied_login(client, db_session, monkeypatch, field, caplog):
    monkeypatch.setattr(auth, "_login_attempts", {})
    monkeypatch.setattr(auth, "LOGIN_MAX_ATTEMPTS", 2)
    monkeypatch.setattr(auth, "verify_password", lambda *args: True)
    setattr(db_session.query(User).filter_by(username="admin").one(), field, 0)
    db_session.commit()
    for code in (403, 403, 429, 429):
        assert client.post("/api/auth/login/", json={"username": "admin", "password": "test"}).status_code == code
    assert caplog.text.count("lockout") == 1
    assert "attempts=2" in caplog.text


def test_ownership(db_session):
    customer = Customer(name="Example", ownership_status="pending")
    db_session.add(customer)
    db_session.commit()
    assert build_customer_response(customer, []).ownership_status == "pending"


@pytest.fixture
def cors_app(monkeypatch):
    monkeypatch.setenv("SAIL_CORS_ORIGINS", "https://example.test")
    monkeypatch.setenv("SAIL_AUTH_ENABLED", "1")
    monkeypatch.setattr(auth, "AUTH_ENABLED", True)
    app = runpy.run_path(str(Path(auth.__file__).with_name("main.py")))["app"]
    with TestClient(app, headers={"Origin": "https://example.test"}) as client:
        yield client


def check_headers(response):
    assert response.headers["access-control-allow-origin"] == "https://example.test"
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize("role", ["auditor", "sales_admin"])
def test_cookie_block(cors_app, db_session, caplog, role):
    db_session.add(User(username="observer", sales_role=role, is_active=1))
    db_session.commit()
    cors_app.cookies.set(auth.COOKIE_NAME, auth.create_access_token({"sub": "observer"}))
    before = monitoring._request_metrics["error_count"]
    with caplog.at_level(logging.INFO):
        response = cors_app.post("/api/bulk/example")
    assert response.status_code == 403
    check_headers(response)
    assert monitoring._request_metrics["error_count"] == before + 1
    assert f"role={role}" in caplog.text


def test_template_budget(cors_app, monkeypatch):
    monkeypatch.setitem(rate_limit.ENDPOINT_RATE_LIMITS, "/api/bulk/", (1, 60))

    router = APIRouter()

    @router.get("/example/{item}")
    def example(item: int):
        return item

    cors_app.app.include_router(router, prefix="/api/bulk")
    path = "/api/bulk/example/"
    assert cors_app.options(path + "1", headers={"Access-Control-Request-Method": "GET"}).status_code == 200
    assert not rate_limit.rate_limiter.requests
    assert cors_app.get(path + "1").status_code == 200
    assert ("testclient", "/api/bulk/example/{item}") in rate_limit.rate_limiter.requests
    before = monitoring._request_metrics["error_count"]
    response = cors_app.get(path + "2")
    assert response.status_code == 429
    assert monitoring._request_metrics["error_count"] == before + 1
    check_headers(response)


def test_revoked_handshake(client, db_session):
    token = auth.create_access_token({"sub": "admin"})
    UserService.reset_password(db_session, db_session.query(User).one().id, "Changed123!")
    with client.websocket_connect("/api/notifications/ws/notifications") as ws:
        ws.send_json({"auth": token})
        ws.send_text("ping")
        assert ws.receive().get("code") == 4401


def test_database_error_preserves_audit_identity(monkeypatch, caplog):
    from sqlalchemy.exc import OperationalError
    from starlette.requests import Request

    def unavailable(*args):
        raise OperationalError("sensitive query", {}, Exception())

    monkeypatch.setattr(auth, "create_engine", unavailable)
    request = Request({"type": "http", "headers": [(b"authorization", bearer("sample")["Authorization"].encode())]})
    assert auth.get_user_from_request(request) == {"username": "sample"}
    assert "Database lookup failed" in caplog.text
    assert "sensitive query" not in caplog.text


def test_literal_and_template_overrides_share_one_bucket(monkeypatch):
    template = "/api/scoring/history/{item}/approve/"
    literal = "/api/scoring/history/1/approve/"
    limits = rate_limit.ENDPOINT_RATE_LIMITS
    monkeypatch.setitem(limits, "/api/scoring/", (5, 60))
    limiter = rate_limit.RateLimiter()
    assert limiter.get_limit(template, literal) == (template, 5, 60)
    monkeypatch.setitem(limits, template, (3, 60))
    assert limiter.get_limit(template, literal) == (template, 3, 60)
    monkeypatch.setitem(limits, literal, (1, 60))
    assert limiter.get_limit(template, literal) == (template, 1, 60)
    assert limiter.is_allowed("client", template, literal=literal)
    assert not limiter.is_allowed("client", template, literal=literal)
    assert limiter.get_remaining("client", template) == 2
