"""SkillMatch AI - backend API regression tests."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://verified-skills-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

CLIENT_EMAIL = "client@skillmatch.ai"
FREELANCER_EMAIL = "freelancer@skillmatch.ai"
PASSWORD = "Test@123"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(session, email, password):
    r = session.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="session")
def client_auth(session):
    return _login(session, CLIENT_EMAIL, PASSWORD)


@pytest.fixture(scope="session")
def freelancer_auth(session):
    return _login(session, FREELANCER_EMAIL, PASSWORD)


def hdr(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# --- Auth ---
class TestAuth:
    def test_root(self, session):
        r = session.get(f"{API}/", timeout=10)
        assert r.status_code == 200
        assert r.json().get("status") == "ok"

    def test_login_client(self, client_auth):
        assert "token" in client_auth and client_auth["user"]["role"] == "client"

    def test_login_freelancer(self, freelancer_auth):
        assert freelancer_auth["user"]["role"] == "freelancer"

    def test_me(self, session, client_auth):
        r = session.get(f"{API}/auth/me", headers=hdr(client_auth["token"]), timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == CLIENT_EMAIL
        assert "_id" not in r.json()

    def test_me_invalid_token(self, session):
        r = session.get(f"{API}/auth/me", headers={"Authorization": "Bearer invalid"}, timeout=10)
        assert r.status_code == 401

    def test_signup_duplicate(self, session):
        r = session.post(f"{API}/auth/signup", json={
            "email": CLIENT_EMAIL, "password": PASSWORD, "name": "Dup", "role": "client",
        }, timeout=10)
        assert r.status_code == 409

    def test_signup_new(self, session):
        em = f"TEST_{uuid.uuid4().hex[:8]}@skillmatch.ai"
        r = session.post(f"{API}/auth/signup", json={
            "email": em, "password": PASSWORD, "name": "TEST New", "role": "freelancer",
        }, timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "freelancer"


# --- Freelancers ---
class TestFreelancers:
    def test_list_freelancers(self, session):
        r = session.get(f"{API}/freelancers", timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 6
        for f in data:
            assert "_id" not in f
            assert f["role"] == "freelancer"

    def test_filter_by_skill(self, session):
        r = session.get(f"{API}/freelancers?skill=Machine Learning", timeout=15)
        assert r.status_code == 200
        for f in r.json():
            assert "machine learning" in [s.lower() for s in f["profile"].get("skills", [])]

    def test_filter_min_score(self, session):
        r = session.get(f"{API}/freelancers?min_score=85", timeout=15)
        assert r.status_code == 200
        for f in r.json():
            assert f["profile"].get("overall_score", 0) >= 85

    def test_filter_badge(self, session):
        r = session.get(f"{API}/freelancers?badge=Expert", timeout=15)
        assert r.status_code == 200
        for f in r.json():
            assert f["profile"].get("badge") == "Expert"

    def test_get_freelancer(self, session):
        lst = session.get(f"{API}/freelancers", timeout=15).json()
        assert lst, "no freelancers seeded"
        fid = lst[0]["id"]
        r = session.get(f"{API}/freelancers/{fid}", timeout=10)
        assert r.status_code == 200 and r.json()["id"] == fid

    def test_get_freelancer_404(self, session):
        assert session.get(f"{API}/freelancers/nonexistent", timeout=10).status_code == 404


# --- Profile update ---
class TestProfile:
    def test_update_profile_recomputes_badge(self, session, freelancer_auth):
        body = {
            "skills": ["Web Development"], "technical_score": 90,
            "communication_score": 80, "problem_solving_score": 80, "reliability_score": 80,
        }
        r = session.put(f"{API}/freelancer/profile", json=body, headers=hdr(freelancer_auth["token"]), timeout=15)
        assert r.status_code == 200
        prof = r.json()["profile"]
        assert prof["overall_score"] > 80
        assert prof["badge"] in ["Advanced", "Expert", "Verified Expert"]

    def test_client_cannot_update_profile(self, session, client_auth):
        r = session.put(f"{API}/freelancer/profile", json={"bio": "x"}, headers=hdr(client_auth["token"]), timeout=10)
        assert r.status_code == 403


# --- Projects ---
class TestProjects:
    project_id = None

    def test_create_project_as_client(self, session, client_auth):
        body = {
            "title": "TEST_AI Chatbot dashboard",
            "description": "Testing project endpoint",
            "required_skills": ["React", "Node.js"],
            "budget": 1500, "category": "Engineering", "duration_weeks": 4,
        }
        r = session.post(f"{API}/projects", json=body, headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert data["title"] == body["title"]
        assert "_id" not in data
        TestProjects.project_id = data["id"]

    def test_freelancer_cannot_create_project(self, session, freelancer_auth):
        r = session.post(f"{API}/projects", json={
            "title": "x", "description": "x", "required_skills": [], "budget": 1, "category": "X",
        }, headers=hdr(freelancer_auth["token"]), timeout=10)
        assert r.status_code == 403

    def test_list_projects_freelancer(self, session, freelancer_auth):
        r = session.get(f"{API}/projects", headers=hdr(freelancer_auth["token"]), timeout=15)
        assert r.status_code == 200
        for p in r.json():
            assert "_id" not in p
            assert p["status"] == "open"

    def test_list_projects_mine_client(self, session, client_auth):
        r = session.get(f"{API}/projects?mine=true", headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 200
        ids = [p["id"] for p in r.json()]
        assert TestProjects.project_id in ids

    def test_get_project(self, session, client_auth):
        r = session.get(f"{API}/projects/{TestProjects.project_id}", headers=hdr(client_auth["token"]), timeout=10)
        assert r.status_code == 200 and r.json()["id"] == TestProjects.project_id

    def test_project_matches(self, session, client_auth):
        r = session.get(f"{API}/projects/{TestProjects.project_id}/matches", headers=hdr(client_auth["token"]), timeout=20)
        assert r.status_code == 200
        m = r.json()
        assert isinstance(m, list) and len(m) > 0
        for item in m:
            assert 0 <= item["match_score"] <= 100
            assert "_id" not in item["freelancer"]

    def test_shortlist_toggle(self, session, client_auth):
        matches = session.get(f"{API}/projects/{TestProjects.project_id}/matches", headers=hdr(client_auth["token"]), timeout=20).json()
        fid = matches[0]["freelancer"]["id"]
        r1 = session.post(f"{API}/projects/{TestProjects.project_id}/shortlist/{fid}", headers=hdr(client_auth["token"]), timeout=10)
        assert r1.status_code == 200 and fid in r1.json()["shortlisted"]
        r2 = session.post(f"{API}/projects/{TestProjects.project_id}/shortlist/{fid}", headers=hdr(client_auth["token"]), timeout=10)
        assert fid not in r2.json()["shortlisted"]


# --- Assessments ---
class TestAssessments:
    def test_list_assessments_hides_answers(self, session, freelancer_auth):
        r = session.get(f"{API}/assessments", headers=hdr(freelancer_auth["token"]), timeout=10)
        assert r.status_code == 200
        lst = r.json()
        assert len(lst) >= 4
        for a in lst:
            for q in a["questions"]:
                assert "correct_index" not in q

    def test_get_assessment_hides_answers(self, session, freelancer_auth):
        r = session.get(f"{API}/assessments/web-dev-basics", headers=hdr(freelancer_auth["token"]), timeout=10)
        assert r.status_code == 200
        for q in r.json()["questions"]:
            assert "correct_index" not in q

    def test_submit_assessment_as_freelancer(self, session, freelancer_auth):
        a = session.get(f"{API}/assessments/web-dev-basics", headers=hdr(freelancer_auth["token"]), timeout=10).json()
        answers = [0] * len(a["questions"])
        r = session.post(f"{API}/assessments/submit", json={
            "assessment_id": "web-dev-basics", "answers": answers, "time_taken_seconds": 120,
        }, headers=hdr(freelancer_auth["token"]), timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("technical_score", "communication_score", "problem_solving_score", "overall_score", "badge", "feedback"):
            assert k in d
        assert 0 <= d["overall_score"] <= 100

    def test_client_cannot_submit(self, session, client_auth):
        r = session.post(f"{API}/assessments/submit", json={
            "assessment_id": "web-dev-basics", "answers": [0, 0, 0, 0, 0, 0], "time_taken_seconds": 10,
        }, headers=hdr(client_auth["token"]), timeout=15)
        assert r.status_code == 403

    def test_submit_wrong_answer_count(self, session, freelancer_auth):
        r = session.post(f"{API}/assessments/submit", json={
            "assessment_id": "web-dev-basics", "answers": [0], "time_taken_seconds": 1,
        }, headers=hdr(freelancer_auth["token"]), timeout=15)
        assert r.status_code == 400


# --- Chat ---
class TestChat:
    def test_send_and_get_thread(self, session, client_auth, freelancer_auth):
        to_id = freelancer_auth["user"]["id"]
        r = session.post(f"{API}/chat", json={"to_user_id": to_id, "text": "TEST hello"},
                         headers=hdr(client_auth["token"]), timeout=10)
        assert r.status_code == 200
        from_id = client_auth["user"]["id"]
        r2 = session.get(f"{API}/chat/{from_id}", headers=hdr(freelancer_auth["token"]), timeout=10)
        assert r2.status_code == 200
        msgs = r2.json()
        assert any("TEST hello" in m["text"] for m in msgs)
        for m in msgs:
            assert "_id" not in m

    def test_threads(self, session, freelancer_auth):
        r = session.get(f"{API}/chat/threads", headers=hdr(freelancer_auth["token"]), timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# --- Chatbot ---
class TestChatbot:
    def test_chatbot_reply(self, session, freelancer_auth):
        r = session.post(f"{API}/chatbot", json={"message": "Hi Match, what is SkillMatch?", "history": []},
                         headers=hdr(freelancer_auth["token"]), timeout=60)
        assert r.status_code == 200
        reply = r.json().get("reply", "")
        assert isinstance(reply, str) and len(reply) > 0
