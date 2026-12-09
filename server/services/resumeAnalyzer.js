// Resume analysis: text extraction (pdf.js for PDF, mammoth for DOCX) -> NLP parsing (nlp.js) -> rule-based scoring and
// TF-IDF job-description matching. Optional LLM pass adds tailored suggestions when configured.
import { createRequire } from 'node:module';
import path from 'node:path';
import { z } from 'zod';
import { parseResume, textSimilarity, extractSkills, TECH_SKILLS } from '../nlp.js';
import { findRole } from '../seed/roles.js';
import { chatJson, llmAvailable } from './llm.js';
import { classify } from '../scoring.js';

const require = createRequire(import.meta.url);
let pdfjs = null;
const fontDir = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts') + path.sep;

/** Extract text from a PDF with Mozilla pdf.js, rebuilding lines from text positions. */
export async function extractPdfText(buffer) {
  if (!buffer || buffer.length < 5 || buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw Object.assign(new Error('The file is not a valid PDF.'), { status: 400 });
  }
  pdfjs = pdfjs || (await import('pdfjs-dist/legacy/build/pdf.mjs'));
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: false, standardFontDataUrl: fontDir, verbosity: 0 }).promise;
  } catch (e) {
    throw Object.assign(new Error(`Could not read this PDF (${e.message}).`), { status: 422 });
  }
  const lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let current = '', lastY = null;
    for (const it of tc.items) {
      if (typeof it.str !== 'string') continue;
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2 && current.trim()) { lines.push(current.trim()); current = ''; }
      current += (current && !current.endsWith(' ') && it.str && !it.str.startsWith(' ') ? ' ' : '') + it.str;
      lastY = y;
      if (it.hasEOL) { if (current.trim()) lines.push(current.trim()); current = ''; lastY = null; }
    }
    if (current.trim()) lines.push(current.trim());
  }
  await doc.destroy();
  const text = lines.join('\n').replace(/\u0000/g, '').replace(/[ \t]{2,}/g, ' ').trim();
  if (text.length < 50) throw Object.assign(new Error('Could not extract text from this PDF. If it is a scanned image, export it as a text-based PDF.'), { status: 422 });
  return text;
}

/** Extract text from a .docx (Office Open XML) file. Legacy binary .doc files are not supported. */
export async function extractDocxText(buffer) {
  // a .docx is a ZIP container: must start with the local-file-header signature PK\x03\x04
  if (!buffer || buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    throw Object.assign(new Error('The file is not a valid DOCX document.'), { status: 400 });
  }
  const mammoth = (await import('mammoth')).default;
  let value;
  try {
    ({ value } = await mammoth.extractRawText({ buffer }));
  } catch (e) {
    throw Object.assign(new Error(`Could not read this DOCX file (${String(e.message).slice(0, 120)}).`), { status: 422 });
  }
  const text = String(value || '').replace(/\u0000/g, '').replace(/\r/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 50) throw Object.assign(new Error('Could not extract enough text from this DOCX file. Check that the resume text is not inside images.'), { status: 422 });
  return text.slice(0, 100000);
}

export const RESUME_TYPES = {
  pdf: { mime: 'application/pdf', ext: '.pdf', extract: extractPdfText },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: '.docx', extract: extractDocxText },
};
/** Decide the document kind from the file name and declared MIME type; null when unsupported. */
export function resumeKind(filename, mimetype) {
  const name = String(filename || '').toLowerCase();
  if (name.endsWith('.pdf') && ['application/pdf', 'application/x-pdf', 'application/octet-stream'].includes(mimetype)) return 'pdf';
  if (name.endsWith('.docx') && [RESUME_TYPES.docx.mime, 'application/zip', 'application/octet-stream'].includes(mimetype)) return 'docx';
  return null;
}

