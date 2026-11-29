import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Maximize2,
  PenLine,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { dataUrl, loadDailyNewsIssue } from '../data/dataLoader';
import {
  AiConfig,
  canRunInAppAi,
  extractJsonFromAiText,
  getAiModeLabel,
  runAiCompletion,
} from '../services/aiService';
import {
  DailyNewsIndexItem,
  DailyNewsIssue,
  QuizQuestion,
  UserProgress,
} from '../types/app';
import {
  ExtraQuestionDifficulty,
  GeneratedChoiceQuestion,
  GeneratedEssayQuestion,
  buildDailyNewsExtraQuestionsPrompt,
  buildEssayTaskFromNews,
} from '../utils/aiPrompts';
import { findRelatedQuizzesForIssue } from '../utils/newsMatcher';
import { AdSlot } from './AdSlot';
import { AiEssayWorkbench } from './AiEssayWorkbench';
import { AiExternalBar } from './AiExternalBar';

interface DailyNewsViewProps {
  indexList: DailyNewsIndexItem[];
  indexLoading: boolean;
  selectedDate: string | null;
  viewMode: 'issue' | 'archive';
  quizzes: QuizQuestion[];
  progress: UserProgress;
  aiConfig: AiConfig;
  onSelectIssue: (date: string) => void;
  onChangeViewMode: (mode: 'issue' | 'archive') => void;
  onToggleRead: (dateKey: string) => void;
  onToggleBookmark: (dateKey: string) => void;
  onPracticeRelated: (quizIds: string[], label: string) => void;
  onReportIssue: (date: string, title: string) => void;
  onOpenAiSettings: () => void;
}

