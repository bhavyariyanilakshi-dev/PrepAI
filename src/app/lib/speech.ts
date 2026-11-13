// Browser speech helpers: text-to-speech (speechSynthesis) and speech-to-text (Web Speech API).
// Both run locally in the browser; no audio is sent to the PrepAI server. Speech recognition is available
// in Chromium-based browsers (Chrome, Edge); other browsers fall back to typing.
import { useCallback, useEffect, useRef, useState } from 'react';

export function ttsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
export function sttSupported() {
  return typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

/** Speak text; reports speaking state and a 0..1 "mouth level" pulse on each word boundary. */
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);
  const decay = useRef<number | null>(null);
  const fallback = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (ttsSupported()) window.speechSynthesis.cancel();
    if (fallback.current) clearInterval(fallback.current);
    setSpeaking(false); setLevel(0);
  }, []);

  const speak = useCallback((text: string, opts: { muted?: boolean } = {}) => new Promise<void>((resolve) => {
    stop();
    if (opts.muted || !ttsSupported() || !text) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const v = voices.find((x) => /en-IN/i.test(x.lang)) || voices.find((x) => /en-(US|GB)/i.test(x.lang) && /female|zira|samantha|google/i.test(x.name)) || voices.find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    u.rate = 0.98; u.pitch = 1.05;
    let gotBoundary = false;
    u.onstart = () => {
      setSpeaking(true);
      // some voices don't emit boundary events — animate gently from a timer instead
      fallback.current = window.setInterval(() => { if (!gotBoundary) setLevel(0.25 + Math.random() * 0.55); }, 140);
    };
    u.onboundary = () => {
      gotBoundary = true;
      setLevel(0.6 + Math.random() * 0.4);
      if (decay.current) clearTimeout(decay.current);
      decay.current = window.setTimeout(() => setLevel(0.1), 110);
    };
    const done = () => { if (fallback.current) clearInterval(fallback.current); setSpeaking(false); setLevel(0); resolve(); };
    u.onend = done; u.onerror = done;
    window.speechSynthesis.speak(u);
  }), [stop]);

  useEffect(() => () => stop(), [stop]);
  return { speak, stop, speaking, level };
}

/** Continuous dictation; returns final + interim transcript. */
export function useDictation() {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<any>(null);
  const onFinal = useRef<(t: string) => void>(() => {});

  const start = useCallback((cb: (text: string) => void) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setError('Voice input is not supported in this browser. Use Chrome or Edge, or type your answer.'); return; }
    onFinal.current = cb;
    const r = new SR();
    r.lang = 'en-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = (e: any) => {
      let inter = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) onFinal.current(t.trim()); else inter += t;
      }
      setInterim(inter);
    };
    r.onerror = (e: any) => { setError(e.error === 'not-allowed' ? 'Microphone permission was denied.' : e.error === 'no-speech' ? 'No speech detected — try again.' : `Voice input error: ${e.error}`); setListening(false); };
    r.onend = () => { setListening(false); setInterim(''); };
    try { r.start(); rec.current = r; setListening(true); setError(null); } catch (err: any) { setError(err.message); }
  }, []);
  const stop = useCallback(() => { try { rec.current?.stop(); } catch { /* ignore */ } setListening(false); }, []);
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  return { start, stop, listening, interim, error, supported: sttSupported() };
}
