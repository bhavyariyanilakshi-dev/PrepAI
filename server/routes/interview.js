import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { all, get, run, transaction, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { evaluateAnswer, generateQuestions, resumeTemplateQuestions, ruleBasedFollowUp } from '../services/interviewEngine.js';
import { llmAvailable, llmInfo } from '../services/llm.js';
import { rubricFor, classify } from '../scoring.js';
import { ROLE_NAMES } from '../seed/roles.js';
import { parseResume } from '../nlp.js';
import { recordActivity } from '../services/gamification.js';
import { autoCompleteTasks } from '../services/planner.js';

const r = Router();
r.use(auth);

const CATEGORIES = ['mixed', 'hr', 'behavioral', 'situational', 'technical', 'programming', 'project', 'resume', 'role'];
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; };

r.get('/config', ah(async (req, res) => {
  const resume = await get('SELECT id, filename, version, uploaded_at FROM resumes WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
  const profile = await get('SELECT target_role FROM profiles WHERE user_id = ?', [req.user.id]);
  res.json({ roles: ROLE_NAMES, categories: CATEGORIES, llm: llmInfo(), latestResume: resume, targetRole: profile?.target_role || null });
}));

const MAX_FOLLOW_UPS = 2;

const startSchema = z.object({
  targetRole: z.string().trim().min(2).max(80),
  category: z.enum(CATEGORIES).default('mixed'),
  interviewType: z.enum(['technical', 'hr']).default('technical'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  durationMin: z.coerce.number().int().min(5).max(60).default(15),
  useResume: z.boolean().default(true),
});

async function bankQuestions({ categories, role, difficulty, n, exclude = new Set() }) {
  const rows = await all(`SELECT * FROM interview_questions WHERE is_active = 1 AND category IN (${categories.map(() => '?').join(',')}) AND (role IS NULL OR role = ?)`, [...categories, role]);
  const diffRank = { easy: 1, medium: 2, hard: 3 };
  const filtered = rows.filter((q) => !exclude.has(q.id));
  // role-specific first, then matching difficulty, then the rest (each group shuffled)
  const groups = [filtered.filter((q) => q.role === role), filtered.filter((q) => !q.role && q.difficulty === difficulty), filtered.filter((q) => !q.role && q.difficulty !== difficulty && Math.abs(diffRank[q.difficulty] - diffRank[difficulty]) <= 1), filtered.filter((q) => !q.role && Math.abs(diffRank[q.difficulty] - diffRank[difficulty]) > 1)];
  return groups.flatMap(shuffle).slice(0, n).map((q) => ({ question: q.question, question_type: q.category, bank_question_id: q.id, key_points: json.parse(q.key_points, []), sample_answer: q.sample_answer }));
}

r.post('/start', validate(startSchema), ah(async (req, res) => {
  const b = req.body;
  const uid = req.user.id;
  const n = Math.max(3, Math.min(12, Math.round(b.durationMin / 3)));
  const resumeRow = b.useResume ? await get('SELECT id, text FROM resumes WHERE user_id = ? ORDER BY id DESC LIMIT 1', [uid]) : null;
  const parsed = resumeRow ? parseResume(resumeRow.text) : null;
  const profile = await get('SELECT degree, branch, technical_skills, programming_languages FROM profiles WHERE user_id = ?', [uid]) || {};
  const resumeSummary = parsed ? `skills: ${parsed.technicalSkills.join(', ')}; projects: ${parsed.projects.map((p) => p.title).slice(0, 4).join(' | ')}` : null;
  const profileSummary = `${profile.degree || ''} ${profile.branch || ''}; skills: ${[...json.parse(profile.technical_skills, []), ...json.parse(profile.programming_languages, [])].join(', ')}`;

  let questions = [];
  const notes = [];
  const wantsResume = ['resume', 'project'].includes(b.category);
  if (wantsResume && !parsed) return res.status(400).json({ error: 'Resume/project interviews need an uploaded resume. Upload one in the Resume Analyzer first, or choose another category.' });

  const hrCats = ['hr', 'behavioral', 'situational'];
  const techCats = ['technical', 'programming'];
  if (llmAvailable() && ['resume', 'project', 'role', 'mixed'].includes(b.category)) {
    try {
      questions = await generateQuestions({ role: b.targetRole, category: b.category === 'mixed' ? `${b.interviewType} (mixed: role, project, behavioural)` : b.category, interviewType: b.interviewType, difficulty: b.difficulty, count: b.category === 'mixed' ? Math.ceil(n / 2) : n, resumeSummary, profileSummary });
    } catch (e) {
      notes.push(`AI question generation failed (${e.message}); using the question bank.`);
    }
  }
  if (wantsResume && questions.length < n) questions.push(...resumeTemplateQuestions(parsed, b.targetRole, n - questions.length));
  // mixed / role interviews: about a third of the questions come from the candidate's own resume when one is available
  if (!questions.length && parsed && ['mixed', 'role'].includes(b.category)) questions.push(...resumeTemplateQuestions(parsed, b.targetRole, Math.max(1, Math.round(n / 3))));
  if (b.useResume && !resumeRow) notes.push('No resume uploaded yet, so no resume-based questions were included. Upload one in the Resume Analyzer to be asked about your own projects and experience.');
  if (questions.length < n) {
    let cats;
    if (b.category === 'mixed' || b.category === 'role') cats = b.interviewType === 'hr' ? hrCats : [...techCats, 'behavioral'];
    else if (wantsResume) cats = b.interviewType === 'hr' ? hrCats : techCats;
    else cats = [b.category];
    questions.push(...await bankQuestions({ categories: cats, role: b.targetRole, difficulty: b.difficulty, n: n - questions.length }));
  }
  if (questions.length < n) questions.push(...await bankQuestions({ categories: b.interviewType === 'hr' ? hrCats : [...techCats, ...hrCats], role: b.targetRole, difficulty: b.difficulty, n: n - questions.length, exclude: new Set(questions.map((q) => q.bank_question_id).filter(Boolean)) }));
  // always open with an introduction for HR / mixed interviews
  if ((b.interviewType === 'hr' || b.category === 'mixed') && !questions.some((q) => /tell me about yourself/i.test(q.question))) {
    const intro = (await bankQuestions({ categories: ['hr'], role: b.targetRole, difficulty: 'easy', n: 10 })).find((q) => /tell me about yourself/i.test(q.question));
    if (intro) questions = [intro, ...questions].slice(0, n);
  }
  questions = questions.slice(0, n);
  if (!questions.length) return res.status(500).json({ error: 'No interview questions available.' });

  const id = await transaction(async () => {
    const x = await run(`INSERT INTO interviews (user_id, target_role, category, interview_type, difficulty, duration_min, num_questions, resume_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [uid, b.targetRole, b.category, b.interviewType, b.difficulty, b.durationMin, questions.length, resumeRow?.id || null]);
    for (const [i, q] of questions.entries()) {
      await run('INSERT INTO interview_turns (interview_id, idx, question, question_type, bank_question_id, key_points, sample_answer) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [x.lastInsertRowid, i, q.question, q.question_type, q.bank_question_id || null, JSON.stringify(q.key_points || []), q.sample_answer || null]);
    }
    return x.lastInsertRowid;
  });
  res.status(201).json({ ...await state(id, uid), notes, resumeUsed: !!parsed && questions.some((q) => ['resume', 'project'].includes(q.question_type)) });
}));

function turnView(t, reveal) {
  const base = { idx: t.idx, question: t.question, type: t.question_type };
  if (!reveal) return base;
  return { ...base, answer: t.answer, answerMode: t.answer_mode, percentage: t.percentage, scores: json.parse(t.scores, null), feedback: json.parse(t.feedback, null), evaluator: t.evaluator };
}

async function state(id, uid) {
  const iv = await get('SELECT * FROM interviews WHERE id = ? AND user_id = ?', [id, uid]);
  if (!iv) return null;
  const turns = await all('SELECT * FROM interview_turns WHERE interview_id = ? ORDER BY idx', [id]);
  const answered = turns.filter((t) => t.answered_at && t.answered_at !== 'pending');
  const current = iv.status === 'in_progress' ? turns.find((t) => !t.answered_at || t.answered_at === 'pending') : null;
  return {
    id: iv.id, status: iv.status, targetRole: iv.target_role, category: iv.category, interviewType: iv.interview_type, difficulty: iv.difficulty,
    durationMin: iv.duration_min, startedAt: iv.started_at, total: turns.length, answeredCount: answered.length,
    rubric: rubricFor(iv.interview_type),
    current: current ? turnView(current, false) : null,
    answered: answered.map((t) => turnView(t, true)),
    report: iv.status === 'completed' ? reportView(iv) : null,
  };
}

function reportView(iv) {
  return {
    overall: iv.overall_percentage, classification: classify(iv.overall_percentage), evaluator: iv.evaluator, endedAt: iv.ended_at,
    criteria: json.parse(iv.criteria, {}), strengths: json.parse(iv.strengths, []), weaknesses: json.parse(iv.weaknesses, []),
    suggestions: json.parse(iv.suggestions, []), recommendedTopics: json.parse(iv.recommended_topics, []),
  };
}

r.get('/history', ah(async (req, res) => {
  const rows = await all(`SELECT id, target_role, category, interview_type, difficulty, num_questions, status, overall_percentage, criteria, started_at, ended_at, evaluator
                    FROM interviews WHERE user_id = ? ORDER BY id DESC LIMIT 50`, [req.user.id]);
  const done = rows.filter((x) => x.status === 'completed');
  res.json({
    interviews: rows.map((x) => ({ ...x, criteria: json.parse(x.criteria, {}), classification: x.status === 'completed' ? classify(x.overall_percentage) : null })),
    stats: {
      completed: done.length,
      average: done.length ? Math.round((done.reduce((a, x) => a + x.overall_percentage, 0) / done.length) * 100) / 100 : null,
      best: done.length ? Math.max(...done.map((x) => x.overall_percentage)) : null,
      latest: done[0]?.overall_percentage ?? null,
      previous: done[1]?.overall_percentage ?? null,
      change: done.length > 1 ? Math.round((done[0].overall_percentage - done[1].overall_percentage) * 100) / 100 : null,
    },
  });
}));

r.get('/:id', ah(async (req, res) => {
  const s = await state(Number(req.params.id), req.user.id);
  if (!s) return res.status(404).json({ error: 'Interview not found' });
  res.json(s);
}));

r.post('/:id/answer', validate(z.object({ idx: z.number().int().min(0), answer: z.string().max(8000), mode: z.enum(['text', 'voice']).default('text') })), ah(async (req, res) => {
  const iv = await get('SELECT * FROM interviews WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!iv) return res.status(404).json({ error: 'Interview not found' });
  if (iv.status !== 'in_progress') return res.status(409).json({ error: 'This interview has already ended' });
  const turn = await get('SELECT * FROM interview_turns WHERE interview_id = ? AND idx = ?', [iv.id, req.body.idx]);
  if (!turn) return res.status(404).json({ error: 'Question not found' });
  if (turn.answered_at) return res.status(409).json({ error: 'This question was already answered', state: await state(iv.id, req.user.id) });
  const firstOpen = (await get('SELECT MIN(idx) AS i FROM interview_turns WHERE interview_id = ? AND answered_at IS NULL', [iv.id])).i;
  if (firstOpen !== turn.idx) return res.status(409).json({ error: 'Please answer the current question first' });
  // mark as being answered to prevent duplicate concurrent submissions
  const lock = await run("UPDATE interview_turns SET answered_at = 'pending' WHERE id = ? AND answered_at IS NULL", [turn.id]);
  if (!lock.changes) return res.status(409).json({ error: 'Answer already being processed' });
  try {
    const ev = await evaluateAnswer({ question: turn.question, answer: req.body.answer, keyPoints: json.parse(turn.key_points, []), sampleAnswer: turn.sample_answer, interviewType: iv.interview_type, role: iv.target_role, difficulty: iv.difficulty });
    const feedback = { explanation: ev.explanation, did_well: ev.did_well, missing: ev.missing, improvements: ev.improvements, better_answer: ev.better_answer, evidence: ev.evidence };
    await transaction(async () => {
      await run("UPDATE interview_turns SET answer = ?, answer_mode = ?, scores = ?, percentage = ?, feedback = ?, evaluator = ?, answered_at = utc_now_text() WHERE id = ?",
        [req.body.answer, req.body.mode, JSON.stringify(ev.scores), ev.percentage, JSON.stringify(feedback), ev.evaluator, turn.id]);
      // rule-based follow-up (at most MAX_FOLLOW_UPS per interview), inserted as the very next question
      const used = (await get("SELECT COUNT(*) AS c FROM interview_turns WHERE interview_id = ? AND question_type = 'follow_up'", [iv.id])).c;
      const fu = used < MAX_FOLLOW_UPS ? ruleBasedFollowUp({ question: turn.question, questionType: turn.question_type, answer: req.body.answer, evaluation: ev, keyPoints: json.parse(turn.key_points, []) }) : null;
      if (fu) {
        // shift later questions down by one in two steps so UNIQUE(interview_id, idx) is never violated mid-update
        await run('UPDATE interview_turns SET idx = -idx - 2 WHERE interview_id = ? AND idx > ?', [iv.id, turn.idx]);
        await run('UPDATE interview_turns SET idx = -idx - 1 WHERE interview_id = ? AND idx < 0', [iv.id]);
        await run('INSERT INTO interview_turns (interview_id, idx, question, question_type, key_points, sample_answer) VALUES (?, ?, ?, ?, ?, ?)',
          [iv.id, turn.idx + 1, fu.question, fu.question_type, JSON.stringify(fu.key_points), fu.sample_answer]);
        await run('UPDATE interviews SET num_questions = num_questions + 1 WHERE id = ?', [iv.id]);
      }
    });
  } catch (e) {
    await run('UPDATE interview_turns SET answered_at = NULL WHERE id = ?', [turn.id]);
    throw e;
  }
  const s = await state(iv.id, req.user.id);
  res.json({ evaluation: s.answered.find((t) => t.idx === turn.idx), next: s.current, done: !s.current, state: s });
}));

r.post('/:id/finish', ah(async (req, res) => {
  const iv = await get('SELECT * FROM interviews WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!iv) return res.status(404).json({ error: 'Interview not found' });
  if (iv.status === 'completed') return res.json(await state(iv.id, req.user.id));
  const turns = await all("SELECT * FROM interview_turns WHERE interview_id = ? AND answered_at IS NOT NULL AND answered_at != 'pending' ORDER BY idx", [iv.id]);
  if (!turns.length) {
    await run("UPDATE interviews SET status = 'abandoned', ended_at = utc_now_text() WHERE id = ?", [iv.id]);
    return res.json({ ...await state(iv.id, req.user.id), message: 'Interview ended without any answers, so no score was recorded.' });
  }
  const rubric = rubricFor(iv.interview_type);
  const criteria = {};
  for (const c of rubric) {
    const vals = turns.map((t) => json.parse(t.scores, {})[c.key]).filter((v) => typeof v === 'number');
    criteria[c.key] = { label: c.label, weight: c.weight, percentage: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 10 : null };
  }
  const overall = Math.round((turns.reduce((a, t) => a + t.percentage, 0) / turns.length) * 100) / 100;
  const fbs = turns.map((t) => json.parse(t.feedback, {}));
  const strengths = [...Object.values(criteria).filter((c) => c.percentage >= 70).map((c) => `${c.label} (${c.percentage}%)`), ...new Set(fbs.flatMap((f) => f.did_well || []).slice(0, 4))];
  const weaknesses = [...Object.values(criteria).filter((c) => c.percentage !== null && c.percentage < 60).map((c) => `${c.label} (${c.percentage}%)`), ...new Set(fbs.flatMap((f) => (f.missing || []).map((m) => `Missed: ${m}`)).slice(0, 4))];
  const suggestions = [...new Set(fbs.flatMap((f) => f.improvements || []))].slice(0, 8);
  const topicMap = { technical_knowledge: 'Core CS fundamentals (DSA, OOP, DBMS, OS, CN)', problem_solving: 'Structured problem-solving and DSA practice', communication: 'Communication: structured, concise answers', clarity_confidence: 'Speaking practice for clarity and confidence', structure: 'STAR method for behavioural answers', self_awareness: 'Self-reflection: strengths, weaknesses, learnings', relevance: 'Answering exactly what is asked' };
  const recommendedTopics = Object.entries(criteria).filter(([, c]) => c.percentage !== null && c.percentage < 70).map(([k]) => topicMap[k]).filter(Boolean);
  const unanswered = iv.num_questions - turns.length;
  if (unanswered > 0) suggestions.unshift(`You ended with ${unanswered} unanswered question(s); the score is based on the ${turns.length} answered.`);
  const evaluator = [...new Set(turns.map((t) => t.evaluator))].join('+');
  await run(`UPDATE interviews SET status = 'completed', ended_at = utc_now_text(), overall_percentage = ?, criteria = ?, strengths = ?, weaknesses = ?, suggestions = ?, recommended_topics = ?, evaluator = ? WHERE id = ?`,
    [overall, JSON.stringify(criteria), JSON.stringify(strengths), JSON.stringify(weaknesses), JSON.stringify(suggestions), JSON.stringify(recommendedTopics), evaluator, iv.id]);
  await run("DELETE FROM interview_turns WHERE interview_id = ? AND (answered_at IS NULL OR answered_at = 'pending')", [iv.id]);
  await run('UPDATE interviews SET num_questions = ? WHERE id = ?', [turns.length, iv.id]);
  const badges = await recordActivity(req.user.id, 'interview', `Mock interview (${iv.target_role}): ${overall}%`, 30, iv.id);
  await autoCompleteTasks(req.user.id, { category: 'interview' });
  res.json({ ...await state(iv.id, req.user.id), xpEarned: 30, badges });
}));

export default r;
