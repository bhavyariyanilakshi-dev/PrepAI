import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, getToken, setToken, setUnauthorizedHandler } from './api';
import { Loading } from '../components/kit';

export type User = { id: number; name: string; email: string; role: 'student' | 'admin' };
type AuthState = {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); return; }
    // Only a real authentication failure ends the session. While the API is unreachable or restarting (network
    // error / 5xx), retry for a few seconds and keep the stored token so a reload restores the session.
    for (let attempt = 0; ; attempt++) {
      try { setUser((await api<{ user: User }>('/auth/me')).user); return; } catch (e: any) {
        if (e?.status === 401 || e?.status === 403) { setToken(null); setUser(null); return; }
        if (attempt >= 5) { setUser(null); return; }
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { setToken(null); setUser(null); });
    refresh().finally(() => setReady(true));
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/login', { body: { email, password } });
    setToken(r.token); setUser(r.user); return r.user;
  };
  const register = async (name: string, email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/register', { body: { name, email, password } });
    setToken(r.token); setUser(r.user); return r.user;
  };
  return <Ctx.Provider value={{ user, ready, login, register, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading label="Checking your session…" full />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
