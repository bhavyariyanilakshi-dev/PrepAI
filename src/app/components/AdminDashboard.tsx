import { useEffect, useState } from 'react';
import { Users, BookOpen, Code2, Video, Activity, Upload, Plus, Pencil, Trash2, Search, Loader2, Save, X } from 'lucide-react';
import { BarChart, Bar as RBar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Badge, TabBar, Toast, Pct, useApi, btnPrimary, btnGhost, input, selectCls, chartTooltip, fmtDate } from './kit';
import { api } from '../lib/api';

type Tab = 'overview' | 'students' | 'questions' | 'import' | 'coding' | 'interview' | 'attempts' | 'settings';

export function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview');
  const [toast, setToast] = useState<string | null>(null);
  return (
    <Shell>
      <Toast message={toast} onClose={() => setToast(null)} />
      <PageHeader title="Admin Dashboard" subtitle="Manage students, question banks, coding problems and platform settings" />
      <TabBar<Tab> value={tab} onChange={setTab} tabs={[
        { key: 'overview', label: 'Overview' }, { key: 'students', label: 'Students' }, { key: 'questions', label: 'MCQ questions' }, { key: 'import', label: 'Import papers' },
        { key: 'coding', label: 'Coding problems' }, { key: 'interview', label: 'Interview questions' }, { key: 'attempts', label: 'Attempts' }, { key: 'settings', label: 'Scoring settings' },
      ]} />
      {tab === 'overview' && <Overview />}
      {tab === 'students' && <Students notify={setToast} />}
      {tab === 'questions' && <Questions notify={setToast} />}
      {tab === 'import' && <Import notify={setToast} />}
      {tab === 'coding' && <JsonManager notify={setToast} kind="coding" />}
      {tab === 'interview' && <JsonManager notify={setToast} kind="interview" />}
      {tab === 'attempts' && <Attempts />}
      {tab === 'settings' && <Settings notify={setToast} />}
    </Shell>
  );
}

