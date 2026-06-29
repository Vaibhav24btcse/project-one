"""SkillMatch AI - FastAPI backend.

Single-file backend implementing:
- JWT email/password authentication with role-based (client/freelancer) accounts.
- Freelancer profiles (skills, experience, portfolio, hourly rate, availability, AI-scored badge).
- Project posting / browsing / shortlisting by clients.
- AI Skill Assessments (MCQ) with Claude-powered scoring + badge assignment.
- Smart matching: weighted score (40% skill / 25% reviews / 15% experience / 10% success / 10% response).
- AI chatbot assistant (Claude Sonnet) and project-based recommendations.
- 1:1 chat messages between client and freelancer.
"""

from __future__ import annotations

import asyncio
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Literal, Optional

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("skillmatch")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
JWT_ALG = "HS256"
JWT_EXP_DAYS = 30

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="SkillMatch AI")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

Role = Literal["client", "freelancer"]


class SignupBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)
    role: Role


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    token: str
    user: dict


class FreelancerProfile(BaseModel):
    skills: List[str] = []
    experience_years: int = 0
    portfolio: List[str] = []  # URLs / descriptions
    resume_url: Optional[str] = None
    certifications: List[str] = []
    hourly_rate: float = 0
    availability: Literal["available", "busy", "away"] = "available"
    bio: str = ""
    avatar_url: Optional[str] = None
    # Scores (populated by assessments)
    technical_score: float = 0
    communication_score: float = 0
    problem_solving_score: float = 0
    reliability_score: float = 80  # default
    overall_score: float = 0
    badge: Literal["Beginner", "Intermediate", "Advanced", "Expert", "Verified Expert"] = "Beginner"
    completed_assessments: List[str] = []
    # Stats
    avg_rating: float = 0
    review_count: int = 0
    completed_projects: int = 0
    response_speed: int = 70  # 0-100, default mid


class ProjectCreate(BaseModel):
    title: str
    description: str
    required_skills: List[str]
    budget: float
    category: str
    duration_weeks: int = 4


class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_id: str
    client_name: str
    title: str
    description: str
    required_skills: List[str]
    budget: float
    category: str
    duration_weeks: int = 4
    status: Literal["open", "in_progress", "completed", "closed"] = "open"
    shortlisted: List[str] = []  # freelancer ids
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class AssessmentQuestion(BaseModel):
    question: str
    options: List[str]
    correct_index: int


class Assessment(BaseModel):
    id: str
    title: str
    category: str
    skill: str
    description: str
    duration_minutes: int = 15
    questions: List[AssessmentQuestion]


class AssessmentSubmit(BaseModel):
    assessment_id: str
    answers: List[int]
    time_taken_seconds: int = 0


class ChatMessageCreate(BaseModel):
    to_user_id: str
    text: str


class ChatBotMessage(BaseModel):
    message: str
    history: List[dict] = []  # prior turns: [{role, content}, ...]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def public_user(doc: dict) -> dict:
    return {
        "id": doc["id"],
        "email": doc["email"],
        "name": doc["name"],
        "role": doc["role"],
        "created_at": doc.get("created_at", datetime.now(timezone.utc)).isoformat() if isinstance(doc.get("created_at"), datetime) else doc.get("created_at"),
        "profile": doc.get("profile", {}),
    }


async def current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing auth token")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Invalid token: {exc}") from exc
    user_doc = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return user_doc


def compute_badge(overall: float) -> str:
    if overall >= 92:
        return "Verified Expert"
    if overall >= 82:
        return "Expert"
    if overall >= 70:
        return "Advanced"
    if overall >= 55:
        return "Intermediate"
    return "Beginner"


def compute_match_score(profile: dict, project: dict) -> float:
    """Weighted match: 40 skill / 25 reviews / 15 experience / 10 success / 10 response."""
    skill_score = profile.get("overall_score", 0)

    # Skill overlap boost
    pskills = {s.lower() for s in profile.get("skills", [])}
    needed = {s.lower() for s in project.get("required_skills", [])}
    overlap = len(pskills & needed) / max(len(needed), 1)
    skill_component = skill_score * (0.6 + 0.4 * overlap)

    review_component = (profile.get("avg_rating", 0) / 5) * 100
    exp_component = min(profile.get("experience_years", 0) * 10, 100)
    success_component = min(profile.get("completed_projects", 0) * 8, 100)
    response_component = profile.get("response_speed", 50)

    match = (
        0.40 * skill_component
        + 0.25 * review_component
        + 0.15 * exp_component
        + 0.10 * success_component
        + 0.10 * response_component
    )
    return round(min(match, 100), 1)


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------

