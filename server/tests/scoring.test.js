import { test } from 'node:test';
import assert from 'node:assert/strict';
import { percentage, scoreMcq, scoreCoding, overallScore, classify, categoryScore, improvement, scoreRubric, TECHNICAL_RUBRIC, validateWeights } from '../scoring.js';

test('percentage formula and guards', () => {
  assert.equal(percentage(7, 10), 70);
  assert.equal(percentage(0, 10), 0);
  assert.equal(percentage(10, 10), 100);
  assert.equal(percentage(1, 3), 33.33);
  assert.equal(percentage(5, 0), null);
  assert.equal(percentage(-2, 10), 0); // clamped
});

test('MCQ: 0%, 100%, partial and unattempted', () => {
  const all = (sel) => sel.map((s) => ({ selected: s, correct: 1 }));
  assert.equal(scoreMcq(all([0, 0, 0, 0])).percentage, 0);
  assert.equal(scoreMcq(all([1, 1, 1, 1])).percentage, 100);
  const p = scoreMcq(all([1, 1, 0, null]));
  assert.deepEqual([p.correct, p.incorrect, p.unattempted, p.marksObtained, p.maxMarks, p.percentage], [2, 1, 1, 2, 4, 50]);
  assert.equal(p.accuracy, 66.67); // accuracy excludes unattempted
});

test('MCQ negative marking never penalises unattempted questions', () => {
  const s = scoreMcq([{ selected: 1, correct: 1 }, { selected: 0, correct: 1 }, { selected: null, correct: 1 }, { selected: 1, correct: 1 }], { negativeMarking: 0.25 });
  assert.equal(s.marksObtained, 1.75);
  assert.equal(s.percentage, 43.75);
  const worst = scoreMcq([{ selected: 0, correct: 1 }, { selected: 0, correct: 1 }], { negativeMarking: 0.5 });
  assert.equal(worst.marksObtained, -1);
  assert.equal(worst.percentage, 0); // clamped at 0
});

test('coding partial scoring by test cases', () => {
  assert.equal(scoreCoding(0, 7), 0);
  assert.equal(scoreCoding(7, 7), 100);
  assert.equal(scoreCoding(3, 7), 42.86);
});

test('overall score excludes missing categories and re-normalises weights', () => {
  const w = { aptitude: 25, technical: 30, coding: 25, interview: 20 };
  const none = overallScore({}, w);
  assert.equal(none.overall, null);
  assert.equal(none.insufficientData, true);
  const one = overallScore({ aptitude: 80 }, w);
  assert.equal(one.overall, 80);
  assert.deepEqual(one.missing, ['technical', 'coding', 'interview']);
  const two = overallScore({ aptitude: 80, technical: 60 }, w); // (80*25 + 60*30)/55
  assert.equal(two.overall, 69.09);
  const full = overallScore({ aptitude: 100, technical: 50, coding: 0, interview: 100 }, w); // 2500+1500+0+2000 = 6000/100
  assert.equal(full.overall, 60);
  assert.equal(full.classification, 'Average');
});

test('classification bands', () => {
  assert.equal(classify(95), 'Excellent');
  assert.equal(classify(90), 'Excellent');
  assert.equal(classify(85), 'Very Good');
  assert.equal(classify(70), 'Good');
  assert.equal(classify(60), 'Average');
  assert.equal(classify(40), 'Needs Improvement');
  assert.equal(classify(39.99), 'Requires More Practice');
  assert.equal(classify(null), 'Insufficient data');
});

test('multiple attempts: window average and improvement', () => {
  assert.equal(categoryScore([90, 80, 70, 60, 50, 0], 5), 70);
  assert.equal(categoryScore([], 5), null);
  assert.equal(improvement(75, 60), 15);
  assert.equal(improvement(50, 70), -20);
  assert.equal(improvement(50, null), null);
});

test('rubric weighting', () => {
  const s = { technical_knowledge: 10, relevance: 10, communication: 5, problem_solving: 0, clarity_confidence: 10 };
  assert.equal(scoreRubric(s, TECHNICAL_RUBRIC), 75); // 30+25+10+0+10
});

test('weights validation', () => {
  assert.equal(validateWeights({ aptitude: 25, technical: 30, coding: 25, interview: 20 }), null);
  assert.match(validateWeights({ aptitude: 25, technical: 30, coding: 25, interview: 10 }), /add up to 100/);
});
