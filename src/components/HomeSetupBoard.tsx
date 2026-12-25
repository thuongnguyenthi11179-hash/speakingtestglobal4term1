import React from 'react';
import {
  Play,
  Volume2,
  Clock,
  BookOpen,
  Trash2,
  Award,
  Download,
  GraduationCap,
  ShieldCheck,
  Gauge,
  Star,
} from 'lucide-react';
import { QUESTIONS, UNITS } from '../data/questions';
import type { GeminiModelId, SavedSessionRecord, SessionStyle, TestMode } from '../types';
import { formatDuration } from '../utils/speech';
import { exportHistoryCsv } from '../utils/exportReports';
import { ApiSettingsButton } from './ApiSettingsButton';
import { HistoryTrendChart } from './UnitAnalyticsChart';

interface HomeSetupBoardProps {
  studentName: string;
  className: string;
  mode: TestMode;
  sessionStyle: SessionStyle;
  timeLimitSec: number;
  speechRate: number;
  selectedUnit: number;
  autoSpeak: boolean;
  history: SavedSessionRecord[];
  hasApiKey: boolean;
  selectedModel: GeminiModelId;
  sfxEnabled: boolean;
  onStudentNameChange: (val: string) => void;
  onClassNameChange: (val: string) => void;
  onModeChange: (mode: TestMode) => void;
  onSessionStyleChange: (style: SessionStyle) => void;
  onTimeLimitSecChange: (sec: number) => void;
  onSpeechRateChange: (rate: number) => void;
  onSelectedUnitChange: (unitNumber: number) => void;
  onAutoSpeakChange: (val: boolean) => void;
  onStartTest: () => void;
  onClearHistory: () => void;
  onOpenSettings: () => void;
  onToggleSfx: () => void;
}

