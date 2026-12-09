// One-time, non-destructive import of PrepAI's old SQLite database into PostgreSQL.
//
//   node server/scripts/import-sqlite.js [--file server/data/prepai.sqlite] [--dry-run] [--skip-email-regex <re>]
//
// Safety:
//  * Reads the SQLite file; never modifies or deletes it (it stays as a backup).
//  * Everything is written in ONE transaction: on any error nothing is committed.
//  * Refuses to run if any user-data table in PostgreSQL already has rows (prevents double imports).
//  * Never deletes or truncates anything. Reference rows that the server already seeded into PostgreSQL
//    (admin account, question banks, coding problems, interview questions, settings) are matched — by id when the
//    natural key agrees, otherwise by natural key — and updated to the SQLite values, so changes made in the old
//    database (e.g. the admin's password, deactivated questions) carry over. All other rows are inserted with their
//    original ids; foreign keys are remapped where a reference row's id differs.
//  * Identity sequences are advanced past the imported ids afterwards. Row counts are verified before COMMIT.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import pg from 'pg';

const require = createRequire(import.meta.url);
const initSqlJs = require('sql.js');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const DRY = args.includes('--dry-run');
const FILE = path.resolve(opt('--file', path.join(__dirname, '..', 'data', 'prepai.sqlite')));
const SKIP_EMAIL = opt('--skip-email-regex', null) ? new RegExp(opt('--skip-email-regex')) : null;

// [table, naturalKey(row) | null, idColumn | null]
const REFERENCE = {
  users: (r) => String(r.email).toLowerCase(),
  questions: (r) => `${r.category}\u0000${r.question}`,
  coding_problems: (r) => r.slug,
  interview_questions: (r) => `${r.category}\u0000${r.question}`,
};
// tables that must be empty in PostgreSQL before importing (user-generated data)
const USER_DATA = ['assessments', 'assessment_answers', 'bookmarks', 'coding_submissions', 'interviews', 'interview_turns', 'resumes', 'resume_analyses',
  'study_plans', 'study_tasks', 'chat_sessions', 'chat_messages', 'activities', 'badges_earned', 'notifications', 'skill_snapshots'];
// insertion order respects foreign keys; fk: column -> referenced table whose ids may be remapped
const ORDER = [
  ['users', {}], ['profiles', { user_id: 'users' }], ['questions', { created_by: 'users' }], ['coding_problems', {}], ['interview_questions', {}], ['settings', {}],
  ['assessments', { user_id: 'users' }], ['assessment_answers', { question_id: 'questions' }], ['bookmarks', { user_id: 'users', question_id: 'questions' }],
  ['coding_submissions', { user_id: 'users', problem_id: 'coding_problems' }],
  ['interviews', { user_id: 'users' }], ['interview_turns', { bank_question_id: 'interview_questions' }],
  ['resumes', { user_id: 'users' }], ['resume_analyses', { user_id: 'users' }],
  ['study_plans', { user_id: 'users' }], ['study_tasks', { user_id: 'users' }],
  ['chat_sessions', { user_id: 'users' }], ['chat_messages', {}],
  ['activities', { user_id: 'users' }], ['badges_earned', { user_id: 'users' }], ['notifications', { user_id: 'users' }], ['skill_snapshots', { user_id: 'users' }],
];
// child rows whose parent was skipped (test accounts) are skipped too
const PARENT = { assessment_answers: ['assessment_id', 'assessments'], interview_turns: ['interview_id', 'interviews'], resume_analyses: ['resume_id', 'resumes'], study_tasks: ['plan_id', 'study_plans'], chat_messages: ['session_id', 'chat_sessions'] };

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set in .env'); process.exit(1); }
if (!fs.existsSync(FILE)) { console.error(`SQLite file not found: ${FILE}`); process.exit(1); }

const SQL = await initSqlJs({ locateFile: (f) => require.resolve(`sql.js/dist/${f}`) });
const sq = new SQL.Database(fs.readFileSync(FILE));
const sqRows = (t) => { const r = sq.exec(`SELECT * FROM ${t} ORDER BY rowid`)[0]; return r ? r.values.map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; };

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = (text, values) => db.query(text, values);

