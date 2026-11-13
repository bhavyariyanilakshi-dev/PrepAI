# PrepAI — Project Audit & Completion Report

Date: 13 November 2026

---

## A. Existing project audit (before changes)

| Item | Finding |
|---|---|
| Origin | Figma Make export ("Design PrepAI EdTech Platform"), package name `@figma/my-make-file` |
| Stack | React 18 + Vite 6 + Tailwind 4 + react-router 7 + recharts + shadcn/ui component kit |
| Frontend | 10 pages: Landing, Login, StudentDashboard, MockTestInterface, AITutorChat, ResumeAnalyzer, AIInterviewDashboard, StudyPlanner, Leaderboard, AdminDashboard |
| Backend | **None** — no server, API routes or business logic |
| Database | **None** |
| Authentication | **None** — the login form simply navigated to `/dashboard` |
| AI / ML | **None** — the "AI tutor" returned a canned reply after `setTimeout`; the resume analyzer showed a fixed result after 1.5 s |
| Data | All numbers hardcoded (e.g. "Welcome back, Alex", 85% avg score, JEE/NEET/SAT test names, Physics/Chemistry questions) |
| Question papers / datasets | **None present in the folder.** The master prompt mentions previously collected placement papers, but they were not part of the provided project, so they could not be preserved or imported. An import tool was built so they can be added (see §B, Admin). |

The "existing backend, database, AI integrations and question papers" described in the master prompt did not exist in the delivered folder. The work therefore kept the existing frontend, its stack and its visual identity, and **added** the backend, database, auth and AI layers underneath. Excluded competitive-exam content (JEE/NEET/SAT/Physics/Chemistry) was removed.

## B. Feature completion report

Status before → after. "Tested" = covered by `npm test` (API) and/or the headless-browser walkthrough described in §D.

