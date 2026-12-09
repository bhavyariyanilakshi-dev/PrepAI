import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { all, get, run, json } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { RESUME_TYPES, resumeKind, analyzeResumeText, aiResumeFeedback } from '../services/resumeAnalyzer.js';
import { resumeTemplateQuestions, generateQuestions } from '../services/interviewEngine.js';
import { parseResume } from '../nlp.js';
import { llmAvailable } from '../services/llm.js';
import { recordActivity } from '../services/gamification.js';
import { autoCompleteTasks } from '../services/planner.js';

const r = Router();
r.use(auth);

// Secure upload: memory storage, 5 MB cap, one file, PDF or DOCX by extension + MIME, then magic-byte and
// parser checks in the extractor. Originals are kept outside the web root under server/data/uploads with random
// names (never the user's file name), and are only served back to their owner as an attachment.
const MAX_BYTES = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5 },
  fileFilter: (req, file, cb) => {
    const ok = !!resumeKind(file.originalname, file.mimetype);
    cb(ok ? null : Object.assign(new Error('Only PDF (.pdf) and Word (.docx) files are accepted. Legacy .doc files are not supported.'), { status: 400 }), ok);
  },
});
// resolved per call so tests (and deployments) can point UPLOAD_DIR elsewhere
const uploadRoot = () => (process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'uploads', 'resumes'));
const filePath = (key) => {
  const root = uploadRoot();
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw Object.assign(new Error('Invalid storage key'), { status: 400 });
  return p;
};
const removeStored = async (key) => { if (key) await fs.rm(filePath(key), { force: true }).catch(() => {}); };

const safeName = (n) => String(n).replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 120);

r.post('/upload', (req, res, next) => upload.single('resume')(req, res, (e) => {
  if (e?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'The file is larger than 5 MB.' });
  if (e) return res.status(e.status || 400).json({ error: e.message });
  next();
}), ah(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please attach a PDF or DOCX file in the "resume" field' });
  if (!req.file.size) return res.status(400).json({ error: 'The file is empty.' });
  const kind = resumeKind(req.file.originalname, req.file.mimetype);
  const text = await RESUME_TYPES[kind].extract(req.file.buffer);
  const sha256 = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
  const same = await get('SELECT version FROM resumes WHERE user_id = ? AND sha256 = ? ORDER BY version DESC LIMIT 1', [req.user.id, sha256]);
  if (same) return res.status(409).json({ error: `This exact file is already uploaded as version ${same.version}. Select that version to analyse it again.` });

  const storageKey = `${req.user.id}/${crypto.randomBytes(16).toString('hex')}${RESUME_TYPES[kind].ext}`;
  await fs.mkdir(path.dirname(filePath(storageKey)), { recursive: true });
  await fs.writeFile(filePath(storageKey), req.file.buffer, { mode: 0o600, flag: 'wx' });
  try {
    const version = ((await get('SELECT MAX(version) AS v FROM resumes WHERE user_id = ?', [req.user.id])).v || 0) + 1;
    const ins = await run(`INSERT INTO resumes (user_id, filename, version, size_bytes, text, mime_type, file_kind, storage_key, sha256)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [req.user.id, safeName(req.file.originalname), version, req.file.size, text, RESUME_TYPES[kind].mime, kind, storageKey, sha256]);
    res.status(201).json({ resume: { id: ins.lastInsertRowid, filename: safeName(req.file.originalname), version, size: req.file.size, kind, characters: text.length, replacesVersion: version > 1 ? version - 1 : null } });
  } catch (e) {
    await removeStored(storageKey); // keep disk and database consistent
    throw e;
  }
}));

// Download the original file (owner only). Older resumes uploaded before files were stored have none.
r.get('/:id/file', ah(async (req, res) => {
  const rs = await get('SELECT filename, mime_type, storage_key FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!rs) return res.status(404).json({ error: 'Resume not found' });
  if (!rs.storage_key) return res.status(404).json({ error: 'The original file was not stored for this older upload (only its extracted text was kept).' });
  let buf;
  try { buf = await fs.readFile(filePath(rs.storage_key)); } catch { return res.status(404).json({ error: 'The stored file is missing.' }); }
  res.setHeader('Content-Type', rs.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${rs.filename.replace(/"/g, '')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
}));

r.get('/', ah(async (req, res) => {
  const resumes = await all('SELECT id, filename, version, size_bytes, uploaded_at, file_kind, (storage_key IS NOT NULL) AS has_file FROM resumes WHERE user_id = ? ORDER BY version DESC', [req.user.id]);
  const analyses = await all('SELECT id, resume_id, target_role, overall_score, created_at, CASE WHEN jd_text IS NOT NULL AND jd_text != \'\' THEN 1 ELSE 0 END AS with_jd FROM resume_analyses WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]);
  res.json({ resumes, analyses, aiFeedbackAvailable: llmAvailable() });
}));

r.delete('/:id', ah(async (req, res) => {
  const rs = await get('SELECT storage_key FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!rs) return res.status(404).json({ error: 'Resume not found' });
  await run('DELETE FROM resumes WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  await removeStored(rs.storage_key);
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
