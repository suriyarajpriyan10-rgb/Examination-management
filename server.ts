import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  calculateGrade,
  calculatePassStatus,
  type DashboardSummary,
  type Exam,
  type ExamResult,
  type Question,
  type QuestionPaper,
  type Student,
} from './src/types.ts';
import {
  createAuthMiddleware,
  createSession,
  destroySession,
  hashPassword,
  requireRole,
  sanitizeUser,
  verifyPassword,
} from './server/auth.ts';
import { makeId, store } from './server/store.ts';
import {
  computeDurationMinutes,
  detectExamConflicts,
  generateBalancedPaper,
} from './server/scheduler.ts';
import {
  classifyQuestionText,
  findSimilarQuestions,
  predictStudentPerformance,
} from './server/nlp.ts';
import { generateDraftQuestionsWithAI } from './server/ai.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

const requireAuth = createAuthMiddleware((id) => store.users.find((u) => u.id === id));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') });
});

// ======================== AUTHENTICATION ========================

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address and password.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const session = createSession(user);
  store.logActivity(`${user.name} signed in (${user.role})`, 'auth', user.name);
  res.json({
    token: session.token,
    user: sanitizeUser(user),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    user: req.sessionUser,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  if (req.sessionToken) {
    destroySession(req.sessionToken);
  }
  res.json({ ok: true });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long.'),
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password payload.' });
    return;
  }
  const user = store.users.find((u) => u.id === req.sessionUser!.id);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash, user.passwordSalt)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  const next = hashPassword(parsed.data.newPassword);
  user.passwordHash = next.hash;
  user.passwordSalt = next.salt;
  store.saveUsers();
  store.logActivity(`Updated account password`, 'auth', user.name);
  res.json({ ok: true, message: 'Password updated successfully.' });
});

app.get('/api/users', requireAuth, requireRole('admin'), (_req, res) => {
  res.json(store.users.map(sanitizeUser));
});

const resetUserPasswordSchema = z.object({
  newPassword: z.string().min(8),
});

app.post('/api/users/:id/reset-password', requireAuth, requireRole('admin'), (req, res) => {
  const parsed = resetUserPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const user = store.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const next = hashPassword(parsed.data.newPassword);
  user.passwordHash = next.hash;
  user.passwordSalt = next.salt;
  store.saveUsers();
  store.logActivity(`Reset password for ${user.email}`, 'auth', req.sessionUser!.name);
  res.json({ ok: true });
});

// ======================== DASHBOARD & REFERENCE ========================

app.get('/api/reference', requireAuth, (_req, res) => {
  res.json({
    subjects: store.subjects,
    teachers: store.teachers,
    departments: Array.from(
      new Set([
        ...store.subjects.map((s) => s.department),
        ...store.students.map((s) => s.department),
      ]),
    ).sort(),
    rooms: ['Hall A-101', 'Hall B-204', 'Auditorium Hall 1', 'Lab 302', 'Seminar Hall 2', 'Block C-108'],
  });
});

