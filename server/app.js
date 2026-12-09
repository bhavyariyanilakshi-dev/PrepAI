import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { errorHandler } from './middleware.js';
import { clientDateMiddleware } from './clientDate.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import assessmentRoutes from './routes/assessments.js';
import codingRoutes from './routes/coding.js';
import interviewRoutes from './routes/interview.js';
import resumeRoutes from './routes/resume.js';
import plannerRoutes from './routes/planner.js';
import tutorRoutes from './routes/tutor.js';
import insightRoutes from './routes/insights.js';
import adminRoutes from './routes/admin.js';
import { llmInfo } from './services/llm.js';
import { executorInfo } from './services/executor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  const origins = (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim());
  app.use('/api', cors({ origin: (o, cb) => cb(null, !o || origins.includes(o)), credentials: false }));
  app.use(express.json({ limit: '6mb' }));
  app.use('/api', clientDateMiddleware);
  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: Number(process.env.API_RATE_LIMIT || 300), standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (req, res) => res.json({ ok: true, llm: llmInfo(), executor: { mode: executorInfo().mode } }));
  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/assessments', assessmentRoutes);
  app.use('/api/coding', codingRoutes);
  app.use('/api/interview', interviewRoutes);
  app.use('/api/resume', resumeRoutes);
  app.use('/api/planner', plannerRoutes);
  app.use('/api/tutor', tutorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', insightRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built React app in production (npm run build → dist/)
  const dist = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
