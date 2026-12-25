import React from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  RefreshCw,
  KeyRound,
  Sparkles,
  Star,
  Volume2,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AiEvaluationResult, PipelineStepState } from '../types';

interface AiPipelinePanelProps {
  steps: PipelineStepState[];
  evaluation?: AiEvaluationResult;
  error?: string;
  isRunning: boolean;
  onRetryFailedStep: () => void;
  onOpenSettings: () => void;
  onSpeakImproved?: (text: string) => void;
  onClose: () => void;
}

export const AiPipelinePanel: React.FC<AiPipelinePanelProps> = ({
  steps,
  evaluation,
  error,
  isRunning,
  onRetryFailedStep,
  onOpenSettings,
  onSpeakImproved,
  onClose,
}) => {
  const doneCount = steps.filter((s) => s.status === 'done').length;
  const hasStopped = steps.some((s) => s.status === 'stopped');
  const progressPercent = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  return (
    <div className="absolute inset-x-2.5 sm:inset-x-3 bottom-2 z-30 bg-white/98 backdrop-blur-md border-2 border-indigo-300 rounded-2xl p-3 sm:p-3.5 shadow-xl max-h-[82%] overflow-y-auto select-text">
      {/* Header + Progress Bar */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
            Trợ lý AI chấm bài nói (3 bước)
          </span>
          {evaluation && !hasStopped && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Star
                  key={idx}
                  className={`w-3 h-3 ${
                    idx < evaluation.stars
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-amber-300'
                  }`}
                />
              ))}
              <span className="ml-1 tabular-nums">{evaluation.score10}/10</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Đóng bảng chấm AI"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Accurate Progress Bar (green ONLY for genuinely completed steps per AI_INSTRUCTIONS.md) */}
      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mb-2.5 flex">
        {steps.map((step) => {
          const barColor =
            step.status === 'done'
              ? 'bg-emerald-500'
              : step.status === 'stopped'
                ? 'bg-rose-500'
                : step.status === 'running'
                  ? 'bg-sky-500 animate-pulse'
                  : 'bg-slate-200';
          return (
            <div
              key={step.key}
              className={`flex-1 h-full transition-colors duration-300 border-r last:border-r-0 border-white ${barColor}`}
              title={`${step.title}: ${step.status}`}
            />
          );
        })}
      </div>

      {/* 3 Step Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2.5">
        {steps.map((step) => {
          const isDone = step.status === 'done';
          const isStopped = step.status === 'stopped';
          const isStepRunning = step.status === 'running';

          return (
            <div
              key={step.key}
              className={`rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                isDone
                  ? 'bg-emerald-50/80 border-emerald-200'
                  : isStopped
                    ? 'bg-rose-50/90 border-rose-300'
                    : isStepRunning
                      ? 'bg-sky-50 border-sky-300'
                      : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 font-bold">
                <span className="text-slate-800 truncate">{step.title}</span>
                {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                {isStopped && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                {isStepRunning && <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />}
                {!isDone && !isStopped && !isStepRunning && (
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </div>
              <div
                className={`text-[11px] mt-1 font-semibold ${
                  isDone
                    ? 'text-emerald-700'
                    : isStopped
                      ? 'text-rose-700'
                      : isStepRunning
                        ? 'text-sky-700'
                        : 'text-slate-500'
                }`}
              >
                {isDone
                  ? `Hoàn tất${step.modelUsed ? ` · ${step.modelUsed}` : ''}`
                  : isStopped
                    ? 'Đã dừng do lỗi'
                    : isStepRunning
                      ? step.note || `Đang xử lý...`
                      : 'Đang chờ'}
              </div>
              {isDone && step.note && (
                <div className="text-[10px] text-slate-600 mt-0.5 truncate" title={step.note}>
                  {step.note}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Verbatim Red Error Banner when all models fail */}
      {error && hasStopped && (
        <div className="rounded-xl bg-rose-50 border-2 border-rose-300 p-2.5 text-xs text-rose-900 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="font-bold text-rose-700">
                Tất cả các model dự phòng đều gặp lỗi ({progressPercent}% hoàn tất)
              </div>
              <div className="mt-1 font-mono-num text-[11px] bg-white/80 border border-rose-200 rounded-lg px-2 py-1.5 text-rose-800 break-words">
                {error}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={onRetryFailedStep}
              className="h-8 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Thử lại bước lỗi (giữ bước đã xong)
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-8 px-3 rounded-full bg-white border border-rose-300 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Đổi API Key
            </button>
          </div>
        </div>
      )}

      {/* Rich Pedagogical Result when all 3 steps succeeded */}
      {evaluation && !hasStopped && !isRunning && (
        <div className="rounded-xl bg-gradient-to-br from-sky-50/80 via-white to-emerald-50/70 border border-sky-200 p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-slate-500 font-semibold">AI nghe được: </span>
              <span className="font-bold text-blue-800">“{evaluation.transcript}”</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                Nội dung: <strong className="text-sky-700">{evaluation.criteria.content}/10</strong>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                Ngữ pháp: <strong className="text-indigo-700">{evaluation.criteria.grammar}/10</strong>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                Phát âm:{' '}
                <strong className="text-emerald-700">{evaluation.criteria.pronunciation}/10</strong>
              </span>
            </div>
          </div>

          <p className="text-slate-800 font-medium leading-relaxed">{evaluation.encouragement}</p>

          {evaluation.pronunciationTips.length > 0 && (
            <ul className="list-disc list-inside text-[11px] text-slate-600 space-y-0.5">
              {evaluation.pronunciationTips.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          )}

          {evaluation.improvedSentence && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-sky-100">
              <div className="text-[11px] text-slate-700">
                <span className="font-semibold text-emerald-700">Câu nói chuẩn gợi ý: </span>
                <span className="font-bold text-slate-900">{evaluation.improvedSentence}</span>
              </div>
              {onSpeakImproved && (
                <button
                  type="button"
                  onClick={() => onSpeakImproved(evaluation.improvedSentence)}
                  className="h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Nghe câu gợi ý
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