app.get('/api/dashboard', requireAuth, (req, res) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingExamsList = store.exams
    .filter((e) => e.status === 'Scheduled' || e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const results = store.results;
  const avgScore =
    results.length > 0
      ? Math.round((results.reduce((s, r) => s + r.percentage, 0) / results.length) * 10) / 10
      : 0;
  const passedCount = results.filter((r) => r.status === 'Pass').length;
  const passPct =
    results.length > 0 ? Math.round((passedCount / results.length) * 1000) / 10 : 0;

  // Subject-wise performance
  const subjMap = new Map<string, { name: string; total: number; passed: number; count: number }>();
  for (const r of results) {
    const entry = subjMap.get(r.subjectCode) ?? { name: r.subjectName, total: 0, passed: 0, count: 0 };
    entry.total += r.percentage;
    if (r.status === 'Pass') entry.passed++;
    entry.count++;
    subjMap.set(r.subjectCode, entry);
  }
  const subjectPerformance = Array.from(subjMap.entries()).map(([code, v]) => ({
    subjectCode: code,
    subjectName: v.name,
    average: Math.round((v.total / v.count) * 10) / 10,
    passRate: Math.round((v.passed / v.count) * 1000) / 10,
    studentCount: v.count,
  }));

  // Score trend grouped by exam
  const examMap = new Map<string, { label: string; date: string; total: number; passed: number; count: number }>();
  for (const r of results) {
    const exam = store.exams.find((e) => e.id === r.examId);
    const key = r.examId;
    const entry = examMap.get(key) ?? {
      label: r.examTitle.replace(/ Assessment| Examination| Evaluation/g, ''),
      date: exam?.date || r.evaluatedAt.slice(0, 10),
      total: 0,
      passed: 0,
      count: 0,
    };
    entry.total += r.percentage;
    if (r.status === 'Pass') entry.passed++;
    entry.count++;
    examMap.set(key, entry);
  }
  const scoreTrend = Array.from(examMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((v) => ({
      label: v.label,
      date: v.date,
      average: Math.round((v.total / v.count) * 10) / 10,
      passRate: Math.round((v.passed / v.count) * 1000) / 10,
    }));

  // Grade distribution
  const gradesOrder: Array<ExamResult['grade']> = ['A+', 'A', 'B+', 'B', 'C', 'F'];
  const gradeCounts = new Map<string, number>();
  gradesOrder.forEach((g) => gradeCounts.set(g, 0));
  for (const r of results) {
    gradeCounts.set(r.grade, (gradeCounts.get(r.grade) ?? 0) + 1);
  }
  const gradeDistribution = gradesOrder.map((grade) => ({
    grade,
    count: gradeCounts.get(grade) ?? 0,
  }));

  let studentSnapshot: DashboardSummary['studentSnapshot'];
  if (req.sessionUser?.role === 'student' && req.sessionUser.studentId) {
    const student = store.students.find((s) => s.id === req.sessionUser!.studentId);
    if (student) {
      const stuResults = results
        .filter((r) => r.studentId === student.id)
        .sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt));
      const predictions = predictStudentPerformance([student], stuResults);
      studentSnapshot = {
        student,
        average:
          stuResults.length > 0
            ? Math.round((stuResults.reduce((s, r) => s + r.percentage, 0) / stuResults.length) * 10) / 10
            : 0,
        passedCount: stuResults.filter((r) => r.status === 'Pass').length,
        totalTaken: stuResults.length,
        prediction: predictions[0],
        recentResults: stuResults,
      };
    }
  }

  const summary: DashboardSummary = {
    stats: {
      totalStudents: store.students.length,
      totalTeachers: store.teachers.length,
      totalExams: store.exams.length,
      upcomingExams: upcomingExamsList.length,
      totalSubjects: store.subjects.length,
      questionBankSize: store.questions.length,
      averageScore: avgScore,
      passPercentage: passPct,
    },
    subjectPerformance,
    scoreTrend,
    gradeDistribution,
    upcomingSchedule: upcomingExamsList.slice(0, 6),
    recentActivities: store.activities.slice(0, 8),
    studentSnapshot,
  };

  res.json(summary);
});

// ======================== EXAMS & SCHEDULING ========================

