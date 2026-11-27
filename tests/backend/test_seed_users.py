"""Demo seed users + customer ownership junctions (UX-10).

``seed_users_and_junctions`` must run on the default (non --reset) seed path
and stay idempotent: a re-run creates no duplicate users or junctions.
"""

import sys
from unittest.mock import MagicMock

import backend.seed as seed_mod
from backend.models.use_case import Customer, CustomerUser, User
from backend.seed import seed_users_and_junctions

DEMO_CUSTOMERS = [
    "Acme Manufacturing",
    "GlobalBank Financial Services",
    "TechCorp Solutions",
    "HealthFirst Medical Group",
    "RetailMax",
]


def _mk_demo_customers(db_session):
    for name in DEMO_CUSTOMERS:
        db_session.add(Customer(name=name, description="seed test customer"))
    db_session.commit()


def test_seed_users_creates_users_and_junctions_idempotently(db_session):
    _mk_demo_customers(db_session)
    users_before = db_session.query(User).count()

    created = seed_users_and_junctions(db_session, {})

    users_after = db_session.query(User).count()
    junctions = db_session.query(CustomerUser).count()
    assert created > 0
    assert users_after > 1
    assert users_after - users_before >= 30
    assert junctions > 0
    seeded = db_session.query(User).filter(User.username == "acme_ops_admin").one()
    assert seeded.approved == 1 and seeded.is_active == 1
    assert seeded.hashed_password

    # Second run: nothing new.
    assert seed_users_and_junctions(db_session, {}) == 0
    assert db_session.query(User).count() == users_after
    assert db_session.query(CustomerUser).count() == junctions


def _run_main(monkeypatch, argv):
    fake_db = MagicMock()
    fake_db.query.return_value.count.return_value = 0
    fake_db.query.return_value.filter.return_value.count.return_value = 0
    users_seed = MagicMock(return_value=0)
    monkeypatch.setattr(seed_mod, "get_session", lambda: fake_db)
    monkeypatch.setattr(seed_mod, "_bootstrap_admin", lambda db: None)
    monkeypatch.setattr(seed_mod, "seed_database", lambda db, reset=False: 0)
    monkeypatch.setattr(seed_mod, "seed_customer_intelligence", lambda db, reset=False: {})
    monkeypatch.setattr(seed_mod, "seed_users_and_junctions", users_seed)
    monkeypatch.setattr(sys, "argv", ["backend.seed", *argv])
    seed_mod.main()
    return users_seed, fake_db


def test_main_default_path_seeds_users(monkeypatch, capsys):
    users_seed, fake_db = _run_main(monkeypatch, [])
    users_seed.assert_called_once_with(fake_db, {})
    assert "user/junction records for multi-tenant demo" in capsys.readouterr().out


def test_main_reset_path_still_seeds_users(monkeypatch):
    users_seed, fake_db = _run_main(monkeypatch, ["--reset"])
    users_seed.assert_called_once_with(fake_db, {})
