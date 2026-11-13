import { useState } from 'react';
import { Trophy, Medal, Award, Flame, Zap } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, TabBar, useApi, Bar } from './kit';

export function Leaderboard() {
  const [period, setPeriod] = useState<'all' | 'weekly'>('all');
  const { data, loading, error } = useApi<any>(`/leaderboard?period=${period}`);
  const { data: g } = useApi<any>('/gamification');
  const icon = (r: number) => (r === 1 ? <Trophy className="w-6 h-6 text-yellow-400" /> : r === 2 ? <Medal className="w-6 h-6 text-gray-300" /> : r === 3 ? <Award className="w-6 h-6 text-orange-400" /> : <span className="w-6 text-center text-gray-400 font-semibold">{r}</span>);

  return (
    <Shell>
      <PageHeader title="Leaderboard" subtitle="Ranked by XP earned from completed assessments, coding, interviews and study tasks" />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TabBar<"all" | "weekly"> value={period} onChange={setPeriod} tabs={[{ key: 'all', label: 'All time' }, { key: 'weekly', label: 'This week' }]} />
          <Card>
            {loading ? <Loading /> : error ? <ErrorBox error={error} /> : !data.leaders.length ? <Empty title="No rankings yet" text="Complete activities to earn XP and appear here." /> : (
              <div className="space-y-2">
                {data.leaders.map((s: any) => (
                  <div key={s.id} className={`flex items-center gap-4 p-4 rounded-xl border ${s.isMe ? 'bg-gradient-to-r from-purple-600/30 to-blue-600/30 border-purple-500/50' : 'bg-white/5 border-white/10'}`}>
                    <div className="w-8 flex justify-center">{icon(s.rank)}</div>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center font-semibold">{s.name[0]}</div>
                    <div className="flex-1 min-w-0"><div className="font-medium truncate">{s.name}{s.isMe && ' (you)'}</div><div className="text-xs text-gray-400 truncate">{s.college || '—'} · {s.tests} tests · avg {s.avgScore ?? '—'}{s.avgScore !== null ? '%' : ''} · {s.badges} badges</div></div>
                    <div className="hidden sm:flex items-center gap-1 text-orange-300 text-sm"><Flame className="w-4 h-4" />{s.streak}</div>
                    <div className="text-right"><div className="font-bold">{s.xp}</div><div className="text-xs text-gray-400">XP</div></div>
                  </div>
                ))}
              </div>
            )}
            {data && !data.leaders.some((x: any) => x.isMe) && <p className="text-sm text-gray-400 mt-4">{data.myRank ? `Your rank: #${data.myRank}` : 'Earn XP to get ranked.'}</p>}
            <p className="text-xs text-gray-500 mt-4">Only first names and initials are shown to protect privacy.</p>
          </Card>
        </div>
        <div className="space-y-6">
          {g && (
            <>
              <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20">
                <div className="flex items-center gap-2 mb-2"><Zap className="w-5 h-5 text-yellow-300" /><span className="font-semibold">Level {g.level}</span></div>
                <div className="text-3xl font-bold mb-2">{g.xp} XP</div>
                <Bar value={((g.xp % 250) / 250) * 100} />
                <div className="text-xs text-gray-400 mt-2">{g.nextLevelXp - g.xp} XP to level {g.level + 1}{g.nextMilestone ? ` · next milestone ${g.nextMilestone} XP` : ''}</div>
                <div className="text-sm mt-3 flex items-center gap-2"><Flame className="w-4 h-4 text-orange-400" /> {g.streak}-day streak (best {g.bestStreak})</div>
              </Card>
              <Card>
                <h3 className="font-semibold mb-3">Weekly challenges</h3>
                {g.challenges.map((c: any) => <div key={c.key} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{c.completed ? '✅ ' : ''}{c.title}</span><span className="text-gray-400">{c.progress}/{c.target}</span></div><Bar value={(c.progress / c.target) * 100} /></div>)}
              </Card>
              <Card>
                <h3 className="font-semibold mb-3">Achievements</h3>
                <div className="grid grid-cols-2 gap-2">{g.allBadges.map((b: any) => <div key={b.key} title={b.desc} className={`p-2 rounded-xl border text-center ${b.earned ? 'border-yellow-500/30 bg-yellow-500/10' : 'border-white/5 opacity-40'}`}><div className="text-2xl">{b.icon}</div><div className="text-xs">{b.name}</div></div>)}</div>
              </Card>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
