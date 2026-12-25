import { GoogleGenAI } from '@google/genai';
import type { SpeakingQuestion } from '../data/questions';
import type {
  AiEvaluationResult,
  GeminiModelId,
  PartialPipelineCache,
  PipelineStepKey,
  PipelineStepState,
  QuestionResult,
} from '../types';

export const STORAGE_API_KEY = 'speaking_test_4_gemini_api_key';
export const STORAGE_MODEL_KEY = 'speaking_test_4_gemini_model';

export interface GeminiModelCardInfo {
  id: GeminiModelId;
  name: string;
  badge: string;
  isDefault?: boolean;
  tagline: string;
  description: string;
}

// Ordered per AI_INSTRUCTIONS.md Section 2:
// 1. gemini-3-flash-preview (Default)
// 2. gemini-3-pro-preview
// 3. gemini-2.5-flash
export const GEMINI_MODELS: GeminiModelCardInfo[] = [
  {
    id: 'gemini-3-flash-preview',
    name: 'gemini-3-flash-preview',
    badge: 'Default',
    isDefault: true,
    tagline: 'Nhanh nhất · Tối ưu chấm nói tức thì',
    description:
      'Phản hồi nhanh, nghe hiểu giọng học sinh tiểu học tốt và tiết kiệm quota miễn phí.',
  },
  {
    id: 'gemini-3-pro-preview',
    name: 'gemini-3-pro-preview',
    badge: 'Chuyên sâu',
    tagline: 'Phân tích ngữ pháp & sư phạm sâu',
    description:
      'Đánh giá chi tiết mẫu câu, phân tích lỗi phát âm và viết nhận xét tổng kết phong phú.',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'gemini-2.5-flash',
    badge: 'Ổn định',
    tagline: 'Dự phòng ổn định & tin cậy',
    description:
      'Tự động kích hoạt dự phòng khi các model preview gặp quá tải hoặc hết hạn mức.',
  },
];

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-3-flash-preview';

export const FALLBACK_SEQUENCE: GeminiModelId[] = [
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
  'gemini-2.5-flash',
];

// Additional newer model fallbacks if older preview/2.5 names are retired on an account
const EXTENDED_SAFETY_MODELS: string[] = [
  'gemini-3.1-pro-preview',
  'gemini-3.5-flash-lite',
];

export function getStoredApiKey(): string {
  try {
    const localKey = localStorage.getItem(STORAGE_API_KEY)?.trim();
    if (localKey) return localKey;
  } catch {
    // ignore storage access issues
  }
  const envKey = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_GEMINI_API_KEY;
  return envKey?.trim() || '';
}

export function setStoredApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_API_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_API_KEY);
    }
  } catch {
    // ignore
  }
}

export function getStoredModel(): GeminiModelId {
  try {
    const saved = localStorage.getItem(STORAGE_MODEL_KEY) as GeminiModelId | null;
    if (saved && FALLBACK_SEQUENCE.includes(saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return DEFAULT_GEMINI_MODEL;
}

export function setStoredModel(model: GeminiModelId): void {
  try {
    localStorage.setItem(STORAGE_MODEL_KEY, model);
  } catch {
    // ignore
  }
}

export async function checkServerKeyConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/gemini', { method: 'GET' });
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data?.configured);
  } catch {
    return false;
  }
}

export function getOrderedFallbackModels(preferred: GeminiModelId): string[] {
  const unique: string[] = [preferred];
  for (const m of FALLBACK_SEQUENCE) {
    if (!unique.includes(m)) unique.push(m);
  }
  for (const m of EXTENDED_SAFETY_MODELS) {
    if (!unique.includes(m)) unique.push(m);
  }
  return unique;
}

function extractRawErrorMessage(err: unknown): string {
  if (!err) return 'Unknown API error';
  if (typeof err === 'string') return err;
  if (err instanceof Error) {
    const anyErr = err as Error & { status?: number; code?: string | number };
    const prefix = anyErr.status ? `${anyErr.status} ` : '';
    return `${prefix}${err.message}`.trim();
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function parseJsonResponse<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonSlice) as T;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu file âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Calls Gemini directly if the user provided a custom API key in Settings,
 * or transparently routes through the Vercel serverless proxy (/api/gemini)
 * using the built-in server GEMINI_API_KEY so end users don't need any key!
 */
async function generateTextWithKeyOrProxy(params: {
  apiKey: string;
  model: string;
  contents: unknown;
}): Promise<string> {
  const cleanKey = params.apiKey.trim();

  if (cleanKey) {
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    const response = await ai.models.generateContent({
      model: params.model,
      contents: params.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
    });
    return response.text || '';
  }

  // Zero-key mode: call secure Vercel Serverless Function /api/gemini
  const res = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: params.model,
      contents: params.contents,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `${res.status} ${res.statusText}`);
  }
  return payload.text || '';
}

