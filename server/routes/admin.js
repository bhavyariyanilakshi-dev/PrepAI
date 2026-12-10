import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, transaction, json, getSetting, setSetting } from '../db.js';
import { auth, requireAdmin, validate, ah } from '../middleware.js';
import { performanceSummary, recentAssessments } from '../services/analytics.js';
import { DEFAULT_SCORING, validateWeights } from '../scoring.js';

const r = Router();
r.use(auth, requireAdmin);

r.get('/stats', ah(async (req, res) => {
  const count = async (sql, p = []) => (await get(sql, p)).c;
  const since14 = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
  const daily = await all(`SELECT date(created_at) AS day, COUNT(*) AS activities, COUNT(DISTINCT user_id) AS users FROM activities WHERE date(created_at) >= ? GROUP BY day ORDER BY day`, [since14]);
  const signups = await all(`SELECT date(created_at) AS day, COUNT(*) AS c FROM users WHERE role = 'student' AND date(created_at) >= ? GROUP BY day`, [since14]);
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push({ day: d.slice(5), activities: daily.find((x) => x.day === d)?.activities || 0, activeUsers: daily.find((x) => x.day === d)?.users || 0, signups: signups.find((x) => x.day === d)?.c || 0 });
  }
  res.json({
    students: await count("SELECT COUNT(*) AS c FROM users WHERE role = 'student'"),
    activeStudents7d: await count("SELECT COUNT(DISTINCT user_id) AS c FROM activities WHERE created_at >= to_char(now() AT TIME ZONE 'UTC' - interval '7 days', 'YYYY-MM-DD HH24:MI:SS')"),
    deactivated: await count("SELECT COUNT(*) AS c FROM users WHERE is_active = 0"),
    questions: await all('SELECT category, COUNT(*) AS c, SUM(is_previous_year) AS previousYear FROM questions WHERE is_active = 1 GROUP BY category'),
    codingProblems: await count('SELECT COUNT(*) AS c FROM coding_problems WHERE is_active = 1'),
    interviewQuestions: await count('SELECT COUNT(*) AS c FROM interview_questions WHERE is_active = 1'),
    attempts: await all("SELECT category, COUNT(*) AS c, ROUND(AVG(percentage)::numeric, 2) AS avg FROM assessments WHERE status = 'submitted' GROUP BY category"),
    codingSubmissions: (await get("SELECT COUNT(*) AS c, ROUND(AVG(percentage)::numeric, 2) AS avg FROM coding_submissions")).c,
    interviews: await get("SELECT COUNT(*) AS c, ROUND(AVG(overall_percentage)::numeric, 2) AS avg FROM interviews WHERE status = 'completed'"),
    resumeAnalyses: await count('SELECT COUNT(*) AS c FROM resume_analyses'),
    daily: days,
    weakestTopics: await all(`SELECT q.section, q.topic, COUNT(*) AS answers, ROUND(100.0 * SUM(CASE WHEN aa.is_correct = 1 THEN 1 ELSE 0 END) / COUNT(*), 1) AS accuracy
                        FROM assessment_answers aa JOIN questions q ON q.id = aa.question_id WHERE aa.is_correct IS NOT NULL GROUP BY q.section, q.topic HAVING COUNT(*) >= 3 ORDER BY accuracy ASC LIMIT 8`),
  });
}));

// ---------------------------------------------------------------- students
r.get('/students', ah(async (req, res) => {
  const s = `%${String(req.query.search || '').toLowerCase()}%`;
  const rows = await all(`SELECT u.id, u.name, u.email, u.role, u.is_active, u.xp, u.streak, u.created_at, p.college, p.target_role,
                    (SELECT COUNT(*) FROM assessments a WHERE a.user_id = u.id AND a.status = 'submitted') AS assessments,
                    (SELECT ROUND(AVG(percentage)::numeric, 1) FROM assessments a WHERE a.user_id = u.id AND a.status = 'submitted') AS avg
                    FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ?) ORDER BY u.id DESC LIMIT 200`, [s, s]);
  const hidden = await getSetting('hidden_students', []);
  res.json({ students: rows.map((x) => ({ ...x, hidden: hidden.includes(x.id) })) });
}));

