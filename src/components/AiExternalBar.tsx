import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { ExternalAiProvider, launchExternalAi } from '../services/aiService';

interface AiExternalBarProps {
  prompt: string;
  preferredProvider: ExternalAiProvider;
  label?: string;
  compact?: boolean;
}

export const AiExternalBar: React.FC<AiExternalBarProps> = ({
  prompt,
  preferredProvider,
  label = 'API不要・外部AIで続ける',
  compact = false,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedOnly, setCopiedOnly] = useState<boolean>(false);

  const handleLaunch = async (provider: ExternalAiProvider) => {
    const res = await launchExternalAi(provider, prompt);
    const tail = res.prefilledInUrl
      ? '長文の完全版プロンプトもクリップボードにコピーしました（必要に応じて貼り付けてください）。'
      : '長文のためプロンプトをクリップボードにコピーしました。開いた画面の入力欄に貼り付けて送信してください。';
    setFeedback(
      res.copied
        ? `${res.providerLabel} を開きました。${tail}`
        : `${res.providerLabel} を開きました。自動コピーできなかった場合は「プロンプトコピー」をお使いください。`
    );
  };

  const handleCopyOnly = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedOnly(true);
      setFeedback('構造化プロンプトをクリップボードにコピーしました。');
      setTimeout(() => setCopiedOnly(false), 2000);
    } catch {
      setFeedback('クリップボードへのコピーに失敗しました。ブラウザの権限設定をご確認ください。');
    }
  };

  const orderedProviders: Array<{ id: ExternalAiProvider; name: string }> =
    preferredProvider === 'deepseek'
      ? [
          { id: 'deepseek', name: 'DeepSeek で聞く' },
          { id: 'ecosia', name: 'Ecosia AI で聞く' },
        ]
      : [
          { id: 'ecosia', name: 'Ecosia AI で聞く' },
          { id: 'deepseek', name: 'DeepSeek で聞く' },
        ];

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[var(--dim)] font-medium">{label}:</span>
        {orderedProviders.map((p) => {
          const isPreferred = p.id === preferredProvider;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => void handleLaunch(p.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-[4px] cursor-pointer ${
                isPreferred
                  ? 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] font-medium hover:border-[var(--info)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--dim)] hover:text-[var(--text)] hover:border-[var(--border-strong)]'
              }`}
            >
              <ExternalLink className="w-3 h-3" />
              {p.name}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => void handleCopyOnly()}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] bg-[var(--bg)] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
        >
          {copiedOnly ? (
            <>
              <Check className="w-3 h-3 text-[var(--ok)]" />
              コピー済
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              プロンプトコピー
            </>
          )}
        </button>
      </div>
      {feedback && (
        <div className="text-[11px] text-[var(--info)] leading-relaxed">{feedback}</div>
      )}
    </div>
  );
};
