import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, Copy, Flag, RotateCcw, StickyNote } from 'lucide-react';
import { AiConfig } from '../services/aiService';
import { FactItem, OptionKey, QuizNoteEntry, QuizQuestion } from '../types/app';
import { shuffleWithSeed } from '../utils/prng';
import { isAnswerFullyCorrect } from '../utils/storage';
import { EXAM_TAG_LABELS, GRADE_LABELS } from '../utils/studyCourses';
import { AdSlot } from './AdSlot';
import { AiQuizTutorPanel } from './AiQuizTutorPanel';

interface QuizPermalinkViewProps {
  quiz: QuizQuestion;
  sequentialNumber: number;
  categoryNumber: number;
  factMap: Map<string, FactItem>;
  quizNotes?: Record<string, QuizNoteEntry>;
  aiConfig: AiConfig;
  onSaveNote: (quizId: string, text: string) => void;
  onReportQuiz: (quiz: QuizQuestion) => void;
  onGoHome: () => void;
  onJumpToFact: (factId: string) => void;
  onOpenAiSettings: () => void;
}

export const QuizPermalinkView: React.FC<QuizPermalinkViewProps> = ({
  quiz,
  sequentialNumber,
  categoryNumber,
  factMap,
  quizNotes,
  aiConfig,
  onSaveNote,
  onReportQuiz,
  onGoHome,
  onJumpToFact,
  onOpenAiSettings,
}) => {
  const [selected, setSelected] = useState<OptionKey[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const existingNote = quizNotes?.[quiz.id]?.text || '';
  const [noteOpen, setNoteOpen] = useState<boolean>(Boolean(existingNote));
  const [noteDraft, setNoteDraft] = useState<string>(existingNote);
  const [noteSaved, setNoteSaved] = useState<boolean>(false);

  useEffect(() => {
    const next = quizNotes?.[quiz.id]?.text || '';
    setNoteDraft(next);
    setNoteOpen(Boolean(next));
    setNoteSaved(false);
  }, [quiz.id]);

  const displayedOptions = useMemo(() => {
    const seed = quiz.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + 2026;
    return shuffleWithSeed(quiz.options, seed);
  }, [quiz]);

  const toggleOption = (key: OptionKey) => {
    if (revealed) return;
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idxMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
      if (e.key in idxMap) {
        const opt = displayedOptions[idxMap[e.key]];
        if (opt) toggleOption(opt.key);
      } else if (e.key === 'Enter' && !revealed && selected.length > 0) {
        e.preventDefault();
        setRevealed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const isCorrect = isAnswerFullyCorrect(selected, quiz.correctAnswers);

  const handleCopy = async () => {
    const url = `${window.location.origin}${window.location.pathname}?q=${encodeURIComponent(quiz.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3 text-xs">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1 px-3 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          総合学習帳のトップへ
        </button>
        <div className="flex items-center gap-2 tabular-nums text-[var(--dim)]">
          <span>
            通し番号 #{String(sequentialNumber).padStart(3, '0')}（{quiz.category} #{categoryNumber}）
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border)] rounded-[4px] hover:text-[var(--text)] cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            {copied ? 'コピー済' : 'URLコピー'}
          </button>
        </div>
      </div>

      <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 bg-[var(--surface-alt)] border border-[var(--border)] rounded-[3px] font-medium">
            {quiz.category}
          </span>
          {quiz.grade && (
            <span className="px-2 py-0.5 border border-[var(--info)]/40 bg-[var(--info-soft)]/50 text-[var(--info)] rounded-[3px] font-medium">
              {GRADE_LABELS[quiz.grade]}
            </span>
          )}
          {(quiz.examTags || []).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 border border-[var(--border)] rounded-[3px] text-[11px] text-[var(--dim)]"
            >
              {EXAM_TAG_LABELS[tag]}
            </span>
          ))}
          <span className="text-[var(--dim)]">{quiz.sourceSection}</span>
        </div>

        <h2 className="text-base sm:text-lg font-medium leading-relaxed">{quiz.question}</h2>

        <div className="space-y-2.5">
          {displayedOptions.map((opt, idx) => {
            const isPicked = selected.includes(opt.key);
            const isAns = quiz.correctAnswers.includes(opt.key);
            let cls = 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]';
            if (revealed) {
              if (isAns) cls = 'border-[var(--ok)] bg-[var(--ok-soft)]';
              else if (isPicked && !isAns) cls = 'border-[var(--accent)] bg-[var(--accent-soft)]';
            } else if (isPicked) {
              cls = 'border-[var(--text)] bg-[var(--surface-alt)]';
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={revealed}
                onClick={() => toggleOption(opt.key)}
                aria-pressed={isPicked}
                className={`w-full text-left p-3.5 border rounded-[4px] transition-colors flex items-start gap-3 ${cls} ${
                  revealed ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="shrink-0 w-6 h-6 border border-[var(--border-strong)] rounded-[3px] flex items-center justify-center text-xs font-bold tabular-nums bg-[var(--surface)]">
                  {revealed && isAns ? (
                    <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                  ) : isPicked && !revealed ? (
                    <Check className="w-3.5 h-3.5 text-[var(--text)]" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="text-sm leading-relaxed flex-1">{opt.text}</span>
              </button>
            );
          })}
        </div>

        {!revealed ? (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[var(--dim)]">
              該当する選択肢をすべて選択（1つ〜複数可・再タップで解除）
            </span>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => setRevealed(true)}
              className="px-5 py-2 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              回答を確定する
            </button>
          </div>
        ) : (
          <div className="pt-4 border-t border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`text-sm font-bold ${isCorrect ? 'text-[var(--ok)]' : 'text-[var(--accent)]'}`}>
                {isCorrect ? '正解' : '不正解'}
                <span className="ml-2 font-normal text-xs text-[var(--dim)]">
                  （正答:{' '}
                  {displayedOptions
                    .map((o, idx) => (quiz.correctAnswers.includes(o.key) ? `肢${idx + 1}` : null))
                    .filter(Boolean)
                    .join('・')}
                  ）
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected([]);
                  setRevealed(false);
                }}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                もう一度解く
              </button>
            </div>

            <div className="p-3.5 bg-[var(--surface-alt)] rounded-[4px] text-sm leading-relaxed">
              <div className="text-xs font-bold text-[var(--dim)] mb-1">全体解説</div>
              {quiz.explanations.overall}
            </div>

            <div className="space-y-1.5 text-xs leading-relaxed">
              {displayedOptions.map((opt, idx) => {
                const isAns = quiz.correctAnswers.includes(opt.key);
                return (
                  <div
                    key={opt.key}
                    className={`p-2.5 rounded-[4px] border ${
                      isAns
                        ? 'border-[var(--ok)]/50 bg-[var(--ok-soft)]/50'
                        : 'border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <span className="font-bold mr-1.5">肢{idx + 1}（{isAns ? '正' : '誤'}）:</span>
                    {quiz.explanations.details[opt.key]}
                  </div>
                );
              })}
            </div>

            {quiz.coveredFactIds && quiz.coveredFactIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-[var(--dim)]">関連論点:</span>
                {quiz.coveredFactIds.map((fid) => {
                  const fact = factMap.get(fid);
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => onJumpToFact(fid)}
                      className="text-xs px-2 py-0.5 border border-[var(--border)] rounded-[3px] text-[var(--info)] hover:border-[var(--info)] cursor-pointer"
                    >
                      {fact?.topic || fid}
                    </button>
                  );
                })}
              </div>
            )}

            <AiQuizTutorPanel
              quiz={quiz}
              displayedOptions={displayedOptions}
              userAnswers={selected}
              relatedFacts={(quiz.coveredFactIds || [])
                .map((fid) => factMap.get(fid))
                .filter((f): f is FactItem => Boolean(f))}
              aiConfig={aiConfig}
              existingNote={noteDraft}
              onSaveNote={(nextText) => {
                setNoteDraft(nextText);
                setNoteOpen(true);
                setNoteSaved(true);
                onSaveNote(quiz.id, nextText);
              }}
              onOpenAiSettings={onOpenAiSettings}
            />

            <AdSlot placement="explanation" className="mt-2" />
          </div>
        )}

        {/* 自分用メモ（付箋）＆誤り報告 */}
        <div className="no-print pt-3 border-t border-[var(--border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[4px] cursor-pointer ${
                existingNote
                  ? 'border-[var(--info)] text-[var(--info)] bg-[var(--info-soft)]/50'
                  : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              {existingNote ? '自分用メモ（保存済）' : noteOpen ? 'メモを閉じる' : '自分用メモを書く'}
            </button>

            <button
              type="button"
              onClick={() => onReportQuiz(quiz)}
              className="inline-flex items-center gap-1 text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              誤字・内容の誤りを報告
            </button>
          </div>

          {noteOpen && (
            <div className="p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] space-y-2">
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  setNoteSaved(false);
                }}
                placeholder="この問題の覚え方や間違えたポイントを記録（同期対応・空欄保存で削除）"
                className="w-full px-2.5 py-1.5 text-xs border border-[var(--border)] rounded-[4px] bg-[var(--surface)]"
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--ok)]">{noteSaved ? 'メモを保存しました' : ''}</span>
                <button
                  type="button"
                  onClick={() => {
                    onSaveNote(quiz.id, noteDraft);
                    setNoteSaved(true);
                  }}
                  className="px-3 py-1 bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
                >
                  メモを保存
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
};
