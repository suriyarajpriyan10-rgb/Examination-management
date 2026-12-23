import type {
  BloomsLevel,
  DifficultyLevel,
  ExamResult,
  NlpClassification,
  Question,
  SimilarityMatch,
  Student,
  StudentPrediction,
} from '../src/types.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as',
  'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'between', 'under', 'again', 'further', 'then', 'once', 'and', 'or',
  'but', 'if', 'because', 'until', 'while', 'about', 'against', 'which',
  'who', 'whom', 'this', 'that', 'these', 'those', 'it', 'its', 'they',
  'them', 'their', 'what', 'when', 'where', 'why', 'how', 'all', 'each',
  'every', 'both', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
  'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'can', 'will', 'just', 'should', 'now', 'does', 'do', 'did', 'has',
  'have', 'had', 'following', 'true', 'false', 'select', 'choose',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function buildTermFrequency(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of tokens) {
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const total = tokens.length || 1;
  const tf = new Map<string, number>();
  for (const [term, count] of counts.entries()) {
    tf.set(term, count / total);
  }
  return tf;
}

function buildIdf(docsTokens: string[][]): Map<string, number> {
  const df = new Map<string, number>();
  for (const tokens of docsTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  const totalDocs = docsTokens.length || 1;
  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (count + 1)) + 1);
  }
  return idf;
}

function computeTfIdfVector(
  tokens: string[],
  idf: Map<string, number>,
): Map<string, number> {
  const tf = buildTermFrequency(tokens);
  const vec = new Map<string, number>();
  for (const [term, freq] of tf.entries()) {
    const weight = idf.get(term) ?? 1;
    vec.set(term, freq * weight);
  }
  return vec;
}

function cosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>,
): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, val] of vecA.entries()) {
    normA += val * val;
    const bVal = vecB.get(term);
    if (bVal !== undefined) {
      dot += val * bVal;
    }
  }
  for (const val of vecB.values()) {
    normB += val * val;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Number((dot / denom).toFixed(4));
}

/**
 * TF-IDF + Cosine Similarity check against the existing question bank.
 */
export function findSimilarQuestions(
  candidateText: string,
  questions: Question[],
  options?: { excludeId?: string; threshold?: number; limit?: number },
): SimilarityMatch[] {
  const threshold = options?.threshold ?? 0.35;
  const limit = options?.limit ?? 5;
  const filtered = options?.excludeId
    ? questions.filter((q) => q.id !== options.excludeId)
    : questions;

  if (!candidateText.trim() || filtered.length === 0) {
    return [];
  }

  const candidateTokens = tokenize(candidateText);
  const bankTokens = filtered.map((q) => tokenize(`${q.text} ${q.topic}`));
  const idf = buildIdf([candidateTokens, ...bankTokens]);
  const candidateVec = computeTfIdfVector(candidateTokens, idf);

  const matches: SimilarityMatch[] = [];
  for (let i = 0; i < filtered.length; i++) {
    const q = filtered[i];
    const vec = computeTfIdfVector(bankTokens[i], idf);
    const sim = cosineSimilarity(candidateVec, vec);
    if (sim >= threshold) {
      matches.push({
        questionId: q.id,
        text: q.text,
        subjectCode: q.subjectCode,
        topic: q.topic,
        similarity: sim,
      });
    }
  }

  matches.sort((a, b) => b.similarity - a.similarity);
  return matches.slice(0, limit);
}

const BLOOMS_PATTERNS: Array<{ level: BloomsLevel; keywords: string[] }> = [
  {
    level: 'Create',
    keywords: ['design', 'construct', 'develop', 'formulate', 'propose', 'architect', 'build', 'invent', 'compose'],
  },
  {
    level: 'Evaluate',
    keywords: ['evaluate', 'justify', 'critique', 'assess', 'recommend', 'defend', 'argue', 'judge', 'validate'],
  },
  {
    level: 'Analyze',
    keywords: ['analyze', 'analyse', 'compare', 'contrast', 'differentiate', 'distinguish', 'examine', 'decompose', 'debug', 'investigate', 'derive'],
  },
  {
    level: 'Apply',
    keywords: ['apply', 'calculate', 'compute', 'solve', 'implement', 'demonstrate', 'execute', 'use', 'write', 'show', 'trace', 'construct'],
  },
  {
    level: 'Understand',
    keywords: ['explain', 'describe', 'summarize', 'interpret', 'classify', 'discuss', 'illustrate', 'paraphrase', 'outline'],
  },
  {
    level: 'Remember',
    keywords: ['define', 'list', 'state', 'name', 'identify', 'recall', 'mention', 'what is', 'which of', 'who', 'when'],
  },
];

/**
 * Rule-weighted NLP classifier mapping question text to Bloom's taxonomy,
 * suggested difficulty, and salient keywords.
 */