async function callWithFallback<T>(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  onModelTrying?: (model: string, attemptIndex: number) => void;
  execute: (callModel: (contents: unknown) => Promise<string>, model: string) => Promise<T>;
}): Promise<{ data: T; modelUsed: string }> {
  const { apiKey, preferredModel, onModelTrying, execute } = params;
  const models = getOrderedFallbackModels(preferredModel);
  const errors: string[] = [];

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    onModelTrying?.(model, i);
    try {
      const data = await execute(
        (contents) => generateTextWithKeyOrProxy({ apiKey, model, contents }),
        model
      );
      return { data, modelUsed: model };
    } catch (err) {
      const rawMsg = extractRawErrorMessage(err);
      errors.push(`[${model}] ${rawMsg}`);
      // Stop immediately if server key is missing and user provided no key
      if (rawMsg.includes('SERVER_API_KEY_MISSING')) {
        throw new Error(rawMsg);
      }
    }
  }

  throw new Error(errors[errors.length - 1] || 'Tất cả các model AI đều thất bại.');
}

export async function testGeminiApiKey(
  apiKey: string,
  preferredModel: GeminiModelId
): Promise<{ ok: true; modelUsed: string } | { ok: false; error: string }> {
  try {
    const res = await callWithFallback({
      apiKey,
      preferredModel,
      execute: async (callModel) => {
        const text = await callModel('Reply with exact word: OK');
        return text || 'OK';
      },
    });
    return { ok: true, modelUsed: res.modelUsed };
  } catch (err) {
    return { ok: false, error: extractRawErrorMessage(err) };
  }
}

export function createInitialPipelineSteps(): PipelineStepState[] {
  return [
    { key: 'transcribe', title: 'Bước 1: Nghe & Gỡ băng', status: 'pending' },
    { key: 'grade', title: 'Bước 2: Chấm tiêu chí', status: 'pending' },
    { key: 'coach', title: 'Bước 3: Nhận xét & Phát âm', status: 'pending' },
  ];
}

export interface RunPipelineParams {
  apiKey: string;
  preferredModel: GeminiModelId;
  question: SpeakingQuestion;
  audioBlob?: Blob;
  typedAnswer: string;
  existingCache?: PartialPipelineCache;
  onStepsUpdate: (steps: PipelineStepState[]) => void;
}

export interface RunPipelineOutcome {
  ok: boolean;
  evaluation?: AiEvaluationResult;
  cache: PartialPipelineCache;
  steps: PipelineStepState[];
  error?: string;
}