const examSchema = z.object({
  title: z.string().min(3),
  subjectCode: z.string().min(2),
  department: z.string().min(2),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().min(1).default('All'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  room: z.string().min(2),
  maxMarks: z.coerce.number().int().min(10).max(200).default(100),
  status: z.enum(['Scheduled', 'Completed', 'Draft']).default('Scheduled'),
});

app.get('/api/exams', requireAuth, (req, res) => {
  let list = [...store.exams];
  if (req.sessionUser?.role === 'student' && req.sessionUser.studentId) {
    const stu = store.students.find((s) => s.id === req.sessionUser!.studentId);
    if (stu) {
      list = list.filter(
        (e) =>
          e.department === stu.department ||
          e.section === 'All' ||
          e.semester === stu.semester,
      );
    }
  }
  list.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  res.json(list);
});

app.post('/api/exams/check-conflicts', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = examSchema.extend({ id: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exam fields.' });
    return;
  }
  const subj = store.subjects.find((s) => s.code === parsed.data.subjectCode);
  const conflicts = detectExamConflicts(
    {
      ...parsed.data,
      subjectName: subj?.name || parsed.data.subjectCode,
    },
    store.exams,
  );
  res.json({
    hasConflicts: conflicts.length > 0,
    conflicts,
    durationMinutes: computeDurationMinutes(parsed.data.startTime, parsed.data.endTime),
  });
});

app.post('/api/exams', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exam details.' });
    return;
  }
  const subj = store.subjects.find((s) => s.code === parsed.data.subjectCode);
  const subjectName = subj?.name || parsed.data.subjectCode;
  const conflicts = detectExamConflicts(
    { ...parsed.data, subjectName },
    store.exams,
  );
  if (conflicts.length > 0) {
    res.status(409).json({ error: conflicts[0].message, conflicts });
    return;
  }
  const exam: Exam = {
    id: makeId('EXM'),
    ...parsed.data,
    subjectName,
    durationMinutes: computeDurationMinutes(parsed.data.startTime, parsed.data.endTime),
  };
  store.exams.push(exam);
  store.saveExams();
  store.logActivity(`Scheduled "${exam.title}" in ${exam.room} on ${exam.date}`, 'exam', req.sessionUser!.name);
  res.status(201).json(exam);
});

app.put('/api/exams/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const idx = store.exams.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exam details.' });
    return;
  }
  const subj = store.subjects.find((s) => s.code === parsed.data.subjectCode);
  const subjectName = subj?.name || parsed.data.subjectCode;
  const conflicts = detectExamConflicts(
    { id: req.params.id, ...parsed.data, subjectName },
    store.exams,
  );
  if (conflicts.length > 0) {
    res.status(409).json({ error: conflicts[0].message, conflicts });
    return;
  }
  const updated: Exam = {
    id: req.params.id,
    ...parsed.data,
    subjectName,
    durationMinutes: computeDurationMinutes(parsed.data.startTime, parsed.data.endTime),
  };
  store.exams[idx] = updated;
  store.saveExams();
  store.logActivity(`Updated schedule for "${updated.title}"`, 'exam', req.sessionUser!.name);
  res.json(updated);
});

app.delete('/api/exams/:id', requireAuth, requireRole('admin'), (req, res) => {
  const idx = store.exams.findIndex((e) => e.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }
  const [removed] = store.exams.splice(idx, 1);
  store.saveExams();
  store.logActivity(`Removed examination "${removed.title}"`, 'exam', req.sessionUser!.name);
  res.json({ ok: true });
});

// ======================== QUESTION BANK ========================

const questionSchema = z.object({
  subjectCode: z.string().min(2),
  topic: z.string().min(2),
  text: z.string().min(8),
  type: z.enum(['Multiple Choice', 'True / False', 'Short Answer', 'Long Answer']),
  options: z.array(z.string()).optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  marks: z.coerce.number().int().min(1).max(30),
  correctAnswer: z.string().min(1),
  explanation: z.string().default(''),
  bloomsLevel: z.enum(['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create']),
  source: z.enum(['bank', 'ai_draft']).optional(),
  reviewed: z.boolean().optional(),
});

app.get('/api/questions', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  let list = [...store.questions];
  const { subjectCode, topic, difficulty, type, q } = req.query;
  if (typeof subjectCode === 'string' && subjectCode) {
    list = list.filter((item) => item.subjectCode === subjectCode);
  }
  if (typeof topic === 'string' && topic) {
    list = list.filter((item) => item.topic.toLowerCase().includes(topic.toLowerCase()));
  }
  if (typeof difficulty === 'string' && difficulty) {
    list = list.filter((item) => item.difficulty === difficulty);
  }
  if (typeof type === 'string' && type) {
    list = list.filter((item) => item.type === type);
  }
  if (typeof q === 'string' && q.trim()) {
    const query = q.trim().toLowerCase();
    list = list.filter(
      (item) =>
        item.text.toLowerCase().includes(query) ||
        item.topic.toLowerCase().includes(query) ||
        item.id.toLowerCase().includes(query),
    );
  }
  res.json(list);
});

