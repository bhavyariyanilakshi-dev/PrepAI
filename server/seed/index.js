// Seeds reference data. Existing rows are never modified or deleted: MCQs and coding problems are inserted only when
// they are missing (matched by category + question text + options, or by slug), other banks only into an empty table.
import bcrypt from 'bcryptjs';
import { all, get, run, transaction, json, getSetting, setSetting } from '../db.js';
import { APTITUDE } from './aptitude.js';
import { TECHNICAL } from './technical.js';
import { APTITUDE_2 } from './aptitude-bank-2.js';
import { TECHNICAL_2 } from './technical-bank-2.js';
import { CODING_PROBLEMS } from './coding.js';
import './coding-bank-1.js'; // each bank appends its problems to CODING_PROBLEMS
import './coding-bank-2.js';
import { INTERVIEW_QUESTIONS } from './interview.js';
import { DEFAULT_SCORING } from '../scoring.js';

export async function seedDatabase({ log = console.log } = {}) {
  // MCQ banks are applied once each, in order, and recorded in settings so later admin edits or deactivations of
  // seed questions are never undone. Within a bank, a question already present (same category, text and options)
  // is skipped, so nothing is duplicated and no existing row is changed.
  const banks = [
    { key: 'seed_mcq_bank_1', aptitude: APTITUDE, technical: TECHNICAL },
    { key: 'seed_mcq_bank_2', aptitude: APTITUDE_2, technical: TECHNICAL_2 },
  ];
  const keyOf = (category, question, options) => JSON.stringify([category, question, options]);
  // databases seeded before bank tracking existed already hold bank 1 (seeded only into an empty table back then)
  if (!await getSetting('seed_mcq_bank_1') && (await get("SELECT COUNT(*) AS c FROM questions WHERE source = 'seed'")).c > 0) {
    await setSetting('seed_mcq_bank_1', { appliedAt: 'before bank tracking', aptitude: 0, technical: 0 });
  }
  for (const bank of banks) {
    if (await getSetting(bank.key)) continue;
    const have = new Set((await all('SELECT category, question, options FROM questions')).map((q) => keyOf(q.category, q.question, q.options)));
    const counts = { aptitude: 0, technical: 0 };
    await transaction(async () => {
      for (const category of ['aptitude', 'technical']) {
        for (const [section, topic, difficulty, question, options, correct, explanation] of bank[category]) {
          const opts = JSON.stringify(options);
          if (have.has(keyOf(category, question, opts))) continue;
          await run(`INSERT INTO questions (category, section, topic, difficulty, question, options, correct_index, explanation, source)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed')`, [category, section, topic, difficulty, question, opts, correct, explanation]);
          counts[category]++;
        }
      }
      await setSetting(bank.key, { appliedAt: new Date().toISOString(), ...counts });
    });
    if (counts.aptitude || counts.technical) log(`[seed] ${bank.key}: inserted ${counts.aptitude} aptitude + ${counts.technical} technical questions`);
  }

  let added = 0;
  await transaction(async () => {
    for (const p of CODING_PROBLEMS) {
      if (await get('SELECT id FROM coding_problems WHERE slug = ?', [p.slug])) continue;
      await run(`INSERT INTO coding_problems (slug, title, difficulty, topic, statement, input_format, output_format, constraints,
            sample_tests, hidden_tests, starter_code, solution_explanation, expected_time, expected_space, time_limit_ms, sample_explanation)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [p.slug, p.title, p.difficulty, p.topic, p.statement, p.input_format, p.output_format, p.constraints,
        json.str(p.sample_tests), json.str(p.hidden_tests), json.str(p.starter_code), p.solution_explanation, p.expected_time, p.expected_space, p.time_limit_ms, p.sample_explanation]);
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
