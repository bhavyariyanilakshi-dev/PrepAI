// AI learning assistant. Uses the configured LLM with conversation history and the student's context.
// Without an LLM, it answers honestly that generative chat is unavailable and returns the most relevant
// explanations from PrepAI's question library via TF-IDF retrieval (no canned/hardcoded answers).
import { Router } from 'express';
import { z } from 'zod';
import { all, get, run } from '../db.js';
import { auth, validate, ah } from '../middleware.js';
import { chat, llmAvailable, llmInfo } from '../services/llm.js';
import { buildTfIdf } from '../nlp.js';
import { strengthsAndWeaknesses } from '../services/analytics.js';

const r = Router();
r.use(auth);

let index = null, indexRows = null, indexBuiltAt = 0;
async function retrieval(query, k = 3) {
  if (!index || Date.now() - indexBuiltAt > 10 * 60 * 1000) {
    indexRows = await all('SELECT id, section, topic, question, options, correct_index, explanation FROM questions WHERE is_active = 1 AND explanation IS NOT NULL');
    index = buildTfIdf(indexRows.map((q) => `${q.section} ${q.topic} ${q.question} ${q.explanation}`));
    indexBuiltAt = Date.now();
  }
  return index.query(query, k).filter((x) => x.score > 0.08).map((x) => {
    const q = indexRows[x.index];
    const opts = JSON.parse(q.options);
    return { section: q.section, topic: q.topic, question: q.question, answer: opts[q.correct_index], explanation: q.explanation, score: Math.round(x.score * 100) / 100 };
  });
}

r.get('/status', (req, res) => res.json({ llm: llmInfo('tutor') }));

r.get('/sessions', ah(async (req, res) => {
  res.json({ sessions: await all(`SELECT s.id, s.title, s.created_at, (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS messages FROM chat_sessions s WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 50`, [req.user.id]) });
}));

r.get('/sessions/:id', ah(async (req, res) => {
  const s = await get('SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  if (!s) return res.status(404).json({ error: 'Chat not found' });
  res.json({ session: s, messages: await all('SELECT id, role, content, source, created_at FROM chat_messages WHERE session_id = ? ORDER BY id', [s.id]) });
}));

r.delete('/sessions/:id', ah(async (req, res) => {
  const x = await run('DELETE FROM chat_sessions WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
  res.json({ deleted: !!x.changes });
}));

const MODES = {
  explain: 'Explain the concept clearly with a simple example.',
  steps: 'Solve step by step, showing every intermediate step and the final answer.',
  practice: 'Generate 3 practice questions of increasing difficulty with answers hidden at the end under "Answers".',
  code: 'Explain the coding approach: intuition, algorithm steps, complexity, and a short code sketch.',
  doubt: 'Clarify the doubt directly and concisely.',
};

r.post('/message', validate(z.object({ sessionId: z.number().int().optional().nullable(), message: z.string().trim().min(1).max(4000), mode: z.enum(Object.keys(MODES)).default('doubt') })), ah(async (req, res) => {
  let sid = req.body.sessionId;
  if (sid) {
    if (!await get('SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?', [sid, req.user.id])) return res.status(404).json({ error: 'Chat not found' });
  } else {
    sid = (await run('INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)', [req.user.id, req.body.message.slice(0, 60)])).lastInsertRowid;
  }
  await run("INSERT INTO chat_messages (session_id, role, content) VALUES (?, 'user', ?)", [sid, req.body.message]);
  const refs = await retrieval(req.body.message);
  let reply, source;
  if (llmAvailable('tutor')) {
    const history = (await all('SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY id DESC LIMIT 12', [sid])).reverse();
    const sw = await strengthsAndWeaknesses(req.user.id);
    const prof = await get('SELECT target_role FROM profiles WHERE user_id = ?', [req.user.id]);
    const sys = `You are PrepAI Tutor, a patient placement-preparation mentor for Indian engineering students (aptitude, CS fundamentals, coding, interviews). Be accurate; if unsure, say so. Use Markdown with short paragraphs, lists and code blocks where helpful. ${MODES[req.body.mode]}
Student context: target role ${prof?.target_role || 'not set'}; weak topics: ${sw.weak.slice(0, 5).map((t) => `${t.topic} (${t.accuracy}%)`).join(', ') || 'none recorded'}.
${refs.length ? `Relevant items from the PrepAI question bank (use if helpful):\n${refs.map((x) => `- [${x.topic}] ${x.question} → ${x.answer}. ${x.explanation}`).join('\n')}` : ''}`;
    try {
      reply = await chat([{ role: 'system', content: sys }, ...history.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))], { temperature: 0.4, maxTokens: 1200, scope: 'tutor' });
      source = 'llm';
    } catch (e) {
      reply = `⚠️ The AI model could not be reached (${e.message}).`;
      source = 'error';
    }
  }
  if (!reply || source === 'error') {
    const lines = [];
    if (source !== 'error') lines.push('ℹ️ **Generative AI chat is not configured on this server**, so I can\'t write a custom answer. Ask your administrator to set `LLM_BASE_URL` and `LLM_MODEL` (a free local model via Ollama works).');
    if (refs.length) {
      lines.push('', 'Here are the most relevant worked explanations from the PrepAI question library:');
      refs.forEach((x, i) => lines.push('', `**${i + 1}. ${x.topic}** (${x.section})`, `> ${x.question.replace(/\n/g, '\n> ')}`, `**Answer:** ${x.answer}`, `**Why:** ${x.explanation}`));
    } else {
      lines.push('', 'No closely matching explanations were found in the question library for this message.');
    }
    reply = (source === 'error' ? `${reply}\n` : '') + lines.join('\n');
    source = source === 'error' ? 'error+retrieval' : 'retrieval';
  }
  await run("INSERT INTO chat_messages (session_id, role, content, source) VALUES (?, 'assistant', ?, ?)", [sid, reply, source]);
  res.json({ sessionId: sid, reply, source, references: refs });
}));

export default r;
