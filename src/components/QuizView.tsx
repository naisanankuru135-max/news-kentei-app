import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Clock, Copy, Flag, Printer, RotateCcw, StickyNote } from 'lucide-react';
import { ALL_CATEGORIES, TOTAL_QUIZ_COUNT } from '../data/dataLoader';
import {
  FactItem,
  MockHistoryRecord,
  OptionKey,
  QuizMode,
  QuizQuestion,
  ResumeSession,
  StudyCourseId,
  UserProgress,
} from '../types/app';
import { AiConfig } from '../services/aiService';
import { shuffleWithSeed } from '../utils/prng';
import { isAnswerFullyCorrect } from '../utils/storage';
import {
  DEFAULT_STUDY_COURSE,
  EXAM_TAG_LABELS,
  GRADE_LABELS,
  STUDY_COURSES,
  computeCourseAndGlobalStats,
  filterQuizzesByCourse,
} from '../utils/studyCourses';
import { AdSlot } from './AdSlot';
import { AiQuizTutorPanel } from './AiQuizTutorPanel';

interface QuizViewProps {
  progress: UserProgress;
  quizzes: QuizQuestion[];
  quizMap: Map<string, QuizQuestion>;
  factMap: Map<string, FactItem>;
  quizzesLoading: boolean;
  session: ResumeSession | null;
  paused: boolean;
  aiConfig: AiConfig;
  onStartMode: (mode: QuizMode, category?: string, maxCount?: number) => void;
  onChangeStudyCourse: (course: StudyCourseId) => void;
  onResumePaused: () => void;
  onPauseSession: () => void;
  onDiscardSession: () => void;
  onCommitAnswer: (
    quiz: QuizQuestion,
    userAnswers: OptionKey[],
    updatedSession: ResumeSession,
    mode: QuizMode,
    isRetry: boolean
  ) => void;
  onUpdateSession: (next: ResumeSession) => void;
  onToggleBookmark: (quizId: string) => void;
  onCompleteMock: (session: ResumeSession) => MockHistoryRecord;
  onJumpToFact: (factId: string) => void;
  onSaveNote: (quizId: string, text: string) => void;
  onReportQuiz: (quiz: QuizQuestion) => void;
  onOpenAiSettings: () => void;
}

const MODE_LABELS: Record<QuizMode, string> = {
  daily30: '今日の演習',
  unattempted: '未解答ランダム',
  mockTest: '本番模試（40問・50分）',
  reviewWeak: '苦手問題復習',
  category: '分野別演習',
  spacedRepetition: '忘却曲線復習',
  dictionarySearch: '論点別演習',
  bookmark: 'ブックマーク演習',
  dailyHistory: '日別履歴の再演習',
  stageReview: 'ステージ別演習',
  newsRelated: '時事ニュース関連演習',
};

interface NormalSessionSummary {
  mode: QuizMode;
  category?: string;
  total: number;
  correctCount: number;
  accuracy: number;
  incorrectIds: string[];
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const QuizView: React.FC<QuizViewProps> = ({
  progress,
  quizzes,
  quizMap,
  factMap,
  quizzesLoading,
  session,
  paused,
  aiConfig,
  onStartMode,
  onChangeStudyCourse,
  onResumePaused,
  onPauseSession,
  onDiscardSession,
  onCommitAnswer,
  onUpdateSession,
  onToggleBookmark,
  onCompleteMock,
  onJumpToFact,
  onSaveNote,
  onReportQuiz,
  onOpenAiSettings,
}) => {
  const [selected, setSelected] = useState<OptionKey[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [isRetryMode, setIsRetryMode] = useState(false);
  const [mockSummary, setMockSummary] = useState<MockHistoryRecord | null>(null);
  const [normalSummary, setNormalSummary] = useState<NormalSessionSummary | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [questionCount, setQuestionCount] = useState<number>(30); // 0 = 全問
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const timeoutHandledRef = useRef<string | null>(null);

  const currentQuiz = useMemo(() => {
    if (!session) return null;
    const qId = session.quizIds[session.currentIndex];
    return qId ? quizMap.get(qId) || null : null;
  }, [session, quizMap]);

  const displayedOptions = useMemo(() => {
    if (!currentQuiz) return [];
    if (progress.shuffleOptions === false) return currentQuiz.options;
    const idHash = currentQuiz.id
      .split('')
      .reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 1), 0);
    const seed = (session?.shuffleSeed || 2026) + idHash;
    return shuffleWithSeed(currentQuiz.options, seed);
  }, [currentQuiz, progress.shuffleOptions, session?.shuffleSeed]);