| # | Feature | Before | After | Main files | Tested |
|---|---|---|---|---|---|
| 1 | Registration, login, logout, bcrypt hashing, JWT | UI only | Completed | `server/routes/auth.js`, `src/app/lib/auth.tsx`, `LoginPage.tsx` | ✅ API + browser |
| 1 | Password reset (token, 30 min, single use) | Dead link | Completed (email delivery not configured: link shown in dev mode) | `routes/auth.js`, `ResetPasswordPage` | ✅ API |
| 1 | Profile: education, skills, languages, soft skills, interests, target role, daily goal | Not implemented | Completed | `routes/profile.js`, `ProfilePage.tsx` | ✅ API + browser |
| 1 | Resume upload & management (versions, delete) | Mock | Completed | `routes/resume.js`, `ResumeAnalyzer.tsx` | ✅ API |
| 1 | Role-based access (student/admin), per-student data isolation | None | Completed | `middleware.js`, every route filters by `user_id` | ✅ API (403/404 checks) |
| 2 | Student dashboard from real data (overall %, category %, resume % separate, history, charts, strong/weak topics, recommendations, daily goal, activity, improvement) | Hardcoded | Completed | `routes/insights.js`, `StudentDashboard.tsx` | ✅ API + browser |
| 3 | Aptitude: Quant, Logical, Verbal, DI topics; difficulty; timed MCQ; randomised; instant evaluation; explanations | 5 hardcoded non-placement Qs | Completed (105 aptitude questions) | `seed/aptitude.js`, `routes/assessments.js`, `AssessmentsHub.tsx`, `MockTestInterface.tsx` | ✅ |
| 3 | Previous-year placement questions | — | Supported (filter, company tags, import). **No papers provided, so none seeded.** | `routes/admin.js` import | ✅ CSV import test |
| 3 | Company-specific aptitude practice | — | Completed: company-tagged questions (from imports) + pattern mocks (clearly labelled as not official) | `routes/assessments.js` | ✅ |
| 4 | Technical: 13 subjects, topic-wise, difficulty, randomised, explanations, history, % | — | Completed (108 technical questions) | `seed/technical.js` | ✅ |
| 4 | AI-generated technical questions | — | Implemented; **requires an LLM** (validated JSON, 4 distinct options) — returns a clear 503 otherwise | `POST /api/assessments/generate` | ✅ (no-LLM path) |
| 4 | Incorrect-answer explanations | — | "You chose X, correct is Y" + explanation + one-click "Ask the AI tutor to explain" | `MockTestInterface.tsx` | ✅ browser |
| 5 | Coding practice: 12 DSA problems, editor, 5 languages, sample + hidden tests, run/submit, partial %, history, solutions, complexity feedback | Not implemented | Completed | `seed/coding.js`, `services/executor.js`, `routes/coding.js`, `CodingPractice.tsx` | ✅ (Python, JS, C, C++, Java; compile error, runtime error, TLE) |
| 5 | Sandboxed execution | — | `docker` mode (no network, memory/CPU/pids limits, read-only FS, non-root) and `judge0` mode implemented; `local` dev runner refused in production | `services/executor.js` | ⚠️ Docker and Judge0 modes **not run in this environment** (no Docker daemon/Judge0 available); local mode tested |
| 6 | AI mock interview with the provided robot | Static dashboard | Completed | `RobotInterviewer.tsx`, `InterviewSession.tsx`, `AIInterviewDashboard.tsx`, `routes/interview.js`, `services/interviewEngine.js` | ✅ API + browser |
| 6 | Robot states (idle, listening, thinking, speaking, feedback) with subtle blink, gaze, mouth, smile, head float | — | Completed using layers cut from the original image (see §C.4) | `RobotInterviewer.tsx` | ✅ visual check of each state |
| 6 | TTS questions, STT voice answers, mic start/stop, timer, progress, end button | — | Completed (browser Web Speech APIs; STT needs Chrome/Edge) | `lib/speech.ts` | ⚠️ UI tested; real microphone/speakers not testable headlessly |
| 6 | Rubric evaluation (technical 30/25/20/15/10; separate HR rubric), per-answer feedback, better answer, final report, history & comparison | — | Completed | `scoring.js`, `interviewEngine.js` | ✅ |
| 7 | Resume analyzer: PDF text extraction, skills, education, projects, experience, structure, completeness, role compatibility, JD matching, suggestions, score, history, resume-based questions | Fake result | Completed | `services/resumeAnalyzer.js`, `nlp.js` | ✅ generated PDFs (hand-built + ReportLab) |
| 8 | Adaptive study planner (goal, role, daily/weekly tasks, weak-topic weighting, completion, pending, weekly progress, re-plan from latest results, auto-complete when activity done) | Static | Completed | `services/planner.js`, `StudyPlanner.tsx` | ✅ |
| 9 | AI learning assistant (modes, context-aware, history) | Canned replies | Completed with LLM; **without LLM** it returns TF-IDF retrieval from the explanation library and says so | `routes/tutor.js`, `AITutorChat.tsx` | ✅ (no-LLM path) |
| 10 | Skill-gap detection (profile + resume skills vs role, weak subjects/topics, plan, tracking snapshots) | — | Completed | `services/career.js`, `CareerPage.tsx` | ✅ |
| 11 | Career recommendations with readiness % | — | Completed (deterministic, documented weights) | `services/career.js` | ✅ |
| P4 | Central percentage scoring, configurable weights, normalisation over completed categories, classification bands, negative marking, partial marks | — | Completed | `server/scoring.js`, Admin → Scoring settings | ✅ 9 unit tests |
| P5 | Analytics: topic accuracy, correct/incorrect stats, time per question, averages, comparisons, trends, weekly/monthly reports, downloadable HTML (print-to-PDF) and CSV | Hardcoded charts | Completed | `routes/insights.js`, `AnalyticsPage.tsx` | ✅ |
| P6 | Admin: stats, students (activate/deactivate, role), question CRUD + search/filter/pagination, topic rename, import, coding problems, interview questions, attempt monitoring | Hardcoded | Completed | `routes/admin.js`, `AdminDashboard.tsx` | ✅ API + browser |
| P7 | Gamification: XP, levels, streaks, 13 badges, weekly challenges, milestones, leaderboard (privacy-safe names), notifications | Hardcoded | Completed | `services/gamification.js`, `Leaderboard.tsx` | ✅ |
| P12 | Bookmarks, review, explanation library, revision tests, resume versions, time analysis, reminders, search/filter, activity history | — | Completed | various | ✅ |
| P8 | Performance prediction (Random Forest) | — | **Pending — not implemented.** No labelled outcome dataset (e.g. real placement results) exists; training on invented data would produce a fabricated model. The readiness score is a transparent weighted formula instead. | — | — |

## C. AI / ML report

### C.1 What uses what

| Component | Technique | Trained model? |
|---|---|---|
| Resume parsing | Rule-based NLP: section-heading detection, regex contact extraction, dictionary skill extraction (93 technical + 11 soft skills with aliases and implications, e.g. MySQL ⇒ SQL) | No |
| Resume ↔ JD matching | TF-IDF (log-scaled TF, smoothed IDF) + cosine similarity, combined with JD skill coverage (70/30) | No |
| Resume score | Weighted rubric: structure 20, completeness 20, content quality 20, skill relevance 30, contact/length 10 | No |
| Interview evaluation (no LLM) | Evidence-based rule evaluator: key-point keyword coverage, TF-IDF relevance to question + reference, length/sentence structure, filler and hedge counts, reasoning markers, STAR markers (HR) | No |
| Interview evaluation (LLM) | LLM scores each rubric criterion 0–10 using the bank's key points and model answer; JSON validated with zod; falls back to the rule evaluator on any failure | External LLM |
| Interview questions | Question bank (role-specific first) + resume/project templates; LLM-tailored questions when configured | Bank / LLM |
| AI tutor | LLM with conversation history and the student's weak topics; otherwise TF-IDF retrieval over question explanations | External LLM / retrieval |
| Question recommendation | Content-based: unseen questions first, then previously wrong ones; revision tests from weak topics + mistakes + bookmarks | No |
| Study planner | Smooth weighted round-robin over topics weighted by `0.5 + (100 − accuracy)/100` | No |
| Skill gap / career | Weighted skill matching against 14 role profiles + assessment evidence | No |
| Coding complexity feedback | Static heuristic (loop nesting, sorting calls, recursion); labelled as an estimate | No |

