import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Calendar, ArrowRight, FileText, Users, BookOpen, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser, DashboardSummary } from '../types';

interface DashboardViewProps {
  user: AuthUser;
  onNavigate: (tab: string) => void;
}

export function DashboardView({ user, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardSummary>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || 'Dashboard data is currently unavailable.'}
      </div>
    );
  }

  const statItems = [
    { label: 'Total Students', value: data.stats.totalStudents.toLocaleString(), sub: 'Enrolled candidates', icon: Users },
    { label: 'Total Teachers', value: data.stats.totalTeachers.toLocaleString(), sub: 'Active faculty', icon: BookOpen },
    { label: 'Total Examinations', value: data.stats.totalExams.toLocaleString(), sub: 'All cycles', icon: Calendar },
    { label: 'Upcoming Exams', value: data.stats.upcomingExams.toLocaleString(), sub: 'Scheduled ahead', icon: Calendar },
    { label: 'Total Subjects', value: data.stats.totalSubjects.toLocaleString(), sub: 'Across departments', icon: BookOpen },
    { label: 'Question Bank Size', value: data.stats.questionBankSize.toLocaleString(), sub: 'Verified entries', icon: FileText },
    { label: 'Average Score', value: `${data.stats.averageScore.toFixed(1)}%`, sub: 'Evaluated exams', icon: CheckCircle2 },
    { label: 'Overall Pass Rate', value: `${data.stats.passPercentage.toFixed(1)}%`, sub: 'Pass threshold 50%', icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting & contextual actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'student'
              ? `Student ID ${user.studentId || '—'} · ${user.department || 'Academic Portal'} · Live examination schedule and performance summary`
              : 'Live metrics computed directly from examination schedules, question bank, and published results.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {user.role !== 'student' ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('paper-generator')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Generate Paper
              </button>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
              >
                Schedule Exam
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              Download Hall Ticket
            </button>
          )}
        </div>
      </div>

      {/* Student personal snapshot (only shown for student role) */}
      {data.studentSnapshot && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-purple-700">
                Personal Performance Summary
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
                {data.studentSnapshot.student.fullName}
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {data.studentSnapshot.student.department} · Semester {data.studentSnapshot.student.semester} · Section {data.studentSnapshot.student.section} · Seat {data.studentSnapshot.student.seatNumber || 'TBD'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-6 md:gap-10">
              <div>
                <p className="text-xs text-slate-500">Current Average</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {data.studentSnapshot.average.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Exams Passed</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {data.studentSnapshot.passedCount}/{data.studentSnapshot.totalTaken}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Predicted Next</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-purple-700">
                  {data.studentSnapshot.prediction?.predictedNextScore.toFixed(1) ?? '—'}%
                </p>
              </div>
            </div>
          </div>
          {data.studentSnapshot.prediction && (
            <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-600">
              {data.studentSnapshot.prediction.recommendation}
            </p>
          )}
        </section>
      )}

      {/* 8 KPI Cards — clean single-level elevation */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{item.label}</span>
                <Icon className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
              <div className="mt-3">
                <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-slate-900">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Interactive Analytics Charts */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Examination Performance Trend
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Average score and pass percentage across evaluated examinations
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.scoreTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="average"
                  name="Average Score (%)"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#scoreGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="passRate"
                  name="Pass Rate (%)"
                  stroke="#6D28D9"
                  strokeWidth={2}
                  fillOpacity={0}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Subject-wise Performance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean marks percentage compared with pass rate by subject code
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjectPerformance} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="subjectCode" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="average" name="Average (%)" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="passRate" name="Pass Rate (%)" fill="#6D28D9" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Upcoming Schedule & Recent Activity */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Upcoming Examinations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Next scheduled assessments and room allocations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              View schedule
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Examination</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-6 py-3 text-right">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.upcomingSchedule.map((exam) => (
                  <tr key={exam.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{exam.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {exam.subjectCode} · {exam.department} · Sem {exam.semester}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      <div>{exam.date}</div>
                      <div className="text-slate-500 mt-0.5">
                        {exam.startTime}–{exam.endTime}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{exam.room}</td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {exam.maxMarks}
                    </td>
                  </tr>
                ))}
                {data.upcomingSchedule.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-sm text-slate-500">
                      No upcoming examinations scheduled yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Activity
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest updates across the examination lifecycle
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {data.recentActivities.map((act) => (
              <li key={act.id} className="px-6 py-3.5">
                <p className="text-sm text-slate-800 leading-snug">{act.action}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {act.actor} · {new Date(act.timestamp).toLocaleDateString()} {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
