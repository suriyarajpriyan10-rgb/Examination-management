import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, Pencil, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { Modal } from '../components/Modal';
import type { AuthUser, Exam, ScheduleConflict, Subject } from '../types';

interface ScheduleViewProps {
  user: AuthUser;
  subjects: Subject[];
  departments: string[];
  rooms: string[];
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const EMPTY_FORM = {
  title: '',
  subjectCode: '',
  department: 'AI & Data Science',
  semester: 5,
  section: 'All',
  date: '2027-01-22',
  startTime: '09:30',
  endTime: '12:30',
  room: 'Hall A-101',
  maxMarks: 100,
  status: 'Scheduled' as Exam['status'],
};

export function ScheduleView({ user, subjects, departments, rooms, notify }: ScheduleViewProps) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | Exam['status']>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [conflicts, setConflicts] = useState<ScheduleConflict[]>([]);
  const [checkedClean, setCheckedClean] = useState(false);
  const [saving, setSaving] = useState(false);

  const canManage = user.role === 'admin' || user.role === 'teacher';
  const canDelete = user.role === 'admin';

  async function loadExams() {
    setLoading(true);
    try {
      const data = await apiFetch<Exam[]>('/api/exams');
      setExams(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load examinations.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExams();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      subjectCode: subjects[0]?.code || 'AI302',
      department: departments[0] || 'AI & Data Science',
      room: rooms[0] || 'Hall A-101',
    });
    setConflicts([]);
    setCheckedClean(false);
    setModalOpen(true);
  }

  function openEdit(exam: Exam) {
    setEditingId(exam.id);
    setForm({
      title: exam.title,
      subjectCode: exam.subjectCode,
      department: exam.department,
      semester: exam.semester,
      section: exam.section,
      date: exam.date,
      startTime: exam.startTime,
      endTime: exam.endTime,
      room: exam.room,
      maxMarks: exam.maxMarks,
      status: exam.status,
    });
    setConflicts([]);
    setCheckedClean(false);
    setModalOpen(true);
  }

  async function runConflictCheck() {
    setCheckedClean(false);
    try {
      const res = await apiFetch<{ hasConflicts: boolean; conflicts: ScheduleConflict[] }>(
        '/api/exams/check-conflicts',
        {
          method: 'POST',
          body: JSON.stringify({ ...form, id: editingId || undefined }),
        },
      );
      setConflicts(res.conflicts);
      setCheckedClean(!res.hasConflicts);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Conflict check failed.', 'error');
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setConflicts([]);
    try {
      if (editingId) {
        await apiFetch(`/api/exams/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('Examination schedule updated.', 'success');
      } else {
        await apiFetch('/api/exams', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('Examination scheduled with zero conflicts.', 'success');
      }
      setModalOpen(false);
      await loadExams();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && typeof err.data === 'object' && err.data && 'conflicts' in err.data) {
        setConflicts((err.data as { conflicts: ScheduleConflict[] }).conflicts);
      } else {
        notify(err instanceof Error ? err.message : 'Unable to save examination.', 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(exam: Exam) {
    try {
      await apiFetch(`/api/exams/${exam.id}`, { method: 'DELETE' });
      notify(`Deleted "${exam.title}".`, 'success');
      await loadExams();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete examination.', 'error');
    }
  }

  const filtered = exams.filter((ex) => {
    const matchStatus = statusFilter === 'All' || ex.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchQ =
      !q ||
      ex.title.toLowerCase().includes(q) ||
      ex.subjectCode.toLowerCase().includes(q) ||
      ex.room.toLowerCase().includes(q) ||
      ex.department.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Examination Schedule
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage exam dates, halls, and student groups with automatic room and cohort conflict detection.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Create Examination
          </button>
        )}
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by exam, subject, or room..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 self-start">
          {(['All', 'Scheduled', 'Completed', 'Draft'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Schedule Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Examination</th>
                <th className="px-4 py-3">Cohort</th>
                <th className="px-4 py-3">Date & Window</th>
                <th className="px-4 py-3">Room</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-4 py-3">Status</th>
                {canManage && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="px-6 py-8 text-center text-slate-500">
                    Loading examination timetable...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="px-6 py-10 text-center text-slate-500">
                    No examinations match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{ex.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {ex.id} · {ex.subjectCode} · {ex.subjectName}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      <div>{ex.department}</div>
                      <div className="text-xs text-slate-500">
                        Sem {ex.semester} · Section {ex.section}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      <div>{ex.date}</div>
                      <div className="text-slate-500 mt-0.5">
                        {ex.startTime}–{ex.endTime}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{ex.room}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {ex.durationMinutes} min
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {ex.maxMarks}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          ex.status === 'Scheduled'
                            ? 'text-blue-700'
                            : ex.status === 'Completed'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {ex.status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(ex)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                            aria-label={`Edit ${ex.title}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(ex)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              aria-label={`Delete ${ex.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal with live conflict detection */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Examination Schedule' : 'Create Examination'}
        subtitle="Automatically checks for room overlaps, cohort clashes, and invalid time windows."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Examination title</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  setCheckedClean(false);
                }}
                placeholder="e.g., Machine Learning Semester Final"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={form.subjectCode}
                onChange={(e) => {
                  const chosen = subjects.find((s) => s.code === e.target.value);
                  setForm({
                    ...form,
                    subjectCode: e.target.value,
                    department: chosen?.department || form.department,
                    semester: chosen?.semester || form.semester,
                  });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
              <select
                value={form.department}
                onChange={(e) => {
                  setForm({ ...form, department: e.target.value });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Semester</label>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Section</label>
              <select
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="All">All Sections</option>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
                <option value="C">Section C</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => {
                  setForm({ ...form, date: e.target.value });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Room / Hall</label>
              <select
                value={form.room}
                onChange={(e) => {
                  setForm({ ...form, room: e.target.value });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {rooms.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start time</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => {
                  setForm({ ...form, startTime: e.target.value });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End time</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => {
                  setForm({ ...form, endTime: e.target.value });
                  setCheckedClean(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Maximum marks</label>
              <input
                type="number"
                min={10}
                max={200}
                value={form.maxMarks}
                onChange={(e) => setForm({ ...form, maxMarks: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Exam['status'] })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          {conflicts.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 space-y-2" role="alert">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Scheduling conflicts detected ({conflicts.length})
              </div>
              <ul className="list-disc pl-5 text-xs text-rose-700 space-y-1">
                {conflicts.map((c, idx) => (
                  <li key={idx}>{c.message}</li>
                ))}
              </ul>
            </div>
          )}

          {checkedClean && conflicts.length === 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              No room, student group, or timing conflicts detected.
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={runConflictCheck}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Check conflicts
            </button>
            <div className="flex items-center gap-2.5">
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
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Schedule Exam'}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
