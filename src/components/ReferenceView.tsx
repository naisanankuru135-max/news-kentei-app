import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Search, Sparkles, StickyNote } from 'lucide-react';
import { ALL_CATEGORIES, TOTAL_FACT_COUNT, TOTAL_QUIZ_COUNT } from '../data/dataLoader';
import { AiConfig } from '../services/aiService';
import {
  ExamTrackTag,
  FactItem,
  QuizGrade,
  QuizMode,
  QuizQuestion,
  SpacedRepetitionItem,
  UserProgress,
} from '../types/app';
import { addDays, getTodayString } from '../utils/storage';
import { EXAM_TAG_LABELS, GRADE_LABELS, GRADE_ORDER } from '../utils/studyCourses';
import { ReferenceSubTab } from '../utils/urlState';
import { AdSlot } from './AdSlot';
import { AiWeaknessDiagnosisCard } from './AiWeaknessDiagnosisCard';

type StageFilter =
  | 'all'
  | 'unattempted'
  | 'wrong'
  | 'reviewing'
  | 'stage1'
  | 'stage2'
  | 'stage3'
  | 'stage4'
  | 'stage5'
  | 'completed'
  | 'bookmarked'
  | 'noted';

const STAGE_FILTER_OPTIONS: Array<{ id: StageFilter; label: string }> = [
  { id: 'all', label: 'すべて' },
  { id: 'unattempted', label: '未学習' },
  { id: 'wrong', label: '誤答あり' },
  { id: 'reviewing', label: '復習中(全)' },
  { id: 'stage1', label: 'Stage1(1日)' },
  { id: 'stage2', label: 'Stage2(3日)' },
  { id: 'stage3', label: 'Stage3(1週)' },
  { id: 'stage4', label: 'Stage4(2週)' },
  { id: 'stage5', label: 'Stage5(1月)' },
  { id: 'completed', label: '完全習得' },
  { id: 'bookmarked', label: 'ブックマーク' },
  { id: 'noted', label: 'メモあり' },
];

const VALID_STAGE_SET = new Set<string>(STAGE_FILTER_OPTIONS.map((o) => o.id));

const STAGE_META: Array<{
  key: 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'stage5' | 'completed';
  stageVal: 1 | 2 | 3 | 4 | 5 | 'completed';
  label: string;
}> = [
  { key: 'stage1', stageVal: 1, label: 'Stage 1（1日後）' },
  { key: 'stage2', stageVal: 2, label: 'Stage 2（3日後）' },
  { key: 'stage3', stageVal: 3, label: 'Stage 3（1週間後）' },
  { key: 'stage4', stageVal: 4, label: 'Stage 4（2週間後）' },
  { key: 'stage5', stageVal: 5, label: 'Stage 5（1ヶ月後）' },
  { key: 'completed', stageVal: 'completed', label: '完全習得' },
];

interface ReferenceViewProps {
  progress: UserProgress;
  quizzes: QuizQuestion[];
  quizMap: Map<string, QuizQuestion>;
  facts: FactItem[];
  loading: boolean;
  highlightedFactId: string | null;
  aiConfig: AiConfig;
  initialSubTab?: ReferenceSubTab;
  initialSearchMode?: 'facts' | 'quizzes';
  initialCategoryFilter?: string;
  initialStageFilter?: string;
  initialSearch?: string;
  onUrlFilterChange?: (patch: {
    refSub?: ReferenceSubTab;
    refMode?: 'facts' | 'quizzes';
    refCategory?: string;
    refStage?: string;
    refSearch?: string;
  }) => void;
  onClearHighlight: () => void;
  onPracticeQuizzes: (quizIds: string[], label: string, mode?: QuizMode) => void;
  onResetQuizProgress: (quizId: string) => void;
  onCleanOrphanData: () => number;
  onSaveNote: (quizId: string, text: string) => void;
  onStartWeakReview: () => void;
  onOpenAiSettings: () => void;
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-[var(--accent-soft)] text-[var(--accent)] px-0.5 font-bold">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function formatShortDate(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length === 3) return `${Number(parts[1])}/${Number(parts[2])}`;
  return iso;
}

