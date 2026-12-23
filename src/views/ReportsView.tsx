import { useEffect, useState } from 'react';
import { FileDown, Printer, FileSpreadsheet, GraduationCap } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  downloadHallTicketPdf,
  downloadMarksheetPdf,
  downloadSummaryReportPdf,
  exportToExcel,
} from '../lib/exports';
import type { AuthUser, Exam, ExamResult, Student, StudentPrediction } from '../types';

interface ReportsViewProps {
  user: AuthUser;
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ReportsView({ user, notify }: ReportsViewProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [predictions, setPredictions] = useState<StudentPrediction[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<Student[]>('/api/students'),
      apiFetch<Exam[]>('/api/exams'),
      apiFetch<ExamResult[]>('/api/results'),
      apiFetch<StudentPrediction[]>('/api/analytics/predictions'),
    ])
      .then(([s, e, r, p]) => {
        if (!active) return;
        setStudents(s);
        setExams(e);
        setResults(r);
        setPredictions(p);
        const initial =
          (user.studentId && s.find((st) => st.id === user.studentId)?.id) ||
          s[0]?.id ||
          '';
        setSelectedStudentId(initial);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Unable to load reports.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.studentId]);

  const student = students.find((s) => s.id === selectedStudentId);
  const relevantExams = student
    ? exams.filter(
        (e) =>
          e.status === 'Scheduled' &&
          (e.department === student.department || e.section === 'All') &&
          (e.section === 'All' || e.section === student.section),
      )
    : [];
  const studentResults = student ? results.filter((r) => r.studentId === student.id) : [];

  function handleFullExcelExport() {
    exportToExcel(`Examination_Workbook_${new Date().toISOString().slice(0, 10)}.xlsx`, [
      { name: 'Students', rows: students as unknown as Record<string, unknown>[] },
      { name: 'Exams', rows: exams as unknown as Record<string, unknown>[] },
      { name: 'Results', rows: results as unknown as Record<string, unknown>[] },
      { name: 'ML Predictions', rows: predictions as unknown as Record<string, unknown>[] },
    ]);
    notify('Downloaded comprehensive Excel workbook.', 'success');
  }

  function handleSummaryPdf() {
    const avg =
      results.length > 0
        ? (results.reduce((s, r) => s + r.percentage, 0) / results.length).toFixed(1)
        : '0.0';
    const passRate =
      results.length > 0
        ? ((results.filter((r) => r.status === 'Pass').length / results.length) * 100).toFixed(1)
        : '0.0';

    downloadSummaryReportPdf(
      'Comprehensive Examination Report',
      [
        { label: 'Students', value: String(students.length) },
        { label: 'Examinations', value: String(exams.length) },
        { label: 'Average Score', value: `${avg}%` },
        { label: 'Pass Rate', value: `${passRate}%` },
      ],
      results,
    );
    notify('Downloaded Examination Report PDF.', 'success');
  }

  if (loading) {
    return <div className="h-96 rounded-xl border border-slate-200 bg-white animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Hall Tickets & Examination Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Preview, print, and download official admit cards, individual marksheets, and consolidated reports.
          </p>
        </div>
        {user.role !== 'student' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFullExcelExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel Workbook
            </button>
            <button
              type="button"
              onClick={handleSummaryPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <FileDown className="h-4 w-4" />
              Summary Report PDF
            </button>
          </div>
        )}
      </div>

      {/* Selector & Quick Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <label htmlFor="hall-ticket-student" className="text-sm font-medium text-slate-700 whitespace-nowrap">
            Candidate
          </label>
          <select
            id="hall-ticket-student"
            value={selectedStudentId}
            disabled={user.role === 'student'}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} — {s.fullName}
              </option>
            ))}
          </select>
        </div>
        {student && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              Print
            </button>
            <button
              type="button"
              onClick={() => downloadMarksheetPdf(student, studentResults)}
              disabled={studentResults.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <FileDown className="h-4 w-4" />
              Marksheet PDF
            </button>
            <button
              type="button"
              onClick={() => {
                downloadHallTicketPdf(student, relevantExams);
                notify(`Downloaded Hall Ticket for ${student.fullName}.`, 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <FileDown className="h-4 w-4" />
              Hall Ticket PDF
            </button>
          </div>
        )}
      </div>

      {/* Printable Official Hall Ticket Sheet */}
      {student ? (
        <article className="print-area mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-blue-900 px-8 py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-lg bg-white/15 flex items-center justify-center">
                <GraduationCap className="h-6 w-6 text-white" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight">
                  Examination Hall Ticket
                </h2>
                <p className="text-xs text-blue-200">
                  Data Alcott Systems · Office of the Controller of Examinations
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-blue-200">Seat Allocation</p>
              <p className="font-mono text-xl font-semibold tabular-nums">
                {student.seatNumber || 'TBD'}
              </p>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 border-b border-slate-200 pb-6">
              <div className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm flex-1">
                <div>
                  <p className="text-xs text-slate-500">Candidate Name</p>
                  <p className="font-semibold text-slate-900 mt-0.5">{student.fullName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Student ID</p>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">{student.id}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Department</p>
                  <p className="text-slate-800 mt-0.5">{student.department}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Semester & Section</p>
                  <p className="text-slate-800 mt-0.5">
                    Semester {student.semester} · Section {student.section}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="text-slate-700 mt-0.5">{student.email}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Phone</p>
                  <p className="font-mono text-slate-700 mt-0.5">{student.phone}</p>
                </div>
              </div>
              <div className="h-24 w-20 rounded-lg border border-slate-300 bg-slate-50 flex flex-col items-center justify-center shrink-0 overflow-hidden">
                {user.studentId === student.id && user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={student.fullName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xl font-semibold text-slate-500">
                    {student.fullName
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')}
                  </span>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Authorized Examination Timetable
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Subject / Paper</th>
                      <th className="px-4 py-2.5">Room</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {relevantExams.map((e) => (
                      <tr key={e.id}>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap">{e.date}</td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap">
                          {e.startTime}–{e.endTime}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium">{e.subjectCode}</td>
                        <td className="px-4 py-2.5 text-slate-800">{e.title}</td>
                        <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">{e.room}</td>
                      </tr>
                    ))}
                    {relevantExams.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                          No upcoming scheduled examinations match this candidate's cohort.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1.5 border-t border-slate-200 pt-5">
              <p className="font-semibold text-slate-800">Important Instructions</p>
              <p>1. Arrive at the examination hall at least 20 minutes prior to the scheduled start time.</p>
              <p>2. Present both this hall ticket and your institutional identity card to the invigilator.</p>
              <p>3. Mobile phones, smartwatches, and unauthorized reference materials are strictly prohibited.</p>
            </div>

            <div className="grid grid-cols-2 gap-12 pt-10 text-xs text-slate-500">
              <div className="border-t border-slate-300 pt-2">Candidate Signature</div>
              <div className="border-t border-slate-300 pt-2 text-right">Controller of Examinations</div>
            </div>
          </div>
        </article>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Add a student record to generate hall tickets.
        </div>
      )}
    </div>
  );
}
