import React, { useMemo, useState } from 'react';
import { TOTAL_FACT_COUNT, TOTAL_QUIZ_COUNT, dataUrl } from '../data/dataLoader';
import {
  DailyNewsIndexItem,
  ExamTarget,
  ManualMockRecord,
  QuizMode,
  QuizQuestion,
  StudyCourseId,
  UserProgress,
} from '../types/app';
import { getTodayString, getTodayStudyCount } from '../utils/storage';
import {
  DEFAULT_STUDY_COURSE,
  STUDY_COURSES,
  computeCourseAndGlobalStats,
  filterQuizzesByCourse,
} from '../utils/studyCourses';
import { AdSlot } from './AdSlot';

interface OverviewViewProps {
  progress: UserProgress;
  quizzes: QuizQuestion[];
  dailyNewsIndex: DailyNewsIndexItem[];
  onStartQuiz: (mode: QuizMode, category?: string, maxCount?: number) => void;
  onStartQuickTrial: () => void;
  onOpenNewsPage: (mode: 'issue' | 'archive', date?: string) => void;
  onResumeSession: () => void;
  onDiscardSession: () => void;
  onUpsertManualMock: (record: ManualMockRecord) => void;
  onDeleteManualMock: (id: string) => void;
  onUpdateExamTarget: (target: ExamTarget) => void;
  onChangeStudyCourse: (course: StudyCourseId) => void;
}

function daysUntilDate(dateStr: string): number | null {
  if (!dateStr) return null;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const todayStr = fmt.format(new Date());
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = dateStr.split('-').map(Number);
  if (!ey || !em || !ed) return null;
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const examUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((examUtc - todayUtc) / 86_400_000);
}

