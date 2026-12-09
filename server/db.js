// PrepAI database layer — PostgreSQL (via node-postgres).
//
// Connection: DATABASE_URL in .env (e.g. postgres://postgres:<password>@localhost:5432/prep_ai). The password is
// only ever read from the environment; it is never logged.
//
// The helpers keep the call style the routes were written against:
//   all(sql, params) -> rows[]     get(sql, params) -> row | null     run(sql, params) -> { lastInsertRowid, changes }
//   transaction(async () => { ... })  — every query inside runs on one client between BEGIN/COMMIT (ROLLBACK on error)
// Parameters may be positional (`?`) or named (`@name` with an object); both are rewritten to $1, $2 … and sent as
// bound parameters (never string-interpolated).
//
// Schema changes are applied through numbered, additive migrations recorded in schema_migrations, under an advisory
// lock so two server processes cannot migrate at once. Migrations only CREATE / ADD — they never drop or rewrite data.
//
// Timestamps are stored as UTC text 'YYYY-MM-DD HH24:MI:SS' (the format the app and its existing data already use).
import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';

// COUNT/SUM return int8 and AVG/ROUND return numeric; both arrive as strings by default — the app expects numbers.
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
// DATE values (e.g. from date(created_at)) stay 'YYYY-MM-DD' strings instead of JS Date objects.
pg.types.setTypeParser(1082, (v) => v);

let pool = null;
const txStore = new AsyncLocalStorage();

/** SQL expression for "now" in the app's timestamp format (UTC). */
export const NOW = 'utc_now_text()';

/**
 * Connect and apply pending migrations.
 * @param {{connectionString?: string, schema?: string}} [opts] schema: optional search_path (used by the test suite
 *   to work in its own throw-away schema instead of the real tables).
 */
export async function openDatabase({ connectionString = process.env.DATABASE_URL, schema } = {}) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Add DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/prep_ai to .env');
  }
  if (schema && !/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Invalid schema name');
  if (pool) await pool.end();
  pool = new pg.Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 10),
    options: schema ? `-c search_path=${schema}` : undefined,
  });
  pool.on('error', (e) => console.error('[db] idle client error:', e.message));
  try {
    await pool.query('SELECT 1');
  } catch (e) {
    const p = pool; pool = null; await p.end().catch(() => {});
    throw new Error(`Could not connect to PostgreSQL (${e.code || 'error'}): ${redact(e.message, connectionString)}`);
  }
  await migrate();
  return pool;
}

export async function closeDatabase() {
  if (pool) { const p = pool; pool = null; await p.end(); }
}

function redact(msg, url) {
  try { const pw = decodeURIComponent(new URL(url).password || ''); return pw ? String(msg).split(pw).join('***') : String(msg); } catch { return String(msg); }
}

function client() {
  const c = txStore.getStore() || pool;
  if (!c) throw new Error('Database is not open');
  return c;
}

function normalize(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

/** Rewrite `?` / `@name` placeholders (outside string literals) to $n and build the values array. */
export function toPg(sql, params) {
  if (params === undefined || params === null) return { text: sql, values: [] };
  const named = !Array.isArray(params);
  const values = [];
  const slots = new Map();
  let out = '';
  let pos = 0;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") { // skip string literal ('' is an escaped quote)
      let j = i + 1;
      while (j < sql.length) { if (sql[j] === "'") { if (sql[j + 1] === "'") { j += 2; continue; } break; } j++; }
      out += sql.slice(i, j + 1); i = j; continue;
    }
    if (!named && ch === '?') { values.push(normalize(params[pos++])); out += `$${values.length}`; continue; }
    if (named && ch === '@' && /[A-Za-z_]/.test(sql[i + 1] || '')) {
      let j = i + 1; while (j < sql.length && /\w/.test(sql[j])) j++;
      const name = sql.slice(i + 1, j);
      if (!slots.has(name)) { values.push(normalize(params[name])); slots.set(name, values.length); }
      out += `$${slots.get(name)}`; i = j - 1; continue;
    }
    out += ch;
  }
  return { text: out, values };
}

