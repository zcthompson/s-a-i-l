"""Deep-ingest endpoint and service tests (synthetic data; the LLM is mocked)."""
# Fixtures are shared with tests/backend, whose conftest is not an ancestor.
# ruff: noqa: F401, F811

import copy
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import httpx
import pytest

# First: this module configures the test database before backend is imported.
from tests.backend.conftest import (  # isort: skip
    _mock_docling_by_default,
    _reset_rate_limiter,
    _route_runtime_engines_to_test_engine,
    client,
    db_session,
)
from backend.models.customer_contact import CustomerContact
from backend.models.customer_knowledge import CustomerKnowledge, CustomerKnowledgeItem
from backend.models.customer_technology import CustomerTechnology
from backend.models.sales_access import SalesReporting
from backend.models.use_case import Customer, CustomerUser
from backend.services import deep_ingest_service as service

from tests.backend.common import _admin_headers, _headers, _mk_user

ROOT = Path(__file__).resolve().parents[1]
URL = "/api/customers/{}/deep-ingest"

EVIDENCE = {
    "contacts": [{"name": "Robin Example", "title": "CIO", "email": "robin@example.test",
                  "buying_role": "Economic buyer", "corroborated": True}],
    "technologies": [{"name": "Example DB", "version": "12"}],
    "profile_facts": {"headcount": "1,200 employees", "annual_revenue": "$2.5 million revenue"},
    "notes": "The company operates hospitals. It is evaluating Example Cloud.",
    "source_ref": "synthetic-report-1",
}


def item(provenance="explicit", evidence="", **extra):
    return {"score": 8, "rank": "high", "provenance": provenance,
            "confidence": 0.9, "evidence": evidence, **extra}


def contact(**extra):
    return item(**{"evidence": "Robin Example", "display_name": "Robin Example", "title": "CIO",
                   "email": "robin@example.test", "phone": None, "department": None, **extra})


def tech(name="Example DB", **extra):
    return item(**{"evidence": name, "name": name, "vendor": None, "category": "data_platform",
                   "version_edition": None, "deployment_model": None, "quantity": None, **extra})


def fact(field="headcount", value=1200, evidence="headcount: 1,200 employees", **extra):
    return item(**{"field": field, "value": value, "evidence": evidence, **extra})


def answer(contacts=(), technologies=(), facts=()):
    return {"contacts": list(contacts), "technologies": list(technologies),
            "profile_facts": list(facts)}


@pytest.fixture()
def llm(monkeypatch):
    state = {"reply": answer(), "calls": []}
    monkeypatch.setattr(service, "effective_inference_settings", lambda db: {
        "ai_endpoint": "http://mock-llm.invalid/v1", "api_key": "test-key",
        "ai_model": "mock-model", "enabled": True})

    async def complete(self, system_prompt, user_prompt, max_tokens=700, timeout=60.0):
        state["calls"].append(user_prompt)
        # A queue overrides the default reply; the last value is sticky.
        queue = state.get("reply_queue")
        if isinstance(queue, list) and queue:
            reply = queue.pop(0) if len(queue) > 1 else queue[0]
        else:
            reply = state["reply"]
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, str) else json.dumps(reply)

    monkeypatch.setattr(service.AIClient, "complete", complete)
    return state


@pytest.fixture()
def customer(db_session):
    row = Customer(id=1, name="Synthetic Customer")
    db_session.add(row)
    db_session.commit()
    return row


@pytest.fixture()
def post(client, db_session, customer, llm):
    def send(reply=None, evidence=EVIDENCE, headers=None, customer_id=1):
        if reply is not None:
            llm["reply"] = reply
        result = client.post(URL.format(customer_id), json=evidence,
                             headers=headers or _admin_headers(db_session))
        db_session.expire_all()
        return result
    return send


def outcome(response, index=0):
    assert response.status_code == 200, response.text
    return response.json()["items"][index]


# ── authorization ────────────────────────────────────────────────────────

def test_requires_authentication(client, customer, llm):
    assert client.post(URL.format(1), json=EVIDENCE).status_code == 401
    assert llm["calls"] == []