function Overview() {
  const { data, loading, error } = useApi<any>('/admin/stats');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const qCount = (c: string) => data.questions.find((q: any) => q.category === c)?.c || 0;
  const stats = [
    { icon: Users, label: 'Registered students', value: data.students, sub: `${data.activeStudents7d} active in 7 days` },
    { icon: BookOpen, label: 'MCQ questions', value: qCount('aptitude') + qCount('technical'), sub: `${qCount('aptitude')} aptitude · ${qCount('technical')} technical` },
    { icon: Code2, label: 'Coding problems', value: data.codingProblems, sub: `${data.codingSubmissions} submissions` },
    { icon: Video, label: 'Mock interviews', value: data.interviews.c, sub: data.interviews.avg !== null ? `avg ${data.interviews.avg}%` : 'no data' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-4 gap-6">{stats.map((s) => <Card key={s.label}><s.icon className="w-6 h-6 text-purple-300 mb-2" /><div className="text-3xl font-bold">{s.value}</div><div className="text-sm text-gray-400">{s.label}</div><div className="text-xs text-gray-500 mt-1">{s.sub}</div></Card>)}</div>
      <div className="grid lg:grid-cols-2 gap-6">
        <Card><h3 className="font-semibold mb-4">Platform usage (14 days)</h3>
          <ResponsiveContainer width="100%" height={260}><LineChart data={data.daily}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis dataKey="day" stroke="var(--chart-axis)" fontSize={12} /><YAxis stroke="var(--chart-axis)" allowDecimals={false} /><Tooltip contentStyle={chartTooltip} /><Legend /><Line dataKey="activities" stroke="#A78BFA" strokeWidth={2} /><Line dataKey="activeUsers" name="active users" stroke="#60A5FA" strokeWidth={2} /><Line dataKey="signups" stroke="#34D399" strokeWidth={2} /></LineChart></ResponsiveContainer>
        </Card>
        <Card><h3 className="font-semibold mb-4">Assessment attempts by category</h3>
          {data.attempts.length ? <ResponsiveContainer width="100%" height={260}><BarChart data={data.attempts}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis dataKey="category" stroke="var(--chart-axis)" /><YAxis stroke="var(--chart-axis)" allowDecimals={false} /><Tooltip contentStyle={chartTooltip} /><Legend /><RBar dataKey="c" name="attempts" fill="#8B5CF6" radius={[6, 6, 0, 0]} /><RBar dataKey="avg" name="avg %" fill="#3B82F6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <Empty title="No attempts yet" />}
        </Card>
      </div>
      <Card><h3 className="font-semibold mb-3">Weakest topics across all students</h3>
        {data.weakestTopics.length ? <table className="w-full text-sm"><thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2">Section</th><th>Topic</th><th>Answers</th><th>Accuracy</th></tr></thead><tbody>{data.weakestTopics.map((t: any) => <tr key={t.section + t.topic} className="border-b border-white/5"><td className="py-2">{t.section}</td><td>{t.topic}</td><td>{t.answers}</td><td>{t.accuracy}%</td></tr>)}</tbody></table> : <p className="text-sm text-gray-400">Needs at least 3 answers per topic.</p>}
        <p className="text-xs text-gray-500 mt-3">Resume analyses: {data.resumeAnalyses} · deactivated accounts: {data.deactivated}</p>
      </Card>
    </div>
  );
}

function Students({ notify }: { notify: (s: string) => void }) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useApi<any>(`/admin/students?search=${encodeURIComponent(q)}`);
  const [view, setView] = useState<any>(null);
  const [showHidden, setShowHidden] = useState(false);
  const hiddenCount = data?.students?.filter((s: any) => s.hidden).length ?? 0;
  const patch = async (id: number, body: any) => { try { await api(`/admin/students/${id}`, { method: 'PATCH', body }); notify('Updated'); reload(); } catch (e: any) { alert(e.message); } };
  const open = async (id: number) => setView(await api(`/admin/students/${id}`));
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <form className="flex gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); setQ(search); }}><div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-3.5 text-gray-400" /><input className={`${input} pl-9`} placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} /></div><button className={btnGhost}>Search</button><button type="button" onClick={() => setShowHidden(!showHidden)} className={btnGhost}>{showHidden ? 'All students' : `Hidden students (${hiddenCount})`}</button></form>
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2">Name</th><th>Role</th><th>Tests</th><th>Avg</th><th>XP</th><th>Status</th><th /></tr></thead>
            <tbody>{data.students.filter((s: any) => !!s.hidden === showHidden).map((s: any) => (
              <tr key={s.id} className="border-b border-white/5">
                <td className="py-2"><button onClick={() => open(s.id)} className="hover:text-purple-300 text-left"><div>{s.name}</div><div className="text-xs text-gray-500">{s.email}</div></button></td>
                <td><Badge className={s.role === 'admin' ? 'text-pink-200 border-pink-500/30' : 'text-gray-300 border-white/10'}>{s.role}</Badge></td>
                <td>{s.assessments}</td><td>{s.avg ?? '—'}{s.avg !== null ? '%' : ''}</td><td>{s.xp}</td>
                <td>{s.is_active ? <span className="text-emerald-300 text-xs">Active</span> : <span className="text-red-300 text-xs">Deactivated</span>}{s.hidden && <span className="text-amber-300 text-xs block">Hidden</span>}</td>
                <td className="text-right whitespace-nowrap">
                  {s.role === 'student' && <button onClick={() => patch(s.id, { hidden: !s.hidden })} className="text-xs px-2 py-1 rounded bg-white/5 hover:bg-white/10 mr-1">{s.hidden ? 'Unhide' : 'Hide'}</button>}
                  <button onClick={() => patch(s.id, { is_active: !s.is_active })} className="text-xs px-2 py-1 rounded bg-white/5 hover:bg-white/10 mr-1">{s.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button onClick={() => { if (confirm(`Make ${s.name} ${s.role === 'admin' ? 'a student' : 'an admin'}?`)) patch(s.id, { role: s.role === 'admin' ? 'student' : 'admin' }); }} className="text-xs px-2 py-1 rounded bg-white/5 hover:bg-white/10">{s.role === 'admin' ? 'Make student' : 'Make admin'}</button>
                </td>
              </tr>
            ))}</tbody></table>{showHidden && !hiddenCount && <p className="text-sm text-gray-400 py-4">No hidden students.</p>}</div>
        )}
      </Card>
      <Card>
        {!view ? <p className="text-sm text-gray-400">Select a student to view their performance.</p> : (
          <div>
            <div className="text-lg font-semibold">{view.user.name}</div>
            <div className="text-xs text-gray-400 mb-4">{view.user.email} · joined {fmtDate(view.user.created_at)}</div>
            <div className="text-sm mb-2">Overall: <b><Pct value={view.performance.overall.overall} /></b> ({view.performance.overall.classification})</div>
            {Object.entries(view.performance.categories).map(([k, v]: any) => <div key={k} className="flex justify-between text-sm py-1"><span className="capitalize text-gray-300">{k}</span><span><Pct value={v.score} /> · {v.attempts} attempts</span></div>)}
            <div className="text-sm mt-2">Resume: {view.performance.resumeScore ? `${view.performance.resumeScore.score}%` : '—'}</div>
            <div className="text-sm font-medium mt-4 mb-2">Recent assessments</div>
            {view.recent.map((a: any) => <div key={a.id} className="flex justify-between text-xs py-1 border-b border-white/5"><span>{a.title}</span><span>{a.percentage}%</span></div>)}
          </div>
        )}
      </Card>
    </div>
  );
}

