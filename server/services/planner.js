// Adaptive study planner: recommendation logic driven by the student's actual assessment data.
// Topic priority weight = 0.5 + (100 − accuracy)/100 for weak topics; untested areas get diagnostic tasks;
// a smooth weighted round-robin spreads topics across days so the weakest topics recur most often.
import { all, get, run, transaction, json } from '../db.js';
import { requestToday } from '../clientDate.js';
import { findRole, ROLES } from '../seed/roles.js';
import { TECHNICAL_SECTIONS } from '../seed/technical.js';
import { performanceSummary, strengthsAndWeaknesses } from './analytics.js';

const APT_SECTIONS = ['Quantitative Aptitude', 'Logical Reasoning', 'Verbal Ability', 'Data Interpretation', 'Analytical Reasoning'];
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// the student's local date for this request (see clientDate.js), falling back to UTC
export const todayIso = () => requestToday();
const q = (o) => new URLSearchParams(o).toString();

async function buildCandidates(userId, roleName) {
  const role = findRole(roleName) || ROLES[0];
  const perf = await performanceSummary(userId);
  const sw = await strengthsAndWeaknesses(userId);
  const items = [];
  const seen = new Set();
  const push = (it) => { const k = `${it.category}|${it.topic}`; if (!seen.has(k)) { seen.add(k); items.push(it); } };

  for (const t of sw.weak) {
    push({ category: t.category, section: t.section, topic: t.topic, weight: 0.5 + (100 - t.accuracy) / 100,
      reason: `Weak topic: ${t.accuracy}% accuracy over ${t.attempted} questions`, link: `/assessments?${q({ category: t.category, section: t.section, topic: t.topic })}` });
  }
  // role subjects without enough data -> diagnostic practice
  const testedSections = new Set(sw.topics.filter((t) => t.category === 'technical' && t.attempted >= 2).map((t) => t.section));
  for (const s of role.subjects) {
    if (!testedSections.has(s)) push({ category: 'technical', section: s, topic: s, weight: 0.7, reason: `Relevant to ${role.name}; not enough assessment data yet`, link: `/assessments?${q({ category: 'technical', section: s })}` });
  }
  const testedApt = new Set(sw.topics.filter((t) => t.category === 'aptitude' && t.attempted >= 2).map((t) => t.section));
  for (const s of APT_SECTIONS) {
    if (!testedApt.has(s)) push({ category: 'aptitude', section: s, topic: s, weight: 0.6, reason: 'Not enough aptitude data in this section yet (needs ≥ 2 answers per topic)', link: `/assessments?${q({ category: 'aptitude', section: s })}` });
  }
  // moderate topics (60–80%) keep a lower weight for maintenance
  for (const t of sw.topics.filter((x) => x.attempted >= 2 && x.accuracy >= 60 && x.accuracy < 80)) {
    push({ category: t.category, section: t.section, topic: t.topic, weight: 0.35, reason: `Moderate accuracy (${t.accuracy}%) — keep practising`, link: `/assessments?${q({ category: t.category, section: t.section, topic: t.topic })}` });
  }
  if (!items.length) for (const s of [...APT_SECTIONS, ...TECHNICAL_SECTIONS.slice(0, 4)]) push({ category: APT_SECTIONS.includes(s) ? 'aptitude' : 'technical', section: s, topic: s, weight: 0.4, reason: 'General revision', link: `/assessments?${q({ category: APT_SECTIONS.includes(s) ? 'aptitude' : 'technical', section: s })}` });

  const codingTopics = sw.codingWeak.map((t) => ({ topic: t.topic, reason: `Coding topic needs work (${t.accuracy}%)` }));
  return { role, perf, items, codingTopics };
}

function weightedSequence(items, n) {
  const cur = items.map(() => 0);
  const total = items.reduce((a, i) => a + i.weight, 0);
  const out = [];
  for (let k = 0; k < n; k++) {
    let best = 0;
    for (let i = 0; i < items.length; i++) { cur[i] += items[i].weight; if (cur[i] > cur[best]) best = i; }
    cur[best] -= total;
    out.push(items[best]);
  }
  return out;
}

