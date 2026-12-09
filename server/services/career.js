// Skill-gap detection and career recommendations (deterministic skill matching + assessment evidence).
import { all, get, json, run } from '../db.js';
import { ROLES, findRole } from '../seed/roles.js';
import { normalizeSkill } from '../nlp.js';
import { roleSkillMatch } from './resumeAnalyzer.js';
import { performanceSummary, strengthsAndWeaknesses } from './analytics.js';

/** Union of skills the student declared in their profile and skills extracted from their latest analysed resume. */
export async function studentSkills(userId) {
  const p = await get('SELECT technical_skills, programming_languages, soft_skills FROM profiles WHERE user_id = ?', [userId]) || {};
  const declared = [...json.parse(p.technical_skills, []), ...json.parse(p.programming_languages, []), ...json.parse(p.soft_skills, [])].map(normalizeSkill);
  const latest = await get('SELECT result FROM resume_analyses WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1', [userId]);
  const r = latest ? json.parse(latest.result, {}) : {};
  const fromResume = [...(r.extracted?.technicalSkills || []), ...(r.extracted?.softSkills || [])];
  return { all: [...new Set([...declared, ...fromResume])], declared: [...new Set(declared)], fromResume: [...new Set(fromResume)] };
}

async function sectionAccuracy(userId) {
  const rows = await all(`SELECT q.section, SUM(CASE WHEN aa.is_correct = 1 THEN 1 ELSE 0 END) AS c, SUM(CASE WHEN aa.is_correct IS NOT NULL THEN 1 ELSE 0 END) AS n
                    FROM assessment_answers aa JOIN assessments a ON a.id = aa.assessment_id JOIN questions q ON q.id = aa.question_id
                    WHERE a.user_id = ? AND a.status = 'submitted' AND q.category = 'technical' GROUP BY q.section`, [userId]);
  return Object.fromEntries(rows.filter((r) => r.n > 0).map((r) => [r.section, Math.round((r.c / r.n) * 1000) / 10]));
}

/**
 * Readiness for a role = weighted mix of available evidence (missing evidence is excluded, not zero):
 *   skills match 50%, relevant technical-subject accuracy 25%, coding score (scaled by role's codingWeight) 15%,
 *   aptitude + interview average 10%.
 */
export async function roleReadiness(userId, role, ctx = null) {
  const c = ctx || { skills: (await studentSkills(userId)).all, perf: await performanceSummary(userId), sections: await sectionAccuracy(userId) };
  const sm = roleSkillMatch(c.skills, role);
  const parts = [{ key: 'skills', label: 'Skill match', value: sm.percentage, weight: 50 }];
  const subj = role.subjects.map((s) => c.sections[s]).filter((v) => typeof v === 'number');
  if (subj.length) parts.push({ key: 'subjects', label: 'Relevant technical subjects', value: Math.round((subj.reduce((a, b) => a + b, 0) / subj.length) * 10) / 10, weight: 25 });
  const coding = c.perf.categories.coding.score;
  if (typeof coding === 'number') parts.push({ key: 'coding', label: 'Coding', value: coding, weight: Math.round(15 * (0.5 + role.codingWeight * 1.25)) });
  const soft = [c.perf.categories.aptitude.score, c.perf.categories.interview.score].filter((v) => typeof v === 'number');
  if (soft.length) parts.push({ key: 'aptitude_interview', label: 'Aptitude & interview', value: Math.round((soft.reduce((a, b) => a + b, 0) / soft.length) * 10) / 10, weight: 10 });
  const wsum = parts.reduce((a, p) => a + p.weight, 0);
  const readiness = Math.round((parts.reduce((a, p) => a + p.value * p.weight, 0) / wsum) * 10) / 10;
  return { role: role.name, readiness, parts, skillMatch: sm, evidenceCoverage: Math.round((parts.length / 4) * 100) };
}

