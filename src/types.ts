export type ScreenView = 'home' | 'test' | 'summary';

export type TestMode = 'all' | 'random10' | 'random20' | 'unit';

export type SessionStyle = 'practice' | 'exam';

export type GradeStatus = 'ungraded' | 'correct' | 'incorrect';

export type GeminiModelId =
  | 'gemini-3-flash-preview'
  | 'gemini-3-pro-preview'
  | 'gemini-2.5-flash';

export type PipelineStepKey = 'transcribe' | 'grade' | 'coach';

export type PipelineStepStatus = 'idle' | 'pending' | 'running' | 'done' | 'stopped';

export interface PipelineStepState {
  key: PipelineStepKey;
  title: string;
  status: PipelineStepStatus;
  modelUsed?: string;
  note?: string;
  error?: string;
}

export interface AiEvaluationResult {
  transcript: string;
  grade: 'correct' | 'incorrect';
  score10: number;
  stars: 1 | 2 | 3;
  criteria: {
    content: number;
    grammar: number;
    pronunciation: number;
  };
  shortFeedback: string;
  encouragement: string;
  pronunciationTips: string[];
  improvedSentence: string;
  modelsUsed: Partial<Record<PipelineStepKey, string>>;
}

export interface PartialPipelineCache {
  transcript?: string;
  audioClarityNote?: string;
  gradeData?: {
    grade: 'correct' | 'incorrect';
    score10: number;
    stars: 1 | 2 | 3;
    criteria: {
      content: number;
      grammar: number;
      pronunciation: number;
    };
    shortFeedback: string;
  };
  coachData?: {
    encouragement: string;
    pronunciationTips: string[];
    improvedSentence: string;
  };
  modelsUsed: Partial<Record<PipelineStepKey, string>>;
}

export interface QuestionResult {
  questionId: number;
  studentAnswer: string;
  grade: GradeStatus;
  stars?: number;
  feedback?: string;
  audioUrl?: string;
  audioBlob?: Blob;
  audioDurationSec?: number;
  aiEval?: AiEvaluationResult;
  pipelineSteps?: PipelineStepState[];
  pipelineError?: string;
  pipelineCache?: PartialPipelineCache;
}

export interface UnitStatEntry {
  correct: number;
  total: number;
}

export interface SavedSessionRecord {
  id: string;
  studentName: string;
  className: string;
  completedAt: string;
  score: number;
  totalQuestions: number;
  gradedCount: number;
  totalSeconds: number;
  modeLabel: string;
  sessionStyle?: SessionStyle;
  starsEarned?: number;
  unitStats?: Record<number, UnitStatEntry>;
  aiSummary?: string;
}