export async function runSpeakingEvaluationPipeline(
  params: RunPipelineParams
): Promise<RunPipelineOutcome> {
  const { apiKey, preferredModel, question, audioBlob, typedAnswer, onStepsUpdate } = params;

  const cache: PartialPipelineCache = {
    transcript: params.existingCache?.transcript,
    audioClarityNote: params.existingCache?.audioClarityNote,
    gradeData: params.existingCache?.gradeData,
    coachData: params.existingCache?.coachData,
    modelsUsed: { ...(params.existingCache?.modelsUsed ?? {}) },
  };

  let steps: PipelineStepState[] = [
    {
      key: 'transcribe',
      title: 'Bước 1: Nghe & Gỡ băng',
      status: cache.transcript ? 'done' : 'pending',
      modelUsed: cache.modelsUsed.transcribe,
      note: cache.transcript ? 'Giữ kết quả bước 1' : undefined,
    },
    {
      key: 'grade',
      title: 'Bước 2: Chấm tiêu chí',
      status: cache.gradeData ? 'done' : 'pending',
      modelUsed: cache.modelsUsed.grade,
      note: cache.gradeData ? 'Giữ kết quả bước 2' : undefined,
    },
    {
      key: 'coach',
      title: 'Bước 3: Nhận xét & Phát âm',
      status: cache.coachData ? 'done' : 'pending',
      modelUsed: cache.modelsUsed.coach,
      note: cache.coachData ? 'Giữ kết quả bước 3' : undefined,
    },
  ];

  const emitSteps = (next: PipelineStepState[]) => {
    steps = next;
    onStepsUpdate(next);
  };

  const markRunning = (key: PipelineStepKey, model: string, attemptIdx: number) => {
    emitSteps(
      steps.map((s) =>
        s.key === key
          ? {
              ...s,
              status: 'running',
              modelUsed: model,
              note:
                attemptIdx === 0
                  ? `Đang chạy (${model})`
                  : `Tự động chuyển dự phòng → ${model}`,
              error: undefined,
            }
          : s
      )
    );
  };

  const markDone = (key: PipelineStepKey, model: string, note?: string) => {
    emitSteps(
      steps.map((s) =>
        s.key === key ? { ...s, status: 'done', modelUsed: model, note, error: undefined } : s
      )
    );
  };

  const markStoppedFrom = (failedKey: PipelineStepKey, rawError: string) => {
    const order: PipelineStepKey[] = ['transcribe', 'grade', 'coach'];
    const failedIdx = order.indexOf(failedKey);
    emitSteps(
      steps.map((s) => {
        const idx = order.indexOf(s.key);
        if (idx === failedIdx) {
          return {
            ...s,
            status: 'stopped',
            note: 'Đã dừng do lỗi',
            error: rawError,
          };
        }
        if (idx > failedIdx && s.status !== 'done') {
          return {
            ...s,
            status: 'stopped',
            note: 'Đã dừng do lỗi',
          };
        }
        return s;
      })
    );
  };

  emitSteps(steps);

  // ---------------- STEP 1: TRANSCRIBE / NORMALIZE ----------------
  if (!cache.transcript) {
    try {
      if (audioBlob && audioBlob.size > 0) {
        const base64Audio = await blobToBase64(audioBlob);
        const mimeType = audioBlob.type || 'audio/webm';

        const step1 = await callWithFallback({
          apiKey,
          preferredModel,
          onModelTrying: (m, i) => markRunning('transcribe', m, i),
          execute: async (callModel) => {
            const text = await callModel([
              {
                inlineData: {
                  mimeType,
                  data: base64Audio,
                },
              },
              {
                text: `You are an English teacher listening to a Vietnamese Grade 4 student answering a speaking test question.
Question asked: "${question.question}"
Expected answer structure: "${question.structureHint}"
Typed draft (may be empty or inaccurate): "${typedAnswer.trim()}"

Listen carefully to the audio and transcribe EXACTLY what the student said in English (preserve small grammatical mistakes so we can coach them accurately; if silent/unintelligible, say "").
Return STRICT JSON only:
{
  "transcript": "exact English words spoken by student",
  "audioClarityNote": "short Vietnamese note about audio clarity & pronunciation impression (max 15 words)"
}`,
              },
            ]);
            return parseJsonResponse<{ transcript: string; audioClarityNote: string }>(
              text || '{}'
            );
          },
        });

        const finalTranscript = step1.data.transcript?.trim() || typedAnswer.trim();
        if (!finalTranscript) {
          throw new Error(
            'Không nghe rõ giọng nói trong file thu âm. Vui lòng thu âm lại hoặc nhập câu trả lời.'
          );
        }
        cache.transcript = finalTranscript;
        cache.audioClarityNote = step1.data.audioClarityNote || 'Đã nghe và gỡ băng từ bài thu.';
        cache.modelsUsed.transcribe = step1.modelUsed;
        markDone('transcribe', step1.modelUsed, cache.audioClarityNote);
      } else {
        const cleanTyped = typedAnswer.trim();
        if (!cleanTyped) {
          throw new Error('Chưa có file thu âm hoặc nội dung câu trả lời để AI chấm.');
        }
        const step1 = await callWithFallback({
          apiKey,
          preferredModel,
          onModelTrying: (m, i) => markRunning('transcribe', m, i),
          execute: async (callModel) => {
            const text = await callModel(
              `Normalize whitespace/punctuation of this Grade 4 English speaking answer without fixing the student's grammar mistakes.
Student text: "${cleanTyped}"
Return STRICT JSON only:
{
  "transcript": "normalized student text",
  "audioClarityNote": "Chấm từ nội dung văn bản đã nhập"
}`
            );
            return parseJsonResponse<{ transcript: string; audioClarityNote: string }>(
              text || '{}'
            );
          },
        });
        cache.transcript = step1.data.transcript?.trim() || cleanTyped;
        cache.audioClarityNote = step1.data.audioClarityNote || 'Chấm từ văn bản đã nhập.';
        cache.modelsUsed.transcribe = step1.modelUsed;
        markDone('transcribe', step1.modelUsed, cache.audioClarityNote);
      }
    } catch (err) {
      const rawError = extractRawErrorMessage(err);
      markStoppedFrom('transcribe', rawError);
      return { ok: false, cache, steps, error: rawError };
    }
  }

  // ---------------- STEP 2: RUBRIC GRADING ----------------
  if (!cache.gradeData) {
    try {
      const step2 = await callWithFallback({
        apiKey,
        preferredModel,
        onModelTrying: (m, i) => markRunning('grade', m, i),
        execute: async (callModel) => {
          const text = await callModel(
            `You are grading a Vietnamese Grade 4 English Speaking Test (Global Success HK1 - ${question.unit}: ${question.unitTitle}).
Question: "${question.question}"
Personal open-ended question?: ${question.isPersonal ? 'YES (accept any sensible personal answer fitting the structure)' : 'NO (must match the picture answer accurately)'}
Model Answer: "${question.modelAnswer}"
Structure Hint: "${question.structureHint}"
Accepted Keywords: ${JSON.stringify(question.acceptedKeywords)}
Student Answer Transcript: "${cache.transcript}"
Audio Impression: "${cache.audioClarityNote || 'Text input'}"

Be fair, encouraging, and appropriate for 9-10 year old primary school students (A1 starter level).
Return STRICT JSON only:
{
  "grade": "correct" | "incorrect",
  "score10": number from 0 to 10 (e.g. 8.5),
  "stars": 1 | 2 | 3,
  "criteria": {
    "content": integer 0-10,
    "grammar": integer 0-10,
    "pronunciation": integer 0-10
  },
  "shortFeedback": "1 concise Vietnamese sentence summarizing why it passed or needs work"
}`
          );
          return parseJsonResponse<NonNullable<PartialPipelineCache['gradeData']>>(text || '{}');
        },
      });

      const gd = step2.data;
      const clamp10 = (v: unknown, fallback = 7) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
      };
      const starsNum = Number(gd.stars);
      const safeStars: 1 | 2 | 3 = starsNum >= 3 ? 3 : starsNum <= 1 ? 1 : 2;

      cache.gradeData = {
        grade: gd.grade === 'correct' ? 'correct' : 'incorrect',
        score10: clamp10(gd.score10, gd.grade === 'correct' ? 9 : 5),
        stars: safeStars,
        criteria: {
          content: Math.round(clamp10(gd.criteria?.content, gd.grade === 'correct' ? 9 : 5)),
          grammar: Math.round(clamp10(gd.criteria?.grammar, gd.grade === 'correct' ? 8 : 5)),
          pronunciation: Math.round(
            clamp10(gd.criteria?.pronunciation, gd.grade === 'correct' ? 8 : 6)
          ),
        },
        shortFeedback:
          gd.shortFeedback ||
          (gd.grade === 'correct'
            ? 'Học sinh trả lời tốt, đúng nội dung và cấu trúc câu.'
            : 'Câu trả lời chưa khớp mẫu câu hoặc nội dung tranh.'),
      };
      cache.modelsUsed.grade = step2.modelUsed;
      markDone(
        'grade',
        step2.modelUsed,
        `${cache.gradeData.grade === 'correct' ? 'Đạt' : 'Chưa đạt'} · ${cache.gradeData.score10}/10`
      );
    } catch (err) {
      const rawError = extractRawErrorMessage(err);
      markStoppedFrom('grade', rawError);
      return { ok: false, cache, steps, error: rawError };
    }
  }

  // ---------------- STEP 3: PEDAGOGICAL FEEDBACK & PRONUNCIATION COACH ----------------
  if (!cache.coachData) {
    try {
      const step3 = await callWithFallback({
        apiKey,
        preferredModel,
        onModelTrying: (m, i) => markRunning('coach', m, i),
        execute: async (callModel) => {
          const text = await callModel(
            `You are a warm, friendly Grade 4 English coach for Vietnamese kids.
Question: "${question.question}"
Student said: "${cache.transcript}"
Model Answer: "${question.modelAnswer}"
Grade: ${cache.gradeData?.grade} (${cache.gradeData?.score10}/10)

Provide kid-friendly Vietnamese encouragement and simple pronunciation/speaking tips.
Return STRICT JSON only:
{
  "encouragement": "1-2 friendly Vietnamese sentences praising effort and guiding improvement",
  "pronunciationTips": ["up to 2 short practical tips in Vietnamese with easy phonetic hints, e.g. 'Từ thirty đọc rõ âm /θ/ và kéo nhẹ âm ơ: thơ-ti'"],
  "improvedSentence": "best natural Grade-4 English sentence for this student"
}`
          );
          return parseJsonResponse<NonNullable<PartialPipelineCache['coachData']>>(text || '{}');
        },
      });

      const cd = step3.data;
      cache.coachData = {
        encouragement:
          cd.encouragement || 'Con đã rất cố gắng! Hãy nghe lại câu mẫu và đọc to rõ ràng hơn nhé.',
        pronunciationTips: Array.isArray(cd.pronunciationTips)
          ? cd.pronunciationTips.filter((t) => typeof t === 'string' && t.trim()).slice(0, 3)
          : [],
        improvedSentence: cd.improvedSentence?.trim() || question.modelAnswer,
      };
      cache.modelsUsed.coach = step3.modelUsed;
      markDone('coach', step3.modelUsed, 'Đã tạo gợi ý phát âm');
    } catch (err) {
      const rawError = extractRawErrorMessage(err);
      markStoppedFrom('coach', rawError);
      return { ok: false, cache, steps, error: rawError };
    }
  }

  const evaluation: AiEvaluationResult = {
    transcript: cache.transcript!,
    grade: cache.gradeData!.grade,
    score10: cache.gradeData!.score10,
    stars: cache.gradeData!.stars,
    criteria: cache.gradeData!.criteria,
    shortFeedback: cache.gradeData!.shortFeedback,
    encouragement: cache.coachData!.encouragement,
    pronunciationTips: cache.coachData!.pronunciationTips,
    improvedSentence: cache.coachData!.improvedSentence,
    modelsUsed: { ...cache.modelsUsed },
  };

  return { ok: true, evaluation, cache, steps };
}

