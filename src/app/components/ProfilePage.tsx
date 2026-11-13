import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Save, Loader2, X, Plus, KeyRound, FileText } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Bar, Toast, useApi, btnPrimary, btnGhost, input, selectCls, fmtDate } from './kit';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

function ChipInput({ label, value, onChange, suggestions }: { label: string; value: string[]; onChange: (v: string[]) => void; suggestions: string[] }) {
  const [text, setText] = useState('');
  const add = (s: string) => { const t = s.trim(); if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]); setText(''); };
  const listId = `dl-${label.replace(/\W/g, '')}`;
  return (
    <div>
      <div className="text-sm text-gray-300 mb-1">{label}</div>
      <div className="flex flex-wrap gap-2 mb-2">{value.map((v) => <span key={v} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-500/30 text-sm">{v}<button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${v}`}><X className="w-3.5 h-3.5" /></button></span>)}</div>
      <div className="flex gap-2">
        <input list={listId} className={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); } }} placeholder="Type and press Enter" />
        <datalist id={listId}>{suggestions.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
        <button type="button" onClick={() => add(text)} className={btnGhost} aria-label={`Add ${label}`}><Plus className="w-4 h-4" /></button>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { refresh } = useAuth();
  const { data, loading, error, setData } = useApi<any>('/profile');
  const { data: opts } = useApi<any>('/profile/options');
  const { data: g } = useApi<any>('/gamification');
  const { data: act } = useApi<any>('/profile/activity');
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => { if (data && !form) setForm({ name: data.user.name, ...data.profile }); }, [data, form]);

  const save = async () => {
    setSaving(true); setErr(null);
    const body: any = {};
    for (const k of ['name', 'phone', 'college', 'degree', 'branch', 'graduation_year', 'cgpa', 'technical_skills', 'programming_languages', 'soft_skills', 'career_interests', 'target_role', 'linkedin', 'github', 'bio', 'daily_goal_minutes']) {
      const v = form[k];
      body[k] = v === '' ? null : v;
    }
    try { const r = await api('/profile', { method: 'PUT', body }); setData(r); setToast('Profile saved'); refresh(); } catch (e: any) { setErr(e.message); } finally { setSaving(false); }
  };
  const changePw = async () => {
    setErr(null);
    try { await api('/auth/change-password', { body: pw }); setPw({ currentPassword: '', newPassword: '' }); setToast('Password changed'); } catch (e: any) { setErr(e.message); }
  };

  if (loading || !form) return <Shell>{error ? <ErrorBox error={error} /> : <Loading />}</Shell>;
  const f = (k: string) => ({ value: form[k] ?? '', onChange: (e: any) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <Shell>
      <Toast message={toast} onClose={() => setToast(null)} />
      <PageHeader title="My Profile" subtitle={`${data.user.email} · member since ${fmtDate(data.user.created_at)}`} actions={<button onClick={save} disabled={saving} className={btnPrimary}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save profile</button>} />
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <div className="flex justify-between items-center mb-2"><h3 className="text-lg font-semibold">Profile completion</h3><span className="text-sm">{data.completion}%</span></div>
            <Bar value={data.completion} />
          </Card>
          <Card>
            <h3 className="text-lg font-semibold mb-4">Personal & education</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <label><span className="text-sm text-gray-300">Full name</span><input className={input} {...f('name')} /></label>
              <label><span className="text-sm text-gray-300">Phone</span><input className={input} {...f('phone')} /></label>
              <label><span className="text-sm text-gray-300">College / university</span><input className={input} {...f('college')} /></label>
              <label><span className="text-sm text-gray-300">Degree</span><input className={input} placeholder="B.Tech, B.E., MCA…" {...f('degree')} /></label>
              <label><span className="text-sm text-gray-300">Branch / specialisation</span><input className={input} placeholder="Computer Science" {...f('branch')} /></label>
              <label><span className="text-sm text-gray-300">Graduation year</span><input type="number" className={input} {...f('graduation_year')} /></label>
              <label><span className="text-sm text-gray-300">CGPA (out of 10)</span><input type="number" step="0.01" min={0} max={10} className={input} {...f('cgpa')} /></label>
              <label><span className="text-sm text-gray-300">Daily study goal (minutes)</span><input type="number" min={10} max={600} className={input} {...f('daily_goal_minutes')} /></label>
              <label><span className="text-sm text-gray-300">LinkedIn</span><input className={input} {...f('linkedin')} /></label>
              <label><span className="text-sm text-gray-300">GitHub</span><input className={input} {...f('github')} /></label>
            </div>
            <label className="block mt-4"><span className="text-sm text-gray-300">About you</span><textarea className={`${input} h-24`} maxLength={1000} {...f('bio')} /></label>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold mb-4">Skills & career goals</h3>
            <div className="space-y-5">
              <label className="block"><span className="text-sm text-gray-300">Target job role</span><select className={selectCls} {...f('target_role')}><option value="">Select a role…</option>{(opts?.roles || []).map((r: string) => <option key={r}>{r}</option>)}</select></label>
              <ChipInput label="Programming languages" value={form.programming_languages || []} onChange={(v) => setForm({ ...form, programming_languages: v })} suggestions={opts?.languages || []} />
              <ChipInput label="Technical skills" value={form.technical_skills || []} onChange={(v) => setForm({ ...form, technical_skills: v })} suggestions={opts?.technicalSkills || []} />
              <ChipInput label="Soft skills" value={form.soft_skills || []} onChange={(v) => setForm({ ...form, soft_skills: v })} suggestions={opts?.softSkills || []} />
              <ChipInput label="Career interests" value={form.career_interests || []} onChange={(v) => setForm({ ...form, career_interests: v })} suggestions={opts?.interests || []} />
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <div className="flex items-center gap-2 mb-2"><FileText className="w-5 h-5 text-purple-300" /><h3 className="font-semibold">Resume</h3></div>
            <p className="text-sm text-gray-400 mb-3">{data.hasResume ? 'Your resume is uploaded. Upload new versions and see analysis history in the Resume Analyzer.' : 'No resume uploaded yet.'}</p>
            <Link to="/resume-analyzer" className={btnGhost}>{data.hasResume ? 'Manage resumes' : 'Upload resume'}</Link>
          </Card>
          {g && (
            <Card>
              <h3 className="font-semibold mb-2">Achievements</h3>
              <div className="text-sm text-gray-400 mb-3">{g.xp} XP · Level {g.level} · best streak {g.bestStreak} days</div>
              <div className="grid grid-cols-3 gap-2">{g.allBadges.map((b: any) => <div key={b.key} title={`${b.name}: ${b.desc}`} className={`text-center p-2 rounded-xl ${b.earned ? 'bg-yellow-500/10 border border-yellow-500/30' : 'opacity-30'}`}><div className="text-2xl">{b.icon}</div><div className="text-[10px] leading-tight">{b.name}</div></div>)}</div>
            </Card>
          )}
          <Card>
            <div className="flex items-center gap-2 mb-3"><KeyRound className="w-5 h-5 text-purple-300" /><h3 className="font-semibold">Change password</h3></div>
            <input type="password" className={`${input} mb-2`} placeholder="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" />
            <input type="password" className={`${input} mb-3`} placeholder="New password (8+ chars, letters & numbers)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" />
            <button onClick={changePw} disabled={!pw.currentPassword || pw.newPassword.length < 8} className={btnGhost}>Update password</button>
          </Card>
          <Card>
            <h3 className="font-semibold mb-3">Activity history</h3>
            <div className="max-h-80 overflow-y-auto">{act?.activities?.length ? act.activities.map((a: any, i: number) => <div key={i} className="py-2 border-b border-white/5 text-sm"><div>{a.description}</div><div className="text-xs text-gray-500">{fmtDate(a.created_at, true)}{a.xp ? ` · +${a.xp} XP` : ''}</div></div>) : <p className="text-sm text-gray-400">No activity yet.</p>}</div>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
