import { Router } from 'express';
import { z } from 'zod';
import { get, run, all, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { ROLE_NAMES } from '../seed/roles.js';
import { TECH_SKILLS, SOFT_SKILLS } from '../nlp.js';

const r = Router();
r.use(auth);

const list = z.array(z.string().trim().min(1).max(60)).max(60).default([]);
const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).regex(/^[0-9+\-\s()]*$/, 'invalid phone').optional().nullable(),
  college: z.string().trim().max(160).optional().nullable(),
  degree: z.string().trim().max(80).optional().nullable(),
  branch: z.string().trim().max(80).optional().nullable(),
  graduation_year: z.coerce.number().int().min(1990).max(2040).optional().nullable(),
  cgpa: z.coerce.number().min(0).max(10).optional().nullable(),
  technical_skills: list.optional(),
  programming_languages: list.optional(),
  soft_skills: list.optional(),
  career_interests: list.optional(),
  target_role: z.string().trim().max(80).optional().nullable(),
  linkedin: z.string().trim().max(200).optional().nullable(),
  github: z.string().trim().max(200).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  daily_goal_minutes: z.coerce.number().int().min(10).max(600).optional(),
});

const LIST_FIELDS = ['technical_skills', 'programming_languages', 'soft_skills', 'career_interests'];

export async function loadProfile(userId) {
  const u = await get('SELECT id, name, email, role, xp, streak, created_at FROM users WHERE id = ?', [userId]);
  const p = await get('SELECT * FROM profiles WHERE user_id = ?', [userId]) || {};
  for (const f of LIST_FIELDS) p[f] = json.parse(p[f], []);
  const fields = ['college', 'degree', 'branch', 'graduation_year', 'cgpa', 'target_role'];
  const filled = fields.filter((f) => p[f] !== null && p[f] !== undefined && p[f] !== '').length + (p.technical_skills.length ? 1 : 0) + (p.programming_languages.length ? 1 : 0);
  const hasResume = !!await get('SELECT id FROM resumes WHERE user_id = ? LIMIT 1', [userId]);
  return { user: u, profile: p, completion: Math.round(((filled + (hasResume ? 1 : 0)) / (fields.length + 3)) * 100), hasResume };
}

r.get('/', ah(async (req, res) => res.json(await loadProfile(req.user.id))));

r.get('/options', (req, res) => res.json({
  roles: ROLE_NAMES,
  technicalSkills: Object.keys(TECH_SKILLS),
  languages: ['Python', 'Java', 'C', 'C++', 'JavaScript', 'TypeScript', 'C#', 'Go', 'Kotlin', 'SQL', 'R', 'PHP', 'Swift'],
  softSkills: Object.keys(SOFT_SKILLS),
  interests: ['Software Development', 'Web Development', 'Data Science', 'Machine Learning', 'Cloud', 'DevOps', 'Cybersecurity', 'Mobile Development', 'Testing / QA', 'Data Analytics', 'Business Analysis'],
}));

r.put('/', validate(profileSchema), ah(async (req, res) => {
  const b = req.body;
  if (b.name) await run('UPDATE users SET name = ? WHERE id = ?', [b.name, req.user.id]);
  const cols = Object.keys(profileSchema.shape).filter((k) => k !== 'name' && b[k] !== undefined);
  if (!await get('SELECT user_id FROM profiles WHERE user_id = ?', [req.user.id])) await run('INSERT INTO profiles (user_id) VALUES (?)', [req.user.id]);
  if (cols.length) {
    const sets = cols.map((c) => `${c} = @${c}`).join(', ');
    const params = { uid: req.user.id };
    for (const c of cols) params[c] = LIST_FIELDS.includes(c) ? JSON.stringify([...new Set(b[c])]) : b[c];
    await run(`UPDATE profiles SET ${sets}, updated_at = utc_now_text() WHERE user_id = @uid`, params);
  }
  res.json(await loadProfile(req.user.id));
}));

// UI preferences (currently the colour theme), stored per user so they follow the account across devices.
r.get('/preferences', ah(async (req, res) => {
  const p = await get('SELECT theme FROM profiles WHERE user_id = ?', [req.user.id]);
  res.json({ theme: p?.theme ?? null });
}));

r.put('/preferences', validate(z.object({ theme: z.enum(['dark', 'light']) })), ah(async (req, res) => {
  await run(`INSERT INTO profiles (user_id, theme) VALUES (?, ?)
             ON CONFLICT (user_id) DO UPDATE SET theme = excluded.theme, updated_at = utc_now_text()`, [req.user.id, req.body.theme]);
  res.json({ theme: req.body.theme });
}));

r.get('/activity', ah(async (req, res) => {
  res.json({ activities: await all('SELECT type, description, xp, created_at FROM activities WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]) });
}));

export default r;