r.get('/students/:id', ah(async (req, res) => {
  const u = await get('SELECT id, name, email, role, is_active, xp, streak, created_at FROM users WHERE id = ?', [Number(req.params.id)]);
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({ user: u, profile: await get('SELECT * FROM profiles WHERE user_id = ?', [u.id]), performance: await performanceSummary(u.id), recent: await recentAssessments(u.id, 10) });
}));

r.patch('/students/:id', validate(z.object({ is_active: z.boolean().optional(), role: z.enum(['student', 'admin']).optional(), hidden: z.boolean().optional() })), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot change your own account status or role' });
  if (!await get('SELECT id FROM users WHERE id = ?', [id])) return res.status(404).json({ error: 'User not found' });
  if (req.body.is_active !== undefined) await run('UPDATE users SET is_active = ? WHERE id = ?', [req.body.is_active ? 1 : 0, id]);
  if (req.body.role) await run('UPDATE users SET role = ? WHERE id = ?', [req.body.role, id]);
  // reversible: hiding only removes the student's name from student-facing listings; no user data is changed
  if (req.body.hidden !== undefined) {
    const hidden = (await getSetting('hidden_students', [])).filter((x) => x !== id);
    await setSetting('hidden_students', req.body.hidden ? [...hidden, id] : hidden);
  }
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- MCQ questions
const qSchema = z.object({
  category: z.enum(['aptitude', 'technical']),
  section: z.string().trim().min(2).max(80),
  topic: z.string().trim().min(2).max(80),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  question: z.string().trim().min(5).max(4000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
  correct_index: z.number().int().min(0),
  explanation: z.string().trim().max(4000).optional().nullable(),
  company: z.string().trim().max(80).optional().nullable(),
  year: z.coerce.number().int().min(1990).max(2100).optional().nullable(),
  is_previous_year: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
}).refine((q) => q.correct_index < q.options.length, { message: 'correct_index must point to an option', path: ['correct_index'] });

r.get('/questions', ah(async (req, res) => {
  const f = req.query;
  const conds = ['1=1'];
  const p = {};
  for (const k of ['category', 'section', 'topic', 'difficulty', 'company', 'source']) if (f[k]) { conds.push(`${k} = @${k}`); p[k] = f[k]; }
  if (f.previousYear === 'true') conds.push('is_previous_year = 1');
  if (f.active !== 'all') conds.push('is_active = 1');
  if (f.search) { conds.push('(LOWER(question) LIKE @s OR LOWER(topic) LIKE @s)'); p.s = `%${String(f.search).toLowerCase()}%`; }
  const page = Math.max(1, Number(f.page) || 1), size = Math.min(100, Number(f.pageSize) || 25);
  const total = (await get(`SELECT COUNT(*) AS c FROM questions WHERE ${conds.join(' AND ')}`, p)).c;
  const rows = await all(`SELECT * FROM questions WHERE ${conds.join(' AND ')} ORDER BY id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, p);
  const facets = await all('SELECT category, section, topic, COUNT(*) AS n FROM questions WHERE is_active = 1 GROUP BY category, section, topic ORDER BY category, section, topic');
  res.json({ total, page, pageSize: size, questions: rows.map((q) => ({ ...q, options: json.parse(q.options, []), is_previous_year: !!q.is_previous_year, is_active: !!q.is_active })), facets });
}));

async function insertQuestion(b, userId, source = 'admin') {
  return (await run(`INSERT INTO questions (category, section, topic, difficulty, question, options, correct_index, explanation, company, year, is_previous_year, source, created_by, is_active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [b.category, b.section, b.topic, b.difficulty, b.question, JSON.stringify(b.options), b.correct_index, b.explanation || null, b.company || null, b.year || null, b.is_previous_year ? 1 : 0, source, userId, b.is_active === false ? 0 : 1])).lastInsertRowid;
}

r.post('/questions', validate(qSchema), ah(async (req, res) => res.status(201).json({ id: await insertQuestion(req.body, req.user.id) })));

r.put('/questions/:id', validate(qSchema), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!await get('SELECT id FROM questions WHERE id = ?', [id])) return res.status(404).json({ error: 'Question not found' });
  const b = req.body;
  await run(`UPDATE questions SET category=?, section=?, topic=?, difficulty=?, question=?, options=?, correct_index=?, explanation=?, company=?, year=?, is_previous_year=?, is_active=? WHERE id = ?`,
    [b.category, b.section, b.topic, b.difficulty, b.question, JSON.stringify(b.options), b.correct_index, b.explanation || null, b.company || null, b.year || null, b.is_previous_year ? 1 : 0, b.is_active === false ? 0 : 1, id]);
  res.json({ ok: true });
}));

// Questions already used in attempts are deactivated (not deleted) so students' history stays intact.
r.delete('/questions/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const used = await get('SELECT 1 AS x FROM assessment_answers WHERE question_id = ? LIMIT 1', [id]);
  if (used) { await run('UPDATE questions SET is_active = 0 WHERE id = ?', [id]); return res.json({ deactivated: true, note: 'Question has attempt history, so it was deactivated instead of deleted.' }); }
  await run('DELETE FROM bookmarks WHERE question_id = ?', [id]);
  const x = await run('DELETE FROM questions WHERE id = ?', [id]);
  res.json({ deleted: !!x.changes });
}));

