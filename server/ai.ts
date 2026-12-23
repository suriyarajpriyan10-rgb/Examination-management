import { GoogleGenAI } from '@google/genai';
import type { BloomsLevel, DifficultyLevel, Question, QuestionType } from '../src/types.ts';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface GenerateQuestionsInput {
  subjectCode: string;
  subjectName: string;
  topic: string;
  referenceContent?: string;
  count: number;
  difficulty: DifficultyLevel;
  questionType: QuestionType;
  marksEach: number;
}

export async function generateDraftQuestionsWithAI(
  input: GenerateQuestionsInput,
): Promise<Omit<Question, 'id' | 'createdAt'>[]> {
  const ai = getClient();
  if (!ai) {
    throw new Error(
      'AI question generation is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
    );
  }

  const count = Math.max(1, Math.min(8, input.count));
  const prompt = [
    `Generate ${count} original university-level examination draft questions.`,
    `Subject: ${input.subjectName} (${input.subjectCode})`,
    `Topic: ${input.topic}`,
    `Question Type: ${input.questionType}`,
    `Target Difficulty: ${input.difficulty}`,
    `Marks per question: ${input.marksEach}`,
    input.referenceContent?.trim()
      ? `Teacher-provided reference content:\n"""\n${input.referenceContent.trim().slice(0, 4000)}\n"""`
      : 'Use standard undergraduate curriculum fundamentals.',
    input.questionType === 'Multiple Choice'
      ? 'For Multiple Choice questions, provide exactly 4 concise options in the "options" array and ensure "correctAnswer" matches the exact option text.'
      : input.questionType === 'True / False'
      ? 'For True / False questions, provide ["True", "False"] in "options" and set "correctAnswer" to "True" or "False".'
      : 'For Short Answer or Long Answer questions, leave "options" as an empty array and provide a clear model answer in "correctAnswer".',
    'Assign an appropriate Bloom\'s taxonomy level (Remember, Understand, Apply, Analyze, Evaluate, or Create) and a concise explanation.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an academic examination drafting assistant. Produce rigorous, unambiguous draft questions strictly adhering to the requested JSON schema. Never fabricate citations.',
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctAnswer: { type: 'string' },
            explanation: { type: 'string' },
            bloomsLevel: {
              type: 'string',
              enum: ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'],
            },
          },
          required: ['text', 'correctAnswer', 'explanation', 'bloomsLevel'],
        },
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty response. Please try again.');
  }

  let parsed: Array<{
    text: string;
    options?: string[];
    correctAnswer: string;
    explanation: string;
    bloomsLevel: BloomsLevel;
  }>;

  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse structured questions from the AI response. Please retry.');
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('No draft questions were produced. Please refine the topic or reference notes.');
  }

  return parsed.slice(0, count).map((item) => ({
    subjectCode: input.subjectCode,
    topic: input.topic,
    text: String(item.text || '').trim(),
    type: input.questionType,
    options:
      Array.isArray(item.options) && item.options.length > 0
        ? item.options.map((o) => String(o).trim())
        : undefined,
    difficulty: input.difficulty,
    marks: input.marksEach,
    correctAnswer: String(item.correctAnswer || '').trim(),
    explanation: String(item.explanation || '').trim(),
    bloomsLevel: (item.bloomsLevel || 'Understand') as BloomsLevel,
    source: 'ai_draft',
    reviewed: false,
  }));
}
