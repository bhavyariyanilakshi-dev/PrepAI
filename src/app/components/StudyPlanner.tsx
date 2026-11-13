import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Calendar, CheckCircle2, Circle, RefreshCw, Loader2, Target, Clock, SkipForward, AlertTriangle } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Bar, Badge, useApi, btnPrimary, btnGhost, selectCls, input, BadgeToasts } from './kit';
import { api } from '../lib/api';

const catColor: Record<string, string> = { aptitude: 'from-purple-500 to-purple-600', technical: 'from-blue-500 to-blue-600', coding: 'from-emerald-500 to-teal-600', interview: 'from-pink-500 to-rose-600', revision: 'from-amber-500 to-orange-600', resume: 'from-indigo-500 to-violet-600' };
const today = () => new Date().toISOString().slice(0, 10);
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function StudyPlanner() {
  const { data, loading, error, setData } = useApi<any>('/planner');
  const { data: opts } = useApi<any>('/profile/options');
  const { data: prof } = useApi<any>('/profile');
  const [form, setForm] = useState({ goal: 'Campus placements', targetRole: '', weeks: 4, minutesPerDay: 90 });
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [week, setWeek] = useState(0);
  const [selected, setSelected] = useState(today());
  const [showForm, setShowForm] = useState(false);
  const [badges, setBadges] = useState<any[]>([]);

  useEffect(() => { if (prof && !form.targetRole) setForm((f) => ({ ...f, targetRole: prof.profile.target_role || 'Software Engineer' })); }, [prof]); // eslint-disable-line
  const ov = data?.overview;
  useEffect(() => {
    if (!ov) return;
    const w = ov.weeks.findIndex((x: any) => today() >= x.from && today() <= x.to);
    setWeek(w >= 0 ? w : 0);
  }, [ov?.plan?.id]); // eslint-disable-line

  const create = async () => {
    setBusy('create'); setErr(null);
    try { setData(await api('/planner', { body: form })); setShowForm(false); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const adapt = async () => {
    setBusy('adapt'); setErr(null);
    try { const r = await api('/planner/adapt', { method: 'POST' }); setData({ overview: r.overview }); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const setStatus = async (id: number, status: string) => {
    try { const r = await api(`/planner/tasks/${id}`, { method: 'PATCH', body: { status } }); setData({ overview: r.overview }); setBadges(r.badges || []); } catch (e: any) { setErr(e.message); }
  };

  const wk = ov?.weeks?.[week];
  const days = useMemo(() => {
    if (!wk) return [];
    const out: string[] = [];
    for (let i = 0; i < 7; i++) { const d = new Date(`${wk.from}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + i); out.push(d.toISOString().slice(0, 10)); }
    return out;
  }, [wk]);
  useEffect(() => { if (days.length && !days.includes(selected)) setSelected(days.includes(today()) ? today() : days[0]); }, [days]); // eslint-disable-line

  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;

  const planForm = (
    <Card>
      <h3 className="text-xl font-semibold mb-1">{ov ? 'Create a new plan' : 'Create your personalised study plan'}</h3>
      <p className="text-sm text-gray-400 mb-4">The plan is generated from your assessment results: weak topics get more time, untested areas get diagnostic practice, and coding/interview practice is scheduled for your target role.</p>
      <div className="grid md:grid-cols-4 gap-4">
        <label className="block"><span className="text-sm text-gray-300">Goal</span><select className={selectCls} value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })}>{['Campus placements', 'Off-campus placements', 'Technical interviews', 'Aptitude tests', 'Coding assessments', 'Company-specific preparation'].map((g) => <option key={g}>{g}</option>)}</select></label>
        <label className="block"><span className="text-sm text-gray-300">Target role</span><select className={selectCls} value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })}>{(opts?.roles || []).map((r: string) => <option key={r}>{r}</option>)}</select></label>
        <label className="block"><span className="text-sm text-gray-300">Duration (weeks)</span><input type="number" min={1} max={12} className={input} value={form.weeks} onChange={(e) => setForm({ ...form, weeks: Number(e.target.value) })} /></label>
        <label className="block"><span className="text-sm text-gray-300">Minutes per day</span><input type="number" min={30} max={480} step={15} className={input} value={form.minutesPerDay} onChange={(e) => setForm({ ...form, minutesPerDay: Number(e.target.value) })} /></label>
      </div>
      <div className="flex gap-3 mt-5">
        <button onClick={create} disabled={!!busy} className={btnPrimary}>{busy === 'create' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />} Generate plan</button>
        {ov && <button onClick={() => setShowForm(false)} className={btnGhost}>Cancel</button>}
      </div>
    </Card>
  );

  if (!ov) return <Shell><PageHeader title="AI Study Planner" subtitle="A preparation schedule that adapts to your performance" />{err && <div className="mb-4"><ErrorBox error={err} /></div>}{planForm}</Shell>;

  const dayTasks = ov.tasks.filter((t: any) => t.date === selected);
  return (
    <Shell>
      <BadgeToasts badges={badges} />
      <PageHeader title="AI Study Planner" subtitle={`${ov.plan.goal} · ${ov.plan.target_role} · ${ov.plan.weeks} weeks · ${ov.plan.minutes_per_day} min/day`}
        actions={<><button onClick={adapt} disabled={!!busy} className={btnGhost} title="Re-plan remaining days using your latest results">{busy === 'adapt' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Update from latest results</button><button onClick={() => setShowForm(!showForm)} className={btnGhost}>New plan</button></>} />
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}
      {showForm && <div className="mb-6">{planForm}</div>}

      <div className="grid md:grid-cols-4 gap-6 mb-8">
        <Card><div className="text-sm text-gray-400">Overall progress</div><div className="text-3xl font-bold mb-2">{ov.progress.total ? Math.round((ov.progress.done / ov.progress.total) * 100) : 0}%</div><Bar value={ov.progress.total ? (ov.progress.done / ov.progress.total) * 100 : 0} /><div className="text-xs text-gray-500 mt-2">{ov.progress.done}/{ov.progress.total} tasks</div></Card>
        <Card><div className="text-sm text-gray-400">This week</div><div className="text-3xl font-bold mb-2">{wk ? `${wk.done}/${wk.total}` : '—'}</div><Bar value={wk?.total ? (wk.done / wk.total) * 100 : 0} /><div className="text-xs text-gray-500 mt-2">{wk ? `${Math.round(wk.minutesDone / 60 * 10) / 10}h of ${Math.round(wk.minutesPlanned / 60 * 10) / 10}h` : ''}</div></Card>
        <Card><div className="text-sm text-gray-400">Today</div><div className="text-3xl font-bold">{ov.today.filter((t: any) => t.status === 'done').length}/{ov.today.length}</div><div className="text-xs text-gray-500 mt-2">tasks completed</div></Card>
        <Card className={ov.overdue.length ? 'border-orange-500/30' : ''}><div className="text-sm text-gray-400">Pending from earlier days</div><div className="text-3xl font-bold">{ov.overdue.length}</div><div className="text-xs text-gray-500 mt-2">{ov.overdue.length ? 'Use “Update from latest results” to re-plan' : 'All caught up'}</div></Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <button onClick={() => setWeek(Math.max(0, week - 1))} disabled={week === 0} className={btnGhost} aria-label="Previous week">←</button>
              <div className="text-center"><div className="font-semibold">Week {week + 1} of {ov.weeks.length}</div><div className="text-xs text-gray-400">{wk && `${dayLabel(wk.from)} – ${dayLabel(wk.to)}`}</div></div>
              <button onClick={() => setWeek(Math.min(ov.weeks.length - 1, week + 1))} disabled={week >= ov.weeks.length - 1} className={btnGhost} aria-label="Next week">→</button>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {days.map((d) => {
                const ts = ov.tasks.filter((t: any) => t.date === d);
                const done = ts.filter((t: any) => t.status === 'done').length;
                return (
                  <button key={d} onClick={() => setSelected(d)} className={`p-2 md:p-3 rounded-xl text-center transition-all ${selected === d ? 'bg-gradient-to-br from-purple-600 to-blue-600' : 'bg-white/5 hover:bg-white/10'} ${d === today() ? 'ring-2 ring-purple-400/60' : ''}`}>
                    <div className="text-[11px] text-gray-300">{dayLabel(d).split(',')[0].split(' ')[0]}</div>
                    <div className="text-lg font-bold">{d.slice(8)}</div>
                    <div className="text-[10px] text-gray-300">{done}/{ts.length}</div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card>
            <h3 className="text-xl font-semibold mb-4">{dayLabel(selected)}{selected === today() ? ' · Today' : ''}</h3>
            {!dayTasks.length ? <p className="text-sm text-gray-400">No tasks on this day.</p> : (
              <div className="space-y-3">
                {dayTasks.map((t: any) => {
                  const future = t.date > today();
                  return (
                    <div key={t.id} className={`p-4 rounded-xl border flex items-start gap-4 ${t.status === 'done' ? 'bg-emerald-500/5 border-emerald-500/20' : t.status === 'skipped' ? 'bg-white/5 border-white/5 opacity-60' : 'bg-white/5 border-white/10'}`}>
                      <button onClick={() => setStatus(t.id, t.status === 'done' ? 'pending' : 'done')} disabled={future} aria-label={t.status === 'done' ? 'Mark as not done' : 'Mark as done'} title={future ? 'Future tasks can be completed on their day' : ''}>
                        {t.status === 'done' ? <CheckCircle2 className="w-6 h-6 text-emerald-400" /> : <Circle className={`w-6 h-6 ${future ? 'text-gray-600' : 'text-gray-400'}`} />}
                      </button>
                      <div className={`w-1.5 self-stretch rounded-full bg-gradient-to-b ${catColor[t.category] || 'from-gray-500 to-gray-600'}`} />
                      <div className="flex-1">
                        <div className={`font-medium ${t.status === 'done' ? 'line-through text-gray-400' : ''}`}>{t.title}</div>
                        <div className="text-xs text-gray-400 mt-1">{t.reason}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-2"><Badge className="text-gray-300 border-white/10 capitalize">{t.category}</Badge><span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3" />{t.minutes} min</span></div>
                      </div>
                      <div className="flex flex-col gap-2 items-end">
                        {t.link && <Link to={t.link} className="text-xs px-3 py-1.5 rounded-lg bg-purple-600/40 hover:bg-purple-600/60">Start</Link>}
                        {t.status === 'pending' && !future && <button onClick={() => setStatus(t.id, 'skipped')} className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1"><SkipForward className="w-3 h-3" />Skip</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <div className="flex items-center gap-2 mb-3"><Target className="w-5 h-5 text-purple-300" /><h3 className="font-semibold">Why this plan</h3></div>
            <p className="text-xs text-gray-400 mb-3">Priority weights from your data{ov.plan.basis.adaptedAt ? ' (updated after your latest results)' : ''}. Higher weight → scheduled more often.</p>
            {ov.plan.basis.weakTopics?.map((t: any) => (
              <div key={t.topic + t.category} className="mb-3"><div className="flex justify-between text-sm"><span>{t.topic}</span><span className="text-gray-400">{t.weight}</span></div><div className="text-xs text-gray-500 mb-1">{t.reason}</div><Bar value={Math.min(100, t.weight * 66)} /></div>
            ))}
          </Card>
          {ov.overdue.length > 0 && (
            <Card className="border-orange-500/30">
              <div className="flex items-center gap-2 mb-3"><AlertTriangle className="w-5 h-5 text-orange-300" /><h3 className="font-semibold">Pending tasks</h3></div>
              {ov.overdue.slice(0, 6).map((t: any) => <button key={t.id} onClick={() => setSelected(t.date)} className="w-full text-left text-sm py-1.5 hover:text-purple-200">{dayLabel(t.date)} · {t.title}</button>)}
            </Card>
          )}
          <Card>
            <h3 className="font-semibold mb-3">Weekly progress</h3>
            {ov.weeks.map((w: any) => <div key={w.week} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>Week {w.week}</span><span className="text-gray-400">{w.done}/{w.total}</span></div><Bar value={w.total ? (w.done / w.total) * 100 : 0} /></div>)}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
