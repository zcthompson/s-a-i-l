"""Bootstrap admin password source (SAIL_ADMIN_BOOTSTRAP_PASSWORD)."""

import backend.seed as seed_mod
import pytest
from backend.models.use_case import User

ENV = "SAIL_ADMIN_BOOTSTRAP_PASSWORD"
STRONG = "Bootstrap-Pass-2026"


@pytest.fixture()
def fresh_db(db_session):
    """The shared fixture pre-seeds an admin; bootstrap needs an empty user table."""
    db_session.query(User).delete()
    db_session.commit()
    return db_session


@pytest.fixture()
def hashed(monkeypatch):
    """The suite stubs bcrypt; record what the bootstrap asked to hash."""
    seen = []
    monkeypatch.setattr(seed_mod, "hash_password", lambda pw: seen.append(pw) or f"hashed:{len(seen)}")
    return seen


def _admin(db):
    return db.query(User).filter(User.username == seed_mod.GLOBAL_ADMIN_USERNAME).one()


def test_env_password_is_used(fresh_db, hashed, monkeypatch, capsys):
    monkeypatch.setenv(ENV, STRONG)
    seed_mod._bootstrap_admin(fresh_db)
    assert hashed == [STRONG]
    assert _admin(fresh_db).hashed_password == "hashed:1"
    out = capsys.readouterr().out
    assert ENV in out and "WARNING" not in out and STRONG not in out


def test_weak_env_password_raises_and_creates_nothing(fresh_db, monkeypatch):
    monkeypatch.setenv(ENV, "short")
    with pytest.raises(seed_mod.BootstrapPasswordError, match=ENV):
        seed_mod._bootstrap_admin(fresh_db)
    assert fresh_db.query(User).count() == 0


def test_unset_refuses_and_creates_nothing(fresh_db, hashed, monkeypatch, capsys):
    monkeypatch.delenv(ENV, raising=False)
    with pytest.raises(seed_mod.BootstrapPasswordError, match=ENV):
        seed_mod._bootstrap_admin(fresh_db)
    assert hashed == []
    assert fresh_db.query(User).count() == 0
    assert capsys.readouterr().out == ""


def test_existing_users_untouched(fresh_db, monkeypatch, capsys):
    fresh_db.add(User(username="someone", email="someone@example.test", hashed_password="x"))
    fresh_db.commit()
    monkeypatch.setenv(ENV, "short")  # would raise if evaluated
    seed_mod._bootstrap_admin(fresh_db)
    assert fresh_db.query(User).count() == 1
    assert capsys.readouterr().out == ""
