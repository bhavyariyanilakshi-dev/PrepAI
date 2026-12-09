import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { Mic, MicOff, Send, Square, Volume2, VolumeX, Clock, Loader2, ChevronRight, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer } from 'recharts';
import { Shell } from './Navigation';
import { Card, Loading, ErrorBox, Pct, ClassBadge, Bar, btnPrimary, btnGhost, BadgeToasts } from './kit';
import { RobotInterviewer, type RobotState } from './RobotInterviewer';
import { useDictation, useSpeaker, ttsSupported } from '../lib/speech';
import { api } from '../lib/api';

const TYPE_LABEL: Record<string, string> = { hr: 'HR', behavioral: 'Behavioural', situational: 'Situational', technical: 'Technical', programming: 'Programming', project: 'Project', resume: 'Resume-based', role: 'Role-based', follow_up: 'Follow-up' };

export function InterviewSession() {
  const { id } = useParams();
  const loc = useLocation() as any;
  const [st, setSt] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [robot, setRobot] = useState<RobotState>('idle');
  const [lastEval, setLastEval] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('prepai_mute') === '1'; } catch { return false; } });
  const [now, setNow] = useState(Date.now());
  const [badges, setBadges] = useState<any[]>([]);
  const spokenIdx = useRef<number | null>(null);
  const speaker = useSpeaker();
  const dict = useDictation();

  useEffect(() => { api(`/interview/${id}`).then(setSt).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { try { localStorage.setItem('prepai_mute', muted ? '1' : '0'); } catch { /* ignore */ } if (muted) speaker.stop(); }, [muted]); // eslint-disable-line

  const askCurrent = useCallback(async (q: any) => {
    if (!q) return;
    setRobot('speaking');
    await speaker.speak(q.question, { muted });
    setRobot((r) => (r === 'speaking' ? 'listening' : r));
  }, [speaker, muted]);

  // speak each new question once
  useEffect(() => {
    if (st?.status === 'in_progress' && st.current && spokenIdx.current !== st.current.idx && !lastEval) {
      spokenIdx.current = st.current.idx;
      askCurrent(st.current);
    }
  }, [st, lastEval, askCurrent]);

  useEffect(() => { if (speaker.speaking) setRobot('speaking'); }, [speaker.speaking]);

  const toggleMic = () => {
    if (dict.listening) { dict.stop(); setRobot('idle'); return; }
    speaker.stop();
    setMode('voice');
    setRobot('listening');
    dict.start((t) => setAnswer((a) => (a ? `${a} ${t}` : t)));
  };

  const submit = async () => {
    if (!st?.current || busy) return;
    if (answer.trim().split(/\s+/).length < 3 && !confirm('Your answer is very short. Submit anyway?')) return;
    dict.stop(); speaker.stop();
    setBusy(true); setRobot('thinking'); setError(null);
    try {
      const r = await api(`/interview/${id}/answer`, { body: { idx: st.current.idx, answer, mode } });
      setLastEval(r.evaluation);
      setSt(r.state);
      setAnswer(''); setMode('text');
      setRobot('feedback');
      const p = r.evaluation.percentage;
      speaker.speak(p >= 75 ? 'Good answer. Here is my feedback.' : p >= 50 ? 'Thank you. Here is some feedback to improve that answer.' : 'Thanks. Let us look at how to make that answer stronger.', { muted }).then(() => setRobot('feedback'));
    } catch (e: any) { setError(e.message); setRobot('idle'); } finally { setBusy(false); }
  };

  const next = () => { setLastEval(null); setRobot('idle'); };

  const finish = async () => {
    if (st.status === 'in_progress' && st.current && !confirm(`End the interview now? ${st.total - st.answeredCount} question(s) are unanswered; the score will use the answered ones.`)) return;
    dict.stop(); speaker.stop();
    setBusy(true); setRobot('thinking');
    try {
      const r = await api(`/interview/${id}/finish`, { method: 'POST' });
      setSt(r); setLastEval(null); setRobot('feedback'); setBadges(r.badges || []);
      if (r.report) speaker.speak(`The interview is complete. Your overall score is ${Math.round(r.report.overall)} percent.`, { muted });
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  // auto-finish when all questions are answered and the last feedback is dismissed
  useEffect(() => { if (st && st.status === 'in_progress' && !st.current && !lastEval && !busy) finish(); }, [st, lastEval]); // eslint-disable-line

  if (error && !st) return <Shell><ErrorBox error={error} /></Shell>;
  if (!st) return <Shell><Loading label="Preparing your interviewer…" /></Shell>;

  const started = Date.parse(`${st.startedAt.replace(' ', 'T')}Z`);
  const elapsed = Math.max(0, Math.round((now - started) / 1000));
  const limit = st.durationMin * 60;
  const remaining = limit - elapsed;
  const fmt = (s: number) => `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;

  if (st.status !== 'in_progress') return <Shell><BadgeToasts badges={badges} /><Report st={st} /></Shell>;

  return (
    <Shell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl md:text-3xl font-bold">{st.targetRole} interview</h1><p className="text-gray-400 text-sm capitalize">{st.category} · {st.interviewType} · {st.difficulty}</p></div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border ${remaining < 60 ? 'bg-red-500/20 border-red-500/40' : 'bg-white/5 border-white/10'}`}><Clock className="w-4 h-4" /><span className="tabular-nums font-semibold">{fmt(remaining)}</span></div>
          <button onClick={() => setMuted(!muted)} className={btnGhost} aria-label={muted ? 'Unmute interviewer voice' : 'Mute interviewer voice'}>{muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</button>
          <button onClick={finish} disabled={busy} className={`${btnGhost} text-red-200`}><Square className="w-4 h-4" /> End interview</button>
        </div>
      </div>
      <div className="mb-6">
        <div className="flex justify-between text-xs text-gray-400 mb-1"><span>Question {Math.min(st.answeredCount + (lastEval ? 0 : 1), st.total)} of {st.total}</span><span>{st.answeredCount} answered</span></div>
        <Bar value={(st.answeredCount / st.total) * 100} />
      </div>
      {remaining < 0 && <div className="mb-4 p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-100 text-sm">The planned duration is over. Finish your current answer and end the interview.</div>}

      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2">
          <Card className="pb-10"><RobotInterviewer state={robot} level={speaker.level} /></Card>
          {!ttsSupported() && <p className="text-xs text-gray-500 mt-2">Your browser does not support speech output; questions are shown as text.</p>}
        </div>
        <div className="lg:col-span-3 space-y-6">
          {!lastEval && st.current && (
            <Card>
              <div className="flex justify-between items-start gap-3 mb-3">
                <span className="text-xs px-2 py-1 rounded-lg bg-purple-500/20 text-purple-200">{TYPE_LABEL[st.current.type] || st.current.type}</span>
                <button onClick={() => askCurrent(st.current)} className="text-xs text-gray-400 hover:text-white flex items-center gap-1" disabled={muted}><RotateCcw className="w-3.5 h-3.5" /> Repeat question</button>
              </div>
              <h2 className="text-xl leading-relaxed mb-5">{st.current.question}</h2>
              <label htmlFor="answer" className="sr-only">Your answer</label>
              <textarea id="answer" value={answer + (dict.interim ? ` ${dict.interim}` : '')} onChange={(e) => { setAnswer(e.target.value); if (robot !== 'listening') setRobot('listening'); }}
                placeholder="Type your answer, or use the microphone to speak…" className="w-full h-44 px-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-purple-500 focus:outline-none resize-none" disabled={busy} />
              <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                <div className="flex items-center gap-3">
                  <button onClick={toggleMic} disabled={busy || !dict.supported} className={`${btnGhost} ${dict.listening ? 'bg-red-500/30 border-red-400/50' : ''}`} title={dict.supported ? '' : 'Voice input needs Chrome or Edge'}>
                    {dict.listening ? <><MicOff className="w-4 h-4" /> Stop recording</> : <><Mic className="w-4 h-4" /> {dict.supported ? 'Answer by voice' : 'Voice not supported'}</>}
                  </button>
                  {dict.listening && <span className="text-xs text-red-300 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" /> Recording…</span>}
                  <span className="text-xs text-gray-500">{answer.trim() ? answer.trim().split(/\s+/).length : 0} words</span>
                </div>
                <button onClick={submit} disabled={busy || !answer.trim()} className={btnPrimary}>{busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Evaluating…</> : <><Send className="w-4 h-4" /> Submit answer</>}</button>
              </div>
              {dict.error && <p className="text-xs text-orange-300 mt-2">{dict.error}</p>}
              {error && <div className="mt-3"><ErrorBox error={error} /></div>}
            </Card>
          )}
          {lastEval && <AnswerFeedback ev={lastEval} rubric={st.rubric} onNext={next} last={!st.current} />}
          {loc.state?.notes?.length > 0 && <p className="text-xs text-gray-500">{loc.state.notes.join(' ')}</p>}
        </div>
      </div>
    </Shell>
  );
}

function AnswerFeedback({ ev, rubric, onNext, last }: { ev: any; rubric: any[]; onNext: () => void; last: boolean }) {
  const fb = ev.feedback || {};
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-semibold">Feedback on your answer</h3>
        <div className="flex items-center gap-2"><span className="text-3xl font-bold"><Pct value={ev.percentage} /></span><span className="text-xs text-gray-500">{ev.evaluator === 'llm' ? 'AI evaluation' : 'Rule-based evaluation'}</span></div>
      </div>
      <div className="text-xs text-gray-400 mb-1">Question</div><p className="mb-4">{ev.question}</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        {rubric.map((c) => <div key={c.key}><div className="flex justify-between text-sm mb-1"><span>{c.label} <span className="text-gray-500 text-xs">({c.weight}%)</span></span><span>{ev.scores?.[c.key] ?? '—'}/10</span></div><Bar value={(ev.scores?.[c.key] ?? 0) * 10} /></div>)}
      </div>
      <p className="text-sm text-gray-300 mb-4">{fb.explanation}</p>
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        <div><div className="text-sm font-medium text-emerald-300 mb-1 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> What you did well</div><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{(fb.did_well?.length ? fb.did_well : ['—']).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
        <div><div className="text-sm font-medium text-orange-300 mb-1 flex items-center gap-1"><AlertCircle className="w-4 h-4" /> What was missing</div><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{(fb.missing?.length ? fb.missing : ['Nothing major']).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
      </div>
      {fb.improvements?.length > 0 && <div className="mb-4"><div className="text-sm font-medium mb-1">How to improve</div><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{fb.improvements.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
      {fb.better_answer && <details className="mb-4 rounded-xl bg-purple-500/10 border border-purple-500/20 p-3"><summary className="cursor-pointer text-sm font-medium">Example of a stronger answer</summary><p className="text-sm text-gray-200 mt-2 whitespace-pre-wrap">{fb.better_answer}</p></details>}
      {fb.evidence?.length > 0 && <details className="mb-4 text-xs text-gray-400"><summary className="cursor-pointer">Evaluation evidence</summary><ul className="list-disc pl-5 mt-1">{fb.evidence.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></details>}
      <div className="text-xs text-gray-500 mb-3">Your answer: “{ev.answer}”</div>
      <button onClick={onNext} className={btnPrimary}>{last ? 'See final report' : 'Next question'} <ChevronRight className="w-4 h-4" /></button>
    </Card>
  );
}

function Report({ st }: { st: any }) {
  const r = st.report;
  if (!r) return (
    <Card className="max-w-xl mx-auto text-center">
      <RobotInterviewer state="idle" size="sm" />
      <h2 className="text-2xl font-bold mt-8 mb-2">Interview ended</h2>
      <p className="text-gray-400 mb-6">No answers were submitted, so no score was recorded.</p>
      <Link to="/ai-interview" className={btnPrimary}>Start a new interview</Link>
    </Card>
  );
  const radar = Object.values(r.criteria).map((c: any) => ({ k: c.label.replace(' and ', ' & '), v: c.percentage ?? 0 }));
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl md:text-4xl font-bold mb-2">Interview report</h1><p className="text-gray-400">{st.targetRole} · <span className="capitalize">{st.category}</span> · {st.interviewType.toUpperCase()} · {st.answered.length} questions · {r.evaluator === 'llm' ? 'AI evaluated' : 'rule-based evaluation'}</p></div>
        <div className="flex gap-2"><Link to="/ai-interview" className={btnGhost}>All interviews</Link><Link to="/ai-interview" className={btnPrimary}>Practise again</Link></div>
      </div>
      <div className="grid lg:grid-cols-3 gap-6 mb-8">
        <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20 flex flex-col items-center justify-center text-center pb-10">
          <RobotInterviewer state="feedback" size="sm" />
          <div className="text-sm text-gray-300 mt-8">Overall interview score</div>
          <div className="text-6xl font-bold my-2"><Pct value={r.overall} /></div>
          <ClassBadge value={r.classification} />
        </Card>
        <Card>
          <h3 className="font-semibold mb-4">Criteria</h3>
          {Object.values(r.criteria).map((c: any) => <div key={c.label} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{c.label} <span className="text-xs text-gray-500">({c.weight}%)</span></span><span><Pct value={c.percentage} /></span></div><Bar value={c.percentage} /></div>)}
        </Card>
        <Card><ResponsiveContainer width="100%" height={260}><RadarChart data={radar}><PolarGrid stroke="var(--chart-grid)" /><PolarAngleAxis dataKey="k" stroke="var(--chart-axis)" fontSize={11} /><PolarRadiusAxis domain={[0, 100]} stroke="#4B5563" tick={false} /><Radar dataKey="v" stroke="#A78BFA" fill="#8B5CF6" fillOpacity={0.45} /></RadarChart></ResponsiveContainer></Card>
      </div>
      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <Card><h3 className="font-semibold text-emerald-300 mb-2">Strengths</h3><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{(r.strengths.length ? r.strengths : ['Keep practising to build clear strengths.']).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Card>
        <Card><h3 className="font-semibold text-orange-300 mb-2">Weaknesses</h3><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{(r.weaknesses.length ? r.weaknesses : ['No major weaknesses detected.']).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Card>
        <Card><h3 className="font-semibold text-purple-300 mb-2">Recommended preparation</h3><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{(r.recommendedTopics.length ? r.recommendedTopics : ['Try a harder difficulty next time.']).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Card>
      </div>
      {r.suggestions.length > 0 && <Card className="mb-8"><h3 className="font-semibold mb-2">Improvement suggestions</h3><ul className="text-sm text-gray-300 list-disc pl-5 space-y-1">{r.suggestions.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></Card>}
      <Card>
        <h3 className="text-xl font-semibold mb-4">Question-by-question</h3>
        {st.answered.map((t: any) => (
          <details key={t.idx} className="mb-3 rounded-xl bg-white/5 border border-white/10">
            <summary className="p-4 cursor-pointer flex justify-between gap-3"><span>Q{t.idx + 1}. {t.question}</span><b className="shrink-0"><Pct value={t.percentage} /></b></summary>
            <div className="px-4 pb-4 text-sm space-y-2">
              <div><span className="text-gray-400">Your answer ({t.answerMode}):</span> {t.answer}</div>
              <div className="text-gray-300">{t.feedback?.explanation}</div>
              {t.feedback?.missing?.length > 0 && <div><span className="text-orange-300">Missing:</span> {t.feedback.missing.join('; ')}</div>}
              {t.feedback?.better_answer && <div className="p-3 rounded-lg bg-purple-500/10"><span className="text-purple-200">Better answer:</span> {t.feedback.better_answer}</div>}
            </div>
          </details>
        ))}
      </Card>
    </div>
  );
}
