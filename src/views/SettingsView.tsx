import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types';

interface SettingsViewProps {
  user: AuthUser;
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({ user, notify }: SettingsViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [accounts, setAccounts] = useState<AuthUser[]>([]);
  const [resetTarget, setResetTarget] = useState<string>('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (user.role !== 'admin') return;
    apiFetch<AuthUser[]>('/api/users')
      .then((list) => {
        setAccounts(list);
        if (list[0]) setResetTarget(list[0].id);
      })
      .catch(() => {});
  }, [user.role]);

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify('New password and confirmation do not match.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify('Your password has been updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleAdminReset(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget || resetPassword.length < 8) {
      notify('Choose an account and enter at least 8 characters.', 'error');
      return;
    }
    setResetting(true);
    try {
      await apiFetch(`/api/users/${resetTarget}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      setResetPassword('');
      notify('Account password reset successfully.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password reset failed.', 'error');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Account Settings & Access
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your profile security, update demo account passwords, and inspect role permissions.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-blue-100 overflow-hidden shrink-0 flex items-center justify-center">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="font-display font-semibold text-blue-700">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">{user.name}</h2>
          <p className="text-sm text-slate-500">
            {user.email} · {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
            {user.department ? ` · ${user.department}` : ''}
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <form
          onSubmit={handleChangePassword}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-600" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Change Your Password
            </h3>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Current password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm new password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        {user.role === 'admin' && (
          <form
            onSubmit={handleAdminReset}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-purple-700" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Manage Demo & User Passwords
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              All credentials are stored with salted scrypt hashes inside <span className="font-mono">data/users.json</span>. Select any account below to assign a new password.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account</label>
              <select
                value={resetTarget}
                onChange={(e) => setResetTarget(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.email} ({a.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New password</label>
              <input
                type="password"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={resetting}
              className="rounded-lg bg-purple-700 px-4 py-2 text-sm font-medium text-white hover:bg-purple-800 disabled:opacity-60"
            >
              {resetting ? 'Resetting...' : 'Reset Account Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
