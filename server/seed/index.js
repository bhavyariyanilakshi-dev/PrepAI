// Seeds reference data on first run only. Existing rows are never modified or deleted:
// each bank is inserted only when its table is empty (or, for coding problems, when the slug is missing).
import bcrypt from 'bcryptjs';
import { all, get, run, transaction, json, getSetting, setSetting } from '../db.js';
import { APTITUDE } from './aptitude.js';
import { TECHNICAL } from './technical.js';
import { CODING_PROBLEMS } from './coding.js';
import { INTERVIEW_QUESTIONS } from './interview.js';
import { DEFAULT_SCORING } from '../scoring.js';

export async function seedDatabase({ log = console.log } = {}) {
  const qCount = (await get('SELECT COUNT(*) AS c FROM questions WHERE source = ?', ['seed'])).c;
  if (qCount === 0) {
    await transaction(async () => {
      for (const [category, rows] of [['aptitude', APTITUDE], ['technical', TECHNICAL]]) {
        for (const [section, topic, difficulty, question, options, correct, explanation] of rows) {
          await run(`INSERT INTO questions (category, section, topic, difficulty, question, options, correct_index, explanation, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed')`, [category, section, topic, difficulty, question, JSON.stringify(options), correct, explanation]);
        }
      }
    });
    log(`[seed] inserted ${APTITUDE.length} aptitude + ${TECHNICAL.length} technical questions`);
  }

  let added = 0;
  await transaction(async () => {
    for (const p of CODING_PROBLEMS) {
      if (await get('SELECT id FROM coding_problems WHERE slug = ?', [p.slug])) continue;
      await run(`INSERT INTO coding_problems (slug, title, difficulty, topic, statement, input_format, output_format, constraints,
            sample_tests, hidden_tests, starter_code, solution_explanation, expected_time, expected_space, time_limit_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.slug, p.title, p.difficulty, p.topic, p.statement, p.input_format, p.output_format, p.constraints,
        json.str(p.sample_tests), json.str(p.hidden_tests), json.str(p.starter_code), p.solution_explanation, p.expected_time, p.expected_space, p.time_limit_ms]);
      added++;
    }
  });
  if (added) log(`[seed] inserted ${added} coding problems`);

  if ((await get('SELECT COUNT(*) AS c FROM interview_questions')).c === 0) {
    await transaction(async () => {
      for (const q of INTERVIEW_QUESTIONS) {
        await run('INSERT INTO interview_questions (category, role, difficulty, question, key_points, sample_answer) VALUES (?, ?, ?, ?, ?, ?)',
          [q.category, q.role || null, q.difficulty, q.question, json.str(q.key_points), q.sample_answer]);
      }
    });
    log(`[seed] inserted ${INTERVIEW_QUESTIONS.length} interview questions`);
  }

  if (!await getSetting('scoring')) await setSetting('scoring', DEFAULT_SCORING);

  // Bootstrap admin account (only if no admin exists).
  if (!await get("SELECT id FROM users WHERE role = 'admin'")) {
    const email = (process.env.ADMIN_EMAIL || 'admin@prepai.local').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Admin@12345';
    const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      await run("UPDATE users SET role = 'admin' WHERE id = ?", [existing.id]);
    } else {
      const r = await run("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')", ['PrepAI Admin', email, bcrypt.hashSync(password, 10)]);
      await run('INSERT INTO profiles (user_id) VALUES (?)', [r.lastInsertRowid]);
    }
    log(`[seed] admin account ready: ${email}${process.env.ADMIN_PASSWORD ? '' : ' (default password "Admin@12345" — change it via ADMIN_PASSWORD or the profile page)'}`);
  }
  return { questions: await all('SELECT category, COUNT(*) AS c FROM questions GROUP BY category') };
}
