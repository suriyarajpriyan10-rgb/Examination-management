import { useEffect, useState } from 'react';
import {
  FileDown,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Check,
  AlertTriangle,
  Plus,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadQuestionPaperPdf } from '../lib/exports';
import type {
  DifficultyLevel,
  Question,
  QuestionPaper,
  QuestionType,
  SimilarityMatch,
  Subject,
} from '../types';

interface PaperGeneratorViewProps {
  subjects: Subject[];
  aiConfigured: boolean;
  notify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface DraftCandidate extends Omit<Question, 'id' | 'createdAt'> {
  tempId: string;
  similarMatches: SimilarityMatch[];
}

const ALL_TYPES: QuestionType[] = [
  'Multiple Choice',
  'True / False',
  'Short Answer',
  'Long Answer',
];

export function PaperGeneratorView({
  subjects,
  aiConfigured,
  notify,
}: PaperGeneratorViewProps) {
  const [activeTab, setActiveTab] = useState<'builder' | 'saved'>('builder');
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [savedPapers, setSavedPapers] = useState<QuestionPaper[]>([]);

  const [title, setTitle] = useState('Machine Learning Fundamentals — Semester Assessment');
  const [subjectCode, setSubjectCode] = useState(subjects[0]?.code || 'AI302');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [totalMarks, setTotalMarks] = useState(34);
  const [questionCount, setQuestionCount] = useState(6);
  const [distEasy, setDistEasy] = useState(30);
  const [distMedium, setDistMedium] = useState(50);
  const [distHard, setDistHard] = useState(20);
  const [allowedTypes, setAllowedTypes] = useState<QuestionType[]>([...ALL_TYPES]);
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [instructions, setInstructions] = useState(
    'Attempt all questions clearly. Show intermediate steps for numerical problems.',
  );

  const [generated, setGenerated] = useState<Question[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [savingPaper, setSavingPaper] = useState(false);

  // Optional AI Draft Generation
  const [aiTopic, setAiTopic] = useState('Supervised Learning');
  const [aiReference, setAiReference] = useState('');
  const [aiCount, setAiCount] = useState(2);
  const [aiDifficulty, setAiDifficulty] = useState<DifficultyLevel>('Medium');
  const [aiType, setAiType] = useState<QuestionType>('Short Answer');
  const [aiMarks, setAiMarks] = useState(5);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDrafts, setAiDrafts] = useState<DraftCandidate[]>([]);

  async function loadAll() {
    try {
      const [qs, ps] = await Promise.all([
        apiFetch<Question[]>('/api/questions'),
        apiFetch<QuestionPaper[]>('/api/papers'),
      ]);
      setBankQuestions(qs);
      setSavedPapers(ps);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load paper generator data.', 'error');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const subjectTopics = Array.from(
    new Set(bankQuestions.filter((q) => q.subjectCode === subjectCode).map((q) => q.topic)),
  ).sort();

  const actualMarks = generated.reduce((sum, q) => sum + Number(q.marks || 0), 0);
  const distSum = distEasy + distMedium + distHard;

  async function handleGeneratePaper() {
    setGenerating(true);
    setWarnings([]);
    try {
      const res = await apiFetch<{
        questions: Question[];
        actualMarks: number;
        warnings: string[];
      }>('/api/papers/generate', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subjectCode,
          topics: selectedTopics,
          totalMarks,
          questionCount,
          distribution: { easy: distEasy, medium: distMedium, hard: distHard },
          allowedTypes,
          durationMinutes,
          instructions,
        }),
      });
      setGenerated(res.questions);
      setWarnings(res.warnings);
      notify(`Generated paper with ${res.questions.length} balanced questions (${res.actualMarks} marks).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate question paper.', 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSavePaper() {
    if (generated.length === 0) return;
    setSavingPaper(true);
    try {
      const paper = await apiFetch<QuestionPaper>('/api/papers', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subjectCode,
          totalMarks,
          durationMinutes,
          distribution: { easy: distEasy, medium: distMedium, hard: distHard },
          instructions,
          status: 'Approved',
          questions: generated,
        }),
      });
      setSavedPapers((prev) => [paper, ...prev]);
      notify('Question paper saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save paper.', 'error');
    } finally {
      setSavingPaper(false);
    }
  }

  function handleDownloadPreviewPdf() {
    const subj = subjects.find((s) => s.code === subjectCode);
    downloadQuestionPaperPdf({
      id: 'PREVIEW',
      title,
      subjectCode,
      subjectName: subj?.name || subjectCode,
      department: subj?.department || 'Academic Department',
      semester: subj?.semester || 5,
      totalMarks,
      actualMarks,
      durationMinutes,
      distribution: { easy: distEasy, medium: distMedium, hard: distHard },
      instructions,
      questions: generated,
      createdBy: 'Faculty',
      createdAt: new Date().toISOString(),
      status: 'Draft',
    });
  }

  async function handleGenerateAiDrafts() {
    setAiLoading(true);
    try {
      const res = await apiFetch<{ drafts: DraftCandidate[]; notice: string }>(
        '/api/ai/generate-questions',
        {
          method: 'POST',
          body: JSON.stringify({
            subjectCode,
            topic: aiTopic,
            referenceContent: aiReference,
            count: aiCount,
            difficulty: aiDifficulty,
            questionType: aiType,
            marksEach: aiMarks,
          }),
        },
      );
      setAiDrafts(res.drafts);
      notify(`Created ${res.drafts.length} draft questions. Review before approving.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI question drafting failed.', 'error');
    } finally {
      setAiLoading(false);
    }
  }

