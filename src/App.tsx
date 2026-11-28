import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Moon, Sun } from 'lucide-react';
import {
  buildFactMap,
  buildQuizMap,
  findQuizByParam,
  loadAllFacts,
  loadAllQuizzes,
  loadCategoryQuizzes,
  loadDailyNewsIndex,
} from './data/dataLoader';
import {
  DailyNewsIndexItem,
  ExamTarget,
  FactItem,
  ManualMockRecord,
  MockHistoryRecord,
  OptionKey,
  QuizMode,
  QuizQuestion,
  ResumeSession,
  SyncStatusInfo,
  UserProgress,
} from './types/app';
import { getDailyThirtyQuizzes, getMockTestQuizzes, shuffleWithSeed } from './utils/prng';
import {
  cleanOrphanProgress,
  clearActiveSession,
  commitAnswerAndSession,
  commitMockTestCompletion,
  deleteManualMock,
  getDefaultProgress,
  getTodayString,
  loadProgress,
  loadThemePreference,
  resetSpacedRepetition,
  saveActiveSession,
  saveProgress,
  saveThemePreference,
  toggleNewsBookmark,
  toggleNewsRead,
  toggleQuizBookmark,
  upsertManualMock,
} from './utils/storage';
import {
  fetchProgressFromCloud,
  flushCloudSync,
  forceOverwriteCloud,
  getSyncStatus,
  mergeUserProgress,
  onAuthStatusChange,
  saveProgressToCloud,
  scheduleCloudSync,
  setSyncStateDirect,
  subscribeSyncStatus,
  subscribeToCloudProgress,
} from './services/firebaseSync';
import { OverviewView } from './components/OverviewView';
import { QuizView } from './components/QuizView';
import { DailyNewsView } from './components/DailyNewsView';
import { ReferenceView } from './components/ReferenceView';
import { SettingsView } from './components/SettingsView';
import { QuizPermalinkView } from './components/QuizPermalinkView';
import { LegalPageType, LegalView } from './components/LegalView';

type AppTab = 'overview' | 'quiz' | 'reference' | 'settings' | 'news';

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'overview', label: '概要・模試' },
  { id: 'quiz', label: '問題演習' },
  { id: 'reference', label: '論点・分析' },
  { id: 'settings', label: '設定・同期' },
  { id: 'news', label: '日刊時事' },
];