app.post('/api/questions/classify', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (text.length < 5) {
    res.status(400).json({ error: 'Enter at least 5 characters to classify.' });
    return;
  }
  const classification = classifyQuestionText(text);
  const similar = findSimilarQuestions(text, store.questions, {
    excludeId: typeof req.body?.excludeId === 'string' ? req.body.excludeId : undefined,
    threshold: 0.35,
    limit: 5,
  });
  res.json({ classification, similar });
});

app.post('/api/questions', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = questionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question fields.' });
    return;
  }
  const allowSimilar = Boolean(req.body?.allowSimilar);
  if (!allowSimilar) {
    const dupes = findSimilarQuestions(parsed.data.text, store.questions, {
      threshold: 0.78,
      limit: 3,
    });
    if (dupes.length > 0) {
      res.status(409).json({
        error: `Potential duplicate detected (${Math.round(dupes[0].similarity * 100)}% TF-IDF similarity with ${dupes[0].questionId}).`,
        duplicates: dupes,
      });
      return;
    }
  }
  const question: Question = {
    id: makeId('Q'),
    ...parsed.data,
    source: parsed.data.source || 'bank',
    reviewed: parsed.data.reviewed ?? true,
    createdAt: new Date().toISOString(),
  };
  store.questions.unshift(question);
  store.saveQuestions();
  store.logActivity(`Added question ${question.id} (${question.subjectCode} · ${question.difficulty})`, 'question', req.sessionUser!.name);
  res.status(201).json(question);
});

app.post('/api/questions/import', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const rows = Array.isArray(req.body?.questions) ? req.body.questions : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'No questions supplied for import.' });
    return;
  }
  let added = 0;
  let skipped = 0;
  for (const raw of rows) {
    const parsed = questionSchema.safeParse(raw);
    if (!parsed.success) {
      skipped++;
      continue;
    }
    const dupes = findSimilarQuestions(parsed.data.text, store.questions, { threshold: 0.85, limit: 1 });
    if (dupes.length > 0) {
      skipped++;
      continue;
    }
    store.questions.unshift({
      id: makeId('Q'),
      ...parsed.data,
      source: 'bank',
      reviewed: true,
      createdAt: new Date().toISOString(),
    });
    added++;
  }
  store.saveQuestions();
  store.logActivity(`Imported ${added} questions via CSV (${skipped} skipped)`, 'question', req.sessionUser!.name);
  res.json({ added, skipped });
});

app.put('/api/questions/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const idx = store.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  const parsed = questionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question fields.' });
    return;
  }
  const updated: Question = {
    ...store.questions[idx],
    ...parsed.data,
    id: req.params.id,
  };
  store.questions[idx] = updated;
  store.saveQuestions();
  store.logActivity(`Updated question ${updated.id}`, 'question', req.sessionUser!.name);
  res.json(updated);
});

app.delete('/api/questions/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const idx = store.questions.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  const [removed] = store.questions.splice(idx, 1);
  store.saveQuestions();
  store.logActivity(`Deleted question ${removed.id}`, 'question', req.sessionUser!.name);
  res.json({ ok: true });
});

// ======================== PAPER GENERATOR & AI DRAFTS ========================

const paperConfigSchema = z.object({
  title: z.string().min(3),
  subjectCode: z.string().min(2),
  topics: z.array(z.string()).default([]),
  totalMarks: z.coerce.number().int().min(5).max(300),
  questionCount: z.coerce.number().int().min(1).max(40),
  distribution: z.object({
    easy: z.coerce.number().min(0).max(100),
    medium: z.coerce.number().min(0).max(100),
    hard: z.coerce.number().min(0).max(100),
  }),
  allowedTypes: z
    .array(z.enum(['Multiple Choice', 'True / False', 'Short Answer', 'Long Answer']))
    .default(['Multiple Choice', 'True / False', 'Short Answer', 'Long Answer']),
  durationMinutes: z.coerce.number().int().min(15).max(300).default(120),
  instructions: z.string().default('Answer all questions clearly.'),
});

app.post('/api/papers/generate', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = paperConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid paper configuration.' });
    return;
  }
  const result = generateBalancedPaper(parsed.data, store.questions);
  res.json(result);
});

app.get('/api/papers', requireAuth, requireRole('admin', 'teacher'), (_req, res) => {
  res.json(store.papers);
});

