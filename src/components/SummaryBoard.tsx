import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  X,
  Volume2,
  Play,
  Square,
  RotateCcw,
  Home,
  Printer,
  Mic,
  FileText,
  Sparkles,
  Loader2,
  Star,
  Trophy,
  BarChart3,
  AlertCircle,
} from 'lucide-react';
import type { SpeakingQuestion } from '../data/questions';
import type { GeminiModelId, GradeStatus, QuestionResult } from '../types';
import { formatDuration, speakEnglish } from '../utils/speech';
import { exportStudentReportDocx } from '../utils/exportReports';
import { generateSessionAiSummary } from '../services/geminiService';
import { ApiSettingsButton } from './ApiSettingsButton';
import { UnitAnalyticsChart, buildUnitPerformanceData } from './UnitAnalyticsChart';

interface SummaryBoardProps {
  studentName: string;
  className: string;
  questions: SpeakingQuestion[];
  results: Record<number, QuestionResult>;
  totalSeconds: number;
  apiKey: string;
  serverKeyReady: boolean;
  selectedModel: GeminiModelId;
  sfxEnabled: boolean;
  aiSummary: string;
  onAiSummaryChange: (summary: string) => void;
  onUpdateGrade: (questionId: number, grade: GradeStatus) => void;
  onRestartSameSet: () => void;
  onReturnHome: () => void;
  onOpenSettings: () => void;
  onToggleSfx: () => void;
}

