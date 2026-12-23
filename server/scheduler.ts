import type {
  Exam,
  Question,
  QuestionPaperConfig,
  ScheduleConflict,
} from '../src/types.ts';
import { findSimilarQuestions } from './nlp.ts';

function toMinutes(time: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  if (s < 0 || e < 0 || e <= s) return 0;
  return e - s;
}

function timesOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

export function detectExamConflicts(
  candidate: Omit<Exam, 'id' | 'durationMinutes'> & { id?: string },
  existingExams: Exam[],
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate.date)) {
    conflicts.push({
      type: 'invalid_date',
      severity: 'error',
      message: 'Examination date must use a valid YYYY-MM-DD format.',
    });
    return conflicts;
  }

  const parsedDate = new Date(`${candidate.date}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    conflicts.push({
      type: 'invalid_date',
      severity: 'error',
      message: 'The selected examination date is invalid.',
    });
  }

  const startMin = toMinutes(candidate.startTime);
  const endMin = toMinutes(candidate.endTime);
  if (startMin < 0 || endMin < 0) {
    conflicts.push({
      type: 'invalid_time',
      severity: 'error',
      message: 'Start and end times must be valid 24-hour times (HH:MM).',
    });
    return conflicts;
  }

  if (endMin <= startMin) {
    conflicts.push({
      type: 'invalid_time',
      severity: 'error',
      message: 'Examination end time must be later than the start time.',
    });
    return conflicts;
  }

  if (endMin - startMin < 30) {
    conflicts.push({
      type: 'invalid_time',
      severity: 'error',
      message: 'Examination duration must be at least 30 minutes.',
    });
  }

  for (const other of existingExams) {
    if (candidate.id && other.id === candidate.id) continue;
    if (other.date !== candidate.date) continue;

    const oStart = toMinutes(other.startTime);
    const oEnd = toMinutes(other.endTime);
    if (!timesOverlap(startMin, endMin, oStart, oEnd)) continue;

    // 1. Room overlap
    if (other.room.trim().toLowerCase() === candidate.room.trim().toLowerCase()) {
      conflicts.push({
        type: 'room_overlap',
        severity: 'error',
        message: `Room "${candidate.room}" is already booked for "${other.title}" (${other.startTime}–${other.endTime}) on ${other.date}.`,
        conflictingExamId: other.id,
        conflictingExamTitle: other.title,
      });
    }

    // 2. Student group overlap (same department + semester + overlapping section or 'All')
    const sameDeptSem =
      other.department.trim().toLowerCase() === candidate.department.trim().toLowerCase() &&
      other.semester === candidate.semester;
    const sectionOverlap =
      other.section.toLowerCase() === 'all' ||
      candidate.section.toLowerCase() === 'all' ||
      other.section.toLowerCase() === candidate.section.toLowerCase();

    if (sameDeptSem && sectionOverlap) {
      conflicts.push({
        type: 'group_overlap',
        severity: 'error',
        message: `${candidate.department} Semester ${candidate.semester} (Section ${candidate.section}) already has "${other.title}" scheduled at ${other.startTime}–${other.endTime}.`,
        conflictingExamId: other.id,
        conflictingExamTitle: other.title,
      });
    }
  }

  return conflicts;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface PaperGenerationResult {
  questions: Question[];
  actualMarks: number;
  requestedMarks: number;
  warnings: string[];
  difficultyBreakdown: { Easy: number; Medium: number; Hard: number };
}

/**
 * Balanced question paper generator applying difficulty quotas, type filters,
 * mark alignment, and TF-IDF cosine similarity deduplication.
 */
export function generateBalancedPaper(
  config: QuestionPaperConfig,
  allQuestions: Question[],
): PaperGenerationResult {
  const warnings: string[] = [];

  let pool = allQuestions.filter((q) => q.subjectCode === config.subjectCode);
  if (config.topics.length > 0) {
    const topicSet = new Set(config.topics.map((t) => t.toLowerCase()));
    const byTopic = pool.filter((q) => topicSet.has(q.topic.toLowerCase()));
    if (byTopic.length > 0) {
      pool = byTopic;
    } else {
      warnings.push('No exact matches for selected topics; expanded to entire subject bank.');
    }
  }

  if (config.allowedTypes.length > 0) {
    const typeSet = new Set(config.allowedTypes);
    const byType = pool.filter((q) => typeSet.has(q.type));
    if (byType.length > 0) {
      pool = byType;
    } else {
      warnings.push('No questions matched the selected question types; relaxed type filter.');
    }
  }

  if (pool.length === 0) {
    return {
      questions: [],
      actualMarks: 0,
      requestedMarks: config.totalMarks,
      warnings: ['No questions found in the question bank for the selected subject.'],
      difficultyBreakdown: { Easy: 0, Medium: 0, Hard: 0 },
    };
  }

  const distTotal =
    config.distribution.easy + config.distribution.medium + config.distribution.hard || 100;
  const targetEasy = Math.round((config.questionCount * config.distribution.easy) / distTotal);
  const targetHard = Math.round((config.questionCount * config.distribution.hard) / distTotal);
  const targetMedium = Math.max(0, config.questionCount - targetEasy - targetHard);

  const easyPool = shuffle(pool.filter((q) => q.difficulty === 'Easy'));
  const mediumPool = shuffle(pool.filter((q) => q.difficulty === 'Medium'));
  const hardPool = shuffle(pool.filter((q) => q.difficulty === 'Hard'));

  const selected: Question[] = [];
  const selectedIds = new Set<string>();

  const tryPick = (q: Question, strictSimilarity = true): boolean => {
    if (selectedIds.has(q.id)) return false;
    if (strictSimilarity && selected.length > 0) {
      const similar = findSimilarQuestions(q.text, selected, { threshold: 0.72, limit: 1 });
      if (similar.length > 0) return false;
    }
    selected.push(q);
    selectedIds.add(q.id);
    return true;
  };

  const pickQuota = (bucket: Question[], quota: number) => {
    let picked = 0;
    for (const q of bucket) {
      if (picked >= quota || selected.length >= config.questionCount) break;
      if (tryPick(q, true)) picked++;
    }
  };

  pickQuota(easyPool, targetEasy);
  pickQuota(mediumPool, targetMedium);
  pickQuota(hardPool, targetHard);

  // Fill remaining slots from unused questions (first checking similarity, then relaxed)
  const remaining = shuffle(pool.filter((q) => !selectedIds.has(q.id)));
  for (const q of remaining) {
    if (selected.length >= config.questionCount) break;
    tryPick(q, true);
  }
  if (selected.length < config.questionCount) {
    for (const q of remaining) {
      if (selected.length >= config.questionCount) break;
      tryPick(q, false);
    }
    if (selected.length < config.questionCount) {
      warnings.push(
        `Question bank only had ${selected.length} unique matching questions (requested ${config.questionCount}).`,
      );
    }
  }

  // Sort neatly by difficulty (Easy -> Medium -> Hard) then marks ascending
  const order: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
  selected.sort(
    (a, b) => (order[a.difficulty] ?? 2) - (order[b.difficulty] ?? 2) || a.marks - b.marks,
  );

  const actualMarks = selected.reduce((sum, q) => sum + q.marks, 0);
  if (actualMarks !== config.totalMarks) {
    warnings.push(
      `Selected questions sum to ${actualMarks} marks vs requested ${config.totalMarks} marks. You can adjust marks or swap questions in preview.`,
    );
  }

  const difficultyBreakdown = {
    Easy: selected.filter((q) => q.difficulty === 'Easy').length,
    Medium: selected.filter((q) => q.difficulty === 'Medium').length,
    Hard: selected.filter((q) => q.difficulty === 'Hard').length,
  };

  return {
    questions: selected,
    actualMarks,
    requestedMarks: config.totalMarks,
    warnings,
    difficultyBreakdown,
  };
}
