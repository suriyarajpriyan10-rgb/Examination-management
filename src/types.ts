export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department?: string;
  studentId?: string;
  teacherId?: string;
  avatarUrl?: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: string;
  semester: number;
  credits: number;
  teacherId: string;
}

export interface Teacher {
  id: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  specialization: string;
  phone: string;
}

export interface Student {
  id: string;
  fullName: string;
  department: string;
  semester: number;
  section: string;
  email: string;
  phone: string;
  seatNumber?: string;
}

export interface Exam {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  department: string;
  semester: number;
  section: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes: number;
  room: string;
  maxMarks: number;
  status: 'Scheduled' | 'Completed' | 'Draft';
}

export interface ScheduleConflict {
  type: 'room_overlap' | 'group_overlap' | 'invalid_time' | 'invalid_date';
  severity: 'error' | 'warning';
  message: string;
  conflictingExamId?: string;
  conflictingExamTitle?: string;
}

export type QuestionType =
  | 'Multiple Choice'
  | 'True / False'
  | 'Short Answer'
  | 'Long Answer';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export type BloomsLevel =
  | 'Remember'
  | 'Understand'
  | 'Apply'
  | 'Analyze'
  | 'Evaluate'
  | 'Create';

export interface Question {
  id: string;
  subjectCode: string;
  topic: string;
  text: string;
  type: QuestionType;
  options?: string[];
  difficulty: DifficultyLevel;
  marks: number;
  correctAnswer: string;
  explanation: string;
  bloomsLevel: BloomsLevel;
  source?: 'bank' | 'ai_draft';
  reviewed?: boolean;
  createdAt: string;
}

export interface QuestionPaperConfig {
  title: string;
  subjectCode: string;
  topics: string[];
  totalMarks: number;
  questionCount: number;
  distribution: {
    easy: number; // percentage
    medium: number;
    hard: number;
  };
  allowedTypes: QuestionType[];
  durationMinutes: number;
  instructions: string;
}

export interface QuestionPaper {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  department: string;
  semester: number;
  totalMarks: number;
  actualMarks: number;
  durationMinutes: number;
  distribution: {
    easy: number;
    medium: number;
    hard: number;
  };
  instructions: string;
  questions: Question[];
  createdBy: string;
  createdAt: string;
  status: 'Approved' | 'Draft';
}

export interface ExamResult {
  id: string;
  studentId: string;
  studentName: string;
  examId: string;
  examTitle: string;
  subjectCode: string;
  subjectName: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'F';
  status: 'Pass' | 'Fail';
  evaluatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  category: 'exam' | 'question' | 'student' | 'result' | 'paper' | 'auth';
  actor: string;
  timestamp: string;
}

export interface SimilarityMatch {
  questionId: string;
  text: string;
  subjectCode: string;
  topic: string;
  similarity: number; // 0 to 1
}

export interface NlpClassification {
  bloomsLevel: BloomsLevel;
  suggestedDifficulty: DifficultyLevel;
  keywords: string[];
  confidenceNote: string;
}

export interface StudentPrediction {
  studentId: string;
  studentName: string;
  department: string;
  semester: number;
  examsTaken: number;
  averagePercentage: number;
  predictedNextScore: number;
  trendSlope: number; // points per exam
  passProbability: number; // 0..100
  riskLevel: 'On Track' | 'Needs Attention' | 'At Risk';
  recommendation: string;
}

export interface DashboardSummary {
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalExams: number;
    upcomingExams: number;
    totalSubjects: number;
    questionBankSize: number;
    averageScore: number;
    passPercentage: number;
  };
  subjectPerformance: Array<{
    subjectCode: string;
    subjectName: string;
    average: number;
    passRate: number;
    studentCount: number;
  }>;
  scoreTrend: Array<{
    label: string;
    date: string;
    average: number;
    passRate: number;
  }>;
  gradeDistribution: Array<{
    grade: string;
    count: number;
  }>;
  upcomingSchedule: Exam[];
  recentActivities: ActivityLog[];
  studentSnapshot?: {
    student: Student;
    average: number;
    passedCount: number;
    totalTaken: number;
    prediction?: StudentPrediction;
    recentResults: ExamResult[];
  };
}

export function calculateGrade(percentage: number): ExamResult['grade'] {
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B+';
  if (percentage >= 60) return 'B';
  if (percentage >= 50) return 'C';
  return 'F';
}

export function calculatePassStatus(percentage: number): 'Pass' | 'Fail' {
  return percentage >= 50 ? 'Pass' : 'Fail';
}
