import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { all, get, run, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { extractPdfText, analyzeResumeText, aiResumeFeedback } from '../services/resumeAnalyzer.js';
import { resumeTemplateQuestions, generateQuestions } from '../services/interviewEngine.js';
import { parseResume } from '../nlp.js';
import { llmAvailable } from '../services/llm.js';
import { recordActivity } from '../services/gamification.js';
import { autoCompleteTasks } from '../services/planner.js';

const r = Router();
r.use(auth);

// Secure upload: memory storage only, 5 MB cap, PDF MIME + magic-byte check (in extractPdfText).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === 'application/pdf' && /\.pdf$/i.test(file.originalname);
    cb(ok ? null : Object.assign(new Error('Only PDF files are accepted'), { status: 400 }), ok);
  },
});

const safeName = (n) => String(n).replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120);

r.post('/upload', upload.single('resume'), ah(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please attach a PDF file in the "resume" field' });
  const text = await extractPdfText(req.file.buffer);
  const version = ((await get('SELECT MAX(version) AS v FROM resumes WHERE user_id = ?', [req.user.id])).v || 0) + 1;
  const ins = await run('INSERT INTO resumes (user_id, filename, version, size_bytes, text) VALUES (?, ?, ?, ?, ?)', [req.user.id, safeName(req.file.originalname), version, req.file.size, text]);
  res.status(201).json({ resume: { id: ins.lastInsertRowid, filename: safeName(req.file.originalname), version, size: req.file.size, characters: text.length } });
}));

r.get('/', ah(async (req, res) => {
  const resumes = await all('SELECT id, filename, version, size_bytes, uploaded_at FROM resumes WHERE user_id = ? ORDER BY version DESC', [req.user.id]);
  const analyses = await all('SELECT id, resume_id, target_role, overall_score, created_at, CASE WHEN jd_text IS NOT NULL AND jd_text != \'\' THEN 1 ELSE 0 END AS with_jd FROM resume_analyses WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]);
  res.json({ resumes, analyses, aiFeedbackAvailable: llmAvailable() });
}));

r.delete('/:id', ah(async (req, res) => {
  const x = await run('DELETE FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!x.changes) return res.status(404).json({ error: 'Resume not found' });
  res.json({ deleted: true });
}));

r.post('/:id/analyze', validate(z.object({ targetRole: z.string().max(80).optional().nullable(), jobDescription: z.string().max(15000).optional().nullable() })), ah(async (req, res) => {
  const rs = await get('SELECT * FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!rs) return res.status(404).json({ error: 'Resume not found' });
  const prof = await get('SELECT target_role FROM profiles WHERE user_id = ?', [req.user.id]);
  const targetRole = req.body.targetRole || prof?.target_role || null;
  const result = analyzeResumeText(rs.text, { targetRole, jdText: req.body.jobDescription });
  result.ai = await aiResumeFeedback(rs.text, result, targetRole);
  const prev = await get('SELECT overall_score FROM resume_analyses WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
  result.previousScore = prev?.overall_score ?? null;
  const ins = await run('INSERT INTO resume_analyses (resume_id, user_id, target_role, jd_text, overall_score, result) VALUES (?, ?, ?, ?, ?, ?)',
    [rs.id, req.user.id, targetRole, req.body.jobDescription || null, result.overall, JSON.stringify(result)]);
  const badges = await recordActivity(req.user.id, 'resume', `Resume v${rs.version} analysed: ${result.overall}%`, 10, ins.lastInsertRowid);
  await autoCompleteTasks(req.user.id, { category: 'resume' });
  res.json({ analysisId: ins.lastInsertRowid, resume: { id: rs.id, filename: rs.filename, version: rs.version }, targetRole, result, badges });
}));

r.get('/analyses/:id', ah(async (req, res) => {
  const a = await get('SELECT * FROM resume_analyses WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!a) return res.status(404).json({ error: 'Analysis not found' });
  const rs = await get('SELECT id, filename, version FROM resumes WHERE id = ?', [a.resume_id]);
  res.json({ analysisId: a.id, resume: rs, targetRole: a.target_role, createdAt: a.created_at, result: json.parse(a.result, {}) });
}));

r.get('/:id/questions', ah(async (req, res) => {
  const rs = await get('SELECT * FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!rs) return res.status(404).json({ error: 'Resume not found' });
  const parsed = parseResume(rs.text);
  const prof = await get('SELECT target_role FROM profiles WHERE user_id = ?', [req.user.id]);
  let questions = [], source = 'template';
  if (llmAvailable()) {
    try {
      questions = await generateQuestions({ role: prof?.target_role || 'Software Engineer', category: 'resume and project based', interviewType: 'technical', difficulty: 'medium', count: 6, resumeSummary: `skills: ${parsed.technicalSkills.join(', ')}; projects: ${parsed.projects.map((p) => `${p.title} — ${p.details.join(' ')}`).join(' | ').slice(0, 1500)}` });
      source = 'llm';
    } catch { /* fall back */ }
  }
  if (!questions.length) questions = resumeTemplateQuestions(parsed, prof?.target_role, 8);
  res.json({ source, questions: questions.map((q) => ({ question: q.question, type: q.question_type, keyPoints: q.key_points.map((k) => k.point) })) });
}));

export default r;
