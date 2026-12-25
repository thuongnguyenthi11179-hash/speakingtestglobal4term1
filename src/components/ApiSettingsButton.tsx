import React from 'react';
import { Settings, Volume2, VolumeX, KeyRound } from 'lucide-react';
import type { GeminiModelId } from '../types';

interface ApiSettingsButtonProps {
  hasApiKey: boolean;
  selectedModel: GeminiModelId;
  sfxEnabled: boolean;
  compact?: boolean;
  onOpenSettings: () => void;
  onToggleSfx: () => void;
}

export const ApiSettingsButton: React.FC<ApiSettingsButtonProps> = ({
  hasApiKey,
  selectedModel,
  sfxEnabled,
  compact = false,
  onOpenSettings,
  onToggleSfx,
}) => {
  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2 no-print">
      <button
        type="button"
        onClick={onToggleSfx}
        title={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
        aria-label={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
        className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-white/95 hover:bg-white border-2 border-sky-200 text-slate-700 shadow-md flex items-center justify-center cursor-pointer transition-all active:scale-95 shrink-0"
      >
        {sfxEnabled ? (
          <Volume2 className="w-4 h-4 text-sky-600" />
        ) : (
          <VolumeX className="w-4 h-4 text-slate-400" />
        )}
      </button>

      <button
        type="button"
        onClick={onOpenSettings}
        title="Thiết lập Model AI & Gemini API Key"
        className="group rounded-full bg-white/95 hover:bg-white border-2 border-sky-200 hover:border-sky-400 shadow-md px-2.5 sm:px-3.5 py-1.5 inline-flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
            hasApiKey ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'
          }`}
        >
          {hasApiKey ? <Settings className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
        </span>
        <span className="flex flex-col items-start text-left leading-tight">
          <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Settings (API Key)</span>
            {!compact && hasApiKey && (
              <span className="hidden md:inline px-1.5 py-0.5 rounded-md bg-sky-100 text-sky-800 font-mono-num text-[10px] font-bold">
                {selectedModel}
              </span>
            )}
          </span>
          {/* Status / Red CTA */}
          {hasApiKey ? (
            <span className="text-[10px] sm:text-[11px] font-bold text-emerald-700 whitespace-nowrap">
              AI đã sẵn sàng · Đổi key nếu cần
            </span>
          ) : (
            <span className="text-[10px] sm:text-[11px] font-bold text-rose-600 group-hover:text-rose-700 whitespace-nowrap">
              Lấy API key để sử dụng app
            </span>
          )}
        </span>
      </button>
    </div>
  );
};