const savePaperSchema = z.object({
  title: z.string().min(3),
  subjectCode: z.string().min(2),
  totalMarks: z.coerce.number().int().min(1),
  durationMinutes: z.coerce.number().int().min(15),
  distribution: z.object({
    easy: z.number(),
    medium: z.number(),
    hard: z.number(),
  }),
  instructions: z.string().default(''),
  status: z.enum(['Approved', 'Draft']).default('Draft'),
  questions: z.array(z.any()).min(1),
});

app.post('/api/papers', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = savePaperSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question paper data.' });
    return;
  }
  const subj = store.subjects.find((s) => s.code === parsed.data.subjectCode);
  const questions = parsed.data.questions as Question[];
  const actualMarks = questions.reduce((s, q) => s + Number(q.marks || 0), 0);

  const paper: QuestionPaper = {
    id: makeId('PPR'),
    title: parsed.data.title,
    subjectCode: parsed.data.subjectCode,
    subjectName: subj?.name || parsed.data.subjectCode,
    department: subj?.department || 'General',
    semester: subj?.semester || 5,
    totalMarks: parsed.data.totalMarks,
    actualMarks,
    durationMinutes: parsed.data.durationMinutes,
    distribution: parsed.data.distribution,
    instructions: parsed.data.instructions,
    questions,
    createdBy: req.sessionUser!.name,
    createdAt: new Date().toISOString(),
    status: parsed.data.status,
  };
  store.papers.unshift(paper);
  store.savePapers();
  store.logActivity(`Saved question paper "${paper.title}" (${actualMarks} marks)`, 'paper', req.sessionUser!.name);
  res.status(201).json(paper);
});

app.delete('/api/papers/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const idx = store.papers.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Paper not found.' });
    return;
  }
  store.papers.splice(idx, 1);
  store.savePapers();
  res.json({ ok: true });
});

const aiDraftSchema = z.object({
  subjectCode: z.string().min(2),
  topic: z.string().min(2),
  referenceContent: z.string().max(6000).optional(),
  count: z.coerce.number().int().min(1).max(6).default(3),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).default('Medium'),
  questionType: z
    .enum(['Multiple Choice', 'True / False', 'Short Answer', 'Long Answer'])
    .default('Short Answer'),
  marksEach: z.coerce.number().int().min(1).max(20).default(5),
});

app.post('/api/ai/generate-questions', requireAuth, requireRole('admin', 'teacher'), async (req, res) => {
  const parsed = aiDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid generation parameters.' });
    return;
  }
  const subj = store.subjects.find((s) => s.code === parsed.data.subjectCode);
  try {
    const drafts = await generateDraftQuestionsWithAI({
      ...parsed.data,
      subjectName: subj?.name || parsed.data.subjectCode,
    });

    // Attach TF-IDF similarity warnings against the existing bank
    const enriched = drafts.map((d) => ({
      ...d,
      tempId: makeId('DRAFT'),
      similarMatches: findSimilarQuestions(d.text, store.questions, { threshold: 0.45, limit: 2 }),
    }));

    store.logActivity(
      `Drafted ${enriched.length} AI questions for ${parsed.data.subjectCode} (${parsed.data.topic}) — pending review`,
      'question',
      req.sessionUser!.name,
    );

    res.json({
      drafts: enriched,
      notice:
        'AI-generated questions are unverified drafts. Review, edit, and approve each item before saving to the question bank or exam paper.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate questions right now.';
    res.status(502).json({ error: message });
  }
});

// ======================== STUDENTS ========================

const studentSchema = z.object({
  id: z.string().min(3),
  fullName: z.string().min(2),
  department: z.string().min(2),
  semester: z.coerce.number().int().min(1).max(8),
  section: z.string().min(1).max(4),
  email: z.string().email(),
  phone: z.string().min(6),
  seatNumber: z.string().optional(),
});

app.get('/api/students', requireAuth, (req, res) => {
  if (req.sessionUser?.role === 'student') {
    const mine = store.students.filter((s) => s.id === req.sessionUser!.studentId);
    res.json(mine);
    return;
  }
  let list = [...store.students];
  const { q, department, semester } = req.query;
  if (typeof department === 'string' && department) {
    list = list.filter((s) => s.department === department);
  }
  if (typeof semester === 'string' && semester) {
    list = list.filter((s) => String(s.semester) === semester);
  }
  if (typeof q === 'string' && q.trim()) {
    const query = q.trim().toLowerCase();
    list = list.filter(
      (s) =>
        s.id.toLowerCase().includes(query) ||
        s.fullName.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query),
    );
  }
  res.json(list);
});