export function roleSkillMatch(skills, role) {
  if (!role) return null;
  const have = new Set(skills.map((s) => s.toLowerCase()));
  const matchedCore = role.core.filter((s) => have.has(s.toLowerCase()));
  const missingCore = role.core.filter((s) => !have.has(s.toLowerCase()));
  const groups = (role.anyOf || []).map((g) => ({ options: g, matched: g.filter((s) => have.has(s.toLowerCase())) }));
  const matchedExtra = role.extra.filter((s) => have.has(s.toLowerCase()));
  const missingExtra = role.extra.filter((s) => !have.has(s.toLowerCase()));
  const total = role.core.length * 2 + groups.length * 2 + role.extra.length;
  const got = matchedCore.length * 2 + groups.filter((g) => g.matched.length).length * 2 + matchedExtra.length;
  return {
    role: role.name,
    percentage: total ? Math.round((got / total) * 1000) / 10 : 0,
    matchedCore, missingCore, matchedExtra, missingExtra,
    missingGroups: groups.filter((g) => !g.matched.length).map((g) => `one of: ${g.options.join(' / ')}`),
  };
}

export function analyzeResumeText(text, { targetRole, jdText } = {}) {
  const parsed = parseResume(text);
  const role = findRole(targetRole);
  const allSkills = parsed.technicalSkills.concat(parsed.softSkills);

  // --- structure (20): presence of key sections
  const want = ['education', 'skills', 'projects', 'experience', 'summary', 'certifications', 'achievements'];
  const weights = { education: 4, skills: 4, projects: 4, experience: 3, summary: 2, certifications: 1.5, achievements: 1.5 };
  const structure = want.reduce((a, s) => a + (parsed.sectionsFound.includes(s) ? weights[s] : 0), 0);
  // --- completeness (20): contact + academic details + content
  const c = parsed.contact;
  const completenessItems = {
    'Email address': !!c.email, 'Phone number': !!c.phone, 'LinkedIn profile': !!c.linkedin, 'GitHub / portfolio link': !!c.github,
    'CGPA / percentage': parsed.education.some((e) => e.cgpa || e.percentage), 'At least 2 projects': parsed.projects.length >= 2,
    'Internship / experience': parsed.experience.length > 0, 'At least 6 technical skills': parsed.technicalSkills.length >= 6,
  };
  const completeness = (Object.values(completenessItems).filter(Boolean).length / Object.keys(completenessItems).length) * 20;
  // --- content quality (20): action verbs, quantified impact, bullets, length
  const st = parsed.stats;
  const lengthScore = st.wordCount < 200 ? st.wordCount / 200 : st.wordCount <= 900 ? 1 : Math.max(0.5, 1 - (st.wordCount - 900) / 1200);
  const content = 20 * (0.3 * Math.min(1, st.actionVerbs.length / 8) + 0.3 * Math.min(1, st.quantifiedCount / 4) + 0.2 * Math.min(1, st.bulletCount / 8) + 0.2 * lengthScore);
  // --- skill relevance (30): JD coverage if JD supplied, else role match, else breadth
  let relevance, jdMatch = null;
  const roleMatch = roleSkillMatch(allSkills, role);
  if (jdText && jdText.trim().length > 30) {
    const jdSkills = extractSkills(jdText, TECH_SKILLS);
    const have = new Set(parsed.technicalSkills.map((s) => s.toLowerCase()));
    const matched = jdSkills.filter((s) => have.has(s.toLowerCase()));
    const missing = jdSkills.filter((s) => !have.has(s.toLowerCase()));
    const sim = textSimilarity(text, jdText);
    const coverage = jdSkills.length ? matched.length / jdSkills.length : null;
    const matchPct = Math.round((coverage === null ? sim : 0.7 * coverage + 0.3 * Math.min(1, sim * 2)) * 1000) / 10;
    jdMatch = { percentage: matchPct, textSimilarity: Math.round(sim * 1000) / 1000, jdSkills, matched, missing };
    relevance = 30 * (matchPct / 100);
  } else if (roleMatch) {
    relevance = 30 * (roleMatch.percentage / 100);
  } else {
    relevance = 30 * Math.min(1, parsed.technicalSkills.length / 10);
  }
  // --- formatting/contact (10)
  const formatting = 10 * (0.4 * (c.email ? 1 : 0) + 0.3 * (c.phone ? 1 : 0) + 0.3 * (st.wordCount >= 150 && st.wordCount <= 1100 ? 1 : 0.4));

  const breakdown = {
    structure: Math.round((structure / 20) * 1000) / 10,
    completeness: Math.round((completeness / 20) * 1000) / 10,
    contentQuality: Math.round((content / 20) * 1000) / 10,
    skillRelevance: Math.round((relevance / 30) * 1000) / 10,
    formatting: Math.round((formatting / 10) * 1000) / 10,
  };
  const overall = Math.round((structure + completeness + content + relevance + formatting) * 10) / 10;

  const suggestions = [];
  for (const s of want) if (!parsed.sectionsFound.includes(s) && weights[s] >= 2) suggestions.push(`Add a clear "${s[0].toUpperCase() + s.slice(1)}" section heading.`);
  for (const [item, ok] of Object.entries(completenessItems)) if (!ok) suggestions.push(`Missing: ${item}.`);
  if (st.actionVerbs.length < 5) suggestions.push('Start bullet points with strong action verbs (Developed, Implemented, Optimised, Led…).');
  if (st.quantifiedCount < 2) suggestions.push('Quantify impact with numbers (e.g. "reduced load time by 40%", "used by 200+ students").');
  if (st.bulletCount < 5) suggestions.push('Use concise bullet points instead of long paragraphs for projects and experience.');
  if (st.wordCount > 900) suggestions.push('Your resume is long for a fresher — aim for one page (roughly 350–700 words).');
  if (st.wordCount < 200) suggestions.push('Your resume is very short — add project details, skills and achievements.');
  if (roleMatch?.missingCore.length) suggestions.push(`For ${roleMatch.role}, add or learn these core skills: ${roleMatch.missingCore.join(', ')}.`);
  if (jdMatch?.missing.length) suggestions.push(`The job description asks for skills not found in your resume: ${jdMatch.missing.slice(0, 8).join(', ')}.`);

  return {
    overall, classification: classify(overall), breakdown,
    extracted: {
      contact: parsed.contact, education: parsed.education, projects: parsed.projects, experience: parsed.experience,
      // internships are the experience entries the resume itself labels as internships (nothing is inferred)
      internships: parsed.experience.filter((e) => /\bintern(ship)?\b/i.test(JSON.stringify(e))),
      certifications: parsed.certifications, technicalSkills: parsed.technicalSkills, softSkills: parsed.softSkills, sectionsFound: parsed.sectionsFound,
    },
    stats: st, completenessItems, roleMatch, jdMatch, suggestions,
    method: 'Rule-based NLP: section detection, dictionary-based skill extraction, TF-IDF cosine similarity for JD matching.',
  };
}

const aiSchema = z.object({ suggestions: z.array(z.string()).min(1).max(8), summary: z.string().min(10) });

export async function aiResumeFeedback(text, analysis, targetRole) {
  if (!llmAvailable()) return null;
  try {
    return await chatJson([
      { role: 'system', content: 'You are a campus placement resume reviewer. Give specific, actionable feedback. JSON only.' },
      { role: 'user', content: `Target role: ${targetRole || 'not specified'}\nAutomated findings: ${JSON.stringify({ breakdown: analysis.breakdown, missing: analysis.suggestions.slice(0, 6) })}\nResume text:\n"""${text.slice(0, 6000)}"""\nReturn {"summary": string (2-3 sentences), "suggestions": string[] (specific rewrites/improvements referencing the resume content)}` },
    ], aiSchema, { temperature: 0.3, maxTokens: 800 });
  } catch {
    return null;
  }
}
