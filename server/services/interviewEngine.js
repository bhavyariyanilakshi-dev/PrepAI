// AI mock interview engine: question selection/generation and answer evaluation.
// Evaluation strategy:
//   1. If an LLM is configured -> structured rubric evaluation (validated JSON), with the bank's key points
//      and model answer as reference.
//   2. Otherwise (or if the LLM fails) -> deterministic rule-based evaluator that scores each rubric criterion
//      from measurable evidence (key-point coverage, TF-IDF relevance, structure, length, hedging, STAR markers).
// Every score is accompanied by the evidence that produced it. No random numbers are used anywhere.
import { z } from 'zod';
import { chatJson, llmAvailable } from './llm.js';
import { rubricFor, scoreRubric } from '../scoring.js';
import { textSimilarity, tokenize } from '../nlp.js';

const FILLERS = ['um', 'uh', 'umm', 'like', 'basically', 'actually', 'you know', 'kind of', 'sort of'];
const HEDGES = ['i think', 'maybe', 'not sure', 'i guess', 'probably', 'i don\'t know', 'perhaps', 'kind of', 'i am not sure'];
const REASONING = ['because', 'therefore', 'so that', 'which means', 'for example', 'for instance', 'first', 'then', 'finally', 'trade-off', 'tradeoff', 'however', 'instead', 'complexity', 'approach', 'step'];
const STAR = { situation: ['when', 'during', 'situation', 'project', 'in my', 'at my', 'once'], task: ['task', 'goal', 'responsib', 'needed to', 'had to', 'challenge'], action: ['i decided', 'i ', 'organized', 'organised', 'implemented', 'spoke', 'created', 'built', 'led'], result: ['result', 'outcome', 'finally', 'achieved', 'learned', 'improved', 'delivered', 'reduced', 'increased', '%'] };