function formatDateHeading(iso: string, weekday?: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  if (weekday) return `${y}年${m}月${d}日（${weekday}）`;
  const dt = new Date(y, m - 1, d);
  const wd = ['日', '月', '火', '水', '木', '金', '土'][dt.getDay()] ?? '';
  return `${y}年${m}月${d}日（${wd}）`;
}

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export const DailyNewsView: React.FC<DailyNewsViewProps> = ({
  indexList,
  indexLoading,
  selectedDate,
  viewMode,
  quizzes,
  progress,
  aiConfig,
  onSelectIssue,
  onChangeViewMode,
  onToggleRead,
  onToggleBookmark,
  onPracticeRelated,
  onReportIssue,
  onOpenAiSettings,
}) => {
  const latestDate = indexList[0]?.date || null;
  const activeDate = selectedDate || latestDate;

  const [issue, setIssue] = useState<DailyNewsIssue | null>(null);
  const [issueLoading, setIssueLoading] = useState<boolean>(false);
  const [summaryCatFilter, setSummaryCatFilter] = useState<string>('すべて');
  const [archiveQuery, setArchiveQuery] = useState<string>('');
  const [onlyUnread, setOnlyUnread] = useState<boolean>(false);
  const [onlySaved, setOnlySaved] = useState<boolean>(false);
  const [copiedDate, setCopiedDate] = useState<string | null>(null);

  // 予想問題の解答状態（問題番号 -> 選択した記号・確定状態）
  const [qSelections, setQSelections] = useState<Record<number, string>>({});
  const [qRevealed, setQRevealed] = useState<Record<number, boolean>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // 日刊時事AI拡張（記述挑戦＆予想問題おかわり生成）
  const [showFeatureEssay, setShowFeatureEssay] = useState<boolean>(false);
  const [extraDifficulty, setExtraDifficulty] = useState<ExtraQuestionDifficulty>('grade2');
  const [extraLoading, setExtraLoading] = useState<boolean>(false);
  const [extraError, setExtraError] = useState<string | null>(null);
  const [extraQuestions, setExtraQuestions] = useState<
    Array<GeneratedChoiceQuestion | GeneratedEssayQuestion>
  >([]);
  const [extraRawFallback, setExtraRawFallback] = useState<string | null>(null);
  const [extraSelections, setExtraSelections] = useState<Record<number, string>>({});
  const [extraRevealed, setExtraRevealed] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setSummaryCatFilter('すべて');
    setQSelections({});
    setQRevealed({});
    setLightboxIndex(null);
    setShowFeatureEssay(false);
    setExtraQuestions([]);
    setExtraRawFallback(null);
    setExtraError(null);
    setExtraSelections({});
    setExtraRevealed({});
    if (!activeDate || viewMode !== 'issue') return;
    let mounted = true;
    setIssueLoading(true);
    loadDailyNewsIssue(activeDate)
      .then((loaded) => {
        if (!mounted) return;
        setIssue(loaded);
        setIssueLoading(false);
      })
      .catch(() => {
        if (mounted) {
          setIssue(null);
          setIssueLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [activeDate, viewMode, reloadNonce]);

  const galleryItems = useMemo(() => {
    if (!issue) return [];
    const list: Array<{ src: string; alt: string; caption: string }> = [];
    if (issue.headerImage) {
      list.push({
        src: dataUrl(issue.headerImage),
        alt: issue.headerImageAlt || issue.title,
        caption: issue.featureTitle || issue.title,
      });
    }
    for (const sec of issue.summarySections || []) {
      for (const item of sec.items || []) {
        if (item.image) {
          list.push({
            src: dataUrl(item.image),
            alt: item.imageAlt || sec.category,
            caption: `${sec.category}・${item.imageAlt || '図解'}`,
          });
        }
      }
    }
    return list;
  }, [issue]);

  const openLightboxBySrc = (src: string) => {
    const idx = galleryItems.findIndex((g) => g.src === src);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const total = galleryItems.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowLeft' && total > 1) {
        e.preventDefault();
        setLightboxIndex((prev) => (prev === null ? null : (prev - 1 + total) % total));
      } else if (e.key === 'ArrowRight' && total > 1) {
        e.preventDefault();
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % total));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, galleryItems.length]);

  const lightboxItem = lightboxIndex !== null ? galleryItems[lightboxIndex] || null : null;

  const readSet = useMemo(() => new Set(progress.readNewsIds || []), [progress.readNewsIds]);
  const bookmarkSet = useMemo(
    () => new Set(progress.bookmarkedNewsIds || []),
    [progress.bookmarkedNewsIds]
  );

  const relatedMatch = useMemo(() => {
    if (!issue) return { quizzes: [], matchedKeywords: [], isExactKeywordMatch: false };
    return findRelatedQuizzesForIssue(issue, quizzes, 10);
  }, [issue, quizzes]);

  const extraPrompt = useMemo(() => {
    if (!issue) return null;
    return buildDailyNewsExtraQuestionsPrompt(issue, extraDifficulty, 2);
  }, [issue, extraDifficulty]);

  const featureEssayTask = useMemo(() => {
    if (!issue) return null;
    return buildEssayTaskFromNews(issue);
  }, [issue]);

  const handleGenerateExtraQuestions = async () => {
    if (!issue || !extraPrompt) return;
    setExtraError(null);
    setExtraQuestions([]);
    setExtraRawFallback(null);
    setExtraSelections({});
    setExtraRevealed({});
    setExtraLoading(true);
    try {
      const reply = await runAiCompletion({
        config: aiConfig,
        systemPrompt: extraPrompt.systemPrompt,
        userPrompt: extraPrompt.userPrompt,
        temperature: 0.45,
        maxTokens: 1800,
        expectJson: true,
      });
      const parsed = extractJsonFromAiText<Array<Record<string, unknown>>>(reply);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized: Array<GeneratedChoiceQuestion | GeneratedEssayQuestion> = [];
        parsed.forEach((raw, idx) => {
          const num = Number(raw.number) || idx + 1;
          if (extraDifficulty === 'essay' || raw.kind === 'essay') {
            normalized.push({
              kind: 'essay',
              number: num,
              question: String(raw.question || ''),
              modelAnswer: String(raw.modelAnswer || ''),
              explanation: String(raw.explanation || ''),
            });
          } else if (Array.isArray(raw.options) && raw.options.length === 4) {
            normalized.push({
              kind: 'choice',
              number: num,
              question: String(raw.question || ''),
              options: raw.options.map((o: { key?: string; text?: string }, i: number) => ({
                key: ((['ア', 'イ', 'ウ', 'エ'] as const)[i] || 'ア') as 'ア' | 'イ' | 'ウ' | 'エ',
                text: String(o?.text || ''),
              })),
              answer: String(raw.answer || 'ア').trim() as 'ア' | 'イ' | 'ウ' | 'エ',
              explanation: String(raw.explanation || ''),
            });
          }
        });
        if (normalized.length > 0) {
          setExtraQuestions(normalized);
        } else {
          setExtraRawFallback(reply);
        }
      } else {
        setExtraRawFallback(reply);
      }
    } catch (err) {
      setExtraError(err instanceof Error ? err.message : '予想問題の生成に失敗しました。');
    } finally {
      setExtraLoading(false);
    }
  };

  const filteredArchive = useMemo(() => {
    const q = archiveQuery.trim().toLowerCase();
    return indexList.filter((item) => {
      const idKey = `news-${item.date}`;
      if (onlyUnread && readSet.has(idKey)) return false;
      if (onlySaved && !bookmarkSet.has(idKey)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.featureTitle.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.date.includes(q)
      );
    });
  }, [indexList, archiveQuery, onlyUnread, onlySaved, readSet, bookmarkSet]);

  const handleCopyLink = async (date: string) => {
    const url = `${window.location.origin}${window.location.pathname}?tab=news&news=${encodeURIComponent(date)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedDate(date);
      setTimeout(() => setCopiedDate(null), 2000);
    } catch {
      // ignore
    }
  };

  if (indexLoading && indexList.length === 0) {
    return (
      <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 text-sm text-[var(--dim)]">
        日刊時事データを読み込んでいます...
      </div>
    );
  }

  if (indexList.length === 0) {
    return (
      <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-8 text-center space-y-2">
        <h2 className="font-serif-jp text-lg font-bold">日刊時事データはまだ登録されていません</h2>
        <p className="text-xs text-[var(--dim)]">
          <code>npm run sync:news</code> で Google Drive から <code>YYYY-MM-DD-news.md</code> を取り込むと紙面が表示されます。
        </p>
      </div>
    );
  }

  const activeIdx = activeDate ? indexList.findIndex((i) => i.date === activeDate) : 0;
  const newerDate = activeIdx > 0 ? indexList[activeIdx - 1].date : null;
  const olderDate = activeIdx >= 0 && activeIdx + 1 < indexList.length ? indexList[activeIdx + 1].date : null;
  const isLatestIssue = activeDate === latestDate;

  return (
    <div className="space-y-6">
      {/* 上部ナビ：最新号／指定日号 vs バックナンバー別ページ切替 */}
      <div className="no-print border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (latestDate) onSelectIssue(latestDate);
              onChangeViewMode('issue');
            }}
            className={`px-3.5 py-1.5 text-sm rounded-[4px] border cursor-pointer ${
              viewMode === 'issue' && isLatestIssue
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            最新号（{latestDate ? formatDateHeading(latestDate, indexList[0]?.weekday) : ''}）
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('archive')}
            className={`px-3.5 py-1.5 text-sm rounded-[4px] border cursor-pointer tabular-nums ${
              viewMode === 'archive'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            バックナンバー一覧（{indexList.length}号）
          </button>
        </div>

        {viewMode === 'issue' && indexList.length > 1 && (
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={!newerDate}
              onClick={() => newerDate && onSelectIssue(newerDate)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              新しい号
            </button>
            <button
              type="button"
              disabled={!olderDate}
              onClick={() => olderDate && onSelectIssue(olderDate)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] disabled:opacity-40 cursor-pointer"
            >
              前の号
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ページB：バックナンバー一覧ページ */}
      {viewMode === 'archive' ? (
        <div className="space-y-4">
          <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[var(--dim)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUnread}
                  onChange={(e) => setOnlyUnread(e.target.checked)}
                />
                未読のみ
              </label>
              <label className="inline-flex items-center gap-1.5 text-[var(--dim)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlySaved}
                  onChange={(e) => setOnlySaved(e.target.checked)}
                />
                保存のみ
              </label>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={archiveQuery}
                onChange={(e) => setArchiveQuery(e.target.value)}
                placeholder="日付・重要事項・語句で検索"
                className="pl-8 pr-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)] w-56"
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)] rounded-[4px]">
            {filteredArchive.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--dim)]">
                該当するバックナンバーはありません。
              </div>
            ) : (
              filteredArchive.map((item) => {
                const idKey = `news-${item.date}`;
                const isRead = readSet.has(idKey);
                const isSaved = bookmarkSet.has(idKey);
                const isLatest = item.date === latestDate;
                return (
                  <div
                    key={item.date}
                    className="p-5 flex flex-wrap items-start justify-between gap-4 hover:bg-[var(--surface-alt)]/40"
                  >
                    {item.headerImage && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectIssue(item.date);
                          onChangeViewMode('issue');
                        }}
                        className="w-full sm:w-40 aspect-video rounded-[4px] overflow-hidden border border-[var(--border)] bg-[var(--surface-alt)] shrink-0 cursor-pointer"
                      >
                        <img
                          src={dataUrl(item.headerImage)}
                          alt={item.headerImageAlt || item.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )}
                    <div className="space-y-1.5 flex-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold tabular-nums">
                          {formatDateHeading(item.date, item.weekday)}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 border rounded-[3px] ${
                            isLatest
                              ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border)] text-[var(--dim)]'
                          }`}
                        >
                          {isLatest ? '最新号' : 'バックナンバー'}
                        </span>
                        {isRead && (
                          <span className="px-1.5 py-0.5 border border-[var(--ok)]/50 text-[var(--ok)] rounded-[3px]">
                            既読
                          </span>
                        )}
                        {isSaved && (
                          <span className="px-1.5 py-0.5 border border-[var(--border)] text-[var(--dim)] rounded-[3px]">
                            保存済
                          </span>
                        )}
                      </div>
                      <h3 className="font-serif-jp text-base font-bold">
                        {item.featureTitle || item.title}
                      </h3>
                      <p className="text-xs text-[var(--dim)] leading-relaxed">{item.excerpt}…</p>
                      <div className="text-[11px] text-[var(--dim)] tabular-nums">
                        ニュースまとめ {item.newsItemCount}本（{item.categories.join('・')}） / 予想問題 {item.questionCount}問
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectIssue(item.date);
                        onChangeViewMode('issue');
                      }}
                      className="shrink-0 px-4 py-2 text-xs font-medium border border-[var(--border-strong)] rounded-[4px] bg-[var(--bg)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      この号を読む →
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : issueLoading ? (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 text-sm text-[var(--dim)]">
          紙面データを読み込んでいます...
        </div>
      ) : !issue ? (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-3">
          <p className="text-sm text-[var(--dim)]">
            紙面データを読み込めませんでした。ネットワーク接続（またはローカルプレビューサーバーの起動）を確認のうえ、再読み込みしてください。
          </p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-[var(--border-strong)] rounded-[4px] bg-[var(--bg)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            再読み込み
          </button>
        </div>
      ) : (
        /* ページA：選択号（デフォルトは最新号）の全内容紙面ビュー */
        <div className="space-y-8">
          {!isLatestIssue && (
            <div className="border border-[var(--border)] border-l-4 border-l-[var(--info)] bg-[var(--surface)] rounded-[4px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                現在は <strong>{formatDateHeading(issue.date, issue.weekday)}</strong> のバックナンバーを表示しています。
              </span>
              <button
                type="button"
                onClick={() => latestDate && onSelectIssue(latestDate)}
                className="text-[var(--info)] underline cursor-pointer"
              >
                最新号へ戻る
              </button>
            </div>
          )}

          {/* 紙面ヘッダー */}
          <header className="border-b-2 border-[var(--text)] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-[var(--dim)] tabular-nums">
                {formatDateHeading(issue.date, issue.weekday)} ・ 収録 {issue.newsItemCount}本 / 予想問題 {issue.questionCount}問
              </div>
              <h2 className="font-serif-jp text-xl sm:text-2xl font-bold">{issue.title}</h2>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                この号を印刷
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLink(issue.date)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedDate === issue.date ? 'コピー済' : 'URLコピー'}
              </button>
              <button
                type="button"
                onClick={() => onToggleRead(`news-${issue.date}`)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-[4px] cursor-pointer ${
                  readSet.has(`news-${issue.date}`)
                    ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]'
                    : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {readSet.has(`news-${issue.date}`) ? '既読' : '既読にする'}
              </button>
              <button
                type="button"
                onClick={() => onToggleBookmark(`news-${issue.date}`)}
                className={`p-1.5 border rounded-[4px] cursor-pointer ${
                  bookmarkSet.has(`news-${issue.date}`)
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                }`}
                aria-label="この号を保存"
                title="この号を保存"
              >
                <Bookmark
                  className="w-4 h-4"
                  fill={bookmarkSet.has(`news-${issue.date}`) ? 'currentColor' : 'none'}
                />
              </button>
            </div>
          </header>

          {/* 見出し画像（同フォルダ 00_header） */}
          {issue.headerImage && (
            <figure className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-3 space-y-2">
              <button
                type="button"
                onClick={() => openLightboxBySrc(dataUrl(issue.headerImage!))}
                className="group relative block w-full overflow-hidden rounded-[4px] border border-[var(--border)] bg-[var(--surface-alt)] cursor-pointer"
              >
                <img
                  src={dataUrl(issue.headerImage)}
                  alt={issue.headerImageAlt || issue.title}
                  className="w-full aspect-video object-cover"
                />
              </button>
              <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)] px-1">
                <span>本日の特集見出し：{issue.featureTitle || issue.title}</span>
                <button
                  type="button"
                  onClick={() => openLightboxBySrc(dataUrl(issue.headerImage!))}
                  className="no-print inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  画像を拡大
                </button>
              </figcaption>
            </figure>
          )}

          {/* 第1部：今日のニュースまとめ（全分野・全文） */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
              <h3 className="font-serif-jp text-lg sm:text-xl font-bold">今日のニュースまとめ</h3>
              <div className="no-print flex flex-wrap gap-1.5 text-xs">
                {['すべて', ...issue.categories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSummaryCatFilter(cat)}
                    className={`px-2.5 py-1 border rounded-[4px] cursor-pointer ${
                      summaryCatFilter === cat
                        ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                        : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              {issue.summarySections
                .filter((sec) => summaryCatFilter === 'すべて' || sec.category === summaryCatFilter)
                .map((sec) => (
                  <div key={sec.category} className="space-y-3">
                    <h4 className="inline-block text-xs font-bold tracking-wider px-2.5 py-1 border border-[var(--border-strong)] bg-[var(--surface-alt)] rounded-[3px]">
                      {sec.category}
                    </h4>
                    <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[4px]">
                      {sec.items.map((item, idx) => (
                        <div
                          key={idx}
                          className={
                            item.image
                              ? 'print-avoid-break p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start'
                              : 'print-avoid-break p-4 space-y-1.5'
                          }
                        >
                          <div
                            className={
                              item.image
                                ? 'md:col-span-7 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]'
                                : 'space-y-1.5 text-sm leading-relaxed text-[var(--dim)]'
                            }
                          >
                            <p>{renderFormattedText(item.text)}</p>
                            {item.source && (
                              <div className="text-[11px] text-[var(--dim)]">出典：{item.source}</div>
                            )}
                          </div>
                          {item.image && (
                            <div className="md:col-span-5">
                              <button
                                type="button"
                                onClick={() => openLightboxBySrc(dataUrl(item.image!))}
                                className="group block w-full text-left cursor-pointer space-y-1"
                              >
                                <img
                                  src={dataUrl(item.image)}
                                  alt={item.imageAlt || sec.category}
                                  loading="lazy"
                                  className="w-full aspect-video object-cover rounded-[4px] border border-[var(--border)] group-hover:border-[var(--border-strong)] bg-[var(--surface-alt)]"
                                />
                                <span className="no-print inline-flex items-center gap-1 text-[11px] text-[var(--dim)] group-hover:text-[var(--text)]">
                                  <Maximize2 className="w-3 h-3" />
                                  図解を拡大表示
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </section>

          {/* 第2部：今日の重要事項（特集全文） */}
          {issue.featureSections.length > 0 && (
            <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 space-y-6">
              <div className="border-b border-[var(--border)] pb-3">
                <div className="text-xs text-[var(--accent)] font-medium">今日の重要事項</div>
                <h3 className="font-serif-jp text-xl sm:text-2xl font-bold mt-1">
                  {issue.featureTitle}
                </h3>
              </div>

              <div className="space-y-6">
                {issue.featureSections.map((sec) => (
                  <div key={sec.heading} className="space-y-3">
                    <h4 className="font-serif-jp text-base sm:text-lg font-bold border-l-2 border-[var(--accent)] pl-3">
                      {sec.heading}
                    </h4>
                    <div className="space-y-3 text-sm leading-relaxed text-[var(--dim)]">
                      {sec.paragraphs.map((p, idx) => (
                        <div key={idx} className="space-y-1">
                          <p>{renderFormattedText(p.text)}</p>
                          {p.source && (
                            <div className="text-[11px] text-[var(--dim)]">出典：{p.source}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {featureEssayTask && (
                <div className="no-print pt-4 border-t border-[var(--border)] space-y-4">
                  <button
                    type="button"
                    onClick={() => setShowFeatureEssay((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[var(--border-strong)] rounded-[4px] bg-[var(--bg)] hover:border-[var(--info)] text-[var(--text)] cursor-pointer"
                  >
                    <PenLine className="w-3.5 h-3.5 text-[var(--info)]" />
                    {showFeatureEssay
                      ? '1級記述・論述トレーニングを閉じる'
                      : 'この重要事項で1級記述・論述に挑戦（AI添削対応）'}
                  </button>
                  {showFeatureEssay && (
                    <AiEssayWorkbench
                      facts={[]}
                      initialTask={featureEssayTask}
                      aiConfig={aiConfig}
                      onOpenAiSettings={onOpenAiSettings}
                      title="本日の特集テーマ・1級記述トレーニング"
                    />
                  )}
                </div>
              )}
            </section>
          )}

          {/* 第3部：予想問題（インタラクティブ演習） */}
          {issue.practiceQuestions.length > 0 && (
            <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 space-y-5">
              <div className="border-b border-[var(--border)] pb-3 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-serif-jp text-lg sm:text-xl font-bold">今日の予想問題</h3>
                  <span className="text-xs text-[var(--dim)]">選択肢を選んで答え合わせできます</span>
                </div>
                <p className="text-[11px] text-[var(--dim)]">
                  ※本コーナーは時事ニュースの読解力・確認を目的とした練習問題のため、解答履歴・正答率には記録されません（何度でも解き直せます）。
                </p>
              </div>

              <div className="space-y-6">
                {issue.practiceQuestions.map((pq) => {
                  const picked = qSelections[pq.number] || '';
                  const revealed = Boolean(qRevealed[pq.number]);
                  const isRight = picked === pq.answer;

                  return (
                    <div
                      key={pq.number}
                      className="p-4 sm:p-5 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-4"
                    >
                      <div className="text-sm sm:text-base font-medium leading-relaxed">
                        <span className="font-bold mr-2">問{pq.number}.</span>
                        {pq.question}
                      </div>

                      <div className="space-y-2">
                        {pq.options.map((opt) => {
                          const isSelected = picked === opt.key;
                          const isAns = opt.key === pq.answer;
                          let cls = 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]';
                          if (revealed) {
                            if (isAns) cls = 'border-[var(--ok)] bg-[var(--ok-soft)]';
                            else if (isSelected && !isAns) cls = 'border-[var(--accent)] bg-[var(--accent-soft)]';
                          } else if (isSelected) {
                            cls = 'border-[var(--text)] bg-[var(--surface-alt)]';
                          }

                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={revealed}
                              aria-pressed={isSelected}
                              onClick={() =>
                                setQSelections((prev) => ({
                                  ...prev,
                                  [pq.number]: prev[pq.number] === opt.key ? '' : opt.key,
                                }))
                              }
                              className={`w-full text-left p-3 border rounded-[4px] flex items-start gap-3 text-sm ${cls} ${
                                revealed ? 'cursor-default' : 'cursor-pointer'
                              }`}
                            >
                              <span className="shrink-0 w-6 h-6 border border-[var(--border-strong)] rounded-[3px] flex items-center justify-center text-xs font-bold bg-[var(--surface)]">
                                {opt.key}
                              </span>
                              <span className="leading-relaxed flex-1">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>

                      {!revealed ? (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={!picked}
                            onClick={() =>
                              setQRevealed((prev) => ({ ...prev, [pq.number]: true }))
                            }
                            className="px-4 py-2 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] disabled:opacity-40 cursor-pointer"
                          >
                            答え合わせ
                          </button>
                        </div>
                      ) : (
                        <div className="pt-3 border-t border-[var(--border)] space-y-2 text-xs leading-relaxed">
                          <div className="flex items-center justify-between">
                            <span className={`text-sm font-bold ${isRight ? 'text-[var(--ok)]' : 'text-[var(--accent)]'}`}>
                              {isRight ? '正解' : '不正解'}（正答：{pq.answer}）
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setQSelections((prev) => ({ ...prev, [pq.number]: '' }));
                                setQRevealed((prev) => ({ ...prev, [pq.number]: false }));
                              }}
                              className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              解き直す
                            </button>
                          </div>
                          <p className="text-sm text-[var(--dim)] leading-relaxed">
                            {renderFormattedText(pq.explanation)}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* AIで予想問題をおかわり生成 */}
              {extraPrompt && (
                <div className="no-print pt-5 border-t border-[var(--border)] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <Sparkles className="w-4 h-4 text-[var(--info)]" />
                      AIで予想問題をおかわり生成（記事内容に準拠）
                    </div>
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      className="text-xs text-[var(--info)] hover:underline cursor-pointer"
                    >
                      {getAiModeLabel(aiConfig)}（変更）
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {(
                      [
                        { id: 'grade2', label: '2級レベル（4択）' },
                        { id: 'grade1', label: '1級レベル（高難度）' },
                        { id: 'essay', label: '記述・論述式' },
                      ] as const
                    ).map((lv) => (
                      <button
                        key={lv.id}
                        type="button"
                        onClick={() => setExtraDifficulty(lv.id)}
                        className={`px-3 py-1.5 border rounded-[4px] cursor-pointer ${
                          extraDifficulty === lv.id
                            ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                            : 'border-[var(--border)] text-[var(--dim)] bg-[var(--bg)]'
                        }`}
                      >
                        {lv.label}
                      </button>
                    ))}
                    {canRunInAppAi(aiConfig) && (
                      <button
                        type="button"
                        disabled={extraLoading}
                        onClick={() => void handleGenerateExtraQuestions()}
                        className="px-4 py-1.5 font-medium bg-[var(--info)] text-white rounded-[4px] disabled:opacity-40 cursor-pointer"
                      >
                        {extraLoading ? '生成中...' : 'アプリ内AIで2問生成'}
                      </button>
                    )}
                  </div>

                  <AiExternalBar
                    prompt={extraPrompt.externalPrompt}
                    preferredProvider={aiConfig.externalProvider}
                    label="APIなしで外部AIに作成してもらう"
                    compact
                  />

                  {extraError && (
                    <div className="p-3 border border-[var(--accent)]/50 bg-[var(--accent-soft)] rounded-[4px] text-xs text-[var(--accent)]">
                      {extraError}
                    </div>
                  )}

                  {extraRawFallback && (
                    <div className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                      {extraRawFallback}
                    </div>
                  )}

                  {extraQuestions.length > 0 && (
                    <div className="space-y-4">
                      {extraQuestions.map((eq) =>
                        eq.kind === 'essay' ? (
                          <div
                            key={`ex-e-${eq.number}`}
                            className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] space-y-2.5"
                          >
                            <div className="text-sm font-medium leading-relaxed">
                              <span className="font-bold text-[var(--info)] mr-2">
                                追加 問{eq.number}（記述）.
                              </span>
                              {eq.question}
                            </div>
                            <details className="text-xs leading-relaxed">
                              <summary className="text-[var(--info)] cursor-pointer font-medium">
                                模範解答・解説を見る
                              </summary>
                              <div className="mt-2 p-3 border border-[var(--border)] bg-[var(--surface)] rounded-[4px] space-y-2">
                                <div>
                                  <div className="font-bold text-[var(--dim)] mb-0.5">模範解答例</div>
                                  <p className="text-sm">{eq.modelAnswer}</p>
                                </div>
                                {eq.explanation && (
                                  <div>
                                    <div className="font-bold text-[var(--dim)] mb-0.5">採点の着眼点</div>
                                    <p className="text-[var(--dim)]">{eq.explanation}</p>
                                  </div>
                                )}
                              </div>
                            </details>
                          </div>
                        ) : (
                          <div
                            key={`ex-c-${eq.number}`}
                            className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] space-y-3"
                          >
                            <div className="text-sm font-medium leading-relaxed">
                              <span className="font-bold text-[var(--info)] mr-2">
                                追加 問{eq.number}.
                              </span>
                              {eq.question}
                            </div>
                            <div className="space-y-2">
                              {eq.options.map((opt) => {
                                const picked = extraSelections[eq.number] === opt.key;
                                const revealed = Boolean(extraRevealed[eq.number]);
                                const isAns = opt.key === eq.answer;
                                let cls =
                                  'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]';
                                if (revealed) {
                                  if (isAns) cls = 'border-[var(--ok)] bg-[var(--ok-soft)]';
                                  else if (picked && !isAns)
                                    cls = 'border-[var(--accent)] bg-[var(--accent-soft)]';
                                } else if (picked) {
                                  cls = 'border-[var(--text)] bg-[var(--surface-alt)]';
                                }
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    disabled={revealed}
                                    onClick={() =>
                                      setExtraSelections((prev) => ({
                                        ...prev,
                                        [eq.number]: prev[eq.number] === opt.key ? '' : opt.key,
                                      }))
                                    }
                                    className={`w-full text-left p-2.5 border rounded-[4px] flex items-start gap-2.5 text-sm ${cls} ${
                                      revealed ? 'cursor-default' : 'cursor-pointer'
                                    }`}
                                  >
                                    <span className="shrink-0 w-6 h-6 border border-[var(--border-strong)] rounded-[3px] flex items-center justify-center text-xs font-bold bg-[var(--surface)]">
                                      {opt.key}
                                    </span>
                                    <span className="leading-relaxed flex-1">{opt.text}</span>
                                  </button>
                                );
                              })}
                            </div>
                            {!extraRevealed[eq.number] ? (
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  disabled={!extraSelections[eq.number]}
                                  onClick={() =>
                                    setExtraRevealed((prev) => ({ ...prev, [eq.number]: true }))
                                  }
                                  className="px-3.5 py-1.5 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] disabled:opacity-40 cursor-pointer"
                                >
                                  答え合わせ
                                </button>
                              </div>
                            ) : (
                              <div className="pt-2 border-t border-[var(--border)] space-y-1 text-xs leading-relaxed">
                                <div
                                  className={`font-bold ${
                                    extraSelections[eq.number] === eq.answer
                                      ? 'text-[var(--ok)]'
                                      : 'text-[var(--accent)]'
                                  }`}
                                >
                                  {extraSelections[eq.number] === eq.answer ? '正解' : '不正解'}
                                  （正答：{eq.answer}）
                                </div>
                                <p className="text-[var(--dim)]">{eq.explanation}</p>
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 第4部：収録問題との関連演習 */}
          {relatedMatch.quizzes.length > 0 && (
            <section className="no-print border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-sm font-bold">この記事の内容に関連する収録問題</div>
                {relatedMatch.matchedKeywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[var(--dim)]">抽出語句:</span>
                    {relatedMatch.matchedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--dim)]"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  onPracticeRelated(
                    relatedMatch.quizzes.map((q) => q.id),
                    `日刊時事: ${issue.featureTitle.slice(0, 20)}`
                  )
                }
                className="px-4 py-2.5 text-sm font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer tabular-nums"
              >
                関連問題（{relatedMatch.quizzes.length}問）を演習する →
              </button>
            </section>
          )}

          {/* 誤字・内容誤り報告 */}
          <div className="no-print border border-[var(--border)] bg-[var(--surface)] rounded-[4px] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)]">
            <span>この記事・予想問題に誤字や記載の誤りを見つけた場合</span>
            <button
              type="button"
              onClick={() => onReportIssue(issue.date, issue.featureTitle || issue.title)}
              className="inline-flex items-center gap-1 text-[var(--text)] hover:text-[var(--accent)] underline cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              この記事の誤字・内容を報告
            </button>
          </div>

          <AdSlot placement="reference" />
        </div>
      )}

      {/* 画像拡大モーダル（前後送り付きライトボックス） */}
      {lightboxItem && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.alt}
          onClick={() => setLightboxIndex(null)}
          className="no-print fixed inset-0 z-50 bg-black/85 p-4 sm:p-8 flex flex-col items-center justify-center gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2">
              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? null : (prev - 1 + galleryItems.length) % galleryItems.length
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    前の画像
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((prev) =>
                        prev === null ? null : (prev + 1) % galleryItems.length
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
                  >
                    次の画像
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <span className="text-white/90 tabular-nums px-2">
                {lightboxIndex + 1} / {galleryItems.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              閉じる（Esc）
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-5xl flex flex-col items-center gap-2"
          >
            <img
              src={lightboxItem.src}
              alt={lightboxItem.alt}
              className="max-h-[78vh] max-w-[92vw] w-auto h-auto object-contain rounded-[4px] border border-[var(--border)] bg-[var(--surface)]"
            />
            <div className="text-xs text-white/90 text-center px-2">
              {lightboxItem.caption}
              {galleryItems.length > 1 ? '（← / → キーで切替）' : ''}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