export async function careerRecommendations(userId) {
  const skills = await studentSkills(userId);
  const ctx = { skills: skills.all, perf: await performanceSummary(userId), sections: await sectionAccuracy(userId) };
  const profile = await get('SELECT target_role, career_interests FROM profiles WHERE user_id = ?', [userId]) || {};
  const interests = json.parse(profile.career_interests, []).map((s) => s.toLowerCase());
  const ranked = (await Promise.all(ROLES.map(async (r) => {
    const rr = await roleReadiness(userId, r, ctx);
    const interestMatch = interests.some((i) => r.name.toLowerCase().includes(i) || i.includes(r.name.toLowerCase().split(' ')[0]));
    return { ...rr, interestMatch, learn: r.learn, projects: r.projects, technologies: [...rr.skillMatch.missingCore, ...rr.skillMatch.missingExtra].slice(0, 6) };
  }))).sort((a, b) => b.readiness - a.readiness);
  const target = findRole(profile.target_role);
  return {
    skillsUsed: skills,
    insufficientData: skills.all.length === 0 && ctx.perf.overall.insufficientData,
    target: target ? ranked.find((r) => r.role === target.name) : null,
    recommendations: ranked.slice(0, 5),
    all: ranked.map((r) => ({ role: r.role, readiness: r.readiness })),
    method: 'Deterministic skill matching against role requirement profiles, combined with assessment evidence (weights documented in the API).',
  };
}

export async function skillGap(userId, roleName) {
  const prof = await get('SELECT target_role FROM profiles WHERE user_id = ?', [userId]) || {};
  const role = findRole(roleName || prof.target_role) || ROLES[0];
  const skills = await studentSkills(userId);
  const sw = await strengthsAndWeaknesses(userId);
  const perf = await performanceSummary(userId);
  const sm = roleSkillMatch(skills.all, role);
  const sections = await sectionAccuracy(userId);
  const weakSubjects = role.subjects.map((s) => ({ subject: s, accuracy: sections[s] ?? null })).filter((s) => s.accuracy === null || s.accuracy < 60);
  const weakAptitude = sw.weak.filter((t) => t.category === 'aptitude');
  const weakTechnical = sw.weak.filter((t) => t.category === 'technical');

  const plan = [];
  for (const s of sm.missingCore) plan.push({ priority: 'High', item: `Learn ${s}`, why: `Core requirement for ${role.name}` });
  for (const g of sm.missingGroups) plan.push({ priority: 'High', item: `Learn ${g}`, why: `${role.name} needs at least one of these` });
  for (const s of weakSubjects) plan.push({ priority: s.accuracy === null ? 'Medium' : 'High', item: `${s.accuracy === null ? 'Take a diagnostic test in' : 'Revise'} ${s.subject}`, why: s.accuracy === null ? 'No assessment data yet' : `Accuracy ${s.accuracy}% (< 60%)` });
  for (const t of weakAptitude.slice(0, 4)) plan.push({ priority: 'Medium', item: `Practise ${t.topic}`, why: `Aptitude accuracy ${t.accuracy}%` });
  for (const t of sw.codingWeak.slice(0, 3)) plan.push({ priority: 'Medium', item: `Solve more ${t.topic} coding problems`, why: `Best coding score in topic ${t.accuracy}%` });
  for (const s of sm.missingExtra.slice(0, 3)) plan.push({ priority: 'Low', item: `Explore ${s}`, why: 'Good-to-have skill for this role' });

  // skill development tracking via snapshots (one per day at most)
  const snapshot = { date: new Date().toISOString().slice(0, 10), role: role.name, skillMatch: sm.percentage, sections, overall: perf.overall.overall };
  const last = await get('SELECT data, created_at FROM skill_snapshots WHERE user_id = ? ORDER BY id DESC LIMIT 1', [userId]);
  const lastData = last ? json.parse(last.data, {}) : null;
  if (!lastData || lastData.date !== snapshot.date) await run('INSERT INTO skill_snapshots (user_id, data) VALUES (?, ?)', [userId, JSON.stringify(snapshot)]);
  const first = await get('SELECT data FROM skill_snapshots WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  const firstData = first ? json.parse(first.data, {}) : snapshot;
  const improvements = Object.keys(sections).map((s) => ({ subject: s, from: firstData.sections?.[s] ?? null, to: sections[s], change: typeof firstData.sections?.[s] === 'number' ? Math.round((sections[s] - firstData.sections[s]) * 10) / 10 : null }));

  return {
    role: role.name, skills, skillMatch: sm, weakSubjects, weakAptitude, weakTechnical, codingWeak: sw.codingWeak,
    strong: sw.strong, plan, recommendedTopics: [...new Set([...sm.missingCore, ...weakSubjects.map((s) => s.subject), ...weakAptitude.map((t) => t.topic)])].slice(0, 10),
    tracking: { since: firstData.date, skillMatchFrom: firstData.skillMatch ?? null, skillMatchNow: sm.percentage, overallFrom: firstData.overall ?? null, overallNow: perf.overall.overall, subjects: improvements },
  };
}
