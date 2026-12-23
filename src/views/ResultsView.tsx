import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Papa from 'papaparse';
import { Plus, Upload, FileSpreadsheet, FileDown, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadMarksheetPdf, exportToExcel } from '../lib/exports';
import { Modal } from '../components/Modal';
import type { AuthUser, Exam, ExamResult, Student } from '../types';

interface ResultsViewProps {
  user: AuthUser;
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ResultsView({ user, notify }: ResultsViewProps) {
  const [results, setResults] = useState<ExamResult[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [examFilter, setExamFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [examId, setExamId] = useState('');
  const [marksObtained, setMarksObtained] = useState(0);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const canEdit = user.role === 'admin' || user.role === 'teacher';

  async function loadAll() {
    setLoading(true);
    try {
      const [r, s, e] = await Promise.all([
        apiFetch<ExamResult[]>('/api/results'),
        apiFetch<Student[]>('/api/students'),
        apiFetch<Exam[]>('/api/exams'),
      ]);
      setResults(r);
      setStudents(s);
      setExams(e);
      if (!studentId && s[0]) setStudentId(s[0].id);
      if (!examId && e[0]) setExamId(e[0].id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load results.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const selectedExam = exams.find((e) => e.id === examId);

  async function handleSaveMark(e: FormEvent) {
    e.preventDefault();
    if (!selectedExam) return;
    if (marksObtained < 0 || marksObtained > selectedExam.maxMarks) {
      notify(`Marks must be between 0 and ${selectedExam.maxMarks}.`, 'error');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/results', {
        method: 'POST',
        body: JSON.stringify({ studentId, examId, marksObtained }),
      });
      notify('Result calculated and saved.', 'success');
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save marks.', 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleImportCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (parsed) => {
        const rows = parsed.data.map((r) => ({
          studentId: (r.studentId || r.id || '').trim(),
          examId: (r.examId || '').trim(),
          marksObtained: Number(r.marksObtained ?? r.marks ?? NaN),
        }));
        try {
          const resp = await apiFetch<{ saved: number; skipped: number; errors: string[] }>(
            '/api/results/import',
            { method: 'POST', body: JSON.stringify({ results: rows }) },
          );
          notify(`Imported ${resp.saved} marks (${resp.skipped} skipped).`, 'success');
          await loadAll();
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Marks import failed.', 'error');
        } finally {
          if (fileRef.current) fileRef.current.value = '';
        }
      },
    });
  }

  function handleDownloadStudentMarksheet(targetStudentId: string) {
    const stu = students.find((s) => s.id === targetStudentId);
    const stuResults = results.filter((r) => r.studentId === targetStudentId);
    if (!stu || stuResults.length === 0) {
      notify('No evaluated results found for this student.', 'info');
      return;
    }
    downloadMarksheetPdf(stu, stuResults);
    notify(`Downloaded marksheet for ${stu.fullName}.`, 'success');
  }

  const filtered = results.filter((r) => {
    if (examFilter && r.examId !== examFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      r.studentName.toLowerCase().includes(q) ||
      r.studentId.toLowerCase().includes(q) ||
      r.subjectCode.toLowerCase().includes(q)
    );
  });

  const avgPct =
    filtered.length > 0
      ? filtered.reduce((sum, r) => sum + r.percentage, 0) / filtered.length
      : 0;
  const passCount = filtered.filter((r) => r.status === 'Pass').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Result Processing & Grades
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Automatic percentage, grade (A+ to F), and pass/fail evaluation at 50% threshold with PDF marksheets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                Import CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              exportToExcel('examination_results.xlsx', [
                { name: 'Results', rows: filtered as unknown as Record<string, unknown>[] },
              ]);
              notify('Exported results to Excel.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setMarksObtained(75);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Enter Marks
            </button>
          )}
        </div>
      </div>

      {/* Inline Grade Scale & Summary Bar */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <div>
            <span className="text-slate-500 mr-1.5">Records:</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{filtered.length}</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">Mean:</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">{avgPct.toFixed(1)}%</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">Pass Rate:</span>
            <span className="font-mono font-semibold tabular-nums text-emerald-700">
              {filtered.length > 0 ? ((passCount / filtered.length) * 100).toFixed(1) : '0.0'}%
            </span>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Grade scale: A+ 90–100 · A 80–89 · B+ 70–79 · B 60–69 · C 50–59 · F &lt;50
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student name, ID, or subject..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={examFilter}
          onChange={(e) => setExamFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All examinations</option>
          {exams.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.subjectCode} — {ex.title}
            </option>
          ))}
        </select>
      </div>

      {/* Results Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Examination</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-4 py-3 text-right">Percentage</th>
                <th className="px-4 py-3">Grade</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Marksheet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    Loading examination results...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No results found for the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{r.studentName}</div>
                      <div className="font-mono text-xs text-slate-500">{r.studentId}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-slate-800">{r.examTitle}</div>
                      <div className="text-xs text-slate-500">{r.subjectCode} · {r.subjectName}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {r.marksObtained} / {r.maxMarks}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {r.percentage.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 font-mono font-semibold text-slate-900">{r.grade}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-medium ${
                          r.status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDownloadStudentMarksheet(r.studentId)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title="Enter or Update Student Marks"
        subtitle="Percentage, grade, and pass/fail status are computed automatically on save."
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveMark} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Student</label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} — {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Examination</label>
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.subjectCode} — {ex.title} (Max {ex.maxMarks})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Marks obtained (0–{selectedExam?.maxMarks ?? 100})
            </label>
            <input
              type="number"
              required
              min={0}
              max={selectedExam?.maxMarks ?? 100}
              step="0.5"
              value={marksObtained}
              onChange={(e) => setMarksObtained(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save & Calculate Grade'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