r.patch('/topics', validate(z.object({ category: z.enum(['aptitude', 'technical']), section: z.string().min(1), from: z.string().min(1), to: z.string().trim().min(2).max(80), newSection: z.string().trim().min(2).max(80).optional() })), ah(async (req, res) => {
  const b = req.body;
  const x = await run('UPDATE questions SET topic = ?, section = ? WHERE category = ? AND section = ? AND topic = ?', [b.to, b.newSection || b.section, b.category, b.section, b.from]);
  res.json({ updated: x.changes });
}));

// Import previous-year / company questions. JSON: array of question objects. CSV header:
// category,section,topic,difficulty,question,option_a,option_b,option_c,option_d,correct (A-D or 0-3),explanation,company,year,is_previous_year
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') q = false; else field += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

r.post('/questions/import', validate(z.object({ format: z.enum(['json', 'csv']), data: z.string().min(2).max(5_000_000), dryRun: z.boolean().default(false) })), ah(async (req, res) => {
  let items = [];
  try {
    if (req.body.format === 'json') {
      const parsed = JSON.parse(req.body.data);
      items = Array.isArray(parsed) ? parsed : parsed.questions;
      if (!Array.isArray(items)) throw new Error('JSON must be an array of questions or {"questions": [...]}');
    } else {
      const rows = parseCsv(req.body.data);
      const head = rows.shift().map((h) => h.trim().toLowerCase());
      items = rows.map((cells) => {
        const o = Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? '').trim()]));
        const options = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f'].map((k) => o[k]).filter(Boolean);
        const corr = /^[A-Fa-f]$/.test(o.correct) ? o.correct.toUpperCase().charCodeAt(0) - 65 : Number(o.correct);
        return { category: o.category, section: o.section, topic: o.topic, difficulty: (o.difficulty || 'medium').toLowerCase(), question: o.question, options, correct_index: corr, explanation: o.explanation || null, company: o.company || null, year: o.year ? Number(o.year) : null, is_previous_year: ['1', 'true', 'yes'].includes(String(o.is_previous_year).toLowerCase()) };
      });
    }
  } catch (e) {
    return res.status(400).json({ error: `Could not parse ${req.body.format.toUpperCase()}: ${e.message}` });
  }
  const errors = [], valid = [];
  for (const [i, it] of items.entries()) {
    const r2 = qSchema.safeParse(it);
    if (!r2.success) errors.push({ row: i + 1, error: `${r2.error.issues[0].path.join('.')}: ${r2.error.issues[0].message}` });
    else if (await get('SELECT id FROM questions WHERE question = ? AND category = ?', [r2.data.question, r2.data.category])) errors.push({ row: i + 1, error: 'Duplicate of an existing question (skipped)' });
    else valid.push(r2.data);
  }
  if (!req.body.dryRun && valid.length) await transaction(async () => { for (const v of valid) await insertQuestion(v, req.user.id, 'import'); });
  res.json({ received: items.length, imported: req.body.dryRun ? 0 : valid.length, valid: valid.length, errors: errors.slice(0, 100), dryRun: req.body.dryRun });
}));

