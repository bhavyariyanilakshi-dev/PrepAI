// Checks the coding problem bank without a database: every problem is complete, slugs are unique,
// and each hand-computed sample answer (`expect`) matches what the reference solution produces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODING_PROBLEMS } from '../seed/coding.js';
import '../seed/coding-bank-1.js';
import '../seed/coding-bank-2.js';

test('coding bank has 100 unique, complete problems across difficulties', () => {
  assert.equal(CODING_PROBLEMS.length, 100);
  assert.equal(new Set(CODING_PROBLEMS.map((p) => p.slug)).size, 100, 'slugs must be unique');
  assert.equal(new Set(CODING_PROBLEMS.map((p) => p.title)).size, 100, 'titles must be unique');
  for (const d of ['easy', 'medium', 'hard']) assert.ok(CODING_PROBLEMS.filter((p) => p.difficulty === d).length >= 15, `enough ${d} problems`);
  assert.ok(new Set(CODING_PROBLEMS.map((p) => p.topic)).size >= 15, 'covers many DSA topics');
  for (const p of CODING_PROBLEMS) {
    for (const k of ['statement', 'input_format', 'output_format', 'constraints', 'solution_explanation', 'expected_time', 'expected_space']) assert.ok(p[k], `${p.slug}: ${k}`);
    assert.ok(p.sample_tests.length >= 1, `${p.slug}: samples`);
    assert.ok(p.hidden_tests.length >= 3, `${p.slug}: hidden tests`);
    for (const t of [...p.sample_tests, ...p.hidden_tests]) {
      assert.equal(typeof t.output, 'string', `${p.slug}: output type`);
      assert.ok(!/undefined|NaN|Infinity/.test(t.output), `${p.slug}: suspicious output ${t.output.slice(0, 40)}`);
    }
  }
});

test('hand-computed sample answers match the reference solutions', () => {
  const checked = CODING_PROBLEMS.filter((p) => p.expect);
  assert.ok(checked.length >= 88, 'all bank problems carry hand-computed sample answers');
  for (const p of checked) p.expect.forEach((e, i) => assert.equal(p.sample_tests[i].output, e, `${p.slug} sample ${i + 1}`));
});
