import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Maximize2,
  Minimize2,
  Play,
  Square,
  Volume2,
  Mic,
  BookOpen,
  Check,
  X,
  RotateCcw,
  Pause,
  ListChecks,
  Flag,
  Send,
  Sparkles,
  Flame,
  Star,
  Loader2,
} from 'lucide-react';
import type { SpeakingQuestion } from '../data/questions';
import type {
  GeminiModelId,
  GradeStatus,
  PipelineStepState,
  QuestionResult,
  SessionStyle,
} from '../types';
import {
  evaluateStudentAnswer,
  formatDuration,
  preloadFriendlyVoice,
  speakEnglish,
  stopSpeaking,
} from '../utils/speech';
import {
  playClickSfx,
  playCorrectSfx,
  playIncorrectSfx,
  playTickSfx,
  playTimeUpChime,
} from '../utils/soundFx';
import {
  createInitialPipelineSteps,
  runSpeakingEvaluationPipeline,
} from '../services/geminiService';
import { QuestionDrawer } from './QuestionDrawer';
import { ApiSettingsButton } from './ApiSettingsButton';
import { AiPipelinePanel } from './AiPipelinePanel';

interface SpeakingStageProps {
  studentName: string;
  className: string;
  questions: SpeakingQuestion[];
  currentIndex: number;
  results: Record<number, QuestionResult>;
  totalSeconds: number;
  autoSpeak: boolean;
  sessionStyle: SessionStyle;
  timeLimitSec: number;
  speechRate: number;
  apiKey: string;
  serverKeyReady: boolean;
  selectedModel: GeminiModelId;
  sfxEnabled: boolean;
  onChangeIndex: (newIndex: number) => void;
  onUpdateResult: (questionId: number, patch: Partial<QuestionResult>) => void;
  onGoHome: () => void;
  onFinishTest: () => void;
  onOpenSettings: () => void;
  onToggleSfx: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const SpeakingStage: React.FC<SpeakingStageProps> = ({
  studentName,
  className,
  questions,
  currentIndex,
  results,
  totalSeconds,
  autoSpeak,
  sessionStyle,
  timeLimitSec,
  speechRate,
  apiKey,
  serverKeyReady,
  selectedModel,
  sfxEnabled,
  onChangeIndex,
  onUpdateResult,
  onGoHome,
  onFinishTest,
  onOpenSettings,
  onToggleSfx,
}) => {
  const question = questions[currentIndex];
  const currentResult = results[question.id];
  const isUnlimitedTimer = sessionStyle === 'practice' && timeLimitSec === 0;
  const effectiveLimitMs = (sessionStyle === 'exam' ? 10 : Math.max(1, timeLimitSec)) * 1000;

  // Countdown timer state (ms for smooth bar)
  const [remainingMs, setRemainingMs] = useState<number>(effectiveLimitMs);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const chimePlayedRef = useRef<boolean>(false);
  const lastTickSecRef = useRef<number>(-1);

  // UI overlays
  const [showModelAnswer, setShowModelAnswer] = useState<boolean>(false);
  const [showFeedbackBar, setShowFeedbackBar] = useState<boolean>(false);
  const [showAiPanel, setShowAiPanel] = useState<boolean>(false);
  const [aiRunning, setAiRunning] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [draftAnswer, setDraftAnswer] = useState<string>(currentResult?.studentAnswer ?? '');
  const [micError, setMicError] = useState<string | null>(null);
  const [streak, setStreak] = useState<number>(0);

  // Audio playback & recording states
  const [speakingType, setSpeakingType] = useState<'none' | 'question' | 'answer'>('none');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isPlayingRecording, setIsPlayingRecording] = useState<boolean>(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef<number>(0);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sfxEnabledRef = useRef<boolean>(sfxEnabled);
  sfxEnabledRef.current = sfxEnabled;

  // Compute score, graded counts, and total stars
  const scoreCount = questions.filter((q) => results[q.id]?.grade === 'correct').length;
  const gradedCount = questions.filter(
    (q) => results[q.id]?.grade === 'correct' || results[q.id]?.grade === 'incorrect'
  ).length;
  const totalStars = questions.reduce((sum, q) => sum + (results[q.id]?.stars ?? 0), 0);

  // Cleanup active recording/playback helper
  const stopAllMedia = () => {
    stopSpeaking();
    setSpeakingType('none');

    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      setIsPlayingRecording(false);
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  };

  // Sync draft answer, reset countdown timer, and optionally auto-speak when question changes
  useEffect(() => {
    stopAllMedia();
    setRemainingMs(effectiveLimitMs);
    setTimerPaused(false);
    chimePlayedRef.current = false;
    lastTickSecRef.current = -1;
    setShowModelAnswer(false);
    setShowFeedbackBar(false);
    setShowAiPanel(Boolean(results[question.id]?.pipelineSteps?.length));
    setMicError(null);
    setDraftAnswer(results[question.id]?.studentAnswer ?? '');

    if (autoSpeak) {
      const timer = window.setTimeout(() => {
        speakEnglish(question.speakQuestion, {
          rate: speechRate,
          onStart: () => setSpeakingType('question'),
          onEnd: () => setSpeakingType('none'),
        });
      }, 220);

      // Quietly preload next question's friendly AI teacher voice for instant playback
      const nextQuestion = questions[currentIndex + 1];
      if (nextQuestion) {
        preloadFriendlyVoice(nextQuestion.speakQuestion);
      }

      return () => {
        window.clearTimeout(timer);
        stopSpeaking();
      };
    }

    return () => {
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, []);

  // Stable countdown tick (FIXED: no remainingMs in dependency array!)
  useEffect(() => {
    if (isUnlimitedTimer || timerPaused) return;

    const interval = window.setInterval(() => {
      setRemainingMs((prev) => {
        if (prev <= 0) return 0;
        const next = Math.max(0, prev - 100);
        const secLeft = Math.ceil(next / 1000);
        if (secLeft > 0 && secLeft <= 3 && secLeft !== lastTickSecRef.current) {
          lastTickSecRef.current = secLeft;
          playTickSfx(sfxEnabledRef.current);
        }
        if (next === 0 && !chimePlayedRef.current) {
          chimePlayedRef.current = true;
          playTimeUpChime(sfxEnabledRef.current);
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [isUnlimitedTimer, timerPaused, question.id]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard navigation when not focused in text input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || drawerOpen) return;

      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        onChangeIndex(currentIndex - 1);
      } else if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        e.preventDefault();
        onChangeIndex(currentIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, questions.length, drawerOpen, onChangeIndex]);

  // Handlers
  const handleReplayQuestion = () => {
    speakEnglish(question.speakQuestion, {
      rate: speechRate,
      onStart: () => setSpeakingType('question'),
      onEnd: () => setSpeakingType('none'),
    });
  };

  const handleListenAnswer = () => {
    speakEnglish(question.modelAnswer, {
      rate: speechRate,
      onStart: () => setSpeakingType('answer'),
      onEnd: () => setSpeakingType('none'),
    });
  };

  const handleToggleRecording = async () => {
    setMicError(null);

    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    stopSpeaking();
    setSpeakingType('none');
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      setIsPlayingRecording(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      recordStartTimeRef.current = Date.now();

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const targetQuestionId = question.id;
      const previousAudioUrl = results[targetQuestionId]?.audioUrl;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        // Revoke old ObjectURL to prevent memory leaks
        if (previousAudioUrl) {
          URL.revokeObjectURL(previousAudioUrl);
        }
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartTimeRef.current) / 1000));
        onUpdateResult(targetQuestionId, {
          audioUrl: url,
          audioBlob: blob,
          audioDurationSec: durationSec,
          // Invalidate old AI pipeline cache when student records a brand-new answer
          pipelineCache: undefined,
          pipelineSteps: undefined,
          pipelineError: undefined,
        });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
      };

      recorder.start();
      setIsRecording(true);

      // Optional live browser SpeechRecognition to assist filling student spoken text
      const SpeechRecCtor =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
          .webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.lang = 'en-US';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (event) => {
            let transcript = '';
            for (let i = 0; i < event.results.length; i += 1) {
              transcript += event.results[i][0].transcript;
            }
            const cleaned = transcript.trim();
            if (cleaned) {
              setDraftAnswer(cleaned);
              onUpdateResult(targetQuestionId, { studentAnswer: cleaned });
            }
          };
          rec.onerror = () => {};
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // SpeechRecognition unavailable; audio recording still works cleanly
        }
      }
    } catch {
      setMicError('Không thể truy cập micro. Hãy cấp quyền Micro cho trình duyệt để thu âm.');
      setIsRecording(false);
    }
  };

  const handlePlayRecording = () => {
    const audioUrl = currentResult?.audioUrl;
    if (!audioUrl) return;

    if (isPlayingRecording && playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      setIsPlayingRecording(false);
      return;
    }

    stopSpeaking();
    setSpeakingType('none');
    const audio = new Audio(audioUrl);
    playbackAudioRef.current = audio;
    setIsPlayingRecording(true);
    audio.onended = () => setIsPlayingRecording(false);
    audio.onerror = () => setIsPlayingRecording(false);
    audio.play().catch(() => setIsPlayingRecording(false));
  };

  const applyGradeFeedbackSfx = (isCorrect: boolean) => {
    if (isCorrect) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      playCorrectSfx(sfxEnabled, nextStreak);
    } else {
      setStreak(0);
      playIncorrectSfx(sfxEnabled);
    }
  };

