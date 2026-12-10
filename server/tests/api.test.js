// End-to-end API workflow test against PostgreSQL.
//
// Isolation: every run creates its OWN schema (prepai_test_<random>) inside the configured database, points the
// connection's search_path at it, and removes only that schema afterwards. The application's real tables (schema
// "public") are never read or written by the tests.
// Connection: TEST_DATABASE_URL if set, otherwise DATABASE_URL from .env (only that one value is read from .env, so
// LLM keys etc. are not picked up by the tests).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import dotenv from 'dotenv';
import pg from 'pg';
import { openDatabase, closeDatabase, all, get, run, transaction, json } from '../db.js';
import { seedDatabase } from '../seed/index.js';
import { createApp } from '../app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let server, base, token, adminToken, otherToken;
const envFile = path.join(__dirname, '..', '..', '.env');
const DB_URL = process.env.TEST_DATABASE_URL || (fs.existsSync(envFile) ? dotenv.parse(fs.readFileSync(envFile)).DATABASE_URL : undefined);
const TEST_SCHEMA = `prepai_test_${randomBytes(5).toString('hex')}`;

async function adminQuery(sql) {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
}
async function correctKey(questions) {
  const m = new Map();
  for (const q of questions) m.set(q.id, (await get('SELECT correct_index FROM questions WHERE id = ?', [q.id])).correct_index);
  return m;
}

async function api(method, url, body, tok = token, raw = false) {
  const headers = {};
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (tok) headers.Authorization = `Bearer ${tok}`;
  const res = await fetch(base + url, { method, headers, body: payload });
  if (raw) return res;
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const UPLOAD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), `tmp-uploads-${randomBytes(4).toString('hex')}`);

// Minimal .docx (a ZIP with word/document.xml) built with JSZip, which mammoth already depends on.
async function makeDocx(text) {
  const { createRequire } = await import('node:module');
  const JSZip = createRequire(import.meta.url)('jszip');
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = text.split('\n').map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

before(async () => {
  delete process.env.LLM_BASE_URL; delete process.env.LLM_MODEL;
  delete process.env.TUTOR_LLM_BASE_URL; delete process.env.TUTOR_LLM_MODEL; delete process.env.TUTOR_LLM_API_KEY;
  process.env.UPLOAD_DIR = UPLOAD_DIR; // uploaded resumes go to a throw-away folder, not server/data
  // Use the Docker sandbox when Docker is running (the real execution path); fall back to the local dev runner otherwise.
  // TEST_EXECUTOR overrides both.
  const { spawnSync } = await import('node:child_process');
  const docker = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 8000, windowsHide: true });
  process.env.EXECUTOR = process.env.TEST_EXECUTOR || (!docker.error && docker.status === 0 ? 'docker' : 'local');
  if (!DB_URL) throw new Error('Set DATABASE_URL in .env (or TEST_DATABASE_URL) to run the API tests');
  await adminQuery(`CREATE SCHEMA ${TEST_SCHEMA}`);
  process.env.DATABASE_URL = DB_URL;
  const origLog = console.log; console.log = () => {}; // silence "[db] applied migration"
  try { await openDatabase({ schema: TEST_SCHEMA }); } finally { console.log = origLog; }
  await seedDatabase({ log: () => {} });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server?.close();
  await closeDatabase();
  // remove ONLY the throw-away schema this run created (name is generated above, never user input)
  if (/^prepai_test_[0-9a-f]{10}$/.test(TEST_SCHEMA)) await adminQuery(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
});

test('auth: validation, register, login, me, wrong password', async () => {
  assert.equal((await api('POST', '/auth/register', { name: 'A', email: 'bad', password: 'x' }, null)).status, 400);
  const reg = await api('POST', '/auth/register', { name: 'Test Student', email: 'student@test.com', password: 'Passw0rd!' }, null);
  assert.equal(reg.status, 201);
  assert.equal((await api('POST', '/auth/register', { name: 'Dup', email: 'student@test.com', password: 'Passw0rd!' }, null)).status, 409);
  assert.equal((await api('POST', '/auth/login', { email: 'student@test.com', password: 'wrong123' }, null)).status, 401);
  const login = await api('POST', '/auth/login', { email: 'student@test.com', password: 'Passw0rd!' }, null);
  token = login.data.token;
  assert.equal((await api('GET', '/auth/me')).data.user.role, 'student');
  assert.equal((await api('GET', '/dashboard', undefined, null)).status, 401);
  const other = await api('POST', '/auth/register', { name: 'Other Person', email: 'other@test.com', password: 'Passw0rd!' }, null);
  otherToken = other.data.token;
  adminToken = (await api('POST', '/auth/login', { email: 'admin@prepai.local', password: 'Admin@12345' }, null)).data.token;
  assert.ok(adminToken);
});

