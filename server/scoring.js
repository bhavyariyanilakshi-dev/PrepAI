// Centralised, configurable percentage-based scoring for every PrepAI assessment.
// Pure functions (no DB access) so they are unit-testable; the weights/config are loaded from the
// `settings` table by the callers and can be changed by an admin without touching code.

export const DEFAULT_SCORING = {
  // Overall preparation score weights (resume is intentionally NOT part of this score).
  weights: { aptitude: 25, technical: 30, coding: 25, interview: 20 },
  // How many of the most recent completed attempts make up a category's current score.
  categoryWindow: 5,
  // Default marking scheme for MCQ assessments. Negative marking is opt-in per assessment.
  marksPerQuestion: 1,
  negativeMarking: 0,
};

export const CATEGORIES = ['aptitude', 'technical', 'coding', 'interview'];

const round2 = (n) => Math.round(n * 100) / 100;

/** Percentage = (Marks Obtained / Total Marks) × 100, clamped to [0, 100]. Returns null if total is 0. */
export function percentage(obtained, total) {
  if (!total || total <= 0 || !Number.isFinite(obtained)) return null;
  return round2(Math.min(100, Math.max(0, (obtained / total) * 100)));
}

/**
 * Score an MCQ attempt.
 * @param {Array<{selected:number|null, correct:number}>} answers
 * @param {{marksPerQuestion?:number, negativeMarking?:number}} scheme  negativeMarking = marks deducted per wrong answer
 * Unattempted questions earn 0 and are never penalised. Raw marks may go below zero with negative marking;
 * the percentage is clamped at 0.
 */
export function scoreMcq(answers, scheme = {}) {
  const mpq = scheme.marksPerQuestion ?? DEFAULT_SCORING.marksPerQuestion;
  const neg = scheme.negativeMarking ?? DEFAULT_SCORING.negativeMarking;
  let correct = 0, incorrect = 0, unattempted = 0, marks = 0;
  const perQuestion = answers.map((a) => {
    if (a.selected === null || a.selected === undefined || a.selected < 0) {
      unattempted++;
      return { isCorrect: null, marks: 0 };
    }
    if (a.selected === a.correct) {
      correct++; marks += mpq;
      return { isCorrect: true, marks: mpq };
    }
    incorrect++; marks -= neg;
    return { isCorrect: false, marks: -neg };
  });
  const maxMarks = answers.length * mpq;
  return {
    correct, incorrect, unattempted,
    marksObtained: round2(marks),
    maxMarks,
    percentage: percentage(marks, maxMarks) ?? 0,
    accuracy: correct + incorrect > 0 ? percentage(correct, correct + incorrect) : null,
    perQuestion,
  };
}

/** Coding: partial scoring = test cases passed / total test cases × 100. */
export function scoreCoding(passed, total) {
  return percentage(passed, total) ?? 0;
}

/** Weighted rubric (criteria scored 0–10) -> percentage. */
export function scoreRubric(scores, rubric) {
  let total = 0, weightSum = 0;
  for (const c of rubric) {
    const s = scores[c.key];
    if (typeof s !== 'number' || Number.isNaN(s)) continue;
    total += (Math.min(10, Math.max(0, s)) / 10) * c.weight;
    weightSum += c.weight;
  }
  return weightSum ? round2((total / weightSum) * 100) : null;
}

export function classify(pct) {
  if (pct === null || pct === undefined) return 'Insufficient data';
  if (pct >= 90) return 'Excellent';
  if (pct >= 80) return 'Very Good';
  if (pct >= 70) return 'Good';
  if (pct >= 60) return 'Average';
  if (pct >= 40) return 'Needs Improvement';
  return 'Requires More Practice';
}

/** Mean of the most recent `window` percentages (array ordered newest first). null when no data. */
export function categoryScore(recentPercentages, window = DEFAULT_SCORING.categoryWindow) {
  const vals = recentPercentages.filter((p) => typeof p === 'number').slice(0, window);
  if (!vals.length) return null;
  return round2(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/**
 * Overall preparation % from the categories the student has actually completed.
 * Missing categories are excluded (not counted as 0) and the remaining weights are re-normalised.
 */
export function overallScore(categoryScores, weights = DEFAULT_SCORING.weights) {
  const used = {};
  let sum = 0, wsum = 0;
  const missing = [];
  for (const cat of Object.keys(weights)) {
    const s = categoryScores[cat];
    if (typeof s === 'number') {
      sum += s * weights[cat];
      wsum += weights[cat];
      used[cat] = weights[cat];
    } else {
      missing.push(cat);
    }
  }
  const normalizedWeights = {};
  for (const [k, w] of Object.entries(used)) normalizedWeights[k] = round2((w / wsum) * 100);
  const overall = wsum ? round2(sum / wsum) : null;
  return {
    overall,
    classification: classify(overall),
    normalizedWeights,
    missing,
    insufficientData: wsum === 0,
    coverage: round2((Object.keys(used).length / Object.keys(weights).length) * 100),
  };
}

/** Change between latest and previous attempt (percentage points). */
export function improvement(latest, previous) {
  if (typeof latest !== 'number' || typeof previous !== 'number') return null;
  return round2(latest - previous);
}

export function validateWeights(w) {
  const keys = Object.keys(DEFAULT_SCORING.weights);
  for (const k of keys) {
    if (typeof w[k] !== 'number' || w[k] < 0 || w[k] > 100) return `Weight for ${k} must be a number between 0 and 100`;
  }
  const total = keys.reduce((a, k) => a + w[k], 0);
  if (Math.abs(total - 100) > 0.01) return `Weights must add up to 100 (currently ${total})`;
  return null;
}

// Interview rubrics. Each criterion is scored 0-10 by the evaluator.
export const TECHNICAL_RUBRIC = [
  { key: 'technical_knowledge', label: 'Technical knowledge', weight: 30 },
  { key: 'relevance', label: 'Answer relevance', weight: 25 },
  { key: 'communication', label: 'Communication', weight: 20 },
  { key: 'problem_solving', label: 'Problem-solving', weight: 15 },
  { key: 'clarity_confidence', label: 'Clarity and confidence', weight: 10 },
];
export const HR_RUBRIC = [
  { key: 'relevance', label: 'Answer relevance', weight: 25 },
  { key: 'communication', label: 'Communication', weight: 25 },
  { key: 'structure', label: 'Structure (STAR / examples)', weight: 20 },
  { key: 'self_awareness', label: 'Self-awareness & attitude', weight: 15 },
  { key: 'clarity_confidence', label: 'Clarity and confidence', weight: 15 },
];
export function rubricFor(interviewType) {
  return interviewType === 'hr' ? HR_RUBRIC : TECHNICAL_RUBRIC;
}