const blankQ = { category: 'aptitude', section: '', topic: '', difficulty: 'medium', question: '', options: ['', '', '', ''], correct_index: 0, explanation: '', company: '', year: '', is_previous_year: false, is_active: true };

function Questions({ notify }: { notify: (s: string) => void }) {
  const [filters, setFilters] = useState({ category: '', section: '', difficulty: '', search: '', previousYear: '', source: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => [k, String(v)]));
  const { data, loading, error, reload } = useApi<any>(`/admin/questions?${qs}`);
  const [edit, setEdit] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rename, setRename] = useState({ key: '', to: '' });
  const sections = [...new Set((data?.facets || []).filter((f: any) => !filters.category || f.category === filters.category).map((f: any) => f.section))] as string[];

  const save = async () => {
    setSaving(true); setErr(null);
    const body = { ...edit, year: edit.year ? Number(edit.year) : null, company: edit.company || null, explanation: edit.explanation || null, options: edit.options.map((o: string) => o.trim()).filter(Boolean) };
    delete body.id; delete body.source; delete body.created_by; delete body.created_at; delete body.option_explanations;
    try {
      if (edit.id) await api(`/admin/questions/${edit.id}`, { method: 'PUT', body }); else await api('/admin/questions', { body });
      setEdit(null); notify('Question saved'); reload();
    } catch (e: any) { setErr(e.message); } finally { setSaving(false); }
  };
  const del = async (id: number) => { if (!confirm('Delete this question? (Questions with attempt history are deactivated instead.)')) return; const r = await api(`/admin/questions/${id}`, { method: 'DELETE' }); notify(r.note || 'Deleted'); reload(); };
  const doRename = async () => {
    const [category, section, from] = rename.key.split('|');
    try { const r = await api('/admin/topics', { method: 'PATCH', body: { category, section, from, to: rename.to } }); notify(`Renamed topic on ${r.updated} question(s)`); setRename({ key: '', to: '' }); reload(); } catch (e: any) { alert(e.message); }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="grid md:grid-cols-6 gap-3">
          <select className={selectCls} value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value, section: '', page: 1 })} aria-label="Category"><option value="">All categories</option><option value="aptitude">Aptitude</option><option value="technical">Technical</option></select>
          <select className={selectCls} value={filters.section} onChange={(e) => setFilters({ ...filters, section: e.target.value, page: 1 })} aria-label="Section"><option value="">All sections</option>{sections.map((s) => <option key={s}>{s}</option>)}</select>
          <select className={selectCls} value={filters.difficulty} onChange={(e) => setFilters({ ...filters, difficulty: e.target.value, page: 1 })} aria-label="Difficulty"><option value="">All difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
          <select className={selectCls} value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value, page: 1 })} aria-label="Source"><option value="">All sources</option><option value="seed">PrepAI bank</option><option value="admin">Admin-added</option><option value="import">Imported</option><option value="ai">AI-generated</option></select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.previousYear === 'true'} onChange={(e) => setFilters({ ...filters, previousYear: e.target.checked ? 'true' : '', page: 1 })} /> Previous-year only</label>
          <button onClick={() => { setEdit({ ...blankQ }); setErr(null); }} className={btnPrimary}><Plus className="w-4 h-4" /> Add question</button>
        </div>
        <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); reload(); }}><input className={input} placeholder="Search question text or topic" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })} /></form>
      </Card>
      {edit && (
        <Card className="border-purple-500/40">
          <div className="flex justify-between mb-4"><h3 className="text-lg font-semibold">{edit.id ? `Edit question #${edit.id}` : 'New question'}</h3><button onClick={() => setEdit(null)} aria-label="Close"><X className="w-5 h-5" /></button></div>
          <div className="grid md:grid-cols-4 gap-3 mb-3">
            <select className={selectCls} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}><option value="aptitude">Aptitude</option><option value="technical">Technical</option></select>
            <input className={input} list="sec-list" placeholder="Section (e.g. Quantitative Aptitude)" value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })} />
            <datalist id="sec-list">{[...new Set((data?.facets || []).map((f: any) => f.section))].map((s: any) => <option key={s} value={s} />)}</datalist>
            <input className={input} placeholder="Topic" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} />
            <select className={selectCls} value={edit.difficulty} onChange={(e) => setEdit({ ...edit, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
          </div>
          <textarea className={`${input} h-24 mb-3`} placeholder="Question text" value={edit.question} onChange={(e) => setEdit({ ...edit, question: e.target.value })} />
          <div className="grid md:grid-cols-2 gap-3 mb-3">
            {edit.options.map((o: string, i: number) => (
              <div key={i} className="flex gap-2 items-center">
                <input type="radio" name="correct" checked={edit.correct_index === i} onChange={() => setEdit({ ...edit, correct_index: i })} aria-label={`Option ${String.fromCharCode(65 + i)} is correct`} />
                <input className={input} placeholder={`Option ${String.fromCharCode(65 + i)}`} value={o} onChange={(e) => { const op = [...edit.options]; op[i] = e.target.value; setEdit({ ...edit, options: op }); }} />
              </div>
            ))}
          </div>
          <textarea className={`${input} h-20 mb-3`} placeholder="Explanation" value={edit.explanation || ''} onChange={(e) => setEdit({ ...edit, explanation: e.target.value })} />
          <div className="grid md:grid-cols-4 gap-3 items-center">
            <input className={input} placeholder="Company (optional)" value={edit.company || ''} onChange={(e) => setEdit({ ...edit, company: e.target.value })} />
            <input className={input} type="number" placeholder="Year (optional)" value={edit.year || ''} onChange={(e) => setEdit({ ...edit, year: e.target.value })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!edit.is_previous_year} onChange={(e) => setEdit({ ...edit, is_previous_year: e.target.checked })} /> Previous-year question</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.is_active !== false} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} /> Active</label>
          </div>
          {err && <div className="mt-3"><ErrorBox error={err} /></div>}
          <button onClick={save} disabled={saving} className={`${btnPrimary} mt-4`}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
        </Card>
      )}
      <Card>
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : !data.questions.length ? <Empty title="No questions match" /> : (
          <>
            <div className="text-sm text-gray-400 mb-3">{data.total} question(s)</div>
            {data.questions.map((q: any) => (
              <div key={q.id} className={`p-4 rounded-xl border mb-2 ${q.is_active ? 'bg-white/5 border-white/10' : 'bg-white/[0.02] border-white/5 opacity-60'}`}>
                <div className="flex justify-between gap-3">
                  <div className="text-xs text-gray-400 mb-1">#{q.id} · {q.category} · {q.section} · {q.topic} · {q.difficulty} · {q.source}{q.company ? ` · ${q.company} ${q.year || ''}` : ''}{q.is_previous_year ? ' · previous-year' : ''}{!q.is_active ? ' · inactive' : ''}</div>
                  <div className="flex gap-2 shrink-0"><button onClick={() => { setEdit({ ...q, options: [...q.options, ...Array(Math.max(0, 4 - q.options.length)).fill('')] }); setErr(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Edit" className="text-gray-400 hover:text-white"><Pencil className="w-4 h-4" /></button><button onClick={() => del(q.id)} aria-label="Delete" className="text-gray-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></button></div>
                </div>
                <div className="text-sm whitespace-pre-wrap">{q.question}</div>
                <div className="text-xs text-emerald-300 mt-1">✓ {q.options[q.correct_index]}</div>
              </div>
            ))}
            <div className="flex justify-between items-center mt-4">
              <button className={btnGhost} disabled={filters.page <= 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
              <span className="text-sm text-gray-400">Page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}</span>
              <button className={btnGhost} disabled={data.page * data.pageSize >= data.total} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
            </div>
          </>
        )}
      </Card>
      <Card>
        <h3 className="font-semibold mb-3">Manage topics</h3>
        <div className="flex flex-wrap gap-3">
          <select className={`${selectCls} md:w-96`} value={rename.key} onChange={(e) => setRename({ ...rename, key: e.target.value })} aria-label="Topic to rename"><option value="">Select a topic to rename…</option>{(data?.facets || []).map((f: any) => <option key={`${f.category}|${f.section}|${f.topic}`} value={`${f.category}|${f.section}|${f.topic}`}>{f.category} › {f.section} › {f.topic} ({f.n})</option>)}</select>
          <input className={`${input} md:w-64`} placeholder="New topic name" value={rename.to} onChange={(e) => setRename({ ...rename, to: e.target.value })} />
          <button onClick={doRename} disabled={!rename.key || rename.to.trim().length < 2} className={btnGhost}>Rename</button>
        </div>
      </Card>
    </div>
  );
}

