import { useState } from 'react';
import { Link } from 'react-router';
import { Compass, Target, Lightbulb, Rocket, TrendingUp } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Bar, Badge, Pct, TabBar, useApi, selectCls, btnPrimary } from './kit';

export function CareerPage() {
  const [tab, setTab] = useState<'career' | 'gap'>('career');
  return (
    <Shell>
      <PageHeader title="Career & Skill Gap" subtitle="Job-role readiness from your skills, resume and assessment results" />
      <TabBar<"career" | "gap"> value={tab} onChange={setTab} tabs={[{ key: 'career', label: 'Career recommendations' }, { key: 'gap', label: 'Skill gap analysis' }]} />
      {tab === 'career' ? <Careers /> : <SkillGap />}
    </Shell>
  );
}

function Careers() {
  const { data, loading, error } = useApi<any>('/career');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="space-y-6">
      {data.insufficientData && (
        <Card className="border-yellow-500/30"><p className="text-sm text-yellow-100">We don't have enough information yet. Add your skills in your <Link to="/profile" className="underline">profile</Link>, analyse your <Link to="/resume-analyzer" className="underline">resume</Link> or take a few assessments — recommendations are based only on this evidence.</p></Card>
      )}
      {data.target && (
        <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20">
          <div className="flex flex-wrap justify-between gap-4 items-center mb-4">
            <div><div className="text-sm text-gray-300">Your target role</div><div className="text-2xl font-bold">{data.target.role}</div></div>
            <div className="text-right"><div className="text-sm text-gray-300">Readiness</div><div className="text-4xl font-bold"><Pct value={data.target.readiness} /></div></div>
          </div>
          <Breakdown r={data.target} />
        </Card>
      )}
      <h3 className="text-xl font-semibold">Best-matching roles</h3>
      <div className="grid md:grid-cols-2 gap-6">
        {data.recommendations.map((r: any, i: number) => (
          <Card key={r.role}>
            <div className="flex justify-between items-start mb-3">
              <div><div className="text-xs text-gray-400">#{i + 1}{r.interestMatch ? ' · matches your interests' : ''}</div><div className="text-xl font-semibold">{r.role}</div></div>
              <div className="text-3xl font-bold"><Pct value={r.readiness} /></div>
            </div>
            <Bar value={r.readiness} className="mb-4" />
            <Breakdown r={r} />
            {r.technologies.length > 0 && <div className="mt-4"><div className="text-sm text-gray-300 mb-2 flex items-center gap-1"><Lightbulb className="w-4 h-4" /> Technologies to learn</div><div className="flex flex-wrap gap-2">{r.technologies.map((t: string) => <Badge key={t} className="text-orange-200 border-orange-500/30">{t}</Badge>)}</div></div>}
            <div className="mt-4"><div className="text-sm text-gray-300 mb-1 flex items-center gap-1"><Rocket className="w-4 h-4" /> Suggested projects</div><ul className="text-sm text-gray-400 list-disc pl-5 space-y-1">{r.projects.map((p: string) => <li key={p}>{p}</li>)}</ul></div>
          </Card>
        ))}
      </div>
      <Card>
        <h3 className="font-semibold mb-3">All roles</h3>
        <div className="grid md:grid-cols-2 gap-x-8">{data.all.map((r: any) => <div key={r.role} className="mb-2"><div className="flex justify-between text-sm"><span>{r.role}</span><span className="text-gray-400">{r.readiness}%</span></div><Bar value={r.readiness} /></div>)}</div>
        <p className="text-xs text-gray-500 mt-4">{data.method} Readiness = skill match 50%, relevant technical subjects 25%, coding ~15% (scaled by how much the role needs coding), aptitude & interview 10% — using only evidence you have; missing evidence is excluded rather than counted as zero.</p>
      </Card>
    </div>
  );
}

function Breakdown({ r }: { r: any }) {
  return (
    <div className="space-y-2">
      {r.parts.map((p: any) => <div key={p.key} className="flex items-center gap-3 text-sm"><span className="w-48 text-gray-300">{p.label}</span><div className="flex-1"><Bar value={p.value} /></div><span className="w-14 text-right">{p.value}%</span></div>)}
      <div className="text-xs text-gray-500">Evidence coverage: {r.evidenceCoverage}% of readiness factors available.</div>
    </div>
  );
}

