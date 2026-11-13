import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Play, Sparkles, Building2, RotateCcw, Bookmark, Search, Loader2 } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Pct, ClassBadge, TabBar, useApi, btnPrimary, btnGhost, selectCls, input, fmtDate, fmtDuration, Badge } from './kit';
import { api } from '../lib/api';

type Tab = 'practice' | 'company' | 'revision' | 'history' | 'bookmarks' | 'library';

export function AssessmentsHub() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initialTab: Tab = params.get('mode') === 'revision' ? 'revision' : 'practice';
  const [tab, setTab] = useState<Tab>(initialTab);
  const { data: cat, error, loading } = useApi<any>('/assessments/catalog');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [cfg, setCfg] = useState({
    category: params.get('category') === 'technical' ? 'technical' : 'aptitude',
    section: params.get('section') || '', topic: params.get('topic') || '', difficulty: 'mixed', count: 10, timed: true, negativeMarking: 0, previousYearOnly: false,
  });
  const [company, setCompany] = useState({ company: '', count: 20, previousYearOnly: false });
  const [gen, setGen] = useState({ section: 'Data Structures and Algorithms', topic: '', difficulty: 'medium', count: 5 });

  const sections = useMemo(() => Object.keys(cat?.catalog?.[cfg.category] || {}), [cat, cfg.category]);
  const topics = useMemo(() => (cfg.section ? Object.entries(cat?.catalog?.[cfg.category]?.[cfg.section]?.topics || {}) : []) as [string, any][], [cat, cfg.category, cfg.section]);
  useEffect(() => { if (cat && cfg.section && !sections.includes(cfg.section)) setCfg((c) => ({ ...c, section: '', topic: '' })); }, [cat, sections, cfg.section]);

  const start = async (body: any, path = '/assessments/start') => {
    setBusy(true); setErr(null);
    try {
      const a = await api(path, { body });
      navigate(`/assessments/${a.id}`);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;

  return (
    <Shell>
      <PageHeader title="Assessments" subtitle="Aptitude and technical MCQ tests with percentage scores, explanations and history" />
      <TabBar<Tab> value={tab} onChange={(t) => { setTab(t); setErr(null); }} tabs={[
        { key: 'practice', label: 'Topic practice' }, { key: 'company', label: 'Company practice' }, { key: 'revision', label: 'Revision & AI tests' },
        { key: 'history', label: 'History' }, { key: 'bookmarks', label: 'Bookmarks' }, { key: 'library', label: 'Explanation library' },
      ]} />
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}

      {tab === 'practice' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <h3 className="text-xl font-semibold mb-4">Configure your test</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <label className="block"><span className="text-sm text-gray-300">Category</span>
                <select className={selectCls} value={cfg.category} onChange={(e) => setCfg({ ...cfg, category: e.target.value, section: '', topic: '' })}>
                  <option value="aptitude">Aptitude</option><option value="technical">Technical</option>
                </select></label>
              <label className="block"><span className="text-sm text-gray-300">Section / subject</span>
                <select className={selectCls} value={cfg.section} onChange={(e) => setCfg({ ...cfg, section: e.target.value, topic: '' })}>
                  <option value="">All sections (mixed)</option>
                  {sections.map((s) => <option key={s} value={s}>{s} ({cat.catalog[cfg.category][s].total})</option>)}
                </select></label>
              <label className="block"><span className="text-sm text-gray-300">Topic</span>
                <select className={selectCls} value={cfg.topic} disabled={!cfg.section} onChange={(e) => setCfg({ ...cfg, topic: e.target.value })}>
                  <option value="">All topics</option>
                  {topics.map(([t, v]) => <option key={t} value={t}>{t} ({v.total})</option>)}
                </select></label>
              <label className="block"><span className="text-sm text-gray-300">Difficulty</span>
                <select className={selectCls} value={cfg.difficulty} onChange={(e) => setCfg({ ...cfg, difficulty: e.target.value })}>
                  <option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select></label>
              <label className="block"><span className="text-sm text-gray-300">Number of questions</span>
                <input type="number" min={3} max={50} className={input} value={cfg.count} onChange={(e) => setCfg({ ...cfg, count: Number(e.target.value) })} /></label>
              <label className="block"><span className="text-sm text-gray-300">Negative marking (per wrong answer)</span>
                <select className={selectCls} value={cfg.negativeMarking} onChange={(e) => setCfg({ ...cfg, negativeMarking: Number(e.target.value) })}>
                  <option value={0}>None</option><option value={0.25}>−0.25</option><option value={0.33}>−0.33</option><option value={0.5}>−0.5</option>
                </select></label>
            </div>
            <div className="flex flex-wrap gap-6 mt-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.timed} onChange={(e) => setCfg({ ...cfg, timed: e.target.checked })} /> Timed (1.2 min / question)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.previousYearOnly} onChange={(e) => setCfg({ ...cfg, previousYearOnly: e.target.checked })} /> Previous-year questions only ({cat.previousYearCount} available)</label>
            </div>
            <button disabled={busy} onClick={() => start({ ...cfg, section: cfg.section || null, topic: cfg.topic || null })} className={`${btnPrimary} mt-6`}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start test
            </button>
            <p className="text-xs text-gray-500 mt-3">Questions you haven't seen are picked first, then ones you previously got wrong.</p>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold mb-3">Question bank</h3>
            {(['aptitude', 'technical'] as const).map((c) => (
              <div key={c} className="mb-4">
                <div className="text-sm font-medium capitalize mb-2">{c}</div>
                {Object.entries(cat.catalog[c] || {}).map(([s, v]: any) => (
                  <button key={s} onClick={() => setCfg({ ...cfg, category: c, section: s, topic: '' })} className="w-full flex justify-between text-sm py-1.5 px-2 rounded-lg hover:bg-white/5 text-left">
                    <span className="text-gray-300">{s}</span><span className="text-gray-500">{v.total}</span>
                  </button>
                ))}
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'company' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <div className="flex items-center gap-2 mb-4"><Building2 className="w-5 h-5 text-purple-300" /><h3 className="text-xl font-semibold">Company-specific aptitude practice</h3></div>
            <label className="block mb-4"><span className="text-sm text-gray-300">Company</span>
              <select className={selectCls} value={company.company} onChange={(e) => setCompany({ ...company, company: e.target.value })}>
                <option value="">Select a company…</option>
                {cat.taggedCompanies.length > 0 && <optgroup label="Company-tagged / previous-year questions">{cat.taggedCompanies.map((c: any) => <option key={`t-${c.company}`} value={c.company}>{c.company} ({c.n} questions{c.py ? `, ${c.py} previous-year` : ''})</option>)}</optgroup>}
                <optgroup label="Pattern-based mocks">{cat.companyPatterns.filter((p: string) => !cat.taggedCompanies.some((c: any) => c.company === p)).map((p: string) => <option key={p} value={p}>{p} (pattern mock)</option>)}</optgroup>
              </select></label>
            <label className="block mb-4"><span className="text-sm text-gray-300">Questions</span><input type="number" min={5} max={50} className={input} value={company.count} onChange={(e) => setCompany({ ...company, count: Number(e.target.value) })} /></label>
            <label className="flex items-center gap-2 text-sm mb-6"><input type="checkbox" checked={company.previousYearOnly} onChange={(e) => setCompany({ ...company, previousYearOnly: e.target.checked })} /> Previous-year questions only</label>
            <button disabled={busy || !company.company} onClick={() => start({ category: 'company', ...company, timed: true })} className={btnPrimary}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start company test</button>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold mb-2">How company practice works</h3>
            <ul className="text-sm text-gray-300 space-y-2 list-disc pl-5">
              <li><b>Company-tagged questions</b> come from previous-year papers and company questions your administrator imports (Admin → Import). These are used first.</li>
              <li><b>Pattern mocks</b> mix PrepAI bank questions using a section split modelled on the company's commonly reported test pattern. They are <i>not</i> official papers — check the latest pattern in the company's official notification.</li>
              <li>Results count towards your aptitude score.</li>
            </ul>
            {cat.previousYearCount === 0 && <p className="text-sm text-orange-200 mt-4">No previous-year questions have been imported yet.</p>}
          </Card>
        </div>
      )}

      {tab === 'revision' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <div className="flex items-center gap-2 mb-2"><RotateCcw className="w-5 h-5 text-purple-300" /><h3 className="text-xl font-semibold">Personalised revision test</h3></div>
            <p className="text-sm text-gray-400 mb-6">Built from questions you got wrong, your bookmarks and your weakest topics.</p>
            <button disabled={busy} onClick={() => start({ category: 'revision', count: 15, timed: true })} className={btnPrimary}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start revision test</button>
          </Card>
          <Card>
            <div className="flex items-center gap-2 mb-2"><Sparkles className="w-5 h-5 text-purple-300" /><h3 className="text-xl font-semibold">AI-generated technical test</h3></div>
            {!cat.aiGeneration ? (
              <p className="text-sm text-orange-200">AI question generation needs an LLM to be configured on the server (LLM_BASE_URL and LLM_MODEL — a free local Ollama model works). The PrepAI question bank is still fully available.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <select className={`${selectCls} col-span-2`} value={gen.section} onChange={(e) => setGen({ ...gen, section: e.target.value })}>{Object.keys(cat.catalog.technical || {}).map((s) => <option key={s}>{s}</option>)}</select>
                  <input className={`${input} col-span-2`} placeholder="Specific topic (optional), e.g. Binary Trees" value={gen.topic} onChange={(e) => setGen({ ...gen, topic: e.target.value })} />
                  <select className={selectCls} value={gen.difficulty} onChange={(e) => setGen({ ...gen, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
                  <input type="number" min={3} max={10} className={input} value={gen.count} onChange={(e) => setGen({ ...gen, count: Number(e.target.value) })} />
                </div>
                <button disabled={busy} onClick={() => start({ ...gen, topic: gen.topic || null }, '/assessments/generate')} className={btnPrimary}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Generate & start</button>
                <p className="text-xs text-gray-500 mt-3">Generated questions are validated (4 distinct options, one correct answer) and saved to the bank.</p>
              </>
            )}
          </Card>
        </div>
      )}

      {tab === 'history' && <History />}
      {tab === 'bookmarks' && <Bookmarks onPractice={(ids) => start({ category: 'revision', questionIds: ids, timed: false, count: ids.length })} />}
      {tab === 'library' && <Library sections={[...Object.keys(cat.catalog.aptitude || {}), ...Object.keys(cat.catalog.technical || {})]} />}
    </Shell>
  );
}

function History() {
  const [category, setCategory] = useState('');
  const { data, loading, error } = useApi<any>(`/assessments/history${category ? `?category=${category}` : ''}`);
  return (
    <Card>
      <div className="flex flex-wrap justify-between gap-3 mb-4">
        <h3 className="text-xl font-semibold">Assessment history</h3>
        <select className={`${selectCls} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option><option value="aptitude">Aptitude</option><option value="technical">Technical</option><option value="company">Company</option><option value="revision">Revision</option>
        </select>
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={error} /> : !data.attempts.length ? <Empty title="No attempts yet" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2 pr-4">Test</th><th className="pr-4">Date</th><th className="pr-4">Score</th><th className="pr-4">C / W / U</th><th className="pr-4">Time</th><th>Result</th></tr></thead>
            <tbody>
              {data.attempts.map((a: any) => (
                <tr key={a.id} className="border-b border-white/5 hover:bg-white/5">
                  <td className="py-3 pr-4"><Link to={`/assessments/${a.id}`} className="hover:text-purple-300">{a.title}</Link><div className="text-xs text-gray-500 capitalize">{a.category}</div></td>
                  <td className="pr-4 text-gray-400">{fmtDate(a.submitted_at || a.started_at, true)}</td>
                  <td className="pr-4 font-semibold">{a.status === 'submitted' ? <Pct value={a.percentage} /> : <Badge className="text-yellow-300 border-yellow-500/30">In progress</Badge>}</td>
                  <td className="pr-4 text-gray-400">{a.status === 'submitted' ? `${a.correct} / ${a.incorrect} / ${a.unattempted}` : '—'}</td>
                  <td className="pr-4 text-gray-400">{fmtDuration(a.time_taken_sec)}</td>
                  <td>{a.status === 'submitted' ? <ClassBadge value={a.classification} /> : <Link to={`/assessments/${a.id}`} className="text-purple-300 text-xs">Resume →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Bookmarks({ onPractice }: { onPractice: (ids: number[]) => void }) {
  const { data, loading, error, reload } = useApi<any>('/assessments/bookmarks');
  const remove = async (id: number) => { await api(`/assessments/bookmarks/${id}`, { method: 'POST' }); reload(); };
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-semibold flex items-center gap-2"><Bookmark className="w-5 h-5" /> Bookmarked questions</h3>
        {data.bookmarks.length >= 3 && <button className={btnPrimary} onClick={() => onPractice(data.bookmarks.map((b: any) => b.id))}>Practise these</button>}
      </div>
      {!data.bookmarks.length ? <Empty title="No bookmarks yet" text="Bookmark difficult questions from your test reviews to revise them later." /> : data.bookmarks.map((q: any) => <QuestionCard key={q.id} q={q} action={<button onClick={() => remove(q.id)} className="text-xs text-gray-400 hover:text-red-300">Remove</button>} />)}
    </Card>
  );
}

function Library({ sections }: { sections: string[] }) {
  const [search, setSearch] = useState('');
  const [section, setSection] = useState('');
  const [q, setQ] = useState({ search: '', section: '' });
  const { data, loading, error } = useApi<any>(`/assessments/library?${new URLSearchParams(q)}`);
  return (
    <Card>
      <h3 className="text-xl font-semibold mb-1">Question explanation library</h3>
      <p className="text-sm text-gray-400 mb-4">Every question you've attempted, with its correct answer and explanation.</p>
      <form className="flex flex-wrap gap-3 mb-4" onSubmit={(e) => { e.preventDefault(); setQ({ search, section }); }}>
        <div className="relative flex-1 min-w-48"><Search className="w-4 h-4 absolute left-3 top-3.5 text-gray-400" /><input className={`${input} pl-9`} placeholder="Search questions or topics" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className={`${selectCls} w-auto`} value={section} onChange={(e) => setSection(e.target.value)}><option value="">All sections</option>{sections.map((s) => <option key={s}>{s}</option>)}</select>
        <button className={btnGhost}>Search</button>
      </form>
      {loading ? <Loading /> : error ? <ErrorBox error={error} /> : !data.questions.length ? <Empty title="Nothing here yet" text="Questions appear after you attempt them in a test." /> : data.questions.map((x: any) => <QuestionCard key={x.id} q={x} />)}
    </Card>
  );
}

export function QuestionCard({ q, action }: { q: any; action?: React.ReactNode }) {
  return (
    <div className="p-4 rounded-xl bg-white/5 border border-white/10 mb-3">
      <div className="flex justify-between gap-3 mb-2"><div className="text-xs text-gray-400">{q.section} · {q.topic} · <span className="capitalize">{q.difficulty}</span>{q.company ? ` · ${q.company}${q.year ? ` ${q.year}` : ''}` : ''}</div>{action}</div>
      <div className="whitespace-pre-wrap mb-2">{q.question}</div>
      <div className="text-sm text-emerald-300">Answer: {q.options[q.correctIndex]}</div>
      {q.explanation && <div className="text-sm text-gray-300 mt-1">{q.explanation}</div>}
    </div>
  );
}