export const HomeSetupBoard: React.FC<HomeSetupBoardProps> = ({
  studentName,
  className,
  mode,
  sessionStyle,
  timeLimitSec,
  speechRate,
  selectedUnit,
  autoSpeak,
  history,
  hasApiKey,
  selectedModel,
  sfxEnabled,
  onStudentNameChange,
  onClassNameChange,
  onModeChange,
  onSessionStyleChange,
  onTimeLimitSecChange,
  onSpeechRateChange,
  onSelectedUnitChange,
  onAutoSpeakChange,
  onStartTest,
  onClearHistory,
  onOpenSettings,
  onToggleSfx,
}) => {
  const unitQuestionCount = QUESTIONS.filter((q) => q.unitNumber === selectedUnit).length;

  const selectedCount =
    mode === 'all'
      ? QUESTIONS.length
      : mode === 'random10'
        ? 10
        : mode === 'random20'
          ? 20
          : unitQuestionCount;

  const effectiveTimeLabel =
    sessionStyle === 'exam'
      ? '10 giây / câu'
      : timeLimitSec === 0
        ? 'Không giới hạn'
        : `${timeLimitSec} giây / câu`;

  return (
    <div className="w-full max-w-[920px] mx-auto px-3 sm:px-5 py-4 flex flex-col items-center justify-center min-h-screen gap-3">
      {/* Persistent Top Header Bar */}
      <header className="w-full flex flex-wrap items-center justify-between gap-2.5 px-1">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/90 backdrop-blur-sm border-2 border-sky-200 shadow-md px-3.5 py-1.5">
          <GraduationCap className="w-4 h-4 text-blue-700" />
          <span className="text-xs sm:text-sm font-display font-extrabold text-blue-900">
            Speaking Test 4 · AI Coach
          </span>
        </div>

        <ApiSettingsButton
          hasApiKey={hasApiKey}
          selectedModel={selectedModel}
          sfxEnabled={sfxEnabled}
          onOpenSettings={onOpenSettings}
          onToggleSfx={onToggleSfx}
        />
      </header>

      <div className="w-full bg-white/96 backdrop-blur-sm border-[5px] border-sky-300 rounded-[28px] shadow-2xl overflow-hidden">
        {/* Top banner */}
        <div className="bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-sky-100">
              Tiếng Anh Lớp 4 · Global Success · Học kỳ 1
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Speaking Test 4
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs sm:text-sm text-sky-50 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-amber-300" />
              {QUESTIONS.length} câu hỏi PPT
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-300" />
              {effectiveTimeLabel}
            </span>
          </div>
        </div>

        {/* Main setup content */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Student info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="student-name"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Họ và tên học sinh
              </label>
              <input
                id="student-name"
                type="text"
                value={studentName}
                onChange={(e) => onStudentNameChange(e.target.value)}
                placeholder="Ví dụ: Nguyễn Minh Anh"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 focus:bg-white transition-colors"
              />
            </div>
            <div>
              <label
                htmlFor="student-class"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                Lớp
              </label>
              <input
                id="student-class"
                type="text"
                value={className}
                onChange={(e) => onClassNameChange(e.target.value)}
                placeholder="Ví dụ: 4A"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Practice vs Exam style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSessionStyleChange('practice')}
              className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                sessionStyle === 'practice'
                  ? 'bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-200'
                  : 'bg-slate-50 border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  sessionStyle === 'practice'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-emerald-600 border border-slate-200'
                }`}
              >
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900">Chế độ Luyện tập</div>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Được xem gợi ý &amp; câu mẫu, tùy chỉnh thời gian, tốc độ đọc và AI sửa phát âm.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSessionStyleChange('exam')}
              className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                sessionStyle === 'exam'
                  ? 'bg-indigo-50/90 border-indigo-600 ring-2 ring-indigo-200'
                  : 'bg-slate-50 border-slate-200 hover:border-indigo-300'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  sessionStyle === 'exam'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-indigo-600 border border-slate-200'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900">Chế độ Thi thật</div>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Đếm ngược chuẩn 10 giây/câu, ẩn nút xem đáp án mẫu trong lúc học sinh thi.
                </p>
              </div>
            </button>
          </div>

          {/* Mode selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-600 mb-2">
              Chọn bộ câu hỏi kiểm tra
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'all' as TestMode, label: 'Đề đầy đủ', sub: `${QUESTIONS.length} câu PPT` },
                { id: 'random10' as TestMode, label: 'Thi nhanh', sub: '10 câu ngẫu nhiên' },
                { id: 'random20' as TestMode, label: 'Thi chuẩn', sub: '20 câu ngẫu nhiên' },
                { id: 'unit' as TestMode, label: 'Theo Unit', sub: 'Unit 1 – Unit 9' },
              ].map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onModeChange(opt.id)}
                    className={`px-3 py-2.5 rounded-xl text-left border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      active
                        ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-sky-50 hover:border-sky-300'
                    }`}
                  >
                    <div className="text-sm font-bold whitespace-nowrap">{opt.label}</div>
                    <div
                      className={`text-xs mt-0.5 ${active ? 'text-sky-100' : 'text-slate-500'}`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {mode === 'unit' && (
              <div className="mt-3 p-3 rounded-xl bg-sky-50/80 border border-sky-200">
                <label
                  htmlFor="unit-select"
                  className="block text-xs font-semibold text-sky-900 mb-1.5"
                >
                  Chọn chủ đề Unit
                </label>
                <select
                  id="unit-select"
                  value={selectedUnit}
                  onChange={(e) => onSelectedUnitChange(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-sky-300 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {UNITS.map((u) => {
                    const count = QUESTIONS.filter((q) => q.unitNumber === u.unitNumber).length;
                    return (
                      <option key={u.unitNumber} value={u.unitNumber}>
                        {u.unit}: {u.title} ({count} câu)
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>

          {/* Practice Fine-tuning: Timer & Speech Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/80 border border-slate-200/80 rounded-2xl p-3">
            <div>
              <div className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 mb-1.5">
                <Clock className="w-3.5 h-3.5 text-sky-600" />
                Thời gian mỗi câu
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { sec: 10, label: '10s' },
                  { sec: 15, label: '15s' },
                  { sec: 20, label: '20s' },
                  { sec: 0, label: 'Tự do' },
                ].map((opt) => {
                  const disabled = sessionStyle === 'exam' && opt.sec !== 10;
                  const active = (sessionStyle === 'exam' ? 10 : timeLimitSec) === opt.sec;
                  return (
                    <button
                      key={opt.sec}
                      type="button"
                      disabled={disabled}
                      onClick={() => onTimeLimitSecChange(opt.sec)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                        active
                          ? 'bg-sky-600 text-white'
                          : disabled
                            ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                            : 'bg-white border border-slate-200 text-slate-700 hover:border-sky-400 cursor-pointer'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 mb-1.5">
                <Gauge className="w-3.5 h-3.5 text-emerald-600" />
                Tốc độ đọc câu hỏi (TTS)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { rate: 0.75, label: '0.75x Chậm' },
                  { rate: 0.9, label: '0.9x Chuẩn' },
                  { rate: 1.0, label: '1.0x Nhanh' },
                ].map((opt) => {
                  const active = Math.abs(speechRate - opt.rate) < 0.01;
                  return (
                    <button
                      key={opt.rate}
                      type="button"
                      onClick={() => onSpeechRateChange(opt.rate)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Options + Start Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(e) => onAutoSpeakChange(e.target.checked)}
                className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
              />
              <Volume2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Tự động đọc câu hỏi Tiếng Anh khi chuyển câu</span>
            </label>

            <button
              type="button"
              onClick={onStartTest}
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-gradient-to-b from-[#16A34A] to-[#15803D] hover:from-[#15803D] hover:to-[#166534] text-white font-display font-bold text-base shadow-md active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
            >
              <Play className="w-5 h-5 fill-current" />
              {sessionStyle === 'exam' ? 'Bắt đầu thi' : 'Bắt đầu luyện'} ({selectedCount} câu)
            </button>
          </div>

          {/* Recent test history + D3 Trend Chart + Excel CSV export */}
          {history.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Award className="w-4 h-4 text-amber-500" />
                  Kết quả học sinh vừa thi ({history.length})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportHistoryCsv(history)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất bảng điểm (.csv)
                  </button>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa lịch sử
                  </button>
                </div>
              </div>

              {history.length >= 2 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-bold text-slate-500 mb-1">
                    Biểu đồ xu hướng điểm thang 10 ({Math.min(history.length, 12)} lượt gần nhất)
                  </div>
                  <HistoryTrendChart history={history} />
                </div>
              )}

              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                {history.slice(0, 8).map((rec) => (
                  <div
                    key={rec.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 truncate">
                        {rec.studentName || 'Học sinh'}
                      </span>
                      {rec.className && (
                        <span className="text-slate-500"> · Lớp {rec.className}</span>
                      )}
                      <span className="text-slate-400"> · {rec.modeLabel}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 tabular-nums font-medium">
                      {typeof rec.starsEarned === 'number' && rec.starsEarned > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          {rec.starsEarned}
                        </span>
                      )}
                      <span className="text-emerald-700 font-bold">
                        {rec.score}/{rec.totalQuestions} điểm
                      </span>
                      <span className="text-slate-500">{formatDuration(rec.totalSeconds)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