function SkillGap() {
  const { data: opts } = useApi<any>('/profile/options');
  const [role, setRole] = useState('');
  const { data, loading, error } = useApi<any>(`/skill-gap${role ? `?role=${encodeURIComponent(role)}` : ''}`);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const t = data.tracking;
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><Compass className="w-6 h-6 text-purple-300" /><div><div className="text-sm text-gray-400">Analysing against</div><div className="text-xl font-semibold">{data.role}</div></div></div>
        <select className={`${selectCls} w-auto`} value={role || data.role} onChange={(e) => setRole(e.target.value)} aria-label="Role">{(opts?.roles || []).map((r: string) => <option key={r}>{r}</option>)}</select>
      </Card>
      <div className="grid lg:grid-cols-3 gap-6">
        <Card>
          <div className="text-sm text-gray-400">Skill match</div>
          <div className="text-4xl font-bold mb-2">{data.skillMatch.percentage}%</div>
          <Bar value={data.skillMatch.percentage} />
          <div className="text-xs text-gray-500 mt-2">From {data.skills.all.length} skills ({data.skills.declared.length} in profile, {data.skills.fromResume.length} from resume)</div>
        </Card>
        <Card className="lg:col-span-2">
          <div className="text-sm text-emerald-300 mb-2">Skills you have for this role</div>
          <div className="flex flex-wrap gap-2 mb-4">{[...data.skillMatch.matchedCore, ...data.skillMatch.matchedExtra].map((s: string) => <Badge key={s} className="text-emerald-200 border-emerald-500/30">{s}</Badge>)}{!data.skillMatch.matchedCore.length && !data.skillMatch.matchedExtra.length && <span className="text-sm text-gray-500">None yet</span>}</div>
          <div className="text-sm text-orange-300 mb-2">Missing skills</div>
          <div className="flex flex-wrap gap-2">{[...data.skillMatch.missingCore, ...data.skillMatch.missingGroups].map((s: string) => <Badge key={s} className="text-orange-200 border-orange-500/30">{s}</Badge>)}{data.skillMatch.missingExtra.map((s: string) => <Badge key={s} className="text-gray-300 border-white/10">{s}</Badge>)}</div>
        </Card>
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <h3 className="font-semibold mb-3 flex items-center gap-2"><Target className="w-5 h-5" /> Improvement plan</h3>
          {data.plan.length ? data.plan.map((p: any, i: number) => (
            <div key={i} className="flex items-start gap-3 py-2 border-b border-white/5 last:border-0">
              <Badge className={p.priority === 'High' ? 'text-red-200 border-red-500/30' : p.priority === 'Medium' ? 'text-yellow-200 border-yellow-500/30' : 'text-gray-300 border-white/10'}>{p.priority}</Badge>
              <div><div className="text-sm">{p.item}</div><div className="text-xs text-gray-500">{p.why}</div></div>
            </div>
          )) : <p className="text-sm text-gray-400">No gaps detected for this role.</p>}
          <Link to="/study-planner" className={`${btnPrimary} mt-4`}>Turn this into a study plan</Link>
        </Card>
        <div className="space-y-6">
          <Card>
            <h3 className="font-semibold mb-3">Weak subjects & topics</h3>
            {data.weakSubjects.map((s: any) => <div key={s.subject} className="mb-2"><div className="flex justify-between text-sm"><span>{s.subject}</span><span className="text-gray-400">{s.accuracy === null ? 'not assessed' : `${s.accuracy}%`}</span></div>{s.accuracy !== null && <Bar value={s.accuracy} />}</div>)}
            {data.weakAptitude.map((s: any) => <div key={s.topic} className="mb-2"><div className="flex justify-between text-sm"><span>{s.topic} <span className="text-xs text-gray-500">(aptitude)</span></span><span className="text-gray-400">{s.accuracy}%</span></div><Bar value={s.accuracy} /></div>)}
            {!data.weakSubjects.length && !data.weakAptitude.length && <p className="text-sm text-gray-400">No weak areas detected.</p>}
          </Card>
          <Card>
            <h3 className="font-semibold mb-3 flex items-center gap-2"><TrendingUp className="w-5 h-5" /> Skill development since {t.since}</h3>
            <div className="text-sm mb-1">Skill match: {t.skillMatchFrom ?? '—'}% → <b>{t.skillMatchNow}%</b></div>
            <div className="text-sm mb-3">Overall preparation: {t.overallFrom ?? '—'}{t.overallFrom !== null ? '%' : ''} → <b>{t.overallNow ?? '—'}{t.overallNow !== null ? '%' : ''}</b></div>
            {t.subjects.filter((s: any) => s.change !== null).map((s: any) => <div key={s.subject} className="flex justify-between text-sm py-1"><span>{s.subject}</span><span className={s.change >= 0 ? 'text-emerald-300' : 'text-red-300'}>{s.from}% → {s.to}% ({s.change >= 0 ? '+' : ''}{s.change})</span></div>)}
            <p className="text-xs text-gray-500 mt-2">A snapshot is saved each day you open this page, so improvements accumulate over time.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