function formatJapaneseDate(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  const wd = ['日', '月', '火', '水', '木', '金', '土'][dt.getDay()] ?? '';
  return `${y}年${m}月${d}日（${wd}）`;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  progress,
  quizzes,
  dailyNewsIndex,
  onStartQuiz,
  onStartQuickTrial,
  onOpenNewsPage,
  onResumeSession,
  onDiscardSession,
  onUpsertManualMock,
  onDeleteManualMock,
  onUpdateExamTarget,
  onChangeStudyCourse,
}) => {
  const today = getTodayString();
  const todayCount = getTodayStudyCount(progress);
  const dailyGoal = progress.dailyGoal || 30;
  const activeCourse: StudyCourseId = progress.studyCourse || DEFAULT_STUDY_COURSE;
  const examTarget = progress.examTarget || {
    title: 'ニュース時事能力検定 2級',
    date: '',
    venueNote: '',
  };
  const daysLeft = daysUntilDate(examTarget.date);

  const [editingExam, setEditingExam] = useState(false);
  const [examTitle, setExamTitle] = useState(examTarget.title);
  const [examDate, setExamDate] = useState(examTarget.date);
  const [examVenue, setExamVenue] = useState(examTarget.venueNote);

  const [showMockForm, setShowMockForm] = useState(false);
  const [editingMockId, setEditingMockId] = useState<string | null>(null);
  const [mockLabel, setMockLabel] = useState('');
  const [mockDate, setMockDate] = useState(today);
  const [mockScore, setMockScore] = useState('');
  const [mockMax, setMockMax] = useState('40');
  const [mockNote, setMockNote] = useState('');
  const [confirmDeleteMockId, setConfirmDeleteMockId] = useState<string | null>(null);

  const stats = useMemo(
    () => computeCourseAndGlobalStats(quizzes, progress, activeCourse, today),
    [quizzes, progress, activeCourse, today]
  );

  const courseCountsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of STUDY_COURSES) {
      map[c.id] =
        quizzes.length > 0 ? filterQuizzesByCourse(quizzes, c.id).length : c.fallbackTotal;
    }
    return map;
  }, [quizzes]);

  const combinedMocks = useMemo(() => {
    const auto = (progress.mockHistory || []).map((m) => ({
      id: m.id,
      source: 'app' as const,
      label: 'アプリ本番模試',
      takenDate: m.date,
      score: m.score,
      maxScore: m.total,
      note: `${Math.floor(m.elapsedSeconds / 60)}分${m.elapsedSeconds % 60}秒 / ${m.passed ? '合格基準達成' : '要復習'}`,
      updatedAt: m.completedAt,
    }));
    const manual = (progress.manualMocks || []).map((m) => ({
      id: m.id,
      source: 'manual' as const,
      label: m.label,
      takenDate: m.takenDate,
      score: m.score,
      maxScore: m.maxScore,
      note: m.note,
      updatedAt: m.updatedAt,
    }));
    return [...manual, ...auto].sort((a, b) => b.takenDate.localeCompare(a.takenDate));
  }, [progress.mockHistory, progress.manualMocks]);

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim()) return;
    onUpdateExamTarget({
      title: examTitle.trim(),
      date: examDate,
      venueNote: examVenue.trim(),
    });
    setEditingExam(false);
  };

  const openNewMockForm = () => {
    setEditingMockId(null);
    setMockLabel('');
    setMockDate(today);
    setMockScore('');
    setMockMax('40');
    setMockNote('');
    setShowMockForm(true);
  };

  const openEditMockForm = (m: ManualMockRecord) => {
    setEditingMockId(m.id);
    setMockLabel(m.label);
    setMockDate(m.takenDate);
    setMockScore(String(m.score));
    setMockMax(String(m.maxScore));
    setMockNote(m.note);
    setShowMockForm(true);
  };

  const handleSaveMock = (e: React.FormEvent) => {
    e.preventDefault();
    const s = Number(mockScore);
    const mx = Number(mockMax);
    if (!mockLabel.trim() || !mockDate || Number.isNaN(s) || Number.isNaN(mx) || mx <= 0) return;
    onUpsertManualMock({
      id: editingMockId || `manual-${Date.now()}`,
      label: mockLabel.trim(),
      takenDate: mockDate,
      score: s,
      maxScore: mx,
      note: mockNote.trim(),
      updatedAt: new Date().toISOString(),
    });
    setShowMockForm(false);
  };

  const goalRatio = Math.min(100, Math.round((todayCount / dailyGoal) * 100));

  return (
    <div className="space-y-8">
      {/* 初回訪問者向けイントロ（まだ1問も解いていない場合） */}
      {stats.allSolved === 0 && !progress.activeSession && (
        <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-medium text-[var(--dim)]">登録不要・すぐ使える演習帳</div>
            <h2 className="font-serif-jp text-lg sm:text-xl font-bold">
              全{TOTAL_QUIZ_COUNT.toLocaleString()}問の時事クイズと{TOTAL_FACT_COUNT.toLocaleString()}件の論点索引
            </h2>
            <p className="text-xs sm:text-sm text-[var(--dim)] leading-relaxed">
              ニュース検定（3〜1級）や公務員・教員採用試験の目標コースに合わせて出題範囲を段階調整でき、40問の本番模試・忘却曲線復習・全問チャレンジ進捗をブラウザだけで進められます。
            </p>
          </div>
          <button
            type="button"
            onClick={onStartQuickTrial}
            className="shrink-0 px-4 py-2.5 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            まず5問試してみる
          </button>
        </section>
      )}

      {/* 試験カウントダウン紙面枠 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium tracking-wider text-[var(--dim)]">
              目標試験スケジュール
            </div>
            <h2 className="font-serif-jp text-xl sm:text-2xl font-bold text-[var(--text)]">
              {examTarget.title}
            </h2>
            <p className="text-sm text-[var(--dim)]">
              {examTarget.date
                ? `${formatJapaneseDate(examTarget.date)}${examTarget.venueNote ? ` — ${examTarget.venueNote}` : ''}`
                : '受験予定日を設定すると残り日数を表示します'}
            </p>
          </div>
          <div className="flex items-baseline gap-3">
            {daysLeft !== null && (
              <div className="text-right">
                <div className="text-xs text-[var(--dim)]">試験日まで</div>
                <div className="font-serif-jp text-3xl sm:text-4xl font-bold tabular-nums text-[var(--accent)]">
                  {daysLeft > 0 ? `あと${daysLeft}日` : daysLeft === 0 ? '本日' : `${Math.abs(daysLeft)}日経過`}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setExamTitle(examTarget.title);
                setExamDate(examTarget.date);
                setExamVenue(examTarget.venueNote);
                setEditingExam((v) => !v);
              }}
              className="text-xs px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              {editingExam ? '閉じる' : examTarget.date ? '日程変更' : '日程を設定'}
            </button>
          </div>
        </div>

        {editingExam && (
          <form onSubmit={handleSaveExam} className="mt-4 pt-4 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">目標・級など</label>
              <input
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">試験日</label>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">メモ（会場・持ち物など）</label>
              <div className="flex gap-2">
                <input
                  value={examVenue}
                  onChange={(e) => setExamVenue(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                  placeholder="任意メモ"
                />
                <button
                  type="submit"
                  className="shrink-0 px-3 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  保存
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* 中断セッション再開バナー */}
      {progress.activeSession && (
        <section className="border border-[var(--border)] border-l-4 border-l-[var(--accent)] bg-[var(--surface)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[var(--accent)]">中断中のセッションがあります</div>
            <div className="text-sm font-medium mt-0.5 tabular-nums">
              {progress.activeSession.category ? `${progress.activeSession.category} / ` : ''}
              第 {progress.activeSession.currentIndex + 1} 問目（全 {progress.activeSession.quizIds.length} 問）
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResumeSession}
              className="px-4 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              続きから再開
            </button>
            <button
              type="button"
              onClick={onDiscardSession}
              className="px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
            >
              破棄
            </button>
          </div>
        </section>
      )}

      {/* 目標コース・出題範囲切替（級別MAX拡大＆公務員・教員採用対応） */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <h3 className="font-serif-jp text-lg font-bold">目標コース・難易度・試験別分類</h3>
            <p className="text-xs text-[var(--dim)] mt-0.5">
              現在: <strong className="text-[var(--text)]">{stats.courseMeta.label}</strong>
              （出題対象 MAX <strong className="text-[var(--text)] tabular-nums">{stats.courseTotal.toLocaleString()}問</strong>
              {' '}— {stats.courseMeta.description}）
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="text-[11px] font-medium text-[var(--dim)] mb-1.5">
              ニュース検定（級が上がるほど出題範囲MAXが段階的に拡大）
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STUDY_COURSES.filter((c) => c.group === 'kentei').map((c) => {
                const active = activeCourse === c.id;
                const maxCount = courseCountsMap[c.id] ?? c.fallbackTotal;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeStudyCourse(c.id)}
                    className={`text-left px-3 py-2.5 border rounded-[4px] transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className={`text-sm font-bold ${active ? 'text-[var(--accent)]' : ''}`}>
                        {c.shortLabel}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[var(--dim)]">
                        MAX {maxCount.toLocaleString()}問
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--dim)] mt-0.5">{c.scopeLabel}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[var(--dim)] mb-1.5">
              採用試験向け（受験分野に合わせて重点時事を抽出）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STUDY_COURSES.filter((c) => c.group === 'exam').map((c) => {
                const active = activeCourse === c.id;
                const maxCount = courseCountsMap[c.id] ?? c.fallbackTotal;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeStudyCourse(c.id)}
                    className={`text-left px-3 py-2.5 border rounded-[4px] transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--info)] bg-[var(--info-soft)]/50 text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`text-sm font-bold ${active ? 'text-[var(--info)]' : ''}`}>
                        {c.label}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[var(--dim)]">
                        MAX {maxCount.toLocaleString()}問
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--dim)] mt-0.5">{c.description}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 本日の進捗 & クイック演習 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-jp text-lg font-bold">本日の学習状況</h3>
            <span className="text-xs text-[var(--dim)] tabular-nums">
              連続学習 {progress.streak?.current || 0} 日 ・ 目標: {stats.courseMeta.shortLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-[var(--dim)]">今日の演習</div>
              <div className="text-2xl font-bold tabular-nums mt-0.5">
                {todayCount}
                <span className="text-sm font-normal text-[var(--dim)]"> / {dailyGoal}問</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--dim)]">目標範囲進捗</div>
              <div className="text-2xl font-bold tabular-nums mt-0.5">
                {stats.courseSolved}
                <span className="text-sm font-normal text-[var(--dim)]"> / {stats.courseTotal}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--dim)]">全問中 解答済</div>
              <div className="text-2xl font-bold tabular-nums text-[var(--ok)] mt-0.5">
                {stats.allSolved}
                <span className="text-sm font-normal text-[var(--dim)]"> / {stats.allTotal}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--dim)]">復習待ち</div>
              <div className="text-2xl font-bold tabular-nums text-[var(--accent)] mt-0.5">
                {stats.courseDue}問
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--dim)] tabular-nums">
                <span>デイリー目標達成度（{todayCount} / {dailyGoal}問）</span>
                <span>{goalRatio}%</span>
              </div>
              <div className="h-2 w-full bg-[var(--surface-alt)] rounded-full overflow-hidden border border-[var(--border)]">
                <div
                  className="h-full bg-[var(--accent)] transition-[width] duration-300"
                  style={{ width: `${goalRatio}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--dim)] tabular-nums">
                <span>
                  目標コース進捗（{stats.courseMeta.shortLabel}: {stats.courseSolved} / {stats.courseTotal}問）
                </span>
                <span>{stats.courseCoveragePct}%</span>
              </div>
              <div className="h-2 w-full bg-[var(--surface-alt)] rounded-full overflow-hidden border border-[var(--border)]">
                <div
                  className="h-full bg-[var(--info)] transition-[width] duration-300"
                  style={{ width: `${stats.courseCoveragePct}%` }}
                />
              </div>
            </div>

            {/* 全問チャレンジ進捗（モチベ可視化） */}
            <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs tabular-nums">
                <span className="font-bold text-[var(--text)]">
                  全問チャレンジ: 全{stats.allTotal.toLocaleString()}問中 {stats.allSolved.toLocaleString()}問 解答済み（{stats.allCoveragePct}%）
                </span>
                <span className="text-[var(--dim)]">
                  正解 {stats.allCorrect.toLocaleString()}問 / 残り {stats.allRemaining.toLocaleString()}問
                </span>
              </div>
              <div className="h-2 w-full bg-[var(--surface-alt)] rounded-full overflow-hidden border border-[var(--border)]">
                <div
                  className="h-full bg-[var(--ok)] transition-[width] duration-300"
                  style={{ width: `${stats.allCoveragePct}%` }}
                />
              </div>
              {quizzes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] tabular-nums text-[var(--dim)]">
                  {stats.gradeBreakdown.map((g) => (
                    <span
                      key={g.grade}
                      className="px-2 py-0.5 border border-[var(--border)] bg-[var(--surface)] rounded-[3px]"
                    >
                      {g.label}問題: {g.solved}/{g.total}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-jp text-lg font-bold">学習メニュー</h3>
            <span className="text-[11px] text-[var(--dim)]">{stats.courseMeta.shortLabel} 対象</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => onStartQuiz('daily30')}
              className="w-full text-left px-4 py-2.5 bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] flex items-center justify-between text-sm font-medium cursor-pointer"
            >
              <span>今日の{dailyGoal}問を開始</span>
              <span className="text-xs opacity-90 tabular-nums">未習＋復習バランス出題</span>
            </button>
            <button
              type="button"
              onClick={() => onStartQuiz('spacedRepetition')}
              className="w-full text-left px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] rounded-[4px] flex items-center justify-between text-sm cursor-pointer"
            >
              <span>忘却曲線復習（期日到来）</span>
              <span className="text-xs text-[var(--accent)] tabular-nums">{stats.courseDue}問</span>
            </button>
            <button
              type="button"
              onClick={() => onStartQuiz('reviewWeak')}
              className="w-full text-left px-4 py-2.5 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] rounded-[4px] flex items-center justify-between text-sm cursor-pointer"
            >
              <span>誤答・苦手問題の集中復習</span>
              <span className="text-xs text-[var(--dim)] tabular-nums">{stats.courseWrong}問</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onStartQuiz('unattempted', undefined, 30)}
                className="px-3 py-2 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] rounded-[4px] text-xs sm:text-sm text-center cursor-pointer"
              >
                未解答（{stats.courseUnattempted}）
              </button>
              <button
                type="button"
                onClick={() => onStartQuiz('mockTest')}
                className="px-3 py-2 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] rounded-[4px] text-xs sm:text-sm text-center cursor-pointer"
              >
                本番模試（40問）
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 分野別習熟度テーブル */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3 mb-3">
          <h3 className="font-serif-jp text-lg font-bold">
            分野別 習熟状況（{stats.courseMeta.shortLabel}・対象 {stats.courseTotal.toLocaleString()}問）
          </h3>
          <span className="text-xs text-[var(--dim)]">クリックで分野演習へ</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--dim)]">
                <th className="py-2 pr-3 font-medium">分野</th>
                <th className="py-2 px-3 font-medium text-right">解答 / 問題数</th>
                <th className="py-2 px-3 font-medium text-right">正解数</th>
                <th className="py-2 px-3 font-medium text-right">正答率</th>
                <th className="py-2 pl-3 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {stats.byCategory.map((row) => (
                <tr key={row.category} className="hover:bg-[var(--surface-alt)]/60">
                  <td className="py-2.5 pr-3 font-medium">{row.category}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[var(--dim)]">
                    {row.solved} / {row.total}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{row.correct}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                    {row.accuracy}%
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onStartQuiz('category', row.category, 20)}
                      className="text-xs px-2.5 py-1 border border-[var(--border)] rounded-[4px] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      演習
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 最新の日刊時事 */}
      {dailyNewsIndex.length > 0 && (
        <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
            <h3 className="font-serif-jp text-lg font-bold">最新の日刊時事</h3>
            {dailyNewsIndex.length > 1 && (
              <button
                type="button"
                onClick={() => onOpenNewsPage('archive')}
                className="text-xs text-[var(--dim)] hover:text-[var(--text)] hover:underline cursor-pointer tabular-nums"
              >
                バックナンバー（{dailyNewsIndex.length}号） →
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            {dailyNewsIndex[0].headerImage && (
              <button
                type="button"
                onClick={() => onOpenNewsPage('issue', dailyNewsIndex[0].date)}
                className="w-full sm:w-44 aspect-video rounded-[4px] overflow-hidden border border-[var(--border)] bg-[var(--surface-alt)] shrink-0 cursor-pointer"
              >
                <img
                  src={dataUrl(dailyNewsIndex[0].headerImage)}
                  alt={dailyNewsIndex[0].headerImageAlt || dailyNewsIndex[0].title}
                  className="w-full h-full object-cover"
                />
              </button>
            )}
            <div className="space-y-1 flex-1 min-w-[220px]">
              <div className="text-xs text-[var(--dim)] tabular-nums">
                {formatJapaneseDate(dailyNewsIndex[0].date)} ・ {dailyNewsIndex[0].newsItemCount}本 / 予想問題 {dailyNewsIndex[0].questionCount}問
              </div>
              <div className="font-serif-jp text-base font-bold">
                {dailyNewsIndex[0].featureTitle || dailyNewsIndex[0].title}
              </div>
              <p className="text-xs text-[var(--dim)] leading-relaxed">
                {dailyNewsIndex[0].excerpt}…
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenNewsPage('issue', dailyNewsIndex[0].date)}
              className="shrink-0 px-4 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
            >
              最新号を全文読む →
            </button>
          </div>
        </section>
      )}

      {/* 模試スコア記録 */}
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3 mb-4">
          <div>
            <h3 className="font-serif-jp text-lg font-bold">模試・テスト結果記録</h3>
            <p className="text-xs text-[var(--dim)]">
              アプリ内の本番模試結果と、紙の問題集・公式模試の手動スコアを一元管理します
            </p>
          </div>
          <button
            type="button"
            onClick={openNewMockForm}
            className="text-xs px-3 py-1.5 border border-[var(--border-strong)] rounded-[4px] hover:bg-[var(--surface-alt)] font-medium cursor-pointer"
          >
            + 模試記録を追加
          </button>
        </div>

        {showMockForm && (
          <form
            onSubmit={handleSaveMock}
            className="mb-5 p-4 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[4px] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-[var(--dim)] mb-1">模試・問題集名</label>
                <input
                  value={mockLabel}
                  onChange={(e) => setMockLabel(e.target.value)}
                  placeholder="例: 公式問題集 第1回模試"
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--dim)] mb-1">実施日</label>
                <input
                  type="date"
                  value={mockDate}
                  onChange={(e) => setMockDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-[var(--dim)] mb-1">得点</label>
                  <input
                    type="number"
                    value={mockScore}
                    onChange={(e) => setMockScore(e.target.value)}
                    placeholder="34"
                    className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dim)] mb-1">満点</label>
                  <input
                    type="number"
                    value={mockMax}
                    onChange={(e) => setMockMax(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                    required
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">振り返りメモ（任意）</label>
              <input
                value={mockNote}
                onChange={(e) => setMockNote(e.target.value)}
                placeholder="国際分野の条約・経済指標を復習など"
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowMockForm(false)}
                className="px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)] cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
              >
                保存する
              </button>
            </div>
          </form>
        )}

        {combinedMocks.length === 0 ? (
          <p className="text-sm text-[var(--dim)] py-4 text-center">
            まだ模試の記録はありません。「本番模試（40問）」を解くか、「+ 模試記録を追加」から登録できます。
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {combinedMocks.map((item) => {
              const pct = Math.round((item.score / Math.max(1, item.maxScore)) * 100);
              return (
                <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{item.label}</span>
                      <span className="text-[11px] px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--dim)]">
                        {item.source === 'app' ? '自動記録' : '手動記録'}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--dim)] mt-0.5">
                      {formatJapaneseDate(item.takenDate)}
                      {item.note ? ` ・ ${item.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <span className="text-base font-bold">{item.score}</span>
                      <span className="text-xs text-[var(--dim)]"> / {item.maxScore}（{pct}%）</span>
                    </div>
                    {item.source === 'manual' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openEditMockForm({
                              id: item.id,
                              label: item.label,
                              takenDate: item.takenDate,
                              score: item.score,
                              maxScore: item.maxScore,
                              note: item.note,
                              updatedAt: item.updatedAt,
                            })
                          }
                          className="text-xs px-2 py-1 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
                        >
                          編集
                        </button>
                        {confirmDeleteMockId === item.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteMockId(null);
                                onDeleteManualMock(item.id);
                              }}
                              className="text-xs px-2 py-1 bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
                            >
                              削除確定
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMockId(null)}
                              className="text-xs px-2 py-1 border border-[var(--border)] rounded-[4px] cursor-pointer"
                            >
                              取消
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMockId(item.id)}
                            className="text-xs px-2 py-1 border border-[var(--border)] rounded-[4px] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                          >
                            削除
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AdSlot placement="overview" />
    </div>
  );
};