  const handleSubmitStudentAnswer = () => {
    const trimmed = draftAnswer.trim();
    if (!trimmed) {
      setShowFeedbackBar(true);
      setShowAiPanel(false);
      setShowModelAnswer(false);
      inputRef.current?.focus();
      return;
    }

    const evaluation = evaluateStudentAnswer(question, trimmed);
    onUpdateResult(question.id, {
      studentAnswer: trimmed,
      grade: evaluation.isCorrect ? 'correct' : 'incorrect',
      stars: evaluation.stars,
      feedback: evaluation.feedback,
    });
    applyGradeFeedbackSfx(evaluation.isCorrect);
    setShowFeedbackBar(true);
    setShowAiPanel(false);
    setShowModelAnswer(false);
  };

  const handleRunAiEvaluation = async (preservePreviousSteps = false) => {
    if (!apiKey.trim() && !serverKeyReady) {
      onOpenSettings();
      return;
    }
    if (aiRunning) return;

    const audioBlob = currentResult?.audioBlob;
    const typed = draftAnswer.trim();

    if (!audioBlob && !typed) {
      setMicError('Hãy nhấn "Thu âm" giọng nói học sinh hoặc nhập câu trả lời trước khi chấm AI.');
      inputRef.current?.focus();
      return;
    }

    setMicError(null);
    setShowModelAnswer(false);
    setShowFeedbackBar(false);
    setShowAiPanel(true);
    setAiRunning(true);
    setTimerPaused(true);

    const targetQuestionId = question.id;
    const initialSteps: PipelineStepState[] =
      preservePreviousSteps && currentResult?.pipelineSteps?.length
        ? currentResult.pipelineSteps
        : createInitialPipelineSteps();

    onUpdateResult(targetQuestionId, {
      pipelineSteps: initialSteps,
      pipelineError: undefined,
    });

    const outcome = await runSpeakingEvaluationPipeline({
      apiKey,
      preferredModel: selectedModel,
      question,
      audioBlob,
      typedAnswer: typed,
      existingCache: preservePreviousSteps ? currentResult?.pipelineCache : undefined,
      onStepsUpdate: (steps) => {
        onUpdateResult(targetQuestionId, { pipelineSteps: steps });
      },
    });

    setAiRunning(false);

    if (outcome.ok && outcome.evaluation) {
      const ev = outcome.evaluation;
      setDraftAnswer(ev.transcript);
      onUpdateResult(targetQuestionId, {
        studentAnswer: ev.transcript,
        grade: ev.grade,
        stars: ev.stars,
        feedback: ev.shortFeedback,
        aiEval: ev,
        pipelineSteps: outcome.steps,
        pipelineCache: outcome.cache,
        pipelineError: undefined,
      });
      applyGradeFeedbackSfx(ev.grade === 'correct');
    } else {
      onUpdateResult(targetQuestionId, {
        pipelineSteps: outcome.steps,
        pipelineCache: outcome.cache,
        pipelineError: outcome.error,
      });
    }
  };

