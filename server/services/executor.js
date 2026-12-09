// Code execution for the coding-practice module.
//
// EXECUTOR=judge0  -> sends code to a Judge0 instance (self-hosted via Docker or RapidAPI). Recommended for production.
// EXECUTOR=docker  -> runs each submission in its own throw-away Docker container (see runDocker): no network,
//                     memory/CPU/pids limits, read-only root filesystem, all capabilities dropped, non-root user,
//                     NO host directory mounted (code is streamed in over stdin into a tmpfs), container removed
//                     afterwards. Code never runs on the host or in the API server process.
// EXECUTOR=local   -> DEVELOPMENT ONLY. Runs in a separate child process in a temp folder with a time limit,
//                     output cap and a stripped environment. This is NOT a security sandbox; it is refused when
//                     NODE_ENV=production unless ALLOW_LOCAL_EXECUTOR=true.
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const LANGUAGES = {
  python: { label: 'Python 3', file: 'main.py', judge0: 71, image: 'python:3.12-slim', run: ['python3', 'main.py'], winRun: ['python', 'main.py'] },
  javascript: { label: 'JavaScript (Node.js)', file: 'main.js', judge0: 63, image: 'node:22-slim', run: ['node', '--max-old-space-size={MEM}', 'main.js'] },
  java: { label: 'Java', file: 'Main.java', judge0: 62, image: 'eclipse-temurin:21-jdk', compile: ['javac', 'Main.java'], run: ['java', '-Xmx{MEM}m', '-cp', '.', 'Main'] },
  c: { label: 'C (GCC)', file: 'main.c', judge0: 50, image: 'gcc:latest', imageEnv: 'DOCKER_GCC_IMAGE', compile: ['gcc', '-O2', '-o', 'main', 'main.c', '-lm'], run: ['./main'], winRun: ['main.exe'] },
  cpp: { label: 'C++ (G++)', file: 'main.cpp', judge0: 54, image: 'gcc:latest', imageEnv: 'DOCKER_GCC_IMAGE', compile: ['g++', '-O2', '-std=c++17', '-o', 'main', 'main.cpp'], run: ['./main'], winRun: ['main.exe'] },
};
for (const L of Object.values(LANGUAGES)) L.imageEnv = L.imageEnv || `DOCKER_${L.file.split('.').pop().toUpperCase()}_IMAGE`;
const imageFor = (lang) => process.env[LANGUAGES[lang].imageEnv] || LANGUAGES[lang].image;

const MAX_OUTPUT = 64 * 1024;
const MAX_CODE = 64 * 1024;

export function executorMode() {
  return (process.env.EXECUTOR || 'local').toLowerCase();
}

export function executorInfo() {
  const mode = executorMode();
  const info = { mode, secure: mode !== 'local' };
  if (mode === 'local') {
    info.available = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, localToolAvailable(l)]));
    info.warning = 'Local development runner: code runs in a separate process with time and output limits but is NOT fully sandboxed. Use EXECUTOR=docker or EXECUTOR=judge0 for deployment.';
  } else if (mode === 'docker') {
    info.dockerRunning = dockerRunning();
    info.available = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, info.dockerRunning && dockerImagePresent(imageFor(l))]));
    info.images = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, imageFor(l)]));
    if (!info.dockerRunning) info.warning = 'Docker is not running on the server — start Docker Desktop to enable code execution.';
  } else {
    info.available = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, true]));
  }
  return info;
}

const toolCache = {};
function localToolAvailable(lang) {
  if (lang in toolCache) return toolCache[lang];
  const L = LANGUAGES[lang];
  const bin = (L.compile || (process.platform === 'win32' && L.winRun) || L.run)[0];
  const probe = bin.startsWith('.') || bin.endsWith('.exe') ? null : bin;
  if (!probe) return (toolCache[lang] = true);
  const r = spawnSync(probe, [probe === 'java' || probe === 'javac' ? '-version' : '--version'], { timeout: 5000, shell: false });
  return (toolCache[lang] = !r.error);
}

