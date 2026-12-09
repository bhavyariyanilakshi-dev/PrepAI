import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Upload, FileText, CheckCircle, AlertCircle, Loader2, Trash2, Sparkles, Video, History, Download } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, PageHeader, Loading, ErrorBox, Empty, Pct, ClassBadge, Bar, Badge, useApi, btnPrimary, btnGhost, selectCls, input, fmtDate, BadgeToasts } from './kit';
import { api, download, uploadWithProgress } from '../lib/api';

export function ResumeAnalyzer() {
  const { data, loading, error, reload } = useApi<any>('/resume');
  const { data: opts } = useApi<any>('/profile/options');
  const { data: prof } = useApi<any>('/profile');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [role, setRole] = useState('');
  const [jd, setJd] = useState('');
  const [analysis, setAnalysis] = useState<any>(null);
  const [questions, setQuestions] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const resumes = data?.resumes || [];
  const current = selected ?? resumes[0]?.id ?? null;
  const targetRole = role || prof?.profile?.target_role || '';

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setErr(null); setNotice(null);
    if (/\.doc$/i.test(file.name)) return setErr('Legacy .doc files are not supported — save the resume as .docx or PDF and upload again.');
    if (!/\.(pdf|docx)$/i.test(file.name)) return setErr('Please upload a PDF (.pdf) or Word (.docx) file.');
    if (!file.size) return setErr('The file is empty.');
    if (file.size > 5 * 1024 * 1024) return setErr('File is larger than 5 MB.');
    setUploading(true); setProgress(0);
    try {
      const fd = new FormData(); fd.append('resume', file);
      const r = await uploadWithProgress<any>('/resume/upload', fd, setProgress);
      setSelected(r.resume.id); reload();
      setNotice(r.resume.replacesVersion
        ? `Uploaded as version ${r.resume.version}; it is now your current resume (version ${r.resume.replacesVersion} is kept in history).`
        : `Uploaded ${r.resume.filename} (${r.resume.characters.toLocaleString()} characters of text extracted).`);
      await analyze(r.resume.id);
    } catch (e: any) { setErr(e.message); } finally { setUploading(false); }
  };

  const analyze = async (id = current) => {
    if (!id) return;
    setAnalyzing(true); setErr(null); setQuestions(null);
    try {
      const r = await api(`/resume/${id}/analyze`, { body: { targetRole: targetRole || null, jobDescription: jd.trim() || null } });
      setAnalysis(r); reload();
    } catch (e: any) { setErr(e.message); } finally { setAnalyzing(false); }
  };

  const openAnalysis = async (aid: number) => { try { setAnalysis(await api(`/resume/analyses/${aid}`)); setQuestions(null); window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e: any) { setErr(e.message); } };
  const remove = async (id: number) => { if (!confirm('Delete this resume version and its analyses?')) return; await api(`/resume/${id}`, { method: 'DELETE' }); if (selected === id) setSelected(null); reload(); };
  const loadQuestions = async () => { try { setQuestions(await api(`/resume/${analysis.resume.id}/questions`)); } catch (e: any) { setErr(e.message); } };

  if (loading) return <Shell><Loading /></Shell>;
  if (error) return <Shell><ErrorBox error={error} /></Shell>;
  const res = analysis?.result;

  return (
    <Shell>
      <BadgeToasts badges={analysis?.badges} />
      <PageHeader title="AI Resume Analyzer" subtitle="Skill extraction, structure and completeness checks, job-role compatibility and job-description matching" />
      {err && <div className="mb-4"><ErrorBox error={err} /></div>}
      {notice && !err && <div className="mb-4 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 text-sm flex items-center gap-2" role="status"><CheckCircle className="w-4 h-4" />{notice}</div>}
      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="lg:col-span-2">
          <div onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files[0]); }}
            className={`p-8 rounded-2xl border-2 border-dashed transition-all text-center ${dragging ? 'border-purple-500 bg-purple-500/10' : 'border-white/20'}`}>
            {uploading ? <Loader2 className="w-12 h-12 mx-auto animate-spin text-purple-400" /> : <Upload className="w-12 h-12 mx-auto text-purple-400 mb-3" />}
            <h3 className="text-xl font-semibold mb-1">{uploading ? (progress < 100 ? `Uploading… ${progress}%` : 'Extracting text…') : resumes.length ? 'Replace your resume' : 'Upload your resume'}</h3>
            <p className="text-gray-400 text-sm mb-4">Drag and drop, or choose a file · PDF or DOCX · max 5 MB{resumes.length ? ' · the new file becomes your current version; older versions stay in history' : ''}</p>
            {uploading && <div className="max-w-xs mx-auto mb-4 h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress"><div className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all" style={{ width: `${progress}%` }} /></div>}
            <input ref={fileRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className={btnPrimary}>{resumes.length ? 'Choose a new file' : 'Choose file'}</button>
          </div>
          <div className="grid md:grid-cols-2 gap-4 mt-6">
            <label className="block"><span className="text-sm text-gray-300">Target job role</span>
              <select className={selectCls} value={targetRole} onChange={(e) => setRole(e.target.value)}><option value="">Not specified</option>{(opts?.roles || []).map((r: string) => <option key={r}>{r}</option>)}</select></label>
            <label className="block"><span className="text-sm text-gray-300">Resume version to analyse</span>
              <select className={selectCls} value={current ?? ''} onChange={(e) => setSelected(Number(e.target.value))} disabled={!resumes.length}>
                {!resumes.length && <option>Upload a resume first</option>}
                {resumes.map((r: any) => <option key={r.id} value={r.id}>v{r.version} — {r.filename} ({fmtDate(r.uploaded_at)})</option>)}
              </select></label>
          </div>
          <label className="block mt-4"><span className="text-sm text-gray-300">Job description (optional — paste to get a match percentage)</span>
            <textarea className={`${input} h-28 mt-1`} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the job description here…" /></label>
          <button onClick={() => analyze()} disabled={!current || analyzing} className={`${btnPrimary} mt-4`}>{analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Analyse resume</button>
        </Card>
        <Card>
          <div className="flex items-center gap-2 mb-3"><History className="w-5 h-5 text-purple-300" /><h3 className="font-semibold">Versions & history</h3></div>
          {!resumes.length ? <p className="text-sm text-gray-400">No resumes uploaded yet.</p> : resumes.map((r: any) => (
            <div key={r.id} className="flex items-center justify-between py-2 text-sm border-b border-white/5">
              <div className="flex items-center gap-2 min-w-0"><FileText className="w-4 h-4 text-gray-400 shrink-0" /><span className="truncate">v{r.version} · {r.filename}</span>{r.id === resumes[0].id && <Badge className="text-emerald-300 border-emerald-500/30">current</Badge>}</div>
              <div className="flex items-center gap-2 shrink-0">
                {r.has_file && <button onClick={() => download(`/resume/${r.id}/file`, r.filename).catch((e) => setErr(e.message))} aria-label={`Download version ${r.version}`} className="text-gray-500 hover:text-blue-300"><Download className="w-4 h-4" /></button>}
                <button onClick={() => remove(r.id)} aria-label={`Delete version ${r.version}`} className="text-gray-500 hover:text-red-300"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
          {data.analyses.length > 0 && <div className="mt-4"><div className="text-sm font-medium mb-2">Past analyses</div>
            {data.analyses.slice(0, 8).map((a: any) => (
              <button key={a.id} onClick={() => openAnalysis(a.id)} className="w-full flex justify-between text-sm py-1.5 px-2 rounded-lg hover:bg-white/5">
                <span className="text-gray-300">{fmtDate(a.created_at, true)}{a.target_role ? ` · ${a.target_role}` : ''}{a.with_jd ? ' · JD' : ''}</span><b>{a.overall_score}%</b>
              </button>
            ))}</div>}
        </Card>
      </div>

      {analyzing && <Loading label="Analysing your resume…" />}
      {!analyzing && !res && <Card><Empty title="No analysis yet" text="Upload or select a resume and click Analyse." /></Card>}
      {!analyzing && res && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-3 gap-6">
            <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20 text-center">
              <div className="text-sm text-gray-300">Resume score {analysis.resume ? `· v${analysis.resume.version}` : ''}</div>
              <div className="text-6xl font-bold my-3"><Pct value={res.overall} /></div>
              <ClassBadge value={res.classification} />
              {res.previousScore !== null && res.previousScore !== undefined && <div className="text-xs text-gray-400 mt-3">Previous analysis: {res.previousScore}%</div>}
              <p className="text-xs text-gray-500 mt-3">Kept separate from your assessment-based preparation score.</p>
            </Card>
            <Card className="lg:col-span-2">
              <h3 className="font-semibold mb-4">Score breakdown</h3>
              {[['structure', 'Structure (sections)', 20], ['completeness', 'Completeness', 20], ['contentQuality', 'Content quality (action verbs, impact)', 20], ['skillRelevance', res.jdMatch ? 'Skill relevance to job description' : 'Skill relevance to target role', 30], ['formatting', 'Contact & length', 10]].map(([k, l, w]) => (
                <div key={k as string} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{l} <span className="text-xs text-gray-500">({w}%)</span></span><span>{res.breakdown[k as string]}%</span></div><Bar value={res.breakdown[k as string]} /></div>
              ))}
              <p className="text-xs text-gray-500 mt-2">{res.method}</p>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {res.roleMatch && (
              <Card>
                <div className="flex justify-between items-center mb-3"><h3 className="font-semibold">Role compatibility: {res.roleMatch.role}</h3><span className="text-2xl font-bold">{res.roleMatch.percentage}%</span></div>
                <div className="text-sm mb-2 text-emerald-300">Matched core skills</div>
                <div className="flex flex-wrap gap-2 mb-3">{res.roleMatch.matchedCore.map((s: string) => <Badge key={s} className="text-emerald-200 border-emerald-500/30">{s}</Badge>)}{!res.roleMatch.matchedCore.length && <span className="text-sm text-gray-500">None</span>}</div>
                <div className="text-sm mb-2 text-orange-300">Missing skills</div>
                <div className="flex flex-wrap gap-2">{[...res.roleMatch.missingCore, ...res.roleMatch.missingGroups].map((s: string) => <Badge key={s} className="text-orange-200 border-orange-500/30">{s}</Badge>)}{res.roleMatch.missingExtra.slice(0, 5).map((s: string) => <Badge key={s} className="text-gray-300 border-white/10">{s} (good to have)</Badge>)}</div>
              </Card>
            )}
            {res.jdMatch && (
              <Card>
                <div className="flex justify-between items-center mb-3"><h3 className="font-semibold">Job-description match</h3><span className="text-2xl font-bold">{res.jdMatch.percentage}%</span></div>
                <p className="text-xs text-gray-400 mb-3">Skill coverage of the JD (70%) + TF-IDF text similarity (30%, cosine {res.jdMatch.textSimilarity}).</p>
                <div className="text-sm mb-2 text-emerald-300">JD skills you have</div>
                <div className="flex flex-wrap gap-2 mb-3">{res.jdMatch.matched.map((s: string) => <Badge key={s} className="text-emerald-200 border-emerald-500/30">{s}</Badge>)}{!res.jdMatch.matched.length && <span className="text-sm text-gray-500">None detected</span>}</div>
                <div className="text-sm mb-2 text-orange-300">JD skills missing from your resume</div>
                <div className="flex flex-wrap gap-2">{res.jdMatch.missing.map((s: string) => <Badge key={s} className="text-orange-200 border-orange-500/30">{s}</Badge>)}{!res.jdMatch.missing.length && <span className="text-sm text-gray-500">None</span>}</div>
              </Card>
            )}
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            <Card>
              <h3 className="font-semibold mb-3">Extracted skills</h3>
              <div className="text-sm text-gray-400 mb-2">Technical ({res.extracted.technicalSkills.length})</div>
              <div className="flex flex-wrap gap-2 mb-4">{res.extracted.technicalSkills.map((s: string) => <Badge key={s} className="text-purple-200 border-purple-500/30">{s}</Badge>)}</div>
              <div className="text-sm text-gray-400 mb-2">Soft skills ({res.extracted.softSkills.length})</div>
              <div className="flex flex-wrap gap-2">{res.extracted.softSkills.map((s: string) => <Badge key={s} className="text-blue-200 border-blue-500/30">{s}</Badge>)}{!res.extracted.softSkills.length && <span className="text-sm text-gray-500">None detected</span>}</div>
            </Card>
            <Card>
              <h3 className="font-semibold mb-3">Education & experience</h3>
              {res.extracted.education.slice(0, 4).map((e: any, i: number) => <div key={i} className="text-sm text-gray-300 mb-1">• {e.line}</div>)}
              {!res.extracted.education.length && <p className="text-sm text-gray-500">No education details detected.</p>}
              <div className="text-sm text-gray-400 mt-3 mb-1">Experience / internships</div>
              {res.extracted.experience.map((e: any, i: number) => <div key={i} className="text-sm text-gray-300 mb-1">• {e.title}</div>)}
              {!res.extracted.experience.length && <p className="text-sm text-gray-500">None detected.</p>}
            </Card>
            <Card>
              <h3 className="font-semibold mb-3">Projects ({res.extracted.projects.length})</h3>
              {res.extracted.projects.map((p: any, i: number) => <div key={i} className="mb-2"><div className="text-sm font-medium">{p.title}</div>{p.details.slice(0, 2).map((d: string, j: number) => <div key={j} className="text-xs text-gray-400">{d}</div>)}</div>)}
              {!res.extracted.projects.length && <p className="text-sm text-gray-500">No projects section detected.</p>}
              <div className="text-xs text-gray-500 mt-3">{res.stats.wordCount} words · {res.stats.actionVerbs.length} action verbs · {res.stats.quantifiedCount} quantified achievements</div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <h3 className="font-semibold mb-3">Completeness checklist</h3>
              <div className="grid sm:grid-cols-2 gap-2">{Object.entries(res.completenessItems).map(([k, ok]) => <div key={k} className="flex items-center gap-2 text-sm">{ok ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-orange-400" />}{k}</div>)}</div>
            </Card>
            <Card>
              <h3 className="font-semibold mb-3">Improvement suggestions</h3>
              <ul className="text-sm text-gray-300 space-y-2 list-disc pl-5">{res.suggestions.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
              {res.ai && <div className="mt-4 p-3 rounded-xl bg-purple-500/10 border border-purple-500/20"><div className="text-sm font-medium mb-1 flex items-center gap-1"><Sparkles className="w-4 h-4" /> AI reviewer</div><p className="text-sm text-gray-300 mb-2">{res.ai.summary}</p><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{res.ai.suggestions.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul></div>}
            </Card>
          </div>

          <Card>
            <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
              <h3 className="font-semibold">Resume-based interview questions</h3>
              <div className="flex gap-2"><button onClick={loadQuestions} className={btnGhost}>Generate questions</button><Link to="/ai-interview" className={btnPrimary}><Video className="w-4 h-4" /> Practise a resume interview</Link></div>
            </div>
            {questions ? questions.questions.map((q: any, i: number) => (
              <div key={i} className="p-3 rounded-xl bg-white/5 border border-white/10 mb-2"><div className="text-sm">{i + 1}. {q.question}</div><div className="text-xs text-gray-500 mt-1">Cover: {q.keyPoints.join(' · ')}</div></div>
            )) : <p className="text-sm text-gray-400">Generate likely interview questions from your projects and skills.</p>}
          </Card>
        </div>
      )}
    </Shell>
  );
}
