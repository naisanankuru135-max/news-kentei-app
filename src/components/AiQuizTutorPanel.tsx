import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, PlusCircle, Send, Settings, Sparkles } from 'lucide-react';
import {
  AiConfig,
  canRunInAppAi,
  getAiModeLabel,
  runAiCompletion,
} from '../services/aiService';
import { FactItem, OptionKey, QuizOption, QuizQuestion } from '../types/app';
import { buildQuizTutorPrompt } from '../utils/aiPrompts';
import { AiExternalBar } from './AiExternalBar';

interface AiQuizTutorPanelProps {
  quiz: QuizQuestion;
  displayedOptions: QuizOption[];
  userAnswers: OptionKey[];
  relatedFacts: FactItem[];
  aiConfig: AiConfig;
  existingNote: string;
  onSaveNote: (text: string) => void;
  onOpenAiSettings: () => void;
}

const QUICK_CHIPS: Array<{ label: string; instruction: string }> = [
  {
    label: '誤答の理由をやさしく',
    instruction:
      'この問題で誤答となる選択肢がなぜ誤りなのか、紛らわしいポイントとセットで中学生にもわかる言葉で整理してください。',
  },
  {
    label: '似た制度と比較表',
    instruction:
      'この問題に登場する制度・機関・数値について、混同しやすい類似制度や関連事項と比べた簡潔な比較表（Markdown表）を作ってください。',
  },
  {
    label: '暗記ポイント3行',
    instruction:
      '試験直前の見直し用に、この問題から絶対落とせない暗記ポイントを3行（箇条書き）に圧縮してまとめてください。',
  },
  {
    label: '背景・最新動向',
    instruction:
      'このニュース・制度が議論されている歴史的背景や社会的対立点、ニュース検定1級で問われやすい発展論点を教えてください。',
  },
];

export const AiQuizTutorPanel: React.FC<AiQuizTutorPanelProps> = ({
  quiz,
  displayedOptions,
  userAnswers,
  relatedFacts,
  aiConfig,
  existingNote,
  onSaveNote,
  onOpenAiSettings,
}) => {
  const [open, setOpen] = useState<boolean>(false);
  const [customInstruction, setCustomInstruction] = useState<string>(QUICK_CHIPS[0].instruction);
  const [loading, setLoading] = useState<boolean>(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appendedNotice, setAppendedNotice] = useState<boolean>(false);

  useEffect(() => {
    setAnswer(null);
    setError(null);
    setAppendedNotice(false);
    setCustomInstruction(QUICK_CHIPS[0].instruction);
  }, [quiz.id]);

  const inAppReady = canRunInAppAi(aiConfig);
  const modeLabel = getAiModeLabel(aiConfig);

  const builtPrompt = useMemo(
    () => buildQuizTutorPrompt(quiz, displayedOptions, userAnswers, relatedFacts, customInstruction),
    [quiz, displayedOptions, userAnswers, relatedFacts, customInstruction]
  );

  const executeTutor = async (instructionText: string) => {
    setOpen(true);
    setCustomInstruction(instructionText);
    setAppendedNotice(false);
    setError(null);
    if (!inAppReady) {
      return;
    }
    const req = buildQuizTutorPrompt(
      quiz,
      displayedOptions,
      userAnswers,
      relatedFacts,
      instructionText
    );
    setLoading(true);
    try {
      const reply = await runAiCompletion({
        config: aiConfig,
        systemPrompt: req.systemPrompt,
        userPrompt: req.userPrompt,
        temperature: 0.35,
        maxTokens: 1200,
      });
      setAnswer(reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI解説の生成に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  const handleAppendToNote = () => {
    if (!answer) return;
    const prefix = existingNote.trim() ? `${existingNote.trim()}\n\n--- [AI要約] ---\n` : '[AI要約]\n';
    onSaveNote(`${prefix}${answer.trim()}`);
    setAppendedNotice(true);
  };

  return (
    <div className="no-print border border-[var(--border)] bg-[var(--bg)] rounded-[4px]">
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)] cursor-pointer"
        >
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <Sparkles className="w-3.5 h-3.5 text-[var(--info)]" />
          AI 解説チューター（公式論点根拠つき）
        </button>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="px-2 py-0.5 border border-[var(--border)] bg-[var(--surface)] rounded-[3px] text-[var(--dim)]">
            {modeLabel}
          </span>
          <button
            type="button"
            onClick={onOpenAiSettings}
            className="inline-flex items-center gap-1 text-[var(--info)] hover:underline cursor-pointer"
          >
            <Settings className="w-3 h-3" />
            AI設定
          </button>
        </div>
      </div>

      {open && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border)] space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((chip) => {
              const selected = customInstruction === chip.instruction;
              return (
                <button
                  key={chip.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void executeTutor(chip.instruction)}
                  className={`px-2.5 py-1 text-xs border rounded-[4px] cursor-pointer disabled:opacity-50 ${
                    selected
                      ? 'border-[var(--info)] bg-[var(--info-soft)] text-[var(--info)] font-medium'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeTutor(customInstruction);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="質問やリクエストを入力（例：肢2の条約との違いを簡潔に）"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
            />
            {inAppReady && (
              <button
                type="submit"
                disabled={loading || !customInstruction.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[var(--info)] text-white rounded-[4px] disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3 h-3" />
                {loading ? '生成中...' : 'アプリ内AIに聞く'}
              </button>
            )}
          </form>

          {error && (
            <div className="p-2.5 border border-[var(--accent)]/50 bg-[var(--accent-soft)] rounded-[4px] text-xs text-[var(--accent)]">
              {error}
            </div>
          )}

          {answer && (
            <div className="p-3 border border-[var(--border-strong)] bg-[var(--surface)] rounded-[4px] space-y-2.5">
              <div className="text-xs font-bold text-[var(--info)] flex items-center justify-between gap-2">
                <span>AI 解説結果</span>
                <button
                  type="button"
                  onClick={handleAppendToNote}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--info)]/50 bg-[var(--info-soft)]/50 text-[var(--info)] rounded-[3px] hover:bg-[var(--info-soft)] cursor-pointer"
                >
                  <PlusCircle className="w-3 h-3" />
                  この内容を自分用メモに追記
                </button>
              </div>
              <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-[var(--text)]">
                {answer}
              </div>
              {appendedNotice && (
                <div className="text-[11px] text-[var(--ok)]">
                  自分用メモへ追記・保存しました（下のメモ欄から確認・編集できます）。
                </div>
              )}
            </div>
          )}

          <div className="pt-1 border-t border-[var(--border)]/70">
            <AiExternalBar
              prompt={builtPrompt.externalPrompt}
              preferredProvider={aiConfig.externalProvider}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
};
