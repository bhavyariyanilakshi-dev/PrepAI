import 'dotenv/config';
import { openDatabase } from './db.js';
import { seedDatabase } from './seed/index.js';
import { createApp } from './app.js';
import { llmInfo } from './services/llm.js';
import { executorInfo, cleanupStaleSandboxes } from './services/executor.js';

const port = Number(process.env.PORT || 4000);

await openDatabase();
await seedDatabase();
const stale = cleanupStaleSandboxes();
if (stale) console.log(`[prepai] removed ${stale} leftover code-execution sandbox container(s)`);
const app = createApp();
app.listen(port, () => {
  const llm = llmInfo();
  const ex = executorInfo();
  console.log(`[prepai] API listening on http://localhost:${port}`);
  try { const u = new URL(process.env.DATABASE_URL); console.log(`[prepai] Database: PostgreSQL "${u.pathname.slice(1)}" on ${u.hostname}:${u.port || 5432} as ${decodeURIComponent(u.username)}`); } catch { /* logged by openDatabase */ }
  console.log(`[prepai] LLM: ${llm.configured ? `${llm.model} @ ${llm.provider}` : 'not configured (rule-based evaluation + retrieval fallbacks active)'}`);
  const avail = Object.entries(ex.available).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none';
  console.log(`[prepai] Code executor: ${ex.mode}${ex.mode === 'local' ? ` (dev only) — available: ${avail}` : ex.mode === 'docker' ? ` (sandboxed) — ${ex.dockerRunning ? `available: ${avail}` : 'Docker is NOT running'}` : ''}`);
});
