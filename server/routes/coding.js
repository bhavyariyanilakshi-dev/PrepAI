import { Router } from 'express';
import { z } from 'zod';
import { all, get, run, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { runTests, LANGUAGES, executorInfo, estimateComplexity } from '../services/executor.js';
import { scoreCoding, classify } from '../scoring.js';
import { recordActivity } from '../services/gamification.js';
import { autoCompleteTasks } from '../services/planner.js';

const r = Router();
r.use(auth);
const busy = new Set(); // one execution per user at a time (prevents duplicate/double submissions)

r.get('/info', (req, res) => res.json({ executor: executorInfo(), languages: Object.fromEntries(Object.entries(LANGUAGES).map(([k, v]) => [k, v.label])) }));

r.get('/problems', ah(async (req, res) => {
  const rows = await all(`SELECT p.id, p.slug, p.title, p.difficulty, p.topic,
      (SELECT MAX(percentage) FROM coding_submissions s WHERE s.problem_id = p.id AND s.user_id = @u) AS best,
      (SELECT COUNT(*) FROM coding_submissions s WHERE s.problem_id = p.id AND s.user_id = @u) AS attempts
    FROM coding_problems p WHERE p.is_active = 1 ORDER BY CASE p.difficulty WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, p.id`, { u: req.user.id });
  const solved = rows.filter((p) => p.best === 100).length;
  const attempted = rows.filter((p) => p.attempts > 0);
  res.json({
    problems: rows.map((p) => ({ ...p, status: p.best === 100 ? 'solved' : p.attempts ? 'attempted' : 'new' })),
    stats: { total: rows.length, solved, attempted: attempted.length, score: attempted.length ? Math.round((attempted.reduce((a, p) => a + p.best, 0) / attempted.length) * 100) / 100 : null },
  });
}));

r.get('/problems/:slug', ah(async (req, res) => {
  const p = await get('SELECT * FROM coding_problems WHERE slug = ? AND is_active = 1', [req.params.slug]);
  if (!p) return res.status(404).json({ error: 'Problem not found' });
  const subs = await all('SELECT id, language, status, passed, total, percentage, runtime_ms, created_at FROM coding_submissions WHERE user_id = ? AND problem_id = ? ORDER BY id DESC LIMIT 20', [req.user.id, p.id]);
  const hidden = json.parse(p.hidden_tests, []);
  res.json({
    id: p.id, slug: p.slug, title: p.title, difficulty: p.difficulty, topic: p.topic, statement: p.statement,
    inputFormat: p.input_format, outputFormat: p.output_format, constraints: p.constraints,
    samples: json.parse(p.sample_tests, []), sampleExplanation: p.sample_explanation || null, hiddenCount: hidden.length,
    starterCode: json.parse(p.starter_code, {}), timeLimitMs: p.time_limit_ms, memoryLimitMb: p.memory_limit_mb,
    // solution explanation unlocks after the first graded submission
    solution: subs.length ? { explanation: p.solution_explanation, time: p.expected_time, space: p.expected_space } : null,
    submissions: subs,
  });
}));

const codeSchema = z.object({ problemId: z.number().int(), language: z.enum(Object.keys(LANGUAGES)), code: z.string().min(1).max(64 * 1024), customInput: z.string().max(10000).optional() });

async function guarded(userId, fn) {
  if (busy.has(userId)) throw Object.assign(new Error('A previous run is still executing — please wait.'), { status: 429 });
  busy.add(userId);
  try { return await fn(); } finally { busy.delete(userId); }
}

r.post('/run', validate(codeSchema), ah(async (req, res) => {
  const p = await get('SELECT * FROM coding_problems WHERE id = ? AND is_active = 1', [req.body.problemId]);
  if (!p) return res.status(404).json({ error: 'Problem not found' });
  const samples = json.parse(p.sample_tests, []);
  const tests = req.body.customInput !== undefined ? [{ input: req.body.customInput, output: '' }] : samples;
  const out = await guarded(req.user.id, () => runTests({ language: req.body.language, code: req.body.code, tests, timeLimitMs: p.time_limit_ms, memoryLimitMb: p.memory_limit_mb }));
  res.json({
    status: req.body.customInput !== undefined && out.status !== 'compile_error' && out.status !== 'error' ? 'custom' : out.status,
    compileError: out.compileError,
    results: out.results.map((x, i) => ({ ...x, input: tests[i].input, expected: req.body.customInput !== undefined ? null : tests[i].output })),
  });
}));

r.post('/submit', validate(codeSchema.omit({ customInput: true })), ah(async (req, res) => {
  const p = await get('SELECT * FROM coding_problems WHERE id = ? AND is_active = 1', [req.body.problemId]);
  if (!p) return res.status(404).json({ error: 'Problem not found' });
  const samples = json.parse(p.sample_tests, []);
  const hidden = json.parse(p.hidden_tests, []);
  const tests = [...samples, ...hidden];
  const out = await guarded(req.user.id, () => runTests({ language: req.body.language, code: req.body.code, tests, timeLimitMs: p.time_limit_ms, memoryLimitMb: p.memory_limit_mb }));
  if (out.status === 'error') return res.status(503).json({ error: out.compileError });
  const passed = out.results.filter((x) => x.passed).length;
  const total = tests.length;
  const pct = out.status === 'compile_error' ? 0 : scoreCoding(passed, total);
  const complexity = estimateComplexity(req.body.code, req.body.language);
  const feedback = {
    ...complexity, expectedTime: p.expected_time, expectedSpace: p.expected_space,
    note: 'Heuristic static estimate from loop nesting / sorting / recursion — not a formal proof.',
    timedOut: out.results.some((x) => x.status === 'time_limit'),
  };
  // Hidden test details (input/expected/output) never leave the server — only pass/fail and status.
  const results = out.results.map((x, i) => (i < samples.length
    ? { kind: 'sample', index: i + 1, passed: x.passed, status: x.status, input: samples[i].input, expected: samples[i].output, stdout: x.stdout, stderr: x.stderr, timeMs: x.timeMs }
    : { kind: 'hidden', index: i - samples.length + 1, passed: x.passed, status: x.status, timeMs: x.timeMs }));
  const runtime = out.results.length ? Math.max(...out.results.map((x) => x.timeMs || 0)) : null;
  const prevAccepted = await get("SELECT id FROM coding_submissions WHERE user_id = ? AND problem_id = ? AND status = 'accepted' LIMIT 1", [req.user.id, p.id]);
  const ins = await run(`INSERT INTO coding_submissions (user_id, problem_id, language, code, status, passed, total, percentage, results, runtime_ms, complexity_feedback)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [req.user.id, p.id, req.body.language, req.body.code, out.status, passed, total, pct, JSON.stringify(results), runtime, JSON.stringify(feedback)]);
  const xp = out.status === 'accepted' && !prevAccepted ? (p.difficulty === 'hard' ? 40 : p.difficulty === 'medium' ? 25 : 15) : pct > 0 ? 3 : 1;
  const badges = await recordActivity(req.user.id, 'coding', `${p.title}: ${passed}/${total} tests (${pct}%)`, xp, ins.lastInsertRowid);
  if (pct > 0) await autoCompleteTasks(req.user.id, { category: 'coding', topics: [p.topic] });
  res.json({
    submissionId: ins.lastInsertRowid, status: out.status, compileError: out.compileError, passed, total, percentage: pct, classification: classify(pct),
    results, complexity: feedback, xpEarned: xp, badges,
    solution: { explanation: p.solution_explanation, time: p.expected_time, space: p.expected_space },
  });
}));

r.get('/submissions', ah(async (req, res) => {
  const pid = req.query.problemId ? Number(req.query.problemId) : null;
  const rows = await all(`SELECT s.id, s.problem_id, p.title, p.slug, p.difficulty, s.language, s.status, s.passed, s.total, s.percentage, s.runtime_ms, s.created_at
                    FROM coding_submissions s JOIN coding_problems p ON p.id = s.problem_id WHERE s.user_id = ?${pid ? ' AND s.problem_id = ?' : ''} ORDER BY s.id DESC LIMIT 100`, pid ? [req.user.id, pid] : [req.user.id]);
  res.json({ submissions: rows });
}));

r.get('/submissions/:id', ah(async (req, res) => {
  const s = await get('SELECT * FROM coding_submissions WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!s) return res.status(404).json({ error: 'Submission not found' });
  res.json({ ...s, results: json.parse(s.results, []), complexity_feedback: json.parse(s.complexity_feedback, null) });
}));

export default r;
