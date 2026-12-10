// Resume context for the AI Tutor: a compact, privacy-safe profile of the student's latest resume, and
// resume-personalised interview question generation through the tutor's LLM (the same `chat` client and
// TUTOR_LLM_* scope the tutor already uses, so no second provider or model is introduced).
// Contact details (name, email, phone, links) are never sent to the LLM. Generated questions must name the resume
// item they are based on; questions whose basis is not actually in the resume are discarded.
import { z } from 'zod';
import { get } from '../db.js';
import { parseResume } from '../nlp.js';
import { chatJson, llmAvailable } from './llm.js';

const clip = (s, n) => (String(s || '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s || ''));
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();

/** The student's latest resume as structured data, or null when none is uploaded. */
export async function latestResumeProfile(userId) {
  const row = await get('SELECT id, filename, version, text FROM resumes WHERE user_id = ? ORDER BY id DESC LIMIT 1', [userId]);
  if (!row?.text) return null;
  return { resumeId: row.id, version: row.version, filename: row.filename, ...profileFromText(row.text) };
}

/** Structured profile from resume text (skills, projects, experience, education, certifications, level). */
export function profileFromText(text) {
  const p = parseResume(text);
  const experience = p.experience.map((e) => ({ title: clip(e.title, 120), details: e.details.slice(0, 4).map((d) => clip(d, 220)), internship: /\bintern(ship)?\b/i.test(`${e.title} ${e.details.join(' ')}`) }));
  const profile = {
    // keep only skills written as whole words (the shared extractor also matches e.g. "Java" inside "JavaScript")
    skills: p.technicalSkills.filter((k) => writtenAsWord(text, k)).slice(0, 30),
    projects: p.projects.slice(0, 6).map((x) => ({ title: clip(x.title, 120), details: x.details.slice(0, 4).map((d) => clip(d, 220)) })),
    experience: experience.slice(0, 5),
    education: p.education.slice(0, 3).map((e) => clip(e.line, 140)),
    certifications: p.certifications.slice(0, 5).map((c) => clip(c, 120)),
  };
  profile.level = experienceLevel(profile);
  return profile;
}

export function writtenAsWord(text, term) {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`, 'i').test(text);
}

/** A rough experience level from what the resume itself contains (no inference beyond counting). */
export function experienceLevel(profile) {
  const interns = profile.experience.filter((e) => e.internship).length;
  const jobs = profile.experience.length - interns;
  if (jobs >= 1 || (interns >= 2 && profile.projects.length >= 3)) return 'advanced';
  if (interns >= 1 || profile.projects.length >= 2 || profile.skills.length >= 8) return 'intermediate';
  return 'beginner';
}

/** The profile as compact text for a system prompt (kept short: Groq's free tier allows 8K tokens per minute). */
export function resumeContextText(profile, maxChars = 2200) {
  const parts = [`Level (from resume content): ${profile.level}`];
  if (profile.skills.length) parts.push(`Technical skills: ${profile.skills.join(', ')}`);
  for (const x of profile.projects) parts.push(`Project: ${x.title}${x.details.length ? ` — ${x.details.join(' ')}` : ''}`);
  for (const e of profile.experience) parts.push(`${e.internship ? 'Internship' : 'Experience'}: ${e.title}${e.details.length ? ` — ${e.details.join(' ')}` : ''}`);
  if (profile.education.length) parts.push(`Education: ${profile.education.join(' | ')}`);
  if (profile.certifications.length) parts.push(`Certifications: ${profile.certifications.join(' | ')}`);
  return clip(parts.join('\n'), maxChars);
}

const CATEGORIES = ['project', 'technology', 'architecture', 'challenge', 'skill', 'internship', 'experience'];
const genSchema = z.object({
  questions: z.array(z.object({
    question: z.string().min(15).max(400),
    category: z.string(),
    based_on: z.string().min(1).max(160),
    difficulty: z.string(),
  })).min(1).max(12),
});

/** True when `basis` names something that is actually in the resume. */
export function groundedIn(profile, basis) {
  const b = norm(basis);
  if (!b) return false;
  const items = [...profile.skills, ...profile.projects.map((x) => x.title), ...profile.experience.map((e) => e.title)].map(norm).filter(Boolean);
  return items.some((it) => it === b || (it.length >= 3 && b.includes(it)) || (b.length >= 4 && it.includes(b)));
}

const tokens = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2));
/** Near-duplicate check (token Jaccard ≥ 0.8) so the same question is not generated again. */
export function isRepeat(q, previous) {
  const a = tokens(q);
  return previous.some((p) => {
    const b = tokens(p);
    const inter = [...a].filter((w) => b.has(w)).length;
    return inter / (a.size + b.size - inter || 1) >= 0.8;
  });
}

/**
 * Generate interview questions personalised to the resume. `focus` is the student's request (e.g. "my React
 * project"), `avoid` lists questions already asked. Returns grounded, non-repeated questions; throws LlmError
 * when the LLM is unavailable or its output is invalid.
 */
export async function generateResumeQuestions(profile, { count = 6, focus = '', avoid = [] } = {}) {
  const mix = { beginner: 'mostly easy and medium', intermediate: 'mostly medium with one or two hard', advanced: 'medium and hard' }[profile.level];
  const sys = 'You are a senior technical interviewer preparing a student for campus placements. You only ask about what is written in the resume you are given. Output JSON only.';
  const user = `Resume (contact details removed):
${resumeContextText(profile)}

Write ${count} interview questions personalised to this resume. Difficulty: ${mix} (the student is at ${profile.level} level).
Cover, as the resume allows: technologies used in their projects; project architecture, implementation, challenges and design decisions; technical questions on their listed skills; their internships or work experience (only if listed).
Rules:
- Every question must be about a project, skill, internship or experience that appears in the resume above. Never invent projects, employers, skills or achievements.
- Mention another technology only when asking why they chose theirs over it.
- Be specific: name the project or skill. No generic HR questions.
${focus ? `- The student asked: "${clip(focus, 300)}". Prioritise that.\n` : ''}${avoid.length ? `- Do not repeat or rephrase these questions already asked:\n${avoid.slice(0, 25).map((q) => `  * ${clip(q, 160)}`).join('\n')}\n` : ''}
Return JSON: {"questions":[{"question":string,"category":one of ${CATEGORIES.join('|')},"based_on":the exact project title, skill or experience title from the resume,"difficulty":"easy"|"medium"|"hard"}]}`;
  const r = await chatJson([{ role: 'system', content: sys }, { role: 'user', content: user }], genSchema, { temperature: 0.8, maxTokens: 2500, scope: 'tutor' });
  const kept = [], seen = [...avoid];
  for (const q of r.questions) {
    if (!groundedIn(profile, q.based_on) || isRepeat(q.question, seen)) continue;
    seen.push(q.question);
    kept.push({
      question: q.question.trim(),
      category: CATEGORIES.includes(q.category) ? q.category : 'skill',
      basedOn: q.based_on.trim(),
      difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
    });
  }
  return { questions: kept.slice(0, count), discarded: r.questions.length - Math.min(kept.length, count), level: profile.level };
}

export const resumeQuestionsAvailable = () => llmAvailable('tutor');
