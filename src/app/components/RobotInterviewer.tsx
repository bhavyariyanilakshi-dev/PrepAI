// PrepAI's AI interviewer — built directly on the provided robot reference image (src/assets/robot-interviewer.png).
//
// The reference image is a single flattened picture, so its face cannot be "rigged". Instead, small layers cut
// from the SAME image are placed exactly over the eyes and the smile and transformed very slightly:
//   • eyes  – circular crops of the original eyes: gaze = tiny translate, blink = brief vertical squash
//             (like a digital face display), listening focus = 3% scale-up
//   • mouth – a crop of the original smile: speaking = small vertical stretch synced to speech,
//             smile variation = ±4% width, thinking = slightly flatter smile
//   • head  – the whole robot gently floats/tilts (≤ 0.4°)
// The robot's identity, colours, proportions and face are therefore always the original artwork.
import { useEffect, useRef, useState } from 'react';
import robotSrc from '../../assets/robot-interviewer.png';

export type RobotState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'feedback';

const W = 1077, H = 757;
const EYES = [{ cx: 493, cy: 212, r: 45 }, { cx: 642, cy: 210, r: 45 }];
const MOUTH = { x: 518, y: 260, w: 96, h: 34, originY: 268 };
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function Crop({ x, y, w, h, round, children, style, innerStyle, bg }: { x: number; y: number; w: number; h: number; round?: boolean; children?: React.ReactNode; style?: React.CSSProperties; innerStyle?: React.CSSProperties; bg?: string }) {
  return (
    <div aria-hidden className="absolute overflow-hidden" style={{ left: pct(x, W), top: pct(y, H), width: pct(w, W), height: pct(h, H), borderRadius: round ? '50%' : 6, background: bg, ...style }}>
      <img src={robotSrc} alt="" draggable={false} className="absolute max-w-none select-none"
        style={{ width: `${(W / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%`, ...innerStyle }} />
      {children}
    </div>
  );
}

/**
 * One eye: a feathered circular window over the original eye.
 *   back layer  – the same eye, blurred and dimmed (what shows while the eye is "closed", no hard edges)
 *   front layer – the sharp original eye, clipped to a circle FIRST, then squashed (blink) / shifted (gaze)
 */
function Eye({ cx, cy, r, gaze, scale, blink }: { cx: number; cy: number; r: number; gaze: { x: number; y: number }; scale: number; blink: boolean }) {
  const x = cx - r, y = cy - r, d = r * 2;
  const img = (extra: React.CSSProperties = {}) => (
    <img src={robotSrc} alt="" draggable={false} className="absolute max-w-none select-none"
      style={{ width: `${(W / d) * 100}%`, left: `${(-x / d) * 100}%`, top: `${(-y / d) * 100}%`, ...extra }} />
  );
  const feather = 'radial-gradient(circle, #000 62%, transparent 98%)';
  return (
    <div aria-hidden className="absolute" style={{ left: pct(x, W), top: pct(y, H), width: pct(d, W), height: pct(d, H), WebkitMaskImage: feather, maskImage: feather }}>
      <div className="absolute inset-0 overflow-hidden rounded-full">{img({ filter: 'blur(7px) brightness(0.55) saturate(0.7)' })}</div>
      <div className="absolute inset-0 overflow-hidden rounded-full"
        style={{ transform: `scale(${scale}, ${scale * (blink ? 0.08 : 1)})`, transition: blink ? 'transform 70ms ease-in' : 'transform 120ms ease-out' }}>
        <div className="absolute inset-0" style={{ transform: `translate(${gaze.x}px, ${gaze.y}px)`, transition: 'transform 450ms cubic-bezier(.2,.8,.2,1)' }}>{img()}</div>
      </div>
    </div>
  );
}

