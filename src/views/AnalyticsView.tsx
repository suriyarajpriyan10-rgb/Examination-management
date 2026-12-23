import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { DashboardSummary, StudentPrediction } from '../types';

interface AnalyticsViewProps {
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const GRADE_COLORS: Record<string, string> = {
  'A+': '#1D4ED8',
  A: '#2563EB',
  'B+': '#6D28D9',
  B: '#7C3AED',
  C: '#D97706',
  F: '#DC2626',
};

export function AnalyticsView({ notify }: AnalyticsViewProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [predictions, setPredictions] = useState<StudentPrediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [riskFilter, setRiskFilter] = useState<'All' | StudentPrediction['riskLevel']>('All');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<DashboardSummary>('/api/dashboard'),
      apiFetch<StudentPrediction[]>('/api/analytics/predictions'),
    ])
      .then(([dash, preds]) => {
        if (!active) return;
        setSummary(dash);
        setPredictions(preds);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Unable to load analytics.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading || !summary) {
    return (
      <div className="space-y-6">
        <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  const filteredPreds = predictions.filter(
    (p) => riskFilter === 'All' || p.riskLevel === riskFilter,
  );

  const atRiskCount = predictions.filter((p) => p.riskLevel === 'At Risk').length;
  const attentionCount = predictions.filter((p) => p.riskLevel === 'Needs Attention').length;
  const onTrackCount = predictions.filter((p) => p.riskLevel === 'On Track').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Performance Analytics & Predictions
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Grade distributions, subject pass benchmarks, and linear-trend regression forecasts for upcoming exams.
        </p>
      </div>

      {/* Cohort Risk Summary */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-emerald-700">On Track</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">{onTrackCount}</p>
          <p className="mt-1 text-xs text-slate-500">Predicted ≥ 70% with steady trend</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-amber-700">Needs Attention</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">{attentionCount}</p>
          <p className="mt-1 text-xs text-slate-500">Score 55–69% or declining trajectory</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium text-rose-700">At Risk</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">{atRiskCount}</p>
          <p className="mt-1 text-xs text-slate-500">Predicted &lt; 55% or low pass probability</p>
        </div>
      </div>

      {/* Grade Distribution Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Grade Distribution
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          Count of evaluated exam records across grading tiers
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.gradeDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="grade" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }} />
              <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]} maxBarSize={54}>
                {summary.gradeDistribution.map((entry) => (
                  <Cell key={entry.grade} fill={GRADE_COLORS[entry.grade] || '#2563EB'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ML Student Performance Predictions Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Student Performance Forecast (OLS Trend Model)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Damped linear regression on historical exam percentages estimating next score and pass probability
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 self-start">
            {(['All', 'At Risk', 'Needs Attention', 'On Track'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setRiskFilter(level)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  riskFilter === level ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3 text-right">Current Avg</th>
                <th className="px-4 py-3 text-right">Predicted Next</th>
                <th className="px-4 py-3 text-right">Trend</th>
                <th className="px-4 py-3 text-right">Pass Prob.</th>
                <th className="px-4 py-3">Risk Level</th>
                <th className="px-5 py-3">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPreds.map((p) => (
                <tr key={p.studentId} className="hover:bg-slate-50/70 align-top">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{p.studentName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {p.studentId} · {p.department}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {p.averagePercentage.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-purple-700">
                    {p.predictedNextScore.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-slate-700">
                      {p.trendSlope > 0.5 ? (
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                      ) : p.trendSlope < -0.5 ? (
                        <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
                      ) : (
                        <Minus className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      {p.trendSlope > 0 ? `+${p.trendSlope}` : p.trendSlope}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {p.passProbability}%
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`text-xs font-medium ${
                        p.riskLevel === 'On Track'
                          ? 'text-emerald-700'
                          : p.riskLevel === 'Needs Attention'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {p.riskLevel}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs leading-snug">
                    {p.recommendation}
                  </td>
                </tr>
              ))}
              {filteredPreds.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    No students fall into the selected risk tier.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