  const handleManualGrade = (grade: GradeStatus) => {
    onUpdateResult(question.id, {
      studentAnswer: draftAnswer.trim(),
      grade,
      stars: grade === 'correct' ? 3 : 1,
      feedback:
        grade === 'correct'
          ? 'Giáo viên đã chấm: Đạt (+1 điểm).'
          : 'Giáo viên đã chấm: Chưa đạt (0 điểm).',
    });
    applyGradeFeedbackSfx(grade === 'correct');
    setShowFeedbackBar(true);
  };

  const handleResetTimer = () => {
    playClickSfx(sfxEnabled);
    setRemainingMs(effectiveLimitMs);
    setTimerPaused(false);
    chimePlayedRef.current = false;
    lastTickSecRef.current = -1;
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleConfirmGoHome = () => {
    if (gradedCount > 0) {
      const ok = window.confirm(
        'Bài kiểm tra đang diễn ra và chưa kết thúc. Bạn có chắc muốn quay về Trang chủ không?'
      );
      if (!ok) return;
    }
    stopAllMedia();
    onGoHome();
  };

  const secondsDisplay = Math.ceil(remainingMs / 1000);
  const progressPercent = isUnlimitedTimer ? 100 : (remainingMs / effectiveLimitMs) * 100;
  const isTimeUp = !isUnlimitedTimer && remainingMs === 0;
  const isDanger = !isUnlimitedTimer && remainingMs <= 2500;
  const isWarning = !isUnlimitedTimer && remainingMs > 2500 && remainingMs <= 4500;

  const progressColor = isUnlimitedTimer
    ? 'bg-emerald-500'
    : isDanger
      ? 'bg-rose-500'
      : isWarning
        ? 'bg-amber-500'
        : 'bg-sky-500';

  const grade = currentResult?.grade ?? 'ungraded';

  return (
    <div className="relative w-full min-h-screen lg:h-screen flex flex-col justify-between px-3 sm:px-5 lg:px-6 pt-2.5 pb-3 lg:overflow-hidden select-none">
      {/* TOP BAR */}
      <header className="relative z-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 shrink-0">
        {/* Top-Left Golden Question Number Badge */}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          title="Mở danh sách câu hỏi"
          className="w-13 h-13 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-[#FFE66D] via-[#FACC15] to-[#EAB308] border-4 border-[#FEF08A] shadow-lg flex flex-col items-center justify-center text-[#1E3A8A] hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <span className="font-display font-extrabold text-xl sm:text-2xl leading-none tabular-nums">
            {currentIndex + 1}
          </span>
          <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-tight opacity-80">
            Câu
          </span>
        </button>

        {/* Top-Center Royal Blue Score, Stars, Streak & Timer Bar */}
        <div className="order-3 lg:order-2 w-full lg:w-auto bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] border-2 border-[#93C5FD]/60 rounded-full px-3.5 sm:px-5 py-1.5 sm:py-2 shadow-lg text-white flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-5 gap-y-1 text-xs sm:text-sm font-bold">
          {studentName && (
            <span className="text-sky-100 font-semibold hidden xl:inline truncate max-w-[140px]">
              {studentName}
              {className ? ` (${className})` : ''}
            </span>
          )}
          <span className="tabular-nums whitespace-nowrap">
            Điểm: <span className="text-amber-300">{scoreCount}</span>/{questions.length}
          </span>
          <span className="tabular-nums whitespace-nowrap inline-flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
            <span className="text-amber-200">{totalStars}</span>
          </span>
          {streak >= 2 && (
            <span className="tabular-nums whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-xs">
              <Flame className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              Chuỗi {streak}
            </span>
          )}
          <span className="tabular-nums whitespace-nowrap">
            Tổng: <span className="text-sky-100">{formatDuration(totalSeconds)}</span>
          </span>
          <span className="tabular-nums whitespace-nowrap hidden sm:inline">
            Đã chấm: <span className="text-emerald-300">{gradedCount}</span>/{questions.length}
          </span>
        </div>

        {/* Top-Right: Always-visible Settings (API Key) + Home Button */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ApiSettingsButton
            hasApiKey={Boolean(apiKey.trim()) || serverKeyReady}
            selectedModel={selectedModel}
            sfxEnabled={sfxEnabled}
            compact
            onOpenSettings={onOpenSettings}
            onToggleSfx={onToggleSfx}
          />
          <button
            type="button"
            onClick={handleConfirmGoHome}
            title="Về trang chủ"
            aria-label="Về trang chủ"
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-[#38BDF8] to-[#1D6CE0] border-[3px] border-white/80 text-white shadow-lg flex items-center justify-center hover:brightness-105 active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Home className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* MIDDLE ZONE: Central PPT Question Board framed between Teacher (left) and Student (right) */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center my-2">
        <div className="w-full lg:w-[58%] xl:w-[56%] max-w-[800px] flex-1 min-h-[300px] lg:min-h-0 flex flex-col bg-white border-[5px] border-[#7DD3FC] rounded-[28px] shadow-2xl overflow-hidden">
          {/* Board Interior Header */}
          <div className="px-4 sm:px-5 pt-2 pb-1.5 flex items-center justify-between gap-2 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#1E40AF] min-w-0 flex-wrap">
              <span className="whitespace-nowrap">{question.unit}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums whitespace-nowrap text-slate-600 font-semibold">
                {currentIndex + 1}/{questions.length}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  sessionStyle === 'exam'
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {sessionStyle === 'exam' ? 'Thi thật' : 'Luyện tập'}
              </span>
              {grade === 'correct' && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold whitespace-nowrap">
                  <Check className="w-4 h-4" /> Đạt
                </span>
              )}
              {grade === 'incorrect' && (
                <span className="inline-flex items-center gap-1 text-rose-600 font-bold whitespace-nowrap">
                  <X className="w-4 h-4" /> Chưa đạt
                </span>
              )}
              {isRecording && (
                <span className="inline-flex items-center gap-1.5 text-rose-600 font-bold whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-rec-dot" />
                  Đang thu âm...
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isUnlimitedTimer && (
                <>
                  <button
                    type="button"
                    onClick={() => setTimerPaused((p) => !p)}
                    title={timerPaused ? 'Tiếp tục đếm ngược' : 'Tạm dừng đồng hồ'}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {timerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{timerPaused ? 'Chạy' : 'Dừng'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    title={`Đặt lại ${effectiveLimitMs / 1000} giây`}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{effectiveLimitMs / 1000}s</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                title="Danh sách câu hỏi"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Danh sách câu hỏi"
              >
                <ListChecks className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Toàn màn hình"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* PPT Slide Visual Display + Contextual Overlays */}
          <div className="relative flex-1 min-h-[220px] lg:min-h-0 w-full bg-white flex items-center justify-center px-2 py-1 sm:px-4 sm:py-2 overflow-hidden">
            <img
              src={question.slideImage}
              alt={`Tranh câu ${currentIndex + 1}: ${question.question}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-xl"
            />

            {/* Mic / Validation Banner */}
            {micError && (
              <div className="absolute top-3 inset-x-4 z-30 bg-rose-50 border border-rose-300 text-rose-800 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 shadow-sm">
                <span>{micError}</span>
                <button
                  type="button"
                  onClick={() => setMicError(null)}
                  className="text-rose-600 hover:text-rose-900 cursor-pointer"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 3-Step AI Pipeline Progress & Coaching Overlay */}
            {showAiPanel && currentResult?.pipelineSteps && (
              <AiPipelinePanel
                steps={currentResult.pipelineSteps}
                evaluation={currentResult.aiEval}
                error={currentResult.pipelineError}
                isRunning={aiRunning}
                onRetryFailedStep={() => handleRunAiEvaluation(true)}
                onOpenSettings={onOpenSettings}
                onSpeakImproved={(text) =>
                  speakEnglish(text, {
                    rate: speechRate,
                    onStart: () => setSpeakingType('answer'),
                    onEnd: () => setSpeakingType('none'),
                  })
                }
                onClose={() => setShowAiPanel(false)}
              />
            )}

            {/* Model Answer Panel (Practice mode only) */}
            {showModelAnswer && sessionStyle === 'practice' && !showAiPanel && (
              <div className="absolute inset-x-3 bottom-2 z-20 bg-sky-50/97 backdrop-blur-sm border-2 border-sky-300 rounded-2xl px-4 py-3 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-sky-700">Câu trả lời mẫu</div>
                  <div className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug">
                    {question.modelAnswer}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>{question.modelAnswerVi}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-sky-800 font-medium">
                      Cấu trúc: {question.structureHint}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleListenAnswer}
                    className="h-9 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="w-4 h-4" />
                    Nghe mẫu
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowModelAnswer(false)}
                    className="w-8 h-8 rounded-full bg-white border border-sky-200 hover:bg-sky-100 text-slate-600 flex items-center justify-center cursor-pointer"
                    aria-label="Đóng câu trả lời mẫu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Quick Teacher Grading Strip */}
            {showFeedbackBar && !showModelAnswer && !showAiPanel && (
              <div className="absolute inset-x-3 bottom-2 z-20 bg-white/97 backdrop-blur-sm border-2 border-amber-300 rounded-2xl px-4 py-2.5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 text-xs sm:text-sm">
                  <div className="font-bold text-slate-900">
                    {currentResult?.studentAnswer ? (
                      <>
                        Câu trả lời học sinh:{' '}
                        <span className="text-blue-700">“{currentResult.studentAnswer}”</span>
                      </>
                    ) : (
                      'Chấm điểm trực tiếp câu nói của học sinh'
                    )}
                  </div>
                  <div
                    className={`text-xs mt-0.5 font-medium ${
                      grade === 'correct'
                        ? 'text-emerald-700'
                        : grade === 'incorrect'
                          ? 'text-rose-600'
                          : 'text-slate-600'
                    }`}
                  >
                    {currentResult?.feedback ||
                      `Gợi ý đáp án: "${question.modelAnswer}" — Nhập lời học sinh hoặc chọn Đạt / Chưa đạt.`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleManualGrade('correct')}
                    className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      grade === 'correct'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Đạt (+1đ)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualGrade('incorrect')}
                    className={`h-8 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      grade === 'incorrect'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    Chưa đạt
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFeedbackBar(false)}
                    className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                    aria-label="Đóng thanh chấm điểm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Countdown Bar at bottom of white board */}
          <div className="px-4 sm:px-6 pb-2.5 pt-1.5 flex items-center gap-3 shrink-0 bg-white">
            <div
              className="flex-1 h-3 rounded-full bg-sky-100 overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={effectiveLimitMs / 1000}
              aria-valuenow={isUnlimitedTimer ? effectiveLimitMs / 1000 : secondsDisplay}
              aria-label="Thời gian còn lại cho câu hỏi"
            >
              <div
                className={`h-full rounded-full transition-colors duration-200 ${progressColor}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div
              className={`font-display font-extrabold text-sm sm:text-base tabular-nums whitespace-nowrap min-w-[54px] text-right ${
                isUnlimitedTimer
                  ? 'text-emerald-700'
                  : isTimeUp
                    ? 'text-rose-600'
                    : isDanger
                      ? 'text-rose-600'
                      : isWarning
                        ? 'text-amber-600'
                        : 'text-[#1E3A8A]'
              }`}
            >
              {isUnlimitedTimer ? 'Tự do' : isTimeUp ? '0s · Hết giờ' : `${secondsDisplay}s`}
            </div>
          </div>
        </div>

        {/* QUESTION BANNER ROW (Extra large, crystal-clear font for Grade 4 classroom) */}
        <div className="w-full lg:w-[68%] xl:w-[65%] max-w-[920px] mt-2 flex items-center justify-center gap-3 sm:gap-5 shrink-0">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => onChangeIndex(currentIndex - 1)}
            aria-label="Câu trước"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] border-[3px] border-white text-white shadow-lg flex items-center justify-center hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronLeft className="w-7 h-7 stroke-[2.8]" />
          </button>

          <button
            type="button"
            onClick={handleReplayQuestion}
            title="Nhấn để nghe lại câu hỏi"
            className="flex-1 max-w-[740px] min-h-[64px] sm:min-h-[76px] px-5 sm:px-8 py-2.5 sm:py-3 rounded-full bg-[#FFF7DC] border-[3px] border-[#EED278] shadow-md flex flex-col items-center justify-center hover:bg-[#FEF3C7] active:scale-[0.99] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <span className="font-display font-extrabold text-2xl sm:text-3xl lg:text-[34px] text-[#1E3A8A] leading-snug tracking-tight text-center text-balance">
              {question.question}
            </span>
            {question.isPersonal && (
              <span className="text-xs sm:text-sm font-semibold text-amber-800/85 mt-0.5">
                Học sinh trả lời theo thông tin của bản thân
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={currentIndex === questions.length - 1}
            onClick={() => onChangeIndex(currentIndex + 1)}
            aria-label="Câu tiếp theo"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] border-[3px] border-white text-white shadow-lg flex items-center justify-center hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronRight className="w-7 h-7 stroke-[2.8]" />
          </button>
        </div>
      </main>

      {/* BOTTOM CONTROL DOCK */}
      <footer className="relative z-20 w-full max-w-[1380px] mx-auto shrink-0 mt-1">
        <div className="bg-[#FFF9E6]/96 backdrop-blur-sm border-[3px] border-[#F3D87F] rounded-2xl xl:rounded-full px-2.5 sm:px-3.5 py-2 shadow-xl flex flex-wrap xl:flex-nowrap items-center justify-center gap-1.5 sm:gap-2">
          {/* 1. Nghe lại */}
          <button
            type="button"
            onClick={handleReplayQuestion}
            className={`h-9 sm:h-10 px-3 rounded-full text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              speakingType === 'question'
                ? 'bg-[#1E40AF] ring-2 ring-sky-300'
                : 'bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:brightness-110'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Nghe lại
          </button>

          {/* 2. Nghe đáp án (hidden in Exam mode) */}
          {sessionStyle === 'practice' && (
            <button
              type="button"
              onClick={handleListenAnswer}
              className={`h-9 sm:h-10 px-3 rounded-full text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                speakingType === 'answer'
                  ? 'bg-[#166534] ring-2 ring-emerald-300'
                  : 'bg-gradient-to-b from-[#16A34A] to-[#15803D] hover:brightness-110'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              Nghe đáp án
            </button>
          )}

          {/* 3. Thu âm */}
          <button
            type="button"
            onClick={handleToggleRecording}
            className={`h-9 sm:h-10 px-3 rounded-full text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isRecording
                ? 'bg-[#9F1239] ring-2 ring-rose-300'
                : 'bg-gradient-to-b from-[#E11D48] to-[#BE123C] hover:brightness-110'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                Dừng thu
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                Thu âm
              </>
            )}
          </button>

          {/* 4. Bài thu */}
          <button
            type="button"
            disabled={!currentResult?.audioUrl}
            onClick={handlePlayRecording}
            className={`h-9 sm:h-10 px-3 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0 ${
              !currentResult?.audioUrl
                ? 'bg-[#C4B5FD]/75 text-white/90 cursor-not-allowed'
                : isPlayingRecording
                  ? 'bg-[#4F46E5] text-white ring-2 ring-indigo-300 cursor-pointer'
                  : 'bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white hover:brightness-110 active:scale-[0.98] cursor-pointer'
            }`}
          >
            {isPlayingRecording ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            Bài thu
            {currentResult?.audioDurationSec ? ` (${currentResult.audioDurationSec}s)` : ''}
          </button>

          {/* 5. Input */}
          <div className="relative flex-1 min-w-[155px] max-w-[235px]">
            <input
              ref={inputRef}
              type="text"
              value={draftAnswer}
              onChange={(e) => {
                setDraftAnswer(e.target.value);
                onUpdateResult(question.id, { studentAnswer: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmitStudentAnswer();
                }
              }}
              placeholder="Nhập lời học sinh..."
              aria-label="Nhập câu trả lời của học sinh"
              className="w-full h-9 sm:h-10 px-3.5 rounded-full bg-gradient-to-b from-[#F59E0B] to-[#D97706] focus:from-white focus:to-white text-white focus:text-slate-900 placeholder:text-amber-50/95 focus:placeholder:text-slate-400 border-2 border-[#D97706] text-xs sm:text-[13px] font-bold shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-400 transition-colors"
            />
          </div>

          {/* 6. Chấm nhanh / Nhập câu trả lời */}
          <button
            type="button"
            onClick={handleSubmitStudentAnswer}
            className="h-9 sm:h-10 px-3 rounded-full bg-gradient-to-b from-[#0D9488] to-[#0F766E] hover:brightness-110 text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Chấm nhanh
          </button>

          {/* 7. Chấm AI 3 bước */}
          <button
            type="button"
            disabled={aiRunning}
            onClick={() => handleRunAiEvaluation(false)}
            className={`h-9 sm:h-10 px-3.5 rounded-full text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-75 ${
              showAiPanel
                ? 'bg-[#3730A3] ring-2 ring-indigo-300'
                : 'bg-gradient-to-b from-[#6366F1] to-[#4338CA] hover:brightness-110'
            }`}
          >
            {aiRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            )}
            Chấm AI
          </button>

          {/* 8. Câu trả lời mẫu (Practice mode only) */}
          {sessionStyle === 'practice' && (
            <button
              type="button"
              onClick={() => {
                setShowModelAnswer((prev) => !prev);
                setShowFeedbackBar(false);
                setShowAiPanel(false);
              }}
              className={`h-9 sm:h-10 px-3 rounded-full text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                showModelAnswer
                  ? 'bg-[#0369A1] ring-2 ring-sky-300'
                  : 'bg-gradient-to-b from-[#0284C7] to-[#0369A1] hover:brightness-110'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Câu mẫu
            </button>
          )}

          {/* 9. Kết thúc */}
          <button
            type="button"
            onClick={() => {
              stopAllMedia();
              onFinishTest();
            }}
            className="h-9 sm:h-10 px-3.5 rounded-full bg-gradient-to-b from-[#7C3AED] to-[#6D28D9] hover:brightness-110 text-white text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flag className="w-3.5 h-3.5" />
            Kết thúc
          </button>
        </div>
      </footer>

      {/* Question Grid Drawer */}
      <QuestionDrawer
        open={drawerOpen}
        questions={questions}
        currentIndex={currentIndex}
        results={results}
        onSelectIndex={(idx) => onChangeIndex(idx)}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
};
