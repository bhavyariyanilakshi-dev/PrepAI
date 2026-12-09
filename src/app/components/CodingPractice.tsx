import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Play, Send, Loader2, CheckCircle2, XCircle, Clock, AlertTriangle, Lock, Code2, ShieldAlert } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Pct, ClassBadge, Badge, useApi, btnPrimary, btnGhost, selectCls, input, fmtDate, BadgeToasts, TabBar } from './kit';
import { api } from '../lib/api';

const diffColor: Record<string, string> = { easy: 'text-emerald-300 border-emerald-500/30', medium: 'text-yellow-300 border-yellow-500/30', hard: 'text-red-300 border-red-500/30' };
const statusLabel: Record<string, string> = { accepted: 'Accepted', partial: 'Partially correct', wrong_answer: 'Wrong answer', compile_error: 'Compilation error', runtime_error: 'Runtime error', time_limit: 'Time limit exceeded', memory_limit: 'Memory limit exceeded', error: 'Internal execution error',passed: 'Passed', custom: 'Ran with custom input' };

export function CodingPractice() {
  const [params] = useSearchParams();
  const [topic, setTopic] = useState(params.get('topic') || '');
  const [difficulty, setDifficulty] = useState('');
  const [progress, setProgress] = useState('');
  const [query, setQuery] = useState('');
  const { data, loading, error } = useApi<any>('/coding/problems');
  const topics = useMemo(() => ([...new Set((data?.problems || []).map((p: any) => p.topic))] as string[]).sort(), [data]);
  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;
  const q = query.trim().toLowerCase();
  const list = data.problems.filter((p: any) => (!topic || p.topic === topic) && (!difficulty || p.difficulty === difficulty)
    && (!progress || (progress === 'todo' ? p.status !== 'solved' : p.status === progress))
    && (!q || p.title.toLowerCase().includes(q) || p.topic.toLowerCase().includes(q)));
  return (
    <Shell>
      <PageHeader title="Coding Practice" subtitle="Solve DSA problems in Python, Java, C, C++ or JavaScript — graded on sample and hidden test cases" />
      <div className="grid md:grid-cols-4 gap-6 mb-8">
        <Card><div className="text-sm text-gray-400">Coding score</div><div className="text-3xl font-bold"><Pct value={data.stats.score} /></div><div className="text-xs text-gray-500">Average of best % on attempted problems</div></Card>
        <Card><div className="text-sm text-gray-400">Solved</div><div className="text-3xl font-bold">{data.stats.solved}<span className="text-lg text-gray-500">/{data.stats.total}</span></div></Card>
        <Card><div className="text-sm text-gray-400">Attempted</div><div className="text-3xl font-bold">{data.stats.attempted}</div></Card>
        <Card className="flex flex-col gap-2">
          <select className={selectCls} value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Filter by topic"><option value="">All topics</option>{topics.map((t) => <option key={t}>{t}</option>)}</select>
          <select className={selectCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Filter by difficulty"><option value="">All difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
        </Card>
      </div>
      <Card>
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <input className={`${selectCls.replace(' cursor-pointer', '')} flex-1`} placeholder="Search problems by title or topic…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search problems" />
          <select className={`${selectCls} sm:w-48`} value={progress} onChange={(e) => setProgress(e.target.value)} aria-label="Filter by progress">
            <option value="">All problems</option><option value="todo">Not solved yet</option><option value="attempted">Attempted, not solved</option><option value="solved">Solved</option>
          </select>
        </div>
        <div className="text-xs text-gray-400 mb-2">Showing {list.length} of {data.problems.length} problems</div>
        {!list.length ? <Empty title="No problems match these filters" /> : (
          <div className="divide-y divide-white/5">
            {list.map((p: any) => (
              <Link key={p.id} to={`/coding/${p.slug}`} className="flex items-center justify-between gap-4 py-4 px-2 hover:bg-white/5 rounded-lg">
                <div className="flex items-center gap-3">
                  {p.status === 'solved' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : p.status === 'attempted' ? <AlertTriangle className="w-5 h-5 text-yellow-400" /> : <Code2 className="w-5 h-5 text-gray-500" />}
                  <div><div className="font-medium">{p.title}</div><div className="text-xs text-gray-400">{p.topic}{p.attempts ? ` · ${p.attempts} submission${p.attempts > 1 ? 's' : ''}` : ''}</div></div>
                </div>
                <div className="flex items-center gap-3">{p.best !== null && <span className="text-sm text-gray-300">Best: {p.best}%</span>}<Badge className={`capitalize ${diffColor[p.difficulty]}`}>{p.difficulty}</Badge></div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </Shell>
  );
}

function Editor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const lines = value.split('\n').length;
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
      const nv = value.slice(0, s) + '    ' + value.slice(en);
      onChange(nv);
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; });
    }
  };
  return (
    <div className="flex rounded-xl border border-white/10 bg-black/40 overflow-hidden font-mono text-sm h-[420px]">
      <div ref={gutter} className="select-none text-right text-gray-600 py-3 px-2 bg-black/30 overflow-hidden" aria-hidden>
        {Array.from({ length: lines }, (_, i) => <div key={i} className="leading-6">{i + 1}</div>)}
      </div>
      <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} spellCheck={false} aria-label="Code editor"
        onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }}
        className="flex-1 bg-transparent p-3 leading-6 outline-none resize-none text-gray-100 whitespace-pre overflow-auto" />
    </div>
  );
}

