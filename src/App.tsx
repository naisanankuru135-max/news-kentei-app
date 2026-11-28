import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Moon, Sun } from 'lucide-react';
import { ALL_QUIZZES } from './data/quizzes';
import {
  ExamTarget,
  ManualMockRecord,
  MockHistoryRecord,
  NewsItem,
  OptionKey,
  QuizMode,
  QuizQuestion,
  ResumeSession,
  UserProgress,
} from './types/app';
import { getDailyThirtyQuizzes, getMockTestQuizzes, shuffleWithSeed } from './utils/prng';
import {
  addMockHistory,
  clearActiveSession,
  deleteManualMock,
  getTodayString,
  loadCustomNews,
  loadProgress,
  loadThemePreference,
  recordAnswer,
  saveActiveSession,
  saveCustomNews,
  saveProgress,
  saveThemePreference,
  toggleNewsBookmark,
  toggleNewsRead,
  toggleQuizBookmark,
  upsertManualMock,
} from './utils/storage';
import {
  fetchProgressFromCloud,
  mergeUserProgress,
  onAuthStatusChange,
  saveProgressToCloud,
  subscribeToCloudProgress,
} from './services/firebaseSync';
import { OverviewView } from './components/OverviewView';
import { QuizView } from './components/QuizView';
import { NewsView } from './components/NewsView';
import { ReferenceView } from './components/ReferenceView';
import { SettingsView } from './components/SettingsView';

type AppTab = 'overview' | 'quiz' | 'news' | 'reference' | 'settings';

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'overview', label: '概要・模試' },
  { id: 'quiz', label: '問題演習' },
  { id: 'news', label: '時事ニュース' },
  { id: 'reference', label: '論点・分析' },
  { id: 'settings', label: '設定・同期' },
];

