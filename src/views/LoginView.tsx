import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, ArrowRight, GraduationCap } from 'lucide-react';
import { apiFetch, setSessionToken } from '../lib/api';
import type { AuthUser } from '../types';

interface LoginViewProps {
  onSuccess: (user: AuthUser, aiConfigured: boolean) => void;
}

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@dataalcott.edu', pass: 'Admin@2026', note: 'Full institutional control' },
  { role: 'Teacher', email: 'teacher@dataalcott.edu', pass: 'Teacher@2026', note: 'Questions, papers & marks' },
  { role: 'Student', email: 'student@dataalcott.edu', pass: 'Student@2026', note: 'Results & hall tickets' },
];

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('admin@dataalcott.edu');
  const [password, setPassword] = useState('Admin@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: AuthUser; aiConfigured: boolean }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        },
      );
      setSessionToken(data.token);
      onSuccess(data.user, data.aiConfigured);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-white">
      {/* Left architectural academic showcase */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-slate-900">
        <img
          src="/src/assets/images/campus_exam_hall_1798033994243.jpg"
          alt="Modern university examination hall atrium"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-blue-950/35" />
        <div className="absolute inset-0 flex flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/90 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              Data Alcott Systems
            </span>
          </div>

          <div className="max-w-xl">
            <p className="text-sm font-medium text-blue-200 mb-3">
              AI Examination Management Assistant · Task AI-EI-008
            </p>
            <h1 className="font-display text-4xl xl:text-5xl font-semibold leading-tight tracking-tight text-white">
              Orchestrate every examination cycle with clarity.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-200 max-w-lg">
              Automate conflict-free scheduling, curate question banks with TF-IDF duplicate detection, draft balanced papers, process grades, and issue verified hall tickets from one unified workspace.
            </p>
            <div className="mt-8 flex items-center gap-6 text-sm text-slate-300 border-t border-white/15 pt-6">
              <span>Role-based access</span>
              <span aria-hidden="true">·</span>
              <span>NLP & ML analytics</span>
              <span aria-hidden="true">·</span>
              <span>PDF & Excel exports</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right login panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 bg-slate-50/60">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display text-base font-semibold text-slate-900">
              Data Alcott Systems
            </span>
          </div>

          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to your portal
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Enter your institutional credentials to access the examination dashboard.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@dataalcott.edu"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-9 border-t border-slate-200 pt-6">
            <p className="text-xs font-medium text-slate-500 mb-3">
              Demo accounts for testing (select to autofill)
            </p>
            <div className="grid gap-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const active = email === acct.email;
                return (
                  <button
                    key={acct.role}
                    type="button"
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword(acct.pass);
                      setError('');
                    }}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                        <span>{acct.role}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-normal text-slate-500 truncate">
                          {acct.note}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 truncate">
                        {acct.email} / {acct.pass}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Passwords are stored hashed with scrypt. After signing in, open Account Settings to change your password or reset demo user passwords (Admin).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