export function normalizeOutput(s) {
  return String(s ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');
}

/**
 * Run `code` against a list of tests [{input, output}].
 * Returns { status, compileError?, results:[{passed, status, stdout, stderr, timeMs}] }
 * status: 'accepted' | 'partial' | 'wrong_answer' | 'compile_error' | 'runtime_error' | 'time_limit' | 'memory_limit' | 'error'
 * ('error' = internal execution error: sandbox/compiler unavailable — never counted as a graded attempt)
 */
export async function runTests({ language, code, tests, timeLimitMs = 2000, memoryLimitMb = 256 }) {
  if (!LANGUAGES[language]) throw Object.assign(new Error('Unsupported language'), { status: 400 });
  if (typeof code !== 'string' || !code.trim()) throw Object.assign(new Error('Code is empty'), { status: 400 });
  if (code.length > MAX_CODE) throw Object.assign(new Error('Code exceeds 64 KB'), { status: 400 });
  const mode = executorMode();
  if (mode === 'judge0') return runJudge0({ language, code, tests, timeLimitMs, memoryLimitMb });
  if (mode === 'local' && process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_EXECUTOR !== 'true') {
    throw Object.assign(new Error('Local code execution is disabled in production. Configure EXECUTOR=docker or EXECUTOR=judge0.'), { status: 503 });
  }
  if (mode === 'docker') return runDocker({ language, code, tests, timeLimitMs, memoryLimitMb });
  return runProcess({ language, code, tests, timeLimitMs, memoryLimitMb, docker: false });
}

// ------------------------------------------------------------------ Docker sandbox
const SANDBOX_LABEL = 'prepai.sandbox=1';
const MAX_SANDBOXES = Math.max(1, Number(process.env.DOCKER_MAX_CONCURRENT || 3));
let activeSandboxes = 0;
const sandboxQueue = [];
const imageCache = new Map();

function dockerRunning() {
  const r = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 8000, windowsHide: true });
  return !r.error && r.status === 0;
}
function dockerImagePresent(image) {
  const hit = imageCache.get(image);
  if (hit && hit.ok) return true; // only cache positives, so a freshly pulled image is picked up
  const r = spawnSync('docker', ['image', 'inspect', '--format', '{{.Id}}', image], { timeout: 8000, windowsHide: true });
  const ok = !r.error && r.status === 0;
  imageCache.set(image, { ok });
  return ok;
}

/** Remove sandbox containers left behind by a crash or forced restart (called at server start). */
export function cleanupStaleSandboxes() {
  if (executorMode() !== 'docker') return 0;
  const r = spawnSync('docker', ['ps', '-aq', '--filter', `label=${SANDBOX_LABEL}`], { timeout: 10000, windowsHide: true, encoding: 'utf8' });
  const ids = r.status === 0 ? r.stdout.split(/\s+/).filter(Boolean) : [];
  if (ids.length) spawnSync('docker', ['rm', '-f', ...ids], { timeout: 30000, windowsHide: true });
  return ids.length;
}

async function acquireSandbox() {
  if (activeSandboxes < MAX_SANDBOXES) { activeSandboxes++; return; }
  await new Promise((resolve) => sandboxQueue.push(resolve));
  activeSandboxes++;
}
function releaseSandbox() {
  activeSandboxes--;
  const next = sandboxQueue.shift();
  if (next) next();
}

const SIGNALS = { 134: 'SIGABRT (aborted — e.g. failed assertion or uncaught C++ exception)', 136: 'SIGFPE (arithmetic error — e.g. division by zero)', 139: 'SIGSEGV (segmentation fault — invalid memory access, e.g. out-of-bounds index or null pointer)', 135: 'SIGBUS (bus error)' };
const MARK = '__PREPAI_MS__=';
const oomKills = (events) => Number((/oom_kill\s+(\d+)/.exec(events || '') || [])[1] || 0);

