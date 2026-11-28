import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ALL_FACT_CATEGORIES, ALL_FACTS } from '../data/facts';
import { ALL_CATEGORIES, ALL_QUIZZES } from '../data/quizzes';
import { UserProgress } from '../types/app';
import { addDays, getTodayString } from '../utils/storage';

interface ReferenceViewProps {
  progress: UserProgress;
  highlightedFactId: string | null;
  onClearHighlight: () => void;
  onPracticeQuizzes: (quizIds: string[], label: string) => void;
}

export const ReferenceView: React.FC<ReferenceViewProps> = ({
  progress,
  highlightedFactId,
  onClearHighlight,
  onPracticeQuizzes,
}) => {
  const [subTab, setSubTab] = useState<'dictionary' | 'analytics'>('dictionary');
  const [categoryFilter, setCategoryFilter] = useState<string>('すべて');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(50);

  const factToQuizzes = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const q of ALL_QUIZZES) {
      for (const fid of q.coveredFactIds || []) {
        const list = map.get(fid) || [];
        list.push(q.id);
        map.set(fid, list);
      }
    }
    return map;
  }, []);

  const filteredFacts = useMemo(() => {
    if (highlightedFactId) {
      const target = ALL_FACTS.filter((f) => f.id === highlightedFactId);
      if (target.length > 0) return target;
    }
    const q = search.trim().toLowerCase();
    return ALL_FACTS.filter((f) => {
      if (categoryFilter !== 'すべて' && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.factText.toLowerCase().includes(q) ||
        (f.topic || '').toLowerCase().includes(q) ||
        f.section.toLowerCase().includes(q)
      );
    });
  }, [highlightedFactId, categoryFilter, search]);

  const last14Days = useMemo(() => {
    const today = getTodayString();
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
  }, [progress.dailyLogs]);

  const maxDaily = Math.max(10, ...last14Days.map((d) => d.count));

  const srStages = useMemo(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, completed: 0 };
    for (const item of Object.values(progress.spacedRepetition || {})) {
      if (item.currentStage === 'completed') counts.completed++;
      else counts[item.currentStage]++;
    }
    return counts;
  }, [progress.spacedRepetition]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('dictionary')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer ${
              subTab === 'dictionary'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            公式論点辞書（{ALL_FACTS.length}件）
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analytics')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-[4px] border cursor-pointer ${
              subTab === 'analytics'
                ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
            }`}
          >
            学習履歴・定着分析
          </button>
        </div>
      </div>

      {subTab === 'dictionary' ? (
        <div className="space-y-4">
          <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {['すべて', ...ALL_FACT_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onClearHighlight();
                      setCategoryFilter(cat);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-[4px] border cursor-pointer ${
                      categoryFilter === cat && !highlightedFactId
                        ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)]'
                        : 'border-[var(--border)] text-[var(--dim)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => {
                    onClearHighlight();
                    setSearch(e.target.value);
                  }}
                  placeholder="論点・キーワード検索"
                  className="pl-8 pr-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--bg)] w-52"
                />
              </div>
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

          <div className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)] rounded-[4px]">
            {filteredFacts.slice(0, limit).map((fact) => {
              const relatedIds = factToQuizzes.get(fact.id) || [];
              return (
                <div key={fact.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--dim)]">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--text)]">
                        {fact.category}
                      </span>
                      <span>{fact.section}</span>
                      {fact.topic && <span className="font-medium text-[var(--text)]">{fact.topic}</span>}
                    </div>
                    {relatedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onPracticeQuizzes(relatedIds, fact.topic || fact.section)
                        }
                        className="text-[var(--info)] hover:underline cursor-pointer"
                      >
                        関連問題（{relatedIds.length}問）を解く →
                      </button>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed">{fact.factText}</p>
                </div>
              );
            })}
          </div>

          {filteredFacts.length > limit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setLimit((n) => n + 50)}
                className="px-4 py-2 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)] cursor-pointer"
              >
                さらに表示（残り {filteredFacts.length - limit} 件）
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* 14日間棒グラフ */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
              <h3 className="font-serif-jp text-lg font-bold">直近14日間の演習推移</h3>
              <span className="text-xs text-[var(--dim)]">棒の高さ＝解答数（濃色＝正解）</span>
            </div>
            <div className="grid grid-cols-14 gap-1.5 items-end h-40 pt-4">
              {last14Days.map((d) => {
                const hPct = Math.round((d.count / maxDaily) * 100);
                const cPct = d.count > 0 ? Math.round((d.correct / d.count) * 100) : 0;
                return (
                  <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[10px] text-[var(--dim)] tabular-nums">
                      {d.count > 0 ? d.count : ''}
                    </span>
                    <div
                      className="w-full bg-[var(--surface-alt)] border border-[var(--border)] rounded-t-[2px] overflow-hidden flex flex-col justify-end"
                      style={{ height: `${Math.max(4, hPct)}%` }}
                      title={`${d.label}: ${d.count}問（正解 ${d.correct}）`}
                    >
                      <div
                        className="w-full bg-[var(--accent)]"
                        style={{ height: `${cPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-[var(--dim)] tabular-nums">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 忘却曲線ステージ分布 */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <h3 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
              忘却曲線ステージ分布
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
              {[
                { label: 'Stage 1 (1日)', val: srStages[1] },
                { label: 'Stage 2 (3日)', val: srStages[2] },
                { label: 'Stage 3 (1週)', val: srStages[3] },
                { label: 'Stage 4 (2週)', val: srStages[4] },
                { label: 'Stage 5 (1月)', val: srStages[5] },
                { label: '完全習得', val: srStages.completed },
              ].map((s) => (
                <div key={s.label} className="p-3 border border-[var(--border)] rounded-[4px] bg-[var(--bg)]">
                  <div className="text-xs text-[var(--dim)]">{s.label}</div>
                  <div className="text-xl font-bold tabular-nums mt-1">{s.val}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 分野別内訳 */}
          <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-3">
            <h3 className="font-serif-jp text-lg font-bold border-b border-[var(--border)] pb-3">
              分野別 正答・未習内訳
            </h3>
            <div className="space-y-3">
              {ALL_CATEGORIES.map((cat) => {
                const list = ALL_QUIZZES.filter((q) => q.category === cat);
                const solved = list.filter((q) => progress.history?.[q.id]).length;
                const correct = list.filter((q) => progress.history?.[q.id]?.isFullyCorrect).length;
                const pct = Math.round((correct / Math.max(1, list.length)) * 100);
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
    </div>
  );
};