const has = (text, k) => {
  const t = ` ${text.toLowerCase()} `;
  return k.trim().length <= 3 && !k.includes(' ') ? new RegExp(`\\b${k.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t) : t.includes(k.toLowerCase());
};
const clamp10 = (n) => Math.round(Math.max(0, Math.min(10, n)) * 10) / 10;

export function ruleBasedEvaluate({ question, answer, keyPoints = [], sampleAnswer = '', interviewType = 'technical' }) {
  const text = String(answer || '').trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wc = words.length;
  const lower = text.toLowerCase();
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
  const evidence = [];

  if (wc < 5) {
    const rubric = rubricFor(interviewType);
    const scores = Object.fromEntries(rubric.map((c) => [c.key, 0]));
    return {
      scores, percentage: 0, evaluator: 'rule-based',
      explanation: 'The answer was empty or too short to evaluate.',
      did_well: [], missing: keyPoints.map((k) => k.point),
      improvements: ['Give a complete answer of at least 3–4 sentences that directly addresses the question.'],
      better_answer: sampleAnswer || null, evidence: ['Word count: ' + wc],
    };
  }

  const covered = keyPoints.filter((kp) => kp.k.some((k) => has(lower, k)));
  const missingKp = keyPoints.filter((kp) => !covered.includes(kp));
  const coverage = keyPoints.length ? covered.length / keyPoints.length : 0.5;
  evidence.push(`Key points covered: ${covered.length}/${keyPoints.length || '—'}`);

  const refText = `${question} ${keyPoints.map((k) => `${k.point} ${k.k.join(' ')}`).join(' ')} ${sampleAnswer}`;
  const sim = textSimilarity(text, refText);
  evidence.push(`Relevance (TF-IDF cosine vs. question & reference): ${sim.toFixed(2)}`);

  const fillerCount = FILLERS.reduce((a, f) => a + (lower.match(new RegExp(`\\b${f}\\b`, 'g')) || []).length, 0);
  const fillerRatio = fillerCount / wc;
  const hedgeCount = HEDGES.reduce((a, h) => a + (lower.split(h).length - 1), 0);
  const reasoningHits = REASONING.filter((r) => lower.includes(r)).length;
  const avgSentence = sentences.length ? wc / sentences.length : wc;
  const lengthScore = wc < 25 ? wc / 25 : wc <= 220 ? 1 : Math.max(0.6, 1 - (wc - 220) / 400);
  const sentenceScore = avgSentence >= 8 && avgSentence <= 28 ? 1 : avgSentence < 8 ? 0.7 : 0.75;
  evidence.push(`Length: ${wc} words, ${sentences.length} sentence(s), avg ${avgSentence.toFixed(1)} words/sentence`);
  if (fillerCount) evidence.push(`Filler words: ${fillerCount}`);
  if (hedgeCount) evidence.push(`Hedging phrases: ${hedgeCount}`);
  evidence.push(`Reasoning markers: ${reasoningHits}`);

  const relevanceRaw = Math.min(1, sim * 2.2);
  const communication = clamp10(10 * (0.55 * lengthScore + 0.3 * sentenceScore + 0.15 * (1 - Math.min(1, fillerRatio * 15))));
  const clarity = clamp10(10 * (0.5 * sentenceScore + 0.3 * lengthScore + 0.2) - hedgeCount * 1.2 - fillerCount * 0.4);
  const relevance = clamp10(10 * (0.55 * coverage + 0.45 * relevanceRaw));

  let scores;
  if (interviewType === 'hr') {
    const starHits = Object.entries(STAR).filter(([, ks]) => ks.some((k) => lower.includes(k))).map(([s]) => s);
    evidence.push(`STAR elements detected: ${starHits.join(', ') || 'none'}`);
    const selfAware = ['learn', 'improv', 'realis', 'realiz', 'feedback', 'grow', 'reflect', 'responsib', 'team'].filter((k) => lower.includes(k)).length;
    scores = {
      relevance,
      communication,
      structure: clamp10(10 * (0.6 * (starHits.length / 4) + 0.4 * Math.min(1, reasoningHits / 3))),
      self_awareness: clamp10(10 * (0.5 * Math.min(1, selfAware / 3) + 0.5 * coverage)),
      clarity_confidence: clarity,
    };
  } else {
    scores = {
      technical_knowledge: clamp10(10 * (0.7 * coverage + 0.3 * relevanceRaw)),
      relevance,
      communication,
      problem_solving: clamp10(10 * (0.5 * Math.min(1, reasoningHits / 3) + 0.5 * coverage)),
      clarity_confidence: clarity,
    };
  }
  const rubric = rubricFor(interviewType);
  const percentage = scoreRubric(scores, rubric);

  const improvements = [];
  if (missingKp.length) improvements.push(`Cover these points: ${missingKp.map((k) => k.point).join('; ')}.`);
  if (wc < 40) improvements.push('Elaborate more — aim for 60–150 words with an example.');
  if (wc > 250) improvements.push('Be more concise — keep answers focused (about 1–2 minutes when spoken).');
  if (reasoningHits < 2) improvements.push('Explain your reasoning ("because…", "for example…") and structure the answer (first, then, finally).');
  if (hedgeCount) improvements.push('Avoid hedging phrases such as "I think" or "maybe" — state what you know confidently.');
  if (fillerCount > 2) improvements.push('Reduce filler words (um, like, basically).');
  if (interviewType === 'hr' && scores.structure < 6) improvements.push('Use the STAR format: Situation, Task, Action, Result.');

  return {
    scores, percentage, evaluator: 'rule-based',
    explanation: `Scored from measurable evidence: ${covered.length} of ${keyPoints.length} expected key points were addressed, relevance similarity was ${sim.toFixed(2)}, and the answer had ${wc} words with ${reasoningHits} reasoning markers.`,
    did_well: covered.map((k) => k.point).concat(wc >= 40 && wc <= 220 ? ['Appropriate answer length'] : []),
    missing: missingKp.map((k) => k.point),
    improvements: improvements.length ? improvements : ['Good answer — practise delivering it aloud with confidence.'],
    better_answer: sampleAnswer || null,
    evidence,
  };
}

const evalSchema = z.object({
  scores: z.record(z.number().min(0).max(10)),
  explanation: z.string().min(5),
  did_well: z.array(z.string()).default([]),
  missing: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  better_answer: z.string().min(5),
});

export async function evaluateAnswer(ctx) {
  const rubric = rubricFor(ctx.interviewType);
  if (llmAvailable()) {
    try {
      const sys = `You are a fair, strict placement interviewer evaluating a candidate's answer. Score each criterion from 0 to 10 using evidence from the answer only. An empty, off-topic or incorrect answer must score low. Respond with JSON only.`;
      const user = `Interview type: ${ctx.interviewType}. Target role: ${ctx.role}. Difficulty: ${ctx.difficulty}.
Question: ${ctx.question}
${ctx.keyPoints?.length ? `Reference key points: ${ctx.keyPoints.map((k) => k.point).join('; ')}` : ''}
${ctx.sampleAnswer ? `Reference answer: ${ctx.sampleAnswer}` : ''}
Candidate answer: """${String(ctx.answer || '').slice(0, 4000)}"""

Criteria (key: description, weight): ${rubric.map((c) => `${c.key}: ${c.label} (${c.weight}%)`).join(', ')}.
Return JSON: {"scores": {${rubric.map((c) => `"${c.key}": number`).join(', ')}}, "explanation": string (why these scores, citing the answer), "did_well": string[], "missing": string[], "improvements": string[], "better_answer": string (a concise model answer)}`;
      const r = await chatJson([{ role: 'system', content: sys }, { role: 'user', content: user }], evalSchema, { temperature: 0.1, maxTokens: 900 });
      const scores = {};
      for (const c of rubric) {
        if (typeof r.scores[c.key] !== 'number') throw new Error(`missing score ${c.key}`);
        scores[c.key] = clamp10(r.scores[c.key]);
      }
      return { ...r, scores, percentage: scoreRubric(scores, rubric), evaluator: 'llm', evidence: [] };
    } catch (e) {
      const fb = ruleBasedEvaluate(ctx);
      fb.evidence.unshift(`LLM evaluation failed (${e.message}); rule-based evaluator used instead.`);
      return fb;
    }
  }
  return ruleBasedEvaluate(ctx);
}

