import { useEffect, useState } from 'react';
import bgSchoolyard from './assets/images/bg_teacher_student_schoolyard.jpg';
import { QUESTIONS, UNITS, type SpeakingQuestion } from './data/questions';
import type {
  GeminiModelId,
  GradeStatus,
  QuestionResult,
  SavedSessionRecord,
  ScreenView,
  SessionStyle,
  TestMode,
  UnitStatEntry,
} from './types';
import { HomeSetupBoard } from './components/HomeSetupBoard';
import { SpeakingStage } from './components/SpeakingStage';
import { SummaryBoard } from './components/SummaryBoard';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { initSpeechVoices, stopSpeaking } from './utils/speech';
import { playCelebrationSfx } from './utils/soundFx';
import {
  checkServerKeyConfigured,
  getStoredApiKey,
  getStoredModel,
  setStoredApiKey,
  setStoredModel,
} from './services/geminiService';

const STORAGE_KEY = 'speaking_test_4_history_v1';
const SFX_STORAGE_KEY = 'speaking_test_4_sfx_enabled';

function shuffleQuestions(list: SpeakingQuestion[], count: number): SpeakingQuestion[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function loadHistory(): SavedSessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSfxPreference(): boolean {
  try {
    const raw = localStorage.getItem(SFX_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function revokeAllAudioUrls(resultsMap: Record<number, QuestionResult>): void {
  Object.values(resultsMap).forEach((res) => {
    if (res?.audioUrl) {
      URL.revokeObjectURL(res.audioUrl);
    }
  });
}

function computeUnitStats(
  questions: SpeakingQuestion[],
  resultsMap: Record<number, QuestionResult>
): Record<number, UnitStatEntry> {
  const stats: Record<number, UnitStatEntry> = {};
  questions.forEach((q) => {
    const cur = stats[q.unitNumber] ?? { correct: 0, total: 0 };
    cur.total += 1;
    if (resultsMap[q.id]?.grade === 'correct') cur.correct += 1;
    stats[q.unitNumber] = cur;
  });
  return stats;
}

export default function App() {
  // FIXED: Start cleanly at 'home' setup screen instead of jumping straight into Q1
  const [screen, setScreen] = useState<ScreenView>('home');
  const [studentName, setStudentName] = useState<string>('');
  const [className, setClassName] = useState<string>('4A');
  const [mode, setMode] = useState<TestMode>('all');
  const [sessionStyle, setSessionStyle] = useState<SessionStyle>('practice');
  const [timeLimitSec, setTimeLimitSec] = useState<number>(10);
  const [speechRate, setSpeechRate] = useState<number>(0.9);
  const [selectedUnit, setSelectedUnit] = useState<number>(1);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => loadSfxPreference());

  // Gemini API Key & Model State (supports built-in server proxy + optional personal key)
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(() => getStoredModel());
  const [serverKeyReady, setServerKeyReady] = useState<boolean>(true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  // Active test session state
  const [activeQuestions, setActiveQuestions] = useState<SpeakingQuestion[]>(QUESTIONS);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [results, setResults] = useState<Record<number, QuestionResult>>({});
  const [totalSeconds, setTotalSeconds] = useState<number>(0);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [history, setHistory] = useState<SavedSessionRecord[]>(() => loadHistory());
  const [bgLoadError, setBgLoadError] = useState<boolean>(false);

  // Pre-warm Chrome SpeechSynthesis voices & verify server AI proxy status
  useEffect(() => {
    initSpeechVoices();
    checkServerKeyConfigured().then((ok) => {
      setServerKeyReady(ok);
    });
  }, []);

  // Total elapsed test time ticker while in 'test' screen
  useEffect(() => {
    if (screen !== 'test') return;
    const interval = window.setInterval(() => {
      setTotalSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen]);

  // Persist history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore storage quota issues
    }
  }, [history]);

  // Persist SFX preference
  useEffect(() => {
    try {
      localStorage.setItem(SFX_STORAGE_KEY, String(sfxEnabled));
    } catch {
      // ignore
    }
  }, [sfxEnabled]);

  const handleSaveApiSettings = (newKey: string, newModel: GeminiModelId) => {
    setApiKey(newKey);
    setSelectedModel(newModel);
    setStoredApiKey(newKey);
    setStoredModel(newModel);
  };

  const handleClearApiKey = () => {
    setApiKey('');
    setStoredApiKey('');
  };

  const getModeLabel = (): string => {
    if (mode === 'all') return `Đề đầy đủ (${QUESTIONS.length} câu)`;
    if (mode === 'random10') return 'Thi nhanh (10 câu)';
    if (mode === 'random20') return 'Thi chuẩn (20 câu)';
    const unitInfo = UNITS.find((u) => u.unitNumber === selectedUnit);
    return unitInfo ? `${unitInfo.unit}: ${unitInfo.title}` : `Unit ${selectedUnit}`;
  };

  const handleStartTest = () => {
    revokeAllAudioUrls(results);
    let selected: SpeakingQuestion[] = QUESTIONS;
    if (mode === 'random10') {
      selected = shuffleQuestions(QUESTIONS, 10);
    } else if (mode === 'random20') {
      selected = shuffleQuestions(QUESTIONS, 20);
    } else if (mode === 'unit') {
      selected = QUESTIONS.filter((q) => q.unitNumber === selectedUnit);
    }

    setActiveQuestions(selected);
    setCurrentIndex(0);
    setResults({});
    setTotalSeconds(0);
    setCurrentSessionId(null);
    setAiSummary('');
    setScreen('test');
  };

  const handleUpdateResult = (questionId: number, patch: Partial<QuestionResult>) => {
    setResults((prev) => {
      const existing = prev[questionId] ?? {
        questionId,
        studentAnswer: '',
        grade: 'ungraded' as GradeStatus,
      };
      return {
        ...prev,
        [questionId]: {
          ...existing,
          ...patch,
        },
      };
    });
  };

  // FIXED: Safely update both results & the exact matching session record in history without stale closure
  const handleUpdateGradeFromSummary = (questionId: number, grade: GradeStatus) => {
    setResults((prevResults) => {
      const updatedResults: Record<number, QuestionResult> = {
        ...prevResults,
        [questionId]: {
          ...(prevResults[questionId] ?? { questionId, studentAnswer: '', grade: 'ungraded' }),
          grade,
          stars: grade === 'correct' ? Math.max(2, prevResults[questionId]?.stars ?? 3) : grade === 'incorrect' ? 1 : 0,
        },
      };

      const newScore = activeQuestions.filter(
        (q) => updatedResults[q.id]?.grade === 'correct'
      ).length;
      const newGraded = activeQuestions.filter(
        (q) =>
          updatedResults[q.id]?.grade === 'correct' ||
          updatedResults[q.id]?.grade === 'incorrect'
      ).length;
      const newStars = activeQuestions.reduce(
        (sum, q) => sum + (updatedResults[q.id]?.stars ?? 0),
        0
      );
      const newUnitStats = computeUnitStats(activeQuestions, updatedResults);

      if (currentSessionId) {
        setHistory((prevHistory) =>
          prevHistory.map((item) =>
            item.id === currentSessionId
              ? {
                  ...item,
                  score: newScore,
                  gradedCount: newGraded,
                  starsEarned: newStars,
                  unitStats: newUnitStats,
                }
              : item
          )
        );
      }

      return updatedResults;
    });
  };

  const handleAiSummaryChange = (nextSummary: string) => {
    setAiSummary(nextSummary);
    if (currentSessionId) {
      setHistory((prev) =>
        prev.map((item) =>
          item.id === currentSessionId ? { ...item, aiSummary: nextSummary } : item
        )
      );
    }
  };

  const handleFinishTest = () => {
    stopSpeaking();
    playCelebrationSfx(sfxEnabled);

    const score = activeQuestions.filter((q) => results[q.id]?.grade === 'correct').length;
    const gradedCount = activeQuestions.filter(
      (q) => results[q.id]?.grade === 'correct' || results[q.id]?.grade === 'incorrect'
    ).length;
    const starsEarned = activeQuestions.reduce(
      (sum, q) => sum + (results[q.id]?.stars ?? 0),
      0
    );
    const sessionId = `${Date.now()}`;

    const record: SavedSessionRecord = {
      id: sessionId,
      studentName: studentName.trim() || 'Học sinh lớp 4',
      className: className.trim(),
      completedAt: new Date().toLocaleString('vi-VN'),
      score,
      totalQuestions: activeQuestions.length,
      gradedCount,
      totalSeconds,
      modeLabel: getModeLabel(),
      sessionStyle,
      starsEarned,
      unitStats: computeUnitStats(activeQuestions, results),
    };

    setCurrentSessionId(sessionId);
    setHistory((prev) => [record, ...prev].slice(0, 50));
    setScreen('summary');
  };

  const handleRestartSameSet = () => {
    stopSpeaking();
    revokeAllAudioUrls(results);
    setCurrentIndex(0);
    setResults({});
    setTotalSeconds(0);
    setCurrentSessionId(null);
    setAiSummary('');
    setScreen('test');
  };

  const handleReturnHome = () => {
    stopSpeaking();
    setScreen('home');
  };

  const hasActiveAi = Boolean(apiKey.trim()) || serverKeyReady;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-[#38BDF8] via-[#7DD3FC] to-[#86EFAC]">
      {/* Full-bleed Teacher & Grade 4 Student Schoolyard Background */}
      {!bgLoadError && (
        <img
          src={bgSchoolyard}
          alt="Cô giáo và học sinh lớp 4 đứng hai bên sân trường"
          referrerPolicy="no-referrer"
          onError={() => setBgLoadError(true)}
          className="fixed inset-0 w-full h-full object-cover object-bottom pointer-events-none select-none no-print"
        />
      )}

      {/* Subtle bright daylight readability veil */}
      <div className="fixed inset-0 bg-sky-900/5 pointer-events-none no-print" />

      {/* Active Screen */}
      <div className="relative z-10 min-h-screen w-full">
        {screen === 'home' && (
          <HomeSetupBoard
            studentName={studentName}
            className={className}
            mode={mode}
            sessionStyle={sessionStyle}
            timeLimitSec={timeLimitSec}
            speechRate={speechRate}
            selectedUnit={selectedUnit}
            autoSpeak={autoSpeak}
            history={history}
            hasApiKey={hasActiveAi}
            selectedModel={selectedModel}
            sfxEnabled={sfxEnabled}
            onStudentNameChange={setStudentName}
            onClassNameChange={setClassName}
            onModeChange={setMode}
            onSessionStyleChange={setSessionStyle}
            onTimeLimitSecChange={setTimeLimitSec}
            onSpeechRateChange={setSpeechRate}
            onSelectedUnitChange={setSelectedUnit}
            onAutoSpeakChange={setAutoSpeak}
            onStartTest={handleStartTest}
            onClearHistory={() => setHistory([])}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleSfx={() => setSfxEnabled((v) => !v)}
          />
        )}

        {screen === 'test' && activeQuestions.length > 0 && (
          <SpeakingStage
            studentName={studentName}
            className={className}
            questions={activeQuestions}
            currentIndex={currentIndex}
            results={results}
            totalSeconds={totalSeconds}
            autoSpeak={autoSpeak}
            sessionStyle={sessionStyle}
            timeLimitSec={timeLimitSec}
            speechRate={speechRate}
            apiKey={apiKey}
            serverKeyReady={serverKeyReady}
            selectedModel={selectedModel}
            sfxEnabled={sfxEnabled}
            onChangeIndex={setCurrentIndex}
            onUpdateResult={handleUpdateResult}
            onGoHome={handleReturnHome}
            onFinishTest={handleFinishTest}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleSfx={() => setSfxEnabled((v) => !v)}
          />
        )}

        {screen === 'summary' && (
          <SummaryBoard
            studentName={studentName}
            className={className}
            questions={activeQuestions}
            results={results}
            totalSeconds={totalSeconds}
            apiKey={apiKey}
            serverKeyReady={serverKeyReady}
            selectedModel={selectedModel}
            sfxEnabled={sfxEnabled}
            aiSummary={aiSummary}
            onAiSummaryChange={handleAiSummaryChange}
            onUpdateGrade={handleUpdateGradeFromSummary}
            onRestartSameSet={handleRestartSameSet}
            onReturnHome={handleReturnHome}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggleSfx={() => setSfxEnabled((v) => !v)}
          />
        )}
      </div>

      {/* Gemini Model & API Key Settings Modal */}
      <ApiSettingsModal
        open={settingsOpen}
        isMandatory={false}
        serverKeyReady={serverKeyReady}
        apiKey={apiKey}
        selectedModel={selectedModel}
        onSave={handleSaveApiSettings}
        onClearKey={handleClearApiKey}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