const CSV_TEMPLATE = 'category,section,topic,difficulty,question,option_a,option_b,option_c,option_d,correct,explanation,company,year,is_previous_year\naptitude,Quantitative Aptitude,Percentages,easy,"What is 25% of 80?",15,20,25,30,B,"0.25 × 80 = 20",TCS,2023,yes\n';

function Import({ notify }: { notify: (s: string) => void }) {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [text, setText] = useState('');
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (dryRun: boolean) => {
    setBusy(true); setErr(null);
    try { const r = await api('/admin/questions/import', { body: { format, data: text, dryRun } }); setRes(r); if (!dryRun && r.imported) notify(`Imported ${r.imported} question(s)`); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const loadFile = (f?: File) => { if (!f) return; if (f.size > 5_000_000) return setErr('File too large (max 5 MB)'); setFormat(/\.json$/i.test(f.name) ? 'json' : 'csv'); f.text().then(setText); };
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <h3 className="text-lg font-semibold mb-1">Import previous-year / company questions</h3>
        <p className="text-sm text-gray-400 mb-4">Paste CSV or JSON, or load a file. Rows are validated; duplicates are skipped. Use <b>Validate</b> first to check without saving.</p>
        <div className="flex flex-wrap gap-3 mb-3">
          <select className={`${selectCls} w-auto`} value={format} onChange={(e) => setFormat(e.target.value as any)}><option value="csv">CSV</option><option value="json">JSON</option></select>
          <label className={btnGhost}><Upload className="w-4 h-4" /> Load file<input type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(e) => loadFile(e.target.files?.[0])} /></label>
          <button onClick={() => { setFormat('csv'); setText(CSV_TEMPLATE); }} className={btnGhost}>Insert CSV template</button>
        </div>
        <textarea className={`${input} h-72 font-mono text-xs`} value={text} onChange={(e) => setText(e.target.value)} placeholder={format === 'csv' ? CSV_TEMPLATE : '[{"category":"aptitude","section":"...","topic":"...","difficulty":"easy","question":"...","options":["a","b","c","d"],"correct_index":1,"explanation":"...","company":"Infosys","year":2022,"is_previous_year":true}]'} />
        {err && <div className="mt-3"><ErrorBox error={err} /></div>}
        <div className="flex gap-3 mt-4"><button onClick={() => run(true)} disabled={busy || text.length < 2} className={btnGhost}>Validate</button><button onClick={() => run(false)} disabled={busy || text.length < 2} className={btnPrimary}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Import</button></div>
      </Card>
      <Card>
        <h3 className="font-semibold mb-3">Result</h3>
        {!res ? <p className="text-sm text-gray-400">No import run yet.</p> : (
          <div className="text-sm">
            <div>Rows received: <b>{res.received}</b></div><div>Valid: <b>{res.valid}</b></div><div>Imported: <b>{res.imported}</b>{res.dryRun ? ' (validation only)' : ''}</div>
            {res.errors.length > 0 && <div className="mt-3"><div className="text-orange-300 mb-1">Problems ({res.errors.length})</div><ul className="text-xs text-gray-300 space-y-1 max-h-64 overflow-y-auto">{res.errors.map((e: any, i: number) => <li key={i}>Row {e.row}: {e.error}</li>)}</ul></div>}
          </div>
        )}
        <div className="text-xs text-gray-500 mt-4">CSV columns: category (aptitude/technical), section, topic, difficulty (easy/medium/hard), question, option_a…option_f, correct (A–F or 0–5), explanation, company, year, is_previous_year (yes/no).</div>
      </Card>
    </div>
  );
}