@api_router.post("/auth/signup", response_model=AuthResponse)
async def signup(body: SignupBody):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    user_id = str(uuid.uuid4())
    profile = FreelancerProfile().dict() if body.role == "freelancer" else {}
    doc = {
        "id": user_id,
        "email": body.email.lower(),
        "name": body.name,
        "role": body.role,
        "password_hash": hash_password(body.password),
        "created_at": datetime.now(timezone.utc),
        "profile": profile,
    }
    await db.users.insert_one(doc)
    return AuthResponse(token=make_token(user_id), user=public_user(doc))


@api_router.post("/auth/login", response_model=AuthResponse)
async def login(body: LoginBody):
    doc = await db.users.find_one({"email": body.email.lower()})
    if not doc or not verify_password(body.password, doc["password_hash"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    return AuthResponse(token=make_token(doc["id"]), user=public_user(doc))


@api_router.get("/auth/me")
async def me(user=Depends(current_user)):
    return public_user(user)


# ---------------------------------------------------------------------------
# Freelancer profile
# ---------------------------------------------------------------------------

@api_router.put("/freelancer/profile")
async def update_profile(body: FreelancerProfile, user=Depends(current_user)):
    if user["role"] != "freelancer":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only freelancers have profiles")
    existing = user.get("profile", {}) or {}
    merged = {**existing, **body.dict(exclude_unset=True)}
    # Recompute overall + badge from current sub-scores
    merged["overall_score"] = round(
        0.5 * merged.get("technical_score", 0)
        + 0.2 * merged.get("communication_score", 0)
        + 0.2 * merged.get("problem_solving_score", 0)
        + 0.1 * merged.get("reliability_score", 0),
        1,
    )
    merged["badge"] = compute_badge(merged["overall_score"])
    await db.users.update_one({"id": user["id"]}, {"$set": {"profile": merged}})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return public_user(updated)


@api_router.get("/freelancers")
async def list_freelancers(
    skill: Optional[str] = None,
    min_score: float = 0,
    badge: Optional[str] = None,
    availability: Optional[str] = None,
):
    query = {"role": "freelancer"}
    cursor = db.users.find(query, {"_id": 0, "password_hash": 0})
    results = []
    async for doc in cursor:
        p = doc.get("profile") or {}
        if p.get("overall_score", 0) < min_score:
            continue
        if badge and p.get("badge") != badge:
            continue
        if availability and p.get("availability") != availability:
            continue
        if skill and skill.lower() not in [s.lower() for s in p.get("skills", [])]:
            continue
        results.append(public_user(doc))
    # Sort by overall_score desc
    results.sort(key=lambda u: u.get("profile", {}).get("overall_score", 0), reverse=True)
    return results


@api_router.get("/freelancers/{freelancer_id}")
async def get_freelancer(freelancer_id: str):
    doc = await db.users.find_one({"id": freelancer_id, "role": "freelancer"}, {"_id": 0, "password_hash": 0})
    if not doc:
        raise HTTPException(404, "Freelancer not found")
    return public_user(doc)


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------

@api_router.post("/projects")
async def create_project(body: ProjectCreate, user=Depends(current_user)):
    if user["role"] != "client":
        raise HTTPException(403, "Only clients can post projects")
    proj = Project(
        client_id=user["id"],
        client_name=user["name"],
        **body.dict(),
    )
    await db.projects.insert_one(proj.dict())
    return proj.dict()


@api_router.get("/projects")
async def list_projects(mine: bool = False, user=Depends(current_user)):
    query: dict = {}
    if mine and user["role"] == "client":
        query["client_id"] = user["id"]
    elif user["role"] == "freelancer":
        query["status"] = "open"
    cursor = db.projects.find(query, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(200)


@api_router.get("/projects/{project_id}")
async def get_project(project_id: str, user=Depends(current_user)):
    proj = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not proj:
        raise HTTPException(404, "Project not found")
    return proj


@api_router.post("/projects/{project_id}/shortlist/{freelancer_id}")
async def shortlist(project_id: str, freelancer_id: str, user=Depends(current_user)):
    proj = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not proj or proj["client_id"] != user["id"]:
        raise HTTPException(404, "Project not found")
    shortlisted = set(proj.get("shortlisted", []))
    if freelancer_id in shortlisted:
        shortlisted.remove(freelancer_id)
    else:
        shortlisted.add(freelancer_id)
    await db.projects.update_one({"id": project_id}, {"$set": {"shortlisted": list(shortlisted)}})
    return {"shortlisted": list(shortlisted)}


@api_router.get("/projects/{project_id}/matches")
async def project_matches(project_id: str, user=Depends(current_user)):
    """Returns AI-ranked freelancer matches for a project."""
    proj = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not proj:
        raise HTTPException(404, "Project not found")

    matches = []
    async for f in db.users.find({"role": "freelancer"}, {"_id": 0, "password_hash": 0}):
        prof = f.get("profile") or {}
        if prof.get("overall_score", 0) == 0:
            continue  # not assessed
        match = compute_match_score(prof, proj)
        matches.append({"freelancer": public_user(f), "match_score": match})
    matches.sort(key=lambda m: m["match_score"], reverse=True)
    return matches[:20]


# ---------------------------------------------------------------------------
# Assessments
# ---------------------------------------------------------------------------

@api_router.get("/assessments")
async def list_assessments():
    cursor = db.assessments.find({}, {"_id": 0, "questions.correct_index": 0})
    return await cursor.to_list(100)


@api_router.get("/assessments/{assessment_id}")
async def get_assessment(assessment_id: str):
    doc = await db.assessments.find_one({"id": assessment_id}, {"_id": 0, "questions.correct_index": 0})
    if not doc:
        raise HTTPException(404, "Assessment not found")
    return doc


@api_router.post("/assessments/submit")
async def submit_assessment(body: AssessmentSubmit, user=Depends(current_user)):
    if user["role"] != "freelancer":
        raise HTTPException(403, "Only freelancers take assessments")
    assessment = await db.assessments.find_one({"id": body.assessment_id}, {"_id": 0})
    if not assessment:
        raise HTTPException(404, "Assessment not found")

    qs = assessment["questions"]
    if len(body.answers) != len(qs):
        raise HTTPException(400, "Answer count mismatch")

    correct = sum(1 for i, q in enumerate(qs) if body.answers[i] == q["correct_index"])
    technical = round((correct / len(qs)) * 100, 1)

    # AI evaluation for communication / problem solving via Claude
    try:
        ai_chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"assess-{user['id']}-{body.assessment_id}",
            system_message=(
                "You evaluate freelancer skill assessments. "
                "Given the assessment title, skill, score percentage, and time-taken, "
                "estimate the candidate's communication and problem-solving sub-scores (0-100). "
                'Respond ONLY in compact JSON: {"communication": int, "problem_solving": int, "feedback": "short string"}'
            ),
        ).with_model("anthropic", "claude-sonnet-4-6")
        msg = UserMessage(
            text=(
                f"Skill: {assessment['skill']}; Title: {assessment['title']}; "
                f"Technical accuracy: {technical}%; Time taken: {body.time_taken_seconds}s; "
                f"Questions: {len(qs)}."
            )
        )
        ai_text_parts: list[str] = []
        async for event in ai_chat.stream_message(msg):
            if hasattr(event, "content"):
                ai_text_parts.append(event.content)
        ai_text = "".join(ai_text_parts)
        import json
        import re

        m = re.search(r"\{.*\}", ai_text, re.S)
        ai_json = json.loads(m.group(0)) if m else {}
        comm = float(ai_json.get("communication", 70))
        prob = float(ai_json.get("problem_solving", technical))
        feedback = ai_json.get("feedback", "Good attempt — keep practicing.")
    except Exception as exc:
        logger.warning("AI scoring failed, fallback. %s", exc)
        comm = max(60.0, technical - 5)
        prob = technical
        feedback = "Automatic evaluation unavailable; using heuristic scoring."

    profile = user.get("profile") or {}
    # Blend with existing scores (running average)
    n_prev = len(profile.get("completed_assessments", []))
    def blend(prev, new):
        return round((prev * n_prev + new) / (n_prev + 1), 1)

    profile["technical_score"] = blend(profile.get("technical_score", 0), technical)
    profile["communication_score"] = blend(profile.get("communication_score", 0), comm)
    profile["problem_solving_score"] = blend(profile.get("problem_solving_score", 0), prob)
    profile["reliability_score"] = profile.get("reliability_score", 80)
    # Ensure skill from assessment is in skill list
    skill_name = assessment["skill"]
    skills = set(profile.get("skills", []))
    skills.add(skill_name)
    profile["skills"] = list(skills)
    completed = set(profile.get("completed_assessments", []))
    completed.add(body.assessment_id)
    profile["completed_assessments"] = list(completed)
    profile["overall_score"] = round(
        0.5 * profile["technical_score"]
        + 0.2 * profile["communication_score"]
        + 0.2 * profile["problem_solving_score"]
        + 0.1 * profile["reliability_score"],
        1,
    )
    profile["badge"] = compute_badge(profile["overall_score"])

    await db.users.update_one({"id": user["id"]}, {"$set": {"profile": profile}})

    return {
        "technical_score": technical,
        "communication_score": comm,
        "problem_solving_score": prob,
        "overall_score": profile["overall_score"],
        "badge": profile["badge"],
        "feedback": feedback,
        "correct_count": correct,
        "total_questions": len(qs),
    }


# ---------------------------------------------------------------------------
# Chat (1:1 messages)
# ---------------------------------------------------------------------------

def thread_id(a: str, b: str) -> str:
    return "-".join(sorted([a, b]))


@api_router.get("/chat/threads")
async def list_threads(user=Depends(current_user)):
    cursor = db.chat_messages.find(
        {"$or": [{"from_user_id": user["id"]}, {"to_user_id": user["id"]}]},
        {"_id": 0},
    ).sort("created_at", -1)
    threads: dict = {}
    async for m in cursor:
        other = m["to_user_id"] if m["from_user_id"] == user["id"] else m["from_user_id"]
        if other in threads:
            continue
        other_doc = await db.users.find_one({"id": other}, {"_id": 0, "password_hash": 0})
        if not other_doc:
            continue
        threads[other] = {
            "other_user": public_user(other_doc),
            "last_message": m["text"],
            "last_at": m["created_at"].isoformat() if isinstance(m["created_at"], datetime) else m["created_at"],
        }
    return list(threads.values())


@api_router.get("/chat/{other_id}")
async def get_thread(other_id: str, user=Depends(current_user)):
    tid = thread_id(user["id"], other_id)
    cursor = db.chat_messages.find({"thread_id": tid}, {"_id": 0}).sort("created_at", 1)
    msgs = await cursor.to_list(500)
    for m in msgs:
        if isinstance(m.get("created_at"), datetime):
            m["created_at"] = m["created_at"].isoformat()
    return msgs


@api_router.post("/chat")
async def send_chat(body: ChatMessageCreate, user=Depends(current_user)):
    tid = thread_id(user["id"], body.to_user_id)
    msg = {
        "id": str(uuid.uuid4()),
        "thread_id": tid,
        "from_user_id": user["id"],
        "to_user_id": body.to_user_id,
        "text": body.text,
        "created_at": datetime.now(timezone.utc),
    }
    await db.chat_messages.insert_one(msg)
    msg.pop("_id", None)
    msg["created_at"] = msg["created_at"].isoformat()
    return msg


# ---------------------------------------------------------------------------
# AI Chatbot Assistant
# ---------------------------------------------------------------------------

@api_router.post("/chatbot")
async def chatbot(body: ChatBotMessage, user=Depends(current_user)):
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"bot-{user['id']}",
            system_message=(
                "You are 'Match', the friendly AI assistant inside the SkillMatch AI mobile app. "
                "Help users (clients and freelancers) understand AI skill verification, find good matches, "
                "post projects, prepare for assessments, and use the platform effectively. "
                "Be concise (2-4 short sentences), warm, and practical. Never invent fake data."
            ),
        ).with_model("anthropic", "claude-sonnet-4-6")

        # Replay history as user messages (simple approach)
        prior = "\n".join(f"{t['role']}: {t['content']}" for t in body.history[-6:] if t.get("content"))
        full = (prior + "\n" if prior else "") + f"user: {body.message}"
        msg = UserMessage(text=full)

        out_parts: list[str] = []
        async for ev in chat.stream_message(msg):
            if hasattr(ev, "content"):
                out_parts.append(ev.content)
        return {"reply": "".join(out_parts).strip() or "Sorry, I had trouble responding. Try again?"}
    except Exception as exc:
        logger.exception("chatbot failed")
        return {"reply": f"I'm having trouble reaching my AI brain right now ({exc.__class__.__name__}). Please try again."}


# ---------------------------------------------------------------------------
# Seed data
# ---------------------------------------------------------------------------

SEED_ASSESSMENTS: list[dict] = [
    {
        "id": "web-dev-basics",
        "title": "Web Development Fundamentals",
        "category": "Engineering",
        "skill": "Web Development",
        "description": "MCQ test covering HTML, CSS, JavaScript, and React fundamentals.",
        "duration_minutes": 12,
        "questions": [
            {"question": "Which hook lets you run side effects in React?", "options": ["useState", "useEffect", "useMemo", "useRef"], "correct_index": 1},
            {"question": "CSS property for flex items to fill available space?", "options": ["flex-grow", "flex-basis", "flex-shrink", "flex-wrap"], "correct_index": 0},
            {"question": "What does the 'defer' attribute do on a script tag?", "options": ["Runs immediately", "Runs after HTML parsing", "Runs before HTML parsing", "Loads asynchronously and runs immediately"], "correct_index": 1},
            {"question": "HTTP status code for 'Created' resource?", "options": ["200", "201", "204", "301"], "correct_index": 1},
            {"question": "Which is NOT a JavaScript primitive?", "options": ["string", "number", "object", "boolean"], "correct_index": 2},
            {"question": "In React, what re-renders a component?", "options": ["State or props change", "DOM change only", "CSS change", "Network request"], "correct_index": 0},
        ],
    },
    {
        "id": "ai-ml-basics",
        "title": "AI / Machine Learning Aptitude",
        "category": "AI / ML",
        "skill": "Machine Learning",
        "description": "Concepts of supervised learning, neural nets, and model evaluation.",
        "duration_minutes": 15,
        "questions": [
            {"question": "Which is a supervised learning task?", "options": ["Clustering customers", "Predicting house prices", "Dimensionality reduction", "Anomaly detection"], "correct_index": 1},
            {"question": "Loss function commonly used for classification?", "options": ["MSE", "Cross-entropy", "MAE", "Huber"], "correct_index": 1},
            {"question": "What does overfitting mean?", "options": ["Model memorizes training data", "Model underperforms on training", "Too little data", "Wrong feature scaling"], "correct_index": 0},
            {"question": "Transformer architecture relies on?", "options": ["Convolutions", "Recurrence", "Self-attention", "Decision trees"], "correct_index": 2},
            {"question": "Best metric for imbalanced classification?", "options": ["Accuracy", "F1-Score", "Mean", "R²"], "correct_index": 1},
        ],
    },
    {
        "id": "graphic-design",
        "title": "Graphic Design Principles",
        "category": "Design",
        "skill": "Graphic Design",
        "description": "Color theory, typography, and visual hierarchy basics.",
        "duration_minutes": 10,
        "questions": [
            {"question": "Which is a serif typeface?", "options": ["Helvetica", "Georgia", "Futura", "Roboto"], "correct_index": 1},
            {"question": "Color model used for printing?", "options": ["RGB", "HSL", "CMYK", "HEX"], "correct_index": 2},
            {"question": "Rule of thirds is used to?", "options": ["Choose colors", "Balance composition", "Pick fonts", "Compress files"], "correct_index": 1},
            {"question": "Vector graphics are best for?", "options": ["Photos", "Logos", "Video", "GIFs"], "correct_index": 1},
            {"question": "Kerning refers to?", "options": ["Letter spacing", "Line height", "Color contrast", "Margin"], "correct_index": 0},
        ],
    },
    {
        "id": "video-editing",
        "title": "Video Editing Assignment",
        "category": "Media",
        "skill": "Video Editing",
        "description": "Editing flow, codecs, and color grading basics.",
        "duration_minutes": 10,
        "questions": [
            {"question": "Common delivery codec for web?", "options": ["ProRes", "H.264", "DNxHD", "RAW"], "correct_index": 1},
            {"question": "J-cut means?", "options": ["Audio leads next shot", "Video leads next audio", "Hard cut", "Cross dissolve"], "correct_index": 0},
            {"question": "Frame rate for cinematic feel?", "options": ["24fps", "30fps", "60fps", "120fps"], "correct_index": 0},
            {"question": "LUT is used for?", "options": ["Audio mixing", "Color grading", "Subtitles", "Compression"], "correct_index": 1},
        ],
    },
]


SEED_FREELANCERS = [
    {
        "name": "Ananya Sharma",
        "email": "ananya.demo@skillmatch.ai",
        "profile": {
            "skills": ["Web Development", "React", "Node.js", "MongoDB"],
            "experience_years": 5,
            "bio": "MERN stack developer with a love for accessibility and clean APIs.",
            "hourly_rate": 45,
            "availability": "available",
            "avatar_url": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400",
            "technical_score": 92, "communication_score": 88, "problem_solving_score": 90, "reliability_score": 95,
            "avg_rating": 4.8, "review_count": 27, "completed_projects": 31, "response_speed": 92,
            "completed_assessments": ["web-dev-basics"],
        },
    },
    {
        "name": "Rohan Mehta",
        "email": "rohan.demo@skillmatch.ai",
        "profile": {
            "skills": ["Machine Learning", "Python", "AI Chatbots", "PyTorch"],
            "experience_years": 4,
            "bio": "ML engineer building LLM-powered chatbots and recommendation systems.",
            "hourly_rate": 60,
            "availability": "available",
            "avatar_url": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400",
            "technical_score": 95, "communication_score": 82, "problem_solving_score": 94, "reliability_score": 88,
            "avg_rating": 4.9, "review_count": 19, "completed_projects": 22, "response_speed": 85,
            "completed_assessments": ["ai-ml-basics"],
        },
    },
    {
        "name": "Priya Patel",
        "email": "priya.demo@skillmatch.ai",
        "profile": {
            "skills": ["Graphic Design", "Branding", "Illustrator", "Figma"],
            "experience_years": 6,
            "bio": "Brand designer crafting identities for early-stage startups.",
            "hourly_rate": 38,
            "availability": "busy",
            "avatar_url": "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400",
            "technical_score": 86, "communication_score": 90, "problem_solving_score": 84, "reliability_score": 92,
            "avg_rating": 4.7, "review_count": 41, "completed_projects": 48, "response_speed": 78,
            "completed_assessments": ["graphic-design"],
        },
    },
    {
        "name": "Aman Verma",
        "email": "aman.demo@skillmatch.ai",
        "profile": {
            "skills": ["Video Editing", "Premiere Pro", "DaVinci Resolve", "Motion Graphics"],
            "experience_years": 3,
            "bio": "Story-first video editor for YouTube creators and SaaS brands.",
            "hourly_rate": 30,
            "availability": "available",
            "avatar_url": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400",
            "technical_score": 78, "communication_score": 80, "problem_solving_score": 76, "reliability_score": 85,
            "avg_rating": 4.5, "review_count": 14, "completed_projects": 17, "response_speed": 70,
            "completed_assessments": ["video-editing"],
        },
    },
    {
        "name": "Neha Kapoor",
        "email": "neha.demo@skillmatch.ai",
        "profile": {
            "skills": ["Web Development", "Next.js", "TypeScript", "AWS"],
            "experience_years": 7,
            "bio": "Full-stack engineer scaling production apps on serverless.",
            "hourly_rate": 70,
            "availability": "available",
            "avatar_url": "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=400",
            "technical_score": 90, "communication_score": 85, "problem_solving_score": 88, "reliability_score": 90,
            "avg_rating": 4.9, "review_count": 53, "completed_projects": 62, "response_speed": 88,
            "completed_assessments": ["web-dev-basics"],
        },
    },
    {
        "name": "Karan Singh",
        "email": "karan.demo@skillmatch.ai",
        "profile": {
            "skills": ["Machine Learning", "Data Science", "Python", "NLP"],
            "experience_years": 2,
            "bio": "Junior ML engineer focused on NLP and search systems.",
            "hourly_rate": 25,
            "availability": "available",
            "avatar_url": "https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=400",
            "technical_score": 68, "communication_score": 72, "problem_solving_score": 70, "reliability_score": 75,
            "avg_rating": 4.3, "review_count": 8, "completed_projects": 9, "response_speed": 65,
            "completed_assessments": ["ai-ml-basics"],
        },
    },
]


SEED_PROJECTS = [
    {
        "title": "MERN developer for AI chatbot dashboard",
        "description": "Build a chatbot management dashboard with React + Node.js + MongoDB. Integrate Claude API.",
        "required_skills": ["React", "Node.js", "MongoDB", "AI Chatbots"],
        "budget": 2500,
        "category": "Engineering",
        "duration_weeks": 6,
    },
    {
        "title": "Brand identity & logo design for SaaS startup",
        "description": "Looking for a designer to create our brand kit, logo, and Figma component library.",
        "required_skills": ["Graphic Design", "Branding", "Figma"],
        "budget": 1200,
        "category": "Design",
        "duration_weeks": 3,
    },
]


async def seed():
    # Assessments
    if await db.assessments.count_documents({}) == 0:
        await db.assessments.insert_many([dict(a) for a in SEED_ASSESSMENTS])
        logger.info("Seeded assessments: %d", len(SEED_ASSESSMENTS))

    # Demo client
    demo_client_email = "client@skillmatch.ai"
    if not await db.users.find_one({"email": demo_client_email}):
        cid = str(uuid.uuid4())
        await db.users.insert_one({
            "id": cid,
            "email": demo_client_email,
            "name": "Demo Client",
            "role": "client",
            "password_hash": hash_password("Test@123"),
            "created_at": datetime.now(timezone.utc),
            "profile": {},
        })
        # Seed projects under this client
        for p in SEED_PROJECTS:
            proj = Project(client_id=cid, client_name="Demo Client", **p).dict()
            await db.projects.insert_one(proj)
        logger.info("Seeded demo client + projects")

    # Demo freelancer (logged-in test account)
    demo_fl_email = "freelancer@skillmatch.ai"
    if not await db.users.find_one({"email": demo_fl_email}):
        fid = str(uuid.uuid4())
        await db.users.insert_one({
            "id": fid,
            "email": demo_fl_email,
            "name": "Demo Freelancer",
            "role": "freelancer",
            "password_hash": hash_password("Test@123"),
            "created_at": datetime.now(timezone.utc),
            "profile": FreelancerProfile(
                skills=["Web Development"],
                bio="New on SkillMatch — ready to take assessments!",
                hourly_rate=20,
                avatar_url="https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=400",
            ).dict(),
        })
        logger.info("Seeded demo freelancer")

    # Sample freelancers
    for f in SEED_FREELANCERS:
        if await db.users.find_one({"email": f["email"]}):
            continue
        prof = FreelancerProfile().dict()
        prof.update(f["profile"])
        prof["overall_score"] = round(
            0.5 * prof["technical_score"]
            + 0.2 * prof["communication_score"]
            + 0.2 * prof["problem_solving_score"]
            + 0.1 * prof["reliability_score"],
            1,
        )
        prof["badge"] = compute_badge(prof["overall_score"])
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": f["email"],
            "name": f["name"],
            "role": "freelancer",
            "password_hash": hash_password("Test@123"),
            "created_at": datetime.now(timezone.utc),
            "profile": prof,
        })
    logger.info("Seed complete")


@app.on_event("startup")
async def on_startup():
    try:
        await seed()
    except Exception as exc:  # noqa: BLE001
        logger.exception("Seed error: %s", exc)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


@api_router.get("/")
async def root():
    return {"app": "SkillMatch AI", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