export function RobotInterviewer({ state, level = 0, size = 'lg', zoom = 1.3 }: { state: RobotState; level?: number; size?: 'sm' | 'lg'; zoom?: number }) {
  const [blink, setBlink] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [smile, setSmile] = useState(1);
  const timers = useRef<number[]>([]);

  // natural blinking: every 2.5–6 s, occasionally a double blink
  useEffect(() => {
    let alive = true;
    const schedule = () => {
      const t = window.setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        window.setTimeout(() => alive && setBlink(false), 140);
        if (Math.random() < 0.18) window.setTimeout(() => { if (!alive) return; setBlink(true); window.setTimeout(() => alive && setBlink(false), 130); }, 320);
        schedule();
      }, 2500 + Math.random() * 3500);
      timers.current.push(t);
    };
    schedule();
    return () => { alive = false; timers.current.forEach(clearTimeout); timers.current = []; };
  }, []);

  // subtle gaze behaviour per state
  useEffect(() => {
    const pick = () => {
      if (state === 'thinking') return { x: 1.6 + Math.random() * 0.8, y: -1.8 - Math.random() * 0.6 }; // glance up-right
      if (state === 'listening') return { x: (Math.random() - 0.5) * 0.8, y: 0.3 };                     // focused on the student
      if (state === 'speaking') return { x: (Math.random() - 0.5) * 1.2, y: (Math.random() - 0.5) * 0.6 };
      return Math.random() < 0.6 ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 1.6 };
    };
    setGaze(pick());
    const t = window.setInterval(() => setGaze(pick()), state === 'thinking' ? 1400 : state === 'idle' ? 2600 : 1800);
    return () => clearInterval(t);
  }, [state]);

  // very subtle smile variations
  useEffect(() => {
    if (state === 'thinking') { setSmile(0.92); return; }
    if (state === 'feedback') { setSmile(1.05); return; }
    setSmile(1);
    const t = window.setInterval(() => setSmile(1 + (Math.random() < 0.5 ? 0 : 0.03 + Math.random() * 0.02)), 3800);
    return () => clearInterval(t);
  }, [state]);

  // mouth opening: driven by speech boundary events (level 0..1) when speaking
  const open = state === 'speaking' ? 1 + Math.min(1, Math.max(0, level)) * 0.55 : state === 'thinking' ? 0.88 : state === 'listening' ? 0.97 : 1;
  const eyeScale = state === 'listening' ? 1.035 : 1;
  const glow = { idle: 'shadow-purple-500/20', listening: 'shadow-emerald-400/40', thinking: 'shadow-amber-400/40', speaking: 'shadow-blue-400/50', feedback: 'shadow-pink-400/40' }[state];
  const ring = { idle: 'border-white/10', listening: 'border-emerald-400/50', thinking: 'border-amber-400/50', speaking: 'border-blue-400/60', feedback: 'border-pink-400/50' }[state];

  return (
    <div className={`relative ${size === 'lg' ? 'w-full' : 'w-56'} select-none`} role="img" aria-label={`AI interviewer robot — ${state}`}>
      <div className={`relative rounded-3xl overflow-hidden border-2 ${ring} shadow-2xl ${glow} transition-all duration-500`} style={{ aspectRatio: `${W} / ${H}` }}>
        {/* zoom in on the head & upper body (same artwork, just framed closer) */}
        <div className="absolute inset-0" style={{ transform: `scale(${zoom})`, transformOrigin: '53% 30%' }}>
        <div className="absolute inset-0 robot-float" style={{ transformOrigin: '55% 90%' }}>
          <img src={robotSrc} alt="" draggable={false} className="absolute inset-0 w-full h-full" />
          {EYES.map((e, i) => <Eye key={i} {...e} gaze={gaze} scale={eyeScale} blink={blink} />)}
          <Crop x={MOUTH.x} y={MOUTH.y} w={MOUTH.w} h={MOUTH.h} bg="#1b2a37"
            innerStyle={{ transformOrigin: `${(((MOUTH.x + MOUTH.w / 2) / W) * 100)}% ${((MOUTH.originY / H) * 100)}%`, transform: `scale(${smile}, ${open})`, transition: state === 'speaking' ? 'transform 90ms linear' : 'transform 400ms ease' }} />
        </div>
        </div>
      </div>
      <StateIndicator state={state} />
      <style>{`
        @keyframes robotFloat { 0%,100% { transform: translateY(0) rotate(0deg); } 30% { transform: translateY(-0.35%) rotate(-0.25deg); } 70% { transform: translateY(0.25%) rotate(0.3deg); } }
        .robot-float { animation: robotFloat 7s ease-in-out infinite; }
        @keyframes eqBar { 0%,100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }
        @keyframes dot { 0%,80%,100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }
        @media (prefers-reduced-motion: reduce) { .robot-float { animation: none; } }
      `}</style>
    </div>
  );
}

function StateIndicator({ state }: { state: RobotState }) {
  const label = { idle: 'Ready', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…', feedback: 'Feedback ready' }[state];
  const color = { idle: 'bg-white/10 text-gray-200', listening: 'bg-emerald-500/20 text-emerald-200', thinking: 'bg-amber-500/20 text-amber-200', speaking: 'bg-blue-500/20 text-blue-200', feedback: 'bg-pink-500/20 text-pink-200' }[state];
  return (
    <div className="absolute left-1/2 -translate-x-1/2 -bottom-4 z-10" aria-live="polite">
      <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/10 backdrop-blur-xl text-sm ${color}`}>
        {state === 'listening' || state === 'speaking' ? (
          <span className="flex items-end gap-0.5 h-4">{[0, 1, 2, 3].map((i) => <span key={i} className="w-1 h-4 rounded-full bg-current origin-bottom" style={{ animation: `eqBar ${0.6 + i * 0.12}s ease-in-out ${i * 0.08}s infinite` }} />)}</span>
        ) : state === 'thinking' ? (
          <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-current" style={{ animation: `dot 1.1s ${i * 0.18}s infinite` }} />)}</span>
        ) : <span className={`w-2 h-2 rounded-full ${state === 'feedback' ? 'bg-pink-300' : 'bg-gray-300'}`} />}
        {label}
      </div>
    </div>
  );
}
