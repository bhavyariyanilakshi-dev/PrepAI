// Dashboard, analytics, reports, career, skill gap, gamification, leaderboard and notifications.
import { Router } from 'express';
import { all, get, run, getSetting } from '../db.js';
import { auth, ah } from '../middleware.js';
import { performanceSummary, strengthsAndWeaknesses, timeAnalysis, trend, periodReport, recentAssessments, scoringConfig } from '../services/analytics.js';
import { gamificationSummary, notify } from '../services/gamification.js';
import { careerRecommendations, skillGap } from '../services/career.js';
import { planOverview, todayIso } from '../services/planner.js';
import { classify } from '../scoring.js';
import { loadProfile } from './profile.js';

const r = Router();
r.use(auth);

function recommendations(userId, perf, sw, plan) {
  const recs = [];
  const c = perf.categories;
  if (c.aptitude.attempts === 0) recs.push({ title: 'Take your first aptitude test', reason: 'No aptitude data yet', link: '/assessments?category=aptitude' });
  if (c.technical.attempts === 0) recs.push({ title: 'Take a technical assessment', reason: 'No technical data yet', link: '/assessments?category=technical' });
  if (c.coding.attempts === 0) recs.push({ title: 'Solve your first coding problem', reason: 'No coding submissions yet', link: '/coding' });
  if (c.interview.attempts === 0) recs.push({ title: 'Try an AI mock interview', reason: 'No interview data yet', link: '/ai-interview' });
  for (const t of sw.weak.slice(0, 3)) recs.push({ title: `Practise ${t.topic}`, reason: `${t.accuracy}% accuracy in ${t.section}`, link: `/assessments?${new URLSearchParams({ category: t.category, section: t.section, topic: t.topic })}` });
  for (const t of sw.codingWeak.slice(0, 2)) recs.push({ title: `More ${t.topic} problems`, reason: `Best coding score ${t.accuracy}%`, link: `/coding?topic=${encodeURIComponent(t.topic)}` });
  if (!perf.resumeScore) recs.push({ title: 'Analyse your resume', reason: 'Resume score is not available yet', link: '/resume-analyzer' });
  if (!plan) recs.push({ title: 'Create a personalised study plan', reason: 'Plans adapt to your weak topics', link: '/study-planner' });
  if (sw.weak.length >= 2) recs.push({ title: 'Take a personalised revision test', reason: 'Built from your weak topics and past mistakes', link: '/assessments?mode=revision' });
  return recs.slice(0, 6);
}

r.get('/dashboard', ah(async (req, res) => {
  const uid = req.user.id;
  const perf = await performanceSummary(uid);
  const sw = await strengthsAndWeaknesses(uid);
  const plan = await planOverview(uid);
  const goalMin = (await get('SELECT daily_goal_minutes FROM profiles WHERE user_id = ?', [uid]))?.daily_goal_minutes || 60;
  const t = todayIso();
  const todayMinutes = (await get(`SELECT COALESCE(SUM(time_taken_sec),0) AS s FROM assessments WHERE user_id = ? AND status = 'submitted' AND date(submitted_at) = ?`, [uid, t])).s / 60;
  const todayDone = plan ? plan.today.filter((x) => x.status === 'done').reduce((a, x) => a + x.minutes, 0) : 0;
  // daily reminder notification (once per day) when tasks are pending
  if (plan && plan.today.some((x) => x.status === 'pending') && !await get("SELECT id FROM notifications WHERE user_id = ? AND title LIKE 'Today%' AND date(created_at) = ?", [uid, t])) {
    await notify(uid, `Today's plan: ${plan.today.filter((x) => x.status === 'pending').length} task(s) pending`, plan.today.filter((x) => x.status === 'pending').map((x) => x.title).slice(0, 3).join(' · '), '/study-planner');
  }
  res.json({
    profile: await loadProfile(uid),
    performance: perf,
    strongTopics: sw.strong.slice(0, 5),
    weakTopics: sw.weak.slice(0, 5),
    codingWeak: sw.codingWeak, codingStrong: sw.codingStrong,
    recentAssessments: await recentAssessments(uid, 5),
    trend: await trend(uid, 30),
    recommendations: recommendations(uid, perf, sw, plan),
    dailyGoal: { targetMinutes: goalMin, practiceMinutes: Math.round(todayMinutes), plannedTasks: plan ? plan.today.length : 0, completedTasks: plan ? plan.today.filter((x) => x.status === 'done').length : 0, completedTaskMinutes: todayDone },
    todayTasks: plan ? plan.today : [],
    recentActivity: await all('SELECT type, description, xp, created_at FROM activities WHERE user_id = ? ORDER BY id DESC LIMIT 8', [uid]),
    gamification: await gamificationSummary(uid),
  });
}));

