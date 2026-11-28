import React, { useMemo, useState } from 'react';
import { Bookmark, Check, ExternalLink, Search } from 'lucide-react';
import { ALL_CATEGORIES } from '../data/dataLoader';
import { DailyNewsEntry, QuizQuestion, UserProgress } from '../types/app';
import { findRelatedQuizzesForNews, stripNewsDatePrefix } from '../utils/newsMatcher';
import { AdSlot } from './AdSlot';

interface DailyNewsViewProps {
  news: DailyNewsEntry[];
  quizzes: QuizQuestion[];
  loading: boolean;
  progress: UserProgress;
  onToggleRead: (newsId: string) => void;
  onToggleBookmark: (newsId: string) => void;
  onPracticeRelated: (quizIds: string[], label: string) => void;
}

function formatDateHeading(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  const wd = ['日', '月', '火', '水', '木', '金', '土'][dt.getDay()] ?? '';
  return `${y}年${m}月${d}日（${wd}）`;
}

export const DailyNewsView: React.FC<DailyNewsViewProps> = ({
  news,
  quizzes,
  loading,
  progress,
  onToggleRead,
  onToggleBookmark,
  onPracticeRelated,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('すべて');
  const [query, setQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [expandedBodyIds, setExpandedBodyIds] = useState<Record<string, boolean>>({});

  const readSet = useMemo(() => new Set(progress.readNewsIds || []), [progress.readNewsIds]);
  const bookmarkSet = useMemo(
    () => new Set(progress.bookmarkedNewsIds || []),
    [progress.bookmarkedNewsIds]
  );

  const filteredNews = useMemo(() => {
    const q = query.trim().toLowerCase();
    return news.filter((item) => {
      if (categoryFilter !== 'すべて' && item.category !== categoryFilter) return false;
      if (onlyUnread && readSet.has(item.id)) return false;
      if (onlyBookmarked && !bookmarkSet.has(item.id)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q) ||
        (item.bodyMarkdown || '').toLowerCase().includes(q) ||
        (item.keyPoints || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [news, categoryFilter, onlyUnread, onlyBookmarked, readSet, bookmarkSet, query]);

  const toggleBody = (id: string) => {
    setExpandedBodyIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="font-serif-jp text-xl font-bold">日刊時事アーカイブ</h2>
            <p className="text-xs text-[var(--dim)] mt-0.5">
              毎日のニュース要点と収録881問の関連問題を自動で結びつけて確認できます
            </p>
          </div>
          <span className="text-xs text-[var(--dim)] tabular-nums">
            収録 {news.length} 件
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {['すべて', ...ALL_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 text-xs rounded-[4px] border cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                    : 'bg-[var(--bg)] text-[var(--dim)] border-[var(--border)] hover:text-[var(--text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--dim)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnread}
                onChange={(e) => setOnlyUnread(e.target.checked)}
              />
              未読のみ
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--dim)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyBookmarked}
                onChange={(e) => setOnlyBookmarked(e.target.checked)}
              />
              保存のみ
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="記事・語句を検索"
                className="pl-8 pr-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)] w-44 sm:w-52"
              />
            </div>
          </div>
        </div>
      </section>

      {loading && news.length === 0 ? (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 text-sm text-[var(--dim)]">
          日刊時事データを読み込んでいます...
        </div>
      ) : filteredNews.length === 0 ? (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-8 text-center text-sm text-[var(--dim)]">
          条件に一致する記事はありません。
        </div>
      ) : (
        <div className="space-y-4">
          {filteredNews.map((entry) => {
            const isRead = readSet.has(entry.id);
            const isBookmarked = bookmarkSet.has(entry.id);
            const cleanHeadline = stripNewsDatePrefix(entry.title);
            const match = findRelatedQuizzesForNews(entry, quizzes, 10);
            const isExpanded = Boolean(expandedBodyIds[entry.id]);

            return (
              <article
                key={entry.id}
                className={`border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3 ${
                  isRead ? 'opacity-80' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-medium text-[var(--text)]">
                      {formatDateHeading(entry.date)}
                    </span>
                    <span className="px-2 py-0.5 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[3px] text-[var(--text)]">
                      {entry.category}
                    </span>
                    {entry.sourceLabel && (
                      <span className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px]">
                        {entry.sourceLabel}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleRead(entry.id)}
                      className={`inline-flex items-center gap-1 px-2 py-1 border rounded-[3px] cursor-pointer ${
                        isRead
                          ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]'
                          : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      {isRead ? '既読' : '未読'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(entry.id)}
                      className={`p-1 border rounded-[3px] cursor-pointer ${
                        isBookmarked
                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
                      }`}
                      aria-label="記事を保存"
                      title="記事を保存"
                    >
                      <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                <h3 className="font-serif-jp text-base sm:text-lg font-bold leading-snug text-[var(--text)]">
                  {cleanHeadline}
                </h3>

                {entry.summary && (
                  <p className="text-sm text-[var(--dim)] leading-relaxed">{entry.summary}</p>
                )}

                {entry.keyPoints && entry.keyPoints.length > 0 && (
                  <ul className="pl-4 border-l-2 border-[var(--border-strong)] space-y-1 text-xs text-[var(--text)]">
                    {entry.keyPoints.map((pt, idx) => (
                      <li key={idx}>・{pt}</li>
                    ))}
                  </ul>
                )}

                {entry.bodyMarkdown && isExpanded && (
                  <div className="p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] text-sm leading-relaxed whitespace-pre-line">
                    {entry.bodyMarkdown}
                  </div>
                )}

                <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {match.matchedKeywords.length > 0 && (
                      <>
                        <span className="text-[var(--dim)]">関連語句:</span>
                        {match.matchedKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--dim)]"
                          >
                            {kw}
                          </span>
                        ))}
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {entry.bodyMarkdown && (
                      <button
                        type="button"
                        onClick={() => toggleBody(entry.id)}
                        className="text-[var(--text)] underline cursor-pointer"
                      >
                        {isExpanded ? '本文を閉じる' : '本文を読む'}
                      </button>
                    )}
                    {entry.sourceUrl && (
                      <a
                        href={entry.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] hover:underline"
                      >
                        note で読む
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {match.quizzes.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onPracticeRelated(
                            match.quizzes.map((q) => q.id),
                            `時事関連: ${cleanHeadline.slice(0, 22)}`
                          )
                        }
                        className="text-[var(--info)] font-medium hover:underline cursor-pointer tabular-nums"
                      >
                        {match.isExactKeywordMatch
                          ? `関連問題（${match.quizzes.length}問）を解く →`
                          : `同分野（${entry.category} ${match.quizzes.length}問）を解く →`}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdSlot placement="reference" />
    </div>
  );
};
