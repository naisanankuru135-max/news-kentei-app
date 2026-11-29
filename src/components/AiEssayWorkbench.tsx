import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Settings, Sparkles } from 'lucide-react';
import { ALL_CATEGORIES } from '../data/dataLoader';
import {
  AiConfig,
  canRunInAppAi,
  extractJsonFromAiText,
  getAiModeLabel,
  runAiCompletion,
} from '../services/aiService';
import { FactItem } from '../types/app';
import {
  EssayGradingRubric,
  EssayTask,
  buildEssayGradingPrompt,
  buildEssayTaskFromFact,
} from '../utils/aiPrompts';
import { AiExternalBar } from './AiExternalBar';

interface AiEssayWorkbenchProps {
  facts: FactItem[];
  initialTask?: EssayTask | null;
  aiConfig: AiConfig;
  onOpenAiSettings: () => void;
  title?: string;
}

const RUBRIC_AXES: Array<{
  key: 'accuracy' | 'keywords' | 'perspectives' | 'structure';
  label: string;
}> = [
  { key: 'accuracy', label: '事実正確性' },
  { key: 'keywords', label: '重要語句網羅' },
  { key: 'perspectives', label: '多角的視点・対立軸' },
  { key: 'structure', label: '論理構成・字数適合' },
];

function clampScore(n: unknown, max: number): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(max, Math.round(num)));
}