  useEffect(() => {
    setNowMs(Date.now());
    setConfirmDiscard(false);
    setIsRetryMode(false);
    if (!session || !currentQuiz) {
      setSelected([]);
      setRevealed(false);
      return;
    }
    const saved = session.answers[currentQuiz.id] || [];
    setSelected(saved);
    setRevealed(session.mode !== 'mockTest' && saved.length > 0);
    const existingNote = progress.quizNotes?.[currentQuiz.id]?.text || '';
    setNoteDraft(existingNote);
    setNoteOpen(Boolean(existingNote));
    setNoteSaved(false);
  }, [session?.currentIndex, currentQuiz?.id, session?.mode]);

  useEffect(() => {
    if (!session || paused || session.mode !== 'mockTest' || !session.mockDeadline || mockSummary) {
      return;
    }
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [session?.mode, session?.mockDeadline, paused, mockSummary]);

  const finishMockTest = (targetSession: ResumeSession) => {
    const record = onCompleteMock(targetSession);
    setMockSummary(record);
  };

  // 模試制限時間切れ時の自動採点
  useEffect(() => {
    if (
      !session ||
      paused ||
      session.mode !== 'mockTest' ||
      !session.mockDeadline ||
      mockSummary
    ) {
      return;
    }
    if (nowMs >= session.mockDeadline && timeoutHandledRef.current !== session.timestamp) {
      timeoutHandledRef.current = session.timestamp;
      finishMockTest(session);
    }
  }, [nowMs, session, paused, mockSummary]);

  // 正答が1つの問題でも常に複数選択（トグルON/OFF）を許可し、正答数の事前ネタバレを防ぐ
  const toggleOption = (key: OptionKey) => {
    if (revealed && session?.mode !== 'mockTest') return;
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirm = () => {
    if (!session || !currentQuiz || selected.length === 0) return;
    const nextAnswers = { ...session.answers, [currentQuiz.id]: [...selected] };
    const updatedSession: ResumeSession = {
      ...session,
      answers: nextAnswers,
      timestamp: new Date().toISOString(),
    };

    if (session.mode !== 'mockTest') {
      onCommitAnswer(currentQuiz, selected, updatedSession, session.mode, isRetryMode);
      setIsRetryMode(false);
      setRevealed(true);
    } else {
      handleNext(updatedSession);
    }
  };

  const finishNormalSession = (targetSession: ResumeSession) => {
    let correctCount = 0;
    const incorrectIds: string[] = [];
    for (const qId of targetSession.quizIds) {
      const q = quizMap.get(qId);
      if (!q) continue;
      const ans = targetSession.answers[qId] || [];
      if (isAnswerFullyCorrect(ans, q.correctAnswers)) {
        correctCount += 1;
      } else {
        incorrectIds.push(qId);
      }
    }
    const total = targetSession.quizIds.length;
    setNormalSummary({
      mode: targetSession.mode,
      category: targetSession.category,
      total,
      correctCount,
      accuracy: total > 0 ? Math.round((correctCount / total) * 100) : 0,
      incorrectIds,
    });
    onDiscardSession();
  };

  const handleNext = (overrideSession?: ResumeSession) => {
    const active = overrideSession || session;
    if (!active) return;
    if (active.currentIndex + 1 >= active.quizIds.length) {
      if (active.mode === 'mockTest') {
        finishMockTest(active);
      } else {
        finishNormalSession(active);
      }
      return;
    }
    onUpdateSession({
      ...active,
      currentIndex: active.currentIndex + 1,
      timestamp: new Date().toISOString(),
    });
  };

  const handlePrev = () => {
    if (!session || session.currentIndex <= 0) return;
    onUpdateSession({
      ...session,
      currentIndex: session.currentIndex - 1,
      timestamp: new Date().toISOString(),
    });
  };

  const handleCopyPermalink = async (quizId: string) => {
    const url = `${window.location.origin}${window.location.pathname}?q=${encodeURIComponent(quizId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(quizId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!session || paused || !currentQuiz || mockSummary || normalSummary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idxMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
      if (e.key in idxMap) {
        const opt = displayedOptions[idxMap[e.key]];
        if (opt) toggleOption(opt.key);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (session.mode !== 'mockTest' && revealed) handleNext();
        else if (selected.length > 0) handleConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (mockSummary) {
    const passThreshold = progress.mockPassThreshold || 70;
    return (
      <div className="space-y-5">
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-6">
          <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--dim)]">本番模試 採点結果</div>
              <h2 className="font-serif-jp text-2xl font-bold mt-1 tabular-nums">
                {mockSummary.score} / {mockSummary.total} 問正解（{mockSummary.accuracy}%）
              </h2>
            </div>
            <span
              className={`text-sm font-medium px-3 py-1 rounded-[4px] border ${
                mockSummary.passed
                  ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]'
                  : 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
              }`}
            >
              {mockSummary.passed
                ? `合格基準（${passThreshold}%）達成`
                : `合格基準（${passThreshold}%）まであと少し`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Object.entries(mockSummary.categoryStats).map(([cat, st]) => (
              <div key={cat} className="p-3 border border-[var(--border)] rounded-[4px] bg-[var(--bg)]">
                <div className="text-xs text-[var(--dim)]">{cat}</div>
                <div className="text-lg font-bold tabular-nums mt-0.5">
                  {st.correct} / {st.total}
                </div>
              </div>
            ))}
          </div>

          {mockSummary.incorrectIds.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">誤答した問題（{mockSummary.incorrectIds.length}問）</h3>
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[4px] max-h-72 overflow-y-auto">
                {mockSummary.incorrectIds.map((id) => {
                  const q = quizMap.get(id);
                  if (!q) return null;
                  return (
                    <div key={id} className="p-3 text-sm">
                      <div className="text-xs text-[var(--dim)]">
                        {q.category} ・ {q.sourceSection}
                      </div>
                      <div className="mt-0.5">{q.question}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="no-print flex flex-wrap gap-2 justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              結果を印刷 / PDF保存
            </button>
            {mockSummary.incorrectIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMockSummary(null);
                  onStartMode('reviewWeak', undefined, 0);
                }}
                className="px-4 py-2 text-sm border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
              >
                苦手復習へ進む
              </button>
            )}
            <button
              type="button"
              onClick={() => setMockSummary(null)}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
            >
              演習メニューへ戻る
            </button>
          </div>
        </div>
        <AdSlot placement="summary" />
      </div>
    );
  }

  if (normalSummary) {
    return (
      <div className="space-y-5">
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-5">
          <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--dim)]">
                {MODE_LABELS[normalSummary.mode]}
                {normalSummary.category ? `（${normalSummary.category}）` : ''} 完了
              </div>
              <h2 className="font-serif-jp text-2xl font-bold mt-1 tabular-nums">
                {normalSummary.correctCount} / {normalSummary.total} 問正解（{normalSummary.accuracy}%）
              </h2>
            </div>
          </div>

          {normalSummary.incorrectIds.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-bold">今回の誤答（{normalSummary.incorrectIds.length}問）</h3>
              <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[4px] max-h-72 overflow-y-auto">
                {normalSummary.incorrectIds.map((id) => {
                  const q = quizMap.get(id);
                  if (!q) return null;
                  return (
                    <div key={id} className="p-3 text-sm">
                      <div className="text-xs text-[var(--dim)]">
                        {q.category} ・ {q.sourceSection}
                      </div>
                      <div className="mt-0.5">{q.question}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--ok)] font-medium">全問正解です。</p>
          )}

          <div className="flex flex-wrap gap-2 justify-end">
            {normalSummary.incorrectIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setNormalSummary(null);
                  onStartMode('reviewWeak', undefined, 0);
                }}
                className="px-4 py-2 text-sm border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
              >
                誤答・苦手を復習
              </button>
            )}
            <button
              type="button"
              onClick={() => setNormalSummary(null)}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
            >
              演習メニューへ戻る
            </button>
          </div>
        </div>
        <AdSlot placement="summary" />
      </div>
    );
  }

  // セッション未開始、または一時中断中（メニュー表示）
  if (!session || paused || !currentQuiz) {
    const activeCourse = progress.studyCourse || DEFAULT_STUDY_COURSE;
    const courseQuizzes = filterQuizzesByCourse(quizzes, activeCourse);
    const courseStats = computeCourseAndGlobalStats(
      quizzes,
      progress,
      activeCourse,
      new Date().toISOString().slice(0, 10)
    );
    const bookmarkCount = (progress.bookmarks || []).length;
    const wrongCount = courseStats.courseWrong;
    const unattemptedCount = courseStats.courseUnattempted;

    return (
      <div className="space-y-6">
        {session && paused && (
          <div className="border border-[var(--border)] border-l-4 border-l-[var(--accent)] bg-[var(--surface)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[var(--accent)]">中断中のセッション</div>
              <div className="text-sm font-medium mt-0.5 tabular-nums">
                {MODE_LABELS[session.mode]}
                {session.category ? `（${session.category}）` : ''} — 第 {session.currentIndex + 1} 問 / {session.quizIds.length}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onResumePaused}
                className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
              >
                再開する
              </button>
              {!confirmDiscard ? (
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(true)}
                  className="px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] text-[var(--dim)] cursor-pointer"
                >
                  破棄
                </button>
              ) : (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onDiscardSession();
                    }}
                    className="px-2.5 py-2 text-xs bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
                  >
                    破棄する
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="px-2.5 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {quizzesLoading && quizzes.length === 0 && (
          <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 text-sm text-[var(--dim)]">
            問題データを読み込んでいます...
          </div>
        )}

        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
          {/* コース切替＋全問進捗モチベ表示 */}
          <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--dim)]">
                対象コース:{' '}
                <strong className="text-[var(--text)]">
                  {courseStats.courseMeta.label}（MAX {courseStats.courseTotal.toLocaleString()}問）
                </strong>
              </span>
              <span className="tabular-nums font-medium text-[var(--ok)]">
                全{courseStats.allTotal.toLocaleString()}問中 {courseStats.allSolved.toLocaleString()}問 解答済（{courseStats.allCoveragePct}%）
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {STUDY_COURSES.map((c) => {
                const active = activeCourse === c.id;
                const count =
                  quizzes.length > 0 ? filterQuizzesByCourse(quizzes, c.id).length : c.fallbackTotal;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onChangeStudyCourse(c.id)}
                    className={`px-2.5 py-1 border rounded-[4px] cursor-pointer tabular-nums ${
                      active
                        ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {c.shortLabel}（{count}）
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <h2 className="font-serif-jp text-xl font-bold">演習モードを選択</h2>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--dim)] mr-1">出題数:</span>
              {[
                { label: '10問', value: 10 },
                { label: '20問', value: 20 },
                { label: '30問', value: 30 },
                { label: '全問', value: 0 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setQuestionCount(opt.value)}
                  className={`px-2.5 py-1 border rounded-[4px] cursor-pointer tabular-nums ${
                    questionCount === opt.value
                      ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                      : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onStartMode('daily30')}
              className="text-left p-4 border border-[var(--accent)] bg-[var(--accent-soft)]/50 rounded-[4px] hover:bg-[var(--accent-soft)] cursor-pointer"
            >
              <div className="font-bold text-sm text-[var(--accent)]">今日の{progress.dailyGoal || 30}問</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                未習問題と復習期日問題をバランスよく出題
              </div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('spacedRepetition', undefined, questionCount)}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">忘却曲線復習</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                1日・3日・1週・2週・1ヶ月間隔の期日到来問題
              </div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('reviewWeak', undefined, questionCount)}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">苦手克服（{wrongCount}問）</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                直近で誤答・部分正解だった問題を集中的に復習
              </div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('unattempted', undefined, questionCount)}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">未解答ランダム（{unattemptedCount}問）</div>
              <div className="text-xs text-[var(--dim)] mt-1">まだ一度も解いていない問題から出題</div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('bookmark', undefined, questionCount)}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">ブックマーク（{bookmarkCount}問）</div>
              <div className="text-xs text-[var(--dim)] mt-1">保存した重要問題をまとめて確認</div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('mockTest')}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">本番形式 模擬試験</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                {courseStats.courseMeta.shortLabel}範囲から40問・制限時間50分で実力測定
              </div>
            </button>
          </div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
          <h3 className="font-serif-jp text-base font-bold">
            分野別に出題（{courseStats.courseMeta.shortLabel}対象・{courseStats.courseTotal || TOTAL_QUIZ_COUNT}問）
          </h3>
          <div className="flex flex-wrap gap-2">
            {ALL_CATEGORIES.map((cat) => {
              const count =
                quizzes.length > 0
                  ? courseQuizzes.filter((q) => q.category === cat).length
                  : courseStats.courseMeta.fallbackCategoryCounts[cat] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onStartMode('category', cat, questionCount)}
                  className="px-4 py-2 text-sm border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] rounded-[4px] cursor-pointer tabular-nums"
                >
                  {cat}（{count || '-'}）
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const isBookmarked = (progress.bookmarks || []).includes(currentQuiz.id);
  const remainingSec =
    session.mode === 'mockTest' && session.mockDeadline
      ? Math.max(0, Math.round((session.mockDeadline - nowMs) / 1000))
      : null;
  const isCorrect = isAnswerFullyCorrect(selected, currentQuiz.correctAnswers);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* セッション上部バー */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-[var(--border)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPauseSession}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            中断してメニューへ
          </button>
          {!confirmDiscard ? (
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              className="px-2 py-1.5 text-[var(--dim)] hover:text-[var(--accent)] cursor-pointer"
            >
              破棄
            </button>
          ) : (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onDiscardSession();
                }}
                className="px-2 py-1 bg-[var(--accent)] text-white rounded-[3px] cursor-pointer"
              >
                破棄確定
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="px-2 py-1 border border-[var(--border)] rounded-[3px] cursor-pointer"
              >
                取消
              </button>
            </span>
          )}
          <span className="text-[var(--dim)]">
            {MODE_LABELS[session.mode]}
            {session.category ? `（${session.category}）` : ''}
          </span>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          {remainingSec !== null && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)]">
              <Clock className="w-3.5 h-3.5" />
              残り {formatTimer(remainingSec)}
            </span>
          )}
          <span className="font-bold">
            第 {session.currentIndex + 1} 問 / {session.quizIds.length}
          </span>
        </div>
      </div>

      {/* 問題カード */}
      <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2 py-0.5 bg-[var(--surface-alt)] border border-[var(--border)] rounded-[3px] font-medium">
              {currentQuiz.category}
            </span>
            {currentQuiz.grade && (
              <span className="px-2 py-0.5 border border-[var(--info)]/40 bg-[var(--info-soft)]/50 text-[var(--info)] rounded-[3px] font-medium">
                {GRADE_LABELS[currentQuiz.grade]}
              </span>
            )}
            {(currentQuiz.examTags || []).map((tag) => (
              <span
                key={tag}
                className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[11px] text-[var(--dim)]"
              >
                {EXAM_TAG_LABELS[tag]}
              </span>
            ))}
            <span className="text-[var(--dim)]">{currentQuiz.sourceSection}</span>
          </div>
          <div className="no-print flex items-center gap-1.5">
            {session.mode !== 'mockTest' && (
              <button
                type="button"
                onClick={() => setNoteOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 border rounded-[4px] text-xs cursor-pointer ${
                  progress.quizNotes?.[currentQuiz.id]?.text
                    ? 'border-[var(--info)] text-[var(--info)] bg-[var(--info-soft)]/50'
                    : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                }`}
                title="自分用メモ"
              >
                <StickyNote className="w-3.5 h-3.5" />
                メモ
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCopyPermalink(currentQuiz.id)}
              className="inline-flex items-center gap-1 px-2 py-1.5 border border-[var(--border)] rounded-[4px] text-xs text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              title="この問題のURLをコピー"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedId === currentQuiz.id ? 'コピー済' : 'URL'}
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(currentQuiz.id)}
              className={`p-1.5 border rounded-[4px] cursor-pointer ${
                isBookmarked
                  ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
              }`}
              title="ブックマーク"
              aria-label="ブックマーク"
            >
              <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <h2 className="text-base sm:text-lg font-medium leading-relaxed text-[var(--text)]">
          {currentQuiz.question}
        </h2>

        <div className="space-y-2.5">
          {displayedOptions.map((opt, idx) => {
            const isPicked = selected.includes(opt.key);
            const isAns = currentQuiz.correctAnswers.includes(opt.key);
            let cls =
              'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]';
            if (revealed) {
              if (isAns) cls = 'border-[var(--ok)] bg-[var(--ok-soft)]';
              else if (isPicked && !isAns) cls = 'border-[var(--accent)] bg-[var(--accent-soft)]';
            } else if (isPicked) {
              cls = 'border-[var(--text)] bg-[var(--surface-alt)]';
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={revealed}
                onClick={() => toggleOption(opt.key)}
                aria-pressed={isPicked}
                className={`w-full text-left p-3.5 border rounded-[4px] transition-colors flex items-start gap-3 ${cls} ${
                  revealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="shrink-0 w-6 h-6 border border-[var(--border-strong)] rounded-[3px] flex items-center justify-center text-xs font-bold tabular-nums bg-[var(--surface)]">
                  {revealed && isAns ? (
                    <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                  ) : isPicked && !revealed ? (
                    <Check className="w-3.5 h-3.5 text-[var(--text)]" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="text-sm leading-relaxed flex-1">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {!revealed && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[var(--dim)]">
              該当する選択肢をすべて選択（1つ〜複数可・再タップで解除・キー 1〜4 / Enter）
            </span>
            <div className="flex items-center gap-2">
              {session.currentIndex > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] cursor-pointer"
                >
                  前の問題
                </button>
              )}
              <button
                type="button"
                disabled={selected.length === 0}
                onClick={handleConfirm}
                className="px-5 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
              >
                {session.mode === 'mockTest'
                  ? session.currentIndex + 1 >= session.quizIds.length
                    ? '模試を終了して採点'
                    : '回答して次へ'
                  : '回答を確定する'}
              </button>
            </div>
          </div>
        )}

        {/* 解説パネル */}
        {revealed && (
          <div className="pt-4 border-t border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`text-sm font-bold ${
                  isCorrect ? 'text-[var(--ok)]' : 'text-[var(--accent)]'
                }`}
              >
                {isCorrect ? '正解' : '不正解'}
                <span className="ml-2 font-normal text-xs text-[var(--dim)]">
                  （正答:{' '}
                  {displayedOptions
                    .map((o, idx) =>
                      currentQuiz.correctAnswers.includes(o.key) ? `肢${idx + 1}` : null
                    )
                    .filter(Boolean)
                    .join('・')}
                  ）
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelected([]);
                    setRevealed(false);
                    setIsRetryMode(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  解き直す
                </button>
                <button
                  type="button"
                  onClick={() => handleNext()}
                  className="inline-flex items-center gap-1 text-sm px-4 py-1.5 bg-[var(--text)] text-[var(--bg)] rounded-[4px] font-medium cursor-pointer"
                >
                  {session.currentIndex + 1 >= session.quizIds.length ? '演習を完了' : '次の問題'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 bg-[var(--surface-alt)] rounded-[4px] text-sm leading-relaxed">
              <div className="text-xs font-bold text-[var(--dim)] mb-1">全体解説</div>
              {currentQuiz.explanations.overall}
            </div>

            <div className="space-y-1.5 text-xs leading-relaxed">
              {displayedOptions.map((opt, idx) => {
                const detail = currentQuiz.explanations.details[opt.key];
                const isAns = currentQuiz.correctAnswers.includes(opt.key);
                return (
                  <div
                    key={opt.key}
                    className={`p-2.5 rounded-[4px] border ${
                      isAns
                        ? 'border-[var(--ok)]/50 bg-[var(--ok-soft)]/50'
                        : 'border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <span className="font-bold mr-1.5">
                      肢{idx + 1}（{isAns ? '正' : '誤'}）:
                    </span>
                    {detail}
                  </div>
                );
              })}
            </div>

            {currentQuiz.coveredFactIds && currentQuiz.coveredFactIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-[var(--dim)]">関連論点:</span>
                {currentQuiz.coveredFactIds.map((fid) => {
                  const fact = factMap.get(fid);
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => onJumpToFact(fid)}
                      className="text-xs px-2 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--info)] hover:border-[var(--info)] cursor-pointer"
                    >
                      {fact?.topic || fid}
                    </button>
                  );
                })}
              </div>
            )}

