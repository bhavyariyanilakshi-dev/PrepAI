import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Brain, LayoutDashboard, Target, MessageSquare, FileText, Video, Calendar, Trophy, LogOut, Code2,
  Compass, BarChart3, Bell, User, Shield, Menu, X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api, setToken } from '../lib/api';
import { fmtDate } from './kit';
import { ThemeToggle } from '../lib/theme';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
  { icon: Target, label: 'Assessments', path: '/assessments' },
  { icon: Code2, label: 'Coding', path: '/coding' },
  { icon: Video, label: 'Interview', path: '/ai-interview' },
  { icon: FileText, label: 'Resume', path: '/resume-analyzer' },
  { icon: Calendar, label: 'Planner', path: '/study-planner' },
  { icon: MessageSquare, label: 'AI Tutor', path: '/ai-tutor' },
  { icon: Compass, label: 'Career', path: '/career' },
  { icon: BarChart3, label: 'Analytics', path: '/analytics' },
  { icon: Trophy, label: 'Leaderboard', path: '/leaderboard' },
];

type Notification = { id: number; title: string; body: string | null; link: string | null; is_read: number; created_at: string };

export function Navigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const [notes, setNotes] = useState<{ notifications: Notification[]; unread: number }>({ notifications: [], unread: 0 });
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    api('/notifications').then((d) => alive && setNotes(d)).catch(() => {});
    return () => { alive = false; };
  }, [location.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBell(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  useEffect(() => setOpen(false), [location.pathname]);

  const openBell = async () => {
    setBell((b) => !b);
    if (notes.unread) { await api('/notifications/read', { method: 'POST' }).catch(() => {}); setNotes((n) => ({ ...n, unread: 0 })); }
  };
  // full reload: clears all in-memory state (safer on shared computers) and avoids redirecting the next user to this page
  const doLogout = () => { setToken(null); window.location.replace('/login'); };
  // Admins only see the links relevant to administration; students keep the full menu.
  const items = user?.role === 'admin' ? [...navItems.filter((i) => i.path === '/leaderboard'), { icon: Shield, label: 'Admin', path: '/admin' }] : navItems;
  const isActive = (p: string) => location.pathname === p || location.pathname.startsWith(`${p}/`);

  return (
    <nav className="border-b border-white/10 backdrop-blur-xl bg-slate-950/70 sticky top-0 z-50" aria-label="Main">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="flex items-center justify-between h-16 gap-3">
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center"><Brain className="w-6 h-6" /></div>
            <span className="text-xl font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">PrepAI</span>
          </Link>

          <div className="hidden lg:flex items-center gap-0.5 overflow-x-auto">
            {items.map((item) => (
              <Link key={item.path} to={item.path} title={item.label}
                className={`flex items-center gap-1.5 px-2.5 2xl:px-3 py-2 rounded-lg transition-all whitespace-nowrap ${isActive(item.path) ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}>
                <item.icon className="w-4 h-4" />
                <span className={`text-sm ${isActive(item.path) ? "inline" : "hidden 2xl:inline"}`}>{item.label}</span>
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <div className="relative" ref={bellRef}>
              <button onClick={openBell} className="p-2 rounded-lg hover:bg-white/10 transition-all relative" aria-label={`Notifications (${notes.unread} unread)`}>
                <Bell className="w-5 h-5" />
                {notes.unread > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-pink-500 text-[10px] leading-4 text-center">{notes.unread}</span>}
              </button>
              {bell && (
                <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-2xl bg-slate-900/95 border border-white/10 shadow-2xl p-2">
                  {notes.notifications.length === 0 && <div className="p-4 text-sm text-gray-400">No notifications yet.</div>}
                  {notes.notifications.map((n) => (
                    <button key={n.id} onClick={() => { setBell(false); if (n.link) navigate(n.link); }} className="w-full text-left p-3 rounded-xl hover:bg-white/5">
                      <div className="text-sm font-medium">{n.title}</div>
                      {n.body && <div className="text-xs text-gray-400 mt-0.5">{n.body}</div>}
                      <div className="text-[10px] text-gray-500 mt-1">{fmtDate(n.created_at, true)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <ThemeToggle />
            <Link to="/profile" className={`p-2 rounded-lg transition-all ${isActive('/profile') ? 'bg-white/15' : 'hover:bg-white/10'}`} aria-label="Profile" title={user?.name}><User className="w-5 h-5" /></Link>
            <button onClick={doLogout} className="p-2 rounded-lg hover:bg-white/10 transition-all" aria-label="Log out" title="Log out"><LogOut className="w-5 h-5" /></button>
            <button onClick={() => setOpen(!open)} className="lg:hidden p-2 rounded-lg hover:bg-white/10" aria-label="Menu" aria-expanded={open}>{open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}</button>
          </div>
        </div>
        {open && (
          <div className="lg:hidden pb-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {items.map((item) => (
              <Link key={item.path} to={item.path} className={`flex items-center gap-2 px-3 py-2.5 rounded-lg ${isActive(item.path) ? 'bg-gradient-to-r from-purple-600 to-blue-600' : 'bg-white/5 hover:bg-white/10'}`}>
                <item.icon className="w-4 h-4" /><span className="text-sm">{item.label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen text-white">
      <Navigation />
      <main className="max-w-7xl mx-auto px-4 md:px-6 py-8">{children}</main>
    </div>
  );
}
