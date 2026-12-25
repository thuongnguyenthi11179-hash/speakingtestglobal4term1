import React, { useState } from 'react';
import { X, Check, Mic, HelpCircle } from 'lucide-react';
import type { SpeakingQuestion } from '../data/questions';
import type { QuestionResult } from '../types';

interface QuestionDrawerProps {
  open: boolean;
  questions: SpeakingQuestion[];
  currentIndex: number;
  results: Record<number, QuestionResult>;
  onSelectIndex: (idx: number) => void;
  onClose: () => void;
}

export const QuestionDrawer: React.FC<QuestionDrawerProps> = ({
  open,
  questions,
  currentIndex,
  results,
  onSelectIndex,
  onClose,
}) => {
  const [unitFilter, setUnitFilter] = useState<number | 'all'>('all');

  if (!open) return null;

  const availableUnits = Array.from(new Set(questions.map((q) => q.unitNumber))).sort(
    (a, b) => a - b
  );

  const filteredItems = questions
    .map((q, index) => ({ q, index }))
    .filter(({ q }) => unitFilter === 'all' || q.unitNumber === unitFilter);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Danh sách câu hỏi"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[82vh] bg-white rounded-3xl border-4 border-sky-300 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-sky-600 text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg">Danh sách câu hỏi ({questions.length})</h2>
            <p className="text-xs text-sky-100">Chọn số câu để chuyển nhanh đến slide tương ứng</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Đóng danh sách"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Unit filter bar */}
        {availableUnits.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setUnitFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                unitFilter === 'all'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50'
              }`}
            >
              Tất cả ({questions.length})
            </button>
            {availableUnits.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnitFilter(u)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  unitFilter === u
                    ? 'bg-sky-600 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50'
                }`}
              >
                Unit {u}
              </button>
            ))}
          </div>
        )}

        {/* Question grid */}
        <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {filteredItems.map(({ q, index }) => {
            const res = results[q.id];
            const isCurrent = index === currentIndex;
            const isCorrect = res?.grade === 'correct';
            const isIncorrect = res?.grade === 'incorrect';
            const hasAudio = Boolean(res?.audioUrl);

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  onSelectIndex(index);
                  onClose();
                }}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                  isCurrent
                    ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-300'
                    : isCorrect
                      ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400'
                      : isIncorrect
                        ? 'bg-rose-50/70 border-rose-200 hover:border-rose-400'
                        : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 tabular-nums">
                    Câu {index + 1} · {q.unit}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasAudio && <Mic className="w-3.5 h-3.5 text-indigo-600" />}
                    {isCorrect && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    {isIncorrect && <X className="w-3.5 h-3.5 text-rose-600" />}
                    {!isCorrect && !isIncorrect && (
                      <HelpCircle className="w-3.5 h-3.5 text-slate-300" />
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2 leading-snug">{q.question}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
