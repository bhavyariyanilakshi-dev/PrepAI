import { Router } from 'express';
import { z } from 'zod';
import { get, run } from '../db.js';
import { auth, validate } from '../middleware.js';
import { createPlan, adaptPlan, planOverview, todayIso } from '../services/planner.js';
import { recordActivity } from '../services/gamification.js';

const r = Router();
r.use(auth);

r.get('/', (req, res) => res.json({ overview: planOverview(req.user.id) }));

r.post('/', validate(z.object({
  goal: z.enum(['Campus placements', 'Off-campus placements', 'Technical interviews', 'Aptitude tests', 'Coding assessments', 'Company-specific preparation']).default('Campus placements'),
  targetRole: z.string().trim().min(2).max(80),
  weeks: z.coerce.number().int().min(1).max(12).default(4),
  minutesPerDay: z.coerce.number().int().min(30).max(480).default(90),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})), (req, res) => {
  createPlan(req.user.id, req.body);
  run('UPDATE profiles SET target_role = COALESCE(target_role, ?) WHERE user_id = ?', [req.body.targetRole, req.user.id]);
  res.status(201).json({ overview: planOverview(req.user.id) });
});

r.post('/adapt', (req, res) => {
  const x = adaptPlan(req.user.id);
  if (!x) return res.status(404).json({ error: 'No active plan' });
  res.json({ ...x, overview: planOverview(req.user.id) });
});

r.patch('/tasks/:id', validate(z.object({ status: z.enum(['pending', 'done', 'skipped']) })), (req, res) => {
  const t = get('SELECT * FROM study_tasks WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!t) return res.status(404).json({ error: 'Task not found' });
  if (t.date > todayIso() && req.body.status === 'done') return res.status(400).json({ error: 'You cannot complete a future task yet' });
  run('UPDATE study_tasks SET status = ?, completed_at = ? WHERE id = ?', [req.body.status, req.body.status === 'done' ? new Date().toISOString() : null, t.id]);
  let badges = [];
  if (req.body.status === 'done' && t.status !== 'done') badges = recordActivity(req.user.id, 'task', `Study task: ${t.title}`, 5, t.id);
  res.json({ overview: planOverview(req.user.id), badges });
});

export default r;
