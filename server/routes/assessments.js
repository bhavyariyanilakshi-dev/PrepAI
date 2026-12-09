import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { all, get, run, transaction, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { scoreMcq, classify } from '../scoring.js';
import { scoringConfig, strengthsAndWeaknesses } from '../services/analytics.js';
import { recordActivity } from '../services/gamification.js';
import { autoCompleteTasks } from '../services/planner.js';
import { chatJson, llmAvailable } from '../services/llm.js';

const r = Router();
r.use(auth);

// Section mixes modelled on commonly reported company test patterns. Questions come from the PrepAI bank
// (plus any admin-imported company-tagged questions) — these are NOT official papers.
export const COMPANY_PATTERNS = {
  'TCS NQT': { sections: { 'Quantitative Aptitude': 0.4, 'Logical Reasoning': 0.35, 'Verbal Ability': 0.25 }, minutesPerQuestion: 1.2 },
  Infosys: { sections: { 'Logical Reasoning': 0.4, 'Quantitative Aptitude': 0.3, 'Verbal Ability': 0.3 }, minutesPerQuestion: 1.2 },
  Wipro: { sections: { 'Quantitative Aptitude': 0.35, 'Logical Reasoning': 0.35, 'Verbal Ability': 0.3 }, minutesPerQuestion: 1 },
  Accenture: { sections: { 'Verbal Ability': 0.35, 'Logical Reasoning': 0.4, 'Quantitative Aptitude': 0.25 }, minutesPerQuestion: 1 },
  Cognizant: { sections: { 'Quantitative Aptitude': 0.35, 'Logical Reasoning': 0.35, 'Verbal Ability': 0.2, 'Data Interpretation': 0.1 }, minutesPerQuestion: 1.1 },
  Capgemini: { sections: { 'Quantitative Aptitude': 0.3, 'Logical Reasoning': 0.4, 'Verbal Ability': 0.3 }, minutesPerQuestion: 1 },
};

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Content-based selection: prefer questions the student has not seen, then those they got wrong, then random. */
async function pickQuestions(userId, where, params, count) {
  const rows = await all(`SELECT q.id, (SELECT COUNT(*) FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id WHERE a.user_id = @uid AND aa.question_id = q.id) AS seen,
                           (SELECT COUNT(*) FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id WHERE a.user_id = @uid AND aa.question_id = q.id AND aa.is_correct = 0) AS wrong
                    FROM questions q WHERE q.is_active = 1 AND ${where}`, { ...params, uid: userId });
  const groups = [shuffle(rows.filter((x) => x.seen === 0)), shuffle(rows.filter((x) => x.seen > 0 && x.wrong > 0)), shuffle(rows.filter((x) => x.seen > 0 && x.wrong === 0))];
  return groups.flat().slice(0, count).map((x) => x.id);
}

const publicQuestion = (q) => ({ id: q.id, category: q.category, section: q.section, topic: q.topic, difficulty: q.difficulty, question: q.question, options: json.parse(q.options, []), company: q.company, year: q.year, isPreviousYear: !!q.is_previous_year });

r.get('/catalog', ah(async (req, res) => {
  const rows = await all('SELECT category, section, topic, difficulty, COUNT(*) AS n FROM questions WHERE is_active = 1 GROUP BY category, section, topic, difficulty ORDER BY category, section, topic');
  const catalog = {};
  for (const x of rows) {
    catalog[x.category] = catalog[x.category] || {};
    const sec = (catalog[x.category][x.section] = catalog[x.category][x.section] || { total: 0, topics: {} });
    sec.total += x.n;
    const t = (sec.topics[x.topic] = sec.topics[x.topic] || { total: 0, easy: 0, medium: 0, hard: 0 });
    t.total += x.n; t[x.difficulty] += x.n;
  }
  const companies = await all("SELECT company, COUNT(*) AS n, SUM(is_previous_year) AS py FROM questions WHERE is_active = 1 AND company IS NOT NULL AND company != '' GROUP BY company ORDER BY company");
  const previousYear = (await get('SELECT COUNT(*) AS n FROM questions WHERE is_active = 1 AND is_previous_year = 1')).n;
  res.json({ catalog, companyPatterns: Object.keys(COMPANY_PATTERNS), taggedCompanies: companies, previousYearCount: previousYear, aiGeneration: llmAvailable() });
}));

const startSchema = z.object({
  category: z.enum(['aptitude', 'technical', 'company', 'revision']),
  section: z.string().max(80).optional().nullable(),
  topic: z.string().max(80).optional().nullable(),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  count: z.coerce.number().int().min(3).max(50).default(10),
  timed: z.boolean().default(true),
  minutesPerQuestion: z.coerce.number().min(0.5).max(5).optional(),
  negativeMarking: z.coerce.number().refine((v) => [0, 0.25, 1 / 3, 0.33, 0.5].some((x) => Math.abs(x - v) < 0.001), 'must be 0, 0.25, 0.33 or 0.5').default(0),
  company: z.string().max(80).optional().nullable(),
  previousYearOnly: z.boolean().default(false),
  questionIds: z.array(z.number().int()).max(50).optional(),
});

async function createAssessment(userId, { category, title, ids, timed, minutesPerQuestion, negativeMarking, config }) {
  const cfg = await scoringConfig();
  const limit = timed ? Math.round(ids.length * (minutesPerQuestion || 1.2) * 60) : null;
  const x = await run(`INSERT INTO assessments (user_id, category, title, config, question_ids, time_limit_sec, negative_marking, marks_per_question)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [userId, category, title, JSON.stringify(config), JSON.stringify(ids), limit, negativeMarking, cfg.marksPerQuestion || 1]);
  return x.lastInsertRowid;
}

async function assessmentPayload(id) {
  const a = await get('SELECT * FROM assessments WHERE id = ?', [id]);
  const ids = json.parse(a.question_ids, []);
  const qs = ids.length ? await all(`SELECT * FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const byId = new Map(qs.map((q) => [q.id, q]));
  return { id: a.id, title: a.title, category: a.category, status: a.status, timeLimitSec: a.time_limit_sec, negativeMarking: a.negative_marking, startedAt: a.started_at, questions: ids.map((i) => byId.get(i)).filter(Boolean).map(publicQuestion) };
}

r.post('/start', validate(startSchema), ah(async (req, res) => {
  const b = req.body;
  const uid = req.user.id;
  let ids = [], title, category = b.category;
  if (b.questionIds?.length) {
    ids = (await all(`SELECT id FROM questions WHERE is_active = 1 AND id IN (${b.questionIds.map(() => '?').join(',')})`, b.questionIds)).map((x) => x.id);
    title = 'Custom practice set';
    const cats = new Set((await all(`SELECT DISTINCT category FROM questions WHERE id IN (${ids.map(() => '?').join(',') || 'NULL'})`, ids)).map((x) => x.category));
    category = cats.size === 1 ? [...cats][0] : 'revision';
  } else if (b.category === 'revision') {
    // weak topics + previously wrong + bookmarked
    const sw = await strengthsAndWeaknesses(uid);
    const wrong = (await all(`SELECT DISTINCT aa.question_id AS id FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id WHERE a.user_id = ? AND aa.is_correct = 0`, [uid])).map((x) => x.id);
    const marked = (await all('SELECT question_id AS id FROM bookmarks WHERE user_id = ?', [uid])).map((x) => x.id);
    const weakIds = [];
    for (const t of sw.weak) weakIds.push(...await pickQuestions(uid, 'q.category = @c AND q.section = @s AND q.topic = @t', { c: t.category, s: t.section, t: t.topic }, 3));
    ids = [...new Set(shuffle([...wrong, ...marked]).concat(weakIds))].slice(0, b.count);
    if (ids.length < 3) return res.status(400).json({ error: 'Not enough data for a personalised revision test yet. Complete a few assessments first (or bookmark questions).' });
    title = 'Personalised revision test';
  } else if (b.category === 'company') {
    if (!b.company) return res.status(400).json({ error: 'company is required' });
    const tagged = await pickQuestions(uid, 'q.company = @co' + (b.previousYearOnly ? ' AND q.is_previous_year = 1' : ''), { co: b.company }, b.count);
    if (tagged.length >= Math.min(b.count, 5)) {
      ids = tagged;
      title = `${b.company} — ${b.previousYearOnly ? 'previous-year' : 'company-tagged'} questions`;
    } else {
      const pattern = COMPANY_PATTERNS[b.company];
      if (!pattern) return res.status(400).json({ error: `No questions tagged for ${b.company} yet` });
      for (const [sec, frac] of Object.entries(pattern.sections)) ids.push(...await pickQuestions(uid, "q.category = 'aptitude' AND q.section = @s", { s: sec }, Math.max(1, Math.round(b.count * frac))));
      ids = ids.slice(0, b.count);
      title = `${b.company} pattern mock (PrepAI bank)`;
      b.minutesPerQuestion = b.minutesPerQuestion || pattern.minutesPerQuestion;
    }
  } else {
    const conds = ['q.category = @cat'];
    const p = { cat: b.category };
    if (b.section) { conds.push('q.section = @sec'); p.sec = b.section; }
    if (b.topic) { conds.push('q.topic = @top'); p.top = b.topic; }
    if (b.difficulty !== 'mixed') { conds.push('q.difficulty = @d'); p.d = b.difficulty; }
    if (b.previousYearOnly) conds.push('q.is_previous_year = 1');
    ids = await pickQuestions(uid, conds.join(' AND '), p, b.count);
    title = `${b.category === 'aptitude' ? 'Aptitude' : 'Technical'}: ${b.topic || b.section || 'Mixed'}${b.difficulty !== 'mixed' ? ` (${b.difficulty})` : ''}`;
  }
  if (!ids.length) return res.status(404).json({ error: 'No questions match these filters yet. Try another topic or difficulty.' });
  const id = await createAssessment(uid, { category, title, ids, timed: b.timed, minutesPerQuestion: b.minutesPerQuestion, negativeMarking: b.negativeMarking, config: b });
  res.status(201).json(await assessmentPayload(id));
}));

r.get('/history', ah(async (req, res) => {
  const cat = req.query.category;
  const rows = await all(`SELECT id, category, title, status, percentage, marks_obtained, max_marks, correct, incorrect, unattempted, time_taken_sec, started_at, submitted_at
                    FROM assessments WHERE user_id = ?${cat ? ' AND category = ?' : ''} ORDER BY id DESC LIMIT 100`, cat ? [req.user.id, cat] : [req.user.id]);
  res.json({ attempts: rows.map((a) => ({ ...a, classification: a.status === 'submitted' ? classify(a.percentage) : null })) });
}));

r.get('/bookmarks', ah(async (req, res) => {
  const rows = await all(`SELECT q.*, b.created_at AS bookmarked_at FROM bookmarks b JOIN questions q ON q.id = b.question_id WHERE b.user_id = ? ORDER BY b.created_at DESC`, [req.user.id]);
  res.json({ bookmarks: rows.map((q) => ({ ...publicQuestion(q), bookmarkedAt: q.bookmarked_at, correctIndex: q.correct_index, explanation: q.explanation })) });
}));

r.post('/bookmarks/:qid', ah(async (req, res) => {
  const qid = Number(req.params.qid);
  if (!await get('SELECT id FROM questions WHERE id = ?', [qid])) return res.status(404).json({ error: 'Question not found' });
  const exists = await get('SELECT 1 AS x FROM bookmarks WHERE user_id = ? AND question_id = ?', [req.user.id, qid]);
  if (exists) await run('DELETE FROM bookmarks WHERE user_id = ? AND question_id = ?', [req.user.id, qid]);
  else await run('INSERT INTO bookmarks (user_id, question_id) VALUES (?, ?)', [req.user.id, qid]);
  res.json({ bookmarked: !exists });
}));

// Explanation library: questions the student has already attempted (keeps unseen questions fresh for tests).
r.get('/library', ah(async (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const section = req.query.section;
  const rows = await all(`SELECT DISTINCT q.* FROM questions q JOIN assessment_answers aa ON aa.question_id = q.id JOIN assessments a ON a.id = aa.assessment_id
                    WHERE a.user_id = @u AND a.status = 'submitted'${section ? ' AND q.section = @s' : ''}${search ? ' AND (LOWER(q.question) LIKE @q OR LOWER(q.topic) LIKE @q)' : ''} ORDER BY q.section, q.topic LIMIT 200`,
  { u: req.user.id, s: section, q: `%${search}%` });
  res.json({ questions: rows.map((q) => ({ ...publicQuestion(q), correctIndex: q.correct_index, explanation: q.explanation })) });
}));

r.get('/:id', ah(async (req, res) => {
  const a = await get('SELECT id, user_id, status FROM assessments WHERE id = ?', [Number(req.params.id)]);
  if (!a || a.user_id !== req.user.id) return res.status(404).json({ error: 'Assessment not found' });
  if (a.status === 'submitted') return res.json({ ...await assessmentPayload(a.id), result: await resultPayload(a.id, req.user.id) });
  res.json(await assessmentPayload(a.id));
}));

const submitSchema = z.object({
  answers: z.array(z.object({ questionId: z.number().int(), selected: z.number().int().min(0).max(9).nullable(), timeSpentSec: z.number().int().min(0).max(36000).optional() })).max(60),
});

r.post('/:id/submit', validate(submitSchema), ah(async (req, res) => {
  const a = await get('SELECT * FROM assessments WHERE id = ?', [Number(req.params.id)]);
  if (!a || a.user_id !== req.user.id) return res.status(404).json({ error: 'Assessment not found' });
  if (a.status === 'submitted') return res.json({ alreadySubmitted: true, result: await resultPayload(a.id, req.user.id) }); // idempotent
  const ids = json.parse(a.question_ids, []);
  const qs = await all(`SELECT id, correct_index, topic FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  const correctById = new Map(qs.map((q) => [q.id, q]));
  const given = new Map(req.body.answers.map((x) => [x.questionId, x]));
  const scored = scoreMcq(ids.map((qid) => ({ selected: given.get(qid)?.selected ?? null, correct: correctById.get(qid)?.correct_index })), { marksPerQuestion: a.marks_per_question, negativeMarking: a.negative_marking });
  const elapsed = Math.max(1, Math.round((Date.now() - Date.parse(`${a.started_at.replace(' ', 'T')}Z`)) / 1000));
  const timeTaken = a.time_limit_sec ? Math.min(elapsed, a.time_limit_sec) : elapsed;
  await transaction(async () => {
    for (const [i, qid] of ids.entries()) {
      await run(`INSERT INTO assessment_answers (assessment_id, question_id, selected_index, is_correct, marks, time_spent_sec) VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT (assessment_id, question_id) DO UPDATE SET selected_index = excluded.selected_index, is_correct = excluded.is_correct, marks = excluded.marks, time_spent_sec = excluded.time_spent_sec`,
        [a.id, qid, given.get(qid)?.selected ?? null, scored.perQuestion[i].isCorrect === null ? null : scored.perQuestion[i].isCorrect ? 1 : 0, scored.perQuestion[i].marks, given.get(qid)?.timeSpentSec ?? null]);
    }
    await run(`UPDATE assessments SET status = 'submitted', submitted_at = utc_now_text(), marks_obtained = ?, max_marks = ?, percentage = ?, correct = ?, incorrect = ?, unattempted = ?, time_taken_sec = ?, evaluation = ? WHERE id = ? AND status = 'in_progress'`,
      [scored.marksObtained, scored.maxMarks, scored.percentage, scored.correct, scored.incorrect, scored.unattempted, timeTaken, JSON.stringify({ accuracy: scored.accuracy, classification: classify(scored.percentage) }), a.id]);
  });
  const xp = 10 + Math.round(scored.percentage / 10);
  const badges = await recordActivity(req.user.id, 'assessment', `${a.title}: ${scored.percentage}%`, xp, a.id);
  await autoCompleteTasks(req.user.id, { category: a.category, topics: [...new Set(qs.map((q) => q.topic)), ...new Set((await all(`SELECT DISTINCT section FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`, ids)).map((x) => x.section))] });
  res.json({ result: await resultPayload(a.id, req.user.id), xpEarned: xp, badges });
}));

async function resultPayload(id, userId) {
  const a = await get('SELECT * FROM assessments WHERE id = ?', [id]);
  const ids = json.parse(a.question_ids, []);
  const rows = await all(`SELECT q.*, aa.selected_index, aa.is_correct, aa.marks, aa.time_spent_sec,
                    (SELECT 1 FROM bookmarks b WHERE b.user_id = @u AND b.question_id = q.id) AS bookmarked
                    FROM questions q LEFT JOIN assessment_answers aa ON aa.question_id = q.id AND aa.assessment_id = @a WHERE q.id IN (${ids.join(',') || 'NULL'})`, { u: userId, a: id });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const review = ids.map((i) => byId.get(i)).filter(Boolean).map((q) => ({
    ...publicQuestion(q), selected: q.selected_index, correctIndex: q.correct_index, isCorrect: q.is_correct === null ? null : !!q.is_correct,
    marks: q.marks, timeSpentSec: q.time_spent_sec, explanation: q.explanation, optionExplanations: json.parse(q.option_explanations, null), bookmarked: !!q.bookmarked,
  }));
  const sections = {};
  const topics = {};
  for (const q of review) {
    for (const [map, key] of [[sections, q.section], [topics, q.topic]]) {
      const m = (map[key] = map[key] || { correct: 0, incorrect: 0, unattempted: 0, total: 0 });
      m.total++; if (q.isCorrect === true) m.correct++; else if (q.isCorrect === false) m.incorrect++; else m.unattempted++;
    }
  }
  const pct = (m) => ({ ...m, percentage: m.total ? Math.round((m.correct / m.total) * 10000) / 100 : 0 });
  const prev = await get(`SELECT percentage FROM assessments WHERE user_id = ? AND category = ? AND status = 'submitted' AND id < ? ORDER BY id DESC LIMIT 1`, [userId, a.category, id]);
  return {
    id: a.id, title: a.title, category: a.category, submittedAt: a.submitted_at,
    marksObtained: a.marks_obtained, maxMarks: a.max_marks, percentage: a.percentage, classification: classify(a.percentage),
    correct: a.correct, incorrect: a.incorrect, unattempted: a.unattempted, negativeMarking: a.negative_marking,
    timeTakenSec: a.time_taken_sec, timeLimitSec: a.time_limit_sec,
    previousPercentage: prev?.percentage ?? null, change: prev ? Math.round((a.percentage - prev.percentage) * 100) / 100 : null,
    sections: Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, pct(v)])),
    topics: Object.fromEntries(Object.entries(topics).map(([k, v]) => [k, pct(v)])),
    review,
  };
}

// AI-generated technical questions (requires an LLM). Generated questions are validated and saved with source='ai'.
const genSchema = z.object({ section: z.string().min(2).max(80), topic: z.string().max(80).optional().nullable(), difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'), count: z.coerce.number().int().min(3).max(10).default(5) });
const aiQ = z.object({ questions: z.array(z.object({ question: z.string().min(10), options: z.array(z.string().min(1)).length(4), correctIndex: z.number().int().min(0).max(3), explanation: z.string().min(10), topic: z.string().optional() })).min(1) });

r.post('/generate', validate(genSchema), ah(async (req, res) => {
  if (!llmAvailable()) return res.status(503).json({ error: 'AI question generation needs an LLM. Configure LLM_BASE_URL and LLM_MODEL in the server .env (Ollama works locally for free).' });
  const b = req.body;
  const out = await chatJson([
    { role: 'system', content: 'You write accurate multiple-choice questions for campus placement technical tests. Exactly one option must be correct. Output JSON only.' },
    { role: 'user', content: `Write ${b.count} ${b.difficulty} MCQs on "${b.topic || b.section}" (subject: ${b.section}). Return {"questions":[{"question":string,"options":[4 strings],"correctIndex":0-3,"explanation":string,"topic":string}]}` },
  ], aiQ, { temperature: 0.5, maxTokens: 2500 });
  const valid = out.questions.filter((q) => new Set(q.options.map((o) => o.trim().toLowerCase())).size === 4);
  if (!valid.length) return res.status(502).json({ error: 'The AI returned questions that failed validation. Please try again.' });
  const ids = await transaction(async () => {
    const out = [];
    for (const q of valid) {
      out.push((await run(`INSERT INTO questions (category, section, topic, difficulty, question, options, correct_index, explanation, source, created_by)
       VALUES ('technical', ?, ?, ?, ?, ?, ?, ?, 'ai', ?)`, [b.section, (q.topic || b.topic || b.section).slice(0, 80), b.difficulty, q.question, JSON.stringify(q.options), q.correctIndex, q.explanation, req.user.id])).lastInsertRowid);
    }
    return out;
  });
  const id = await createAssessment(req.user.id, { category: 'technical', title: `AI-generated: ${b.topic || b.section} (${b.difficulty})`, ids, timed: true, minutesPerQuestion: 1.5, negativeMarking: 0, config: { ...b, ai: true } });
  res.status(201).json(await assessmentPayload(id));
}));

export default r;
