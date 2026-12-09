import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Video, TrendingUp, Star, Play, Loader2, Info } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Pct, ClassBadge, Change, useApi, btnPrimary, selectCls, chartTooltip, fmtDate } from './kit';
import { RobotInterviewer } from './RobotInterviewer';
import { api } from '../lib/api';

const CATEGORY_LABELS: Record<string, string> = {
  mixed: 'Mixed (recommended)', hr: 'HR', behavioral: 'Behavioural', situational: 'Situational', technical: 'Technical concepts',
  programming: 'Programming', project: 'Project-based (uses resume)', resume: 'Resume-based', role: 'Job-role based',
};

export function AIInterviewDashboard() {
  const navigate = useNavigate();
  const { data: config, error: cErr, loading: cLoad } = useApi<any>('/interview/config');
  const { data: hist, error: hErr, loading: hLoad } = useApi<any>('/interview/history');
  const [form, setForm] = useState({ targetRole: '', category: 'mixed', interviewType: 'technical', difficulty: 'medium', durationMin: 15, useResume: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (config) setForm((f) => ({ ...f, targetRole: f.targetRole || config.targetRole || config.roles[0] })); }, [config]);
  useEffect(() => { if (['hr', 'behavioral', 'situational'].includes(form.category)) setForm((f) => ({ ...f, interviewType: 'hr' })); else if (['technical', 'programming'].includes(form.category)) setForm((f) => ({ ...f, interviewType: 'technical' })); }, [form.category]);

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api('/interview/start', { body: form });
      navigate(`/ai-interview/${r.id}`, { state: { notes: r.notes } });
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };

  if (cLoad || hLoad) return <Shell><Loading /></Shell>;
  if (cErr || hErr) return <Shell><ErrorBox error={(cErr || hErr)!} /></Shell>;
  const s = hist.stats;
  const chart = hist.interviews.filter((i: any) => i.status === 'completed').slice().reverse().map((i: any, n: number) => ({ n: `#${n + 1}`, score: i.overall_percentage }));

  return (
    <Shell>
      <PageHeader title="AI Mock Interview" subtitle="Practise with PrepAI's robot interviewer — it speaks each question, listens to your answer and evaluates it" />
      <div className="grid lg:grid-cols-5 gap-6 mb-8">
        <Card className="lg:col-span-2 flex flex-col items-center justify-center pb-10">
          <RobotInterviewer state="idle" />
          <p className="text-sm text-gray-400 mt-8 text-center">Hi! I'm your interviewer. Choose a role and interview type, then click <b>Start interview</b>.</p>
        </Card>
        <Card className="lg:col-span-3">
          <h3 className="text-xl font-semibold mb-4">Set up your interview</h3>
          <div className="grid md:grid-cols-2 gap-4">
            <label className="block"><span className="text-sm text-gray-300">Target job role</span>
              <select className={selectCls} value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })}>{config.roles.map((r: string) => <option key={r}>{r}</option>)}</select></label>
            <label className="block"><span className="text-sm text-gray-300">Question category</span>
              <select className={selectCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{config.categories.map((c: string) => <option key={c} value={c} disabled={!config.latestResume && ['resume', 'project'].includes(c)}>{CATEGORY_LABELS[c] || c}{!config.latestResume && ['resume', 'project'].includes(c) ? ' (needs a resume)' : ''}</option>)}</select></label>
            <label className="block"><span className="text-sm text-gray-300">Interview type (evaluation rubric)</span>
              <select className={selectCls} value={form.interviewType} onChange={(e) => setForm({ ...form, interviewType: e.target.value })}><option value="technical">Technical</option><option value="hr">HR / behavioural</option></select></label>
            <label className="block"><span className="text-sm text-gray-300">Difficulty</span>
              <select className={selectCls} value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
            <label className="block"><span className="text-sm text-gray-300">Duration</span>
              <select className={selectCls} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })}>{[9, 15, 21, 30, 45].map((m) => <option key={m} value={m}>{m} minutes (~{Math.max(3, Math.min(12, Math.round(m / 3)))} questions)</option>)}</select></label>
            <label className="flex items-center gap-2 text-sm mt-6"><input type="checkbox" checked={form.useResume && !!config.latestResume} onChange={(e) => setForm({ ...form, useResume: e.target.checked })} disabled={!config.latestResume} /> Ask about my resume {config.latestResume ? `(v${config.latestResume.version} · ${config.latestResume.filename})` : '(none uploaded)'}</label>
          </div>
          {!config.latestResume && (
            <div className="mt-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-sm text-amber-200 flex flex-wrap items-center gap-2">
              <span>Upload your resume to be interviewed on your own projects, skills and internships. Until then, questions come from the general bank, and the Resume and Project categories are unavailable.</span>
              <Link to="/resume-analyzer" className="underline font-medium">Upload resume →</Link>
            </div>
          )}
          <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 flex gap-2">
            <Info className="w-4 h-4 shrink-0 text-purple-300" />
            <span>{config.llm.configured
              ? `Questions are tailored and answers evaluated by the configured AI model (${config.llm.model}) against a structured rubric.`
              : 'No AI model is configured on the server. Questions come from the PrepAI bank and from templates filled with details parsed from your resume; follow-up questions and scores come from the rule-based evaluator (key-point coverage, relevance, structure, clarity). Every score shows its evidence.'}</span>
          </div>
          {err && <div className="mt-4"><ErrorBox error={err} /></div>}
          <button onClick={start} disabled={busy || !form.targetRole} className={`${btnPrimary} mt-6`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start interview</button>
        </Card>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card><Video className="w-6 h-6 text-purple-300 mb-2" /><div className="text-3xl font-bold">{s.completed}</div><div className="text-sm text-gray-400">Interviews completed</div></Card>
        <Card><TrendingUp className="w-6 h-6 text-blue-300 mb-2" /><div className="text-3xl font-bold"><Pct value={s.average} /></div><div className="text-sm text-gray-400">Average score</div></Card>
        <Card><Star className="w-6 h-6 text-yellow-300 mb-2" /><div className="text-3xl font-bold"><Pct value={s.best} /></div><div className="text-sm text-gray-400">Best score</div></Card>
        <Card><div className="text-sm text-gray-400 mb-2">Latest vs previous</div><div className="text-3xl font-bold mb-1"><Pct value={s.latest} /></div><Change value={s.change} /></Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card>
          <h3 className="text-lg font-semibold mb-4">Score trend</h3>
          {chart.length > 1 ? (
            <ResponsiveContainer width="100%" height={220}><LineChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis dataKey="n" stroke="var(--chart-axis)" /><YAxis domain={[0, 100]} stroke="var(--chart-axis)" /><Tooltip contentStyle={chartTooltip} /><Line dataKey="score" stroke="#A78BFA" strokeWidth={3} /></LineChart></ResponsiveContainer>
          ) : <p className="text-sm text-gray-400">Complete at least two interviews to see your trend.</p>}
        </Card>
        <Card className="lg:col-span-2">
          <h3 className="text-lg font-semibold mb-4">Interview history</h3>
          {!hist.interviews.length ? <Empty title="No interviews yet" text="Your interview reports will be listed here." /> : (
            <div className="space-y-3">
              {hist.interviews.map((i: any) => (
                <Link key={i.id} to={`/ai-interview/${i.id}`} className="flex items-center justify-between gap-3 p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10">
                  <div><div className="font-medium">{i.target_role} · {CATEGORY_LABELS[i.category] || i.category}</div><div className="text-xs text-gray-400">{fmtDate(i.ended_at || i.started_at, true)} · {i.interview_type.toUpperCase()} · {i.difficulty} · {i.num_questions} questions</div></div>
                  <div className="text-right">{i.status === 'completed' ? <><div className="text-xl font-bold"><Pct value={i.overall_percentage} /></div><ClassBadge value={i.classification} /></> : <span className="text-xs text-yellow-300 capitalize">{i.status.replace('_', ' ')}</span>}</div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </Shell>
  );
}