r.get('/analytics', ah(async (req, res) => {
  const uid = req.user.id;
  const perf = await performanceSummary(uid);
  const sw = await strengthsAndWeaknesses(uid);
  const totals = await get(`SELECT COALESCE(SUM(correct),0) AS correct, COALESCE(SUM(incorrect),0) AS incorrect, COALESCE(SUM(unattempted),0) AS unattempted FROM assessments WHERE user_id = ? AND status = 'submitted'`, [uid]);
  const history = await all(`SELECT id, category, title, percentage, time_taken_sec, submitted_at FROM assessments WHERE user_id = ? AND status = 'submitted' ORDER BY id DESC LIMIT 30`, [uid]);
  res.json({
    performance: perf, topics: sw.topics, strong: sw.strong, weak: sw.weak, codingWeak: sw.codingWeak, codingStrong: sw.codingStrong,
    answers: totals, time: await timeAnalysis(uid), trend: await trend(uid, Number(req.query.days) || 90),
    weekly: await periodReport(uid, 'weekly'), monthly: await periodReport(uid, 'monthly'),
    history: history.map((h) => ({ ...h, classification: classify(h.percentage) })),
    scoring: { weights: (await scoringConfig()).weights, window: (await scoringConfig()).categoryWindow, formula: 'Percentage = (Marks obtained / Total marks) × 100; overall = weighted mean over completed categories with weights re-normalised.' },
  });
}));

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