try {
  const pgCols = async (t) => (await q(`SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])).rows.map((r) => r.column_name);
  if (!(await pgCols('users')).length) throw new Error('PostgreSQL tables do not exist yet — start the server once (npm run dev) so migrations run, then re-run this import.');

  const nonEmpty = [];
  for (const t of USER_DATA) { const n = (await q(`SELECT COUNT(*)::int AS n FROM ${t}`)).rows[0].n; if (n) nonEmpty.push(`${t}=${n}`); }
  if (nonEmpty.length) throw new Error(`Refusing to import: PostgreSQL already contains user data (${nonEmpty.join(', ')}). Nothing was changed.`);

  await q('BEGIN');
  const idMap = { users: new Map(), questions: new Map(), coding_problems: new Map(), interview_questions: new Map() };
  const skipped = { users: new Set(), assessments: new Set(), interviews: new Set(), resumes: new Set(), study_plans: new Set(), chat_sessions: new Set() };
  const report = [];

  for (const [table, fks] of ORDER) {
    const rows = sqRows(table);
    const cols = new Set(await pgCols(table));
    let inserted = 0, updated = 0, skip = 0;
    for (const raw of rows) {
      const row = Object.fromEntries(Object.entries(raw).filter(([k]) => cols.has(k)));
      // skip test accounts and everything that belongs to them
      if (table === 'users' && SKIP_EMAIL && SKIP_EMAIL.test(row.email)) { skipped.users.add(row.id); skip++; continue; }
      if (row.user_id !== undefined && skipped.users.has(row.user_id)) { if (skipped[table]) skipped[table].add(row.id); skip++; continue; }
      if (PARENT[table] && skipped[PARENT[table][1]].has(row[PARENT[table][0]])) { skip++; continue; }
      // remap foreign keys
      for (const [col, ref] of Object.entries(fks)) if (row[col] !== null && row[col] !== undefined && idMap[ref].has(row[col])) row[col] = idMap[ref].get(row[col]);
      if (table === 'assessments') row.question_ids = JSON.stringify((JSON.parse(row.question_ids || '[]')).map((id) => idMap.questions.get(id) ?? id));

      const keyFn = REFERENCE[table];
      if (keyFn) {
        const key = keyFn(row);
        let target = (await q(`SELECT * FROM ${table} WHERE id = $1`, [row.id])).rows[0];
        if (target && keyFn(target) !== key) target = null;
        if (!target) {
          const all = (await q(`SELECT * FROM ${table}`)).rows.filter((r) => keyFn(r) === key && ![...idMap[table].values()].includes(r.id));
          target = all[0] || null;
        }
        if (target) {
          const sets = Object.keys(row).filter((c) => c !== 'id');
          await q(`UPDATE ${table} SET ${sets.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${sets.length + 1}`, [...sets.map((c) => row[c]), target.id]);
          idMap[table].set(row.id, target.id); updated++;
          continue;
        }
        const idFree = !(await q(`SELECT 1 FROM ${table} WHERE id = $1`, [row.id])).rows.length;
        const ins = { ...row }; if (!idFree) delete ins.id;
        const c = Object.keys(ins);
        const r = await q(`INSERT INTO ${table} (${c.join(', ')}) VALUES (${c.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, c.map((k) => ins[k]));
        idMap[table].set(row.id, r.rows[0].id); inserted++;
        continue;
      }
      const c = Object.keys(row);
      const conflict = table === 'profiles' ? ' ON CONFLICT (user_id) DO UPDATE SET ' + c.filter((k) => k !== 'user_id').map((k) => `${k} = excluded.${k}`).join(', ')
        : table === 'settings' ? ' ON CONFLICT (key) DO UPDATE SET value = excluded.value' : '';
      const r = await q(`INSERT INTO ${table} (${c.join(', ')}) VALUES (${c.map((_, i) => `$${i + 1}`).join(', ')})${conflict} RETURNING (xmax = 0) AS inserted`, c.map((k) => row[k]));
      if (r.rows[0].inserted) inserted++; else updated++;
    }
    report.push({ table, sqlite: rows.length, inserted, updated, skipped: skip });
  }

  // advance identity sequences past imported ids
  for (const [table] of ORDER) {
    const cols = await pgCols(table);
    if (!cols.includes('id')) continue;
    await q(`SELECT setval(pg_get_serial_sequence($1, 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`, [table]);
  }

  // verify: every imported row is present
  let ok = true;
  for (const r of report) {
    const n = (await q(`SELECT COUNT(*)::int AS n FROM ${r.table}`)).rows[0].n;
    r.postgres = n;
    const expected = r.sqlite - r.skipped;
    if (n < expected) { ok = false; r.problem = `expected at least ${expected}`; }
  }
  console.table(report);
  if (!ok) throw new Error('Verification failed — rolled back, nothing was changed.');
  if (DRY) { await q('ROLLBACK'); console.log('Dry run: everything above was rolled back. Re-run without --dry-run to import.'); }
  else { await q('COMMIT'); console.log(`Import committed. The SQLite file was not modified: ${FILE}`); }
} catch (e) {
  await q('ROLLBACK').catch(() => {});
  console.error(`Import failed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
