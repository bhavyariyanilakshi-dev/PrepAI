import { Link } from 'react-router';
import { Target, Code2, Video, FileText, Calendar, TrendingUp, Zap, Award, Flame, CheckCircle2, Circle, ArrowRight, Brain } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Shell } from './Navigation';
import { Card, Loading, ErrorBox, Empty, Pct, ClassBadge, Bar, Change, chartTooltip, fmtDate, useApi, glass, btnPrimary } from './kit';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

const CAT = [
  { key: 'aptitude', label: 'Aptitude', icon: Brain, link: '/assessments?category=aptitude', color: 'from-purple-500 to-purple-600' },
  { key: 'technical', label: 'Technical', icon: Target, link: '/assessments?category=technical', color: 'from-blue-500 to-blue-600' },
  { key: 'coding', label: 'Coding', icon: Code2, link: '/coding', color: 'from-violet-500 to-violet-600' },
  { key: 'interview', label: 'AI Interview', icon: Video, link: '/ai-interview', color: 'from-indigo-500 to-indigo-600' },
] as const;

export function StudentDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<any>('/dashboard');

  const toggleTask = async (id: number, done: boolean) => {
    await api(`/planner/tasks/${id}`, { method: 'PATCH', body: { status: done ? 'pending' : 'done' } }).catch(() => {});
    reload();
  };

  if (loading && !data) return <Shell><Loading label="Loading your dashboard…" /></Shell>;
  if (error) return <Shell><ErrorBox error={error} onRetry={reload} /></Shell>;
  const d = data;
  const perf = d.performance;
  const g = d.gamification;
  const firstName = (user?.name || '').split(' ')[0];

  return (
    <Shell>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold mb-2">Welcome back, {firstName}!</h1>
          <p className="text-gray-400">{d.profile.profile.target_role ? `Preparing for ${d.profile.profile.target_role}` : 'Set a target role in your profile for personalised recommendations'}</p>
        </div>
        <div className="flex gap-3 text-sm">
          <span className="px-3 py-2 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center gap-2"><Flame className="w-4 h-4 text-orange-400" />{g.streak}-day streak</span>
          <span className="px-3 py-2 rounded-xl bg-yellow-500/15 border border-yellow-500/30 flex items-center gap-2"><Zap className="w-4 h-4 text-yellow-400" />{g.xp} XP · Level {g.level}</span>
        </div>
      </div>

      {d.profile.completion < 70 && (
        <Link to="/profile" className="block mb-6 p-4 rounded-2xl bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-500/30 hover:border-purple-400/60 transition-all">
          <div className="flex items-center justify-between gap-4">
            <div><div className="font-medium">Your profile is {d.profile.completion}% complete</div><div className="text-sm text-gray-300">Add your skills, target role and resume to unlock personalised plans and career matches.</div></div>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </div>
        </Link>
      )}

      {/* Overall + category scores */}
      <div className="grid lg:grid-cols-5 gap-6 mb-8">
        <Card className="lg:col-span-1 bg-gradient-to-br from-purple-500/20 to-blue-500/20 flex flex-col justify-between">
          <div className="text-sm text-gray-300 mb-2">Overall preparation</div>
          <div className="text-5xl font-bold mb-2"><Pct value={perf.overall.overall} /></div>
          <ClassBadge value={perf.overall.classification} />
          <div className="text-xs text-gray-400 mt-3">
            {perf.overall.insufficientData ? 'Complete any assessment to get your score.' : perf.overall.missing.length ? `Based on ${4 - perf.overall.missing.length}/4 categories (not yet attempted: ${perf.overall.missing.join(', ')}).` : 'Weighted across all four categories.'}
          </div>
        </Card>
        {CAT.map((c) => {
          const s = perf.categories[c.key];
          return (
            <Link key={c.key} to={c.link} className={`${glass} p-6 hover:bg-white/10 transition-all`}>
              <div className="flex items-start justify-between mb-4">
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${c.color} flex items-center justify-center`}><c.icon className="w-5 h-5" /></div>
                <Change value={s.change} />
              </div>
              <div className="text-3xl font-bold mb-1"><Pct value={s.score} /></div>
              <div className="text-sm text-gray-400 mb-2">{c.label} · {s.attempts} attempt{s.attempts === 1 ? '' : 's'}</div>
              {s.score === null ? <span className="text-xs text-gray-500">No data yet — start now</span> : <ClassBadge value={s.classification} />}
            </Link>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div><h3 className="text-xl font-semibold">Progress (last 30 days)</h3><p className="text-sm text-gray-400">Average percentage per day by category</p></div>
            <TrendingUp className="w-5 h-5 text-green-400" />
          </div>
          {d.trend.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={d.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="date" stroke="var(--chart-axis)" tickFormatter={(v) => v.slice(5)} fontSize={12} />
                <YAxis stroke="var(--chart-axis)" domain={[0, 100]} unit="%" fontSize={12} />
                <Tooltip contentStyle={chartTooltip} formatter={(v: any) => `${v}%`} />
                <Legend />
                <Line type="monotone" dataKey="aptitude" stroke="#A78BFA" strokeWidth={2.5} connectNulls dot={{ r: 3 }} />
                <Line type="monotone" dataKey="technical" stroke="#60A5FA" strokeWidth={2.5} connectNulls dot={{ r: 3 }} />
                <Line type="monotone" dataKey="coding" stroke="#34D399" strokeWidth={2.5} connectNulls dot={{ r: 3 }} />
                <Line type="monotone" dataKey="interview" stroke="#F472B6" strokeWidth={2.5} connectNulls dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <Empty title="No progress data yet" text="Your chart appears after your first assessment." action={<Link to="/assessments" className={btnPrimary}>Take a test</Link>} />}
        </Card>

        <Card>
          <div className="flex items-center gap-3 mb-4"><FileText className="w-5 h-5 text-purple-400" /><h3 className="text-xl font-semibold">Resume score</h3></div>
          {perf.resumeScore ? (
            <>
              <div className="text-4xl font-bold mb-2"><Pct value={perf.resumeScore.score} /></div>
              <ClassBadge value={perf.resumeScore.classification} />
              <p className="text-xs text-gray-400 mt-3">Last analysed {fmtDate(perf.resumeScore.date)}. Kept separate from your assessment-based preparation score.</p>
            </>
          ) : <p className="text-sm text-gray-400 mb-4">Not analysed yet.</p>}
          <Link to="/resume-analyzer" className="mt-4 block text-center py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm">{perf.resumeScore ? 'Re-analyse resume' : 'Analyse my resume'}</Link>

          <div className="mt-6 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between mb-2"><span className="text-sm font-medium">Daily goal</span><span className="text-xs text-gray-400">{d.dailyGoal.practiceMinutes + d.dailyGoal.completedTaskMinutes}/{d.dailyGoal.targetMinutes} min</span></div>
            <Bar value={((d.dailyGoal.practiceMinutes + d.dailyGoal.completedTaskMinutes) / d.dailyGoal.targetMinutes) * 100} />
            <div className="text-xs text-gray-400 mt-2">{d.dailyGoal.completedTasks}/{d.dailyGoal.plannedTasks} planned tasks done today</div>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <h3 className="text-xl font-semibold mb-4">Recommended for you</h3>
            {d.recommendations.length ? (
              <div className="grid md:grid-cols-2 gap-3">
                {d.recommendations.map((r: any) => (
                  <Link key={r.title} to={r.link} className="p-4 rounded-xl bg-gradient-to-br from-purple-500/15 to-blue-500/15 border border-white/10 hover:border-purple-400/50 transition-all">
                    <div className="font-medium">{r.title}</div><div className="text-xs text-gray-400 mt-1">{r.reason}</div>
                  </Link>
                ))}
              </div>
            ) : <p className="text-sm text-gray-400">You're on track — keep practising!</p>}
          </Card>

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <h3 className="text-lg font-semibold mb-3 text-emerald-300">Strong topics</h3>
              {d.strongTopics.length ? d.strongTopics.map((t: any) => (
                <div key={t.topic + t.section} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{t.topic}</span><span className="text-gray-400">{t.accuracy}%</span></div><Bar value={t.accuracy} /></div>
              )) : <p className="text-sm text-gray-400">Answer at least 2 questions per topic with ≥ 80% accuracy to see strong topics.</p>}
            </Card>
            <Card>
              <h3 className="text-lg font-semibold mb-3 text-orange-300">Weak topics</h3>
              {d.weakTopics.length ? d.weakTopics.map((t: any) => (
                <Link key={t.topic + t.section} to={`/assessments?${new URLSearchParams({ category: t.category, section: t.section, topic: t.topic })}`} className="block mb-3 hover:opacity-80">
                  <div className="flex justify-between text-sm mb-1"><span>{t.topic}</span><span className="text-gray-400">{t.accuracy}%</span></div><Bar value={t.accuracy} />
                </Link>
              )) : <p className="text-sm text-gray-400">No weak topics identified yet (needs ≥ 2 answers per topic below 60%).</p>}
            </Card>
          </div>

          <Card>
            <div className="flex items-center justify-between mb-4"><h3 className="text-xl font-semibold">Recent assessments</h3><Link to="/analytics" className="text-sm text-purple-300 hover:text-purple-200">View analytics →</Link></div>
            {d.recentAssessments.length ? (
              <div className="space-y-3">
                {d.recentAssessments.map((t: any) => (
                  <Link key={t.id} to={`/assessments/${t.id}`} className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between hover:bg-white/10 transition-all">
                    <div><div className="font-medium">{t.title}</div><div className="text-sm text-gray-400">{fmtDate(t.submitted_at, true)} · {t.correct}/{t.correct + t.incorrect + t.unattempted} correct</div></div>
                    <div className="text-right"><div className="text-2xl font-bold"><Pct value={t.percentage} /></div><ClassBadge value={t.classification} /></div>
                  </Link>
                ))}
              </div>
            ) : <Empty title="No assessments yet" action={<Link to="/assessments" className={btnPrimary}>Start your first test</Link>} />}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20">
            <div className="flex items-center gap-3 mb-4"><Calendar className="w-6 h-6 text-purple-400" /><h3 className="text-xl font-semibold">Today's plan</h3></div>
            {d.todayTasks.length ? (
              <div className="space-y-2">
                {d.todayTasks.map((t: any) => (
                  <div key={t.id} className="flex items-start gap-3 p-3 rounded-lg bg-white/5 border border-white/10">
                    <button onClick={() => toggleTask(t.id, t.status === 'done')} aria-label={t.status === 'done' ? 'Mark as not done' : 'Mark as done'} className="mt-0.5">
                      {t.status === 'done' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <Circle className="w-5 h-5 text-gray-400" />}
                    </button>
                    <Link to={t.link || '/study-planner'} className={`flex-1 text-sm ${t.status === 'done' ? 'line-through text-gray-500' : ''}`}>{t.title}</Link>
                    <span className="text-xs px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 shrink-0">{t.minutes}m</span>
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-gray-300">No study plan for today.</p>}
            <Link to="/study-planner" className="mt-4 w-full py-2 rounded-lg bg-white/10 hover:bg-white/20 transition-all text-center block text-sm">{d.todayTasks.length ? 'View full schedule' : 'Create a study plan'}</Link>
          </Card>

          <Card>
            <div className="flex items-center gap-3 mb-4"><Award className="w-6 h-6 text-yellow-400" /><h3 className="text-xl font-semibold">Weekly challenges</h3></div>
            <div className="space-y-3">
              {g.challenges.map((c: any) => (
                <div key={c.key}><div className="flex justify-between text-sm mb-1"><span className={c.completed ? 'text-emerald-300' : ''}>{c.completed ? '✅ ' : ''}{c.title}</span><span className="text-gray-400">{c.progress}/{c.target}</span></div><Bar value={(c.progress / c.target) * 100} /></div>
              ))}
            </div>
            <div className="mt-5 pt-4 border-t border-white/10">
              <div className="text-sm font-medium mb-2">Badges ({g.badges.length}/{g.allBadges.length})</div>
              <div className="flex flex-wrap gap-2">
                {g.allBadges.map((b: any) => <span key={b.key} title={`${b.name}: ${b.desc}`} className={`text-2xl ${b.earned ? '' : 'grayscale opacity-25'}`}>{b.icon}</span>)}
              </div>
            </div>
          </Card>

          <Card>
            <h3 className="text-xl font-semibold mb-4">Recent activity</h3>
            {d.recentActivity.length ? d.recentActivity.map((a: any, i: number) => (
              <div key={i} className="flex justify-between gap-3 py-2 border-b border-white/5 last:border-0 text-sm">
                <div><div>{a.description}</div><div className="text-xs text-gray-500">{fmtDate(a.created_at, true)}</div></div>
                {a.xp > 0 && <span className="text-xs text-yellow-300 shrink-0">+{a.xp} XP</span>}
              </div>
            )) : <p className="text-sm text-gray-400">Your activity will appear here.</p>}
          </Card>
        </div>
      </div>
    </Shell>
  );
}