app.post('/api/students', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = studentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student record.' });
    return;
  }
  if (store.students.some((s) => s.id.toLowerCase() === parsed.data.id.toLowerCase())) {
    res.status(409).json({ error: `Student ID "${parsed.data.id}" already exists.` });
    return;
  }
  const student: Student = {
    ...parsed.data,
    seatNumber: parsed.data.seatNumber || `S-${100 + store.students.length + 1}`,
  };
  store.students.push(student);
  store.saveStudents();
  store.logActivity(`Enrolled student ${student.fullName} (${student.id})`, 'student', req.sessionUser!.name);
  res.status(201).json(student);
});

app.post('/api/students/import', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const rows = Array.isArray(req.body?.students) ? req.body.students : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'No students found in CSV import.' });
    return;
  }
  let added = 0;
  let skipped = 0;
  for (const raw of rows) {
    const parsed = studentSchema.safeParse(raw);
    if (!parsed.success) {
      skipped++;
      continue;
    }
    if (store.students.some((s) => s.id.toLowerCase() === parsed.data.id.toLowerCase())) {
      skipped++;
      continue;
    }
    store.students.push({
      ...parsed.data,
      seatNumber: parsed.data.seatNumber || `S-${100 + store.students.length + 1}`,
    });
    added++;
  }
  store.saveStudents();
  store.logActivity(`Imported ${added} students via CSV (${skipped} skipped)`, 'student', req.sessionUser!.name);
  res.json({ added, skipped });
});

app.put('/api/students/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const idx = store.students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const parsed = studentSchema.safeParse({ ...req.body, id: req.params.id });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student record.' });
    return;
  }
  store.students[idx] = { ...store.students[idx], ...parsed.data };
  store.saveStudents();
  store.logActivity(`Updated student profile ${parsed.data.fullName} (${req.params.id})`, 'student', req.sessionUser!.name);
  res.json(store.students[idx]);
});

app.delete('/api/students/:id', requireAuth, requireRole('admin'), (req, res) => {
  const idx = store.students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const [removed] = store.students.splice(idx, 1);
  store.results = store.results.filter((r) => r.studentId !== removed.id);
  store.saveStudents();
  store.saveResults();
  store.logActivity(`Deleted student ${removed.fullName} (${removed.id})`, 'student', req.sessionUser!.name);
  res.json({ ok: true });
});

// ======================== RESULTS & ANALYTICS ========================

const resultSchema = z.object({
  studentId: z.string().min(2),
  examId: z.string().min(2),
  marksObtained: z.coerce.number().min(0),
});

app.get('/api/results', requireAuth, (req, res) => {
  let list = [...store.results];
  if (req.sessionUser?.role === 'student' && req.sessionUser.studentId) {
    list = list.filter((r) => r.studentId === req.sessionUser!.studentId);
  }
  const { examId, studentId, subjectCode } = req.query;
  if (typeof examId === 'string' && examId) {
    list = list.filter((r) => r.examId === examId);
  }
  if (typeof studentId === 'string' && studentId && req.sessionUser?.role !== 'student') {
    list = list.filter((r) => r.studentId === studentId);
  }
  if (typeof subjectCode === 'string' && subjectCode) {
    list = list.filter((r) => r.subjectCode === subjectCode);
  }
  list.sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt));
  res.json(list);
});