/**
 * One container per submission: started idle with every restriction applied, code streamed in over stdin,
 * compiled once, then each test run via `docker exec` under coreutils `timeout -s KILL`. The container (and
 * everything in its tmpfs) is force-removed in `finally`. Nothing from the host is mounted and no host
 * environment variables are passed in.
 */
async function runDocker({ language, code, tests, timeLimitMs, memoryLimitMb }) {
  const L = LANGUAGES[language];
  const image = imageFor(language);
  if (!dockerRunning()) return { status: 'error', compileError: 'Docker is not running on the server. Start Docker Desktop and try again.', results: [] };
  if (!dockerImagePresent(image)) return { status: 'error', compileError: `The Docker image "${image}" needed for ${L.label} is not installed on the server. An administrator can install it with: docker pull ${image}`, results: [] };

  await acquireSandbox();
  const name = `prepai-sbx-${randomUUID().slice(0, 12)}`;
  // Compilers (esp. g++ with <bits/stdc++.h>) need more headroom than the program's own limit; Java's JVM too.
  const containerMem = Math.max(memoryLimitMb, 512) + (language === 'java' ? 256 : 0);
  const sub = (arr) => arr.map((a) => a.replace('{MEM}', String(memoryLimitMb)));
  const dx = (args, opts = {}) => exec('docker', args, { timeoutMs: 30000, ...opts });
  try {
    const start = await dx(['run', '-d', '--name', name, '--label', SANDBOX_LABEL,
      '--network', 'none', '--memory', `${containerMem}m`, '--memory-swap', `${containerMem}m`, '--cpus', '1', '--pids-limit', '64',
      '--read-only', '--tmpfs', '/sandbox:rw,exec,nosuid,nodev,size=64m,mode=1777', '--tmpfs', '/tmp:rw,nosuid,nodev,noexec,size=16m,mode=1777',
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '65534:65534', '--ulimit', 'nofile=64:64', '--ulimit', 'fsize=33554432',
      '--workdir', '/sandbox', '--env', 'HOME=/sandbox', '--entrypoint', 'sleep', image, '300']);
    if (start.code !== 0) return { status: 'error', compileError: `Could not start the execution sandbox: ${start.stderr.trim().slice(0, 300)}`, results: [] };

    const put = await dx(['exec', '-i', name, 'sh', '-c', `cat > /sandbox/${L.file}`], { input: code });
    if (put.code !== 0) return { status: 'error', compileError: `Could not copy code into the sandbox: ${put.stderr.trim().slice(0, 300)}`, results: [] };

    if (L.compile) {
      const c = await dx(['exec', name, 'timeout', '-s', 'KILL', '30', ...sub(L.compile)], { timeoutMs: 45000 });
      if (c.code === 124 || c.timedOut || (c.code === 137 && c.timeMs >= 29000)) return summarize([], 'Compilation timed out (30 s limit).');
      if (c.code !== 0) return summarize([], (c.stderr || c.stdout || `Compilation failed (exit code ${c.code})`).slice(0, 4000));
    }

    // The program's memory limit: Java via -Xmx; native/interpreted programs via RLIMIT_AS on top of the cgroup cap.
    // (the JVM and V8 reserve large virtual address ranges up front, so they rely on their own heap flags + the cgroup)
    const asLimitKb = language === 'java' || language === 'javascript' ? 'unlimited' : String((memoryLimitMb + 64) * 1024);
    const limitSec = (timeLimitMs / 1000).toFixed(2);
    const runLine = sub(L.run).map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
    const script = `ulimit -v ${asLimitKb}; s=$(date +%s%N); timeout -s KILL ${limitSec} ${runLine}; rc=$?; e=$(date +%s%N); echo "${MARK}$(( (e - s) / 1000000 ))" >&2; exit $rc`;

    const results = [];
    for (const t of tests) {
      const before = (await dx(['exec', name, 'cat', '/sys/fs/cgroup/memory.events'])).stdout;
      const r = await dx(['exec', '-i', name, 'sh', '-c', script], { input: t.input ?? '', timeoutMs: timeLimitMs + 10000 });
      let stderr = r.stderr;
      let timeMs = r.timeMs;
      const m = stderr.lastIndexOf(MARK);
      if (m >= 0) { timeMs = Number(stderr.slice(m + MARK.length).trim()) || timeMs; stderr = stderr.slice(0, m).replace(/\n$/, ''); }
      // drop sandbox plumbing noise ("timeout: the monitored command dumped core", "sh: 1: Aborted") — keep the program's own stderr
      stderr = stderr.split('\n').filter((l) => !/^timeout: /.test(l) && !/^(\/bin\/)?sh: (line )?\d+: /.test(l) && !/^(Killed|Aborted|Segmentation fault|Floating point exception)( \(core dumped\))?$/.test(l.trim())).join('\n').trim();

      let status, passed = false;
      if (r.truncated) { status = 'runtime_error'; stderr = `Output limit exceeded (more than ${MAX_OUTPUT / 1024} KB written to stdout).\n${stderr}`; }
      else if (r.code === 124 || r.timedOut) status = 'time_limit';
      else if (r.code === 137) {
        // `timeout -s KILL` exits 137 (not 124) when it fires, so distinguish via the cgroup OOM counter and elapsed time.
        const after = (await dx(['exec', name, 'cat', '/sys/fs/cgroup/memory.events'])).stdout;
        if (oomKills(after) > oomKills(before)) status = 'memory_limit';
        else if (timeMs >= timeLimitMs * 0.95) { status = 'time_limit'; stderr = stderr.replace(/^Killed\s*$/m, '').trim(); }
        else status = 'runtime_error';
        if (status === 'runtime_error') stderr = `${stderr}\nProcess was killed (SIGKILL).`.trim();
      } else if (r.code !== 0) {
        if (/std::bad_alloc|MemoryError|OutOfMemoryError|Cannot allocate memory|heap out of memory/i.test(stderr)) status = 'memory_limit';
        else { status = 'runtime_error'; if (SIGNALS[r.code]) stderr = `${stderr}\nTerminated by ${SIGNALS[r.code]}.`.trim(); else if (!stderr.trim()) stderr = `Program exited with non-zero exit code ${r.code}.`; }
      } else if (normalizeOutput(r.stdout) === normalizeOutput(t.output)) { status = 'passed'; passed = true; }
      else status = 'wrong_answer';
      if (status === 'memory_limit') stderr = `${stderr}\nMemory limit exceeded (${memoryLimitMb} MB).`.trim();
      results.push({ passed, status, stdout: r.stdout.slice(0, 2000), stderr: stderr.slice(0, 2000), timeMs });
    }
    return summarize(results);
  } finally {
    await exec('docker', ['rm', '-f', name], { timeoutMs: 30000 });
    releaseSandbox();
  }
}