            <AiQuizTutorPanel
              quiz={currentQuiz}
              displayedOptions={displayedOptions}
              userAnswers={selected}
              relatedFacts={(currentQuiz.coveredFactIds || [])
                .map((fid) => factMap.get(fid))
                .filter((f): f is FactItem => Boolean(f))}
              aiConfig={aiConfig}
              existingNote={noteDraft}
              onSaveNote={(nextText) => {
                setNoteDraft(nextText);
                setNoteOpen(true);
                setNoteSaved(true);
                onSaveNote(currentQuiz.id, nextText);
              }}
              onOpenAiSettings={onOpenAiSettings}
            />

            <AdSlot placement="explanation" className="mt-2" />
          </div>
        )}

        {/* 自分用メモ（付箋）＆誤り報告 */}
        {session.mode !== 'mockTest' && (
          <div className="no-print pt-3 border-t border-[var(--border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNoteOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              >
                <StickyNote className="w-3.5 h-3.5" />
                {noteOpen ? '自分用メモを閉じる' : '自分用メモを開く'}
              </button>
              <button
                type="button"
                onClick={() => onReportQuiz(currentQuiz)}
                className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                この問題の誤字・内容を報告
              </button>
            </div>

            {noteOpen && (
              <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2">
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value);
                    setNoteSaved(false);
                  }}
                  placeholder="間違えた理由や関連キーワードをメモ（空欄保存で削除・同期対応）"
                  className="w-full px-2.5 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ok)]">{noteSaved ? '保存しました' : ''}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveNote(currentQuiz.id, noteDraft);
                      setNoteSaved(true);
                    }}
                    className="px-3 py-1 bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
                  >
                    メモを保存
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
};
