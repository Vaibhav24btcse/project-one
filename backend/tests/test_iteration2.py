"""SkillMatch AI iteration 2 tests:
- Coding challenges (list/detail/submit; answers hidden)
- Stripe escrow milestones state machine (simulated mode)
- Push notification registration (placeholder key -> 'skipped')
- Send-push is non-blocking on chat & shortlist
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL", "https://verified-skills-2.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"

CLIENT_EMAIL = "client@skillmatch.ai"
FREELANCER_EMAIL = "freelancer@skillmatch.ai"
PASSWORD = "Test@123"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(session, email, password):
    r = session.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def client_auth(session):
    return _login(session, CLIENT_EMAIL, PASSWORD)


@pytest.fixture(scope="module")
def freelancer_auth(session):
    return _login(session, FREELANCER_EMAIL, PASSWORD)


def hdr(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _no_mongo_id(payload):
    """Recursively assert _id is not leaked."""
    if isinstance(payload, dict):
        assert "_id" not in payload, f"_id leaked: keys={list(payload.keys())}"
        for v in payload.values():
            _no_mongo_id(v)
    elif isinstance(payload, list):
        for item in payload:
            _no_mongo_id(item)


# --- Coding challenges ---
class TestCodingChallenges:
    def test_list_no_testcases_exposed(self, session):
        r = session.get(f"{API}/coding-challenges", timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert isinstance(data, list) and len(data) >= 3
        ids = {c["id"] for c in data}
        # seeded challenges
        for cid in ("py-sum-list", "js-reverse-string", "py-fizzbuzz"):
            assert cid in ids, f"missing seeded challenge {cid}"
        for c in data:
            assert "test_cases" not in c, "test_cases must be hidden from list"
            assert "starter_code" in c
        _no_mongo_id(data)

    def test_detail_hides_test_cases_but_returns_num_tests(self, session):
        r = session.get(f"{API}/coding-challenges/py-sum-list", timeout=15)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "test_cases" not in body, "test_cases (answers) must NOT be exposed"
        assert body.get("num_tests", 0) >= 1
        assert "starter_code" in body and body["starter_code"]
        assert body["language"] == "python"
        _no_mongo_id(body)

    def test_detail_404(self, session):
        r = session.get(f"{API}/coding-challenges/does-not-exist", timeout=10)
        assert r.status_code == 404

    def test_client_cannot_submit(self, session, client_auth):
        r = session.post(
            f"{API}/coding-challenges/submit",
            json={"challenge_id": "py-sum-list", "code": "print(0)"},
            headers=hdr(client_auth["token"]),
            timeout=20,
        )
        assert r.status_code == 403

    def test_freelancer_submit_correct_solution(self, session, freelancer_auth):
        code = "import sys, json\nprint(sum(json.loads(sys.stdin.read())))\n"
        r = session.post(
            f"{API}/coding-challenges/submit",
            json={"challenge_id": "py-sum-list", "code": code},
            headers=hdr(freelancer_auth["token"]),
            timeout=120,  # Claude grading can be slow
        )
        assert r.status_code == 200, r.text
        body = r.json()
        _no_mongo_id(body)
        assert body["total"] >= 3
        assert body["passed"] >= 1, f"Claude graded 0/{body['total']}: {body['results']}"
        # score within 0..100
        assert 0 <= body["score"] <= 100
        assert body["badge"] in ("Beginner", "Intermediate", "Advanced", "Expert", "Verified Expert")
        assert isinstance(body["results"], list) and len(body["results"]) == body["total"]
        for r_ in body["results"]:
            assert "passed" in r_ and "expected" in r_

        # GET /auth/me to confirm profile was mutated with coding:<id>
        me = session.get(f"{API}/auth/me", headers=hdr(freelancer_auth["token"]), timeout=15)
        assert me.status_code == 200
        completed = me.json()["profile"].get("completed_assessments", [])
        assert "coding:py-sum-list" in completed


# --- Stripe milestones (simulated mode) ---
class TestMilestones:
    @pytest.fixture(scope="class")
    def project_and_freelancer(self, session, client_auth, freelancer_auth):
        # Create a fresh TEST_ project owned by the demo client
        r = session.post(
            f"{API}/projects",
            json={
                "title": f"TEST_Milestone_project_{uuid.uuid4().hex[:6]}",
                "description": "Milestone state-machine test project",
                "required_skills": ["Python"],
                "budget": 500,
                "category": "Engineering",
                "duration_weeks": 2,
            },
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 200, r.text
        return {"project": r.json(), "freelancer_id": freelancer_auth["user"]["id"]}

    def test_freelancer_cannot_create_milestone(self, session, freelancer_auth, project_and_freelancer):
        proj = project_and_freelancer["project"]
        r = session.post(
            f"{API}/milestones",
            json={
                "project_id": proj["id"],
                "title": "Design phase",
                "amount_usd": 100,
                "freelancer_id": project_and_freelancer["freelancer_id"],
            },
            headers=hdr(freelancer_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 403

    def test_full_state_machine(self, session, client_auth, freelancer_auth, project_and_freelancer):
        proj = project_and_freelancer["project"]
        flid = project_and_freelancer["freelancer_id"]

        # 1. Create -> pending_funding
        r = session.post(
            f"{API}/milestones",
            json={"project_id": proj["id"], "title": "Phase 1", "amount_usd": 250.5, "freelancer_id": flid},
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 200, r.text
        m = r.json()
        _no_mongo_id(m)
        assert m["status"] == "pending_funding"
        assert m["amount_cents"] == 25050
        assert m["freelancer_id"] == flid
        mid = m["id"]

        # 2. Client cannot mark delivered
        r = session.post(f"{API}/milestones/{mid}/deliver", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 403

        # 3. Fund -> authorized (simulated since STRIPE_API_KEY is placeholder)
        r = session.post(f"{API}/milestones/{mid}/fund", headers=hdr(client_auth["token"]), timeout=20)
        assert r.status_code == 200, r.text
        funded = r.json()
        assert funded["status"] == "authorized"
        assert funded.get("simulated") is True

        # 4. Freelancer marks delivered
        r = session.post(f"{API}/milestones/{mid}/deliver", headers=hdr(freelancer_auth["token"]), timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "delivered"

        # 5. Client releases
        r = session.post(f"{API}/milestones/{mid}/release", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "released"

        # 6. Project-scoped list returns this milestone
        r = session.get(
            f"{API}/projects/{proj['id']}/milestones",
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 200
        ms = r.json()
        _no_mongo_id(ms)
        assert any(x["id"] == mid for x in ms)

        # 7. /api/milestones returns the milestone for both roles
        for token, role in ((client_auth["token"], "client"), (freelancer_auth["token"], "freelancer")):
            r = session.get(f"{API}/milestones", headers=hdr(token), timeout=15)
            assert r.status_code == 200
            assert any(x["id"] == mid for x in r.json()), f"{role} should see milestone"

    def test_refund_pending_funding_path(self, session, client_auth, freelancer_auth, project_and_freelancer):
        proj = project_and_freelancer["project"]
        flid = project_and_freelancer["freelancer_id"]
        r = session.post(
            f"{API}/milestones",
            json={"project_id": proj["id"], "title": "Phase Cancel", "amount_usd": 50, "freelancer_id": flid},
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        mid = r.json()["id"]
        # Refund w/o funding should 400
        r = session.post(f"{API}/milestones/{mid}/refund", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 400
        # Fund then refund (simulated authorized->canceled)
        session.post(f"{API}/milestones/{mid}/fund", headers=hdr(client_auth["token"]), timeout=15)
        r = session.post(f"{API}/milestones/{mid}/refund", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["status"] in ("canceled", "refunded")


# --- Push registration ---
class TestPush:
    def test_register_requires_auth(self, session, freelancer_auth):
        r = session.post(
            f"{API}/register-push",
            json={"user_id": freelancer_auth["user"]["id"], "platform": "ios", "device_token": "tok123"},
            timeout=15,
        )
        assert r.status_code == 401

    def test_register_returns_skipped_with_placeholder_key(self, session, freelancer_auth):
        r = session.post(
            f"{API}/register-push",
            json={"user_id": freelancer_auth["user"]["id"], "platform": "ios", "device_token": "tok123"},
            headers=hdr(freelancer_auth["token"]),
            timeout=15,
        )
        assert r.status_code in (200, 201), r.text
        assert r.json().get("status") in ("skipped", "registered")

    def test_register_wrong_user_id_403(self, session, freelancer_auth, client_auth):
        r = session.post(
            f"{API}/register-push",
            json={"user_id": client_auth["user"]["id"], "platform": "ios", "device_token": "tok123"},
            headers=hdr(freelancer_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 403


# --- Push must not break main ops (chat & shortlist) ---
class TestPushNonBlocking:
    def test_chat_still_works(self, session, client_auth, freelancer_auth):
        r = session.post(
            f"{API}/chat",
            json={"to_user_id": freelancer_auth["user"]["id"], "text": "TEST_msg for push non-blocking"},
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        _no_mongo_id(body)
        assert body["text"].startswith("TEST_msg")

    def test_shortlist_still_works(self, session, client_auth, freelancer_auth):
        # find client project
        r = session.get(f"{API}/projects?mine=true", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 200
        projects = r.json()
        assert projects, "client should have at least 1 project"
        pid = projects[0]["id"]
        fid = freelancer_auth["user"]["id"]
        r = session.post(
            f"{API}/projects/{pid}/shortlist/{fid}",
            headers=hdr(client_auth["token"]),
            timeout=15,
        )
        assert r.status_code == 200, r.text
        # toggle back to clean state
        session.post(f"{API}/projects/{pid}/shortlist/{fid}", headers=hdr(client_auth["token"]), timeout=15)