function summarize(results, compileError) {
  if (compileError) return { status: 'compile_error', compileError, results: [] };
  const passed = results.filter((r) => r.passed).length;
  let status;
  if (passed === results.length) status = 'accepted';
  else if (results.some((r) => r.status === 'time_limit')) status = passed ? 'partial' : 'time_limit';
  else if (results.some((r) => r.status === 'memory_limit')) status = passed ? 'partial' : 'memory_limit';
  else if (results.some((r) => r.status === 'runtime_error')) status = passed ? 'partial' : 'runtime_error';
  else status = passed ? 'partial' : 'wrong_answer';
  return { status, results };
}

function exec(cmd, args, { cwd, input, timeoutMs, env }) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '', stderr = '', killed = false, truncated = false;
    let child;
    try {
      child = spawn(cmd, args, { cwd, env, shell: false, windowsHide: true });
    } catch (e) {
      return resolve({ code: -1, stdout: '', stderr: String(e.message), timedOut: false, timeMs: 0, spawnError: true });
    }
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', (d) => { if (stdout.length < MAX_OUTPUT) stdout += d; else { truncated = true; child.kill('SIGKILL'); } });
    child.stderr.on('data', (d) => { if (stderr.length < MAX_OUTPUT) stderr += d; });
    child.on('error', (e) => { stderr += e.message; });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut: killed && !truncated, truncated, timeMs: Date.now() - started });
    });
    if (input !== undefined) { child.stdin.on('error', () => {}); child.stdin.end(input); }
  });
}