// ---------------------------------------------------------------- coding problems
const testList = z.array(z.object({ input: z.string().max(200000), output: z.string().max(200000) })).min(1).max(50);
const codingSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{3,60}$/, 'lowercase letters, numbers and dashes'),
  title: z.string().trim().min(3).max(120), difficulty: z.enum(['easy', 'medium', 'hard']), topic: z.string().trim().min(2).max(60),
  statement: z.string().trim().min(10).max(10000), input_format: z.string().max(2000).optional().nullable(), output_format: z.string().max(2000).optional().nullable(),
  constraints: z.string().max(2000).optional().nullable(), sample_tests: testList, hidden_tests: testList,
  starter_code: z.record(z.string()).optional().nullable(), solution_explanation: z.string().max(10000).optional().nullable(),
  expected_time: z.string().max(40).optional().nullable(), expected_space: z.string().max(40).optional().nullable(),
  time_limit_ms: z.number().int().min(500).max(10000).default(2000), memory_limit_mb: z.number().int().min(32).max(1024).default(256), is_active: z.boolean().default(true),
});
r.get('/coding', ah(async (req, res) => res.json({ problems: (await all('SELECT * FROM coding_problems ORDER BY id')).map((p) => ({ ...p, sample_tests: json.parse(p.sample_tests, []), hidden_tests: json.parse(p.hidden_tests, []), starter_code: json.parse(p.starter_code, {}), is_active: !!p.is_active })) })));
const codingCols = ['slug', 'title', 'difficulty', 'topic', 'statement', 'input_format', 'output_format', 'constraints', 'sample_tests', 'hidden_tests', 'starter_code', 'solution_explanation', 'expected_time', 'expected_space', 'time_limit_ms', 'memory_limit_mb', 'is_active'];
const codingVals = (b) => codingCols.map((c) => (['sample_tests', 'hidden_tests', 'starter_code'].includes(c) ? JSON.stringify(b[c] ?? null) : c === 'is_active' ? (b[c] ? 1 : 0) : b[c] ?? null));
r.post('/coding', validate(codingSchema), ah(async (req, res) => {
  if (await get('SELECT id FROM coding_problems WHERE slug = ?', [req.body.slug])) return res.status(409).json({ error: 'Slug already exists' });
  const x = await run(`INSERT INTO coding_problems (${codingCols.join(',')}) VALUES (${codingCols.map(() => '?').join(',')})`, codingVals(req.body));
  res.status(201).json({ id: x.lastInsertRowid });
}));
r.put('/coding/:id', validate(codingSchema), ah(async (req, res) => {
  const x = await run(`UPDATE coding_problems SET ${codingCols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...codingVals(req.body), Number(req.params.id)]);
  if (!x.changes) return res.status(404).json({ error: 'Problem not found' });
  res.json({ ok: true });
}));
r.delete('/coding/:id', ah(async (req, res) => {
  await run('UPDATE coding_problems SET is_active = 0 WHERE id = ?', [Number(req.params.id)]);
  res.json({ deactivated: true });
}));

// ---------------------------------------------------------------- interview questions
const ivSchema = z.object({
  category: z.enum(['hr', 'behavioral', 'situational', 'technical', 'programming', 'project']), role: z.string().max(80).optional().nullable(),
  difficulty: z.enum(['easy', 'medium', 'hard']), question: z.string().trim().min(5).max(2000),
  key_points: z.array(z.object({ point: z.string().min(2).max(200), k: z.array(z.string().min(1).max(60)).min(1).max(15) })).min(1).max(8),
  sample_answer: z.string().max(4000).optional().nullable(), is_active: z.boolean().default(true),
});
r.get('/interview-questions', ah(async (req, res) => res.json({ questions: (await all('SELECT * FROM interview_questions ORDER BY id DESC')).map((q) => ({ ...q, key_points: json.parse(q.key_points, []), is_active: !!q.is_active })) })));
r.post('/interview-questions', validate(ivSchema), ah(async (req, res) => {
  const b = req.body;
  const x = await run('INSERT INTO interview_questions (category, role, difficulty, question, key_points, sample_answer, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)', [b.category, b.role || null, b.difficulty, b.question, JSON.stringify(b.key_points), b.sample_answer || null, b.is_active ? 1 : 0]);
  res.status(201).json({ id: x.lastInsertRowid });
}));
r.put('/interview-questions/:id', validate(ivSchema), ah(async (req, res) => {
  const b = req.body;
  const x = await run('UPDATE interview_questions SET category=?, role=?, difficulty=?, question=?, key_points=?, sample_answer=?, is_active=? WHERE id = ?', [b.category, b.role || null, b.difficulty, b.question, JSON.stringify(b.key_points), b.sample_answer || null, b.is_active ? 1 : 0, Number(req.params.id)]);
  if (!x.changes) return res.status(404).json({ error: 'Question not found' });
  res.json({ ok: true });
}));
r.delete('/interview-questions/:id', ah(async (req, res) => {
  await run('UPDATE interview_questions SET is_active = 0 WHERE id = ?', [Number(req.params.id)]);
  res.json({ deactivated: true });
}));

// ---------------------------------------------------------------- monitoring & settings
r.get('/attempts', ah(async (req, res) => {
  const cat = req.query.category;
  const rows = await all(`SELECT a.id, a.category, a.title, a.status, a.percentage, a.correct, a.incorrect, a.unattempted, a.time_taken_sec, a.started_at, a.submitted_at, u.name, u.email
                    FROM assessments a JOIN users u ON u.id = a.user_id ${cat ? 'WHERE a.category = ?' : ''} ORDER BY a.id DESC LIMIT 100`, cat ? [cat] : []);
  const interviews = await all(`SELECT i.id, i.target_role, i.interview_type, i.status, i.overall_percentage, i.ended_at, u.name FROM interviews i JOIN users u ON u.id = i.user_id ORDER BY i.id DESC LIMIT 30`);
  const coding = await all(`SELECT s.id, p.title, s.language, s.status, s.percentage, s.created_at, u.name FROM coding_submissions s JOIN coding_problems p ON p.id = s.problem_id JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 30`);
  res.json({ attempts: rows, interviews, coding });
}));

r.get('/settings/scoring', ah(async (req, res) => res.json({ scoring: { ...DEFAULT_SCORING, ...await getSetting('scoring', DEFAULT_SCORING) }, defaults: DEFAULT_SCORING })));
r.put('/settings/scoring', validate(z.object({ weights: z.object({ aptitude: z.number(), technical: z.number(), coding: z.number(), interview: z.number() }), categoryWindow: z.number().int().min(1).max(20) })), ah(async (req, res) => {
  const err = validateWeights(req.body.weights);
  if (err) return res.status(400).json({ error: err });
  await setSetting('scoring', { ...DEFAULT_SCORING, ...await getSetting('scoring', {}), ...req.body });
  res.json({ ok: true });
}));

export default r;
