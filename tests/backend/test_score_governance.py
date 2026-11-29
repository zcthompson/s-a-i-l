"""UX-47 score-governance endpoint transitions (backend/routes/scoring.py).

- PUT /api/scoring/history/{id}/approve/  admin only; draft only (400 otherwise);
  applies the score to the use case
- PUT /api/scoring/history/{id}/reject/   admin only; draft only
- POST /api/scoring/dimensions/config/    admin only; 409 on an exact
  (version, dimension name) duplicate — a version holds one row per
  dimension, so a second, differently named dimension in the same version
  is allowed
- GET  /api/scoring/dimensions/config/    lists active rows for a version

Out-of-scope history reads (404) are covered in test_p0_read_scoping.py.
"""
import pytest
from backend.auth import create_access_token
from backend.models.collaboration import ScoreHistory
from backend.models.use_case import Customer, CustomerUser, UseCase, User

_FAKE_HASH = "$2b$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ0123456"


def _hdr(username: str) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': username})}"}


@pytest.fixture()
def gov(db_session):
    admin = User(username="gov_admin", email="ga@test.local", hashed_password=_FAKE_HASH,
                 role="admin", is_admin=1, approved=1, is_active=1)
    rep = User(username="gov_rep", email="gr@test.local", hashed_password=_FAKE_HASH,
               role="user", is_admin=0, approved=1, is_active=1)
    db_session.add_all([admin, rep])
    db_session.commit()
    cust = Customer(name="GovCust", description="governance")
    db_session.add(cust)
    db_session.commit()
    db_session.add(CustomerUser(customer_id=cust.id, user_id=rep.id, role="owner"))
    uc = UseCase(title="Gov UC", customer_id=cust.id, status="active", created_by="test")
    db_session.add(uc)
    db_session.commit()
    db_session.refresh(uc)
    draft = ScoreHistory(use_case_id=uc.id, score=72.5, scored_by="analyst", status="draft",
                         reasoning="draft reasoning",
                         dimension_scores=[{"name": "Data Readiness", "score": 80}])
    bare_draft = ScoreHistory(use_case_id=uc.id, score=40.0, scored_by="analyst", status="draft",
                              dimension_scores=None)
    approved = ScoreHistory(use_case_id=uc.id, score=50.0, scored_by="test", status="approved")
    db_session.add_all([draft, bare_draft, approved])
    db_session.commit()
    return {"uc": uc.id, "draft": draft.id, "bare_draft": bare_draft.id, "approved": approved.id}


class TestApprove:
    def test_admin_approves_draft_and_applies_score(self, client, db_session, gov):
        r = client.put(f"/api/scoring/history/{gov['draft']}/approve/", headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text
        assert r.json()["scores"]["overall_score"] == 72.5
        db_session.expire_all()
        assert db_session.get(ScoreHistory, gov["draft"]).status == "approved"
        assert db_session.get(UseCase, gov["uc"]).overall_score == 72.5

    def test_approve_draft_without_dimension_scores(self, client, gov):
        # Regression: approving a bare draft on a never-scored use case
        # used to 500 (scores was None).
        r = client.put(f"/api/scoring/history/{gov['bare_draft']}/approve/", headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text

    def test_approve_non_draft_is_400(self, client, gov):
        r = client.put(f"/api/scoring/history/{gov['approved']}/approve/", headers=_hdr("gov_admin"))
        assert r.status_code == 400

    def test_approve_twice_is_400(self, client, gov):
        assert client.put(f"/api/scoring/history/{gov['draft']}/approve/", headers=_hdr("gov_admin")).status_code == 200
        assert client.put(f"/api/scoring/history/{gov['draft']}/approve/", headers=_hdr("gov_admin")).status_code == 400

    def test_non_admin_is_403(self, client, db_session, gov):
        r = client.put(f"/api/scoring/history/{gov['draft']}/approve/", headers=_hdr("gov_rep"))
        assert r.status_code == 403
        db_session.expire_all()
        assert db_session.get(ScoreHistory, gov["draft"]).status == "draft"

    def test_missing_entry_is_404(self, client, gov):
        assert client.put("/api/scoring/history/999999/approve/", headers=_hdr("gov_admin")).status_code == 404


class TestReject:
    def test_admin_rejects_draft(self, client, db_session, gov):
        r = client.put(f"/api/scoring/history/{gov['draft']}/reject/", headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text
        assert r.json() == {"message": f"Score {gov['draft']} rejected", "status": "rejected", "use_case_id": gov["uc"]}
        db_session.expire_all()
        assert db_session.get(UseCase, gov["uc"]).overall_score is None

    def test_reject_non_draft_is_400(self, client, gov):
        assert client.put(f"/api/scoring/history/{gov['approved']}/reject/", headers=_hdr("gov_admin")).status_code == 400

    def test_non_admin_is_403(self, client, gov):
        assert client.put(f"/api/scoring/history/{gov['draft']}/reject/", headers=_hdr("gov_rep")).status_code == 403


class TestDimensionConfig:
    def test_admin_creates_then_exact_duplicate_is_409(self, client, gov):
        body = {"version": "gov-2", "name": "Data Readiness", "weight": 0.25}
        r = client.post("/api/scoring/dimensions/config/", json=body, headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text
        assert r.json()["version"] == "gov-2"
        listed = client.get("/api/scoring/dimensions/config/", params={"version": "gov-2"}, headers=_hdr("gov_rep"))
        assert listed.status_code == 200
        assert [c["name"] for c in listed.json()] == ["Data Readiness"]
        dup = client.post("/api/scoring/dimensions/config/", json=body, headers=_hdr("gov_admin"))
        assert dup.status_code == 409
        assert "already exists" in dup.json()["detail"]

    def test_second_dimension_in_same_version_is_allowed(self, client, gov):
        client.post("/api/scoring/dimensions/config/",
                    json={"version": "gov-4", "name": "Data Readiness", "weight": 0.25},
                    headers=_hdr("gov_admin"))
        r = client.post("/api/scoring/dimensions/config/",
                        json={"version": "gov-4", "name": "Executive Sponsorship", "weight": 0.3},
                        headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text
        listed = client.get("/api/scoring/dimensions/config/", params={"version": "gov-4"}, headers=_hdr("gov_admin"))
        assert sorted(c["name"] for c in listed.json()) == ["Data Readiness", "Executive Sponsorship"]

    def test_non_admin_create_is_403(self, client, gov):
        r = client.post("/api/scoring/dimensions/config/",
                        json={"version": "gov-3", "name": "X", "weight": 0.1}, headers=_hdr("gov_rep"))
        assert r.status_code == 403

    def test_anonymous_list_is_401(self, client, gov):
        assert client.get("/api/scoring/dimensions/config/").status_code == 401

    def test_weight_out_of_range_is_422(self, client, gov):
        """Bug hunt M-2: a bare ``weight: float`` accepted 5.0 (= 500%);
        weights are fractions, so the valid range is (0, 1]."""
        for bad in (5.0, 0, -0.5):
            r = client.post("/api/scoring/dimensions/config/",
                            json={"version": "gov-5", "name": "Bad Weight", "weight": bad},
                            headers=_hdr("gov_admin"))
            assert r.status_code == 422, (bad, r.text)
        r = client.post("/api/scoring/dimensions/config/",
                        json={"version": "gov-5", "name": "Full Weight", "weight": 1.0},
                        headers=_hdr("gov_admin"))
        assert r.status_code == 200, r.text