export const App: React.FC = () => {
  const [tab, setTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      if (p.get('news')) return 'news';
    }
    return 'overview';
  });
  const [legalPage, setLegalPage] = useState<LegalPageType | null>(null);
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const progressRef = useRef<UserProgress>(progress);
  progressRef.current = progress;
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [user, setUser] = useState<User | null>(null);
  const [syncInfo, setSyncInfo] = useState<SyncStatusInfo>(() => getSyncStatus());
  const [highlightedFactId, setHighlightedFactId] = useState<string | null>(null);
  const [quizPaused, setQuizPaused] = useState<boolean>(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const [quizzes, setQuizzes] = useState<QuizQuestion[]>([]);
  const [facts, setFacts] = useState<FactItem[]>([]);
  const [dailyNewsIndex, setDailyNewsIndex] = useState<DailyNewsIndexItem[]>([]);
  const [selectedNewsDate, setSelectedNewsDate] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('news');
    }
    return null;
  });
  const [newsViewMode, setNewsViewMode] = useState<'issue' | 'archive'>('issue');
  const [quizzesLoading, setQuizzesLoading] = useState<boolean>(true);
  const [factsLoading, setFactsLoading] = useState<boolean>(true);
  const [newsLoading, setNewsLoading] = useState<boolean>(true);
  const [permalinkParam, setPermalinkParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('q') || params.get('quizId');
  });

  const quizMap = useMemo(() => buildQuizMap(quizzes), [quizzes]);
  const factMap = useMemo(() => buildFactMap(facts), [facts]);

  const permalinkTarget = useMemo(() => {
    if (!permalinkParam || quizzes.length === 0) return null;
    return findQuizByParam(quizzes, permalinkParam);
  }, [permalinkParam, quizzes]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    return subscribeSyncStatus(setSyncInfo);
  }, []);

  // バックグラウンドでクイズ・論点データを遅延取得
  useEffect(() => {
    let active = true;
    loadAllQuizzes()
      .then((list) => {
        if (!active) return;
        setQuizzes(list);
        setQuizzesLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setQuizzesLoading(false);
        setNoticeBanner(err instanceof Error ? err.message : '問題データの読み込みに失敗しました');
      });

    loadAllFacts()
      .then((list) => {
        if (!active) return;
        setFacts(list);
        setFactsLoading(false);
      })
      .catch(() => {
        if (active) setFactsLoading(false);
      });

    loadDailyNewsIndex()
      .then((list) => {
        if (!active) return;
        setDailyNewsIndex(list);
        setNewsLoading(false);
      })
      .catch(() => {
        if (active) setNewsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!noticeBanner) return;
    const t = setTimeout(() => setNoticeBanner(null), 5000);
    return () => clearTimeout(t);
  }, [noticeBanner]);

  const validIdsRef = useRef<string[] | undefined>(undefined);
  validIdsRef.current = quizzes.length > 0 ? quizzes.map((q) => q.id) : undefined;

  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    const unsubAuth = onAuthStatusChange(async (u) => {
      setUser(u);
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }
      if (!u) {
        setSyncStateDirect({ state: 'idle', pendingCount: 0, lastError: undefined });
        return;
      }
      setSyncStateDirect({ state: 'syncing' });
      try {
        const cloud = await fetchProgressFromCloud(u.uid);
        const local = loadProgress();
        if (cloud) {
          const merged = mergeUserProgress(local, cloud, validIdsRef.current);
          saveProgress(merged);
          setProgress(merged);
          await saveProgressToCloud(u.uid, merged);
        } else {
          await saveProgressToCloud(u.uid, local);
        }
        setSyncStateDirect({
          state: 'synced',
          pendingCount: 0,
          lastSyncedAt: new Date().toISOString(),
          lastError: undefined,
        });
        unsubCloud = subscribeToCloudProgress(u.uid, (cloudNext) => {
          setProgress((prev) => {
            const merged = mergeUserProgress(prev, cloudNext, validIdsRef.current);
            saveProgress(merged);
            return merged;
          });
          setSyncStateDirect({ state: 'synced', pendingCount: 0 });
        });
      } catch (err) {
        setSyncStateDirect({
          state: 'error',
          lastError: err instanceof Error ? err.message : '初回同期に失敗しました',
        });
      }
    });
    return () => {
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, []);

  const syncAfterUpdate = useCallback(
    (next: UserProgress, currentUser: User | null) => {
      if (currentUser) scheduleCloudSync(currentUser.uid, next);
    },
    []
  );

  const applyProgress = useCallback(
    (next: UserProgress) => {
      saveProgress(next);
      setProgress(next);
      syncAfterUpdate(next, user);
    },
    [user, syncAfterUpdate]
  );

  const handleForceSync = async () => {
    if (!user) return;
    await flushCloudSync();
    setSyncStateDirect({ state: 'syncing' });
    try {
      const cloud = await fetchProgressFromCloud(user.uid);
      const local = loadProgress();
      const merged = cloud ? mergeUserProgress(local, cloud, validIdsRef.current) : local;
      saveProgress(merged);
      setProgress(merged);
      await forceOverwriteCloud(user.uid, merged);
    } catch (err) {
      setSyncStateDirect({
        state: 'error',
        lastError: err instanceof Error ? err.message : '同期に失敗しました',
      });
    }
  };

  const handleResetProgress = async () => {
    const def = getDefaultProgress();
    saveProgress(def);
    setProgress(def);
    setQuizPaused(false);
    if (user) {
      await forceOverwriteCloud(user.uid, def);
    }
    setNoticeBanner('学習記録を初期化しました。');
  };

  const ensureQuizzesLoaded = async (category?: string): Promise<QuizQuestion[]> => {
    if (quizzes.length > 0) return quizzes;
    if (category) {
      const catList = await loadCategoryQuizzes(category);
      const full = await loadAllQuizzes();
      setQuizzes(full);
      setQuizzesLoading(false);
      return catList.length > 0 ? full : catList;
    }
    const full = await loadAllQuizzes();
    setQuizzes(full);
    setQuizzesLoading(false);
    return full;
  };

  const startQuizMode = async (mode: QuizMode, category?: string, maxCount?: number) => {
    const pool = await ensureQuizzesLoaded(category);
    const today = getTodayString();
    let list: QuizQuestion[] = [];

    if (mode === 'daily30') {
      list = getDailyThirtyQuizzes(pool, today, progress);
    } else if (mode === 'unattempted') {
      const unattempted = pool.filter((q) => !progress.history?.[q.id]);
      list = shuffleWithSeed(unattempted, Date.now());
      if (maxCount && maxCount > 0) list = list.slice(0, maxCount);
    } else if (mode === 'reviewWeak') {
      const weak = pool.filter(
        (q) => progress.history?.[q.id] && !progress.history[q.id].isFullyCorrect
      );
      list = shuffleWithSeed(weak, Date.now());
      if (maxCount && maxCount > 0) list = list.slice(0, maxCount);
    } else if (mode === 'spacedRepetition') {
      const dueIds = new Set(
        Object.values(progress.spacedRepetition || {})
          .filter((i) => i.currentStage !== 'completed' && i.nextReviewDate && i.nextReviewDate <= today)
          .map((i) => i.quizId)
      );
      list = shuffleWithSeed(
        pool.filter((q) => dueIds.has(q.id)),
        Date.now()
      );
      if (maxCount && maxCount > 0) list = list.slice(0, maxCount);
    } else if (mode === 'bookmark') {
      const bm = new Set(progress.bookmarks || []);
      list = pool.filter((q) => bm.has(q.id));
      if (maxCount && maxCount > 0) list = list.slice(0, maxCount);
    } else if (mode === 'category' && category) {
      list = shuffleWithSeed(
        pool.filter((q) => q.category === category),
        Date.now()
      );
      if (maxCount && maxCount > 0) list = list.slice(0, maxCount);
    } else if (mode === 'mockTest') {
      list = getMockTestQuizzes(pool);
    }

    if (list.length === 0) {
      setNoticeBanner('該当する問題がありません。別のモードをお試しください。');
      return;
    }

    const duration = 50 * 60;
    const nowIso = new Date().toISOString();
    const nextSession: ResumeSession = {
      mode,
      category,
      quizIds: list.map((q) => q.id),
      currentIndex: 0,
      answers: {},
      timestamp: nowIso,
      startedAt: nowIso,
      shuffleSeed: Date.now() % 1_000_000,
      mockDeadline: mode === 'mockTest' ? Date.now() + duration * 1000 : undefined,
      mockDurationSeconds: mode === 'mockTest' ? duration : undefined,
    };

    setProgress((prev) => {
      const next = saveActiveSession(nextSession, prev);
      syncAfterUpdate(next, user);
      return next;
    });
    setQuizPaused(false);
    setTab('quiz');
  };

  const handleStartQuickTrial = async () => {
    await startQuizMode('unattempted', undefined, 5);
  };

  const startSpecificQuizzes = (quizIds: string[], label: string, mode: QuizMode = 'dictionarySearch') => {
    if (quizIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const nextSession: ResumeSession = {
      mode,
      category: label,
      quizIds,
      currentIndex: 0,
      answers: {},
      timestamp: nowIso,
      startedAt: nowIso,
      shuffleSeed: Date.now() % 1_000_000,
    };
    setProgress((prev) => {
      const next = saveActiveSession(nextSession, prev);
      syncAfterUpdate(next, user);
      return next;
    });
    setQuizPaused(false);
    setTab('quiz');
  };

  const handleCommitAnswer = (
    quiz: QuizQuestion,
    userAnswers: OptionKey[],
    updatedSession: ResumeSession,
    mode: QuizMode,
    isRetry: boolean
  ) => {
    setProgress((prev) => {
      const next = commitAnswerAndSession(prev, quiz, userAnswers, updatedSession, mode, {
        isRetry,
      });
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const handleUpdateSession = (nextSession: ResumeSession) => {
    setProgress((prev) => {
      const next = saveActiveSession(nextSession, prev);
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const handleDiscardSession = () => {
    setQuizPaused(false);
    setProgress((prev) => {
      const next = clearActiveSession(prev);
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const handleCompleteMock = (session: ResumeSession): MockHistoryRecord => {
    const res = commitMockTestCompletion(
      progressRef.current,
      session,
      quizMap,
      progressRef.current.mockPassThreshold || 70
    );
    progressRef.current = res.progress;
    setProgress(res.progress);
    syncAfterUpdate(res.progress, user);
    setQuizPaused(false);
    return res.record;
  };

  const handleUpsertManualMock = (record: ManualMockRecord) => {
    setProgress((prev) => {
      const next = upsertManualMock(record, prev);
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const handleDeleteManualMock = (id: string) => {
    setProgress((prev) => {
      const next = deleteManualMock(id, prev);
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const handleUpdateExamTarget = (examTarget: ExamTarget) => {
    setProgress((prev) => {
      const next = { ...prev, examTarget };
      saveProgress(next);
      syncAfterUpdate(next, user);
      return next;
    });
  };

  const headerSyncLabel = !user
    ? 'ローカル保存'
    : syncInfo.state === 'syncing'
      ? '同期中...'
      : syncInfo.state === 'pending'
        ? `未送信 ${syncInfo.pendingCount}件`
        : syncInfo.state === 'error'
          ? '同期保留'
          : '同期済み';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* ヘッダー題字バー */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <button
              type="button"
              onClick={() => {
                setLegalPage(null);
                setTab('overview');
              }}
              className="font-serif-jp text-lg sm:text-xl font-bold tracking-tight text-left cursor-pointer"
            >
              ニュース検定 総合学習帳
            </button>
            <span className="hidden sm:inline text-xs text-[var(--dim)]">
              演習・論点辞書・模試記録
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--dim)]">{headerSyncLabel}</span>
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
        {!permalinkTarget && !legalPage && (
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
        )}
      </header>

      {/* メインコンテンツ */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {noticeBanner && (
          <div className="mb-5 px-4 py-2.5 border border-[var(--border-strong)] bg-[var(--surface)] rounded-[4px] text-xs flex items-center justify-between gap-2">
            <span>{noticeBanner}</span>
            <button
              type="button"
              onClick={() => setNoticeBanner(null)}
              className="text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
            >
              閉じる
            </button>
          </div>
        )}

        {legalPage ? (
          <LegalView
            page={legalPage}
            onSelectPage={setLegalPage}
            onClose={() => setLegalPage(null)}
          />
        ) : permalinkParam && quizzesLoading ? (
          <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 text-sm text-[var(--dim)]">
            問題を読み込んでいます...
          </div>
        ) : permalinkTarget ? (
          <QuizPermalinkView
            quiz={permalinkTarget.quiz}
            sequentialNumber={permalinkTarget.sequentialNumber}
            categoryNumber={permalinkTarget.categoryNumber}
            factMap={factMap}
            onGoHome={() => {
              const cleanUrl = `${window.location.origin}${window.location.pathname}`;
              window.history.pushState({}, '', cleanUrl);
              setPermalinkParam(null);
              setTab('overview');
            }}
            onJumpToFact={(fid) => {
              const cleanUrl = `${window.location.origin}${window.location.pathname}`;
              window.history.pushState({}, '', cleanUrl);
              setPermalinkParam(null);
              setHighlightedFactId(fid);
              setTab('reference');
            }}
          />
        ) : (
          <>
            {tab === 'overview' && (
              <OverviewView
                progress={progress}
                dailyNewsIndex={dailyNewsIndex}
                onStartQuiz={(m, c, max) => void startQuizMode(m, c, max)}
                onStartQuickTrial={() => void handleStartQuickTrial()}
                onOpenNewsPage={(mode, date) => {
                  if (date) setSelectedNewsDate(date);
                  setNewsViewMode(mode);
                  setTab('news');
                }}
                onResumeSession={() => {
                  setQuizPaused(false);
                  setTab('quiz');
                }}
                onDiscardSession={handleDiscardSession}
                onUpsertManualMock={handleUpsertManualMock}
                onDeleteManualMock={handleDeleteManualMock}
                onUpdateExamTarget={handleUpdateExamTarget}
              />
            )}

            {tab === 'quiz' && (
              <QuizView
                progress={progress}
                quizzes={quizzes}
                quizMap={quizMap}
                factMap={factMap}
                quizzesLoading={quizzesLoading}
                session={progress.activeSession}
                paused={quizPaused}
                onStartMode={(m, c, max) => void startQuizMode(m, c, max)}
                onResumePaused={() => setQuizPaused(false)}
                onPauseSession={() => setQuizPaused(true)}
                onDiscardSession={handleDiscardSession}
                onCommitAnswer={handleCommitAnswer}
                onUpdateSession={handleUpdateSession}
                onToggleBookmark={(id) => {
                  setProgress((prev) => {
                    const next = toggleQuizBookmark(id, prev);
                    syncAfterUpdate(next, user);
                    return next;
                  });
                }}
                onCompleteMock={handleCompleteMock}
                onJumpToFact={(fid) => {
                  setHighlightedFactId(fid);
                  setTab('reference');
                }}
              />
            )}

            {tab === 'news' && (
              <DailyNewsView
                indexList={dailyNewsIndex}
                indexLoading={newsLoading}
                selectedDate={selectedNewsDate}
                viewMode={newsViewMode}
                quizzes={quizzes}
                progress={progress}
                onSelectIssue={(date) => setSelectedNewsDate(date)}
                onChangeViewMode={(mode) => setNewsViewMode(mode)}
                onToggleRead={(id) => {
                  setProgress((prev) => {
                    const next = toggleNewsRead(id, prev);
                    syncAfterUpdate(next, user);
                    return next;
                  });
                }}
                onToggleBookmark={(id) => {
                  setProgress((prev) => {
                    const next = toggleNewsBookmark(id, prev);
                    syncAfterUpdate(next, user);
                    return next;
                  });
                }}
                onPracticeRelated={(ids, label) =>
                  startSpecificQuizzes(ids, label, 'newsRelated')
                }
              />
            )}

            {tab === 'reference' && (
              <ReferenceView
                progress={progress}
                quizzes={quizzes}
                quizMap={quizMap}
                facts={facts}
                loading={quizzesLoading || factsLoading}
                highlightedFactId={highlightedFactId}
                onClearHighlight={() => setHighlightedFactId(null)}
                onPracticeQuizzes={startSpecificQuizzes}
                onResetQuizProgress={(qid) => {
                  setProgress((prev) => {
                    const next = resetSpacedRepetition(qid, prev);
                    syncAfterUpdate(next, user);
                    return next;
                  });
                }}
                onCleanOrphanData={() => {
                  const ids = quizzes.map((q) => q.id);
                  if (ids.length === 0) return 0;
                  const res = cleanOrphanProgress(ids, progressRef.current);
                  if (res.cleanedCount > 0) {
                    progressRef.current = res.progress;
                    setProgress(res.progress);
                    syncAfterUpdate(res.progress, user);
                  }
                  return res.cleanedCount;
                }}
              />
            )}

            {tab === 'settings' && (
              <SettingsView
                user={user}
                syncInfo={syncInfo}
                progress={progress}
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onUpdateProgress={applyProgress}
                onForceSync={handleForceSync}
                onResetProgress={handleResetProgress}
              />
            )}
          </>
        )}
      </main>

      {/* フッター */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--dim)]">
          <span>ニュース検定 総合学習帳（個人制作・非公式学習ツール）</span>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => setLegalPage('about')}
              className="hover:text-[var(--text)] hover:underline cursor-pointer"
            >
              このサイトについて
            </button>
            <button
              type="button"
              onClick={() => setLegalPage('privacy')}
              className="hover:text-[var(--text)] hover:underline cursor-pointer"
            >
              プライバシーポリシー
            </button>
            <button
              type="button"
              onClick={() => setLegalPage('disclaimer')}
              className="hover:text-[var(--text)] hover:underline cursor-pointer"
            >
              免責事項・利用規約
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