export const ReferenceView: React.FC<ReferenceViewProps> = ({
  progress,
  quizzes,
  quizMap,
  facts,
  loading,
  highlightedFactId,
  aiConfig,
  initialSubTab = 'dictionary',
  initialSearchMode = 'facts',
  initialCategoryFilter = 'すべて',
  initialStageFilter = 'all',
  initialSearch = '',
  onUrlFilterChange,
  onClearHighlight,
  onPracticeQuizzes,
  onResetQuizProgress,
  onCleanOrphanData,
  onSaveNote,
  onStartWeakReview,
  onOpenAiSettings,
}) => {
  const today = getTodayString();
  const [subTab, setSubTab] = useState<ReferenceSubTab>(initialSubTab);
  const [searchMode, setSearchMode] = useState<'facts' | 'quizzes'>(initialSearchMode);
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter);
  const [levelFilter, setLevelFilter] = useState<'all' | QuizGrade | ExamTrackTag>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>(
    VALID_STAGE_SET.has(initialStageFilter) ? (initialStageFilter as StageFilter) : 'all'
  );
  const [search, setSearch] = useState(initialSearch);
  const [limit, setLimit] = useState(50);

  const [expandedStage, setExpandedStage] = useState<string | null>('stage1');
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string>(today);
  const [cleanedMsg, setCleanedMsg] = useState<string | null>(null);
  const [editingNoteQuizId, setEditingNoteQuizId] = useState<string | null>(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState<string>('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setSearchMode(initialSearchMode);
  }, [initialSearchMode]);

  useEffect(() => {
    setCategoryFilter(initialCategoryFilter);
  }, [initialCategoryFilter]);

  useEffect(() => {
    setStageFilter(VALID_STAGE_SET.has(initialStageFilter) ? (initialStageFilter as StageFilter) : 'all');
  }, [initialStageFilter]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (highlightedFactId) {
      setSubTab('dictionary');
      setSearchMode('facts');
    }
  }, [highlightedFactId]);

  const bookmarkSet = useMemo(() => new Set(progress.bookmarks || []), [progress.bookmarks]);

  const factToQuizzes = useMemo(() => {
    const map = new Map<string, QuizQuestion[]>();
    for (const q of quizzes) {
      for (const fid of q.coveredFactIds || []) {
        const list = map.get(fid) || [];
        list.push(q);
        map.set(fid, list);
      }
    }
    return map;
  }, [quizzes]);

  const matchesStageForQuiz = (qId: string, filter: StageFilter): boolean => {
    if (filter === 'all') return true;
    const hist = progress.history?.[qId];
    const sr = progress.spacedRepetition?.[qId];
    if (filter === 'unattempted') return !hist && !sr;
    if (filter === 'wrong') return Boolean(hist && !hist.isFullyCorrect);
    if (filter === 'bookmarked') return bookmarkSet.has(qId);
    if (filter === 'noted') return Boolean(progress.quizNotes?.[qId]?.text?.trim());
    if (filter === 'completed') return sr?.currentStage === 'completed';
    if (filter === 'reviewing') return Boolean(sr && sr.currentStage !== 'completed');
    if (filter === 'stage1') return sr?.currentStage === 1;
    if (filter === 'stage2') return sr?.currentStage === 2;
    if (filter === 'stage3') return sr?.currentStage === 3;
    if (filter === 'stage4') return sr?.currentStage === 4;
    if (filter === 'stage5') return sr?.currentStage === 5;
    return true;
  };

  const getQuizStageBadge = (qId: string): { label: string; tone: 'neutral' | 'ok' | 'accent' | 'info' } => {
    const hist = progress.history?.[qId];
    const sr = progress.spacedRepetition?.[qId];
    if (sr?.currentStage === 'completed') return { label: '完全習得', tone: 'ok' };
    if (hist && !hist.isFullyCorrect) {
      return {
        label: sr ? `要復習・Stage${sr.currentStage}` : '誤答あり',
        tone: 'accent',
      };
    }
    if (sr && typeof sr.currentStage === 'number') {
      const due = sr.nextReviewDate && sr.nextReviewDate <= today;
      return {
        label: due
          ? `Stage${sr.currentStage}・復習期日`
          : `Stage${sr.currentStage}・次回${formatShortDate(sr.nextReviewDate)}`,
        tone: due ? 'accent' : 'info',
      };
    }
    if (hist) return { label: '解答済', tone: 'info' };
    return { label: '未学習', tone: 'neutral' };
  };

  const filteredFacts = useMemo(() => {
    if (highlightedFactId) {
      const target = facts.filter((f) => f.id === highlightedFactId);
      if (target.length > 0) return target;
    }
    const q = search.trim().toLowerCase();
    return facts.filter((f) => {
      if (categoryFilter !== 'すべて' && f.category !== categoryFilter) return false;
      if (stageFilter !== 'all') {
        const related = factToQuizzes.get(f.id) || [];
        if (stageFilter === 'unattempted') {
          if (related.length > 0 && !related.every((rq) => matchesStageForQuiz(rq.id, 'unattempted'))) {
            return false;
          }
        } else if (!related.some((rq) => matchesStageForQuiz(rq.id, stageFilter))) {
          return false;
        }
      }
      if (!q) return true;
      return (
        f.factText.toLowerCase().includes(q) ||
        (f.topic || '').toLowerCase().includes(q) ||
        f.section.toLowerCase().includes(q)
      );
    });
  }, [highlightedFactId, facts, categoryFilter, stageFilter, search, factToQuizzes, progress, bookmarkSet]);

  const filteredQuizzes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quizzes.filter((item) => {
      if (categoryFilter !== 'すべて' && item.category !== categoryFilter) return false;
      if (!matchesStageForQuiz(item.id, stageFilter)) return false;
      if (levelFilter !== 'all') {
        if (levelFilter === 'civil_service' || levelFilter === 'teacher_exam') {
          if (!item.examTags?.includes(levelFilter)) return false;
        } else if ((item.grade || '2') !== levelFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.sourceSection.toLowerCase().includes(q) ||
        item.explanations.overall.toLowerCase().includes(q) ||
        item.options.some((o) => o.text.toLowerCase().includes(q)) ||
        (progress.quizNotes?.[item.id]?.text || '').toLowerCase().includes(q)
      );
    });
  }, [quizzes, categoryFilter, levelFilter, stageFilter, search, progress, bookmarkSet]);

  const bulkQuizIds = useMemo(() => {
    if (searchMode === 'quizzes') {
      return filteredQuizzes.map((q) => q.id);
    }
    const set = new Set<string>();
    for (const f of filteredFacts) {
      for (const q of factToQuizzes.get(f.id) || []) {
        if (stageFilter === 'all' || matchesStageForQuiz(q.id, stageFilter)) {
          set.add(q.id);
        }
      }
    }
    return Array.from(set);
  }, [searchMode, filteredQuizzes, filteredFacts, factToQuizzes, stageFilter, progress, bookmarkSet]);

  // ── 忘却曲線ワークスペース用集計 ────────────────────────
  const srEntries = useMemo(() => {
    const raw = Object.values(progress.spacedRepetition || {});
    const valid: SpacedRepetitionItem[] = [];
    let orphanCount = 0;
    for (const item of raw) {
      if (quizMap.size === 0 || quizMap.has(item.quizId)) valid.push(item);
      else orphanCount++;
    }
    return { valid, orphanCount };
  }, [progress.spacedRepetition, quizMap]);

  const allDueQuizIds = useMemo(() => {
    return srEntries.valid
      .filter((i) => i.currentStage !== 'completed' && i.nextReviewDate && i.nextReviewDate <= today)
      .sort(
        (a, b) =>
          a.nextReviewDate.localeCompare(b.nextReviewDate) ||
          Number(a.currentStage) - Number(b.currentStage)
      )
      .map((i) => i.quizId);
  }, [srEntries.valid, today]);

  // ── 日別推移＆履歴 ────────────────────────────────────
  const last14Days = useMemo(() => {
    const days: Array<{ date: string; label: string; count: number; correct: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(today, -i);
      const logs = progress.dailyLogs?.[d] || [];
      const uniq = new Set<string>();
      const uniqCorrect = new Set<string>();
      for (const l of logs) {
        if (l.mode === 'mockTest') continue;
        uniq.add(l.quizId);
        if (l.isFullyCorrect) uniqCorrect.add(l.quizId);
      }
      days.push({
        date: d,
        label: d.slice(5).replace('-', '/'),
        count: uniq.size,
        correct: uniqCorrect.size,
      });
    }
    return days;
  }, [progress.dailyLogs, today]);

  const maxDaily = Math.max(10, ...last14Days.map((d) => d.count));

  const selectedDayLogs = useMemo(() => {
    const logs = progress.dailyLogs?.[selectedHistoryDate] || [];
    const byQuiz = new Map<string, { quizId: string; isFullyCorrect: boolean; category: string }>();
    for (const l of logs) {
      if (l.mode === 'mockTest') continue;
      byQuiz.set(l.quizId, {
        quizId: l.quizId,
        isFullyCorrect: l.isFullyCorrect,
        category: l.category,
      });
    }
    return Array.from(byQuiz.values());
  }, [progress.dailyLogs, selectedHistoryDate]);

  const toneClass = (tone: 'neutral' | 'ok' | 'accent' | 'info') => {
    if (tone === 'ok') return 'border-[var(--ok)]/50 text-[var(--ok)] bg-[var(--ok-soft)]/60';
    if (tone === 'accent') return 'border-[var(--accent)]/50 text-[var(--accent)] bg-[var(--accent-soft)]/60';
    if (tone === 'info') return 'border-[var(--info)]/40 text-[var(--info)] bg-[var(--info-soft)]/60';
    return 'border-[var(--border)] text-[var(--dim)] bg-[var(--bg)]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('dictionary');
              onUrlFilterChange?.({ refSub: 'dictionary' });
            }}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer ${
              subTab === 'dictionary'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            論点・問題検索
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('review');
              onUrlFilterChange?.({ refSub: 'review' });
            }}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer tabular-nums ${
              subTab === 'review'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            忘却曲線・復習管理（期日 {allDueQuizIds.length}）
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('analytics');
              onUrlFilterChange?.({ refSub: 'analytics' });
            }}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer ${
              subTab === 'analytics'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            学習分析・日別履歴
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('ai');
              onUrlFilterChange?.({ refSub: 'ai' });
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer ${
              subTab === 'ai'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI弱点診断
          </button>
        </div>
      </div>

      {loading && (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 text-sm text-[var(--dim)]">
          データ（問題・論点辞書）を読み込んでいます...
        </div>
      )}

      {subTab === 'dictionary' && (
        <div className="space-y-4">
          <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 space-y-3">
            {/* 論点 / 問題全文 切替 + 検索窓 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSearchMode('facts');
                    setLimit(50);
                    onUrlFilterChange?.({ refMode: 'facts' });
                  }}
                  className={`px-3 py-1.5 border rounded-[4px] cursor-pointer tabular-nums ${
                    searchMode === 'facts'
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-medium'
                      : 'border-[var(--border)] text-[var(--dim)]'
                  }`}
                >
                  公式論点（{facts.length || TOTAL_FACT_COUNT}件）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearHighlight();
                    setSearchMode('quizzes');
                    setLimit(50);
                    onUrlFilterChange?.({ refMode: 'quizzes' });
                  }}
                  className={`px-3 py-1.5 border rounded-[4px] cursor-pointer tabular-nums ${
                    searchMode === 'quizzes'
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-medium'
                      : 'border-[var(--border)] text-[var(--dim)]'
                  }`}
                >
                  問題全文（{quizzes.length || TOTAL_QUIZ_COUNT}問）
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => {
                    onClearHighlight();
                    const nextVal = e.target.value;
                    setSearch(nextVal);
                    setLimit(50);
                    onUrlFilterChange?.({ refSearch: nextVal });
                  }}
                  placeholder="キーワード検索"
                  className="pl-8 pr-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)] w-56"
                />
              </div>
            </div>

            {/* 分野フィルタ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--dim)] mr-1">分野:</span>
              {['すべて', ...ALL_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onClearHighlight();
                    setCategoryFilter(cat);
                    setLimit(50);
                    onUrlFilterChange?.({ refCategory: cat });
                  }}
                  className={`px-2.5 py-1 text-xs rounded-[4px] border cursor-pointer ${
                    categoryFilter === cat && !highlightedFactId
                      ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                      : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* 学習段階フィルタ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--dim)] mr-1">学習段階:</span>
              {STAGE_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onClearHighlight();
                    setStageFilter(opt.id);
                    setLimit(50);
                    onUrlFilterChange?.({ refStage: opt.id });
                  }}
                  className={`px-2.5 py-1 text-xs rounded-[4px] border cursor-pointer ${
                    stageFilter === opt.id
                      ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                      : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {searchMode === 'quizzes' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--dim)] mr-1">難易度・試験:</span>
                {(
                  [
                    { id: 'all', label: 'すべて' },
                    { id: '3', label: '3級' },
                    { id: 'pre2', label: '準2級' },
                    { id: '2', label: '2級' },
                    { id: '1', label: '1級' },
                    { id: 'civil_service', label: '公務員' },
                    { id: 'teacher_exam', label: '教採' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLevelFilter(opt.id);
                      setLimit(50);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-[4px] border cursor-pointer ${
                      levelFilter === opt.id
                        ? 'bg-[var(--info)] text-white border-[var(--info)] font-medium'
                        : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-xs">
              <span className="text-[var(--dim)] tabular-nums">
                該当件数:{' '}
                {searchMode === 'facts'
                  ? `${filteredFacts.length} 件`
                  : `${filteredQuizzes.length} 問`}
              </span>
              {bulkQuizIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onPracticeQuizzes(
                      bulkQuizIds,
                      `${categoryFilter} / ${STAGE_FILTER_OPTIONS.find((s) => s.id === stageFilter)?.label || ''}`,
                      'dictionarySearch'
                    )
                  }
                  className="px-3 py-1.5 bg-[var(--accent)] text-white rounded-[4px] font-medium cursor-pointer tabular-nums"
                >
                  この条件の関連問題（{bulkQuizIds.length}問）を演習
                </button>
              )}
            </div>

            {highlightedFactId && (
              <div className="flex items-center justify-between text-xs bg-[var(--info-soft)] text-[var(--info)] px-3 py-2 rounded-[4px]">
                <span>問題解説から選択した論点を表示中（ID: {highlightedFactId}）</span>
                <button type="button" onClick={onClearHighlight} className="underline cursor-pointer">
                  全件表示に戻す
                </button>
              </div>
            )}
          </div>

          {searchMode === 'facts' ? (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)] rounded-[4px]">
              {filteredFacts.slice(0, limit).map((fact) => {
                const related = factToQuizzes.get(fact.id) || [];
                const completedCount = related.filter(
                  (q) => progress.spacedRepetition?.[q.id]?.currentStage === 'completed'
                ).length;
                const wrongCount = related.filter(
                  (q) => progress.history?.[q.id] && !progress.history[q.id].isFullyCorrect
                ).length;
                const badge =
                  related.length === 0
                    ? { label: '問題未紐付', tone: 'neutral' as const }
                    : completedCount === related.length
                      ? { label: '完全習得', tone: 'ok' as const }
                      : wrongCount > 0
                        ? { label: `要復習(${wrongCount})`, tone: 'accent' as const }
                        : related.some((q) => progress.history?.[q.id])
                          ? { label: '学習中', tone: 'info' as const }
                          : { label: '未学習', tone: 'neutral' as const };

                return (
                  <div key={fact.id} className="p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--text)]">
                          {fact.category}
                        </span>
                        <span className={`px-1.5 py-0.5 border rounded-[3px] ${toneClass(badge.tone)}`}>
                          {badge.label}
                        </span>
                        <span>{fact.section}</span>
                        {fact.topic && (
                          <span className="font-medium text-[var(--text)]">
                            {highlightMatch(fact.topic, search)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {related.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onPracticeQuizzes(
                                related.map((q) => q.id),
                                fact.topic || fact.section,
                                'dictionarySearch'
                              )
                            }
                            className="text-[var(--info)] hover:underline cursor-pointer tabular-nums"
                          >
                            関連問題（{related.length}問）を解く →
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed">{highlightMatch(fact.factText, search)}</p>
                  </div>
                );
              })}
              {filteredFacts.length === 0 && (
                <div className="p-8 text-center text-sm text-[var(--dim)]">
                  条件に一致する論点はありません。
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)] rounded-[4px]">
              {filteredQuizzes.slice(0, limit).map((q) => {
                const badge = getQuizStageBadge(q.id);
                const savedNote = progress.quizNotes?.[q.id]?.text || '';
                const isEditingNote = editingNoteQuizId === q.id;
                return (
                  <div key={q.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--text)]">
                          {q.category}
                        </span>
                        {q.grade && (
                          <span className="px-1.5 py-0.5 border border-[var(--info)]/40 bg-[var(--info-soft)]/40 text-[var(--info)] rounded-[3px] font-medium">
                            {GRADE_LABELS[q.grade]}
                          </span>
                        )}
                        {(q.examTags || []).map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[11px]"
                          >
                            {EXAM_TAG_LABELS[tag]}
                          </span>
                        ))}
                        <span className={`px-1.5 py-0.5 border rounded-[3px] ${toneClass(badge.tone)}`}>
                          {badge.label}
                        </span>
                        <span>{q.sourceSection}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingNote) {
                              setEditingNoteQuizId(null);
                            } else {
                              setEditingNoteQuizId(q.id);
                              setEditingNoteDraft(savedNote);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <StickyNote className="w-3 h-3" />
                          {savedNote ? 'メモ編集' : 'メモ追加'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onPracticeQuizzes([q.id], `${q.category} / ${q.id}`, 'dictionarySearch')}
                          className="text-[var(--info)] hover:underline cursor-pointer"
                        >
                          この問題を解く →
                        </button>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed">{highlightMatch(q.question, search)}</p>
                    {savedNote && !isEditingNote && (
                      <div className="p-2.5 border border-[var(--info)]/30 bg-[var(--info-soft)]/40 rounded-[4px] text-xs text-[var(--text)] leading-relaxed">
                        <span className="font-bold text-[var(--info)] mr-1.5">自分用メモ:</span>
                        {highlightMatch(savedNote, search)}
                      </div>
                    )}
                    {isEditingNote && (
                      <div className="p-2.5 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2">
                        <textarea
                          rows={2}
                          value={editingNoteDraft}
                          onChange={(e) => setEditingNoteDraft(e.target.value)}
                          placeholder="自分用メモを入力（空欄で保存すると削除されます）"
                          className="w-full px-2.5 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                        />
                        <div className="flex justify-end gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setEditingNoteQuizId(null)}
                            className="px-2.5 py-1 border border-[var(--border)] rounded-[4px] cursor-pointer"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSaveNote(q.id, editingNoteDraft);
                              setEditingNoteQuizId(null);
                            }}
                            className="px-3 py-1 bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
                          >
                            保存
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredQuizzes.length === 0 && (
                <div className="p-8 text-center text-sm text-[var(--dim)]">
                  条件に一致する問題はありません。
                </div>
              )}
            </div>
          )}

          <AdSlot placement="reference" />

          {(searchMode === 'facts' ? filteredFacts.length : filteredQuizzes.length) > limit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setLimit((n) => n + 50)}
                className="px-4 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)] cursor-pointer"
              >
                さらに表示
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'review' && (
        <div className="space-y-5">
          {srEntries.orphanCount > 0 && (
            <div className="border border-[var(--border)] bg-[var(--surface-alt)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>現在収録されていない旧問題IDの学習データが {srEntries.orphanCount} 件あります。</span>
              <button
                type="button"
                onClick={() => {
                  const n = onCleanOrphanData();
                  setCleanedMsg(`${n} 件の旧データを整理しました。`);
                }}
                className="px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--surface)] rounded-[4px] cursor-pointer"
              >
                整理する
              </button>
            </div>
          )}
          {cleanedMsg && <div className="text-xs text-[var(--ok)]">{cleanedMsg}</div>}

          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="font-serif-jp text-lg font-bold">本日復習期日の問題</h3>
                <p className="text-xs text-[var(--dim)] tabular-nums">
                  期日到来: {allDueQuizIds.length} 問
                </p>
              </div>
              {allDueQuizIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[10, 20, 30].map(
                    (n) =>
                      allDueQuizIds.length > n && (
                        <button
                          key={n}
                          type="button"
                          onClick={() =>
                            onPracticeQuizzes(allDueQuizIds.slice(0, n), `本日の復習 ${n}問`, 'spacedRepetition')
                          }
                          className="px-3 py-1.5 border border-[var(--border)] rounded-[4px] cursor-pointer tabular-nums"
                        >
                          {n}問解く
                        </button>
                      )
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onPracticeQuizzes(allDueQuizIds, `本日の復習（全${allDueQuizIds.length}問）`, 'spacedRepetition')
                    }
                    className="px-3.5 py-1.5 bg-[var(--accent)] text-white rounded-[4px] font-medium cursor-pointer tabular-nums"
                  >
                    すべて復習（{allDueQuizIds.length}問）
                  </button>
                </div>
              )}
            </div>
            {allDueQuizIds.length === 0 && (
              <p className="text-sm text-[var(--dim)]">本日復習期日を迎えている問題はありません。</p>
            )}
          </section>

          <div className="space-y-2.5">
            {STAGE_META.map((st) => {
              const items = srEntries.valid.filter((i) => i.currentStage === st.stageVal);
              const dueCount =
                st.stageVal === 'completed'
                  ? 0
                  : items.filter((i) => i.nextReviewDate && i.nextReviewDate <= today).length;
              const isOpen = expandedStage === st.key;

              return (
                <div key={st.key} className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px]">
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedStage(isOpen ? null : st.key)}
                      className="flex items-center gap-2 text-left cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[var(--dim)]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[var(--dim)]" />
                      )}
                      <span className="font-bold text-sm">{st.label}</span>
                      <span className="text-xs text-[var(--dim)] tabular-nums">
                        {items.length}問{dueCount > 0 ? `（期日到来 ${dueCount}）` : ''}
                      </span>
                    </button>
                    {items.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onPracticeQuizzes(
                            items.map((i) => i.quizId),
                            st.label,
                            'stageReview'
                          )
                        }
                        className="text-xs px-3 py-1 border border-[var(--border)] rounded-[4px] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        このステージを演習
                      </button>
                    )}
                  </div>

                  {isOpen && (
                    <div className="border-t border-[var(--border)] divide-y divide-[var(--border)] max-h-80 overflow-y-auto">
                      {items.length === 0 ? (
                        <div className="p-4 text-xs text-[var(--dim)]">該当する問題はありません。</div>
                      ) : (
                        items.map((item) => {
                          const q = quizMap.get(item.quizId);
                          if (!q) return null;
                          return (
                            <div key={item.quizId} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                              <div className="space-y-0.5 flex-1">
                                <div className="text-[var(--dim)]">
                                  {q.category} ・ {q.sourceSection}
                                  {item.nextReviewDate ? ` ・ 次回 ${formatShortDate(item.nextReviewDate)}` : ''}
                                </div>
                                <div className="text-sm text-[var(--text)]">{q.question}</div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onPracticeQuizzes([q.id], `${q.category} / 復習`, 'stageReview')}
                                  className="px-2 py-1 border border-[var(--border)] rounded-[3px] cursor-pointer"
                                >
                                  解く
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onResetQuizProgress(q.id)}
                                  className="p-1 border border-[var(--border)] rounded-[3px] text-[var(--dim)] hover:text-[var(--accent)] cursor-pointer"
                                  title="この問題の進捗をリセット"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* 14日間棒グラフ（クリックで日別履歴表示） */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
              <h3 className="font-serif-jp text-lg font-bold">直近14日間の演習推移</h3>
              <span className="text-xs text-[var(--dim)]">日付をクリックするとその日の履歴を表示</span>
            </div>
            <div className="overflow-x-auto pb-1">
              <div className="grid grid-cols-14 gap-1.5 items-end h-40 pt-4 min-w-[520px]">
              {last14Days.map((d) => {
                const hPct = Math.round((d.count / maxDaily) * 100);
                const cPct = d.count > 0 ? Math.round((d.correct / d.count) * 100) : 0;
                const isSelected = selectedHistoryDate === d.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedHistoryDate(d.date)}
                    className={`flex flex-col items-center gap-1 h-full justify-end cursor-pointer rounded-[2px] ${
                      isSelected ? 'ring-1 ring-[var(--text)] p-0.5' : ''
                    }`}
                    title={`${d.label}: ${d.count}問（正解 ${d.correct}）`}
                  >
                    <span className="text-[10px] text-[var(--dim)] tabular-nums">
                      {d.count > 0 ? d.count : ''}
                    </span>
                    <div
                      className="w-full bg-[var(--surface-alt)] border border-[var(--border)] rounded-t-[2px] overflow-hidden flex flex-col justify-end"
                      style={{ height: `${Math.max(4, hPct)}%` }}
                    >
                      <div className="w-full bg-[var(--accent)]" style={{ height: `${cPct}%` }} />
                    </div>
                    <span className="text-[10px] text-[var(--dim)] tabular-nums">{d.label}</span>
                  </button>
                );
              })}
              </div>
            </div>

            {/* 選択日の解答履歴＆再演習 */}
            <div className="pt-4 border-t border-[var(--border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold tabular-nums">
                  {formatShortDate(selectedHistoryDate)} の演習履歴（{selectedDayLogs.length}問）
                </span>
                {selectedDayLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onPracticeQuizzes(
                        selectedDayLogs.map((l) => l.quizId),
                        `${formatShortDate(selectedHistoryDate)} の再演習`,
                        'dailyHistory'
                      )
                    }
                    className="text-xs px-3 py-1.5 bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
                  >
                    この日の問題を再演習
                  </button>
                )}
              </div>
              {selectedDayLogs.length === 0 ? (
                <p className="text-xs text-[var(--dim)]">この日の演習記録はありません。</p>
              ) : (
                <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[4px] max-h-56 overflow-y-auto">
                  {selectedDayLogs.map((l) => {
                    const q = quizMap.get(l.quizId);
                    return (
                      <div key={l.quizId} className="p-2.5 text-xs flex items-center justify-between gap-3">
                        <div className="truncate">
                          <span className="text-[var(--dim)] mr-2">[{l.category}]</span>
                          <span>{q?.question || l.quizId}</span>
                        </div>
                        <span className={l.isFullyCorrect ? 'text-[var(--ok)] shrink-0' : 'text-[var(--accent)] shrink-0'}>
                          {l.isFullyCorrect ? '正解' : '誤答'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 全問チャレンジ・級別進捗 */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-3">
              <h3 className="font-serif-jp text-lg font-bold">全問チャレンジ・級別進捗</h3>
              <span className="text-xs font-medium tabular-nums text-[var(--ok)]">
                全{quizzes.length || TOTAL_QUIZ_COUNT}問中{' '}
                {quizzes.length > 0
                  ? quizzes.filter((q) => Boolean(progress.history?.[q.id])).length
                  : Object.keys(progress.history || {}).length}
                問 解答済み
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {GRADE_ORDER.map((g) => {
                const list = quizzes.filter((q) => (q.grade || '2') === g);
                const solved = list.filter((q) => Boolean(progress.history?.[q.id])).length;
                const pct = list.length > 0 ? Math.round((solved / list.length) * 100) : 0;
                return (
                  <div
                    key={g}
                    className="p-3 border border-[var(--border)] rounded-[4px] bg-[var(--bg)] space-y-1"
                  >
                    <div className="text-xs font-bold">{GRADE_LABELS[g]}問題</div>
                    <div className="text-lg font-bold tabular-nums">
                      {solved}
                      <span className="text-xs font-normal text-[var(--dim)]"> / {list.length}</span>
                    </div>
                    <div className="text-[11px] text-[var(--dim)] tabular-nums">達成 {pct}%</div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 忘却曲線ステージ分布（クリックで復習管理へ） */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <h3 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
              忘却曲線ステージ分布
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
              {STAGE_META.map((st) => {
                const val = srEntries.valid.filter((i) => i.currentStage === st.stageVal).length;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      setExpandedStage(st.key);
                      setSubTab('review');
                    }}
                    className="p-3 border border-[var(--border)] rounded-[4px] bg-[var(--bg)] hover:border-[var(--border-strong)] cursor-pointer text-center"
                  >
                    <div className="text-xs text-[var(--dim)]">{st.label.replace('（', ' (').replace('）', ')')}</div>
                    <div className="text-xl font-bold tabular-nums mt-1">{val}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* AI弱点カルテへの導線 */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--info)]" />
                AI 弱点カルテ診断
              </div>
              <p className="text-xs text-[var(--dim)]">
                分野別正答率・誤答履歴（匿名統計のみ）をもとに、AIが優先復習プランを提案します。
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubTab('ai');
                onUrlFilterChange?.({ refSub: 'ai' });
              }}
              className="px-3.5 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
            >
              AI弱点カルテを診断する →
            </button>
          </section>

          {/* 分野別内訳 */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <h3 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
              分野別 正答・未習内訳
            </h3>
            <div className="space-y-3">
              {ALL_CATEGORIES.map((cat) => {
                const list = quizzes.filter((q) => q.category === cat);
                const solved = list.filter((q) => progress.history?.[q.id]).length;
                const correct = list.filter((q) => progress.history?.[q.id]?.isFullyCorrect).length;
                const pct = list.length > 0 ? Math.round((correct / list.length) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{cat}</span>
                      <span className="text-[var(--dim)] tabular-nums">
                        正解 {correct} / 解答 {solved} / 全 {list.length} 問（定着 {pct}%）
                      </span>
                    </div>
                    <div className="h-2 bg-[var(--surface-alt)] border border-[var(--border)] rounded-full overflow-hidden">
                      <div className="h-full bg-[var(--ok)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {subTab === 'ai' && (
        <div className="space-y-6">
          <AiWeaknessDiagnosisCard
            progress={progress}
            quizzes={quizzes}
            aiConfig={aiConfig}
            onPracticeWeak={onStartWeakReview}
            onOpenAiSettings={onOpenAiSettings}
          />
        </div>
      )}
    </div>
  );
};
