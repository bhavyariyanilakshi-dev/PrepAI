import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Clock, Flag, ChevronLeft, ChevronRight, CheckCircle, XCircle, MinusCircle, Bookmark, BookmarkCheck, MessageSquare, Loader2, RotateCcw } from 'lucide-react';
import { Shell } from './Navigation';
import { Card, Loading, ErrorBox, Pct, ClassBadge, Bar, Change, btnPrimary, btnGhost, fmtDuration, BadgeToasts } from './kit';
import { api } from '../lib/api';

const store = {
  get(k: string) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k: string, v: any) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k: string) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

export function MockTestInterface() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number | null>>({});
  const [flags, setFlags] = useState<Record<number, boolean>>({});
  const [times, setTimes] = useState<Record<number, number>>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [badges, setBadges] = useState<any[]>([]);
  const enteredAt = useRef(Date.now());
  const key = `prepai_test_${id}`;

  useEffect(() => {
    api(`/assessments/${id}`).then((d) => {
      setTest(d);
      if (d.result) { setResult(d.result); return; }
      const saved = store.get(key);
      if (saved) { setAnswers(saved.answers || {}); setFlags(saved.flags || {}); setTimes(saved.times || {}); }
    }).catch((e) => setError(e.message));
  }, [id, key]);

  useEffect(() => { if (test && !result) store.set(key, { answers, flags, times }); }, [answers, flags, times, test, result, key]);

  const recordTime = useCallback(() => {
    if (!test) return;
    const q = test.questions[current];
    const spent = Math.round((Date.now() - enteredAt.current) / 1000);
    enteredAt.current = Date.now();
    if (q) setTimes((t) => ({ ...t, [q.id]: (t[q.id] || 0) + spent }));
  }, [test, current]);

  const submit = useCallback(async () => {
    if (!test || submitting) return;
    setSubmitting(true); setConfirm(false);
    const q = test.questions[current];
    const extra = Math.round((Date.now() - enteredAt.current) / 1000);
    const finalTimes = { ...times, ...(q ? { [q.id]: (times[q.id] || 0) + extra } : {}) };
    try {
      const r = await api(`/assessments/${test.id}/submit`, { body: { answers: test.questions.map((x: any) => ({ questionId: x.id, selected: answers[x.id] ?? null, timeSpentSec: Math.min(36000, finalTimes[x.id] || 0) })) } });
      store.del(key);
      setResult(r.result);
      setBadges(r.badges || []);
      window.scrollTo({ top: 0 });
    } catch (e: any) { setError(e.message); } finally { setSubmitting(false); }
  }, [test, submitting, current, times, answers, key]);

  // countdown based on the server start time
  useEffect(() => {
    if (!test || result || !test.timeLimitSec) return;
    const started = Date.parse(`${test.startedAt.replace(' ', 'T')}Z`);
    const tick = () => {
      const left = Math.max(0, Math.round(test.timeLimitSec - (Date.now() - started) / 1000));
      setTimeLeft(left);
      if (left === 0) submit();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [test, result, submit]);

  if (error) return <Shell><ErrorBox error={error} /></Shell>;
  if (!test) return <Shell><Loading label="Loading test…" /></Shell>;
  if (result) return <Shell><BadgeToasts badges={badges} /><ResultView result={result} onRetake={() => navigate('/assessments')} /></Shell>;

  const q = test.questions[current];
  const answeredCount = test.questions.filter((x: any) => answers[x.id] !== undefined && answers[x.id] !== null).length;
  const go = (i: number) => { recordTime(); setCurrent(i); };
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <Shell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl md:text-3xl font-bold mb-1">{test.title}</h1><p className="text-gray-400 text-sm">Question {current + 1} of {test.questions.length}{test.negativeMarking ? ` · −${test.negativeMarking} for wrong answers` : ''}</p></div>
        {timeLeft !== null && (
          <div className={`flex items-center gap-3 px-5 py-3 rounded-xl border ${timeLeft < 60 ? 'bg-red-500/20 border-red-500/40' : 'bg-white/5 border-white/10'}`} aria-live="polite">
            <Clock className={`w-5 h-5 ${timeLeft < 60 ? 'text-red-400' : 'text-purple-400'}`} />
            <div><div className="text-xs text-gray-400">Time left</div><div className="text-xl font-bold tabular-nums">{fmt(timeLeft)}</div></div>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3">
          <Card className="p-6 md:p-8">
            <div className="flex items-start justify-between mb-6 gap-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-300">{q.section}</span>
                <span className="px-3 py-1 rounded-lg bg-white/10 text-gray-300">{q.topic}</span>
                <span className="px-3 py-1 rounded-lg bg-white/10 text-gray-300 capitalize">{q.difficulty}</span>
                {q.isPreviousYear && <span className="px-3 py-1 rounded-lg bg-yellow-500/20 text-yellow-300">{q.company} {q.year}</span>}
              </div>
              <button onClick={() => setFlags({ ...flags, [q.id]: !flags[q.id] })} className={`p-2 rounded-lg transition-all ${flags[q.id] ? 'bg-yellow-500/20 text-yellow-400' : 'hover:bg-white/10 text-gray-400'}`} aria-label={flags[q.id] ? 'Unflag question' : 'Flag for review'} title="Flag for review"><Flag className="w-5 h-5" /></button>
            </div>
            <h2 className="text-lg md:text-xl mb-8 leading-relaxed whitespace-pre-wrap">{q.question}</h2>
            <div className="space-y-3 mb-8" role="radiogroup">
              {q.options.map((opt: string, i: number) => {
                const sel = answers[q.id] === i;
                return (
                  <button key={i} role="radio" aria-checked={sel} onClick={() => setAnswers({ ...answers, [q.id]: i })}
                    className={`w-full p-4 rounded-xl text-left transition-all border-2 ${sel ? 'bg-gradient-to-r from-purple-600/30 to-blue-600/30 border-purple-500' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center font-semibold ${sel ? 'bg-purple-500' : 'bg-white/10'}`}>{String.fromCharCode(65 + i)}</div>
                      <span>{opt}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-white/10">
              <button onClick={() => go(Math.max(0, current - 1))} disabled={current === 0} className={btnGhost}><ChevronLeft className="w-5 h-5" /> Previous</button>
              {answers[q.id] !== undefined && answers[q.id] !== null && <button onClick={() => setAnswers({ ...answers, [q.id]: null })} className="text-sm text-gray-400 hover:text-white">Clear answer</button>}
              {current === test.questions.length - 1
                ? <button onClick={() => setConfirm(true)} className={btnPrimary}>Submit test <CheckCircle className="w-5 h-5" /></button>
                : <button onClick={() => go(current + 1)} className={btnPrimary}>Next <ChevronRight className="w-5 h-5" /></button>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <h3 className="font-semibold mb-4">Question palette</h3>
            <div className="grid grid-cols-5 gap-2">
              {test.questions.map((x: any, i: number) => {
                const answered = answers[x.id] !== undefined && answers[x.id] !== null;
                return (
                  <button key={x.id} onClick={() => go(i)} aria-label={`Question ${i + 1}${answered ? ', answered' : ''}${flags[x.id] ? ', flagged' : ''}`}
                    className={`aspect-square rounded-lg font-semibold text-sm transition-all relative ${current === i ? 'ring-2 ring-purple-400' : ''} ${answered ? 'bg-gradient-to-br from-purple-600 to-blue-600' : 'bg-white/10 hover:bg-white/20'}`}>
                    {i + 1}{flags[x.id] && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-yellow-400" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-5 space-y-1 text-sm text-gray-400">
              <div>Answered: <b className="text-white">{answeredCount}</b> / {test.questions.length}</div>
              <div>Flagged: <b className="text-white">{Object.values(flags).filter(Boolean).length}</b></div>
            </div>
            <button onClick={() => setConfirm(true)} className={`${btnPrimary} w-full mt-5`}>Submit test</button>
          </Card>
        </div>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <Card className="max-w-md w-full bg-slate-900/95">
            <h3 className="text-xl font-semibold mb-2">Submit test?</h3>
            <p className="text-gray-300 mb-6">You answered {answeredCount} of {test.questions.length} questions.{test.questions.length - answeredCount > 0 ? ` ${test.questions.length - answeredCount} unattempted question(s) will score 0 (no negative marks).` : ''}</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirm(false)} className={btnGhost}>Keep working</button>
              <button onClick={submit} disabled={submitting} className={btnPrimary}>{submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Submit</button>
            </div>
          </Card>
        </div>
      )}
    </Shell>
  );
}

function ResultView({ result, onRetake }: { result: any; onRetake: () => void }) {
  const [review, setReview] = useState<any[]>(result.review);
  const [filter, setFilter] = useState<'all' | 'wrong' | 'unattempted'>('all');
  const toggleBookmark = async (qid: number) => {
    const r = await api(`/assessments/bookmarks/${qid}`, { method: 'POST' });
    setReview((rv) => rv.map((x) => (x.id === qid ? { ...x, bookmarked: r.bookmarked } : x)));
  };
  const shown = review.filter((x) => filter === 'all' || (filter === 'wrong' ? x.isCorrect === false : x.isCorrect === null));

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl md:text-4xl font-bold mb-2">Test results</h1><p className="text-gray-400">{result.title}</p></div>
        <div className="flex gap-2"><button onClick={onRetake} className={btnGhost}><RotateCcw className="w-4 h-4" /> New test</button><Link to="/analytics" className={btnPrimary}>View analytics</Link></div>
      </div>
      <div className="grid md:grid-cols-4 gap-6 mb-8">
        <Card className="bg-gradient-to-br from-purple-500/20 to-blue-500/20">
          <div className="text-sm text-gray-300 mb-1">Score</div>
          <div className="text-5xl font-bold mb-2"><Pct value={result.percentage} /></div>
          <div className="flex items-center gap-2"><ClassBadge value={result.classification} /><Change value={result.change} /></div>
          <div className="text-xs text-gray-400 mt-2">{result.marksObtained} / {result.maxMarks} marks{result.negativeMarking ? ` (−${result.negativeMarking} per wrong)` : ''}</div>
          {result.previousPercentage !== null && <div className="text-xs text-gray-400">Previous attempt: {result.previousPercentage}%</div>}
        </Card>
        <Card><div className="flex items-center gap-2 text-emerald-300 mb-1"><CheckCircle className="w-5 h-5" /> Correct</div><div className="text-3xl font-bold">{result.correct}</div></Card>
        <Card><div className="flex items-center gap-2 text-red-300 mb-1"><XCircle className="w-5 h-5" /> Incorrect</div><div className="text-3xl font-bold">{result.incorrect}</div></Card>
        <Card><div className="flex items-center gap-2 text-gray-300 mb-1"><MinusCircle className="w-5 h-5" /> Unattempted</div><div className="text-3xl font-bold">{result.unattempted}</div><div className="text-xs text-gray-400 mt-2">Time: {fmtDuration(result.timeTakenSec)}{result.timeLimitSec ? ` of ${fmtDuration(result.timeLimitSec)}` : ''}</div></Card>
      </div>
      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <Card><h3 className="font-semibold mb-4">Section-wise</h3>{Object.entries(result.sections).map(([k, v]: any) => <div key={k} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{k}</span><span className="text-gray-400">{v.correct}/{v.total} · {v.percentage}%</span></div><Bar value={v.percentage} /></div>)}</Card>
        <Card><h3 className="font-semibold mb-4">Topic-wise</h3>{Object.entries(result.topics).map(([k, v]: any) => <div key={k} className="mb-3"><div className="flex justify-between text-sm mb-1"><span>{k}</span><span className="text-gray-400">{v.correct}/{v.total} · {v.percentage}%</span></div><Bar value={v.percentage} /></div>)}</Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-xl font-semibold">Answer review</h3>
          <div className="flex gap-2 text-sm">{(['all', 'wrong', 'unattempted'] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg capitalize ${filter === f ? 'bg-purple-600' : 'bg-white/5 hover:bg-white/10'}`}>{f}</button>)}</div>
        </div>
        {shown.map((x) => {
          const idx = review.indexOf(x);
          const tutorQ = `I answered "${x.selected !== null ? x.options[x.selected] : 'nothing'}" to this question: ${x.question} Options: ${x.options.join(' | ')}. The correct answer is "${x.options[x.correctIndex]}". Explain step by step why, and why my answer is wrong.`;
          return (
            <div key={x.id} className={`p-5 rounded-xl border mb-4 ${x.isCorrect === true ? 'border-emerald-500/30 bg-emerald-500/5' : x.isCorrect === false ? 'border-red-500/30 bg-red-500/5' : 'border-white/10 bg-white/5'}`}>
              <div className="flex justify-between gap-3 mb-2">
                <div className="text-xs text-gray-400">Q{idx + 1} · {x.section} · {x.topic} · <span className="capitalize">{x.difficulty}</span>{x.timeSpentSec ? ` · ${fmtDuration(x.timeSpentSec)}` : ''}</div>
                <button onClick={() => toggleBookmark(x.id)} aria-label={x.bookmarked ? 'Remove bookmark' : 'Bookmark question'} className="text-gray-400 hover:text-yellow-300">{x.bookmarked ? <BookmarkCheck className="w-5 h-5 text-yellow-300" /> : <Bookmark className="w-5 h-5" />}</button>
              </div>
              <div className="mb-3 whitespace-pre-wrap">{x.question}</div>
              <div className="grid md:grid-cols-2 gap-2 mb-3">
                {x.options.map((o: string, i: number) => (
                  <div key={i} className={`px-3 py-2 rounded-lg text-sm border ${i === x.correctIndex ? 'border-emerald-500/50 bg-emerald-500/10' : i === x.selected ? 'border-red-500/50 bg-red-500/10' : 'border-white/10'}`}>
                    <b>{String.fromCharCode(65 + i)}.</b> {o} {i === x.correctIndex && '✓'}{i === x.selected && i !== x.correctIndex && ' (your answer)'}
                  </div>
                ))}
              </div>
              {x.isCorrect === false && <div className="text-sm text-red-200 mb-1">You chose <b>{x.options[x.selected]}</b>, but the correct answer is <b>{x.options[x.correctIndex]}</b>.</div>}
              {x.isCorrect === null && <div className="text-sm text-gray-300 mb-1">Not attempted. Correct answer: <b>{x.options[x.correctIndex]}</b>.</div>}
              {x.explanation && <div className="text-sm text-gray-300"><b>Explanation:</b> {x.explanation}</div>}
              {x.optionExplanations?.[x.selected] && <div className="text-sm text-gray-300 mt-1"><b>Why your option is wrong:</b> {x.optionExplanations[x.selected]}</div>}
              {x.isCorrect !== true && <Link to={`/ai-tutor?q=${encodeURIComponent(tutorQ)}`} className="inline-flex items-center gap-1 text-xs text-purple-300 hover:text-purple-200 mt-2"><MessageSquare className="w-3.5 h-3.5" /> Ask the AI tutor to explain</Link>}
            </div>
          );
        })}
      </Card>
    </div>
  );
}