def test_missing_customer_is_404(post):
    assert post(customer_id=999).status_code == 404


@pytest.mark.parametrize("role", [None, "rep", "inside_sales", "sales_ops", "auditor", "sales_admin"])
def test_other_roles_are_refused(post, db_session, llm, role):
    user = _mk_user(db_session, "seller", role)
    db_session.add(CustomerUser(customer_id=1, user_id=user.id, role="owner"))
    db_session.commit()
    assert post(headers=_headers("seller")).status_code == 403
    assert llm["calls"] == []


def test_manager_is_limited_to_team_scope(post, db_session):
    manager, rep = _mk_user(db_session, "boss", "sales_manager"), _mk_user(db_session, "rep", "rep")
    db_session.commit()
    assert post(headers=_headers("boss")).status_code == 404
    db_session.add_all([SalesReporting(manager_user_id=manager.id, rep_user_id=rep.id),
                        CustomerUser(customer_id=1, user_id=rep.id, role="owner")])
    db_session.commit()
    assert post(headers=_headers("boss")).status_code == 200


# ── input and LLM failures write nothing ────────────────────────────────

@pytest.mark.parametrize("body", [
    {}, {"notes": "   "}, {"notes": "x", "unknown": 1}, {"notes": "x" * 60_001},
    {"contacts": [{"name": "Robin Example", "corroborated": "yes"}]},
])
def test_invalid_input_is_422(post, llm, body):
    assert post(evidence=body).status_code == 422
    assert llm["calls"] == []


@pytest.mark.parametrize("reply,status", [
    ("not json", 502),
    ({"contacts": []}, 502),
    (answer([contact(score=11)]), 502),
    (answer([contact(score=True)]), 502),
    (answer([contact(rank="urgent")]), 502),
    (answer([contact(provenance="certain")]), 502),
    (answer([contact(confidence=1.5)]), 502),
    (answer([contact(invented="x")]), 502),
    (answer(facts=[fact(value="1200")]), 502),
    (httpx.ConnectError("secret-host"), 503),
    (ValueError("empty"), 503),
])
def test_llm_failure_writes_nothing(post, db_session, reply, status):
    response = post(reply)
    assert response.status_code == status
    assert "secret-host" not in response.text
    assert db_session.query(CustomerKnowledge).count() == 0
    assert db_session.query(CustomerContact).count() == 0


@pytest.mark.parametrize("change", [{"api_key": ""}, {"ai_endpoint": ""}, {"enabled": False}])
def test_unconfigured_inference_is_503(post, monkeypatch, llm, change):
    settings = {"ai_endpoint": "http://mock.invalid", "api_key": "k", "enabled": True, **change}
    monkeypatch.setattr(service, "effective_inference_settings", lambda db: settings)
    response = post()
    assert response.status_code == 503
    # UX-53: the error must name the fix location (the Deep Ingest banner
    # renders it; a fresh install otherwise has no path out).
    assert "Application Settings" in response.text
    assert "AI service" in response.text
    assert llm["calls"] == []


# ── contacts ─────────────────────────────────────────────────────────────

def test_contact_with_corroborated_role(post, db_session):
    result = outcome(post(answer([contact()])))
    assert result["outcome"] == "applied" and result["score"] == 8 and result["rank"] == "high"
    row = db_session.query(CustomerContact).one()
    assert (row.title, row.email, row.phone) == ("CIO", "robin@example.test", None)
    assert row.verification_state == "verified"
    assert [r.role for r in row.buying_roles] == ["economic_buyer"]


@pytest.mark.parametrize("change", [{"corroborated": False}, {"buying_role": "Overlord"},
                                     {"buying_role": None}])
def test_role_stays_unset_without_corroboration(post, db_session, change):
    evidence = copy.deepcopy(EVIDENCE)
    evidence["contacts"][0].update(change)
    post(answer([contact()]), evidence)
    assert db_session.query(CustomerContact).one().buying_roles == []


