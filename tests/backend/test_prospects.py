"""Prospect creation (UX-56): any active account except auditor/ps_admin
may create customers — a non-admin creator's customer enters the existing
admin ownership-review queue (``ownership_status = needs_review``) with
the creator as its provisional owner; an admin confirms or reassigns it
there. Admins create directly; auditors, ps_admin, and inactive accounts
are refused."""

import json

import pytest
from backend.auth import create_access_token
from backend.models.account_membership import AccountMembership
from backend.models.collaboration import AuditLog
from backend.models.customer_alias import CustomerAlias
from backend.models.use_case import Customer, CustomerUser, User


def headers(username="admin"):
    return {"Authorization": f"Bearer {create_access_token({'sub': username})}"}


def _user(db, username, sales_role, active=1, role="user"):
    user = User(username=username, role=role, sales_role=sales_role, is_admin=0,
                approved=1, is_active=active, auth_provider="local")
    db.add(user)
    db.commit()
    return user


@pytest.fixture()
def people(db_session):
    return {
        "manager": _user(db_session, "synthetic_manager", "sales_manager"),
        "rep": _user(db_session, "synthetic_rep", "rep"),
        "isr": _user(db_session, "synthetic_isr", "inside_sales"),
        "ops": _user(db_session, "synthetic_ops", "sales_ops"),
        "sales_admin": _user(db_session, "synthetic_sales_admin", "sales_admin"),
        "member": _user(db_session, "synthetic_member", None),
        "auditor": _user(db_session, "synthetic_auditor", "auditor"),
        "ps_admin": _user(db_session, "synthetic_ps_admin", None, role="ps_admin"),
        "former": _user(db_session, "synthetic_former_manager", "sales_manager", active=0),
    }


def _audits(db, action):
    return db.query(AuditLog).filter(AuditLog.action == action).all()


def test_manager_prospect_enters_review_queue_with_manager_as_owner(client, db_session, people):
    manager = people["manager"]
    r = client.post("/api/customers/", json={"name": "Synthetic Prospect Co"}, headers=headers(manager.username))
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    assert r.json()["ownership_status"] == "needs_review"
    db_session.expire_all()
    customer = db_session.get(Customer, cid)
    assert customer.ownership_status == "needs_review"
    assert db_session.query(CustomerUser).filter_by(customer_id=cid, user_id=manager.id, role="owner").count() == 1
    assert db_session.query(AccountMembership).filter_by(
        customer_id=cid, user_id=manager.id, role="primary_owner").count() == 1
    audit, = _audits(db_session, "account.prospect_create")
    assert audit.customer_id == cid and json.loads(audit.details)["provisional_owner"] == manager.username
    # The manager can open the new account.
    detail = client.get("/api/customers/Synthetic%20Prospect%20Co/", headers=headers(manager.username))
    assert detail.status_code == 200
    assert detail.json()["ownership_status"] == "needs_review"
    rows = client.get("/api/customers/", headers=headers(manager.username)).json()
    assert next(row for row in rows if row["id"] == cid)["ownership_status"] == "needs_review"

    queue = client.get("/api/admin/ownership-review/", headers=headers()).json()["items"]
    assert [i for i in queue if i["customer_id"] == cid] == [{
        "customer_id": cid, "name": "Synthetic Prospect Co", "current_owner": manager.username,
        "current_owner_user_id": manager.id, "placeholder": True,
    }]
    # An admin assigns the prospect to a rep through the existing review flow.
    r = client.post(f"/api/admin/ownership-review/{cid}/", json={"user_id": people["rep"].id}, headers=headers())
    assert r.status_code == 200, r.text
    db_session.expire_all()
    assert db_session.get(Customer, cid).ownership_status is None
    assert db_session.query(AccountMembership).filter_by(customer_id=cid, role="primary_owner").one().user_id == people["rep"].id


@pytest.mark.parametrize("username", [
    "synthetic_member", "synthetic_rep", "synthetic_isr",
    "synthetic_ops", "synthetic_sales_admin", "synthetic_manager",
])
def test_every_active_creating_role_enters_the_review_queue(client, db_session, people, username):
    """UX-56: members, reps, and the sales roles all create reviewable
    prospects — the sales-manager flow generalizes to every active
    account (except auditor/ps_admin, tested separately)."""
    creator = db_session.query(User).filter(User.username == username).one()
    name = f"Prospect by {username}"
    r = client.post("/api/customers/", json={"name": name}, headers=headers(username))
    assert r.status_code == 201, r.text
    cid = r.json()["id"]
    db_session.expire_all()
    customer = db_session.get(Customer, cid)
    assert customer.ownership_status == "needs_review"
    assert db_session.query(CustomerUser).filter_by(
        customer_id=cid, user_id=creator.id, role="owner").count() == 1
    assert db_session.query(AccountMembership).filter_by(
        customer_id=cid, user_id=creator.id, role="primary_owner").count() == 1
    audit, = _audits(db_session, "account.prospect_create")
    assert audit.customer_id == cid
    assert json.loads(audit.details)["provisional_owner"] == username
    # The creator can open the new account, and it sits in the admin queue.
    quoted = name.replace(" ", "%20")
    assert client.get(f"/api/customers/{quoted}/", headers=headers(username)).status_code == 200
    queue = client.get("/api/admin/ownership-review/", headers=headers()).json()["items"]
    assert [i for i in queue if i["customer_id"] == cid] == [{
        "customer_id": cid, "name": name, "current_owner": username,
        "current_owner_user_id": creator.id, "placeholder": True,
    }]


@pytest.mark.parametrize("username", ["synthetic_auditor", "synthetic_ps_admin"])
def test_auditor_and_ps_admin_cannot_create(client, db_session, people, username):
    name = f"Synthetic {username} attempt"
    r = client.post("/api/customers/", json={"name": name}, headers=headers(username))
    assert r.status_code == 403, r.text
    assert db_session.query(Customer).filter(Customer.name == name).count() == 0
    assert _audits(db_session, "account.prospect_create") == []


def test_former_manager_cannot_create(client, db_session, people):
    """An inactive account is refused even though its last effective role
    could create — the creator re-read keys on is_active."""
    name = "Synthetic former attempt"
    r = client.post("/api/customers/", json={"name": name}, headers=headers(people["former"].username))
    assert r.status_code in (401, 403), r.text
    assert db_session.query(Customer).filter(Customer.name == name).count() == 0
    assert _audits(db_session, "account.prospect_create") == []


@pytest.mark.parametrize("name", ["ACME Corp", "acme   corp", "Acme Corporation"])
def test_prospect_duplicates_by_name_or_alias_are_refused(client, db_session, people, name):
    acme = Customer(name="ACME Corp")
    db_session.add(acme)
    db_session.flush()
    db_session.add(CustomerAlias(customer_id=acme.id, alias="Acme Corporation", alias_norm="acme corporation",
                                 created_by="admin"))
    db_session.commit()
    before = db_session.query(Customer).count()
    r = client.post("/api/customers/", json={"name": name}, headers=headers(people["manager"].username))
    assert r.status_code == 400, r.text
    assert db_session.query(Customer).count() == before


def test_admin_creation_is_unchanged(client, db_session, people):
    r = client.post("/api/customers/", json={"name": "Synthetic Admin Co"}, headers=headers())
    assert r.status_code == 201, r.text
    db_session.expire_all()
    assert db_session.get(Customer, r.json()["id"]).ownership_status is None
    assert _audits(db_session, "account.prospect_create") == []