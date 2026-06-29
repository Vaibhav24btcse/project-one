# SkillMatch AI — Product Requirements (MVP v1)

## Overview
Mobile-first (React Native / Expo) AI-powered freelance marketplace where clients hire freelancers based on AI-verified skills (real assessments) instead of self-claimed bios and stars.

## Tech Stack
- Frontend: Expo Router, React Native 0.81, expo-image, expo-linear-gradient, react-native-safe-area-context
- Backend: FastAPI + Motor (MongoDB), JWT auth, bcrypt password hashing
- AI: Claude Sonnet 4.6 via `emergentintegrations` + EMERGENT_LLM_KEY

## MVP Features Shipped
1. **Auth (JWT)** — Sign up / Sign in for both `client` and `freelancer` roles. Demo accounts seeded.
2. **Role-aware navigation** — Tab bar adapts: Client sees `Discover / Projects / Messages / Profile`; Freelancer sees `Dashboard / Projects / Messages / Profile`.
3. **Freelancer Profile** — Skills, bio, experience, hourly rate, availability; AI sub-scores (technical/communication/problem-solving/reliability) and overall score with badge (Beginner → Verified Expert).
4. **Project Posting** — Clients post projects with title, description, required skills, budget, category, duration.
5. **AI Skill Assessments** — 4 MCQ assessments seeded (Web Dev, AI/ML, Graphic Design, Video Editing). Submit triggers Claude-based AI scoring producing communication & problem-solving sub-scores plus feedback.
6. **Smart Matching Engine** — `/api/projects/{id}/matches` returns weighted match score (40% skill / 25% reviews / 15% experience / 10% projects / 10% response speed) with skill-overlap boost.
7. **Freelancer Detail (Client view)** — Verified skills, score breakdown, overall AI gauge, stats, message/invite CTAs, shortlist toggle.
8. **1:1 Chat** — Persistent thread between any two users.
9. **AI Chatbot Assistant ("Match")** — Streaming-capable Claude-powered assistant with suggested prompts.

## Deferred (Roadmap)
- Real-time chat via WebSocket (currently REST-polled).
- Coding-challenge & practical-assignment assessment types.
- Escrow / Stripe payments, project milestones.
- Video interviews.
- Push notifications.
- Fraud detection signals.
- Dark mode toggle (tokens are pre-defined).

## Key APIs (prefix `/api`)
- `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`
- `GET /freelancers` (filters), `GET /freelancers/{id}`, `PUT /freelancer/profile`
- `POST /projects`, `GET /projects`, `GET /projects/{id}`, `GET /projects/{id}/matches`, `POST /projects/{id}/shortlist/{fid}`
- `GET /assessments`, `GET /assessments/{id}`, `POST /assessments/submit`
- `GET /chat/threads`, `GET /chat/{otherId}`, `POST /chat`
- `POST /chatbot`

## Credentials
See `/app/memory/test_credentials.md`.
