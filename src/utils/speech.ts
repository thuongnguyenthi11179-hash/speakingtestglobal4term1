import type { SpeakingQuestion } from '../data/questions';
export { playTimeUpChime } from './soundFx';

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesInitialized = false;

// Friendly AI Neural TTS Audio Cache (text -> blob ObjectURL)
const aiTtsCache = new Map<string, string>();
const aiTtsInflight = new Map<string, Promise<string | null>>();
let activeAiAudio: HTMLAudioElement | null = null;
let currentSpeakToken = 0;
let aiTtsCooldownUntil = 0;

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

/**
 * Picks the warmest, clearest female English teacher voice available in the browser
 * as an instant offline fallback when AI Neural TTS is unavailable.
 */
function pickFriendlyEnglishVoice(): SpeechSynthesisVoice | undefined {
  const voices = loadVoices();
  return (
    voices.find(
      (v) =>
        /en-(GB|US)/i.test(v.lang) &&
        /Google UK English Female|Google US English|Aria|Jenny|Libby|Sonia|Maisie|Emma|Samantha|Karen/i.test(
          v.name
        ) &&
        !/Male|David|Mark|George|Guy|Ryan/i.test(v.name)
    ) ||
    voices.find(
      (v) => v.lang.startsWith('en') && /Natural|Online|Google|Female/i.test(v.name)
    ) ||
    voices.find((v) => v.lang.startsWith('en-GB')) ||
    voices.find((v) => v.lang.startsWith('en-US')) ||
    voices.find((v) => v.lang.startsWith('en'))
  );
}

async function fetchFriendlyAiVoiceUrl(text: string): Promise<string | null> {
  const key = text.trim();
  if (!key) return null;

  const cached = aiTtsCache.get(key);
  if (cached) return cached;

  // If server TTS recently hit quota/rate-limit, fall back immediately without lag
  if (Date.now() < aiTtsCooldownUntil) return null;

  const inflight = aiTtsInflight.get(key);
  if (inflight) return inflight;

  const promise = (async (): Promise<string | null> => {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: key, voiceName: 'Aoede' }),
        signal: controller.signal,
      });
      window.clearTimeout(timeout);

      if (!res.ok) {
        if (res.status === 429 || res.status === 502 || res.status === 503) {
          aiTtsCooldownUntil = Date.now() + 45_000;
        }
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.startsWith('audio/')) return null;

      const blob = await res.blob();
      if (blob.size < 100) return null;

      const url = URL.createObjectURL(blob);
      aiTtsCache.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      aiTtsInflight.delete(key);
    }
  })();

  aiTtsInflight.set(key, promise);
  return promise;
}

/**
 * Quietly preloads the friendly AI teacher voice for an upcoming question so
 * playback feels instantaneous when switching slides.
 */
export function preloadFriendlyVoice(text: string): void {
  if (typeof window === 'undefined') return;
  const key = text.trim();
  if (!key || aiTtsCache.has(key) || aiTtsInflight.has(key)) return;
  void fetchFriendlyAiVoiceUrl(key);
}

function speakWithBrowserSynthesis(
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
  const preferredVoice = pickFriendlyEnglishVoice();
  utterance.lang = preferredVoice?.lang || 'en-GB';
  utterance.rate = options?.rate ?? 0.9;
  // Slightly warmer, friendlier pitch for primary students
  utterance.pitch = 1.08;

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  utterance.onstart = () => options?.onStart?.();
  utterance.onend = () => options?.onEnd?.();
  utterance.onerror = () => options?.onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  currentSpeakToken += 1;
  if (activeAiAudio) {
    activeAiAudio.pause();
    activeAiAudio.currentTime = 0;
    activeAiAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Speaks English text using warm, studio-quality Gemini Neural TTS ("Aoede" female teacher voice)
 * via /api/tts with local caching, seamlessly falling back to the friendliest browser voice
 * if offline or unavailable.
 */
export function speakEnglish(
  text: string,
  options?: { rate?: number; onStart?: () => void; onEnd?: () => void }
): void {
  if (typeof window === 'undefined') {
    options?.onEnd?.();
    return;
  }

  stopSpeaking();
  const myToken = currentSpeakToken;
  const playbackRate = options?.rate ?? 0.9;
  const cleanText = text.trim();
  if (!cleanText) {
    options?.onEnd?.();
    return;
  }

  const playWavUrl = (url: string) => {
    if (myToken !== currentSpeakToken) return;
    const audio = new Audio(url);
    // Keep Gemini's natural pace near 1.0 when user picks 0.9 ("Chuẩn"), slower at 0.75, faster at 1.0
    audio.playbackRate = playbackRate <= 0.8 ? 0.84 : playbackRate >= 0.98 ? 1.06 : 0.96;
    activeAiAudio = audio;
    audio.onplay = () => {
      if (myToken === currentSpeakToken) options?.onStart?.();
    };
    audio.onended = () => {
      if (activeAiAudio === audio) activeAiAudio = null;
      if (myToken === currentSpeakToken) options?.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAiAudio === audio) activeAiAudio = null;
      if (myToken === currentSpeakToken) {
        speakWithBrowserSynthesis(cleanText, options);
      }
    };
    audio.play().catch(() => {
      if (myToken === currentSpeakToken) {
        speakWithBrowserSynthesis(cleanText, options);
      }
    });
  };

  // Instant play if cached
  const cachedUrl = aiTtsCache.get(cleanText);
  if (cachedUrl) {
    playWavUrl(cachedUrl);
    return;
  }

  // Indicate active speaking state while fetching friendly AI voice
  options?.onStart?.();
  void fetchFriendlyAiVoiceUrl(cleanText).then((url) => {
    if (myToken !== currentSpeakToken) return;
    if (url) {
      playWavUrl(url);
    } else {
      speakWithBrowserSynthesis(cleanText, options);
    }
  });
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