const genSchema = z.object({
  questions: z.array(z.object({
    question: z.string().min(8),
    type: z.string().optional(),
    key_points: z.array(z.string()).min(1).max(6),
    sample_answer: z.string().min(10),
  })).min(1),
});

/** Ask the LLM for tailored questions (resume / role / project based). Returns [] when unavailable. */
export async function generateQuestions({ role, category, interviewType, difficulty, count, resumeSummary, profileSummary }) {
  if (!llmAvailable()) return [];
  const user = `Generate ${count} ${difficulty} ${category} interview questions for a fresher applying for "${role}" (${interviewType} interview).
${resumeSummary ? `Candidate resume summary: ${resumeSummary}` : ''}
${profileSummary ? `Candidate profile: ${profileSummary}` : ''}
Questions must be realistic for campus placements in India, specific, and answerable verbally in 1-2 minutes.
Return JSON: {"questions":[{"question":string,"type":string,"key_points":string[] (3-5 points a strong answer covers),"sample_answer":string}]}`;
  const r = await chatJson([{ role: 'system', content: 'You are an experienced technical recruiter. Output JSON only.' }, { role: 'user', content: user }], genSchema, { temperature: 0.7, maxTokens: 1800 });
  return r.questions.slice(0, count).map((q) => ({
    question: q.question,
    question_type: q.type || category,
    key_points: q.key_points.map((p) => ({ point: p, k: keywordize(p) })),
    sample_answer: q.sample_answer,
  }));
}