export async function generateSessionAiSummary(params: {
  apiKey: string;
  preferredModel: GeminiModelId;
  studentName: string;
  className: string;
  questions: SpeakingQuestion[];
  results: Record<number, QuestionResult>;
}): Promise<{ ok: true; summary: string; modelUsed: string } | { ok: false; error: string }> {
  const { apiKey, preferredModel, studentName, className, questions, results } = params;
  const correct = questions.filter((q) => results[q.id]?.grade === 'correct').length;
  const incorrectList = questions
    .filter((q) => results[q.id]?.grade === 'incorrect')
    .slice(0, 8)
    .map(
      (q) =>
        `- ${q.unit}: "${q.question}" | HS trả lời: "${results[q.id]?.studentAnswer || '(chưa trả lời)'}" | Mẫu: "${q.modelAnswer}"`
    )
    .join('\n');

  const unitMap = new Map<string, { ok: number; total: number }>();
  questions.forEach((q) => {
    const key = `${q.unit} (${q.unitTitle})`;
    const cur = unitMap.get(key) ?? { ok: 0, total: 0 };
    cur.total += 1;
    if (results[q.id]?.grade === 'correct') cur.ok += 1;
    unitMap.set(key, cur);
  });
  const unitSummary = Array.from(unitMap.entries())
    .map(([u, st]) => `${u}: ${st.ok}/${st.total}`)
    .join('; ');

  try {
    const res = await callWithFallback({
      apiKey,
      preferredModel,
      execute: async (callModel) => {
        const text = await callModel(
          `Bạn là giáo viên Tiếng Anh tiểu học tại Việt Nam (chương trình Global Success lớp 4 - Học kỳ 1).
Hãy viết một đoạn nhận xét tổng kết ngắn gọn (4–5 câu tiếng Việt ấm áp, tích cực, chuyên nghiệp để gửi cho phụ huynh và in vào phiếu điểm).
Thông tin bài thi:
- Học sinh: ${studentName || 'Học sinh lớp 4'} ${className ? `(Lớp ${className})` : ''}
- Kết quả: ${correct}/${questions.length} câu đạt (thang 10: ${((correct / Math.max(1, questions.length)) * 10).toFixed(1)}/10)
- Theo từng Unit: ${unitSummary}
- Một số câu cần ôn lại:
${incorrectList || 'Không có câu sai nổi bật.'}

Yêu cầu: Nêu rõ điểm mạnh (Unit nào tốt), điểm cần luyện thêm ở nhà (mẫu câu/Unit nào), và 1 lời động viên cho con. Không dùng markdown phức tạp, trả về văn bản thuần gọn đẹp.`
        );
        return (text || '').trim();
      },
    });
    return { ok: true, summary: res.data, modelUsed: res.modelUsed };
  } catch (err) {
    return { ok: false, error: extractRawErrorMessage(err) };
  }
}