app.post('/api/results', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const parsed = resultSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid marks entry.' });
    return;
  }
  const student = store.students.find((s) => s.id === parsed.data.studentId);
  const exam = store.exams.find((e) => e.id === parsed.data.examId);
  if (!student || !exam) {
    res.status(404).json({ error: 'Selected student or examination does not exist.' });
    return;
  }
  if (parsed.data.marksObtained < 0 || parsed.data.marksObtained > exam.maxMarks) {
    res.status(400).json({
      error: `Marks must be between 0 and ${exam.maxMarks} for "${exam.title}".`,
    });
    return;
  }
  const pct = Math.round((parsed.data.marksObtained / exam.maxMarks) * 1000) / 10;
  const existingIdx = store.results.findIndex(
    (r) => r.studentId === student.id && r.examId === exam.id,
  );
  const record: ExamResult = {
    id: existingIdx >= 0 ? store.results[existingIdx].id : makeId('RES'),
    studentId: student.id,
    studentName: student.fullName,
    examId: exam.id,
    examTitle: exam.title,
    subjectCode: exam.subjectCode,
    subjectName: exam.subjectName,
    marksObtained: parsed.data.marksObtained,
    maxMarks: exam.maxMarks,
    percentage: pct,
    grade: calculateGrade(pct),
    status: calculatePassStatus(pct),
    evaluatedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    store.results[existingIdx] = record;
  } else {
    store.results.unshift(record);
  }
  store.saveResults();
  store.logActivity(
    `Recorded mark ${record.marksObtained}/${record.maxMarks} (${record.grade}) for ${student.fullName} in ${exam.subjectCode}`,
    'result',
    req.sessionUser!.name,
  );
  res.status(existingIdx >= 0 ? 200 : 201).json(record);
});

app.post('/api/results/import', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const rows = Array.isArray(req.body?.results) ? req.body.results : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'No result rows supplied.' });
    return;
  }
  let saved = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const raw of rows) {
    const parsed = resultSchema.safeParse(raw);
    if (!parsed.success) {
      skipped++;
      continue;
    }
    const student = store.students.find((s) => s.id === parsed.data.studentId);
    const exam = store.exams.find((e) => e.id === parsed.data.examId);
    if (!student || !exam) {
      skipped++;
      errors.push(`Unknown student (${parsed.data.studentId}) or exam (${parsed.data.examId}).`);
      continue;
    }
    if (parsed.data.marksObtained < 0 || parsed.data.marksObtained > exam.maxMarks) {
      skipped++;
      errors.push(`${student.id}: marks ${parsed.data.marksObtained} outside 0–${exam.maxMarks}.`);
      continue;
    }
    const pct = Math.round((parsed.data.marksObtained / exam.maxMarks) * 1000) / 10;
    const idx = store.results.findIndex((r) => r.studentId === student.id && r.examId === exam.id);
    const rec: ExamResult = {
      id: idx >= 0 ? store.results[idx].id : makeId('RES'),
      studentId: student.id,
      studentName: student.fullName,
      examId: exam.id,
      examTitle: exam.title,
      subjectCode: exam.subjectCode,
      subjectName: exam.subjectName,
      marksObtained: parsed.data.marksObtained,
      maxMarks: exam.maxMarks,
      percentage: pct,
      grade: calculateGrade(pct),
      status: calculatePassStatus(pct),
      evaluatedAt: new Date().toISOString(),
    };
    if (idx >= 0) store.results[idx] = rec;
    else store.results.unshift(rec);
    saved++;
  }

  store.saveResults();
  store.logActivity(`Imported ${saved} examination marks via CSV (${skipped} skipped)`, 'result', req.sessionUser!.name);
  res.json({ saved, skipped, errors: errors.slice(0, 5) });
});

app.delete('/api/results/:id', requireAuth, requireRole('admin'), (req, res) => {
  const idx = store.results.findIndex((r) => r.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Result not found.' });
    return;
  }
  store.results.splice(idx, 1);
  store.saveResults();
  res.json({ ok: true });
});

app.get('/api/analytics/predictions', requireAuth, (req, res) => {
  const targetStudents =
    req.sessionUser?.role === 'student' && req.sessionUser.studentId
      ? store.students.filter((s) => s.id === req.sessionUser!.studentId)
      : store.students;
  const predictions = predictStudentPerformance(targetStudents, store.results);
  predictions.sort((a, b) => a.predictedNextScore - b.predictedNextScore);
  res.json(predictions);
});

// ======================== SERVER BOOTSTRAP ========================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