def test_contact_matches_normalized_name_and_keeps_existing_values(post, db_session):
    db_session.add(CustomerContact(customer_id=1, display_name="  ROBIN   example", title="Human title",
                                   verification_state="verified"))
    db_session.commit()
    post(answer([contact(), contact()]))
    row = db_session.query(CustomerContact).one()
    assert (row.title, row.email) == ("Human title", "robin@example.test")
    assert len(row.buying_roles) == 1


def test_derived_contact_does_not_fill_a_verified_row(post, db_session):
    db_session.add(CustomerContact(customer_id=1, display_name="Robin Example"))
    db_session.commit()
    outcome(post(answer([contact(provenance="derived")])))
    row = db_session.query(CustomerContact).one()
    assert row.email is None and row.buying_roles == []


def test_archived_contact_is_neither_duplicated_nor_changed(post, db_session):
    db_session.add(CustomerContact(customer_id=1, display_name="Robin Example", archived=True))
    db_session.commit()
    assert outcome(post(answer([contact()])))["outcome"] == "skipped"
    assert db_session.query(CustomerContact).one().email is None


def test_same_name_on_another_customer_is_untouched(post, db_session):
    # Commit the parent before the child: PostgreSQL enforces FKs at
    # statement time, and the installed SQLAlchemy (2.1.9) inserts a
    # same-flush child row before its parent (reproduced outside the
    # repo). Splitting the commits matches the customer fixture's pattern.
    db_session.add(Customer(id=2, name="Other Synthetic"))
    db_session.commit()
    db_session.add(CustomerContact(customer_id=2, display_name="Robin Example"))
    db_session.commit()
    post(answer([contact()]))
    assert db_session.query(CustomerContact).filter_by(customer_id=2).one().email is None
    assert db_session.query(CustomerContact).filter_by(customer_id=1).count() == 1


def test_ungrounded_contact_fields_become_null_and_names_are_skipped(post, db_session):
    report = post(answer([contact(email="invented@example.test", phone="555-0100"),
                          contact(display_name="Invented Person")]))
    assert outcome(report, 1)["outcome"] == "skipped"
    row = db_session.query(CustomerContact).one()
    assert row.email is None and row.phone is None


# ── technologies ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("provenance,state", [("explicit", "verified"), ("derived", "inferred")])
def test_technology_provenance_mapping(post, db_session, provenance, state):
    post(answer(technologies=[tech(provenance=provenance)]))
    row = db_session.query(CustomerTechnology).one()
    assert row.verification_state == state and row.confidence == 0.9
    assert row.vendor is None and row.quantity is None


def test_technology_links_existing_without_overwriting(post, db_session):
    db_session.add(CustomerTechnology(customer_id=1, name="example-db", category="other",
                                      verification_state="verified"))
    db_session.commit()
    post(answer(technologies=[tech(version_edition="12", quantity=77)]))
    row = db_session.query(CustomerTechnology).one()
    assert (row.category, row.version_edition, row.quantity) == ("other", "12", None)


def test_similar_technology_names_are_distinct(post, db_session):
    evidence = {"notes": "Runs Java and JavaScript."}
    post(answer(technologies=[tech("Java"), tech("JavaScript")]), evidence)
    assert db_session.query(CustomerTechnology).count() == 2


def test_rewritten_technology_name_is_not_verified(post, db_session):
    post(answer(technologies=[tech("Example Database", evidence="Example DB")]))
    assert db_session.query(CustomerTechnology).one().verification_state == "inferred"


def test_technology_vendor_kept_only_when_evidence_names_an_explicit_vendor(post, db_session):
    post(answer(technologies=[tech(name="Example DB", vendor="Acme Corp", evidence="by Acme Corp")]),
         {"notes": "Runs Example DB 12, by Acme Corp."})
    row = db_session.query(CustomerTechnology).one()
    assert row.vendor == "Acme Corp"


def test_technology_vendor_rejected_when_evidence_does_not_name_one(post, db_session):
    post(answer(technologies=[tech(name="Example DB", vendor="Example Corp", evidence="Example DB")]),
         {"notes": "Runs Example DB 12."})
    row = db_session.query(CustomerTechnology).one()
    assert row.vendor is None