export async function all(sql, params) {
  const { text, values } = toPg(sql, params);
  return (await client().query(text, values)).rows;
}
export async function get(sql, params) {
  return (await all(sql, params))[0] || null;
}
export async function run(sql, params) {
  let { text, values } = toPg(sql, params);
  const insert = /^\s*INSERT\b/i.test(text) && !/\bRETURNING\b/i.test(text);
  if (insert) text += ' RETURNING *';
  const r = await client().query(text, values);
  return { lastInsertRowid: insert && r.rows[0] && r.rows[0].id !== undefined ? r.rows[0].id : null, changes: r.rowCount };
}
/** Run `fn` atomically. Nested calls join the outer transaction. */
export async function transaction(fn) {
  if (txStore.getStore()) return fn();
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const result = await txStore.run(c, fn);
    await c.query('COMMIT');
    return result;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export const json = {
  parse(v, fallback = null) {
    if (v === null || v === undefined || v === '') return fallback;
    try { return JSON.parse(v); } catch { return fallback; }
  },
  str(v) { return v === undefined || v === null ? null : JSON.stringify(v); },
};

// ---------------------------------------------------------------- migrations
// Mirrors the original SQLite schema table-for-table (same names, columns and constraints) so existing data and
// queries carry over unchanged. ids are identity columns that also accept explicit values (used by the one-time
// SQLite import, which then advances the sequences).
const migrations = [
  // 1: core schema
  `
  CREATE OR REPLACE FUNCTION utc_now_text() RETURNS text LANGUAGE sql STABLE
    AS $$ SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') $$;

  CREATE TABLE users (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin')),
    is_active INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    best_streak INTEGER NOT NULL DEFAULT 0,
    last_active_date TEXT,
    reset_token_hash TEXT,
    reset_expires TEXT,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    phone TEXT, college TEXT, degree TEXT, branch TEXT, graduation_year INTEGER, cgpa DOUBLE PRECISION,
    technical_skills TEXT, programming_languages TEXT, soft_skills TEXT, career_interests TEXT,
    target_role TEXT, linkedin TEXT, github TEXT, bio TEXT,
    daily_goal_minutes INTEGER DEFAULT 60,
    updated_at TEXT DEFAULT utc_now_text()
  );
  CREATE TABLE questions (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    category TEXT NOT NULL CHECK (category IN ('aptitude','technical')),
    section TEXT NOT NULL,
    topic TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    explanation TEXT,
    option_explanations TEXT,
    company TEXT,
    year INTEGER,
    is_previous_year INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'seed',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE INDEX idx_questions_cat ON questions(category, section, topic, difficulty);
  CREATE TABLE assessments (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    config TEXT,
    question_ids TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    time_limit_sec INTEGER,
    negative_marking DOUBLE PRECISION NOT NULL DEFAULT 0,
    marks_per_question DOUBLE PRECISION NOT NULL DEFAULT 1,
    started_at TEXT NOT NULL DEFAULT utc_now_text(),
    submitted_at TEXT,
    marks_obtained DOUBLE PRECISION, max_marks DOUBLE PRECISION, percentage DOUBLE PRECISION,
    correct INTEGER, incorrect INTEGER, unattempted INTEGER,
    time_taken_sec INTEGER,
    evaluation TEXT
  );
  CREATE INDEX idx_assess_user ON assessments(user_id, category, status);
  CREATE TABLE assessment_answers (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id),
    selected_index INTEGER,
    is_correct INTEGER,
    marks DOUBLE PRECISION,
    time_spent_sec INTEGER,
    UNIQUE(assessment_id, question_id)
  );
  CREATE TABLE bookmarks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT utc_now_text(),
    PRIMARY KEY (user_id, question_id)
  );
  CREATE TABLE coding_problems (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    topic TEXT NOT NULL,
    statement TEXT NOT NULL,
    input_format TEXT, output_format TEXT, constraints TEXT,
    sample_tests TEXT NOT NULL,
    hidden_tests TEXT NOT NULL,
    starter_code TEXT,
    solution_explanation TEXT,
    expected_time TEXT, expected_space TEXT,
    time_limit_ms INTEGER NOT NULL DEFAULT 2000,
    memory_limit_mb INTEGER NOT NULL DEFAULT 256,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE coding_submissions (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id INTEGER NOT NULL REFERENCES coding_problems(id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    code TEXT NOT NULL,
    status TEXT NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    percentage DOUBLE PRECISION NOT NULL DEFAULT 0,
    results TEXT,
    runtime_ms INTEGER,
    complexity_feedback TEXT,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE INDEX idx_sub_user ON coding_submissions(user_id, problem_id);
  CREATE TABLE interview_questions (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    category TEXT NOT NULL,
    role TEXT,
    difficulty TEXT NOT NULL DEFAULT 'medium',
    question TEXT NOT NULL,
    key_points TEXT NOT NULL,
    sample_answer TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE interviews (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_role TEXT NOT NULL,
    category TEXT NOT NULL,
    interview_type TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    duration_min INTEGER NOT NULL,
    num_questions INTEGER NOT NULL,
    resume_id INTEGER,
    status TEXT NOT NULL DEFAULT 'in_progress',
    evaluator TEXT,
    started_at TEXT NOT NULL DEFAULT utc_now_text(),
    ended_at TEXT,
    overall_percentage DOUBLE PRECISION,
    criteria TEXT, strengths TEXT, weaknesses TEXT, suggestions TEXT, recommended_topics TEXT
  );
  CREATE TABLE interview_turns (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    interview_id INTEGER NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    question TEXT NOT NULL,
    question_type TEXT,
    bank_question_id INTEGER,
    key_points TEXT,
    sample_answer TEXT,
    answer TEXT,
    answer_mode TEXT,
    scores TEXT,
    percentage DOUBLE PRECISION,
    feedback TEXT,
    evaluator TEXT,
    answered_at TEXT,
    UNIQUE(interview_id, idx)
  );
  CREATE TABLE resumes (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    version INTEGER NOT NULL,
    size_bytes INTEGER,
    text TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE resume_analyses (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_role TEXT,
    jd_text TEXT,
    overall_score DOUBLE PRECISION NOT NULL,
    result TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE study_plans (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal TEXT NOT NULL,
    target_role TEXT,
    start_date TEXT NOT NULL,
    weeks INTEGER NOT NULL,
    minutes_per_day INTEGER NOT NULL,
    basis TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT utc_now_text(),
    updated_at TEXT
  );
  CREATE TABLE study_tasks (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    topic TEXT,
    minutes INTEGER NOT NULL,
    link TEXT,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    completed_at TEXT
  );
  CREATE INDEX idx_tasks_user_date ON study_tasks(user_id, date);
  CREATE TABLE chat_sessions (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE chat_messages (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    source TEXT,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE activities (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    ref_id INTEGER,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE INDEX idx_act_user ON activities(user_id, created_at);
  CREATE TABLE badges_earned (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_key TEXT NOT NULL,
    earned_at TEXT NOT NULL DEFAULT utc_now_text(),
    PRIMARY KEY (user_id, badge_key)
  );
  CREATE TABLE notifications (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE skill_snapshots (
    id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT utc_now_text()
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // 2: per-user UI preferences (theme). Additive: existing rows keep NULL = "not chosen yet" (client default applies).
  `
  ALTER TABLE profiles ADD COLUMN IF NOT EXISTS theme TEXT CHECK (theme IN ('dark', 'light'));
  `,
  // 3: worked explanation of a coding problem's sample cases. Additive and nullable: existing problems are untouched.
  `
  ALTER TABLE coding_problems ADD COLUMN IF NOT EXISTS sample_explanation TEXT;
  `,
  // 4: resume file metadata (original stored privately on disk). Additive and nullable: resumes uploaded before
  // this migration keep their extracted text and simply have no stored original.
  `
  ALTER TABLE resumes ADD COLUMN IF NOT EXISTS mime_type TEXT;
  ALTER TABLE resumes ADD COLUMN IF NOT EXISTS file_kind TEXT;
  ALTER TABLE resumes ADD COLUMN IF NOT EXISTS storage_key TEXT;
  ALTER TABLE resumes ADD COLUMN IF NOT EXISTS sha256 TEXT;
  ALTER TABLE resumes ADD COLUMN IF NOT EXISTS page_count INTEGER;
  `,
];

async function migrate() {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    // serialise migrations across processes (released automatically at COMMIT/ROLLBACK)
    await c.query('SELECT pg_advisory_xact_lock(hashtext(current_schema() || \'.prepai_migrations\'))');
    await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`);
    const current = (await c.query('SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations')).rows[0].v;
    for (let v = current + 1; v <= migrations.length; v++) {
      try {
        await c.query(migrations[v - 1]);
      } catch (e) {
        throw new Error(`Migration ${v} failed: ${e.message}`);
      }
      await c.query(`INSERT INTO schema_migrations (version, applied_at) VALUES ($1, to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))`, [v]);
      console.log(`[db] applied migration ${v}`);
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function getSetting(key, fallback) {
  const r = await get('SELECT value FROM settings WHERE key = ?', [key]);
  return r ? json.parse(r.value, fallback) : fallback;
}
export async function setSetting(key, value) {
  await run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
}