### C.2 Models, datasets, training, metrics
No ML models were trained, so there are **no training datasets, train/test splits or accuracy metrics to report**. spaCy and Sentence-Transformers (suggested in the prompt) were not used because the project is JavaScript end-to-end and adding a Python ML service with large model downloads was not justified for these deterministic tasks. TF-IDF covers the matching need. Every AI-facing screen states which method produced its result.

### C.3 LLM integration
`server/services/llm.js` calls any OpenAI-compatible Chat Completions endpoint (Ollama, Groq, Gemini, OpenAI, LM Studio…). Keys live only in `.env` on the server. It uses timeouts, retries with backoff on 429/5xx, JSON-mode with fallback and zod validation. **No LLM was available in this build environment**, so LLM paths are implemented but untested end-to-end; all no-LLM fallbacks were tested.

### C.4 Robot interviewer
`src/assets/robot-interviewer.png` is the exact provided image. Because it is a single flattened picture, its facial parts are not separately animatable, so the component places small layers **cut from the same image** over the eyes and smile:
- **Eyes:** a feathered circular window per eye. Gaze is a ≤2 px shift. Blink is a 70–140 ms vertical squash of the clipped eye (like a digital face display), random every 2.5–6 s with occasional double blinks. Listening adds a 3.5% "focus" scale.
- **Mouth:** the original smile stretches up to 1.55× vertically on speech word-boundary events. Smile width varies by ±4%, and thinking flattens it slightly.
- **Head:** the whole robot floats/tilts ≤0.4° (disabled for `prefers-reduced-motion`).
- **State indicators:** coloured frame glow + pill (Ready / Listening… / Thinking… / Speaking… / Feedback ready).

The robot's colours, proportions and face are never redrawn. Each state was rendered at 2× in a headless browser and visually inspected.

## D. Testing report

| Suite | Result |
|---|---|
| `server/tests/scoring.test.js` — 0%, 100%, partial, unattempted, negative marking (incl. clamping), coding partial scoring, overall normalisation with missing categories, multiple attempts/improvement, classification bands, rubric weighting, weight validation | **9/9 pass** |
| `server/tests/api.test.js` — 16 integration scenarios (auth & validation, reset flow, insufficient-data dashboard, profile, aptitude/technical scoring + idempotent submit + ownership, bookmarks/library/revision/company tests, coding in 5 languages incl. hidden-test secrecy, compile/runtime/TLE, interviews (strong answer scores higher than weak, duplicate-answer protection, HR rubric), resume PDF upload/analysis/JD match, planner create/complete/adapt, tutor retrieval, dashboard/analytics/HTML+CSV reports/career/skill-gap/leaderboard/notifications, admin RBAC/CRUD/CSV import/weights, deactivated-account lockout, file persistence) | **16/16 pass** |
| Headless Chrome walkthrough on a fresh DB: sign-up → profile → aptitude test → result → dashboard → interview (answer + feedback) → coding submit → planner → analytics/career/tutor/leaderboard/resume → admin login & question bank → mobile (390 px) dashboard | **Pass, 0 console errors** |
| Production build (`vite build`) and TypeScript check of all new frontend code | **Pass** |

**Found and fixed during testing:** the bundled `pdf-parse` failed on standard PDFs (replaced with Mozilla `pdfjs-dist`); the blink squashed the whole image instead of just the eye (re-layered); navigation overflowed at 1400 px; logout could send the next user to the previous user's page; an Analytics card rendered a stray "0"; skills like MySQL didn't imply SQL.

**Not tested here / known limitations**
- Docker and Judge0 execution modes (no Docker daemon/Judge0 in this environment).
- LLM-backed paths (no LLM endpoint in this environment).
- Real microphone input and audible TTS (browser/OS dependent; STT works in Chrome/Edge only).
- Password-reset emails (no email provider). The link is shown on screen in development only.
- Scanned (image-only) PDFs are rejected with a clear message; OCR is not included.
- Previous-year papers: none were provided, so none are seeded.
- The JS bundle is ~870 KB (240 KB gzipped). Route-level code-splitting is a possible optimisation.

## E. Delivery

Source code (frontend + `server/`), database migrations (`server/db.js`, additive and numbered), `.env.example`, dependencies (`package.json`), setup/run/deploy instructions (`README.md`) and this report.