def test_technology_vendor_rejected_when_it_is_only_a_substring_of_the_evidence(post, db_session):
    # "Example" appears in the text but the evidence never states it as the vendor.
    post(answer(technologies=[tech(name="Example DB", vendor="Example", evidence="Example DB")]),
         {"notes": "Runs Example DB 12."})
    row = db_session.query(CustomerTechnology).one()
    assert row.vendor is None


def test_technology_vendor_rejected_when_cue_quotes_a_different_vendor(post, db_session):
    post(answer(technologies=[tech(name="Example DB", vendor="Example Corp", evidence="by Acme Corp")]),
         {"notes": "Runs Example DB 12, by Acme Corp."})
    row = db_session.query(CustomerTechnology).one()
    assert row.vendor is None


# ── profile facts ────────────────────────────────────────────────────────

def test_profile_facts(post, db_session):
    post(answer(facts=[
        fact(),
        fact("annual_revenue_usd", 2_500_000, "annual_revenue: $2.5 million revenue"),
        fact("industry", "Healthcare", "The company operates hospitals."),
    ]))
    row = db_session.get(Customer, 1)
    assert (row.headcount, row.annual_revenue_usd, row.industry) == (1200, 2_500_000, "Healthcare")
    assert row.revenue_band is None and row.hq_location is None
    assert row.provenance["headcount"]["verification_state"] == "verified"
    assert row.provenance["headcount"]["source_ref"] == "synthetic-report-1"
    # Normalized wording is an inference even when the model claims explicit.
    assert row.provenance["industry"]["verification_state"] == "inferred"


@pytest.mark.parametrize("notes,reply", [
    ("1,200 employees", fact(value=1300, evidence="1,200 employees")),
    ("1,200 employees", fact(value=200, evidence="200 employees")),
    ("100 to 500 employees", fact(value=500, evidence="100 to 500 employees")),
    ("Founded 1998", fact(value=1998, evidence="Founded 1998")),
    ("1,200 employees", fact(evidence="1,200 employees worldwide")),
    ("revenue €5 million", fact("annual_revenue_usd", 5_000_000, "revenue €5 million")),
    ("revenue 5 million", fact("annual_revenue_usd", 5_000_000, "revenue 5 million")),
    ("revenue $5 million", fact("annual_revenue_usd", 5, "revenue $5")),
    ("1,200 employees", fact(value=None, evidence="1,200 employees")),
])
def test_unsupported_numbers_stay_null(post, db_session, notes, reply):
    assert outcome(post(answer(facts=[reply]), {"notes": notes}))["outcome"] == "skipped"
    row = db_session.get(Customer, 1)
    assert row.headcount is None and row.annual_revenue_usd is None and row.provenance is None


def test_revenue_above_32_bits(post, db_session):
    post(answer(facts=[fact("annual_revenue_usd", 5_000_000_000, "revenue $5 billion")]),
         {"notes": "revenue $5 billion"})
    assert db_session.get(Customer, 1).annual_revenue_usd == 5_000_000_000


def test_existing_fact_wins_but_explicit_replaces_inferred(post, db_session, customer):
    customer.headcount = 900
    db_session.commit()
    assert outcome(post(answer(facts=[fact()])))["outcome"] == "skipped"
    row = db_session.get(Customer, 1)
    assert row.headcount == 900
    row.provenance = {"headcount": {"verification_state": "inferred"}}
    db_session.commit()
    assert outcome(post(answer(facts=[fact()])))["outcome"] == "applied"
    assert db_session.get(Customer, 1).headcount == 1200


# ── evidence and report ──────────────────────────────────────────────────