r.get('/analytics/report', ah(async (req, res) => {
  const uid = req.user.id;
  const period = ['weekly', 'monthly', 'all'].includes(req.query.period) ? req.query.period : 'all';
  const format = req.query.format === 'csv' ? 'csv' : 'html';
  const user = await get('SELECT name, email FROM users WHERE id = ?', [uid]);
  if (format === 'csv') {
    const rows = await all(`SELECT 'assessment' AS kind, category, title, percentage, marks_obtained, max_marks, correct, incorrect, unattempted, time_taken_sec, submitted_at AS date FROM assessments WHERE user_id = ? AND status = 'submitted'
                      UNION ALL SELECT 'interview', 'interview', target_role || ' ' || category, overall_percentage, NULL, NULL, NULL, NULL, NULL, NULL, ended_at FROM interviews WHERE user_id = ? AND status = 'completed'
                      UNION ALL SELECT 'coding', 'coding', p.title, s.percentage, s.passed, s.total, NULL, NULL, NULL, NULL, s.created_at FROM coding_submissions s JOIN coding_problems p ON p.id = s.problem_id WHERE s.user_id = ?
                      ORDER BY date DESC`, [uid, uid, uid]);
    const head = 'kind,category,title,percentage,marks_obtained,max_marks,correct,incorrect,unattempted,time_taken_sec,date';
    const csv = [head, ...rows.map((x) => head.split(',').map((k) => `"${String(x[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="prepai-attempts-${todayIso()}.csv"`);
    return res.send(csv);
  }
  const perf = await performanceSummary(uid);
  const rep = await periodReport(uid, period);
  const sw = await strengthsAndWeaknesses(uid);
  const cat = (k) => perf.categories[k];
  const row = (label, v) => `<tr><td>${esc(label)}</td><td>${v === null || v === undefined ? '—' : `${v}%`}</td><td>${esc(classify(v))}</td></tr>`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>PrepAI report – ${esc(user.name)}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:860px;margin:32px auto;color:#1e1b4b;padding:0 16px}h1{color:#6d28d9}h2{margin-top:28px;border-bottom:2px solid #ede9fe;padding-bottom:4px}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #ddd6fe;padding:6px 10px;text-align:left;font-size:14px}th{background:#f5f3ff}.big{font-size:40px;font-weight:700;color:#6d28d9}.muted{color:#6b7280;font-size:13px}@media print{button{display:none}}</style></head><body>
<button onclick="window.print()" style="float:right;padding:8px 14px">Print / Save as PDF</button>
<h1>PrepAI Preparation Report</h1><p><b>${esc(user.name)}</b> · ${esc(user.email)}<br><span class="muted">Period: ${esc(period)} · Generated ${new Date().toLocaleString('en-IN')}</span></p>
<h2>Overall preparation</h2><div class="big">${perf.overall.overall ?? '—'}${perf.overall.overall !== null ? '%' : ''}</div><p>${esc(perf.overall.classification)}${perf.overall.missing.length ? ` <span class="muted">(not yet attempted: ${esc(perf.overall.missing.join(', '))}; weights re-normalised)</span>` : ''}</p>
<table><tr><th>Category</th><th>Score</th><th>Classification</th></tr>${row('Aptitude', cat('aptitude').score)}${row('Technical', cat('technical').score)}${row('Coding', cat('coding').score)}${row('AI mock interview', cat('interview').score)}</table>
<p>Resume score (separate): ${perf.resumeScore ? `${perf.resumeScore.score}% – ${esc(perf.resumeScore.classification)}` : 'not analysed yet'}</p>
<h2>Activity in this period</h2><table><tr><th>Category</th><th>Attempts</th><th>Average</th><th>Best</th></tr>${Object.entries(rep.summary).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.attempts}</td><td>${v.average ?? '—'}${v.average !== null ? '%' : ''}</td><td>${v.best ?? '—'}${v.best !== null ? '%' : ''}</td></tr>`).join('')}</table>
<p>Study-plan tasks completed: ${rep.tasks.done}/${rep.tasks.total} · XP earned: ${rep.xpEarned}</p>
<h2>Strong topics</h2>${sw.strong.length ? `<ul>${sw.strong.slice(0, 8).map((t) => `<li>${esc(t.topic)} (${esc(t.section)}) – ${t.accuracy}%</li>`).join('')}</ul>` : '<p class="muted">Not enough data yet.</p>'}
<h2>Topics to improve</h2>${sw.weak.length ? `<ul>${sw.weak.slice(0, 8).map((t) => `<li>${esc(t.topic)} (${esc(t.section)}) – ${t.accuracy}%</li>`).join('')}</ul>` : '<p class="muted">No weak topics identified yet.</p>'}
<h2>Topic-wise accuracy (${esc(period)})</h2><table><tr><th>Section</th><th>Topic</th><th>Correct/Attempted</th><th>Accuracy</th></tr>${rep.topics.map((t) => `<tr><td>${esc(t.section)}</td><td>${esc(t.topic)}</td><td>${t.correct}/${t.attempted}</td><td>${t.accuracy ?? '—'}${t.accuracy !== null ? '%' : ''}</td></tr>`).join('') || '<tr><td colspan="4">No attempts in this period.</td></tr>'}</table>
<p class="muted">Percentages use (marks obtained ÷ total marks) × 100. Category scores are the average of the latest ${(await scoringConfig()).categoryWindow} attempts.</p></body></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="prepai-report-${period}-${todayIso()}.html"`);
  res.send(html);
}));

r.get('/career', ah(async (req, res) => res.json(await careerRecommendations(req.user.id))));
r.get('/skill-gap', ah(async (req, res) => res.json(await skillGap(req.user.id, req.query.role))));
r.get('/gamification', ah(async (req, res) => res.json(await gamificationSummary(req.user.id))));

r.get('/leaderboard', ah(async (req, res) => {
  const period = req.query.period === 'weekly' ? 'weekly' : 'all';
  const since = new Date(Date.now() - 7 * 86400000).toISOString().replace('T', ' ').slice(0, 19);
  const hidden = await getSetting('hidden_students', []); // students an admin has hidden from listings
  const rows = period === 'weekly'
    ? await all(`SELECT u.id, u.name, u.streak, COALESCE(SUM(a.xp),0) AS xp, p.college FROM users u LEFT JOIN activities a ON a.user_id = u.id AND a.created_at >= ? LEFT JOIN profiles p ON p.user_id = u.id
           WHERE u.role = 'student' AND u.is_active = 1 AND u.id <> ALL(?::int[]) GROUP BY u.id, p.college HAVING COALESCE(SUM(a.xp),0) > 0 ORDER BY xp DESC, u.id LIMIT 50`, [since, hidden])
    : await all(`SELECT u.id, u.name, u.streak, u.xp, p.college FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.role = 'student' AND u.is_active = 1 AND u.id <> ALL(?::int[]) AND u.xp > 0 ORDER BY u.xp DESC, u.id LIMIT 50`, [hidden]);
  const withStats = await Promise.all(rows.map(async (x, i) => {
    const s = await get(`SELECT COUNT(*) AS tests, AVG(percentage) AS avg FROM assessments WHERE user_id = ? AND status = 'submitted'`, [x.id]);
    const badges = (await get('SELECT COUNT(*) AS c FROM badges_earned WHERE user_id = ?', [x.id])).c;
    // only first name + initial to protect privacy
    const parts = x.name.trim().split(/\s+/);
    return { rank: i + 1, id: x.id, name: parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0], college: x.college || null, xp: x.xp, streak: x.streak, tests: s.tests, avgScore: s.avg ? Math.round(s.avg * 10) / 10 : null, badges, isMe: x.id === req.user.id };
  }));
  const me = withStats.find((x) => x.isMe);
  let myRank = me?.rank ?? null;
  if (!me && period === 'all') {
    const u = await get('SELECT xp FROM users WHERE id = ?', [req.user.id]);
    myRank = u.xp > 0 ? (await get("SELECT COUNT(*) + 1 AS r FROM users WHERE role = 'student' AND is_active = 1 AND id <> ALL(?::int[]) AND xp > ?", [hidden, u.xp])).r : null;
  }
  res.json({ period, leaders: withStats, myRank });
}));

r.get('/notifications', ah(async (req, res) => {
  res.json({ notifications: await all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30', [req.user.id]), unread: (await get('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id])).c });
}));
r.post('/notifications/read', ah(async (req, res) => {
  await run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
}));

export default r;
