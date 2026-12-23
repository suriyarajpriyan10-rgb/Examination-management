import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  BookOpenCheck,
  FileText,
  Users,
  ClipboardCheck,
  BarChart3,
  TicketCheck,
  Settings,
  LogOut,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react';
import { apiFetch, onUnauthorized, setSessionToken } from './lib/api';
import type { AuthUser, Subject, UserRole } from './types';
import { ToastStack, type ToastItem } from './components/Toast';
import { LoginView } from './views/LoginView';
import { DashboardView } from './views/DashboardView';
import { ScheduleView } from './views/ScheduleView';
import { QuestionBankView } from './views/QuestionBankView';
import { PaperGeneratorView } from './views/PaperGeneratorView';
import { StudentsView } from './views/StudentsView';
import { ResultsView } from './views/ResultsView';
import { AnalyticsView } from './views/AnalyticsView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';

interface NavItem {
  id: string;
  label: string;
  roles: UserRole[];
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Overview', roles: ['admin', 'teacher', 'student'], icon: LayoutDashboard },
  { id: 'schedule', label: 'Exam Schedule', roles: ['admin', 'teacher', 'student'], icon: CalendarDays },
  { id: 'question-bank', label: 'Question Bank', roles: ['admin', 'teacher'], icon: BookOpenCheck },
  { id: 'paper-generator', label: 'Paper Generator', roles: ['admin', 'teacher'], icon: FileText },
  { id: 'students', label: 'Students', roles: ['admin', 'teacher'], icon: Users },
  { id: 'results', label: 'Results & Grades', roles: ['admin', 'teacher', 'student'], icon: ClipboardCheck },
  { id: 'analytics', label: 'Analytics & ML', roles: ['admin', 'teacher'], icon: BarChart3 },
  { id: 'reports', label: 'Hall Tickets', roles: ['admin', 'teacher', 'student'], icon: TicketCheck },
  { id: 'settings', label: 'Account Settings', roles: ['admin', 'teacher', 'student'], icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // session already ended
    }
    setSessionToken(null);
    setUser(null);
    setActiveTab('dashboard');
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      setSessionToken(null);
      setUser(null);
      notify('Your session expired. Please sign in again.', 'info');
    });
  }, [notify]);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ subjects: Subject[]; departments: string[]; rooms: string[] }>('/api/reference')
      .then((ref) => {
        setSubjects(ref.subjects);
        setDepartments(ref.departments);
        setRooms(ref.rooms);
      })
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <>
        <LoginView
          onSuccess={(authedUser, aiReady) => {
            setUser(authedUser);
            setAiConfigured(aiReady);
            setActiveTab('dashboard');
            notify(`Signed in as ${authedUser.name} (${authedUser.role}).`, 'success');
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentItem = visibleNav.find((n) => n.id === activeTab) || visibleNav[0];

  function selectTab(tabId: string) {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200 shrink-0">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shrink-0">
          <GraduationCap className="h-4 w-4" />
        </div>
        <span className="font-display text-sm font-semibold tracking-tight text-slate-900 truncate">
          Exam Assistant
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = currentItem.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${
                active
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-full bg-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs font-semibold text-slate-700">
                {user.name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 capitalize truncate">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                Data Alcott Systems
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-medium text-slate-900 truncate">{currentItem.label}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Sign out
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 lg:py-8 max-w-[1380px] w-full mx-auto">
          {currentItem.id === 'dashboard' && (
            <DashboardView user={user} onNavigate={selectTab} />
          )}
          {currentItem.id === 'schedule' && (
            <ScheduleView
              user={user}
              subjects={subjects}
              departments={departments}
              rooms={rooms}
              notify={notify}
            />
          )}
          {currentItem.id === 'question-bank' && (
            <QuestionBankView subjects={subjects} notify={notify} />
          )}
          {currentItem.id === 'paper-generator' && (
            <PaperGeneratorView
              subjects={subjects}
              aiConfigured={aiConfigured}
              notify={notify}
            />
          )}
          {currentItem.id === 'students' && (
            <StudentsView user={user} departments={departments} notify={notify} />
          )}
          {currentItem.id === 'results' && (
            <ResultsView user={user} notify={notify} />
          )}
          {currentItem.id === 'analytics' && (
            <AnalyticsView notify={notify} />
          )}
          {currentItem.id === 'reports' && (
            <ReportsView user={user} notify={notify} />
          )}
          {currentItem.id === 'settings' && (
            <SettingsView user={user} notify={notify} />
          )}
        </main>

        <footer className="px-4 sm:px-8 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-1 no-print">
          <span>AI Examination Management Assistant · Data Alcott Systems (Task AI-EI-008)</span>
          <span>Prepared by Suriya Raj Priyan V · DAS017656</span>
        </footer>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