export const SummaryBoard: React.FC<SummaryBoardProps> = ({
  studentName,
  className,
  questions,
  results,
  totalSeconds,
  apiKey,
  serverKeyReady,
  selectedModel,
  sfxEnabled,
  aiSummary,
  onAiSummaryChange,
  onUpdateGrade,
  onRestartSameSet,
  onReturnHome,
  onOpenSettings,
  onToggleSfx,
}) => {
  const [filter, setFilter] = useState<'all' | 'correct' | 'incorrect' | 'ungraded'>('all');
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [exportingDocx, setExportingDocx] = useState<boolean>(false);
  const [generatingAi, setGeneratingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiModelUsed, setAiModelUsed] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const correctCount = questions.filter((q) => results[q.id]?.grade === 'correct').length;
  const incorrectCount = questions.filter((q) => results[q.id]?.grade === 'incorrect').length;
  const gradedCount = correctCount + incorrectCount;
  const totalStars = questions.reduce((sum, q) => sum + (results[q.id]?.stars ?? 0), 0);
  const score10Num = questions.length > 0 ? (correctCount / questions.length) * 10 : 0;
  const score10 = score10Num.toFixed(1);

  const unitData = useMemo(
    () => buildUnitPerformanceData(questions, results),
    [questions, results]
  );

  // Kid-friendly Grade 4 badges
  const badges = useMemo(() => {
    const list: Array<{ title: string; color: string }> = [];
    if (score10Num >= 9) {
      list.push({ title: '🏆 Siêu sao Tiếng Anh', color: 'bg-amber-100 text-amber-900 border-amber-300' });
    } else if (score10Num >= 7) {
      list.push({ title: '🌟 Phát âm tự tin', color: 'bg-emerald-100 text-emerald-900 border-emerald-300' });
    }
    if (totalStars >= questions.length * 2 && questions.length > 0) {
      list.push({ title: `⭐ Thợ săn sao (${totalStars}⭐)`, color: 'bg-yellow-100 text-yellow-900 border-yellow-300' });
    }
    if (gradedCount === questions.length && questions.length > 0) {
      list.push({ title: '💪 Hoàn thành trọn vẹn', color: 'bg-sky-100 text-sky-900 border-sky-300' });
    }
    if (questions.length > 0 && totalSeconds > 0 && totalSeconds / questions.length <= 12) {
      list.push({ title: '⚡ Phản xạ siêu tốc', color: 'bg-indigo-100 text-indigo-900 border-indigo-300' });
    }
    return list;
  }, [score10Num, totalStars, gradedCount, questions.length, totalSeconds]);

  const filteredQuestions = questions.filter((q) => {
    const g = results[q.id]?.grade ?? 'ungraded';
    if (filter === 'all') return true;
    return g === filter;
  });

  const handleToggleAudio = (questionId: number, audioUrl?: string) => {
    if (!audioUrl) return;
    if (playingId === questionId && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    setPlayingId(questionId);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
  };

  const handleExportDocx = async () => {
    setExportingDocx(true);
    try {
      await exportStudentReportDocx({
        studentName,
        className,
        questions,
        results,
        totalSeconds,
        aiSummary,
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const handleGenerateAiSummary = async () => {
    if (!apiKey.trim() && !serverKeyReady) {
      onOpenSettings();
      return;
    }
    setGeneratingAi(true);
    setAiError(null);
    const res = await generateSessionAiSummary({
      apiKey,
      preferredModel: selectedModel,
      studentName,
      className,
      questions,
      results,
    });
    setGeneratingAi(false);
    if (res.ok) {
      onAiSummaryChange(res.summary);
      setAiModelUsed(res.modelUsed);
    } else {
      setAiError(res.error);
    }
  };

  return (
    <div className="w-full max-w-[1000px] mx-auto px-3 sm:px-5 py-4 min-h-screen flex flex-col justify-center gap-3">
      {/* Persistent Header Bar */}
      <div className="w-full flex items-center justify-end no-print">
        <ApiSettingsButton
          hasApiKey={Boolean(apiKey.trim()) || serverKeyReady}
          selectedModel={selectedModel}
          sfxEnabled={sfxEnabled}
          onOpenSettings={onOpenSettings}
          onToggleSfx={onToggleSfx}
        />
      </div>

      <div className="bg-white/97 backdrop-blur-sm border-[5px] border-sky-300 rounded-[28px] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] px-5 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-sky-100 font-medium">
              Kết quả bài thi nói Tiếng Anh lớp 4 · Global Success (HK1)
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
              {studentName ? `Học sinh: ${studentName}` : 'Phiếu Kết Quả Speaking Test 4'}
              {className ? ` · Lớp ${className}` : ''}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              disabled={exportingDocx}
              onClick={handleExportDocx}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {exportingDocx ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Xuất Word (.docx)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              In phiếu điểm
            </button>
            <button
              type="button"
              onClick={onRestartSameSet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Thi lại đề này
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-blue-700 hover:bg-sky-50 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
              Học sinh mới
            </button>
          </div>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/80">
          <div className="px-5 py-3.5">
            <div className="text-xs font-medium text-slate-500">Điểm số (đúng)</div>
            <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {correctCount}/{questions.length}
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs font-medium text-slate-500">Quy đổi thang 10</div>
            <div className="text-2xl font-extrabold text-blue-700 tabular-nums mt-0.5">
              {score10} / 10
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs font-medium text-slate-500">Số sao &amp; Đã chấm</div>
            <div className="text-2xl font-extrabold text-amber-600 tabular-nums mt-0.5 inline-flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
              {totalStars}
              <span className="text-xs font-semibold text-slate-500">
                ({gradedCount}/{questions.length})
              </span>
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-xs font-medium text-slate-500">Tổng thời gian</div>
            <div className="text-2xl font-extrabold text-slate-800 tabular-nums mt-0.5">
              {formatDuration(totalSeconds)}
            </div>
          </div>
        </div>

        {/* Badges + D3 Unit Mastery Chart + AI Teacher Summary */}
        <div className="p-5 border-b border-slate-200 bg-white space-y-4">
          {badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 inline-flex items-center gap-1">
                <Trophy className="w-4 h-4 text-amber-500" />
                Huy hiệu đạt được:
              </span>
              {badges.map((b) => (
                <span
                  key={b.title}
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${b.color}`}
                >
                  {b.title}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* D3.js Unit Analytics Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xs sm:text-sm font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-sky-600" />
                  Phân tích năng lực theo từng Unit (D3.js)
                </h2>
                <span className="text-[11px] text-slate-500">Di chuột xem chi tiết</span>
              </div>
              <UnitAnalyticsChart data={unitData} />
            </div>

            {/* AI Teacher/Parent Summary Card */}
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-sm font-extrabold text-indigo-950 inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    Nhận xét tổng kết gửi Phụ huynh (AI)
                  </h2>
                  <button
                    type="button"
                    disabled={generatingAi}
                    onClick={handleGenerateAiSummary}
                    className="h-8 px-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 no-print"
                  >
                    {generatingAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    {aiSummary ? 'Viết lại bằng AI' : 'Tạo nhận xét AI'}
                  </button>
                </div>

                {aiError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs text-rose-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="font-mono-num break-words">{aiError}</span>
                  </div>
                )}

                <textarea
                  value={aiSummary}
                  onChange={(e) => onAiSummaryChange(e.target.value)}
                  rows={4}
                  placeholder="Nhấn 'Tạo nhận xét AI' để tự động tổng hợp điểm mạnh, Unit cần ôn thêm và lời khen gửi phụ huynh (cũng sẽ tự động đưa vào file Word .docx)..."
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 leading-relaxed"
                />
              </div>
              {aiModelUsed && (
                <div className="text-[11px] text-indigo-700 font-medium">
                  Đã tạo bởi model: <span className="font-mono-num font-bold">{aiModelUsed}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter bar */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: `Tất cả (${questions.length})` },
                { id: 'correct', label: `Đạt (${correctCount})` },
                { id: 'incorrect', label: `Chưa đạt (${incorrectCount})` },
                { id: 'ungraded', label: `Chưa chấm (${questions.length - gradedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Giáo viên có thể nghe lại bài thu và điều chỉnh điểm trực tiếp bên dưới
          </p>
        </div>

        {/* Detailed Question List */}
        <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
          {filteredQuestions.map((q) => {
            const idx = questions.findIndex((item) => item.id === q.id);
            const res = results[q.id];
            const grade = res?.grade ?? 'ungraded';
            const isPlaying = playingId === q.id;

            return (
              <div
                key={q.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 transition-colors"
              >
                {/* Slide thumbnail */}
                <div className="w-24 h-14 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                  <img
                    src={q.slideImage}
                    alt={`Slide câu ${idx + 1}: ${q.question}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                {/* Question & Answers */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-bold text-slate-800 tabular-nums">Câu {idx + 1}</span>
                    <span>·</span>
                    <span>{q.unit}</span>
                    {res?.stars && res.stars > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                        · {res.stars}⭐
                      </span>
                    )}
                    {res?.audioUrl && (
                      <span className="inline-flex items-center gap-1 text-indigo-600 font-medium">
                        · <Mic className="w-3 h-3" /> Đã thu âm
                      </span>
                    )}
                    {res?.aiEval && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px]">
                        AI: {res.aiEval.score10}/10
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{q.question}</div>
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      <strong className="text-slate-700">Học sinh:</strong>{' '}
                      {res?.studentAnswer ? (
                        <span className="text-slate-900">{res.studentAnswer}</span>
                      ) : (
                        <span className="italic text-slate-400">Chưa nhập chữ</span>
                      )}
                    </span>
                    <span>
                      <strong className="text-emerald-700">Câu mẫu:</strong> {q.modelAnswer}
                    </span>
                  </div>
                  {res?.aiEval?.encouragement && (
                    <div className="text-xs text-indigo-800 bg-indigo-50/70 rounded-lg px-2.5 py-1 mt-1">
                      <strong>Gợi ý AI:</strong> {res.aiEval.encouragement}
                    </div>
                  )}
                </div>

                {/* Audio + Teacher Grade actions */}
                <div className="flex items-center gap-1.5 shrink-0 no-print">
                  <button
                    type="button"
                    onClick={() => speakEnglish(q.modelAnswer)}
                    title="Nghe đáp án mẫu"
                    className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                    Mẫu
                  </button>

                  {res?.audioUrl && (
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(q.id, res.audioUrl)}
                      className={`h-9 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                        isPlaying
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
                      }`}
                    >
                      {isPlaying ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      Bài thu
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onUpdateGrade(q.id, grade === 'correct' ? 'ungraded' : 'correct')}
                    className={`h-9 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      grade === 'correct'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-700'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Đạt
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGrade(q.id, grade === 'incorrect' ? 'ungraded' : 'incorrect')
                    }
                    className={`h-9 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      grade === 'incorrect'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-rose-400 hover:text-rose-700'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    Chưa đạt
                  </button>
                </div>
              </div>
            );
          })}

          {filteredQuestions.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              Không có câu hỏi nào trong mục này.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
