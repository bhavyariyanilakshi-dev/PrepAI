import 'dotenv/config';
import { openDatabase } from './db.js';
import { seedDatabase } from './seed/index.js';
import { createApp } from './app.js';
import { llmInfo } from './services/llm.js';
import { executorInfo } from './services/executor.js';

const port = Number(process.env.PORT || 4000);

await openDatabase();
seedDatabase();
const app = createApp();
app.listen(port, () => {
  const llm = llmInfo();
  const ex = executorInfo();
  console.log(`[prepai] API listening on http://localhost:${port}`);
  console.log(`[prepai] LLM: ${llm.configured ? `${llm.model} @ ${llm.provider}` : 'not configured (rule-based evaluation + retrieval fallbacks active)'}`);
  console.log(`[prepai] Code executor: ${ex.mode}${ex.mode === 'local' ? ` (dev only) — available: ${Object.entries(ex.available).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}` : ''}`);
});