  async function approveDraftToBank(draft: DraftCandidate, alsoInsert: boolean) {
    try {
      const saved = await apiFetch<Question>('/api/questions', {
        method: 'POST',
        body: JSON.stringify({
          subjectCode: draft.subjectCode,
          topic: draft.topic,
          text: draft.text,
          type: draft.type,
          options: draft.options,
          difficulty: draft.difficulty,
          marks: draft.marks,
          correctAnswer: draft.correctAnswer,
          explanation: draft.explanation,
          bloomsLevel: draft.bloomsLevel,
          source: 'ai_draft',
          reviewed: true,
          allowSimilar: true,
        }),
      });
      setBankQuestions((prev) => [saved, ...prev]);
      if (alsoInsert) {
        setGenerated((prev) => [...prev, saved]);
      }
      setAiDrafts((prev) => prev.filter((d) => d.tempId !== draft.tempId));
      notify(alsoInsert ? 'Approved, saved to bank, and added to paper.' : 'Approved and saved to question bank.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save approved question.', 'error');
    }
  }

  async function deleteSavedPaper(id: string) {
    try {
      await apiFetch(`/api/papers/${id}`, { method: 'DELETE' });
      setSavedPapers((prev) => prev.filter((p) => p.id !== id));
      notify('Deleted saved paper.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete paper.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            AI Question Paper Generator
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Build balanced, non-duplicate papers using difficulty quotas and TF-IDF similarity checks, or draft new reviewable questions with AI.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              activeTab === 'builder' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Paper Builder
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              activeTab === 'saved' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Saved Papers ({savedPapers.length})
          </button>
        </div>
      </div>

      {activeTab === 'saved' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3">Paper Title</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3 text-right">Questions</th>
                <th className="px-4 py-3 text-right">Marks</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {savedPapers.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{p.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {p.id} · Created by {p.createdBy} · {new Date(p.createdAt).toLocaleDateString()}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700">{p.subjectCode}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.questions.length}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.actualMarks}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.durationMinutes} min</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadQuestionPaperPdf(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSavedPaper(p.id)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        aria-label={`Delete ${p.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {savedPapers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    No saved question papers yet. Generate and save one in the Paper Builder.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid xl:grid-cols-12 gap-6 items-start">
          {/* Left Configuration Column */}
          <div className="xl:col-span-5 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Paper Configuration
              </h2>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Paper title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                  <select
                    value={subjectCode}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      setSubjectCode(nextCode);
                      setSelectedTopics([]);
                      const subj = subjects.find((s) => s.code === nextCode);
                      if (subj) setTitle(`${subj.name} — Semester Assessment`);
                    }}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    min={15}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target total marks</label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={totalMarks}
                    onChange={(e) => setTotalMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Number of questions</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-700">Difficulty distribution</span>
                  <span className={`text-xs font-mono ${distSum === 100 ? 'text-emerald-700' : 'text-amber-700'}`}>
                    Sum: {distSum}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Easy (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={distEasy}
                      onChange={(e) => setDistEasy(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Medium (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={distMedium}
                      onChange={(e) => setDistMedium(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Hard (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={distHard}
                      onChange={(e) => setDistHard(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              {subjectTopics.length > 0 && (
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Topics (leave unchecked to include all)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {subjectTopics.map((topic) => {
                      const active = selectedTopics.includes(topic);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() =>
                            setSelectedTopics((prev) =>
                              active ? prev.filter((t) => t !== topic) : [...prev, topic],
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {topic}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Allowed question types</span>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_TYPES.map((type) => {
                    const checked = allowedTypes.includes(type);
                    return (
                      <label
                        key={type}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setAllowedTypes((prev) =>
                              checked ? prev.filter((t) => t !== type) : [...prev, type],
                            )
                          }
                        />
                        {type}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Instructions</label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={handleGeneratePaper}
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {generated.length > 0 ? 'Regenerate Paper' : 'Generate Balanced Paper'}
              </button>
            </div>

            {/* Optional AI Draft Question Generator */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 text-purple-700 mt-1 shrink-0" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Draft New Questions with AI
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {aiConfigured
                      ? 'Generate unverified draft questions from your topic notes for teacher review before approval.'
                      : 'Server AI service is not yet configured in Settings > Secrets. Add GEMINI_API_KEY to enable drafting.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Topic</label>
                  <input
                    type="text"
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                    placeholder="e.g., Gradient Boosting"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={aiType}
                    onChange={(e) => setAiType(e.target.value as QuestionType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {ALL_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Draft count</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Marks each</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={aiMarks}
                    onChange={(e) => setAiMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reference content (optional)
                </label>
                <textarea
                  rows={3}
                  value={aiReference}
                  onChange={(e) => setAiReference(e.target.value)}
                  placeholder="Paste syllabus excerpt or lecture notes to ground the drafted questions..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={handleGenerateAiDrafts}
                disabled={aiLoading || !aiTopic.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-purple-700 px-4 py-2 text-sm font-medium text-white hover:bg-purple-800 disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Generate Draft Questions
              </button>
            </div>
          </div>

          {/* Right Preview & Draft Review Column */}
          <div className="xl:col-span-7 space-y-6">
            {/* Teacher Review Queue for AI Drafts */}
            {aiDrafts.length > 0 && (
              <div className="rounded-xl border border-purple-200 bg-white overflow-hidden">
                <div className="bg-purple-50/70 border-b border-purple-200 px-6 py-4">
                  <h3 className="font-display text-sm font-semibold text-purple-900">
                    Unverified AI Drafts — Review Required ({aiDrafts.length})
                  </h3>
                  <p className="text-xs text-purple-800/80 mt-0.5">
                    Edit text if needed, check TF-IDF similarity warnings, and explicitly approve each item before saving.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {aiDrafts.map((d) => (
                    <div key={d.tempId} className="p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {d.subjectCode} · {d.topic} · {d.type} · {d.difficulty} · {d.bloomsLevel} · {d.marks} marks
                        </span>
                        <span className="font-medium text-amber-700">Draft</span>
                      </div>
                      <textarea
                        rows={2}
                        value={d.text}
                        onChange={(e) =>
                          setAiDrafts((prev) =>
                            prev.map((item) =>
                              item.tempId === d.tempId ? { ...item, text: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-slate-800">Suggested answer:</span> {d.correctAnswer}
                      </div>
                      {d.similarMatches.length > 0 && (
                        <p className="text-xs text-amber-700">
                          Similarity warning: {Math.round(d.similarMatches[0].similarity * 100)}% overlap with {d.similarMatches[0].questionId}.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => approveDraftToBank(d, true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Approve & Add to Paper
                        </button>
                        <button
                          type="button"
                          onClick={() => approveDraftToBank(d, false)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save to Bank Only
                        </button>
                        <button
                          type="button"
                          onClick={() => setAiDrafts((prev) => prev.filter((item) => item.tempId !== d.tempId))}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Question Paper Preview Sheet */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Question Paper Preview
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {generated.length} questions · {actualMarks} / {totalMarks} marks · {durationMinutes} min
                  </p>
                </div>
                {generated.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSavePaper}
                      disabled={savingPaper}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingPaper ? 'Saving...' : 'Save Paper'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPreviewPdf}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download PDF
                    </button>
                  </div>
                )}
              </div>

              {warnings.length > 0 && (
                <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
                  {warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {generated.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <p className="text-sm font-medium text-slate-700">No question paper generated yet</p>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                    Configure subject, difficulty distribution, and target marks on the left, then click Generate Balanced Paper.
                  </p>
                </div>
              ) : (
                <div className="p-6 space-y-5 print-area">
                  <div className="text-center border-b border-slate-200 pb-4">
                    <p className="text-xs font-semibold text-blue-700">Data Alcott Systems · Examination Cell</p>
                    <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">{title}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {subjectCode} · Duration: {durationMinutes} minutes · Maximum Marks: {actualMarks}
                    </p>
                  </div>

                  <p className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Instructions:</span> {instructions}
                  </p>

                  <ol className="space-y-4">
                    {generated.map((q, idx) => (
                      <li key={`${q.id}-${idx}`} className="border-b border-slate-100 pb-4 last:border-b-0">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-900 leading-relaxed">
                              <span className="font-semibold mr-1.5">Q{idx + 1}.</span>
                              {q.text}
                            </p>
                            {q.options && q.options.length > 0 && (
                              <ul className="mt-2 grid sm:grid-cols-2 gap-1.5 pl-6 text-xs text-slate-700">
                                {q.options.map((opt, oi) => (
                                  <li key={oi}>
                                    <span className="font-medium">{String.fromCharCode(65 + oi)})</span> {opt}
                                  </li>
                                ))}
                              </ul>
                            )}
                            <p className="mt-2 pl-6 text-[11px] text-slate-500">
                              {q.id} · {q.topic} · {q.difficulty} · {q.bloomsLevel}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={q.marks}
                              onChange={(e) =>
                                setGenerated((prev) =>
                                  prev.map((item, ii) =>
                                    ii === idx ? { ...item, marks: Math.max(1, Number(e.target.value)) } : item,
                                  ),
                                )
                              }
                              aria-label={`Marks for question ${idx + 1}`}
                              className="w-14 rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => setGenerated((prev) => prev.filter((_, ii) => ii !== idx))}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                              aria-label={`Remove question ${idx + 1}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
