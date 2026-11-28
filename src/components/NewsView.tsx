import React, { useMemo, useState } from 'react';
import { Bookmark, Check, Plus, Search } from 'lucide-react';
import { DEFAULT_NEWS_ITEMS } from '../data/newsData';
import { NewsCategory, NewsItem, UserProgress } from '../types/app';
import { loadGeminiApiKey } from '../utils/storage';

interface NewsViewProps {
  progress: UserProgress;
  customNews: NewsItem[];
  onAddNews: (item: NewsItem) => void;
  onToggleRead: (newsId: string) => void;
  onToggleBookmark: (newsId: string) => void;
  onPracticeCategory: (quizCategory: string) => void;
}

const CATEGORIES: NewsCategory[] = ['すべて', '国会', '選挙', '外交', '地方自治', '経済・社会'];

export const NewsView: React.FC<NewsViewProps> = ({
  progress,
  customNews,
  onAddNews,
  onToggleRead,
  onToggleBookmark,
  onPracticeCategory,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory>('すべて');
  const [query, setQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<NewsCategory, 'すべて'>>('国会');
  const [summary, setSummary] = useState('');
  const [studentPoint, setStudentPoint] = useState('');
  const [rawArticle, setRawArticle] = useState('');
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);

  const allNews = useMemo(() => [...customNews, ...DEFAULT_NEWS_ITEMS], [customNews]);
  const readSet = useMemo(() => new Set(progress.readNewsIds || []), [progress.readNewsIds]);
  const bookmarkSet = useMemo(
    () => new Set(progress.bookmarkedNewsIds || []),
    [progress.bookmarkedNewsIds]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNews.filter((item) => {
      if (selectedCategory !== 'すべて' && item.category !== selectedCategory) return false;
      if (onlyUnread && readSet.has(item.id)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.studentPoint.toLowerCase().includes(q)
      );
    });
  }, [allNews, selectedCategory, onlyUnread, readSet, query]);

  const mapToQuizCategory = (cat: Exclude<NewsCategory, 'すべて'>): string => {
    if (cat === '外交') return '国際';
    if (cat === '経済・社会') return '経済';
    if (cat === '地方自治') return '暮らし';
    return '政治';
  };

  const handleSummarizeWithGemini = async () => {
    const apiKey = loadGeminiApiKey();
    if (!apiKey) {
      setAiStatus('設定タブで Gemini API キーを登録すると本文から自動要約できます（手入力はそのまま利用可能です）。');
      return;
    }
    if (!rawArticle.trim()) {
      setAiStatus('要約したい記事本文を入力してください。');
      return;
    }
    setIsSummarizing(true);
    setAiStatus(null);
    try {
      const prompt = `以下のニュース記事を日本語で要約し、必ずJSONのみを返してください。
{"title":"30文字以内の見出し","category":"国会|選挙|外交|地方自治|経済・社会 のいずれか","summary":"120文字前後の要旨","studentPoint":"ニュース検定・生活視点の1行メモ"}
記事本文:
${rawArticle.trim()}`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!res.ok || !text) throw new Error(json?.error?.message || '要約に失敗しました');
      const parsed = JSON.parse(text);
      setTitle(parsed.title || '');
      if (['国会', '選挙', '外交', '地方自治', '経済・社会'].includes(parsed.category)) {
        setCategory(parsed.category);
      }
      setSummary(parsed.summary || '');
      setStudentPoint(parsed.studentPoint || '');
      setAiStatus('本文から要点を抽出しました。内容を確認して登録してください。');
    } catch (err) {
      setAiStatus(err instanceof Error ? err.message : '要約処理でエラーが発生しました');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    const now = new Date();
    const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
    onAddNews({
      id: `user-news-${Date.now()}`,
      category,
      title: title.trim(),
      summary: summary.trim(),
      studentPoint: studentPoint.trim() || '時事整理メモ',
      date: dateStr,
      readTime: '1分',
      relatedQuizCategory: mapToQuizCategory(category),
      isUserAdded: true,
    });
    setTitle('');
    setSummary('');
    setStudentPoint('');
    setRawArticle('');
    setAiStatus(null);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="font-serif-jp text-xl font-bold">時事ニュース整理</h2>
            <p className="text-xs text-[var(--dim)] mt-0.5">
              政治・外交・選挙・社会トピックの要点確認と、関連分野の問題演習を往復できます
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 border border-[var(--border-strong)] rounded-[4px] hover:bg-[var(--surface-alt)] font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddForm ? 'フォームを閉じる' : '記事メモを追加'}
          </button>
        </div>

        {showAddForm && (
          <form onSubmit={handleSubmit} className="p-4 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[4px] space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs text-[var(--dim)]">記事本文から要約（任意・Geminiキー設定時）</label>
                <button
                  type="button"
                  disabled={isSummarizing}
                  onClick={handleSummarizeWithGemini}
                  className="text-xs px-2.5 py-1 border border-[var(--border-strong)] bg-[var(--surface)] rounded-[4px] hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                >
                  {isSummarizing ? '要約中...' : '本文を要約して下書き入力'}
                </button>
              </div>
              <textarea
                rows={2}
                value={rawArticle}
                onChange={(e) => setRawArticle(e.target.value)}
                placeholder="記事の本文を貼り付けると下書きを自動入力できます（手入力のみの場合は空欄で構いません）"
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
              />
              {aiStatus && <div className="text-xs text-[var(--info)]">{aiStatus}</div>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-[var(--dim)] mb-1">見出し</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--dim)] mb-1">分類</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Exclude<NewsCategory, 'すべて'>)}
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
                >
                  {CATEGORIES.filter((c) => c !== 'すべて').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">要約・本文</label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--dim)] mb-1">試験・生活の視点メモ</label>
              <input
                value={studentPoint}
                onChange={(e) => setStudentPoint(e.target.value)}
                placeholder="例: 103万円の壁や公職選挙法との関連を整理"
                className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] cursor-pointer"
              >
                一覧に追加
              </button>
            </div>
          </form>
        )}

        {/* フィルタバー */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 text-xs rounded-[4px] border cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                    : 'bg-[var(--bg)] text-[var(--dim)] border-[var(--border)] hover:text-[var(--text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--dim)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnread}
                onChange={(e) => setOnlyUnread(e.target.checked)}
              />
              未読のみ
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="記事を検索"
                className="pl-8 pr-3 py-1 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)] w-40 sm:w-48"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 記事リスト */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((news) => {
          const isRead = readSet.has(news.id);
          const isSaved = bookmarkSet.has(news.id);
          const quizCat = news.relatedQuizCategory || mapToQuizCategory(news.category);

          return (
            <article
              key={news.id}
              className={`border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 flex flex-col justify-between gap-4 ${
                isRead ? 'opacity-80' : ''
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--dim)]">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[3px] font-medium text-[var(--text)]">
                      {news.category}
                    </span>
                    <span>{news.date}</span>
                    <span>読了 {news.readTime}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleRead(news.id)}
                      className={`p-1 border rounded-[3px] cursor-pointer ${
                        isRead
                          ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]'
                          : 'border-[var(--border)] text-[var(--dim)]'
                      }`}
                      title={isRead ? '既読を解除' : '既読にする'}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(news.id)}
                      className={`p-1 border rounded-[3px] cursor-pointer ${
                        isSaved
                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] text-[var(--dim)]'
                      }`}
                      title="ブックマーク"
                    >
                      <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                <h3 className="font-serif-jp text-base sm:text-lg font-bold leading-snug">
                  {news.title}
                </h3>
                <p className="text-sm text-[var(--dim)] leading-relaxed">{news.summary}</p>
              </div>

              <div className="space-y-3">
                <div className="pl-3 border-l-2 border-[var(--border-strong)] text-xs text-[var(--text)] leading-relaxed">
                  <span className="font-bold text-[var(--dim)] mr-1">要点:</span>
                  {news.studentPoint}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onPracticeCategory(quizCat)}
                    className="text-xs text-[var(--info)] hover:underline cursor-pointer"
                  >
                    関連分野「{quizCat}」の問題を解く →
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-8 text-center text-sm text-[var(--dim)]">
          条件に一致するニュース記事はありません。
        </div>
      )}
    </div>
  );
};
