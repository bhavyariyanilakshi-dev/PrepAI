// Performance analytics computed from real database records. Shared by dashboard, analytics, planner,
// skill-gap detection, career recommendation and reports.
import { all, get, json, getSetting } from '../db.js';
import { DEFAULT_SCORING, categoryScore, overallScore, classify, improvement, percentage } from '../scoring.js';

export async function scoringConfig() {
  return { ...DEFAULT_SCORING, ...(await getSetting('scoring', DEFAULT_SCORING) || {}) };
}

/** Completed attempt percentages per category, newest first. */
export async function categoryHistory(userId, sinceIso = null) {
  const since = sinceIso ? ' AND submitted_at >= @since' : '';
  const mcq = await all(`SELECT id, category, title, percentage, marks_obtained, max_marks, correct, incorrect, unattempted, time_taken_sec, submitted_at AS date
                   FROM assessments WHERE user_id = @u AND status = 'submitted'${since} ORDER BY submitted_at DESC, id DESC`, { u: userId, since: sinceIso });
  const interviews = await all(`SELECT id, 'interview' AS category, target_role || ' – ' || category AS title, overall_percentage AS percentage, ended_at AS date
                          FROM interviews WHERE user_id = @u AND status = 'completed'${sinceIso ? ' AND ended_at >= @since' : ''} ORDER BY ended_at DESC, id DESC`, { u: userId, since: sinceIso });
  // coding: one data point per submission (each graded by test cases passed)
  const coding = await all(`SELECT s.id, 'coding' AS category, p.title AS title, s.percentage, s.passed, s.total, s.created_at AS date, s.problem_id
                      FROM coding_submissions s JOIN coding_problems p ON p.id = s.problem_id
                      WHERE s.user_id = @u AND s.status != 'run'${sinceIso ? ' AND s.created_at >= @since' : ''} ORDER BY s.created_at DESC, s.id DESC`, { u: userId, since: sinceIso });
  return {
    aptitude: mcq.filter((a) => a.category === 'aptitude' || a.category === 'company' ),
    technical: mcq.filter((a) => a.category === 'technical'),
    revision: mcq.filter((a) => a.category === 'revision'),
    coding,
    interview: interviews,
  };
}

/** Coding category score = mean over attempted problems of the BEST percentage achieved (latest window of problems). */
async function codingScore(userId, window) {
  const rows = await all(`SELECT problem_id, MAX(percentage) AS best, MAX(created_at) AS last FROM coding_submissions
                    WHERE user_id = ? AND status != 'run' GROUP BY problem_id ORDER BY last DESC`, [userId]);
  return { score: categoryScore(rows.map((r) => r.best), Math.max(window, 10)), problems: rows.length };
}

export async function performanceSummary(userId) {
  const cfg = await scoringConfig();
  const h = await categoryHistory(userId);
  const cats = {};
  for (const c of ['aptitude', 'technical', 'interview']) {
    const pcts = h[c].map((a) => a.percentage);
    cats[c] = {
      score: categoryScore(pcts, cfg.categoryWindow),
      attempts: pcts.length,
      latest: pcts[0] ?? null,
      previous: pcts[1] ?? null,
      change: improvement(pcts[0], pcts[1]),
      best: pcts.length ? Math.max(...pcts) : null,
      average: pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100) / 100 : null,
    };
  }
  const cs = await codingScore(userId, cfg.categoryWindow);
  const cp = h.coding.map((s) => s.percentage);
  cats.coding = { score: cs.score, attempts: cp.length, problemsAttempted: cs.problems, latest: cp[0] ?? null, previous: cp[1] ?? null, change: improvement(cp[0], cp[1]), best: cp.length ? Math.max(...cp) : null, average: cp.length ? Math.round((cp.reduce((a, b) => a + b, 0) / cp.length) * 100) / 100 : null };
  for (const c of Object.keys(cats)) cats[c].classification = classify(cats[c].score);

  const overall = overallScore(Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v.score])), cfg.weights);
  const resume = await get('SELECT overall_score, created_at FROM resume_analyses WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1', [userId]);
  return { categories: cats, overall, weights: cfg.weights, resumeScore: resume ? { score: resume.overall_score, date: resume.created_at, classification: classify(resume.overall_score) } : null };
}

/** Topic-wise accuracy from every answered MCQ. */
export async function topicAccuracy(userId, { since = null } = {}) {
  const rows = await all(`SELECT q.category, q.section, q.topic, aa.is_correct, aa.time_spent_sec
                    FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id JOIN questions q ON q.id = aa.question_id
                    WHERE a.user_id = @u AND a.status = 'submitted'${since ? ' AND a.submitted_at >= @since' : ''}`, { u: userId, since });
  const map = new Map();
  for (const r of rows) {
    const key = `${r.category}|${r.section}|${r.topic}`;
    const m = map.get(key) || { category: r.category, section: r.section, topic: r.topic, correct: 0, incorrect: 0, unattempted: 0, time: 0, timed: 0 };
    if (r.is_correct === 1) m.correct++; else if (r.is_correct === 0) m.incorrect++; else m.unattempted++;
    if (r.time_spent_sec) { m.time += r.time_spent_sec; m.timed++; }
    map.set(key, m);
  }
  return [...map.values()].map((m) => {
    const attempted = m.correct + m.incorrect;
    return { ...m, attempted, total: attempted + m.unattempted, accuracy: attempted ? percentage(m.correct, attempted) : null, avgTimeSec: m.timed ? Math.round(m.time / m.timed) : null };
  }).sort((a, b) => (a.accuracy ?? 101) - (b.accuracy ?? 101));
}