export function CodingProblem() {
  const { slug } = useParams();
  const { data: p, loading, error, reload } = useApi<any>(`/coding/problems/${slug}`);
  const { data: info } = useApi<any>('/coding/info');
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('prepai_lang') || 'python'; } catch { return 'python'; } });
  const [code, setCode] = useState('');
  const [custom, setCustom] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [out, setOut] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'problem' | 'solution' | 'submissions'>('problem');
  const codeKey = `prepai_code_${slug}_${lang}`;

  // If the remembered/default language can't run on this server, switch to the first one that can.
  useEffect(() => {
    const avail = info?.executor?.available;
    if (!avail || avail[lang] !== false) return;
    const first = Object.keys(avail).find((k) => avail[k]);
    if (first) setLang(first);
  }, [info]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!p) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(codeKey); } catch { /* ignore */ }
    setCode(saved ?? p.starterCode?.[lang] ?? '');
  }, [p, lang, codeKey]);
  useEffect(() => { try { if (code) localStorage.setItem(codeKey, code); localStorage.setItem('prepai_lang', lang); } catch { /* ignore */ } }, [code, codeKey, lang]);

  const exec = async (kind: 'run' | 'submit') => {
    setBusy(kind); setErr(null); setOut(null);
    try {
      const body: any = { problemId: p.id, language: lang, code };
      if (kind === 'run' && useCustom) body.customInput = custom;
      const r = await api(`/coding/${kind}`, { body });
      setOut({ ...r, kind });
      if (kind === 'submit') reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };

  if (loading && !p) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;
  const langs = info?.languages || { python: 'Python 3', javascript: 'JavaScript (Node.js)', java: 'Java', c: 'C (GCC)', cpp: 'C++ (G++)' };
  const unavailable = info?.executor?.available && info.executor.available[lang] === false;

  return (
    <Shell>
      <BadgeToasts badges={out?.badges} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/coding" className="text-sm text-gray-400 hover:text-white">← All problems</Link><h1 className="text-3xl font-bold mt-1">{p.title}</h1></div>
        <div className="flex gap-2"><Badge className={`capitalize ${diffColor[p.difficulty]}`}>{p.difficulty}</Badge><Badge className="text-gray-300 border-white/10">{p.topic}</Badge></div>
      </div>
      {info?.executor?.mode === 'local' && <div className="mb-4 p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-100 text-xs flex gap-2"><ShieldAlert className="w-4 h-4 shrink-0" />{info.executor.warning}</div>}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="lg:max-h-[calc(100vh-180px)] overflow-y-auto">
          <TabBar<"problem" | "solution" | "submissions"> value={tab} onChange={setTab} tabs={[{ key: 'problem', label: 'Problem' }, { key: 'solution', label: 'Solution' }, { key: 'submissions', label: `Submissions (${p.submissions.length})` }]} />
          {tab === 'problem' && (
            <div className="space-y-4 text-sm leading-relaxed">
              <p className="text-base whitespace-pre-wrap">{p.statement}</p>
              {p.inputFormat && <div><div className="font-semibold mb-1">Input</div><p className="text-gray-300 whitespace-pre-wrap">{p.inputFormat}</p></div>}
              {p.outputFormat && <div><div className="font-semibold mb-1">Output</div><p className="text-gray-300 whitespace-pre-wrap">{p.outputFormat}</p></div>}
              {p.constraints && <div><div className="font-semibold mb-1">Constraints</div><p className="text-gray-300 whitespace-pre-wrap">{p.constraints}</p></div>}
              {p.samples.map((s: any, i: number) => (
                <div key={i} className="grid grid-cols-2 gap-3">
                  <div><div className="text-xs text-gray-400 mb-1">Sample input {i + 1}</div><pre className="p-3 rounded-lg bg-black/40 border border-white/10 overflow-x-auto">{s.input}</pre></div>
                  <div><div className="text-xs text-gray-400 mb-1">Sample output {i + 1}</div><pre className="p-3 rounded-lg bg-black/40 border border-white/10 overflow-x-auto">{s.output}</pre></div>
                </div>
              ))}
              {p.sampleExplanation && <div><div className="font-semibold mb-1">Explanation</div><p className="text-gray-300 whitespace-pre-wrap">{p.sampleExplanation}</p></div>}
              <p className="text-xs text-gray-500">Plus {p.hiddenCount} hidden test case(s) on submission · time limit {p.timeLimitMs / 1000}s · memory {p.memoryLimitMb} MB</p>
            </div>
          )}
          {tab === 'solution' && (p.solution ? (
            <div className="text-sm space-y-3"><p className="whitespace-pre-wrap">{p.solution.explanation}</p><div className="flex gap-3"><Badge className="text-purple-200 border-purple-500/30">Time: {p.solution.time}</Badge><Badge className="text-blue-200 border-blue-500/30">Space: {p.solution.space}</Badge></div></div>
          ) : <Empty title="Solution locked" text="The approach and complexity unlock after your first submission — give it a real try first!" action={<Lock className="w-5 h-5 mx-auto text-gray-500" />} />)}
          {tab === 'submissions' && (p.submissions.length ? (
            <table className="w-full text-sm"><thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2">When</th><th>Language</th><th>Status</th><th>Tests</th><th>Score</th></tr></thead>
              <tbody>{p.submissions.map((s: any) => <tr key={s.id} className="border-b border-white/5"><td className="py-2 text-gray-400">{fmtDate(s.created_at, true)}</td><td>{langs[s.language] || s.language}</td><td>{statusLabel[s.status] || s.status}</td><td>{s.passed}/{s.total}</td><td><Pct value={s.percentage} /></td></tr>)}</tbody></table>
          ) : <Empty title="No submissions yet" />)}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <select className={`${selectCls} w-auto`} value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
                {Object.entries(langs).map(([k, v]: any) => <option key={k} value={k}>{v}{info?.executor?.available?.[k] === false ? ' (not installed on server)' : ''}</option>)}
              </select>
              <button className="text-xs text-gray-400 hover:text-white" onClick={() => { if (confirm('Reset code to the starter template?')) setCode(p.starterCode?.[lang] || ''); }}>Reset to starter code</button>
            </div>
            <Editor value={code} onChange={setCode} />
            <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={useCustom} onChange={(e) => setUseCustom(e.target.checked)} /> Run with custom input</label>
            {useCustom && <textarea className={`${input} font-mono text-sm mt-2 h-24`} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Custom stdin" />}
            {unavailable && <p className="text-xs text-orange-300 mt-2">{info?.executor?.mode === 'docker' ? (info.executor.dockerRunning ? `The sandbox image for this language (${info.executor.images?.[lang]}) isn't installed on the server yet. Choose another language or ask the administrator to install it.` : 'Docker is not running on the server, so code cannot be executed right now.') : "This language's compiler/runtime isn't installed on the server machine. Install it or choose another language."}</p>}
            <div className="flex gap-3 mt-4">
              <button disabled={!!busy || !code.trim()} onClick={() => exec('run')} className={btnGhost}>{busy === 'run' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Run</button>
              <button disabled={!!busy || !code.trim()} onClick={() => exec('submit')} className={btnPrimary}>{busy === 'submit' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Submit</button>
            </div>
          </Card>
          {err && <ErrorBox error={err} />}
          {out && <ResultPanel out={out} />}
        </div>
      </div>
    </Shell>
  );
}

function ResultPanel({ out }: { out: any }) {
  const ok = out.status === 'accepted';
  return (
    <Card className={ok ? 'border-emerald-500/40' : ''}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className={`text-lg font-semibold flex items-center gap-2 ${ok ? 'text-emerald-300' : out.status === 'custom' ? 'text-blue-300' : 'text-orange-300'}`}>
          {ok ? <CheckCircle2 className="w-5 h-5" /> : out.status === 'time_limit' ? <Clock className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}{statusLabel[out.status] || out.status}
        </div>
        {out.kind === 'submit' && <div className="flex items-center gap-2"><span className="text-2xl font-bold"><Pct value={out.percentage} /></span><ClassBadge value={out.classification} /></div>}
      </div>
      {out.kind === 'submit' && <p className="text-sm text-gray-300 mb-3">{out.passed}/{out.total} test cases passed{out.xpEarned ? ` · +${out.xpEarned} XP` : ''}</p>}
      {out.compileError && <pre className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-200 text-xs overflow-x-auto whitespace-pre-wrap mb-3">{out.compileError}</pre>}
      <div className="space-y-2">
        {(out.results || []).map((r: any, i: number) => (
          <details key={i} className="rounded-lg bg-white/5 border border-white/10" open={!r.passed && r.kind !== 'hidden' && i < 2}>
            <summary className="px-3 py-2 cursor-pointer text-sm flex items-center gap-2">
              {r.passed ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : out.status === 'custom' ? <Play className="w-4 h-4 text-blue-300" /> : <XCircle className="w-4 h-4 text-red-400" />}
              {r.kind === 'hidden' ? `Hidden test ${r.index}` : out.status === 'custom' ? 'Custom input' : `Sample test ${r.index ?? i + 1}`} — {statusLabel[r.status] || r.status} {r.timeMs !== undefined && <span className="text-gray-500 text-xs">({r.timeMs} ms)</span>}
            </summary>
            {r.kind !== 'hidden' && (
              <div className="px-3 pb-3 grid gap-2 text-xs">
                {r.input !== undefined && <div><div className="text-gray-400">Input</div><pre className="p-2 rounded bg-black/40 overflow-x-auto max-h-32">{r.input}</pre></div>}
                {r.expected !== undefined && r.expected !== null && <div><div className="text-gray-400">Expected</div><pre className="p-2 rounded bg-black/40 overflow-x-auto max-h-32">{r.expected}</pre></div>}
                <div><div className="text-gray-400">Your output</div><pre className="p-2 rounded bg-black/40 overflow-x-auto max-h-32">{r.stdout || '(empty)'}</pre></div>
                {r.stderr && <div><div className="text-gray-400">Errors</div><pre className="p-2 rounded bg-red-500/10 text-red-200 overflow-x-auto max-h-32">{r.stderr}</pre></div>}
              </div>
            )}
          </details>
        ))}
      </div>
      {out.complexity && (
        <div className="mt-4 p-3 rounded-lg bg-purple-500/10 border border-purple-500/20 text-sm">
          <div className="font-medium mb-1">Complexity feedback</div>
          <div className="text-gray-300">Estimated time complexity of your code: <b>{out.complexity.estimatedTime}</b> (loop nesting {out.complexity.loopNesting}{out.complexity.usesSorting ? ', uses sorting' : ''}{out.complexity.usesRecursion ? ', recursive' : ''}). Expected optimal: <b>{out.complexity.expectedTime}</b> time, <b>{out.complexity.expectedSpace}</b> space.</div>
          {out.complexity.timedOut && <div className="text-orange-200 mt-1">Some tests timed out — look for a more efficient algorithm.</div>}
          <div className="text-xs text-gray-500 mt-1">{out.complexity.note}</div>
        </div>
      )}
    </Card>
  );
}
