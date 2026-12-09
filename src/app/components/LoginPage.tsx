import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Brain, Mail, Lock, ArrowRight, User as UserIcon, Loader2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { ErrorBox } from './kit';
import { ThemeToggle } from '../lib/theme';

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 text-white relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-600/30 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-600/30 rounded-full blur-3xl" />
      </div>
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center"><Brain className="w-7 h-7" /></div>
          <span className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">PrepAI</span>
        </Link>
        <div className="p-8 rounded-3xl bg-white/5 backdrop-blur-xl border border-white/10 shadow-2xl">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">{title}</h1>
            <p className="text-gray-400">{subtitle}</p>
          </div>
          {children}
        </div>
        <p className="text-center mt-6 text-sm text-gray-500"><Link to="/" className="hover:text-purple-400 transition-colors">← Back to home</Link></p>
      </div>
    </div>
  );
}

const field = 'w-full pl-12 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 focus:border-purple-500 focus:outline-none transition-colors placeholder:text-gray-500';
const submitCls = 'w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all shadow-lg shadow-purple-500/30 flex items-center justify-center gap-2 group disabled:opacity-60';

export function LoginPage() {
  const navigate = useNavigate();
  const loc = useLocation() as any;
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<{ message: string; link?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null); setInfo(null);
    if (mode !== 'forgot' && password.length < 8) return setError('Password must be at least 8 characters.');
    if (mode === 'signup' && !(/[A-Za-z]/.test(password) && /[0-9]/.test(password))) return setError('Password must contain letters and numbers.');
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const r = await api('/auth/forgot-password', { body: { email } });
        setInfo({ message: r.message + (r.note ? ` ${r.note}` : ''), link: r.devResetLink });
      } else {
        const u = mode === 'signup' ? await register(name, email, password) : await login(email, password);
        navigate(loc.state?.from || (u.role === 'admin' ? '/admin' : mode === 'signup' ? '/profile' : '/dashboard'), { replace: true });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const titles = { login: ['Welcome Back', 'Continue your placement preparation'], signup: ['Create Account', 'Start your AI-powered placement journey'], forgot: ['Reset Password', 'We will generate a secure reset link'] } as const;

  return (
    <AuthLayout title={titles[mode][0]} subtitle={titles[mode][1]}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {mode === 'signup' && (
          <div>
            <label htmlFor="name" className="block text-sm mb-2 text-gray-300">Full Name</label>
            <div className="relative">
              <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input id="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" className={field} autoComplete="name" />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="email" className="block text-sm mb-2 text-gray-300">Email Address</label>
          <div className="relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={field} autoComplete="email" />
          </div>
        </div>
        {mode !== 'forgot' && (
          <div>
            <label htmlFor="password" className="block text-sm mb-2 text-gray-300">Password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={field} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
            </div>
            {mode === 'signup' && <p className="text-xs text-gray-500 mt-1">At least 8 characters with letters and numbers.</p>}
          </div>
        )}
        {mode === 'login' && (
          <div className="text-right text-sm">
            <button type="button" onClick={() => { setMode('forgot'); setError(null); }} className="text-purple-400 hover:text-purple-300">Forgot password?</button>
          </div>
        )}
        {error && <ErrorBox error={error} />}
        {info && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm">
            {info.message}
            {info.link && <a href={info.link} className="block mt-2 underline break-all text-emerald-100">Open reset link</a>}
          </div>
        )}
        <button type="submit" disabled={busy} className={submitCls}>
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>{mode === 'signup' ? 'Create Account' : mode === 'forgot' ? 'Send Reset Link' : 'Sign In'}</span>}
          {!busy && <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
        </button>
      </form>
      <div className="mt-6 text-center text-sm text-gray-400">
        {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
        <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setInfo(null); }} className="text-purple-400 hover:text-purple-300 font-medium">
          {mode === 'login' ? 'Sign up' : 'Sign in'}
        </button>
      </div>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const token = params.get('token') || '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await api('/auth/reset-password', { body: { token, password } });
      setDone(true);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Your reset link is valid for 30 minutes">
      {!token ? <ErrorBox error="This reset link is missing its token. Request a new one from the login page." /> : done ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200">Password updated. Redirecting to login…</div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="relative"><Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" /><input type="password" aria-label="New password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" className={field} autoComplete="new-password" /></div>
          <div className="relative"><Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" /><input type="password" aria-label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm password" className={field} autoComplete="new-password" /></div>
          {error && <ErrorBox error={error} />}
          <button disabled={busy} className={submitCls}>{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Update password'}</button>
        </form>
      )}
    </AuthLayout>
  );
}