def test_suggested_is_evidence_only_and_counts_match(post, db_session):
    cloud = tech("Example Cloud", provenance="suggested", evidence="It is evaluating Example Cloud.")
    body = post(answer([contact()], [cloud], [fact(value=999)])).json()
    assert body["counts"] == {"total": 3, "applied": 1, "skipped": 1, "suggested": 1}
    assert db_session.query(CustomerTechnology).count() == 0
    rows = {r.kind: r for r in db_session.query(CustomerKnowledgeItem)}
    assert set(rows) == {"stakeholder", "technology", "customer_fact"}
    assert rows["technology"].provenance == "suggested"
    assert rows["technology"].applied_status is None
    assert rows["stakeholder"].source_reference == "synthetic-report-1"
    assert rows["stakeholder"].confidence == 0.9
    assert rows["stakeholder"].applied_object_type == "contact"
    assert rows["customer_fact"].applied_status == "skipped"
    document = db_session.query(CustomerKnowledge).one()
    assert document.id == body["knowledge_id"] and document.processing_status == "READY"
    assert json.loads(document.file_data)["source_ref"] == "synthetic-report-1"


def test_suggested_ungrounded_item_is_skipped(post):
    result = outcome(post(answer(technologies=[tech("Ghost", provenance="suggested")])))
    assert result["outcome"] == "skipped"


def test_repeat_ingest_does_not_duplicate_domain_rows(post, db_session):
    reply = answer([contact()], [tech()], [fact()])
    assert post(reply).status_code == post(reply).status_code == 200
    assert db_session.query(CustomerContact).count() == 1
    assert db_session.query(CustomerTechnology).count() == 1


def test_item_failure_is_isolated(post, db_session, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("synthetic")
    monkeypatch.setattr(service.technology_inventory_service, "create_technology", boom)
    report = post(answer([contact()], [tech()], [fact()]))
    assert [i["outcome"] for i in report.json()["items"]] == ["applied", "skipped", "applied"]
    assert db_session.query(CustomerKnowledgeItem).filter_by(applied_status="failed").count() == 1


# ── migration ────────────────────────────────────────────────────────────

def test_migration_roundtrip(tmp_path):
    path = tmp_path / "deep-ingest.db"
    env = {**os.environ, "SAIL_DATABASE_URL": f"sqlite:///{path}", "DATABASE_URL": f"sqlite:///{path}"}
    added = {"headcount", "annual_revenue_usd", "revenue_band", "industry", "hq_location", "provenance"}

    def run(*args):
        result = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=ROOT, env=env,
                                capture_output=True, text=True, timeout=90)
        assert result.returncode == 0, result.stdout + result.stderr

    def columns():
        with sqlite3.connect(path) as db:
            assert "AUTOINCREMENT" in db.execute(
                "SELECT sql FROM sqlite_master WHERE name='customers'").fetchone()[0]
            return {row[1] for row in db.execute("PRAGMA table_info(customers)")}

    run("upgrade", "0030_renormalize_customer_aliases")
    with sqlite3.connect(path) as db:
        db.execute("INSERT INTO customers(id, name) VALUES (900001, 'Synthetic sentinel')")
    run("upgrade", "head")
    run("check")
    assert added <= columns()
    run("downgrade", "0030_renormalize_customer_aliases")
    assert not added & columns()
    run("upgrade", "head")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT name, headcount FROM customers WHERE id=900001").fetchone() == (
            "Synthetic sentinel", None)


def test_validation_failure_retries_once_and_succeeds(post, llm):
    invalid = {"contacts": [{"display_name": "Robin Example", "title": "CIO"}],
               "technologies": [], "profile_facts": []}
    llm["reply_queue"] = [invalid, answer(contacts=[contact()], technologies=[tech()], facts=[fact()])]
    result = post()
    assert result.status_code == 200, result.text
    assert len(llm["calls"]) == 2
    # The repair prompt carries the validation errors (not the evidence).
    assert "did not validate" in llm["calls"][1]


def test_validation_failure_twice_is_502(post, llm):
    invalid = {"contacts": [{"display_name": "Robin Example", "title": "CIO"}],
               "technologies": [], "profile_facts": []}
    llm["reply_queue"] = [invalid, invalid]
    result = post()
    assert result.status_code == 502
    assert len(llm["calls"]) == 2
