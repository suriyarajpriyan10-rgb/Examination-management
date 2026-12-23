import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Papa from 'papaparse';
import { Plus, Search, Upload, Download, Pencil, Trash2, FileSpreadsheet } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { exportToCsv, exportToExcel } from '../lib/exports';
import { Modal } from '../components/Modal';
import type { AuthUser, Student } from '../types';

interface StudentsViewProps {
  user: AuthUser;
  departments: string[];
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const EMPTY_STUDENT = {
  id: '',
  fullName: '',
  department: 'AI & Data Science',
  semester: 5,
  section: 'A',
  email: '',
  phone: '',
  seatNumber: '',
};

export function StudentsView({ user, departments, notify }: StudentsViewProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_STUDENT });
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const canDelete = user.role === 'admin';

  async function loadStudents() {
    setLoading(true);
    try {
      const data = await apiFetch<Student[]>('/api/students');
      setStudents(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load students.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStudents();
  }, []);

  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_STUDENT, department: departments[0] || 'AI & Data Science' });
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditingId(s.id);
    setForm({
      id: s.id,
      fullName: s.fullName,
      department: s.department,
      semester: s.semester,
      section: s.section,
      email: s.email,
      phone: s.phone,
      seatNumber: s.seatNumber || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiFetch(`/api/students/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('Student record updated.', 'success');
      } else {
        await apiFetch('/api/students', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('Student enrolled successfully.', 'success');
      }
      setModalOpen(false);
      await loadStudents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save student.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: Student) {
    try {
      await apiFetch(`/api/students/${s.id}`, { method: 'DELETE' });
      notify(`Removed ${s.fullName}.`, 'success');
      await loadStudents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to remove student.', 'error');
    }
  }

  function handleImportCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data.map((r) => ({
          id: (r.id || r.studentId || '').trim(),
          fullName: (r.fullName || r.name || '').trim(),
          department: (r.department || departments[0] || 'AI & Data Science').trim(),
          semester: Number(r.semester || 5),
          section: (r.section || 'A').trim(),
          email: (r.email || '').trim(),
          phone: (r.phone || '').trim(),
          seatNumber: (r.seatNumber || '').trim() || undefined,
        }));
        try {
          const resp = await apiFetch<{ added: number; skipped: number }>('/api/students/import', {
            method: 'POST',
            body: JSON.stringify({ students: rows }),
          });
          notify(`Imported ${resp.added} students (${resp.skipped} skipped).`, 'success');
          await loadStudents();
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Student CSV import failed.', 'error');
        } finally {
          if (fileRef.current) fileRef.current.value = '';
        }
      },
    });
  }

  const filtered = students.filter((s) => {
    if (deptFilter && s.department !== deptFilter) return false;
    const q = query.trim().toLowerCase();
    return (
      !q ||
      s.id.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Student Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Maintain student registrations, seat allocations, department cohorts, and bulk CSV imports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          <button
            type="button"
            onClick={() => {
              exportToCsv('students.csv', filtered);
              notify('Exported students to CSV.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportToExcel('students_directory.xlsx', [
                { name: 'Students', rows: filtered as unknown as Record<string, unknown>[] },
              ]);
              notify('Exported students to Excel.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Student
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by ID, name, or email..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Student ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Sem · Section</th>
                <th className="px-4 py-3">Seat</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    Loading student directory...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No student records match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                      {s.id}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                      {s.fullName}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{s.department}</td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap tabular-nums">
                      Sem {s.semester} · {s.section}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {s.seatNumber || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <div>{s.email}</div>
                      <div className="font-mono text-slate-500 mt-0.5">{s.phone}</div>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                          aria-label={`Edit ${s.fullName}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(s)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            aria-label={`Delete ${s.fullName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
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
        title={editingId ? `Edit Student ${editingId}` : 'Add New Student'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Student ID</label>
              <input
                type="text"
                required
                disabled={Boolean(editingId)}
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="DAS017670"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sem</label>
                <select
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sec</label>
                <input
                  type="text"
                  required
                  value={form.section}
                  onChange={(e) => setForm({ ...form, section: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Seat</label>
                <input
                  type="text"
                  value={form.seatNumber}
                  onChange={(e) => setForm({ ...form, seatNumber: e.target.value })}
                  placeholder="A-106"
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone number</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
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
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Student'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