test('password reset flow', async () => {
  const f = await api('POST', '/auth/forgot-password', { email: 'other@test.com' }, null);
  const tok = new URL(f.data.devResetLink).searchParams.get('token');
  assert.equal((await api('POST', '/auth/reset-password', { token: tok, password: 'NewPassw0rd' }, null)).status, 200);
  assert.equal((await api('POST', '/auth/reset-password', { token: tok, password: 'NewPassw0rd' }, null)).status, 400); // single use
  assert.equal((await api('POST', '/auth/login', { email: 'other@test.com', password: 'NewPassw0rd' }, null)).status, 200);
});

test('dashboard with no data reports insufficient data, not zeros', async () => {
  const d = await api('GET', '/dashboard');
  assert.equal(d.status, 200);
  assert.equal(d.data.performance.overall.overall, null);
  assert.equal(d.data.performance.overall.insufficientData, true);
  assert.equal(d.data.performance.categories.aptitude.score, null);
});

test('profile update and validation', async () => {
  const p = await api('PUT', '/profile', { college: 'XYZ Engineering College', degree: 'B.Tech', branch: 'CSE', graduation_year: 2026, cgpa: 8.4, technical_skills: ['SQL', 'Git', 'Data Structures', 'Algorithms', 'OOP'], programming_languages: ['Python', 'Java'], target_role: 'Software Engineer', career_interests: ['Software Development'] });
  assert.equal(p.status, 200);
  assert.equal(p.data.profile.target_role, 'Software Engineer');
  assert.equal((await api('PUT', '/profile', { cgpa: 14 })).status, 400);
});

let aptId;
test('aptitude assessment: start, submit with mix of answers, percentage + idempotency + ownership', async () => {
  const s = await api('POST', '/assessments/start', { category: 'aptitude', section: 'Quantitative Aptitude', count: 8, timed: true });
  assert.equal(s.status, 201);
  assert.equal(s.data.questions.length, 8);
  assert.equal(s.data.questions[0].correctIndex, undefined); // answers not leaked
  aptId = s.data.id;
  const key = await correctKey(s.data.questions);
  const answers = s.data.questions.map((q, i) => {
    const correct = key.get(q.id);
    if (i < 5) return { questionId: q.id, selected: correct, timeSpentSec: 30 };
    if (i < 7) return { questionId: q.id, selected: (correct + 1) % q.options.length, timeSpentSec: 40 };
    return { questionId: q.id, selected: null };
  });
  assert.equal((await api('POST', `/assessments/${aptId}/submit`, { answers }, otherToken)).status, 404);
  const r = await api('POST', `/assessments/${aptId}/submit`, { answers });
  assert.equal(r.status, 200);
  const res = r.data.result;
  assert.deepEqual([res.correct, res.incorrect, res.unattempted, res.percentage], [5, 2, 1, 62.5]);
  assert.equal(res.classification, 'Average');
  assert.equal(res.review[0].explanation.length > 0, true);
  const again = await api('POST', `/assessments/${aptId}/submit`, { answers: [] });
  assert.equal(again.data.alreadySubmitted, true);
  assert.equal(again.data.result.percentage, 62.5);
});

test('technical assessment with negative marking: 100% and 0% cases', async () => {
  const s = await api('POST', '/assessments/start', { category: 'technical', section: 'Operating Systems', count: 4, negativeMarking: 0.25 });
  const key = await correctKey(s.data.questions);
  const ans = (good) => s.data.questions.map((q) => { const c = key.get(q.id); return { questionId: q.id, selected: good ? c : (c + 1) % 4 }; });
  const r = await api('POST', `/assessments/${s.data.id}/submit`, { answers: ans(true) });
  assert.equal(r.data.result.percentage, 100);
  const s2 = await api('POST', '/assessments/start', { category: 'technical', section: 'Operating Systems', count: 4, negativeMarking: 0.25 });
  const key2 = await correctKey(s2.data.questions);
  const ans2 = s2.data.questions.map((q) => { const c = key2.get(q.id); return { questionId: q.id, selected: (c + 1) % 4 }; });
  const r2 = await api('POST', `/assessments/${s2.data.id}/submit`, { answers: ans2 });
  assert.equal(r2.data.result.percentage, 0);
  assert.equal(r2.data.result.marksObtained, -1);
  assert.equal(r2.data.result.previousPercentage, 100);
  assert.equal(r2.data.result.change, -100);
});

test('bookmarks, library, revision test, company pattern', async () => {
  const hist = await api('GET', '/assessments/history');
  assert.equal(hist.data.attempts.length, 3);
  const res = await api('GET', `/assessments/${aptId}`);
  const qid = res.data.result.review[0].id;
  assert.equal((await api('POST', `/assessments/bookmarks/${qid}`)).data.bookmarked, true);
  assert.equal((await api('GET', '/assessments/bookmarks')).data.bookmarks.length, 1);
  assert.ok((await api('GET', '/assessments/library')).data.questions.length >= 8);
  const rev = await api('POST', '/assessments/start', { category: 'revision', count: 10 });
  assert.equal(rev.status, 201);
  const co = await api('POST', '/assessments/start', { category: 'company', company: 'TCS NQT', count: 10 });
  assert.equal(co.status, 201);
  assert.match(co.data.title, /pattern mock/);
  const gen = await api('POST', '/assessments/generate', { section: 'Operating Systems' });
  assert.equal(gen.status, 503); // honest: needs LLM
});

