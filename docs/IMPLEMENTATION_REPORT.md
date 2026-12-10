# PrepAI — Implementation Report (Master Implementation Prompt)

Branch: `docker-sandbox-postgres` · Database: PostgreSQL `prep_ai` (localhost:5432) · Tests: **33 / 33 passing** (`npm test`) · Frontend build: clean (`npx vite build`).

No LLM was installed or downloaded. The AI Tutor uses the free tier of Groq's hosted API (see section 6); every other module stays rule-based and says so in the UI.

## 1. Fully implemented

| Area | What was done | How it was verified |
|---|---|---|
| **PostgreSQL** | `pg` connection pool; the password lives only in `.env` (git-ignored) and is redacted from errors and logs. Numbered, additive, advisory-locked migrations 1–4 are recorded in `schema_migrations`. The existing SQLite data was imported without loss (508 rows compared). No `DROP`/reset was ever run against `prep_ai`. | API tests run in a throw-away `prepai_test_<hex>` schema; reconnect, idempotent-migration and rollback tests |
| **Docker code execution** | C/C++ (`gcc:latest`), Python, Node and Java each run in a fresh container: `--network none`, read-only root, tmpfs work dir, all capabilities dropped, `no-new-privileges`, uid 65534, and PID, CPU, memory, file-size and open-file limits. Only the submitted code is streamed in; the project is never mounted. Statuses: Accepted, Wrong Answer, Compilation Error, Runtime Error, Time Limit Exceeded, Memory Limit Exceeded and Internal Execution Error. Hidden tests are never sent to the browser. | 36 sandbox checks plus API tests (hidden test inputs and outputs are never returned) |
| **Coding bank** | **100 distinct problems**: 29 easy, 51 medium, 20 hard, across 21 topics (arrays, strings, hashing, two pointers, sliding window, searching, sorting, linked lists, stacks, queues, heaps, trees, BST, tries, graphs, DP, greedy, backtracking, bit manipulation, math, matrices). Each has a statement, input/output formats, constraints, sample tests with a worked explanation, ≥ 3 hidden tests (many large and randomised), a solution explanation and complexity. Expected outputs come from reference solutions. | `coding-bank.test.js` checks every hand-computed sample answer against the reference solution. Ten independently written Python, C++ and C solutions for the trickiest formats pass every sample and hidden test in the sandbox |
| **Coding UI** | Topic, difficulty and progress (solved / attempted / not solved) filters, title search, "showing X of Y", sample explanations; run, submit and per-test results; submission history saved in PostgreSQL | Browser |
| **Dark / light theme** | Sun/Moon toggle on every page. The choice is saved per user (`profiles.theme`, migration 2) and in the browser; the theme is applied before first paint, so there is no flash. Light mode is clean white with navy text; dark mode is navy. Charts, code blocks, modals and `<select>` dropdowns are readable in both. | Browser: persisted to the server, restored after reload |
| **Company dropdown** | Native `<option>`/`<optgroup>` now use theme colours. They were white-on-white before. | Computed styles checked in both themes |
| **Explanation Library** | Removed from the Revision UI only; the data and the `/assessments/library` API are untouched | Browser |
| **Resume upload** | PDF **and DOCX** (mammoth). Validation: extension + MIME, magic bytes, 5 MB limit (413), empty-file check, clear message for legacy `.doc`. Real upload progress bar (XHR). Originals are stored privately on disk under random names (owner-only download, `nosniff`, `no-store`). Metadata is in PostgreSQL (`mime_type`, `file_kind`, `storage_key`, `sha256`; migration 4). Duplicate files are detected. A new upload **replaces** the current resume while older versions stay in history; deleting a version deletes its file. | API test: DOCX round-trip is byte-identical, another user gets 404, duplicate gives 409, `.doc` gives 400, fake DOCX gives 400, oversize gives 413 |
| **Resume analysis** | Extracted skills, education, projects, experience, **internships** (only entries the resume itself labels as such), sections and structure, missing information and improvement suggestions, plus role and JD matching. Nothing is invented: every item comes from the parsed text. | API tests |
| **Mock interview** | Uses the latest resume by default: about a third of a "mixed"/"role" interview, and all of a "resume"/"project" one, comes from the candidate's own projects, skills and experience. **Rule-based follow-up questions** are inserted after an answer that misses key points or lacks a concrete example (at most 2 per interview, never a follow-up of a follow-up). Without a resume, the setup screen asks for an upload and the resume categories are disabled. Labelling is honest ("no AI model configured… rule-based evaluator"). Saved in PostgreSQL. | API test (follow-up insertion, contiguous ordering, limit) |
| **Aptitude & technical banks** | Aptitude: **154** questions in 5 sections, each with ≥ 25 (Quantitative, Logical, Verbal, Data Interpretation and a new Analytical Reasoning section). Technical: **320** questions in 14 subjects. Programming, DSA, DBMS, OS, CN, OOP, Software Engineering and a new **Cybersecurity** subject have 25 each; SQL, Web, Python, Java, C and C++ have 20 each. Every question has 4 distinct options, a key and an explanation. Answer positions are deterministically shuffled so the key is not always "B". New banks are added once, never modifying or duplicating existing rows. | `question-bank.test.js` |
| **Study planner** | Weighted by real assessment, coding, interview and resume data; it says "not enough data yet" instead of inventing scores. **Fixed:** "today" now follows the student's own time zone (it was UTC, a day behind in IST before 05:30). | Browser |
| **Dashboard / analytics** | All figures come from the database; empty states say "insufficient data" rather than showing zeros | API test + browser |
| **Session robustness** | **Fixed:** a brief API outage or restart no longer logs the user out. Only a real 401/403 ends the session. | Browser: restarted the API mid-session |
| **Doubt solver (AI Tutor)** | Preserved. Without an LLM it returns retrieval results from the PrepAI bank and says so — no canned "AI" answers | API test |

