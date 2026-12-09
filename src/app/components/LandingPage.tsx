import { Link } from 'react-router';
import { ThemeToggle } from '../lib/theme';
import { Brain, Sparkles, Target, TrendingUp, Zap, Code2, Video, FileText, Calendar, Compass, MessageSquare, Trophy } from 'lucide-react';
import { useAuth } from '../lib/auth';
import robot from '../../assets/robot-interviewer.png';

export function LandingPage() {
  const { user } = useAuth();
  const features = [
    { icon: Target, title: 'Aptitude & Technical Tests', desc: 'Timed, topic-wise MCQ tests with instant percentage scores and explanations' },
    { icon: Code2, title: 'Coding Practice', desc: 'Write code in Python, Java, C, C++ or JavaScript and get graded on hidden test cases' },
    { icon: Video, title: 'AI Mock Interviews', desc: 'Practise HR and technical interviews with a friendly robot interviewer that speaks and listens' },
    { icon: FileText, title: 'Resume Analyzer', desc: 'Skill extraction, job-description matching and concrete improvement suggestions' },
    { icon: Calendar, title: 'Adaptive Study Planner', desc: 'Daily and weekly plans built from your weak topics, updated as you improve' },
    { icon: MessageSquare, title: 'AI Learning Assistant', desc: 'Ask doubts, get step-by-step solutions and practice questions' },
    { icon: Compass, title: 'Skill Gap & Careers', desc: 'Compare your skills with job roles and see your readiness percentage' },
    { icon: TrendingUp, title: 'Performance Analytics', desc: 'Topic accuracy, trends, weekly/monthly reports you can download' },
  ];
  const workflow = ['Build your profile & pick a target role', 'Upload your resume for analysis', 'Take aptitude, technical & coding assessments', 'Get weak areas and a personalised plan', 'Practise AI mock interviews', 'Track your preparation percentage'];
  const start = user ? '/dashboard' : '/login';

  return (
    <div className="min-h-screen text-white">
      <header className="border-b border-white/10 backdrop-blur-xl bg-white/5">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center"><Brain className="w-6 h-6" /></div>
            <span className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">PrepAI</span>
          </div>
          <nav className="flex items-center gap-4 md:gap-6">
            <ThemeToggle />
            <a href="#features" className="hidden md:inline hover:text-purple-400 transition-colors">Features</a>
            <a href="#how" className="hidden md:inline hover:text-purple-400 transition-colors">How it works</a>
            <Link to={start} className="px-6 py-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all">{user ? 'Open Dashboard' : 'Sign In'}</Link>
          </nav>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-6 py-16 grid lg:grid-cols-2 gap-10 items-center">
        <div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-500/20 border border-purple-500/30 mb-6">
            <Sparkles className="w-4 h-4 text-purple-400" /><span className="text-sm text-purple-300">AI-Powered Placement Preparation</span>
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6 bg-gradient-to-r from-white via-purple-200 to-blue-200 bg-clip-text text-transparent">Get placement-ready with AI</h1>
          <p className="text-xl text-gray-300 mb-10">
            PrepAI helps students and job seekers prepare for campus and off-campus placements — aptitude, technical subjects,
            coding, resumes and interviews — with percentage-based scoring that shows exactly where you stand.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link to={start} className="px-8 py-4 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all shadow-lg shadow-purple-500/50 flex items-center gap-2"><span>{user ? 'Continue preparing' : 'Get Started Free'}</span><Zap className="w-5 h-5" /></Link>
            <a href="#features" className="px-8 py-4 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/20 transition-all">Explore features</a>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute inset-6 bg-gradient-to-br from-purple-500/30 to-blue-500/30 blur-3xl rounded-full" />
          <img src={robot} alt="PrepAI's robot interviewer" className="relative rounded-3xl border border-white/10 shadow-2xl" />
          <div className="absolute -bottom-4 left-6 right-6 p-4 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/10 text-sm">
            <span className="text-purple-300 font-medium">AI Interviewer:</span> "Tell me about a project you're proud of."
          </div>
        </div>
      </section>

      <section id="features" className="max-w-7xl mx-auto px-6 py-16">
        <h2 className="text-4xl font-bold text-center mb-4">Everything for placement preparation</h2>
        <p className="text-gray-400 text-center mb-12 max-w-2xl mx-auto">Aptitude, technical knowledge, coding, interviews and resumes — connected in one platform.</p>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f) => (
            <div key={f.title} className="p-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 hover:bg-white/10 hover:border-purple-500/50 transition-all group">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/20 to-blue-500/20 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform"><f.icon className="w-6 h-6 text-purple-400" /></div>
              <h3 className="text-xl font-semibold mb-2">{f.title}</h3>
              <p className="text-gray-400 text-sm">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="max-w-5xl mx-auto px-6 py-16">
        <h2 className="text-4xl font-bold text-center mb-10">How it works</h2>
        <ol className="grid md:grid-cols-3 gap-4">
          {workflow.map((w, i) => (
            <li key={w} className="p-5 rounded-2xl bg-white/5 border border-white/10 flex gap-4 items-start">
              <span className="w-8 h-8 shrink-0 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center font-bold">{i + 1}</span>
              <span className="text-gray-200">{w}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="relative p-12 rounded-3xl bg-gradient-to-br from-purple-600/20 to-blue-600/20 backdrop-blur-xl border border-white/10 overflow-hidden text-center">
          <Trophy className="w-10 h-10 mx-auto mb-4 text-yellow-400" />
          <h2 className="text-4xl font-bold mb-4">Ready to measure your placement readiness?</h2>
          <p className="text-gray-300 mb-8 max-w-2xl mx-auto">Create a free account, take a diagnostic test and get your first preparation percentage in minutes.</p>
          <Link to={start} className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all shadow-lg shadow-purple-500/50"><span>Start preparing now</span><Sparkles className="w-5 h-5" /></Link>
        </div>
      </section>

      <footer className="border-t border-white/10 backdrop-blur-xl bg-white/5 mt-10">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-sm text-gray-400">
          <div className="flex items-center gap-2"><Brain className="w-5 h-5 text-purple-400" /><span className="font-semibold text-white">PrepAI</span> — AI-powered placement preparation & career readiness</div>
          <div>© {new Date().getFullYear()} PrepAI</div>
        </div>
      </footer>
    </div>
  );
}