const PY_SUM = 'import sys\nd=sys.stdin.read().split()\nn=int(d[0])\nprint(sum(int(x) for x in d[1:1+n]))\n';
test('coding: run samples, accepted, partial (wrong), compile error, hidden tests not leaked', async () => {
  const list = await api('GET', '/coding/problems');
  const p = list.data.problems.find((x) => x.slug === 'sum-of-array');
  const detail = await api('GET', '/coding/problems/sum-of-array');
  assert.equal(detail.data.hidden, undefined);
  assert.equal(detail.data.hiddenCount, 3);
  assert.equal(detail.data.solution, null); // locked before first submission
  const run1 = await api('POST', '/coding/run', { problemId: p.id, language: 'python', code: PY_SUM });
  assert.equal(run1.data.status, 'accepted');
  const ok = await api('POST', '/coding/submit', { problemId: p.id, language: 'python', code: PY_SUM });
  assert.equal(ok.data.status, 'accepted');
  assert.equal(ok.data.percentage, 100);
  for (const r of ok.data.results.filter((x) => x.kind === 'hidden')) { assert.equal(r.input, undefined); assert.equal(r.expected, undefined); assert.equal(r.stdout, undefined); }
  // wrong for big numbers? -> print only first number: partial
  const bad = await api('POST', '/coding/submit', { problemId: p.id, language: 'python', code: 'import sys\nd=sys.stdin.read().split()\nprint(d[1])\n' });
  assert.ok(bad.data.percentage > 0 && bad.data.percentage < 100, `partial expected, got ${bad.data.percentage}`);
  assert.equal(bad.data.status, 'partial');
  const js = await api('POST', '/coding/submit', { problemId: p.id, language: 'javascript', code: "const d=require('fs').readFileSync(0,'utf8').trim().split(/\\s+/).map(BigInt);const n=Number(d[0]);let s=0n;for(let i=1;i<=n;i++)s+=d[i];console.log(s.toString())" });
  assert.equal(js.data.status, 'accepted');
  const c = await api('POST', '/coding/submit', { problemId: p.id, language: 'c', code: 'int main( { return 0; }' });
  assert.equal(c.data.status, 'compile_error');
  assert.equal(c.data.percentage, 0);
  const tle = await api('POST', '/coding/run', { problemId: p.id, language: 'python', code: 'while True: pass' });
  assert.equal(tle.data.status, 'time_limit');
  const rte = await api('POST', '/coding/run', { problemId: p.id, language: 'python', code: 'raise ValueError("x")' });
  assert.equal(rte.data.status, 'runtime_error');
});

test('coding reference solutions in C++ and Java are accepted (islands, two-sum)', async () => {
  const list = (await api('GET', '/coding/problems')).data.problems;
  const isl = list.find((x) => x.slug === 'number-of-islands');
  const cpp = `#include <bits/stdc++.h>
using namespace std;
int main(){int r,c;cin>>r>>c;vector<string>g(r);for(auto&s:g)cin>>s;int cnt=0;
for(int i=0;i<r;i++)for(int j=0;j<c;j++)if(g[i][j]=='1'){cnt++;stack<pair<int,int>>st;st.push({i,j});g[i][j]='0';
while(!st.empty()){auto [x,y]=st.top();st.pop();int dx[]={1,-1,0,0},dy[]={0,0,1,-1};for(int k=0;k<4;k++){int a=x+dx[k],b=y+dy[k];if(a>=0&&b>=0&&a<r&&b<c&&g[a][b]=='1'){g[a][b]='0';st.push({a,b});}}}}
cout<<cnt<<endl;}`;
  const r1 = await api('POST', '/coding/submit', { problemId: isl.id, language: 'cpp', code: cpp });
  assert.equal(r1.data.status, 'accepted', JSON.stringify(r1.data).slice(0, 400));
  const ts = list.find((x) => x.slug === 'two-sum');
  const java = `import java.util.*;
public class Main{public static void main(String[] a){Scanner s=new Scanner(System.in);int n=s.nextInt();long t=s.nextLong();long[] v=new long[n];for(int i=0;i<n;i++)v[i]=s.nextLong();
Map<Long,Integer> m=new HashMap<>();for(int j=0;j<n;j++){if(m.containsKey(t-v[j])){System.out.println(m.get(t-v[j])+" "+j);return;}m.putIfAbsent(v[j],j);}}}`;
  const r2 = await api('POST', '/coding/submit', { problemId: ts.id, language: 'java', code: java });
  assert.equal(r2.data.status, 'accepted', JSON.stringify(r2.data).slice(0, 400));
});