## 2. Partially implemented

- **Interview evaluation and follow-ups** are rule-based: key-point coverage, TF-IDF relevance, structure and clarity. They are deterministic and show their evidence, but they do not understand meaning the way an LLM would. When an LLM is configured later, the existing code paths use it automatically.
- **Time zone handling** was fixed for the planner. Streak and gamification day boundaries still use UTC.
- **Scanned (image-only) PDFs** are rejected with a clear message; there is no OCR.

## 3. Not implemented (by decision)

- **LLM for modules other than the AI Tutor**: excluded by the brief. Only the tutor (including resume questions) uses the hosted LLM; see section 6.
- **Legacy `.doc` (Word 97-2003)** uploads: rejected with a message asking for DOCX or PDF.

## 4. Decisions and open items

- **258 question rows seeded during development (ids 214–471) — fixed, with your approval, by updating in place.** While bank 2 was being written, the dev server's file watcher seeded an intermediate version. That version had 6 repeated question stems and unshuffled options, and 3 questions were skipped as duplicates of bank 1. The fix ran in a single transaction after a dry run. Every row matched the corrected bank. For the 252 unrenamed rows, the option set and the correct answer's text were confirmed unchanged; only the option order and key index moved. 239 rows changed; the other 19 were already correct. The 6 repeated stems were rewritten, and the 3 replacement questions were inserted as new rows (ids 472–474). Nothing referenced these rows, and nothing was deleted. Active totals are now aptitude 154 and technical 320, with keys spread 64 / 65 / 74 / 58 across positions A–D.
- `npm audit` reports one high-severity advisory in **zod** (< 4.6.6). It predates this work; fixing it means a major-version upgrade of zod across all route schemas.
- Test accounts created during browser checks (all `@prepai.test`): ids 5, 6 and 7. They can be removed from Admin → Students.

## 5. Database changes (all additive)

| Migration | Change |
|---|---|
| 1 | Full schema (PostgreSQL port of the SQLite schema) |
| 2 | `profiles.theme` (nullable) |
| 3 | `coding_problems.sample_explanation` (nullable) |
| 4 | `resumes.mime_type`, `file_kind`, `storage_key`, `sha256`, `page_count` (nullable; older resumes keep their text, with no stored original) |

Seeding only inserts missing coding problems (by slug) and applies each MCQ bank once (recorded in `settings`), skipping rows that already exist.

## 6. Free-tier LLM for the AI Tutor and resume-personalised questions

- **Provider and model:** Groq, `openai/gpt-oss-120b`, through the tutor's existing `TUTOR_LLM_*` settings in `.env`. The key stays server-side, `.env` is git-ignored, and the key appears in no source file or frontend build. Other modules use the separate, unset `LLM_*` settings, so their behaviour is unchanged.
- **Free tier (Groq rate-limits page, checked 10 Dec 2026):** this model is on the Free plan at 30 requests/min, 1,000 requests/day, 8,000 tokens/min and 200,000 tokens/day. On a 429 the client now waits for Groq's `retry-after` (up to 15 s). Tutor history sent to the model is clipped to 1,500 characters per message to stay within the per-minute token limit.
- **Resume questions:** the "My resume questions" mode in the AI Tutor generates 6 questions from the latest resume. They cover project technologies, architecture, challenges and decisions; listed skills; and internships or experience if present. Difficulty follows the level the resume shows. Each question must name the resume item it is based on, and any question whose basis is not in the resume is discarded. Questions the tutor already asked the student are passed as ones to avoid, and near-duplicates are filtered out. Contact details are never sent to the model. Without the LLM, the tutor falls back to clearly labelled template questions.
- **Tutor with resume context:** every tutor mode receives a compact summary of the resume, so answers can refer to the student's own projects and skills. When the student answers a question in resume mode, the feedback ends with an answer outline that uses [placeholders] for details the student has not given.
- **Limits:** grounding is enforced on what each question is based on, but the model's wording and feedback are guided by prompts, not guaranteed. The Mock Interview module was deliberately left unchanged, so it still uses its own rule-based and template questions.
