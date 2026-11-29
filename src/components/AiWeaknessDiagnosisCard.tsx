import React, { useMemo, useState } from 'react';
import { Settings, ShieldCheck, Sparkles } from 'lucide-react';
import {
  AiConfig,
  canRunInAppAi,
  getAiModeLabel,
  runAiCompletion,
} from '../services/aiService';
import { QuizQuestion, UserProgress } from '../types/app';
import { buildWeaknessDiagnosisPrompt } from '../utils/aiPrompts';
import { AiExternalBar } from './AiExternalBar';

interface AiWeaknessDiagnosisCardProps {
  progress: UserProgress;
  quizzes: QuizQuestion[];
  aiConfig: AiConfig;
  onPracticeWeak: () => void;
  onOpenAiSettings: () => void;
}

export const AiWeaknessDiagnosisCard: React.FC<AiWeaknessDiagnosisCardProps> = ({
  progress,
  quizzes,
  aiConfig,
  onPracticeWeak,
  onOpenAiSettings,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [diagnosis, setDiagnosis] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const built = useMemo(
    () => buildWeaknessDiagnosisPrompt(progress, quizzes),
    [progress, quizzes]
  );
  const { statsSummary } = built;
  const inAppReady = canRunInAppAi(aiConfig);

  const handleRunDiagnosis = async () => {
    setError(null);
    setLoading(true);
    try {
      const reply = await runAiCompletion({
        config: aiConfig,
        systemPrompt: built.systemPrompt,
        userPrompt: built.userPrompt,
        temperature: 0.35,
        maxTokens: 1500,
      });
      setDiagnosis(reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : '弱点カルテの生成に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--info)]" />
          <h3 className="font-serif-jp text-lg font-bold">弱点カルテ AI診断</h3>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--ok)]/50 bg-[var(--ok-soft)]/60 text-[var(--ok)] rounded-[3px]">
            <ShieldCheck className="w-3 h-3" />
            個人情報なし・匿名集計のみ送信
          </span>
          <button
            type="button"
            onClick={onOpenAiSettings}
            className="inline-flex items-center gap-1 text-[var(--info)] hover:underline cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            {getAiModeLabel(aiConfig)}
          </button>
        </div>
      </div>

      {/* 送信対象サマリープレビュー */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px]">
          <div className="text-[11px] text-[var(--dim)]">累計解答数</div>
          <div className="font-serif-jp text-lg font-bold tabular-nums mt-0.5">
            {statsSummary.totalSolved}問
          </div>
        </div>
        <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px]">
          <div className="text-[11px] text-[var(--dim)]">全体正答率</div>
          <div className="font-serif-jp text-lg font-bold tabular-nums mt-0.5">
            {statsSummary.overallAccuracy}%
          </div>
        </div>
        <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px]">
          <div className="text-[11px] text-[var(--dim)]">誤答蓄積数</div>
          <div className="font-serif-jp text-lg font-bold tabular-nums text-[var(--accent)] mt-0.5">
            {statsSummary.totalWrong}問
          </div>
        </div>
        <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px]">
          <div className="text-[11px] text-[var(--dim)]">要復習（期日到来）</div>
          <div className="font-serif-jp text-lg font-bold tabular-nums mt-0.5">
            {statsSummary.dueCount}問
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--dim)] leading-relaxed">
        分野別の正答数・誤答中の論点見出し（最大12問）・復習滞留件数の匿名統計のみをもとに、失点傾向と1週間の優先復習プランを診断します。メールアドレス・UID・自分用メモは送信されません。
      </p>

      <div className="flex flex-wrap items-center gap-3">
        {inAppReady && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRunDiagnosis()}
            className="px-4 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] disabled:opacity-40 cursor-pointer"
          >
            {loading ? '診断を生成中...' : 'アプリ内AIで弱点カルテを診断'}
          </button>
        )}
        {statsSummary.totalWrong > 0 && (
          <button
            type="button"
            onClick={onPracticeWeak}
            className="px-3.5 py-2 text-xs font-medium border border-[var(--accent)] text-[var(--accent)] rounded-[4px] hover:bg-[var(--accent-soft)] cursor-pointer tabular-nums"
          >
            苦手克服演習を始める（{statsSummary.totalWrong}問） →
          </button>
        )}
      </div>

      <div className="pt-2 border-t border-[var(--border)]">
        <AiExternalBar
          prompt={built.externalPrompt}
          preferredProvider={aiConfig.externalProvider}
          label="APIなしで外部AIに診断してもらう"
        />
      </div>

      {error && (
        <div className="p-3 border border-[var(--accent)]/50 bg-[var(--accent-soft)] rounded-[4px] text-xs text-[var(--accent)]">
          {error}
        </div>
      )}

      {diagnosis && (
        <div className="p-4 border border-[var(--border-strong)] bg-[var(--bg)] rounded-[4px] space-y-2">
          <div className="text-xs font-bold text-[var(--info)]">AI 弱点カルテ診断結果</div>
          <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">{diagnosis}</div>
        </div>
      )}
    </section>
  );
};
