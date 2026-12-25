import type { SpeakingQuestion } from '../data/questions';
export { playTimeUpChime } from './soundFx';

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesInitialized = false;

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

export function initSpeechVoices(): void {
  if (voicesInitialized || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  voicesInitialized = true;
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    loadVoices();
  });
}

function pickEnglishVoice(): SpeechSynthesisVoice | undefined {
  const voices = loadVoices();
  return (
    voices.find((v) => v.lang === 'en-US' && /Google|Samantha|Aria|Jenny|Natural/i.test(v.name)) ||
    voices.find((v) => v.lang === 'en-GB' && /Google|Natural/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en-US')) ||
    voices.find((v) => v.lang.startsWith('en'))
  );
}

export function speakEnglish(
  text: string,
  options?: { rate?: number; onStart?: () => void; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options?.onEnd?.();
    return;
  }

  initSpeechVoices();
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = options?.rate ?? 0.9;
  utterance.pitch = 1.04;

  const preferredVoice = pickEnglishVoice();
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  utterance.onstart = () => options?.onStart?.();
  utterance.onend = () => options?.onEnd?.();
  utterance.onerror = () => options?.onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9:\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluateStudentAnswer(
  question: SpeakingQuestion,
  rawAnswer: string
): { isCorrect: boolean; feedback: string; stars: number } {
  const normalized = normalizeText(rawAnswer);
  if (!normalized) {
    return {
      isCorrect: false,
      stars: 0,
      feedback: 'Vui lòng nhập câu trả lời của học sinh trước khi chấm.',
    };
  }

  const normalizedModel = normalizeText(question.modelAnswer);
  if (normalized === normalizedModel) {
    return {
      isCorrect: true,
      stars: 3,
      feedback: 'Chính xác! Học sinh trả lời đúng mẫu câu.',
    };
  }

  // Check negative/positive contradiction for Can he/she...? picture questions
  if (!question.isPersonal && question.question.toLowerCase().startsWith('can ')) {
    const expectsYes = question.modelAnswer.toLowerCase().startsWith('yes');
    const hasYes = /\byes\b/.test(normalized);
    const hasNo = /\bno\b|\bcant\b|\bcannot\b/.test(normalized);
    if (expectsYes && hasYes && !hasNo) {
      return { isCorrect: true, stars: 3, feedback: 'Chính xác! Đúng với hình ảnh.' };
    }
    if (!expectsYes && hasNo && !hasYes) {
      return { isCorrect: true, stars: 3, feedback: 'Chính xác! Đúng với hình ảnh.' };
    }
    return {
      isCorrect: false,
      stars: 1,
      feedback: `Chưa đúng. Đáp án mẫu: "${question.modelAnswer}"`,
    };
  }

  const matchedKeyword = question.acceptedKeywords.some((kw) => {
    const cleanKw = normalizeText(kw);
    return cleanKw.length > 0 && normalized.includes(cleanKw);
  });

  if (matchedKeyword) {
    const wordCount = normalized.split(' ').length;
    return {
      isCorrect: true,
      stars: wordCount >= 3 ? 3 : 2,
      feedback: question.isPersonal
        ? 'Đạt yêu cầu! Câu trả lời phù hợp với cấu trúc bài nói.'
        : 'Chính xác! Học sinh nêu đúng thông tin trong tranh.',
    };
  }

  return {
    isCorrect: false,
    stars: 1,
    feedback: `Chưa khớp đáp án gợi ý ("${question.modelAnswer}"). Giáo viên có thể tự chấm Đạt hoặc dùng Chấm điểm AI.`,
  };
}

export function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
