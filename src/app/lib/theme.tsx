// Dark / light theme.
// - Applied as a class on <html> ("dark" or "light"); CSS in styles/theme.css remaps the palette for light mode.
// - Restored instantly on load from localStorage (see the inline script in index.html, which avoids a flash).
// - When signed in, the choice is saved to the user's profile in PostgreSQL and restored on the next login,
//   on any device. The server value wins on login; a change made while signed in is written back.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { api } from './api';
import { useAuth } from './auth';

export type Theme = 'dark' | 'light';
const KEY = 'prepai_theme';

function stored(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}
function apply(t: Theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', t === 'dark');
  root.classList.toggle('light', t === 'light');
  root.style.colorScheme = t;
  try { localStorage.setItem(KEY, t); } catch { /* storage unavailable */ }
}

const Ctx = createContext<{ theme: Theme; setTheme: (t: Theme) => void; toggle: () => void } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<Theme>(stored);

  useEffect(() => { apply(theme); }, [theme]);

  // On login (or page load with a session) adopt the theme saved on the account, if any.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api<{ theme: Theme | null }>('/profile/preferences')
      .then((p) => {
        if (!alive) return;
        if (p.theme) setThemeState(p.theme);
        else api('/profile/preferences', { method: 'PUT', body: { theme: stored() } }).catch(() => {}); // first time: save current choice
      })
      .catch(() => { /* keep local theme if the server is unreachable */ });
    return () => { alive = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    if (user) api('/profile/preferences', { method: 'PUT', body: { theme: t } }).catch(() => { /* saved locally; synced next time */ });
  }, [user]);
  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme, setTheme]);

  return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTheme must be used inside ThemeProvider');
  return c;
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button onClick={toggle} className={`p-2 rounded-lg hover:bg-white/10 transition-all ${className}`} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
}
