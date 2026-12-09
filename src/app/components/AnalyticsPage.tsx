import { useState } from 'react';
import { Link } from 'react-router';
import { Download, FileSpreadsheet, Clock, CheckCircle, XCircle, MinusCircle } from 'lucide-react';
import { LineChart, Line, BarChart, Bar as RBar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Pct, ClassBadge, Bar, Change, TabBar, useApi, btnGhost, btnPrimary, chartTooltip, fmtDate, fmtDuration } from './kit';
import { download } from '../lib/api';

export function AnalyticsPage() {
  const { data, loading, error } = useApi<any>('/analytics');
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [dl, setDl] = useState<string | null>(null);
  const [dlErr, setDlErr] = useState<string | null>(null);
  const get = async (p: string, name: string) => { setDl(p); setDlErr(null); try { await download(p, name); } catch (e: any) { setDlErr(e.message); } finally { setDl(null); } };

  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;
  const perf = data.performance;
  const cats = ['aptitude', 'technical', 'coding', 'interview'] as const;
  const rep = data[period];
  const pie = [{ name: 'Correct', value: data.answers.correct, c: '#34D399' }, { name: 'Incorrect', value: data.answers.incorrect, c: '#F87171' }, { name: 'Unattempted', value: data.answers.unattempted, c: '#6B7280' }];
  const topicChart = data.topics.filter((t: any) => t.accuracy !== null).slice(0, 12).map((t: any) => ({ topic: t.topic.length > 18 ? `${t.topic.slice(0, 17)}…` : t.topic, accuracy: t.accuracy }));

  return (
    <Shell>
      <PageHeader title="Performance Analytics" subtitle="All figures come from your saved attempts"
        actions={<>
          <button className={btnGhost} disabled={!!dl} onClick={() => get('/analytics/report?period=weekly', 'prepai-weekly.html')}><Download className="w-4 h-4" /> Weekly report</button>
          <button className={btnGhost} disabled={!!dl} onClick={() => get('/analytics/report?period=monthly', 'prepai-monthly.html')}><Download className="w-4 h-4" /> Monthly report</button>
          <button className={btnPrimary} disabled={!!dl} onClick={() => get('/analytics/report?period=all', 'prepai-report.html')}><Download className="w-4 h-4" /> Full report</button>
          <button className={btnGhost} disabled={!!dl} onClick={() => get('/analytics/report?format=csv', 'prepai-attempts.csv')}><FileSpreadsheet className="w-4 h-4" /> CSV</button>
        </>} />
      {dlErr && <div className="mb-4"><ErrorBox error={dlErr} /></div>}

      <div className="grid md:grid-cols-5 gap-6 mb-8">
        <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20">
          <div className="text-sm text-gray-300">Preparation readiness</div>
          <div className="text-4xl font-bold my-2"><Pct value={perf.overall.overall} /></div>
          <ClassBadge value={perf.overall.classification} />
          <div className="text-xs text-gray-400 mt-2">{perf.overall.insufficientData ? 'Insufficient assessment data' : `Weights used: ${Object.entries(perf.overall.normalizedWeights).map(([k, v]) => `${k} ${v}%`).join(', ')}`}</div>
        </Card>
        {cats.map((c) => {
          const s = perf.categories[c];
          return (
            <Card key={c}>
              <div className="text-sm text-gray-400 capitalize">{c}</div>
              <div className="text-3xl font-bold my-1"><Pct value={s.score} /></div>
              <div className="flex flex-wrap gap-2 items-center mb-2"><ClassBadge value={s.classification} /><Change value={s.change} /></div>
              <div className="text-xs text-gray-500">Attempts {s.attempts} · avg <Pct value={s.average} /> · best <Pct value={s.best} /></div>
              <div className="text-xs text-gray-500">Latest <Pct value={s.latest} /> · previous <Pct value={s.previous} /></div>
            </Card>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2">
          <h3 className="text-lg font-semibold mb-4">Performance over time (90 days)</h3>
          {data.trend.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.trend}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis dataKey="date" stroke="var(--chart-axis)" tickFormatter={(v) => v.slice(5)} fontSize={12} /><YAxis domain={[0, 100]} stroke="var(--chart-axis)" unit="%" fontSize={12} /><Tooltip contentStyle={chartTooltip} /><Legend />
                <Line dataKey="aptitude" stroke="#A78BFA" strokeWidth={2.5} connectNulls /><Line dataKey="technical" stroke="#60A5FA" strokeWidth={2.5} connectNulls /><Line dataKey="coding" stroke="#34D399" strokeWidth={2.5} connectNulls /><Line dataKey="interview" stroke="#F472B6" strokeWidth={2.5} connectNulls /><Line dataKey="revision" stroke="#FBBF24" strokeWidth={2} connectNulls strokeDasharray="4 3" />
              </LineChart>
            </ResponsiveContainer>
          ) : <Empty title="No data yet" action={<Link to="/assessments" className={btnPrimary}>Take an assessment</Link>} />}
        </Card>
        <Card>
          <h3 className="text-lg font-semibold mb-4">Answer statistics (MCQ)</h3>
          {data.answers.correct + data.answers.incorrect + data.answers.unattempted > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={180}><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>{pie.map((p) => <Cell key={p.name} fill={p.c} />)}</Pie><Tooltip contentStyle={chartTooltip} /></PieChart></ResponsiveContainer>
              <div className="grid grid-cols-3 text-center text-sm">
                <div><CheckCircle className="w-4 h-4 mx-auto text-emerald-400" />{data.answers.correct}</div><div><XCircle className="w-4 h-4 mx-auto text-red-400" />{data.answers.incorrect}</div><div><MinusCircle className="w-4 h-4 mx-auto text-gray-400" />{data.answers.unattempted}</div>
              </div>
            </>
          ) : <p className="text-sm text-gray-400">No answers yet.</p>}
          <div className="mt-5 pt-4 border-t border-white/10 space-y-1 text-sm">
            <div className="flex items-center gap-2 font-medium mb-1"><Clock className="w-4 h-4" /> Time management</div>
            <div className="flex justify-between"><span className="text-gray-400">Avg per question</span><span>{fmtDuration(data.time.avgPerQuestionSec)}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Avg on correct answers</span><span>{fmtDuration(data.time.avgCorrectSec)}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Avg on wrong answers</span><span>{fmtDuration(data.time.avgWrongSec)}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Avg test completion</span><span>{fmtDuration(data.time.avgTestSec)}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Total practice time</span><span>{fmtDuration(data.time.totalPracticeSec)}</span></div>
            {data.time.avgWrongSec > 0 && data.time.avgCorrectSec > 0 && data.time.avgWrongSec > data.time.avgCorrectSec * 1.5 ? <p className="text-xs text-orange-200 mt-2">You spend much longer on questions you get wrong — consider skipping and returning to hard questions.</p> : null}
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <Card>
          <h3 className="text-lg font-semibold mb-4">Topic-wise accuracy (weakest first)</h3>
          {topicChart.length ? (
            <ResponsiveContainer width="100%" height={Math.max(220, topicChart.length * 30)}>
              <BarChart data={topicChart} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" /><XAxis type="number" domain={[0, 100]} stroke="var(--chart-axis)" unit="%" /><YAxis type="category" dataKey="topic" stroke="var(--chart-axis)" width={130} fontSize={12} /><Tooltip contentStyle={chartTooltip} /><RBar dataKey="accuracy" fill="#8B5CF6" radius={[0, 6, 6, 0]} /></BarChart>
            </ResponsiveContainer>
          ) : <p className="text-sm text-gray-400">No topic data yet.</p>}
        </Card>
        <Card>
          <TabBar<"weekly" | "monthly"> value={period} onChange={setPeriod} tabs={[{ key: 'weekly', label: 'This week' }, { key: 'monthly', label: 'Last 30 days' }]} />
          <div className="grid grid-cols-2 gap-3 mb-4">
            {Object.entries(rep.summary).map(([k, v]: any) => <div key={k} className="p-3 rounded-xl bg-white/5 border border-white/10"><div className="text-xs text-gray-400 capitalize">{k}</div><div className="font-semibold">{v.attempts} attempts</div><div className="text-xs text-gray-400">avg <Pct value={v.average} /> · best <Pct value={v.best} /></div></div>)}
          </div>
          <div className="text-sm text-gray-300">Study-plan tasks: {rep.tasks.done}/{rep.tasks.total} · XP earned: {rep.xpEarned}</div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <Card><h3 className="font-semibold text-emerald-300 mb-3">Strong topics</h3>{data.strong.length ? data.strong.slice(0, 8).map((t: any) => <div key={t.section + t.topic} className="mb-2"><div className="flex justify-between text-sm"><span>{t.topic} <span className="text-xs text-gray-500">{t.section}</span></span><span>{t.accuracy}%</span></div><Bar value={t.accuracy} /></div>) : <p className="text-sm text-gray-400">None yet.</p>}</Card>
        <Card><h3 className="font-semibold text-orange-300 mb-3">Weak topics — recommended practice</h3>{data.weak.length ? data.weak.slice(0, 8).map((t: any) => <Link key={t.section + t.topic} to={`/assessments?${new URLSearchParams({ category: t.category, section: t.section, topic: t.topic })}`} className="block mb-2 hover:opacity-80"><div className="flex justify-between text-sm"><span>{t.topic} <span className="text-xs text-gray-500">{t.section}</span></span><span>{t.accuracy}% · {t.attempted} answered</span></div><Bar value={t.accuracy} /></Link>) : <p className="text-sm text-gray-400">None identified.</p>}</Card>
      </div>

      <Card>
        <h3 className="text-lg font-semibold mb-4">Recent attempts</h3>
        {!data.history.length ? <Empty title="No attempts yet" /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-gray-400 border-b border-white/10"><th className="py-2">Test</th><th>Date</th><th>Time</th><th>Score</th><th>Result</th></tr></thead>
            <tbody>{data.history.map((h: any) => <tr key={h.id} className="border-b border-white/5"><td className="py-2"><Link to={`/assessments/${h.id}`} className="hover:text-purple-300">{h.title}</Link></td><td className="text-gray-400">{fmtDate(h.submitted_at, true)}</td><td className="text-gray-400">{fmtDuration(h.time_taken_sec)}</td><td className="font-semibold"><Pct value={h.percentage} /></td><td><ClassBadge value={h.classification} /></td></tr>)}</tbody></table></div>
        )}
        <p className="text-xs text-gray-500 mt-4">{data.scoring.formula} Category scores average your latest {data.scoring.window} attempts.</p>
      </Card>
    </Shell>
  );
}
