import { BrowserRouter, Routes, Route, Navigate } from 'react-router';
import { AuthProvider, RequireAuth } from './lib/auth';
import { ThemeProvider } from './lib/theme';
import { LandingPage } from './components/LandingPage';
import { LoginPage, ResetPasswordPage } from './components/LoginPage';
import { StudentDashboard } from './components/StudentDashboard';
import { AssessmentsHub } from './components/AssessmentsHub';
import { MockTestInterface } from './components/MockTestInterface';
import { CodingPractice, CodingProblem } from './components/CodingPractice';
import { AITutorChat } from './components/AITutorChat';
import { ResumeAnalyzer } from './components/ResumeAnalyzer';
import { AIInterviewDashboard } from './components/AIInterviewDashboard';
import { InterviewSession } from './components/InterviewSession';
import { StudyPlanner } from './components/StudyPlanner';
import { Leaderboard } from './components/Leaderboard';
import { AdminDashboard } from './components/AdminDashboard';
import { ProfilePage } from './components/ProfilePage';
import { CareerPage } from './components/CareerPage';
import { AnalyticsPage } from './components/AnalyticsPage';

const P = (el: JSX.Element, admin = false) => <RequireAuth admin={admin}>{el}</RequireAuth>;

export default function App() {
  return (
    <div className="app-bg min-h-screen">
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/dashboard" element={P(<StudentDashboard />)} />
            <Route path="/profile" element={P(<ProfilePage />)} />
            <Route path="/assessments" element={P(<AssessmentsHub />)} />
            <Route path="/assessments/:id" element={P(<MockTestInterface />)} />
            <Route path="/mock-test" element={<Navigate to="/assessments" replace />} />
            <Route path="/coding" element={P(<CodingPractice />)} />
            <Route path="/coding/:slug" element={P(<CodingProblem />)} />
            <Route path="/ai-tutor" element={P(<AITutorChat />)} />
            <Route path="/resume-analyzer" element={P(<ResumeAnalyzer />)} />
            <Route path="/ai-interview" element={P(<AIInterviewDashboard />)} />
            <Route path="/ai-interview/:id" element={P(<InterviewSession />)} />
            <Route path="/study-planner" element={P(<StudyPlanner />)} />
            <Route path="/career" element={P(<CareerPage />)} />
            <Route path="/analytics" element={P(<AnalyticsPage />)} />
            <Route path="/leaderboard" element={P(<Leaderboard />)} />
            <Route path="/admin" element={P(<AdminDashboard />, true)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