async function generateTasks({ planId, userId, startDate, days, minutesPerDay, ctx, hasResume }) {
  const { items, codingTopics, role, perf } = ctx;
  const tasks = [];
  const practiceSeq = weightedSequence(items, days * 2);
  const codingMinutes = Math.round(minutesPerDay * Math.min(0.45, 0.2 + role.codingWeight * 0.6));
  const practiceMinutes = Math.round((minutesPerDay - codingMinutes) * 0.7);
  const reviewMinutes = minutesPerDay - codingMinutes - practiceMinutes;
  let ci = 0;
  for (let d = 0; d < days; d++) {
    const date = addDays(startDate, d);
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 Sun
    if (d === 0 && !hasResume) tasks.push({ date, title: 'Upload and analyse your resume', category: 'resume', topic: null, minutes: 15, link: '/resume-analyzer', reason: 'Resume score and skills feed your recommendations' });
    if (d === 0 && perf.overall.insufficientData) tasks.push({ date, title: 'Take a diagnostic aptitude test (10 questions)', category: 'aptitude', topic: null, minutes: 15, link: '/assessments?category=aptitude', reason: 'No assessment data yet — establishes your baseline' });
    const a = practiceSeq[d * 2], b = practiceSeq[d * 2 + 1];
    tasks.push({ date, title: `Practice: ${a.topic}${a.topic !== a.section ? ` (${a.section})` : ''}`, category: a.category, topic: a.topic, minutes: practiceMinutes, link: a.link, reason: a.reason });
    if (dow === 6) {
      tasks.push({ date, title: `AI mock interview — ${role.name}`, category: 'interview', topic: null, minutes: Math.max(20, reviewMinutes), link: '/ai-interview', reason: 'Weekly interview practice' });
    } else if (dow === 0) {
      tasks.push({ date, title: 'Personalised revision test (weak topics + past mistakes)', category: 'revision', topic: null, minutes: Math.max(15, reviewMinutes), link: '/assessments?mode=revision', reason: 'Weekly spaced revision' });
    } else if (b && b !== a) {
      tasks.push({ date, title: `Review concepts: ${b.topic}`, category: b.category, topic: b.topic, minutes: reviewMinutes, link: b.link, reason: b.reason });
    }
    const ct = codingTopics.length ? codingTopics[ci++ % codingTopics.length] : null;
    tasks.push({ date, title: ct ? `Coding: solve a ${ct.topic} problem` : 'Coding: solve one new problem', category: 'coding', topic: ct?.topic || null, minutes: codingMinutes, link: ct ? `/coding?topic=${encodeURIComponent(ct.topic)}` : '/coding', reason: ct?.reason || `Coding matters for ${role.name}` });
  }
  for (const t of tasks) {
    await run('INSERT INTO study_tasks (plan_id, user_id, date, title, category, topic, minutes, link, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [planId, userId, t.date, t.title, t.category, t.topic, t.minutes, t.link, t.reason]);
  }
  return tasks.length;
}

export async function createPlan(userId, { goal, targetRole, weeks, minutesPerDay, startDate }) {
  const ctx = await buildCandidates(userId, targetRole);
  const start = startDate || todayIso();
  const hasResume = !!await get('SELECT id FROM resume_analyses WHERE user_id = ? LIMIT 1', [userId]);
  return await transaction(async () => {
    await run('UPDATE study_plans SET is_active = 0 WHERE user_id = ? AND is_active = 1', [userId]);
    const basis = { weakTopics: ctx.items.slice(0, 12).map((i) => ({ topic: i.topic, category: i.category, weight: Math.round(i.weight * 100) / 100, reason: i.reason })), overall: ctx.perf.overall.overall, role: ctx.role.name };
    const r = await run('INSERT INTO study_plans (user_id, goal, target_role, start_date, weeks, minutes_per_day, basis) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, goal, ctx.role.name, start, weeks, minutesPerDay, JSON.stringify(basis)]);
    await generateTasks({ planId: r.lastInsertRowid, userId, startDate: start, days: weeks * 7, minutesPerDay, ctx, hasResume });
    return r.lastInsertRowid;
  });
}

/** Re-plan remaining days from today using the latest assessment data. Completed/past tasks are preserved. */
export async function adaptPlan(userId) {
  const plan = await get('SELECT * FROM study_plans WHERE user_id = ? AND is_active = 1', [userId]);
  if (!plan) return null;
  const t = todayIso();
  const end = addDays(plan.start_date, plan.weeks * 7 - 1);
  if (t > end) return { planId: plan.id, regenerated: 0, message: 'Plan period has ended — create a new plan.' };
  const ctx = await buildCandidates(userId, plan.target_role);
  const hasResume = !!await get('SELECT id FROM resume_analyses WHERE user_id = ? LIMIT 1', [userId]);
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${t}T00:00:00Z`)) / 86400000) + 1;
  const n = await transaction(async () => {
    await run("DELETE FROM study_tasks WHERE plan_id = ? AND status = 'pending' AND date >= ?", [plan.id, t]);
    const basis = { weakTopics: ctx.items.slice(0, 12).map((i) => ({ topic: i.topic, category: i.category, weight: Math.round(i.weight * 100) / 100, reason: i.reason })), overall: ctx.perf.overall.overall, role: ctx.role.name, adaptedAt: new Date().toISOString() };
    await run('UPDATE study_plans SET basis = ?, updated_at = utc_now_text() WHERE id = ?', [JSON.stringify(basis), plan.id]);
    return await generateTasks({ planId: plan.id, userId, startDate: t, days, minutesPerDay: plan.minutes_per_day, ctx, hasResume });
  });
  return { planId: plan.id, regenerated: n };
}

/** Auto-complete today's matching pending task when the student finishes the corresponding activity. */
export async function autoCompleteTasks(userId, { category, topics = [] }) {
  const t = todayIso();
  const pending = await all("SELECT id, category, topic FROM study_tasks WHERE user_id = ? AND date = ? AND status = 'pending'", [userId, t]);
  const done = [];
  for (const task of pending) {
    const catOk = task.category === category || (category === 'company' && task.category === 'aptitude');
    const topicOk = !task.topic || topics.includes(task.topic);
    if (catOk && topicOk) {
      await run("UPDATE study_tasks SET status = 'done', completed_at = utc_now_text() WHERE id = ?", [task.id]);
      done.push(task.id);
    }
  }
  return done;
}

export async function planOverview(userId) {
  const plan = await get('SELECT * FROM study_plans WHERE user_id = ? AND is_active = 1', [userId]);
  if (!plan) return null;
  const tasks = await all('SELECT * FROM study_tasks WHERE plan_id = ? ORDER BY date, id', [plan.id]);
  const t = todayIso();
  const weeks = [];
  for (let w = 0; w < plan.weeks; w++) {
    const from = addDays(plan.start_date, w * 7), to = addDays(plan.start_date, w * 7 + 6);
    const wt = tasks.filter((x) => x.date >= from && x.date <= to);
    weeks.push({ week: w + 1, from, to, total: wt.length, done: wt.filter((x) => x.status === 'done').length, minutesPlanned: wt.reduce((a, x) => a + x.minutes, 0), minutesDone: wt.filter((x) => x.status === 'done').reduce((a, x) => a + x.minutes, 0) });
  }
  return {
    plan: { ...plan, basis: json.parse(plan.basis, {}) },
    tasks,
    today: tasks.filter((x) => x.date === t),
    overdue: tasks.filter((x) => x.date < t && x.status === 'pending'),
    weeks,
    progress: { total: tasks.length, done: tasks.filter((x) => x.status === 'done').length },
  };
}