export const AiEssayWorkbench: React.FC<AiEssayWorkbenchProps> = ({
  facts,
  initialTask = null,
  aiConfig,
  onOpenAiSettings,
  title = '1級対策 記述・論述トレーニング＆AI添削',
}) => {
  const [catFilter, setCatFilter] = useState<string>('すべて');
  const [task, setTask] = useState<EssayTask | null>(() => {
    if (initialTask) return initialTask;
    return facts.length > 0 ? buildEssayTaskFromFact(facts[0]) : null;
  });
  const [showHint, setShowHint] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [rubric, setRubric] = useState<EssayGradingRubric | null>(null);
  const [rawResult, setRawResult] = useState<string | null>(null);

  useEffect(() => {
    if (initialTask) {
      setTask(initialTask);
      setDraft('');
      setRubric(null);
      setRawResult(null);
      setError(null);
      setShowHint(false);
    } else if (!task && facts.length > 0) {
      setTask(buildEssayTaskFromFact(facts[0]));
    }
  }, [initialTask, facts]);

  const candidateFacts = useMemo(() => {
    if (catFilter === 'すべて') return facts;
    return facts.filter((f) => f.category === catFilter);
  }, [facts, catFilter]);

  const handlePickRandomTask = (targetCat = catFilter) => {
    const pool =
      targetCat === 'すべて' ? facts : facts.filter((f) => f.category === targetCat);
    if (pool.length === 0) return;
    const filtered = task && pool.length > 1 ? pool.filter((f) => f.id !== task.sourceId) : pool;
    const picked = filtered[Math.floor(Math.random() * filtered.length)] || pool[0];
    setTask(buildEssayTaskFromFact(picked));
    setDraft('');
    setRubric(null);
    setRawResult(null);
    setError(null);
    setShowHint(false);
  };

  const handleGradeInApp = async () => {
    if (!task) return;
    if (draft.trim().length < 20) {
      setError('添削を受けるには、20字以上の解答を入力してください。');
      return;
    }
    setError(null);
    setRubric(null);
    setRawResult(null);
    setLoading(true);
    try {
      const prompt = buildEssayGradingPrompt(task, draft, true);
      const reply = await runAiCompletion({
        config: aiConfig,
        systemPrompt: prompt.systemPrompt,
        userPrompt: prompt.userPrompt,
        temperature: 0.25,
        maxTokens: 1600,
        expectJson: true,
      });
      const parsed = extractJsonFromAiText<Partial<EssayGradingRubric>>(reply);
      if (parsed && parsed.accuracy && parsed.keywords && parsed.perspectives && parsed.structure) {
        const acc = clampScore(parsed.accuracy.score, 25);
        const kw = clampScore(parsed.keywords.score, 25);
        const per = clampScore(parsed.perspectives.score, 25);
        const str = clampScore(parsed.structure.score, 25);
        setRubric({
          totalScore: Number.isFinite(Number(parsed.totalScore))
            ? clampScore(parsed.totalScore, 100)
            : acc + kw + per + str,
          accuracy: { score: acc, comment: String(parsed.accuracy.comment || '') },
          keywords: { score: kw, comment: String(parsed.keywords.comment || '') },
          perspectives: { score: per, comment: String(parsed.perspectives.comment || '') },
          structure: { score: str, comment: String(parsed.structure.comment || '') },
          strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
          improvements: Array.isArray(parsed.improvements) ? parsed.improvements.map(String) : [],
          modelAnswer: String(parsed.modelAnswer || ''),
        });
      } else {
        setRawResult(reply);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI添削に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  const inAppReady = canRunInAppAi(aiConfig);
  const draftLen = draft.trim().length;
  const gradingPrompts = useMemo(
    () => (task ? buildEssayGradingPrompt(task, draft, false) : null),
    [task, draft]
  );

  if (!task) {
    return (
      <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 text-xs text-[var(--dim)]">
        論点データを読み込んでいます...
      </div>
    );
  }

  return (
    <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--info)]" />
          <h3 className="font-serif-jp text-lg font-bold">{title}</h3>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[3px] text-[var(--dim)]">
            {getAiModeLabel(aiConfig)}
          </span>
          <button
            type="button"
            onClick={onOpenAiSettings}
            className="inline-flex items-center gap-1 text-[var(--info)] hover:underline cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            AI設定
          </button>
        </div>
      </div>

      {/* 出題コントロール（論点から任意出題する場合） */}
      {facts.length > 0 && task.source !== 'news' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--dim)]">出題分野:</span>
            <select
              value={catFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCatFilter(next);
                handlePickRandomTask(next);
              }}
              className="px-2.5 py-1 border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
            >
              {['すべて', ...ALL_CATEGORIES].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="text-[var(--dim)] tabular-nums">（候補 {candidateFacts.length}件）</span>
          </div>
          <button
            type="button"
            onClick={() => handlePickRandomTask()}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[var(--border-strong)] rounded-[4px] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            別の論点を出題
          </button>
        </div>
      )}

      {/* 設問カード */}
      <div className="p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
          <span className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--text)]">
            {task.category}
          </span>
          <span className="font-medium text-[var(--text)]">{task.topicTitle}</span>
        </div>
        <p className="text-sm sm:text-base font-medium leading-relaxed">{task.promptText}</p>

        <div>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-[var(--info)] hover:underline cursor-pointer"
          >
            {showHint ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            根拠となる公式資料・事実を見る（ヒント）
          </button>
          {showHint && (
            <div className="mt-2 p-3 border border-[var(--border)] bg-[var(--surface)] rounded-[4px] text-xs leading-relaxed text-[var(--dim)] whitespace-pre-wrap max-h-48 overflow-y-auto">
              {task.referenceText}
            </div>
          )}
        </div>
      </div>

      {/* 記述入力エリア */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor={`essay-draft-${task.sourceId}`} className="font-medium">
            あなたの解答
          </label>
          <span
            className={`tabular-nums ${
              draftLen >= task.minChars && draftLen <= task.maxChars
                ? 'text-[var(--ok)] font-medium'
                : 'text-[var(--dim)]'
            }`}
          >
            {draftLen}字 / 目安 {task.minChars}〜{task.maxChars}字
          </span>
        </div>
        <textarea
          id={`essay-draft-${task.sourceId}`}
          rows={5}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="経緯・制度・数値と、対立する2つの視点や今後の課題を簡潔にまとめて記述してください（20字以上）。"
          className="w-full px-3 py-2.5 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)] leading-relaxed"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {inAppReady ? (
            <button
              type="button"
              disabled={loading || draftLen < 20}
              onClick={() => void handleGradeInApp()}
              className="px-4 py-2 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              {loading ? '4軸添削を実行中...' : 'アプリ内AIで4軸添削'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAiSettings}
              className="px-3.5 py-1.5 text-xs border border-[var(--border-strong)] rounded-[4px] text-[var(--info)] hover:border-[var(--info)] cursor-pointer"
            >
              アプリ内AIを使うには設定・同期へ →
            </button>
          )}
        </div>
      </div>

      {gradingPrompts && (
        <div className="pt-2 border-t border-[var(--border)]">
          <AiExternalBar
            prompt={gradingPrompts.externalPrompt}
            preferredProvider={aiConfig.externalProvider}
            label="APIなしで外部AIに添削してもらう"
          />
        </div>
      )}

      {error && (
        <div className="p-3 border border-[var(--accent)]/50 bg-[var(--accent-soft)] rounded-[4px] text-xs text-[var(--accent)]">
          {error}
        </div>
      )}

      {rubric && (
        <div className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] space-y-4">
          <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-2">
            <span className="text-sm font-bold">4軸ルーブリック添削結果</span>
            <span className="font-serif-jp text-2xl font-bold tabular-nums text-[var(--accent)]">
              {rubric.totalScore}
              <span className="text-xs font-normal text-[var(--dim)] ml-1">/ 100点</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {RUBRIC_AXES.map((axis) => {
              const item = rubric[axis.key];
              const pct = Math.round((item.score / 25) * 100);
              return (
                <div
                  key={axis.key}
                  className="p-3 border border-[var(--border)] bg-[var(--surface)] rounded-[4px] space-y-1.5"
                >
                  <div className="flex justify-between text-xs font-bold">
                    <span>{axis.label}</span>
                    <span className="tabular-nums">{item.score} / 25</span>
                  </div>
                  <div className="h-1.5 bg-[var(--surface-alt)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--ok)]" style={{ width: `${pct}%` }} />
                  </div>
                  {item.comment && (
                    <p className="text-xs text-[var(--dim)] leading-relaxed">{item.comment}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {rubric.strengths.length > 0 && (
              <div className="p-3 border border-[var(--ok)]/40 bg-[var(--ok-soft)]/50 rounded-[4px] space-y-1">
                <div className="font-bold text-[var(--ok)]">良い点</div>
                <ul className="list-disc pl-4 space-y-1 text-[var(--text)]">
                  {rubric.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            {rubric.improvements.length > 0 && (
              <div className="p-3 border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 rounded-[4px] space-y-1">
                <div className="font-bold text-[var(--accent)]">改善ポイント</div>
                <ul className="list-disc pl-4 space-y-1 text-[var(--text)]">
                  {rubric.improvements.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {rubric.modelAnswer && (
            <div className="p-3 border border-[var(--border)] bg-[var(--surface-alt)] rounded-[4px] space-y-1">
              <div className="text-xs font-bold text-[var(--dim)]">模範解答例</div>
              <p className="text-sm leading-relaxed">{rubric.modelAnswer}</p>
            </div>
          )}
        </div>
      )}

      {rawResult && (
        <div className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] space-y-2">
          <div className="text-xs font-bold text-[var(--info)]">AI 添削講評</div>
          <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">{rawResult}</div>
        </div>
      )}
    </section>
  );
};
