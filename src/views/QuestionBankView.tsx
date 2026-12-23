import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Papa from 'papaparse';
import {
  Plus,
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { exportToCsv } from '../lib/exports';
import { Modal } from '../components/Modal';
import type {
  BloomsLevel,
  DifficultyLevel,
  NlpClassification,
  Question,
  QuestionType,
  SimilarityMatch,
  Subject,
} from '../types';

interface QuestionBankViewProps {
  subjects: Subject[];
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const QUESTION_TYPES: QuestionType[] = [
  'Multiple Choice',
  'True / False',
  'Short Answer',
  'Long Answer',
];

const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];

const BLOOMS_LEVELS: BloomsLevel[] = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
];

const EMPTY_Q = {
  subjectCode: 'AI302',
  topic: '',
  text: '',
  type: 'Short Answer' as QuestionType,
  optionsText: '',
  difficulty: 'Medium' as DifficultyLevel,
  marks: 5,
  correctAnswer: '',
  explanation: '',
  bloomsLevel: 'Understand' as BloomsLevel,
};

export function QuestionBankView({ subjects, notify }: QuestionBankViewProps) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_Q });
  const [nlpResult, setNlpResult] = useState<NlpClassification | null>(null);
  const [similarMatches, setSimilarMatches] = useState<SimilarityMatch[]>([]);
  const [classifying, setClassifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allowSimilar, setAllowSimilar] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadQuestions() {
    setLoading(true);
    try {
      const data = await apiFetch<Question[]>('/api/questions');
      setQuestions(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load question bank.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuestions();
  }, []);

  const topics = Array.from(
    new Set(
      questions
        .filter((q) => !subjectFilter || q.subjectCode === subjectFilter)
        .map((q) => q.topic),
    ),
  ).sort();

  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_Q, subjectCode: subjectFilter || subjects[0]?.code || 'AI302' });
    setNlpResult(null);
    setSimilarMatches([]);
    setAllowSimilar(false);
    setModalOpen(true);
  }

  function openEdit(q: Question) {
    setEditingId(q.id);
    setForm({
      subjectCode: q.subjectCode,
      topic: q.topic,
      text: q.text,
      type: q.type,
      optionsText: (q.options || []).join('\n'),
      difficulty: q.difficulty,
      marks: q.marks,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      bloomsLevel: q.bloomsLevel,
    });
    setNlpResult(null);
    setSimilarMatches([]);
    setAllowSimilar(false);
    setModalOpen(true);
  }

  async function runNlpClassify() {
    if (form.text.trim().length < 5) {
      notify('Enter question text first to run NLP classification.', 'info');
      return;
    }
    setClassifying(true);
    try {
      const res = await apiFetch<{
        classification: NlpClassification;
        similar: SimilarityMatch[];
      }>('/api/questions/classify', {
        method: 'POST',
        body: JSON.stringify({ text: form.text, excludeId: editingId || undefined }),
      });
      setNlpResult(res.classification);
      setSimilarMatches(res.similar);
      setForm((prev) => ({
        ...prev,
        bloomsLevel: res.classification.bloomsLevel,
        difficulty: res.classification.suggestedDifficulty,
      }));
      notify(`NLP suggested ${res.classification.bloomsLevel} · ${res.classification.suggestedDifficulty}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'NLP classification failed.', 'error');
    } finally {
      setClassifying(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const options =
      form.type === 'True / False'
        ? ['True', 'False']
        : form.type === 'Multiple Choice'
        ? form.optionsText
            .split('\n')
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;

    const payload = {
      subjectCode: form.subjectCode,
      topic: form.topic.trim(),
      text: form.text.trim(),
      type: form.type,
      options,
      difficulty: form.difficulty,
      marks: Number(form.marks),
      correctAnswer: form.correctAnswer.trim(),
      explanation: form.explanation.trim(),
      bloomsLevel: form.bloomsLevel,
      allowSimilar,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/questions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Question updated.', 'success');
      } else {
        await apiFetch('/api/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Question added to question bank.', 'success');
      }
      setModalOpen(false);
      await loadQuestions();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && typeof err.data === 'object' && err.data && 'duplicates' in err.data) {
        setSimilarMatches((err.data as { duplicates: SimilarityMatch[] }).duplicates);
        setAllowSimilar(true);
        notify('Potential duplicate found. Review matches below or submit again to override.', 'error');
      } else {
        notify(err instanceof Error ? err.message : 'Unable to save question.', 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(q: Question) {
    try {
      await apiFetch(`/api/questions/${q.id}`, { method: 'DELETE' });
      notify(`Deleted question ${q.id}.`, 'success');
      await loadQuestions();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete question.', 'error');
    }
  }

  function handleExportCsv() {
    exportToCsv(
      'question_bank.csv',
      filtered.map((q) => ({
        id: q.id,
        subjectCode: q.subjectCode,
        topic: q.topic,
        text: q.text,
        type: q.type,
        difficulty: q.difficulty,
        marks: q.marks,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        bloomsLevel: q.bloomsLevel,
        options: (q.options || []).join(' | '),
      })),
    );
    notify('Exported question bank to CSV.', 'success');
  }

  function handleImportCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const parsed = results.data.map((row) => ({
          subjectCode: row.subjectCode || row.subject || subjects[0]?.code || 'AI302',
          topic: row.topic || 'General',
          text: row.text || row.question || '',
          type: QUESTION_TYPES.includes(row.type as QuestionType) ? row.type : 'Short Answer',
          options: row.options ? row.options.split('|').map((s) => s.trim()).filter(Boolean) : undefined,
          difficulty: DIFFICULTIES.includes(row.difficulty as DifficultyLevel) ? row.difficulty : 'Medium',
          marks: Number(row.marks || 5),
          correctAnswer: row.correctAnswer || row.answer || '',
          explanation: row.explanation || '',
          bloomsLevel: BLOOMS_LEVELS.includes(row.bloomsLevel as BloomsLevel) ? row.bloomsLevel : 'Understand',
        }));

        try {
          const resp = await apiFetch<{ added: number; skipped: number }>('/api/questions/import', {
            method: 'POST',
            body: JSON.stringify({ questions: parsed }),
          });
          notify(`Imported ${resp.added} questions (${resp.skipped} skipped as invalid or duplicate).`, 'success');
          await loadQuestions();
        } catch (err) {
          notify(err instanceof Error ? err.message : 'CSV import failed.', 'error');
        } finally {
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      },
      error: () => notify('Could not read the selected CSV file.', 'error'),
    });
  }

  const filtered = questions.filter((q) => {
    if (subjectFilter && q.subjectCode !== subjectFilter) return false;
    if (topicFilter && q.topic !== topicFilter) return false;
    if (difficultyFilter && q.difficulty !== difficultyFilter) return false;
    if (typeFilter && q.type !== typeFilter) return false;
    const s = search.trim().toLowerCase();
    if (
      s &&
      !q.text.toLowerCase().includes(s) &&
      !q.topic.toLowerCase().includes(s) &&
      !q.id.toLowerCase().includes(s)
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Question Bank
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {questions.length} curated questions with TF-IDF duplicate detection and Bloom's taxonomy classification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Question
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question text, topic, or ID..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => {
            setSubjectFilter(e.target.value);
            setTopicFilter('');
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.code} value={s.code}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
        <select
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            <option value="">Difficulty</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
          >
            <option value="">Type</option>
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Questions List Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Question</th>
                <th className="px-4 py-3">Subject & Topic</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Difficulty · Bloom's</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Loading question bank...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    No questions match your filters. Try adjusting filters or add a new question.
                  </td>
                </tr>
              ) : (
                filtered.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-5 py-3.5 max-w-md">
                      <p className="text-slate-900 leading-snug">{q.text}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        <span className="font-mono">{q.id}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Answer: {q.correctAnswer.slice(0, 72)}{q.correctAnswer.length > 72 ? '…' : ''}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-slate-800">{q.subjectCode}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{q.topic}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{q.type}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div
                        className={`text-xs font-medium ${
                          q.difficulty === 'Easy'
                            ? 'text-emerald-700'
                            : q.difficulty === 'Medium'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {q.difficulty}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{q.bloomsLevel}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-800">
                      {q.marks}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(q)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                          aria-label={`Edit ${q.id}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          aria-label={`Delete ${q.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Question Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? `Edit Question ${editingId}` : 'Add Question'}
        subtitle="Use NLP classification to auto-suggest Bloom's taxonomy level and check TF-IDF duplicates."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={form.subjectCode}
                onChange={(e) => setForm({ ...form, subjectCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Topic</label>
              <input
                type="text"
                required
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="e.g., Supervised Learning"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-medium text-slate-700">Question text</label>
              <button
                type="button"
                onClick={runNlpClassify}
                disabled={classifying}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-700 hover:text-purple-800 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {classifying ? 'Analyzing...' : 'Auto-classify & check duplicates'}
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={form.text}
              onChange={(e) => setForm({ ...form, text: e.target.value })}
              placeholder="Write a clear, unambiguous examination question..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {nlpResult && (
            <div className="rounded-lg border border-purple-200 bg-purple-50/60 px-3.5 py-2.5 text-xs text-purple-900">
              <span className="font-semibold">NLP suggestion:</span> {nlpResult.bloomsLevel} · {nlpResult.suggestedDifficulty} · Keywords: {nlpResult.keywords.join(', ')}. {nlpResult.confidenceNote}
            </div>
          )}

          {similarMatches.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Similar questions detected in bank (TF-IDF cosine similarity)
              </div>
              <ul className="space-y-1 text-xs text-amber-800">
                {similarMatches.map((m) => (
                  <li key={m.questionId}>
                    <span className="font-mono font-semibold">{Math.round(m.similarity * 100)}%</span> · {m.questionId}: {m.text}
                  </li>
                ))}
              </ul>
              <label className="inline-flex items-center gap-2 text-xs text-amber-900 pt-1">
                <input
                  type="checkbox"
                  checked={allowSimilar}
                  onChange={(e) => setAllowSimilar(e.target.checked)}
                />
                Save anyway (confirmed distinct question)
              </label>
            </div>
          )}

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as QuestionType })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bloom's Level</label>
              <select
                value={form.bloomsLevel}
                onChange={(e) => setForm({ ...form, bloomsLevel: e.target.value as BloomsLevel })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {BLOOMS_LEVELS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Marks</label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.marks}
                onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono"
              />
            </div>
          </div>

          {form.type === 'Multiple Choice' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Answer options (one per line)
              </label>
              <textarea
                rows={4}
                value={form.optionsText}
                onChange={(e) => setForm({ ...form, optionsText: e.target.value })}
                placeholder={'Option A\nOption B\nOption C\nOption D'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Correct / model answer</label>
            <textarea
              required
              rows={2}
              value={form.correctAnswer}
              onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Explanation / rubric</label>
            <textarea
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add to Question Bank'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