/** Weak = accuracy < 60% with ≥ 2 attempted; strong = ≥ 80% with ≥ 2 attempted. */
export async function strengthsAndWeaknesses(userId) {
  const topics = await topicAccuracy(userId);
  const eligible = topics.filter((t) => t.attempted >= 2);
  const weak = eligible.filter((t) => t.accuracy < 60);
  const strong = eligible.filter((t) => t.accuracy >= 80).sort((a, b) => b.accuracy - a.accuracy);
  // coding topics
  const codingTopics = await all(`SELECT p.topic, MAX(s.percentage) AS best FROM coding_submissions s JOIN coding_problems p ON p.id = s.problem_id
                            WHERE s.user_id = ? AND s.status != 'run' GROUP BY p.id`, [userId]);
  const ct = new Map();
  for (const r of codingTopics) { const c = ct.get(r.topic) || { sum: 0, n: 0 }; c.sum += r.best; c.n++; ct.set(r.topic, c); }
  const coding = [...ct.entries()].map(([topic, c]) => ({ category: 'coding', section: 'Coding', topic, accuracy: Math.round(c.sum / c.n), attempted: c.n }));
  return {
    topics, weak, strong,
    codingWeak: coding.filter((c) => c.accuracy < 60),
    codingStrong: coding.filter((c) => c.accuracy >= 80),
  };
}

export async function timeAnalysis(userId) {
  const r = await get(`SELECT AVG(time_taken_sec) AS avgTest, SUM(time_taken_sec) AS total, COUNT(*) AS n,
                 SUM(correct + incorrect + unattempted) AS questions FROM assessments WHERE user_id = ? AND status = 'submitted'`, [userId]);
  const perQ = await get(`SELECT AVG(aa.time_spent_sec) AS avgQ, AVG(CASE WHEN aa.is_correct = 1 THEN aa.time_spent_sec END) AS avgCorrect,
                    AVG(CASE WHEN aa.is_correct = 0 THEN aa.time_spent_sec END) AS avgWrong
                    FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id WHERE a.user_id = ? AND aa.time_spent_sec IS NOT NULL`, [userId]);
  return {
    assessments: r.n,
    avgTestSec: r.avgTest != null ? Math.round(r.avgTest) : null,
    totalPracticeSec: r.total || 0,
    avgPerQuestionSec: perQ.avgQ != null ? Math.round(perQ.avgQ) : r.questions ? Math.round((r.total || 0) / r.questions) : null,
    avgCorrectSec: perQ.avgCorrect != null ? Math.round(perQ.avgCorrect) : null,
    avgWrongSec: perQ.avgWrong != null ? Math.round(perQ.avgWrong) : null,
  };
}

export async function trend(userId, days = 30) {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const h = await categoryHistory(userId, since);
  const points = [];
  for (const [cat, rows] of Object.entries(h)) for (const r of rows) if (typeof r.percentage === 'number') points.push({ date: String(r.date).slice(0, 10), category: cat, percentage: r.percentage });
  const byDate = new Map();
  for (const p of points) {
    const d = byDate.get(p.date) || { date: p.date };
    d[`${p.category}_sum`] = (d[`${p.category}_sum`] || 0) + p.percentage;
    d[`${p.category}_n`] = (d[`${p.category}_n`] || 0) + 1;
    byDate.set(p.date, d);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((d) => {
    const out = { date: d.date };
    for (const c of ['aptitude', 'technical', 'coding', 'interview', 'revision']) if (d[`${c}_n`]) out[c] = Math.round(d[`${c}_sum`] / d[`${c}_n`]);
    return out;
  });
}

export async function periodReport(userId, period) {
  const days = period === 'monthly' ? 30 : period === 'weekly' ? 7 : 3650;
  const since = new Date(Date.now() - days * 86400000).toISOString().replace('T', ' ').slice(0, 19);
  const h = await categoryHistory(userId, since);
  const summary = {};
  for (const [cat, rows] of Object.entries(h)) {
    const p = rows.map((r) => r.percentage).filter((x) => typeof x === 'number');
    summary[cat] = { attempts: p.length, average: p.length ? Math.round((p.reduce((a, b) => a + b, 0) / p.length) * 100) / 100 : null, best: p.length ? Math.max(...p) : null };
  }
  const tasks = await get(`SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done FROM study_tasks WHERE user_id = ? AND date >= ?`, [userId, since.slice(0, 10)]);
  const xp = await get('SELECT COALESCE(SUM(xp),0) AS xp FROM activities WHERE user_id = ? AND created_at >= ?', [userId, since]);
  return { period, since, summary, topics: await topicAccuracy(userId, { since }), tasks: { total: tasks.total || 0, done: tasks.done || 0 }, xpEarned: xp.xp };
}

export async function readiness(userId) {
  const perf = await performanceSummary(userId);
  const sw = await strengthsAndWeaknesses(userId);
  const profile = await get('SELECT target_role FROM profiles WHERE user_id = ?', [userId]);
  return { ...perf, weakTopics: sw.weak, strongTopics: sw.strong, targetRole: profile?.target_role || null };
}

export async function recentAssessments(userId, limit = 10) {
  return (await all(`SELECT id, category, title, percentage, marks_obtained, max_marks, correct, incorrect, unattempted, time_taken_sec, submitted_at
              FROM assessments WHERE user_id = ? AND status = 'submitted' ORDER BY submitted_at DESC, id DESC LIMIT ?`, [userId, limit]))
    .map((a) => ({ ...a, classification: classify(a.percentage) }));
}

export function parseRow(row, fields) {
  if (!row) return row;
  const out = { ...row };
  for (const f of fields) out[f] = json.parse(row[f], null);
  return out;
}