export const App: React.FC = () => {
  const [tab, setTab] = useState<AppTab>('overview');
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [customNews, setCustomNews] = useState<NewsItem[]>(() => loadCustomNews());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<string>('ローカル保存');
  const [highlightedFactId, setHighlightedFactId] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
  }, [theme]);

  const queueCloudSave = useCallback(
    (nextProgress: UserProgress, currentUser: User | null) => {
      if (!currentUser) return;
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      setSyncStatus('同期中...');
      syncTimerRef.current = window.setTimeout(async () => {
        try {
          await saveProgressToCloud(currentUser.uid, nextProgress);
          setSyncStatus('同期済み');
        } catch {
          setSyncStatus('同期保留（オフライン）');
        }
      }, 600);
    },
    []
  );

  const applyProgress = useCallback(
    (next: UserProgress) => {
      saveProgress(next);
      setProgress(next);
      queueCloudSave(next, user);
    },
    [user, queueCloudSave]
  );

  useEffect(() => {
    const validIds = ALL_QUIZZES.map((q) => q.id);
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = onAuthStatusChange(async (u) => {
      setUser(u);
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }
      if (!u) {
        setSyncStatus('ローカル保存');
        return;
      }
      setSyncStatus('同期確認中...');
      try {
        const cloud = await fetchProgressFromCloud(u.uid);
        const local = loadProgress();
        if (cloud) {
          const merged = mergeUserProgress(local, cloud, validIds);
          saveProgress(merged);
          setProgress(merged);
          await saveProgressToCloud(u.uid, merged);
        } else {
          await saveProgressToCloud(u.uid, local);
        }
        setSyncStatus('同期済み');
        unsubCloud = subscribeToCloudProgress(u.uid, (cloudNext) => {
          const merged = mergeUserProgress(loadProgress(), cloudNext, validIds);
          saveProgress(merged);
          setProgress(merged);
          setSyncStatus('同期済み');
        });
      } catch {
        setSyncStatus('同期エラー');
      }
    });
    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, []);

  const handleForceSync = async () => {
    if (!user) return;
    setSyncStatus('同期中...');
    const validIds = ALL_QUIZZES.map((q) => q.id);
    const cloud = await fetchProgressFromCloud(user.uid);
    const local = loadProgress();
    const merged = cloud ? mergeUserProgress(local, cloud, validIds) : local;
    saveProgress(merged);
    setProgress(merged);
    await saveProgressToCloud(user.uid, merged);
    setSyncStatus('同期済み');
  };

  const buildSessionForMode = (mode: QuizMode, category?: string): ResumeSession | null => {
    const today = getTodayString();
    let list: QuizQuestion[] = [];
    if (mode === 'daily30') {
      list = getDailyThirtyQuizzes(ALL_QUIZZES, today, progress);
    } else if (mode === 'unattempted') {
      const unattempted = ALL_QUIZZES.filter((q) => !progress.history?.[q.id]);
      list = shuffleWithSeed(unattempted, Date.now()).slice(0, 30);
    } else if (mode === 'reviewWeak') {
      const weak = ALL_QUIZZES.filter(
        (q) => progress.history?.[q.id] && !progress.history[q.id].isFullyCorrect
      );
      list = shuffleWithSeed(weak, Date.now());
    } else if (mode === 'spacedRepetition') {
      const dueIds = new Set(
        Object.values(progress.spacedRepetition || {})
          .filter((i) => i.currentStage !== 'completed' && i.nextReviewDate && i.nextReviewDate <= today)
          .map((i) => i.quizId)
      );
      list = shuffleWithSeed(
        ALL_QUIZZES.filter((q) => dueIds.has(q.id)),
        Date.now()
      );
    } else if (mode === 'bookmark') {
      const bm = new Set(progress.bookmarks || []);
      list = ALL_QUIZZES.filter((q) => bm.has(q.id));
    } else if (mode === 'category' && category) {
      list = shuffleWithSeed(
        ALL_QUIZZES.filter((q) => q.category === category),
        Date.now()
      );
    } else if (mode === 'mockTest') {
      list = getMockTestQuizzes(ALL_QUIZZES);
    }

    if (list.length === 0) return null;
    const duration = 50 * 60;
    return {
      mode,
      category,
      quizIds: list.map((q) => q.id),
      currentIndex: 0,
      answers: {},
      timestamp: new Date().toISOString(),
      mockDeadline: mode === 'mockTest' ? Date.now() + duration * 1000 : undefined,
      mockDurationSeconds: mode === 'mockTest' ? duration : undefined,
    };
  };

  const startQuizMode = (mode: QuizMode, category?: string) => {
    const nextSession = buildSessionForMode(mode, category);
    if (!nextSession) {
      window.alert('該当する問題がありません。別のモードをお試しください。');
      return;
    }
    const nextProgress = saveActiveSession(nextSession, progress);
    setProgress(nextProgress);
    queueCloudSave(nextProgress, user);
    setTab('quiz');
  };

  const startSpecificQuizzes = (quizIds: string[], label: string) => {
    if (quizIds.length === 0) return;
    const nextSession: ResumeSession = {
      mode: 'dictionarySearch',
      category: label,
      quizIds,
      currentIndex: 0,
      answers: {},
      timestamp: new Date().toISOString(),
    };
    const nextProgress = saveActiveSession(nextSession, progress);
    setProgress(nextProgress);
    queueCloudSave(nextProgress, user);
    setTab('quiz');
  };

  const handleRecordAnswer = (quiz: QuizQuestion, userAnswers: OptionKey[], mode: QuizMode) => {
    const next = recordAnswer(quiz.id, quiz.category, userAnswers, quiz.correctAnswers, mode, progress);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleUpdateSession = (nextSession: ResumeSession) => {
    const next = saveActiveSession(nextSession, progress);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleExitSession = () => {
    const next = clearActiveSession(progress);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleCompleteMock = (record: MockHistoryRecord) => {
    let next = addMockHistory(record, progress);
    next = clearActiveSession(next);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleUpsertManualMock = (record: ManualMockRecord) => {
    const next = upsertManualMock(record, progress);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleDeleteManualMock = (id: string) => {
    const next = deleteManualMock(id, progress);
    setProgress(next);
    queueCloudSave(next, user);
  };

  const handleUpdateExamTarget = (examTarget: ExamTarget) => {
    applyProgress({ ...progress, examTarget });
  };

  const handleAddNews = (item: NewsItem) => {
    const updated = [item, ...customNews];
    setCustomNews(updated);
    saveCustomNews(updated);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* ヘッダー題字バー */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-serif-jp text-lg sm:text-xl font-bold tracking-tight">
              ニュース検定 総合学習帳
            </h1>
            <span className="hidden sm:inline text-xs text-[var(--dim)]">
              時事整理・過去演習・模試記録
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--dim)]">{syncStatus}</span>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="p-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              aria-label="配色テーマ切替"
              title="配色テーマ切替"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* タブナビゲーション */}
        <nav className="max-w-5xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto border-t border-[var(--border)]">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] text-[var(--text)] font-bold'
                    : 'border-transparent text-[var(--dim)] hover:text-[var(--text)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* メインコンテンツ */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {tab === 'overview' && (
          <OverviewView
            progress={progress}
            onStartQuiz={startQuizMode}
            onResumeSession={() => setTab('quiz')}
            onDiscardSession={handleExitSession}
            onUpsertManualMock={handleUpsertManualMock}
            onDeleteManualMock={handleDeleteManualMock}
            onUpdateExamTarget={handleUpdateExamTarget}
            onOpenNews={() => setTab('news')}
          />
        )}

        {tab === 'quiz' && (
          <QuizView
            progress={progress}
            session={progress.activeSession}
            onStartMode={startQuizMode}
            onUpdateSession={handleUpdateSession}
            onRecordAnswer={handleRecordAnswer}
            onToggleBookmark={(id) => {
              const next = toggleQuizBookmark(id, progress);
              setProgress(next);
              queueCloudSave(next, user);
            }}
            onCompleteMock={handleCompleteMock}
            onExitSession={handleExitSession}
            onJumpToFact={(fid) => {
              setHighlightedFactId(fid);
              setTab('reference');
            }}
          />
        )}

        {tab === 'news' && (
          <NewsView
            progress={progress}
            customNews={customNews}
            onAddNews={handleAddNews}
            onToggleRead={(id) => {
              const next = toggleNewsRead(id, progress);
              setProgress(next);
              queueCloudSave(next, user);
            }}
            onToggleBookmark={(id) => {
              const next = toggleNewsBookmark(id, progress);
              setProgress(next);
              queueCloudSave(next, user);
            }}
            onPracticeCategory={(cat) => startQuizMode('category', cat)}
          />
        )}

        {tab === 'reference' && (
          <ReferenceView
            progress={progress}
            highlightedFactId={highlightedFactId}
            onClearHighlight={() => setHighlightedFactId(null)}
            onPracticeQuizzes={startSpecificQuizzes}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            user={user}
            syncStatus={syncStatus}
            progress={progress}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onUpdateProgress={applyProgress}
            onForceSync={handleForceSync}
          />
        )}
      </main>
    </div>
  );
};
export default App;
