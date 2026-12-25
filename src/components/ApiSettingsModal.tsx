import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Trash2,
  X,
  ShieldCheck,
  Cpu,
} from 'lucide-react';
import type { GeminiModelId } from '../types';
import { GEMINI_MODELS, testGeminiApiKey } from '../services/geminiService';

interface ApiSettingsModalProps {
  open: boolean;
  isMandatory: boolean;
  serverKeyReady: boolean;
  apiKey: string;
  selectedModel: GeminiModelId;
  onSave: (apiKey: string, model: GeminiModelId) => void;
  onClearKey: () => void;
  onContinueOffline?: () => void;
  onClose: () => void;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  open,
  isMandatory,
  serverKeyReady,
  apiKey,
  selectedModel,
  onSave,
  onClearKey,
  onContinueOffline,
  onClose,
}) => {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState<GeminiModelId>(selectedModel);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    { type: 'success' | 'error'; message: string } | null
  >(null);

  useEffect(() => {
    if (open) {
      setDraftKey(apiKey);
      setDraftModel(selectedModel);
      setTestResult(null);
    }
  }, [open, apiKey, selectedModel]);

  if (!open) return null;

  const handleTest = async () => {
    const clean = draftKey.trim();
    if (!clean && !serverKeyReady) {
      setTestResult({ type: 'error', message: 'Vui lòng dán Gemini API Key trước khi kiểm tra.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await testGeminiApiKey(clean, draftModel);
    setTesting(false);
    if (res.ok) {
      setTestResult({
        type: 'success',
        message: clean
          ? `Kết nối thành công với API Key cá nhân! Model phản hồi: ${res.modelUsed}.`
          : `Kết nối thành công với AI mặc định của ứng dụng! Model phản hồi: ${res.modelUsed}.`,
      });
    } else {
      setTestResult({
        type: 'error',
        message: res.error,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftKey.trim();
    if (!clean && !serverKeyReady) {
      setTestResult({
        type: 'error',
        message: 'Vui lòng nhập Gemini API Key để kích hoạt trợ lý chấm nói AI.',
      });
      return;
    }
    onSave(clean, draftModel);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Thiết lập Model AI và Gemini API Key"
      onClick={() => {
        if (!isMandatory) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-[26px] border-4 border-sky-300 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] px-5 sm:px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-lg sm:text-xl leading-tight">
                Thiết lập Model &amp; Gemini API Key
              </h2>
              <p className="text-xs text-sky-100 mt-0.5">
                Key được lưu trực tiếp trong trình duyệt (localStorage) — riêng tư &amp; miễn phí
              </p>
            </div>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              aria-label="Đóng thiết lập"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Server key ready banner */}
          {serverKeyReady && !apiKey && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-800">
                  Ứng dụng đã tích hợp sẵn API Key mặc định — Không cần nhập Key vẫn dùng ngay!
                </div>
                <p className="text-xs text-emerald-800/90 mt-0.5">
                  Bạn chỉ cần chọn Model AI bên dưới rồi đóng lại. Nếu muốn dùng hạn mức riêng khi
                  nhiều học sinh truy cập cùng lúc, bạn vẫn có thể nhập API Key cá nhân.
                </p>
              </div>
            </div>
          )}

          {/* Mandatory notice when missing key */}
          {isMandatory && !serverKeyReady && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-rose-700">
                  Cần nhập Gemini API Key để sử dụng tính năng AI chấm nói tự động
                </div>
                <p className="text-xs text-rose-800/90 mt-0.5">
                  Hãy lấy API Key miễn phí từ Google AI Studio (chỉ mất 30 giây) và dán vào ô bên
                  dưới.
                </p>
              </div>
            </div>
          )}

          {/* Step 1: Model AI Cards */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <label className="text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-sky-600" />
                1. Chọn Model AI ưu tiên (Tự động dự phòng khi quá tải)
              </label>
              <span className="text-[11px] font-medium text-slate-500">Auto-Fallback 3 tầng</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {GEMINI_MODELS.map((m) => {
                const selected = draftModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDraftModel(m.id)}
                    className={`relative p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      selected
                        ? 'bg-sky-50/90 border-sky-600 shadow-sm ring-2 ring-sky-200'
                        : 'bg-slate-50/70 border-slate-200 hover:border-sky-300 hover:bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                            m.isDefault
                              ? 'bg-emerald-100 text-emerald-800'
                              : selected
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {m.badge}
                        </span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />}
                      </div>
                      <div className="font-mono-num text-xs font-extrabold text-slate-900 break-all">
                        {m.name}
                      </div>
                      <div className="text-[11px] font-semibold text-sky-700 mt-1">{m.tagline}</div>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">{m.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: API Key Input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="gemini-api-key-input"
                className="text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4 text-amber-600" />
                2. Nhập Gemini API Key của bạn
              </label>
              <a
                href="https://aistudio.google.com/api-keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 underline underline-offset-2"
              >
                Lấy API key miễn phí tại Google AI Studio
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  setTestResult(null);
                }}
                placeholder="Dán API Key dạng AIzaSy..."
                autoComplete="off"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border-2 border-slate-300 bg-slate-50 focus:bg-white text-slate-900 font-mono-num text-xs sm:text-sm focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer"
                aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Quick 3-step guide */}
            <div className="mt-2.5 rounded-xl bg-sky-50/70 border border-sky-200/80 px-3.5 py-2.5 text-[11px] sm:text-xs text-slate-700 space-y-1">
              <div className="font-bold text-sky-900 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                Hướng dẫn lấy API Key nhanh (miễn phí):
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-slate-600">
                <li>
                  Mở{' '}
                  <a
                    href="https://aistudio.google.com/api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    https://aistudio.google.com/api-keys
                  </a>{' '}
                  và đăng nhập tài khoản Google.
                </li>
                <li>
                  Nhấn <strong>Create API key</strong> → sao chép chuỗi bắt đầu bằng{' '}
                  <code className="px-1 py-0.5 rounded bg-white border border-slate-200">AIza...</code>
                </li>
                <li>Dán vào ô trên rồi bấm <strong>Lưu cấu hình</strong>. Khi hết quota, bạn có thể đổi key mới bất cứ lúc nào trên thanh Header.</li>
              </ol>
            </div>
          </div>

          {/* Connection test feedback */}
          {testResult && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 border ${
                testResult.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-rose-50 border-rose-300 text-rose-800'
              }`}
            >
              {testResult.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="break-words">{testResult.message}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="h-10 px-3.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {testing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Kiểm tra Key
              </button>

              {apiKey && (
                <button
                  type="button"
                  onClick={() => {
                    onClearKey();
                    setDraftKey('');
                    setTestResult(null);
                  }}
                  className="h-10 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa Key
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isMandatory && onContinueOffline && (
                <button
                  type="button"
                  onClick={onContinueOffline}
                  className="h-10 px-3.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  Dùng tạm Offline
                </button>
              )}
              <button
                type="submit"
                className="h-10 px-5 rounded-full bg-gradient-to-b from-[#16A34A] to-[#15803D] hover:brightness-105 text-white text-xs sm:text-sm font-display font-bold shadow-md inline-flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                Lưu &amp; Sử dụng
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