test('AI mock interview (rule-based evaluator): start, answer, evidence-based scores, finish, history', async () => {
  const s = await api('POST', '/interview/start', { targetRole: 'Software Engineer', category: 'technical', interviewType: 'technical', difficulty: 'medium', durationMin: 9 });
  assert.equal(s.status, 201);
  assert.equal(s.data.total, 3);
  const strong = 'A process is an independent program in execution with its own memory address space, while threads share the same memory of the process. Threads are lightweight, so context switching is faster and cheaper. For example, a browser may use threads for tabs; however shared memory needs synchronization because one thread can corrupt data, while a crashing process is isolated.';
  const a1 = await api('POST', `/interview/${s.data.id}/answer`, { idx: s.data.current.idx, answer: strong });
  assert.equal(a1.status, 200);
  assert.equal(a1.data.evaluation.evaluator, 'rule-based');
  assert.ok(a1.data.evaluation.feedback.evidence.length > 0);
  const dup = await api('POST', `/interview/${s.data.id}/answer`, { idx: s.data.current.idx, answer: strong });
  assert.equal(dup.status, 409);
  const a2 = await api('POST', `/interview/${s.data.id}/answer`, { idx: a1.data.next.idx, answer: 'I am not sure.' });
  assert.ok(a2.data.evaluation.percentage < a1.data.evaluation.percentage, 'weak answer must score lower than strong answer');
  const fin = await api('POST', `/interview/${s.data.id}/finish`);
  assert.equal(fin.data.status, 'completed');
  assert.equal(typeof fin.data.report.overall, 'number');
  assert.ok(fin.data.report.criteria.technical_knowledge.percentage !== null);
  const h = await api('GET', '/interview/history');
  assert.equal(h.data.stats.completed, 1);
  assert.equal((await api('GET', `/interview/${s.data.id}`, undefined, otherToken)).status, 404);
  const hr = await api('POST', '/interview/start', { targetRole: 'Software Engineer', category: 'hr', interviewType: 'hr', durationMin: 6 });
  assert.equal(hr.data.rubric[2].key, 'structure'); // HR rubric used
  assert.equal((await api('POST', '/interview/start', { targetRole: 'Software Engineer', category: 'resume' })).status, 400); // needs resume
});

