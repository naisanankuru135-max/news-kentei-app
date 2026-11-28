import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, ChevronLeft, ChevronRight, Clock, RotateCcw } from 'lucide-react';
import { FACT_MAP } from '../data/facts';
import { ALL_CATEGORIES, ALL_QUIZZES, QUIZ_MAP } from '../data/quizzes';
import {
  MockHistoryRecord,
  OptionKey,
  QuizMode,
  QuizQuestion,
  ResumeSession,
  UserProgress,
} from '../types/app';
import { shuffleWithSeed } from '../utils/prng';
import { isAnswerFullyCorrect } from '../utils/storage';

interface QuizViewProps {
  progress: UserProgress;
  session: ResumeSession | null;
  onStartMode: (mode: QuizMode, category?: string) => void;
  onUpdateSession: (next: ResumeSession) => void;
  onRecordAnswer: (
    quiz: QuizQuestion,
    userAnswers: OptionKey[],
    mode: QuizMode
  ) => void;
  onToggleBookmark: (quizId: string) => void;
  onCompleteMock: (record: MockHistoryRecord) => void;
  onExitSession: () => void;
  onJumpToFact: (factId: string) => void;
}

const MODE_LABELS: Record<QuizMode, string> = {
  daily30: '今日の演習',
  unattempted: '未解答ランダム',
  mockTest: '本番模試（45問・50分）',
  reviewWeak: '苦手問題復習',
  category: '分野別演習',
  spacedRepetition: '忘却曲線復習',
  dictionarySearch: '論点別演習',
  bookmark: 'ブックマーク演習',
};

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const QuizView: React.FC<QuizViewProps> = ({
  progress,
  session,
  onStartMode,
  onUpdateSession,
  onRecordAnswer,
  onToggleBookmark,
  onCompleteMock,
  onExitSession,
  onJumpToFact,
}) => {
  const [selected, setSelected] = useState<OptionKey[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [mockSummary, setMockSummary] = useState<MockHistoryRecord | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const currentQuiz = useMemo(() => {
    if (!session) return null;
    const qId = session.quizIds[session.currentIndex];
    return qId ? QUIZ_MAP.get(qId) || null : null;
  }, [session]);

  const displayedOptions = useMemo(() => {
    if (!currentQuiz) return [];
    if (progress.shuffleOptions === false) return currentQuiz.options;
    const seed =
      currentQuiz.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
      (session?.timestamp ? session.timestamp.length * 13 : 0);
    return shuffleWithSeed(currentQuiz.options, seed);
  }, [currentQuiz, progress.shuffleOptions, session?.timestamp]);

  useEffect(() => {
    if (!session || !currentQuiz) {
      setSelected([]);
      setRevealed(false);
      return;
    }
    const saved = session.answers[currentQuiz.id] || [];
    setSelected(saved);
    setRevealed(session.mode !== 'mockTest' && saved.length > 0);
  }, [session?.currentIndex, currentQuiz?.id, session?.mode]);

  useEffect(() => {
    if (!session || session.mode !== 'mockTest' || !session.mockDeadline || mockSummary) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [session?.mode, session?.mockDeadline, mockSummary]);

  const isMultiSelect = (currentQuiz?.correctAnswers.length || 1) > 1;

  const toggleOption = (key: OptionKey) => {
    if (revealed && session?.mode !== 'mockTest') return;
    if (isMultiSelect) {
      setSelected((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    } else {
      // 単一選択でも同じ選択肢を再タップで解除可能にする
      setSelected((prev) => (prev.length === 1 && prev[0] === key ? [] : [key]));
    }
  };

  const handleConfirm = () => {
    if (!session || !currentQuiz || selected.length === 0) return;
    const nextAnswers = { ...session.answers, [currentQuiz.id]: selected };
    const updatedSession: ResumeSession = {
      ...session,
      answers: nextAnswers,
      timestamp: new Date().toISOString(),
    };
    onUpdateSession(updatedSession);
    if (session.mode !== 'mockTest') {
      onRecordAnswer(currentQuiz, selected, session.mode);
      setRevealed(true);
    } else {
      handleNext(updatedSession);
    }
  };

  const finishMockTest = (targetSession: ResumeSession) => {
    let score = 0;
    const categoryStats: Record<string, { correct: number; total: number }> = {};
    const incorrectIds: string[] = [];

    for (const qId of targetSession.quizIds) {
      const q = QUIZ_MAP.get(qId);
      if (!q) continue;
      if (!categoryStats[q.category]) {
        categoryStats[q.category] = { correct: 0, total: 0 };
      }
      categoryStats[q.category].total += 1;

      const userAns = targetSession.answers[qId] || [];
      onRecordAnswer(q, userAns, 'mockTest');
      const ok = isAnswerFullyCorrect(userAns, q.correctAnswers);
      if (ok) {
        score += 1;
        categoryStats[q.category].correct += 1;
      } else {
        incorrectIds.push(qId);
      }
    }

    const total = targetSession.quizIds.length;
    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
    const duration = targetSession.mockDurationSeconds || 3000;
    const remaining = targetSession.mockDeadline
      ? Math.max(0, Math.round((targetSession.mockDeadline - Date.now()) / 1000))
      : 0;
    const elapsedSeconds = Math.max(1, duration - remaining);

    const todayStr = new Date().toISOString().slice(0, 10);
    const record: MockHistoryRecord = {
      id: `mock-${Date.now()}`,
      completedAt: new Date().toISOString(),
      date: todayStr,
      score,
      total,
      accuracy,
      elapsedSeconds,
      passed: accuracy >= 70,
      categoryStats,
      incorrectIds,
    };
    onCompleteMock(record);
    setMockSummary(record);
  };

  const handleNext = (overrideSession?: ResumeSession) => {
    const active = overrideSession || session;
    if (!active) return;
    if (active.currentIndex + 1 >= active.quizIds.length) {
      if (active.mode === 'mockTest') {
        finishMockTest(active);
      } else {
        onExitSession();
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

  useEffect(() => {
    if (!session || !currentQuiz || mockSummary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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
    return (
      <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-6">
        <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <div className="text-xs text-[var(--dim)]">本番模試 採点結果</div>
            <h2 className="font-serif-jp text-2xl font-bold mt-1">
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
            {mockSummary.passed ? '合格基準（70%）達成' : '合格基準まであと少し'}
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
                const q = QUIZ_MAP.get(id);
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

        <div className="flex flex-wrap gap-2 justify-end">
          {mockSummary.incorrectIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMockSummary(null);
                onStartMode('reviewWeak');
              }}
              className="px-4 py-2 text-sm border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
            >
              苦手復習へ進む
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMockSummary(null);
              onExitSession();
            }}
            className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
          >
            演習メニューへ戻る
          </button>
        </div>
      </div>
    );
  }

  if (!session || !currentQuiz) {
    const bookmarkCount = (progress.bookmarks || []).length;
    const wrongCount = Object.values(progress.history || {}).filter((h) => !h.isFullyCorrect).length;
    const unattemptedCount = Math.max(0, ALL_QUIZZES.length - Object.keys(progress.history || {}).length);

    return (
      <div className="space-y-6">
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
          <h2 className="font-serif-jp text-xl font-bold border-b border-[var(--border)] pb-3">
            演習モードを選択
          </h2>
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
              onClick={() => onStartMode('spacedRepetition')}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">忘却曲線復習</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                1日・3日・1週・2週・1ヶ月間隔の期日到来問題
              </div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('reviewWeak')}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">苦手克服（{wrongCount}問）</div>
              <div className="text-xs text-[var(--dim)] mt-1">
                直近で誤答・部分正解だった問題を集中的に復習
              </div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('unattempted')}
              className="text-left p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <div className="font-bold text-sm">未解答ランダム（{unattemptedCount}問）</div>
              <div className="text-xs text-[var(--dim)] mt-1">まだ一度も解いていない問題から出題</div>
            </button>
            <button
              type="button"
              onClick={() => onStartMode('bookmark')}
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
              <div className="text-xs text-[var(--dim)] mt-1">全分野から45問・制限時間50分で実力測定</div>
            </button>
          </div>
        </div>

        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
          <h3 className="font-serif-jp text-base font-bold">分野別に出題（全{ALL_QUIZZES.length}問）</h3>
          <div className="flex flex-wrap gap-2">
            {ALL_CATEGORIES.map((cat) => {
              const count = ALL_QUIZZES.filter((q) => q.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onStartMode('category', cat)}
                  className="px-4 py-2 text-sm border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] rounded-[4px] cursor-pointer tabular-nums"
                >
                  {cat}（{count}）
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitSession}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            中断して一覧へ
          </button>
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
            <span className="text-[var(--dim)]">{currentQuiz.sourceSection}</span>
            {isMultiSelect && (
              <span className="px-2 py-0.5 border border-[var(--accent)] text-[var(--accent)] rounded-[3px] font-medium">
                複数選択（{currentQuiz.correctAnswers.length}つ）
              </span>
            )}
          </div>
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
                className={`w-full text-left p-3.5 border rounded-[4px] transition-colors flex items-start gap-3 ${cls} ${
                  revealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="shrink-0 w-6 h-6 border border-[var(--border-strong)] rounded-[3px] flex items-center justify-center text-xs font-bold tabular-nums bg-[var(--surface)]">
                  {revealed && isAns ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : idx + 1}
                </span>
                <span className="text-sm leading-relaxed flex-1">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {!revealed && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[var(--dim)]">
              選択中の肢をもう一度押すと選択解除できます（キー 1〜4 / Enter）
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
                  const fact = FACT_MAP.get(fid);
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
          </div>
        )}
      </article>
    </div>
  );
};
