// PrepAI database layer — SQLite (via sql.js, pure WebAssembly: no native build step on Windows/macOS/Linux).
// The database lives in a single file (server/data/prepai.sqlite by default) and is persisted after every write.
// Schema changes are applied through numbered, additive migrations so existing records are never dropped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const initSqlJs = require('sql.js');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let SQL = null;
let db = null;
let dbFile = null;
let inTx = 0;

export async function openDatabase(file) {
  SQL = SQL || (await initSqlJs({ locateFile: (f) => require.resolve(`sql.js/dist/${f}`) }));
  dbFile = file === ':memory:' ? null : file || process.env.DB_FILE || path.join(__dirname, 'data', 'prepai.sqlite');
  if (dbFile && fs.existsSync(dbFile)) {
    db = new SQL.Database(fs.readFileSync(dbFile));
  } else {
    db = new SQL.Database();
  }
  db.run('PRAGMA foreign_keys = ON;');
  migrate();
  persist();
  return db;
}

export function persist() {
  if (!dbFile || inTx) return;
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const tmp = `${dbFile}.tmp`;
  fs.writeFileSync(tmp, Buffer.from(db.export()));
  fs.renameSync(tmp, dbFile);
}

function bindParams(params) {
  if (params === undefined) return [];
  if (Array.isArray(params)) return params.map(normalize);
  const out = {};
  for (const [k, v] of Object.entries(params)) out[`@${k}`] = normalize(v);
  return out;
}
function normalize(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

export function all(sql, params) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(bindParams(params));
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}
export function get(sql, params) {
  return all(sql, params)[0] || null;
}
export function run(sql, params) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(bindParams(params));
    stmt.step();
  } finally {
    stmt.free();
  }
  const id = db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
  const changes = db.getRowsModified();
  persist();
  return { lastInsertRowid: id, changes };
}
export function transaction(fn) {
  db.run('BEGIN');
  inTx++;
  try {
    const result = fn();
    inTx--;
    db.run('COMMIT');
    persist();
    return result;
  } catch (e) {
    inTx--;
    db.run('ROLLBACK');
    throw e;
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
const migrations = [
  // 1: core schema
  `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    phone TEXT, college TEXT, degree TEXT, branch TEXT, graduation_year INTEGER, cgpa REAL,
    technical_skills TEXT, programming_languages TEXT, soft_skills TEXT, career_interests TEXT,
    target_role TEXT, linkedin TEXT, github TEXT, bio TEXT,
    daily_goal_minutes INTEGER DEFAULT 60,
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_questions_cat ON questions(category, section, topic, difficulty);
  CREATE TABLE assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    config TEXT,
    question_ids TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    time_limit_sec INTEGER,
    negative_marking REAL NOT NULL DEFAULT 0,
    marks_per_question REAL NOT NULL DEFAULT 1,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    submitted_at TEXT,
    marks_obtained REAL, max_marks REAL, percentage REAL,
    correct INTEGER, incorrect INTEGER, unattempted INTEGER,
    time_taken_sec INTEGER,
    evaluation TEXT
  );
  CREATE INDEX idx_assess_user ON assessments(user_id, category, status);
  CREATE TABLE assessment_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id),
    selected_index INTEGER,
    is_correct INTEGER,
    marks REAL,
    time_spent_sec INTEGER,
    UNIQUE(assessment_id, question_id)
  );
  CREATE TABLE bookmarks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, question_id)
  );
  CREATE TABLE coding_problems (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE coding_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id INTEGER NOT NULL REFERENCES coding_problems(id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    code TEXT NOT NULL,
    status TEXT NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    percentage REAL NOT NULL DEFAULT 0,
    results TEXT,
    runtime_ms INTEGER,
    complexity_feedback TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_sub_user ON coding_submissions(user_id, problem_id);
  CREATE TABLE interview_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    role TEXT,
    difficulty TEXT NOT NULL DEFAULT 'medium',
    question TEXT NOT NULL,
    key_points TEXT NOT NULL,
    sample_answer TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE interviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    ended_at TEXT,
    overall_percentage REAL,
    criteria TEXT, strengths TEXT, weaknesses TEXT, suggestions TEXT, recommended_topics TEXT
  );
  CREATE TABLE interview_turns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    percentage REAL,
    feedback TEXT,
    evaluator TEXT,
    answered_at TEXT,
    UNIQUE(interview_id, idx)
  );
  CREATE TABLE resumes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    version INTEGER NOT NULL,
    size_bytes INTEGER,
    text TEXT NOT NULL,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE resume_analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_role TEXT,
    jd_text TEXT,
    overall_score REAL NOT NULL,
    result TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE study_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal TEXT NOT NULL,
    target_role TEXT,
    start_date TEXT NOT NULL,
    weeks INTEGER NOT NULL,
    minutes_per_day INTEGER NOT NULL,
    basis TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT
  );
  CREATE TABLE study_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    source TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    ref_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_act_user ON activities(user_id, created_at);
  CREATE TABLE badges_earned (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_key TEXT NOT NULL,
    earned_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, badge_key)
  );
  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE skill_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
];

function migrate() {
  db.run('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const row = db.exec('SELECT MAX(version) FROM schema_migrations');
  const current = (row[0] && row[0].values[0][0]) || 0;
  for (let v = current + 1; v <= migrations.length; v++) {
    db.run('BEGIN');
    try {
      db.exec(migrations[v - 1]);
      db.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, datetime(\'now\'))', [v]);
      db.run('COMMIT');
    } catch (e) {
      db.run('ROLLBACK');
      throw new Error(`Migration ${v} failed: ${e.message}`);
    }
  }
}

export function getSetting(key, fallback) {
  const r = get('SELECT value FROM settings WHERE key = ?', [key]);
  return r ? json.parse(r.value, fallback) : fallback;
}
export function setSetting(key, value) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
}
