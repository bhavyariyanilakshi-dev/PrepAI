// Checks the MCQ banks without a database: complete rows, four distinct options, a valid key, no repeated
// question stems across banks, enough questions per section for 20–30 question tests, and varied answer positions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APTITUDE } from '../seed/aptitude.js';
import { APTITUDE_2 } from '../seed/aptitude-bank-2.js';
import { TECHNICAL } from '../seed/technical.js';
import { TECHNICAL_2 } from '../seed/technical-bank-2.js';

const ALL = [...APTITUDE, ...APTITUDE_2, ...TECHNICAL, ...TECHNICAL_2];
const count = (rows) => rows.reduce((m, r) => ({ ...m, [r[0]]: (m[r[0]] || 0) + 1 }), {});

test('every MCQ row is complete with four distinct options and a valid answer key', () => {
  for (const [section, topic, difficulty, question, options, correct, explanation] of ALL) {
    assert.ok(section && topic && question && explanation, question);
    assert.ok(['easy', 'medium', 'hard'].includes(difficulty), question);
    assert.equal(options.length, 4, question);
    assert.equal(new Set(options).size, 4, `duplicate options: ${question}`);
    assert.ok(Number.isInteger(correct) && correct >= 0 && correct < 4, question);
  }
});

test('the second banks add no question already in the first banks', () => {
  const firstStems = new Set([...APTITUDE, ...TECHNICAL].map((r) => r[3].toLowerCase()));
  for (const r of [...APTITUDE_2, ...TECHNICAL_2]) assert.ok(!firstStems.has(r[3].toLowerCase()), `repeated: ${r[3]}`);
  const own = [...APTITUDE_2, ...TECHNICAL_2].map((r) => r[3].toLowerCase());
  assert.equal(new Set(own).size, own.length, 'no repeats inside the second banks');
});

test('each aptitude section and core technical subject can fill a 20–30 question test', () => {
  const apt = count([...APTITUDE, ...APTITUDE_2]);
  for (const s of ['Quantitative Aptitude', 'Logical Reasoning', 'Verbal Ability', 'Data Interpretation', 'Analytical Reasoning']) assert.ok(apt[s] >= 25, `${s}: ${apt[s]}`);
  const tech = count([...TECHNICAL, ...TECHNICAL_2]);
  for (const s of ['Programming Fundamentals', 'Data Structures and Algorithms', 'Database Management Systems', 'Operating Systems', 'Computer Networks', 'Object-Oriented Programming', 'Software Engineering', 'Cybersecurity']) assert.ok(tech[s] >= 25, `${s}: ${tech[s]}`);
  for (const s of ['SQL', 'Web Development', 'Python', 'Java', 'C', 'C++']) assert.ok(tech[s] >= 20, `${s}: ${tech[s]}`);
});

test('correct answers in the second banks are spread across positions', () => {
  const spread = [0, 0, 0, 0];
  for (const r of [...APTITUDE_2, ...TECHNICAL_2]) spread[r[5]]++;
  const n = APTITUDE_2.length + TECHNICAL_2.length;
  for (const c of spread) assert.ok(c >= n * 0.15 && c <= n * 0.35, `spread ${spread}`);
});
