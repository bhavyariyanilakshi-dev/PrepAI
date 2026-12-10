// Resume context for the AI Tutor, without a database or an LLM: profile extraction, privacy, grounding and repeats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { profileFromText, resumeContextText, groundedIn, isRepeat, experienceLevel, writtenAsWord } from '../services/resumeTutor.js';

const text = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample-resume.txt'), 'utf8');
const profile = profileFromText(text);

test('profile holds the resume\'s projects, internship and skills, and only skills actually written', () => {
  assert.deepEqual(profile.projects.map((p) => p.title), ['Campus Food Ordering App', 'Crop Disease Classifier']);
  assert.equal(profile.experience.length, 1);
  assert.equal(profile.experience[0].internship, true);
  for (const s of ['Python', 'React', 'MongoDB', 'PostgreSQL', 'Docker']) assert.ok(profile.skills.includes(s), s);
  assert.ok(!profile.skills.includes('Java'), '"Java" only appears inside "JavaScript"');
  assert.ok(!profile.skills.includes('SQL'), '"SQL" only appears inside other words');
  assert.equal(profile.level, 'intermediate');
});

test('context text for the LLM leaves out contact details', () => {
  const ctx = resumeContextText(profile);
  assert.match(ctx, /Campus Food Ordering App/);
  assert.doesNotMatch(ctx, /example\.com|90000|github|Ananya/);
  assert.ok(ctx.length <= 2200);
});

test('grounding accepts resume items and rejects invented ones', () => {
  assert.ok(groundedIn(profile, 'Campus Food Ordering App'));
  assert.ok(groundedIn(profile, 'Software Development Intern, Example Analytics Pvt Ltd'));
  assert.ok(groundedIn(profile, 'MongoDB'));
  assert.ok(!groundedIn(profile, 'Netflix internship'));
  assert.ok(!groundedIn(profile, 'Kubernetes'));
  assert.ok(!groundedIn(profile, ''));
});

test('near-identical questions are treated as repeats', () => {
  const prev = ['How did you design the REST APIs in the Campus Food Ordering App?'];
  assert.ok(isRepeat('How did you design the REST APIs in your Campus Food Ordering App?', prev));
  assert.ok(!isRepeat('Why did you choose a random forest for the Crop Disease Classifier?', prev));
});

test('experience level and whole-word matching', () => {
  assert.equal(experienceLevel({ experience: [], projects: [], skills: ['Python'] }), 'beginner');
  assert.equal(experienceLevel({ experience: [{ internship: false }], projects: [], skills: [] }), 'advanced');
  assert.ok(writtenAsWord('Skills: C++, Node.js', 'C++'));
  assert.ok(!writtenAsWord('JavaScript', 'Java'));
});