const CODING_TEMPLATE = { slug: 'new-problem', title: 'New Problem', difficulty: 'easy', topic: 'Arrays', statement: 'Describe the problem…', input_format: '', output_format: '', constraints: '', sample_tests: [{ input: '1 2', output: '3' }], hidden_tests: [{ input: '5 7', output: '12' }], starter_code: {}, solution_explanation: '', expected_time: 'O(n)', expected_space: 'O(1)', time_limit_ms: 2000, memory_limit_mb: 256, is_active: true };
const IV_TEMPLATE = { category: 'technical', role: null, difficulty: 'medium', question: 'Your question…', key_points: [{ point: 'Key idea a good answer covers', k: ['keyword1', 'keyword2'] }], sample_answer: 'A model answer…', is_active: true };

function JsonManager({ kind, notify }: { kind: 'coding' | 'interview'; notify: (s: string) => void }) {
  const path = kind === 'coding' ? '/admin/coding' : '/admin/interview-questions';
  const { data, loading, error, reload } = useApi<any>(path);
  const [edit, setEdit] = useState<{ id?: number; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const items = data ? (kind === 'coding' ? data.problems : data.questions) : [];
  const strip = (o: any) => { const x = { ...o }; delete x.id; delete x.created_at; return x; };
  const save = async () => {
    setErr(null);
    let body: any;
    try { body = JSON.parse(edit!.text); } catch (e: any) { return setErr(`Invalid JSON: ${e.message}`); }
    try { if (edit!.id) await api(`${path}/${edit!.id}`, { method: 'PUT', body }); else await api(path, { body }); setEdit(null); notify('Saved'); reload(); } catch (e: any) { setErr(e.message); }
  };
  const deactivate = async (id: number) => { if (!confirm('Deactivate this item? (History is preserved.)')) return; await api(`${path}/${id}`, { method: 'DELETE' }); notify('Deactivated'); reload(); };
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center"><p className="text-sm text-gray-400">{kind === 'coding' ? 'Hidden test cases are only visible here — never to students.' : 'Key-point keywords are used by the rule-based evaluator as answer evidence.'}</p><button onClick={() => { setEdit({ text: JSON.stringify(kind === 'coding' ? CODING_TEMPLATE : IV_TEMPLATE, null, 2) }); setErr(null); }} className={btnPrimary}><Plus className="w-4 h-4" /> Add</button></div>
      {edit && (
        <Card className="border-purple-500/40">
          <div className="flex justify-between mb-3"><h3 className="font-semibold">{edit.id ? `Edit #${edit.id}` : 'New item'} (JSON)</h3><button onClick={() => setEdit(null)} aria-label="Close"><X className="w-5 h-5" /></button></div>
          <textarea className={`${input} h-96 font-mono text-xs`} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} spellCheck={false} />
          {err && <div className="mt-3"><ErrorBox error={err} /></div>}
          <button onClick={save} className={`${btnPrimary} mt-3`}><Save className="w-4 h-4" /> Save</button>
        </Card>
      )}
      <Card>
        {!items.length ? <Empty title="Nothing here yet" /> : items.map((it: any) => (
          <div key={it.id} className={`flex justify-between gap-3 p-3 rounded-xl border mb-2 ${it.is_active ? 'bg-white/5 border-white/10' : 'opacity-50 border-white/5'}`}>
            <div className="min-w-0"><div className="text-sm font-medium truncate">{kind === 'coding' ? it.title : it.question}</div><div className="text-xs text-gray-400">#{it.id} · {kind === 'coding' ? `${it.difficulty} · ${it.topic} · ${it.sample_tests.length} sample / ${it.hidden_tests.length} hidden tests` : `${it.category}${it.role ? ` · ${it.role}` : ''} · ${it.difficulty} · ${it.key_points.length} key points`}{!it.is_active ? ' · inactive' : ''}</div></div>
            <div className="flex gap-2 shrink-0"><button onClick={() => { setEdit({ id: it.id, text: JSON.stringify(strip(it), null, 2) }); setErr(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="text-gray-400 hover:text-white" aria-label="Edit"><Pencil className="w-4 h-4" /></button>{it.is_active && <button onClick={() => deactivate(it.id)} className="text-gray-400 hover:text-red-300" aria-label="Deactivate"><Trash2 className="w-4 h-4" /></button>}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Attempts() {
  const [category, setCategory] = useState('');
  const { data, loading, error } = useApi<any>(`/admin/attempts${category ? `?category=${category}` : ''}`);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex justify-between mb-4"><h3 className="font-semibold flex items-center gap-2"><Activity className="w-5 h-5" /> Assessment attempts</h3><select className={`${selectCls} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All</option><option value="aptitude">Aptitude</option><option value="technical">Technical</option><option value="company">Company</option><option value="revision">Revision</option></select></div>
        {!data.attempts.length ? <Empty title="No attempts" /> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2">Student</th><th>Test</th><th>Status</th><th>Score</th><th>C/W/U</th><th>Started</th></tr></thead><tbody>{data.attempts.map((a: any) => <tr key={a.id} className="border-b border-white/5"><td className="py-2">{a.name}<div className="text-xs text-gray-500">{a.email}</div></td><td>{a.title}</td><td className="capitalize">{a.status.replace('_', ' ')}</td><td><Pct value={a.percentage} /></td><td>{a.status === 'submitted' ? `${a.correct}/${a.incorrect}/${a.unattempted}` : '—'}</td><td className="text-gray-400">{fmtDate(a.started_at, true)}</td></tr>)}</tbody></table></div>}
      </Card>
      <div className="grid lg:grid-cols-2 gap-6">
        <Card><h3 className="font-semibold mb-3">Recent interviews</h3>{data.interviews.map((i: any) => <div key={i.id} className="flex justify-between text-sm py-1.5 border-b border-white/5"><span>{i.name} · {i.target_role} ({i.interview_type})</span><span className="capitalize">{i.status === 'completed' ? `${i.overall_percentage}%` : i.status.replace('_', ' ')}</span></div>)}{!data.interviews.length && <p className="text-sm text-gray-400">None yet.</p>}</Card>
        <Card><h3 className="font-semibold mb-3">Recent coding submissions</h3>{data.coding.map((c: any) => <div key={c.id} className="flex justify-between text-sm py-1.5 border-b border-white/5"><span>{c.name} · {c.title} ({c.language})</span><span>{c.percentage}%</span></div>)}{!data.coding.length && <p className="text-sm text-gray-400">None yet.</p>}</Card>
      </div>
    </div>
  );
}

function Settings({ notify }: { notify: (s: string) => void }) {
  const { data, loading, error } = useApi<any>('/admin/settings/scoring');
  const [w, setW] = useState<any>(null);
  const [win, setWin] = useState(5);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (data) { setW(data.scoring.weights); setWin(data.scoring.categoryWindow); } }, [data]);
  if (loading || !w) return error ? <ErrorBox error={error} /> : <Loading />;
  const total = Object.values(w).reduce((a: number, b: any) => a + Number(b), 0) as number;
  const save = async () => { setErr(null); try { await api('/admin/settings/scoring', { method: 'PUT', body: { weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Number(v)])), categoryWindow: win } }); notify('Scoring settings saved'); } catch (e: any) { setErr(e.message); } };
  return (
    <Card className="max-w-2xl">
      <h3 className="text-lg font-semibold mb-1">Overall preparation score weights</h3>
      <p className="text-sm text-gray-400 mb-4">Weights must total 100. Categories a student hasn't attempted are excluded and the remaining weights re-normalised. The resume score is always kept separate.</p>
      <div className="grid grid-cols-2 gap-4">
        {Object.keys(w).map((k) => <label key={k}><span className="text-sm text-gray-300 capitalize">{k} (%)</span><input type="number" min={0} max={100} className={input} value={w[k]} onChange={(e) => setW({ ...w, [k]: e.target.value })} /></label>)}
      </div>
      <div className={`text-sm mt-2 ${total === 100 ? 'text-emerald-300' : 'text-orange-300'}`}>Total: {total}%</div>
      <label className="block mt-4"><span className="text-sm text-gray-300">Attempts averaged for a category score</span><input type="number" min={1} max={20} className={input} value={win} onChange={(e) => setWin(Number(e.target.value))} /></label>
      {err && <div className="mt-3"><ErrorBox error={err} /></div>}
      <div className="flex gap-3 mt-4"><button onClick={save} className={btnPrimary}><Save className="w-4 h-4" /> Save</button><button onClick={() => { setW(data.defaults.weights); setWin(data.defaults.categoryWindow); }} className={btnGhost}>Reset to defaults (25/30/25/20)</button></div>
    </Card>
  );
}