async function runProcess({ language, code, tests, timeLimitMs, memoryLimitMb, docker }) {
  const L = LANGUAGES[language];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prepai-run-'));
  try {
    fs.writeFileSync(path.join(dir, L.file), code);
    // containers run as an unprivileged user (nobody); let it compile into the throw-away folder
    if (docker && process.platform !== 'win32') { fs.chmodSync(dir, 0o777); fs.chmodSync(path.join(dir, L.file), 0o644); }
    const safeEnv = { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: dir, TMP: dir, HOME: dir, LANG: 'C.UTF-8' };
    const sub = (arr) => arr.map((a) => a.replace('{MEM}', String(memoryLimitMb)));
    const wrap = (arr, { compile = false } = {}) => {
      if (docker) {
        return ['docker', ['run', '--rm', '-i', '--network', 'none', '--memory', `${memoryLimitMb}m`, '--memory-swap', `${memoryLimitMb}m`,
          '--cpus', '1', '--pids-limit', '64', '--read-only', '--tmpfs', '/tmp:rw,size=64m', '--security-opt', 'no-new-privileges',
          '--user', '65534:65534', '-v', `${dir}:/code:${compile ? 'rw' : 'ro'}`, '-w', '/code', L.image, ...arr]];
      }
      return [arr[0], arr.slice(1)];
    };
    let runCmd = L.run;
    if (!docker && process.platform === 'win32' && L.winRun) runCmd = L.winRun;
    if (!docker && process.platform === 'win32' && (language === 'c' || language === 'cpp')) runCmd = [path.join(dir, 'main.exe')];
    if (!docker && language === 'python' && process.platform !== 'win32') runCmd = ['python3', 'main.py'];

    if (L.compile) {
      const [c, a] = wrap(sub(L.compile), { compile: true });
      const r = await exec(c, a, { cwd: dir, timeoutMs: 20000, env: safeEnv });
      if (r.spawnError || (r.code !== 0 && /ENOENT|not recognized|not found/i.test(r.stderr) && !r.stdout)) {
        return { status: 'error', compileError: `Compiler for ${L.label} is not available on the server (${r.stderr.slice(0, 120)})`, results: [] };
      }
      if (r.code !== 0 || r.timedOut) return summarize([], (r.stderr || r.stdout || 'Compilation failed').slice(0, 4000));
    }
    const results = [];
    for (const t of tests) {
      const [c, a] = wrap(sub(runCmd));
      // docker start-up adds latency, so allow extra wall time but keep the reported limit
      const r = await exec(c, a, { cwd: dir, input: t.input, timeoutMs: timeLimitMs + (docker ? 3000 : 0), env: safeEnv });
      if (r.spawnError) return { status: 'error', compileError: `Runtime for ${L.label} is not available on the server.`, results: [] };
      let status, passed = false;
      if (r.timedOut) status = 'time_limit';
      else if (r.code !== 0) status = /OutOfMemory|MemoryError|Killed|ENOMEM/i.test(r.stderr) || r.code === 137 ? 'memory_limit' : 'runtime_error';
      else if (normalizeOutput(r.stdout) === normalizeOutput(t.output)) { status = 'passed'; passed = true; }
      else status = 'wrong_answer';
      if (status === 'memory_limit') status = 'runtime_error';
      results.push({ passed, status, stdout: r.stdout.slice(0, 2000), stderr: r.stderr.slice(0, 2000), timeMs: r.timeMs });
    }
    return summarize(results);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function runJudge0({ language, code, tests, timeLimitMs, memoryLimitMb }) {
  const base = (process.env.JUDGE0_URL || '').replace(/\/+$/, '');
  if (!base) throw Object.assign(new Error('JUDGE0_URL is not configured'), { status: 503 });
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.JUDGE0_KEY) { headers['X-RapidAPI-Key'] = process.env.JUDGE0_KEY; headers['X-RapidAPI-Host'] = new URL(base).host; }
  if (process.env.JUDGE0_AUTH_TOKEN) headers['X-Auth-Token'] = process.env.JUDGE0_AUTH_TOKEN;
  const b64 = (s) => Buffer.from(String(s ?? ''), 'utf8').toString('base64');
  const unb64 = (s) => (s ? Buffer.from(s, 'base64').toString('utf8') : '');
  const results = [];
  for (const t of tests) {
    const res = await fetch(`${base}/submissions?base64_encoded=true&wait=true`, {
      method: 'POST', headers,
      body: JSON.stringify({ language_id: LANGUAGES[language].judge0, source_code: b64(code), stdin: b64(t.input), expected_output: b64(t.output), cpu_time_limit: timeLimitMs / 1000, memory_limit: memoryLimitMb * 1024 }),
    });
    if (!res.ok) throw Object.assign(new Error(`Judge0 returned ${res.status}`), { status: 502 });
    const d = await res.json();
    const id = d.status?.id;
    if (id === 6) return summarize([], unb64(d.compile_output).slice(0, 4000) || 'Compilation failed');
    const status = id === 3 ? 'passed' : id === 4 ? 'wrong_answer' : id === 5 ? 'time_limit' : 'runtime_error';
    results.push({ passed: id === 3, status, stdout: unb64(d.stdout).slice(0, 2000), stderr: (unb64(d.stderr) || d.message || '').slice(0, 2000), timeMs: Math.round(Number(d.time || 0) * 1000) });
  }
  return summarize(results);
}

/**
 * Heuristic complexity estimate from source code (loop nesting, sorting, recursion). Clearly labelled as an
 * estimate in the UI — it is a static-analysis heuristic, not a proof.
 */
export function estimateComplexity(code, language) {
  const src = String(code).replace(/\/\/.*$|#.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = src.split('\n');
  let maxDepth = 0;
  if (language === 'python') {
    const stack = [];
    for (const raw of lines) {
      if (!raw.trim()) continue;
      const indent = raw.match(/^\s*/)[0].replace(/\t/g, '    ').length;
      while (stack.length && stack[stack.length - 1] >= indent) stack.pop();
      if (/^\s*(for|while)\b/.test(raw)) { stack.push(indent); maxDepth = Math.max(maxDepth, stack.length); }
    }
  } else {
    let depth = 0; const loopDepths = [];
    const tokens = src.match(/\b(for|while)\b|[{}]/g) || [];
    let pendingLoop = false; let braceDepth = 0;
    for (const tk of tokens) {
      if (tk === 'for' || tk === 'while') pendingLoop = true;
      else if (tk === '{') { braceDepth++; if (pendingLoop) { loopDepths.push(braceDepth); depth++; maxDepth = Math.max(maxDepth, depth); pendingLoop = false; } }
      else if (tk === '}') { if (loopDepths.length && loopDepths[loopDepths.length - 1] === braceDepth) { loopDepths.pop(); depth--; } braceDepth--; }
    }
    if (pendingLoop) maxDepth = Math.max(maxDepth, depth + 1);
  }
  const sorts = /\b(sort|sorted|Arrays\.sort|Collections\.sort|qsort)\s*\(/.test(src);
  const fnNames = [...src.matchAll(/\b(?:def|function)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
  const recursive = fnNames.some((n) => (src.match(new RegExp(`\\b${n}\\s*\\(`, 'g')) || []).length > 1);
  let time = maxDepth === 0 ? 'O(1) or O(n) via built-ins' : maxDepth === 1 ? 'O(n)' : `O(n^${maxDepth})`;
  if (sorts && maxDepth <= 1) time = 'O(n log n)';
  return { estimatedTime: time, loopNesting: maxDepth, usesSorting: sorts, usesRecursion: recursive };
}