export function classifyQuestionText(text: string): NlpClassification {
  const lower = text.toLowerCase();
  const tokens = tokenize(text);

  let matchedLevel: BloomsLevel = 'Understand';
  let matchedVerb = '';
  for (const group of BLOOMS_PATTERNS) {
    for (const kw of group.keywords) {
      if (lower.includes(kw)) {
        matchedLevel = group.level;
        matchedVerb = kw;
        break;
      }
    }
    if (matchedVerb) break;
  }

  let suggestedDifficulty: DifficultyLevel = 'Medium';
  if (matchedLevel === 'Remember' || matchedLevel === 'Understand') {
    suggestedDifficulty = tokens.length > 18 ? 'Medium' : 'Easy';
  } else if (matchedLevel === 'Evaluate' || matchedLevel === 'Create') {
    suggestedDifficulty = 'Hard';
  } else if (matchedLevel === 'Analyze' && tokens.length > 12) {
    suggestedDifficulty = 'Hard';
  }

  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 5)
    .map(([k]) => k);

  return {
    bloomsLevel: matchedLevel,
    suggestedDifficulty,
    keywords,
    confidenceNote: matchedVerb
      ? `Matched cognitive verb "${matchedVerb}" with ${tokens.length} informative tokens.`
      : `Inferred from sentence complexity (${tokens.length} informative tokens).`,
  };
}

/**
 * Ordinary Least Squares (OLS) linear trend regression for predicting
 * student examination performance and pass probability.
 */
export function predictStudentPerformance(
  students: Student[],
  results: ExamResult[],
): StudentPrediction[] {
  const byStudent = new Map<string, ExamResult[]>();
  for (const r of results) {
    const list = byStudent.get(r.studentId) ?? [];
    list.push(r);
    byStudent.set(r.studentId, list);
  }

  return students.map((student) => {
    const records = (byStudent.get(student.id) ?? []).sort((a, b) =>
      a.evaluatedAt.localeCompare(b.evaluatedAt),
    );

    if (records.length === 0) {
      return {
        studentId: student.id,
        studentName: student.fullName,
        department: student.department,
        semester: student.semester,
        examsTaken: 0,
        averagePercentage: 0,
        predictedNextScore: 65,
        trendSlope: 0,
        passProbability: 75,
        riskLevel: 'Needs Attention',
        recommendation: 'No evaluated examinations yet. Schedule baseline assessment.',
      };
    }

    const ys = records.map((r) => r.percentage);
    const n = ys.length;
    const avg = ys.reduce((acc, v) => acc + v, 0) / n;

    let slope = 0;
    let intercept = avg;
    if (n >= 2) {
      const xs = ys.map((_, idx) => idx);
      const meanX = xs.reduce((a, b) => a + b, 0) / n;
      let num = 0;
      let den = 0;
      for (let i = 0; i < n; i++) {
        num += (xs[i] - meanX) * (ys[i] - avg);
        den += (xs[i] - meanX) * (xs[i] - meanX);
      }
      slope = den === 0 ? 0 : num / den;
      intercept = avg - slope * meanX;
    }

    // Damped extrapolation to keep predictions realistic
    const rawPred = intercept + slope * n;
    const dampedPred = avg + (rawPred - avg) * 0.65;
    const predictedNextScore = Math.round(Math.max(15, Math.min(100, dampedPred)) * 10) / 10;

    // Residual standard deviation to estimate pass probability using logistic curve
    const variance =
      ys.reduce((acc, y) => acc + (y - avg) * (y - avg), 0) / Math.max(1, n);
    const spread = Math.max(6, Math.sqrt(variance));
    const z = (predictedNextScore - 50) / spread;
    const passProbability = Math.round((1 / (1 + Math.exp(-1.7 * z))) * 100);

    let riskLevel: StudentPrediction['riskLevel'] = 'On Track';
    let recommendation = 'Maintain current study cadence and attempt advanced problem sets.';

    if (predictedNextScore < 55 || passProbability < 60) {
      riskLevel = 'At Risk';
      recommendation = 'Assign targeted revision sessions on weaker subjects and mock tests.';
    } else if (predictedNextScore < 70 || slope < -3) {
      riskLevel = 'Needs Attention';
      recommendation = 'Monitor upcoming exam scores; focus on conceptual practice questions.';
    } else if (slope >= 2) {
      recommendation = 'Strong upward trajectory. Encourage peer mentoring and honors exercises.';
    }

    return {
      studentId: student.id,
      studentName: student.fullName,
      department: student.department,
      semester: student.semester,
      examsTaken: n,
      averagePercentage: Math.round(avg * 10) / 10,
      predictedNextScore,
      trendSlope: Math.round(slope * 10) / 10,
      passProbability,
      riskLevel,
      recommendation,
    };
  });
}