/** Template-based resume/project questions — deterministic, used when no LLM is configured. */
export function resumeTemplateQuestions(parsed, role, count) {
  const qs = [];
  for (const p of (parsed?.projects || []).slice(0, 3)) {
    const name = p.title.slice(0, 80);
    qs.push({ question: `Walk me through your project "${name}". What problem did it solve, what was your role and which technologies did you use?`, question_type: 'project',
      key_points: [{ point: 'Problem statement / motivation', k: ['problem', 'solve', 'need', 'users', 'purpose'] }, { point: 'Your specific contribution', k: [' i ', 'my role', 'i built', 'i designed', 'i implemented', 'responsible'] }, { point: 'Technologies and why they were chosen', k: ['used', 'because', 'chose', 'stack', 'technolog', ...(parsed.technicalSkills || []).map((s) => s.toLowerCase())] }, { point: 'Outcome / results / learning', k: ['result', 'learned', 'outcome', 'improved', 'users', 'deployed'] }],
      sample_answer: 'A strong answer states the problem, your exact responsibilities, the architecture and technology choices with reasons, a challenge you overcame, and a measurable result or key learning.' });
    qs.push({ question: `What was the most difficult technical challenge in "${name}" and how did you overcome it?`, question_type: 'project',
      key_points: [{ point: 'Specific challenge', k: ['challenge', 'difficult', 'problem', 'issue', 'bug'] }, { point: 'Debugging / approach', k: ['debug', 'research', 'tried', 'approach', 'first', 'then'] }, { point: 'Resolution and result', k: ['fixed', 'solved', 'resolved', 'result', 'improved'] }],
      sample_answer: 'Describe one concrete challenge, how you investigated it, the options you considered, what you chose and why, and the measurable result.' });
  }
  for (const s of (parsed?.technicalSkills || []).slice(0, 4)) {
    qs.push({ question: `You have listed ${s} on your resume. Explain a concept in ${s} you used in a project and why it was the right choice.`, question_type: 'resume',
      key_points: [{ point: `Correct explanation of a ${s} concept`, k: [s.toLowerCase(), 'concept', 'feature', 'works'] }, { point: 'Practical usage in a project', k: ['project', 'used', 'implemented', 'built'] }, { point: 'Justification / trade-offs', k: ['because', 'advantage', 'trade-off', 'instead', 'better'] }],
      sample_answer: `Pick one core ${s} concept, explain how it works in simple terms, show exactly where you applied it, and compare it with an alternative.` });
  }
  for (const e of (parsed?.experience || []).slice(0, 2)) {
    const what = String(e.title || e.line || '').slice(0, 90);
    if (!what) continue;
    const intern = /\bintern(ship)?\b/i.test(what);
    qs.push({ question: `Your resume lists "${what}". What did you work on there${intern ? ' as an intern' : ''}, and what is one thing you would do differently now?`, question_type: 'resume',
      key_points: [{ point: 'What you worked on', k: ['worked', 'built', 'developed', 'responsible', 'task', 'module'] }, { point: 'Tools and technologies used', k: ['using', 'with', 'technology', 'stack', 'tool'] }, { point: 'Reflection / improvement', k: ['differently', 'improve', 'learned', 'better', 'next time'] }],
      sample_answer: 'Summarise the team and your responsibilities, give one concrete deliverable with the technologies used, and end with an honest reflection on what you would improve.' });
  }
  // interleave project, skill and experience questions so a short interview still covers the whole resume
  const byType = [qs.filter((q) => q.question_type === 'project'), qs.filter((q) => q.question_type === 'resume')];
  const mixed = [];
  while (byType.some((g) => g.length)) for (const g of byType) if (g.length) mixed.push(g.shift());
  return mixed.slice(0, count);
}

function keywordize(point) {
  return [...new Set(tokenize(point))].slice(0, 6);
}

/**
 * Rule-based follow-up question, asked right after an answer (no AI involved).
 * - An answer that missed reference key points gets one probe on the first missed point.
 * - A behavioural / project / resume answer with no concrete example gets a STAR-style probe.
 * Returns null when no follow-up is warranted (strong answer, empty answer, or already a follow-up).
 */
export function ruleBasedFollowUp({ question, questionType, answer, evaluation, keyPoints = [] }) {
  if (questionType === 'follow_up') return null;
  const text = String(answer || '').trim();
  const wc = text.split(/\s+/).filter(Boolean).length;
  if (wc < 5 || !evaluation) return null; // nothing to build on: the feedback already asks for a complete answer
  const missedNames = new Set(evaluation.missing || []);
  const missed = keyPoints.filter((k) => missedNames.has(k.point));
  if (evaluation.percentage < 75 && missed.length) {
    const kp = missed[0];
    return {
      question: `Following up on your answer: you did not cover "${kp.point}". Can you explain that part, ideally with an example?`,
      question_type: 'follow_up',
      key_points: [kp, { point: 'Concrete example or justification', k: ['example', 'for instance', 'such as', 'because', 'in my project', 'when i'] }],
      sample_answer: `Address "${kp.point}" directly, explain why it matters for the original question ("${question.slice(0, 120)}"), and back it with a concrete example.`,
    };
  }
  const lower = text.toLowerCase();
  const hasExample = /for example|for instance|e\.g\.|such as|in my (project|internship|team|college)|when i |\d/.test(lower);
  if (['behavioral', 'situational', 'project', 'resume', 'hr'].includes(questionType) && !hasExample && evaluation.percentage < 85) {
    return {
      question: 'Can you give one specific example from your own experience — the situation, what you did, and the result?',
      question_type: 'follow_up',
      key_points: [
        { point: 'Specific situation or task', k: ['when', 'situation', 'project', 'task', 'during', 'internship'] },
        { point: 'Your own actions', k: [' i ', 'i did', 'i decided', 'i built', 'i led', 'my role'] },
        { point: 'Result or learning', k: ['result', 'outcome', 'learned', 'improved', 'reduced', 'increased', '%'] },
      ],
      sample_answer: 'Use the STAR format: briefly set the Situation and Task, spend most of the answer on the Actions you personally took, and finish with a measurable Result or a clear learning.',
    };
  }
  return null;
}
