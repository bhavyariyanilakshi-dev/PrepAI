# PrepAI – AI-Powered Placement Preparation & Career Readiness Platform

PrepAI helps college students, graduates and job seekers prepare for campus/off-campus placements:
aptitude, technical subjects, coding, AI mock interviews with a robot interviewer, resume analysis,
personalised study plans, skill-gap/career recommendations and percentage-based analytics.

- **Frontend:** React 18 + Vite + Tailwind (the original PrepAI UI, now connected to a real API)
- **Backend:** Node.js + Express (`server/`)
- **Database:** SQLite (via `sql.js`, no native build tools needed) — one file, `server/data/prepai.sqlite`
- **AI:** optional OpenAI-compatible LLM (free local **Ollama** works), plus deterministic NLP/algorithms that work with no API key

See **[docs/COMPLETION_REPORT.md](docs/COMPLETION_REPORT.md)** for the full audit, feature status, AI/ML and testing report.

---

## 1. Requirements

| Tool | Needed for |
|---|---|
| **Node.js 20 or newer** (22 LTS recommended) | everything |
| Python 3 | running Python solutions in Coding Practice (local runner) |
| JDK 17+ (`javac`, `java`) | Java solutions (local runner) |
| GCC / G++ (MinGW-w64 on Windows) | C / C++ solutions (local runner) |
| Chrome or Edge | voice answers (speech-to-text) in AI interviews |
| *(optional)* [Ollama](https://ollama.com) or an LLM API key | AI-generated questions, LLM interview evaluation, AI tutor answers |

Languages whose compiler is missing are simply marked "not installed on server" in the editor.

## 2. Setup

```bash
npm install
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
```

Edit `.env` — at minimum set `JWT_SECRET` to a long random string. To enable AI features for free:

```bash
# install Ollama from https://ollama.com, then:
ollama pull llama3.1:8b
# and in .env:
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.1:8b
```

## 3. Run (development)

```bash
npm run dev
```

This starts the API on http://localhost:4000 and the web app on **http://localhost:5173** (Vite proxies `/api`).
You can also run them separately: `npm run server` and `npm run web`.

On first start the server creates the database, seeds the question banks (213 MCQs, 12 coding problems,
35 interview questions) and creates the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`
(default `admin@prepai.local` / `Admin@12345` — **change it**). Existing data is never reset.

## 4. Tests

```bash
npm test
```

Runs the scoring unit tests and the end-to-end API workflow test (in-memory database): auth, password reset,
assessments with partial/0%/100%/negative marking, coding execution (Python/JS/C/C++/Java, compile/runtime/TLE),
interviews, resume PDF analysis, planner, tutor, analytics/reports, admin authorisation and persistence.

## 5. Adding your previous-year placement papers

Log in as admin → **Admin → Import papers**. Paste or load CSV/JSON (template button provided), click
**Validate**, then **Import**. Tag rows with `company`, `year` and `is_previous_year=yes` so students can practise
them under *Assessments → Company practice* or with *Previous-year questions only*.

## 6. Production build & deployment

```bash
npm run build                 # builds the React app into dist/
NODE_ENV=production npm start # Express serves the API and dist/ on PORT
```

(Windows PowerShell: `$env:NODE_ENV="production"; npm start`.)

Deployment checklist:
1. Set `NODE_ENV=production`, a strong `JWT_SECRET`, `APP_URL`, `CORS_ORIGINS` and a new `ADMIN_PASSWORD`.
2. **Code execution:** set `EXECUTOR=docker` (Docker installed on the server; images `python:3.12-slim`,
   `node:22-slim`, `eclipse-temurin:21-jdk`, `gcc:14` are pulled on first use) or `EXECUTOR=judge0` with `JUDGE0_URL`.
   The local runner is refused in production.
3. Set `DEV_SHOW_RESET_LINK=false` and connect an email provider for password-reset links (not included).
4. Keep `server/data/` on persistent storage and back up `prepai.sqlite` regularly.
5. Put the app behind HTTPS (e.g. Nginx/Caddy reverse proxy, or a PaaS such as Render/Railway with a persistent disk).

## 7. Project structure

```
server/
  index.js, app.js        API entry + Express app
  db.js                   SQLite connection, migrations, persistence
  scoring.js              central percentage scoring (configurable weights)
  nlp.js                  tokeniser, TF-IDF, skill dictionaries, resume parser
  routes/                 auth, profile, assessments, coding, interview, resume, planner, tutor, insights, admin
  services/               llm, executor, interviewEngine, resumeAnalyzer, analytics, career, planner, gamification
  seed/                   question banks, coding problems, interview questions, job-role profiles
  tests/                  node:test unit + integration tests
src/app/
  components/             pages (Dashboard, Assessments, Coding, Interview, RobotInterviewer, …)
  lib/                    api client, auth context, speech (TTS/STT)
src/assets/robot-interviewer.png   the provided robot reference image
```