function makePdf(text) {
  const lines = text.split('\n');
  const content = ['BT', '/F1 10 Tf', '12 TL', '50 780 Td', ...lines.map((l) => `(${l.replace(/[()\\]/g, '')}) '`), 'ET'].join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
export const SAMPLE_RESUME = `Test Student
student@test.com | +91 98765 43210 | linkedin.com/in/teststudent | github.com/teststudent
Summary
Final year Computer Science student passionate about backend development.
Education
B.Tech Computer Science, XYZ Engineering College, 2022 - 2026, CGPA: 8.4
Skills
Python, Java, SQL, MySQL, Git, React, Node.js, Data Structures, Algorithms, OOP, Docker
Communication, Teamwork, Problem Solving
Projects
Placement Preparation Portal
- Developed a REST API with Node.js and MySQL used by 300+ students
- Implemented JWT authentication and reduced page load time by 40%
Smart Attendance System
- Built a face recognition attendance app with Python and OpenCV
Experience
Software Intern, ABC Technologies
- Automated report generation, saving 5 hours per week
Certifications
AWS Cloud Practitioner`;

let resumeId;
test('resume: rejects non-PDF, uploads PDF, extracts skills, JD matching, versions, questions', async () => {
  const fd0 = new FormData(); fd0.append('resume', new Blob(['hello'], { type: 'text/plain' }), 'r.txt');
  assert.equal((await api('POST', '/resume/upload', fd0)).status, 400);
  const fd = new FormData(); fd.append('resume', new Blob([makePdf(SAMPLE_RESUME)], { type: 'application/pdf' }), 'resume.pdf');
  const up = await api('POST', '/resume/upload', fd);
  assert.equal(up.status, 201, JSON.stringify(up.data));
  resumeId = up.data.resume.id;
  const an = await api('POST', `/resume/${resumeId}/analyze`, { targetRole: 'Backend Developer', jobDescription: 'We need a backend developer skilled in Java, Spring Boot, SQL, REST APIs, Docker and Kubernetes.' });
  assert.equal(an.status, 200);
  const res = an.data.result;
  assert.ok(res.extracted.technicalSkills.includes('Python'));
  assert.ok(res.extracted.technicalSkills.includes('Docker'));
  assert.ok(res.extracted.softSkills.includes('Teamwork'));
  assert.ok(res.extracted.sectionsFound.includes('projects'));
  assert.ok(res.jdMatch.missing.includes('Kubernetes'));
  assert.ok(res.overall > 40 && res.overall <= 100, `overall ${res.overall}`);
  const q = await api('GET', `/resume/${resumeId}/questions`);
  assert.ok(q.data.questions.some((x) => /Placement Preparation Portal/.test(x.question)));
  const iv = await api('POST', '/interview/start', { targetRole: 'Backend Developer', category: 'resume', durationMin: 9 });
  assert.equal(iv.status, 201);
});

test('resume: DOCX upload replaces the current version, original stored privately, duplicates and .doc rejected', async () => {
  const docx = await makeDocx(SAMPLE_RESUME.replace('Python', 'Python, Rust'));
  const doc = new FormData(); doc.append('resume', new Blob([Buffer.from('not really a doc file')], { type: 'application/msword' }), 'old.doc');
  assert.equal((await api('POST', '/resume/upload', doc)).status, 400);
  const fake = new FormData(); fake.append('resume', new Blob([Buffer.from('plain text pretending to be docx')], { type: 'application/octet-stream' }), 'fake.docx');
  assert.equal((await api('POST', '/resume/upload', fake)).status, 400, 'magic-byte check');
  const big = new FormData(); big.append('resume', new Blob([Buffer.alloc(5 * 1024 * 1024 + 10, 1)], { type: 'application/pdf' }), 'big.pdf');
  assert.equal((await api('POST', '/resume/upload', big)).status, 413);

  const fd = new FormData(); fd.append('resume', new Blob([docx], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'My Resume.docx');
  const up = await api('POST', '/resume/upload', fd);
  assert.equal(up.status, 201, JSON.stringify(up.data));
  assert.equal(up.data.resume.kind, 'docx');
  assert.equal(up.data.resume.replacesVersion, 1, 'second upload becomes v2 and replaces v1 as current');
  const id = up.data.resume.id;
  const list = await api('GET', '/resume');
  assert.equal(list.data.resumes[0].id, id, 'newest version is listed first (current)');
  assert.equal(list.data.resumes.length, 2, 'older version kept in history');

  // the stored original is byte-identical, served only to its owner, and stored under a random name
  const own = await fetch(`${base}/resume/${id}/file`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(own.status, 200);
  assert.ok(Buffer.from(await own.arrayBuffer()).equals(docx));
  assert.match(own.headers.get('content-disposition'), /attachment; filename="My Resume.docx"/);
  const row = await get('SELECT storage_key, sha256, file_kind FROM resumes WHERE id = ?', [id]);
  assert.match(row.storage_key, /^\d+\/[0-9a-f]{32}\.docx$/);
  assert.ok(fs.existsSync(path.join(UPLOAD_DIR, row.storage_key)));
  const other = await api('POST', '/auth/register', { name: 'Second Resume User', email: `resume-owner-${randomBytes(3).toString('hex')}@prepai.test`, password: 'Passw0rd!x' });
  const theirs = await fetch(`${base}/resume/${id}/file`, { headers: { Authorization: `Bearer ${other.data.token}` } });
  assert.equal(theirs.status, 404, 'another user cannot download it');

  const again = new FormData(); again.append('resume', new Blob([docx], { type: 'application/octet-stream' }), 'copy.docx');
  assert.equal((await api('POST', '/resume/upload', again)).status, 409, 'identical file is detected');

  const an = await api('POST', `/resume/${id}/analyze`, {});
  assert.equal(an.status, 200);
  assert.ok(an.data.result.extracted.technicalSkills.includes('Rust'), 'analysis uses the DOCX text');
  assert.ok(Array.isArray(an.data.result.extracted.internships));

  assert.equal((await api('DELETE', `/resume/${id}`)).status, 200);
  assert.ok(!fs.existsSync(path.join(UPLOAD_DIR, row.storage_key)), 'deleting a version removes its stored file');
});

test('interview: resume-based questions by default, rule-based follow-ups inserted (max 2, no chains)', async () => {
  const mixed = await api('POST', '/interview/start', { targetRole: 'Backend Developer', category: 'mixed', durationMin: 15 });
  assert.equal(mixed.status, 201);
  assert.equal(mixed.data.resumeUsed, true, 'mixed interviews include questions from the uploaded resume');

  const iv = await api('POST', '/interview/start', { targetRole: 'Backend Developer', category: 'resume', durationMin: 9 });
  assert.equal(iv.status, 201);
  const id = iv.data.id; const total0 = iv.data.total;
  assert.ok(['project', 'resume'].includes(iv.data.current.type));
  // a short, vague answer misses the reference key points -> a follow-up is asked next
  const a1 = await api('POST', `/interview/${id}/answer`, { idx: 0, answer: 'It was a good project and I liked working on it a lot overall.' });
  assert.equal(a1.status, 200);
  assert.equal(a1.data.next.type, 'follow_up');
  assert.equal(a1.data.next.idx, 1);
  assert.equal(a1.data.state.total, total0 + 1);
  // answering the follow-up never produces a follow-up of a follow-up
  const a2 = await api('POST', `/interview/${id}/answer`, { idx: 1, answer: 'It was a good project and I liked working on it a lot overall.' });
  assert.notEqual(a2.data.next?.type, 'follow_up');
  // idx stays contiguous after the shift
  const idxs = (await all('SELECT idx FROM interview_turns WHERE interview_id = ? ORDER BY idx', [id])).map((x) => x.idx);
  assert.deepEqual(idxs, idxs.map((_, i) => i));
  // at most two follow-ups per interview
  let s = a2.data.state;
  while (s.current) s = (await api('POST', `/interview/${id}/answer`, { idx: s.current.idx, answer: 'It was a good project and I liked working on it a lot overall.' })).data.state;
  assert.ok(s.answered.filter((t) => t.type === 'follow_up').length <= 2);
  const fin = await api('POST', `/interview/${id}/finish`);
  assert.equal(fin.data.status, 'completed');
});

test('planner: create from data, complete task, adapt keeps history', async () => {
  const p = await api('POST', '/planner', { goal: 'Campus placements', targetRole: 'Software Engineer', weeks: 2, minutesPerDay: 120 });
  assert.equal(p.status, 201);
  const ov = p.data.overview;
  assert.ok(ov.tasks.length >= 14 * 2);
  assert.ok(ov.plan.basis.weakTopics.length > 0);
  const t = ov.today[0];
  const done = await api('PATCH', `/planner/tasks/${t.id}`, { status: 'done' });
  assert.equal(done.data.overview.progress.done >= 1, true);
  const future = ov.tasks.find((x) => x.date > ov.today[0].date);
  assert.equal((await api('PATCH', `/planner/tasks/${future.id}`, { status: 'done' })).status, 400);
  const ad = await api('POST', '/planner/adapt');
  assert.equal(ad.status, 200);
  assert.ok(ad.data.overview.tasks.some((x) => x.id === t.id && x.status === 'done'));
});

test('tutor without LLM returns retrieval results, not canned text; history saved', async () => {
  const m = await api('POST', '/tutor/message', { message: 'How do I calculate profit percentage when marked price and discount are given?' });
  assert.equal(m.data.source, 'retrieval');
  assert.ok(m.data.references.length > 0);
  const sess = await api('GET', `/tutor/sessions/${m.data.sessionId}`);
  assert.equal(sess.data.messages.length, 2);
});

test('dashboard, analytics, reports, career, skill gap, gamification, leaderboard', async () => {
  const d = await api('GET', '/dashboard');
  const perf = d.data.performance;
  assert.equal(typeof perf.categories.aptitude.score, 'number');
  assert.equal(perf.categories.technical.score, 50); // (100 + 0) / 2
  assert.equal(typeof perf.overall.overall, 'number');
  assert.ok(perf.resumeScore.score > 0);
  assert.ok(d.data.gamification.xp > 0);
  assert.ok(d.data.gamification.badges.some((b) => b.key === 'first_assessment'));
  const a = await api('GET', '/analytics');
  assert.ok(a.data.topics.length > 0);
  assert.equal(a.data.answers.correct >= 9, true);
  const html = await api('GET', '/analytics/report?period=weekly', undefined, token, true);
  assert.match(await html.text(), /PrepAI Preparation Report/);
  const csv = await api('GET', '/analytics/report?format=csv', undefined, token, true);
  assert.match(await csv.text(), /^kind,category/);
  const c = await api('GET', '/career');
  assert.equal(c.data.recommendations.length, 5);
  assert.ok(c.data.target.role === 'Software Engineer');
  const g = await api('GET', '/skill-gap?role=Backend Developer');
  assert.equal(g.data.role, 'Backend Developer');
  assert.ok(Array.isArray(g.data.plan));
  const lb = await api('GET', '/leaderboard');
  assert.equal(lb.data.leaders[0].isMe, true);
  const n = await api('GET', '/notifications');
  assert.ok(n.data.notifications.length > 0);
});

test('admin: authorization, stats, question CRUD, CSV import, scoring weights', async () => {
  assert.equal((await api('GET', '/admin/stats')).status, 403);
  const st = await api('GET', '/admin/stats', undefined, adminToken);
  assert.equal(st.data.students, 3); // main user, the password-reset user and the resume-ownership user
  const q = { category: 'aptitude', section: 'Quantitative Aptitude', topic: 'Percentages', difficulty: 'easy', question: 'What is 10% of 200?', options: ['10', '20', '30', '40'], correct_index: 1, explanation: '0.1 × 200 = 20', company: 'TCS', year: 2023, is_previous_year: true };
  const c = await api('POST', '/admin/questions', q, adminToken);
  assert.equal(c.status, 201);
  assert.equal((await api('POST', '/admin/questions', { ...q, correct_index: 7 }, adminToken)).status, 400);
  const csv = 'category,section,topic,difficulty,question,option_a,option_b,option_c,option_d,correct,explanation,company,year,is_previous_year\naptitude,Logical Reasoning,Number Series,easy,"Next: 1, 2, 4, 8, ?",12,14,16,18,C,Doubling,Infosys,2022,yes\naptitude,bad\n';
  const imp = await api('POST', '/admin/questions/import', { format: 'csv', data: csv }, adminToken);
  assert.equal(imp.data.imported, 1);
  assert.equal(imp.data.errors.length, 1);
  const cat = await api('GET', '/assessments/catalog');
  assert.equal(cat.data.previousYearCount, 2);
  const del = await api('DELETE', `/admin/questions/${c.data.id}`, undefined, adminToken);
  assert.equal(del.data.deleted, true);
  const used = (await get('SELECT question_id FROM assessment_answers LIMIT 1')).question_id;
  assert.equal((await api('DELETE', `/admin/questions/${used}`, undefined, adminToken)).data.deactivated, true);
  assert.equal((await api('PUT', '/admin/settings/scoring', { weights: { aptitude: 50, technical: 50, coding: 0, interview: 10 }, categoryWindow: 5 }, adminToken)).status, 400);
  assert.equal((await api('PUT', '/admin/settings/scoring', { weights: { aptitude: 40, technical: 30, coding: 20, interview: 10 }, categoryWindow: 5 }, adminToken)).status, 200);
  const stu = await api('GET', '/admin/students?search=other', undefined, adminToken);
  const oid = stu.data.students[0].id;
  await api('PATCH', `/admin/students/${oid}`, { is_active: false }, adminToken);
  assert.equal((await api('GET', '/auth/me', undefined, otherToken)).status, 401);
});

test('data persists in PostgreSQL across reconnects; migrations are idempotent; transactions roll back', async () => {
  await run("INSERT INTO settings (key, value) VALUES ('probe', '\"ok\"')");
  const users = (await get('SELECT COUNT(*) AS c FROM users')).c;
  await openDatabase({ schema: TEST_SCHEMA }); // new pool; migrations already applied → no-op
  assert.equal(json.parse((await get("SELECT value FROM settings WHERE key = 'probe'")).value), 'ok');
  assert.equal((await get('SELECT COUNT(*) AS c FROM users')).c, users);
  assert.equal((await get('SELECT MAX(version) AS v FROM schema_migrations')).v >= 1, true);
  await assert.rejects(transaction(async () => {
    await run("INSERT INTO settings (key, value) VALUES ('rolled_back', '1')");
    throw new Error('abort');
  }));
  assert.equal(await get("SELECT value FROM settings WHERE key = 'rolled_back'"), null);
  // placeholders inside string literals are left alone; named params reuse one slot
  assert.equal((await get("SELECT 'a?b@c' AS s, ? AS n", [7])).s, 'a?b@c');
  assert.equal((await get('SELECT @x::int + @x::int AS n', { x: 2 })).n, 4);
});

test('tutor resume mode: needs a resume, template fallback without LLM, grounded LLM questions, resume context in chat', async () => {
  const reg = await api('POST', '/auth/register', { name: 'Tutor Resume User', email: `tutor-resume-${randomBytes(3).toString('hex')}@prepai.test`, password: 'Passw0rd!x' }, null);
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const t = reg.data.token;
  const none = await api('POST', '/tutor/message', { message: 'Ask me about my projects', mode: 'resume' }, t);
  assert.equal(none.data.source, 'notice');
  assert.match(none.data.reply, /Resume Analyzer/);
  assert.equal((await api('GET', '/tutor/status', undefined, t)).data.resume, null);

  const text = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sample-resume.txt'), 'utf8');
  const fd = new FormData(); fd.append('resume', new Blob([await makeDocx(text)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'Sample.docx');
  assert.equal((await api('POST', '/resume/upload', fd, t)).status, 201);
  assert.equal((await api('GET', '/tutor/status', undefined, t)).data.resume.version, 1);

  // no LLM: honest template questions filled from the resume
  const tpl = await api('POST', '/tutor/message', { message: 'Give me interview questions on my resume', mode: 'resume' }, t);
  assert.equal(tpl.data.source, 'template');
  assert.match(tpl.data.reply, /Campus Food Ordering App/);
  assert.match(tpl.data.reply, /not AI-generated/);

  // fake OpenAI-compatible LLM: returns one grounded and one invented question
  const calls = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => {
      const body = JSON.parse(b); calls.push(body);
      const content = /Output JSON only/.test(body.messages[0].content)
        ? JSON.stringify({ questions: [
          { question: 'How did you design the REST APIs and the MongoDB schema in the Campus Food Ordering App?', category: 'architecture', based_on: 'Campus Food Ordering App', difficulty: 'medium' },
          { question: 'Explain how you used Kubernetes autoscaling during your Netflix internship.', category: 'internship', based_on: 'Netflix internship', difficulty: 'hard' },
        ] })
        : 'Since you used MongoDB in your Campus Food Ordering App, think of one order as one document.';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  process.env.TUTOR_LLM_BASE_URL = `http://127.0.0.1:${srv.address().port}/v1`;
  process.env.TUTOR_LLM_MODEL = 'fake-model';
  try {
    const gen = await api('POST', '/tutor/message', { sessionId: tpl.data.sessionId, message: 'More questions please', mode: 'resume' }, t);
    assert.equal(gen.data.source, 'llm');
    assert.match(gen.data.reply, /Campus Food Ordering App/);
    assert.match(gen.data.reply, /Based on: Campus Food Ordering App/);
    assert.doesNotMatch(gen.data.reply, /Kubernetes|Netflix/, 'question about something not in the resume is discarded');
    const prompt = calls.at(-1).messages.map((m) => m.content).join('\n');
    assert.match(prompt, /Crop Disease Classifier/);
    assert.match(prompt, /Internship: Software Development Intern/);
    assert.doesNotMatch(prompt, /ananya\.rao@example\.com|90000 00000|github\.com/, 'contact details are not sent to the LLM');
    assert.match(prompt, /Do not repeat[\s\S]*Walk me through your project/, 'questions already asked are passed as ones to avoid');

    // an answer that mentions "question" is a chat turn (feedback), not a request for a new set
    const ans = await api('POST', '/tutor/message', { sessionId: tpl.data.sessionId, message: 'For the REST API question: I used Express routers and one orders collection.', mode: 'resume' }, t);
    assert.equal(ans.data.source, 'llm');
    assert.doesNotMatch(ans.data.reply, /Interview questions from your resume/);
    assert.match(calls.at(-1).messages[0].content, /Answer outline[\s\S]*placeholder/);

    const ex = await api('POST', '/tutor/message', { message: 'Explain MongoDB documents', mode: 'explain' }, t);
    assert.equal(ex.data.source, 'llm');
    assert.equal(ex.data.resumeUsed, true);
    const sys = calls.at(-1).messages[0].content;
    assert.match(sys, /Campus Food Ordering App/);
    assert.doesNotMatch(sys, /example\.com/);
  } finally {
    delete process.env.TUTOR_LLM_BASE_URL; delete process.env.TUTOR_LLM_MODEL;
    srv.close();
  }
});

test('admin can hide a student from the leaderboard and restore them; data is untouched; students cannot', async () => {
  const me = (await api('GET', '/auth/me')).data.user;
  const before = await get('SELECT is_active, xp, password_hash FROM users WHERE id = ?', [me.id]);
  const tests = (await get('SELECT COUNT(*) AS c FROM assessments WHERE user_id = ?', [me.id])).c;
  // a fresh student account views the leaderboard (otherToken's account was deactivated by the admin test)
  const viewer = (await api('POST', '/auth/register', { name: 'Leaderboard Viewer', email: `viewer-${randomBytes(3).toString('hex')}@prepai.test`, password: 'Passw0rd!x' }, null)).data.token;
  const onBoard = async (tok) => { const r = await api('GET', '/leaderboard', undefined, tok); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.leaders.some((x) => x.id === me.id); };
  assert.ok(await onBoard(viewer), 'visible before hiding');

  assert.equal((await api('PATCH', `/admin/students/${me.id}`, { hidden: true })).status, 403, 'students cannot use admin controls');
  assert.equal((await api('PATCH', `/admin/students/${me.id}`, { hidden: true }, viewer)).status, 403);
  assert.ok(await onBoard(viewer), 'a refused request changes nothing');

  assert.equal((await api('PATCH', `/admin/students/${me.id}`, { hidden: true }, adminToken)).status, 200);
  assert.equal((await api('GET', '/admin/students', undefined, adminToken)).data.students.find((s) => s.id === me.id).hidden, true, 'admin still sees and manages hidden students');
  assert.ok(!await onBoard(viewer), 'hidden from other students');
  assert.ok(!await onBoard(token), 'hidden from the listing for the student too');
  assert.equal((await api('GET', '/leaderboard?period=weekly', undefined, viewer)).data.leaders.some((x) => x.id === me.id), false);

  // nothing about the account or its records changed, and the student can still use the app
  assert.deepEqual(await get('SELECT is_active, xp, password_hash FROM users WHERE id = ?', [me.id]), before);
  assert.equal((await get('SELECT COUNT(*) AS c FROM assessments WHERE user_id = ?', [me.id])).c, tests);
  assert.equal((await api('GET', '/auth/me')).status, 200);

  assert.equal((await api('PATCH', `/admin/students/${me.id}`, { hidden: false }, adminToken)).status, 200);
  assert.ok(await onBoard(viewer), 'visible again after restoring');
  assert.equal((await api('GET', '/admin/students', undefined, adminToken)).data.students.find((s) => s.id === me.id).hidden, false);
});
