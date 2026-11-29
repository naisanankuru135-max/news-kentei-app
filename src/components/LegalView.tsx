import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, Send } from 'lucide-react';
import {
  FeedbackContextRef,
  FeedbackType,
  sendFeedback,
} from '../services/feedbackService';
import { LegalPageType } from '../utils/urlState';
import { TOTAL_FACT_COUNT, TOTAL_QUIZ_COUNT } from '../data/dataLoader';

export type { LegalPageType };

interface LegalViewProps {
  page: LegalPageType;
  onSelectPage: (page: LegalPageType) => void;
  onClose: () => void;
  initialContactType?: FeedbackType;
  initialContactRef?: FeedbackContextRef | null;
  onClearContactRef?: () => void;
}

const CONTACT_TYPES: Array<{ id: FeedbackType; label: string; hint: string }> = [
  { id: 'content_error', label: '誤字・内容の誤り', hint: '問題文・解説・時事記事の誤記など' },
  { id: 'bug', label: '不具合報告', hint: '表示崩れ・動作エラーなど' },
  { id: 'feature', label: '機能要望', hint: '改善アイデア・欲しい機能' },
  { id: 'inquiry', label: 'お問い合わせ', hint: 'その他全般のご連絡' },
];

export const LegalView: React.FC<LegalViewProps> = ({
  page,
  onSelectPage,
  onClose,
  initialContactType,
  initialContactRef,
  onClearContactRef,
}) => {
  const [contactType, setContactType] = useState<FeedbackType>(
    initialContactType || (initialContactRef ? 'content_error' : 'inquiry')
  );
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [email, setEmail] = useState('');
  const [includeDeviceInfo, setIncludeDeviceInfo] = useState(true);
  const [website, setWebsite] = useState(''); // ハニーポット
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedFallback, setCopiedFallback] = useState(false);

  useEffect(() => {
    if (initialContactType) setContactType(initialContactType);
    else if (initialContactRef) setContactType('content_error');
  }, [initialContactType, initialContactRef]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!content.trim()) {
      setErrorMsg('お問い合わせ内容を入力してください。');
      return;
    }

    setSubmitting(true);
    const result = await sendFeedback({
      type: contactType,
      title: title.trim(),
      content: content.trim(),
      email: email.trim() || undefined,
      contextRef: initialContactRef || null,
      includeDeviceInfo,
      website,
    });
    setSubmitting(false);

    if (result.ok) {
      setSent(true);
      setTitle('');
      setContent('');
      onClearContactRef?.();
    } else {
      setErrorMsg(result.error || '送信に失敗しました。');
    }
  };

  const handleCopyDraft = async () => {
    const typeLabel = CONTACT_TYPES.find((t) => t.id === contactType)?.label || contactType;
    const lines = [
      `[${typeLabel}] ${title || '（件名なし）'}`,
      initialContactRef
        ? `対象: ${initialContactRef.type === 'quiz' ? '問題' : '日刊時事'} ${initialContactRef.label || initialContactRef.id} (${initialContactRef.id})`
        : '',
      '',
      content,
    ]
      .filter((l, idx, arr) => !(l === '' && idx === 1 && !arr[1]))
      .join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedFallback(true);
      setTimeout(() => setCopiedFallback(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-xs px-3 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          学習帳へ戻る
        </button>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'about', label: 'このサイトについて' },
              { id: 'privacy', label: 'プライバシーポリシー' },
              { id: 'disclaimer', label: '免責事項・利用規約' },
              { id: 'contact', label: 'お問い合わせ' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPage(item.id)}
              className={`px-3 py-1.5 border rounded-[4px] cursor-pointer ${
                page === item.id
                  ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-medium'
                  : 'border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {page === 'privacy' && (
        <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-5 text-sm leading-relaxed">
          <header className="border-b border-[var(--border)] pb-3">
            <h2 className="font-serif-jp text-xl font-bold">プライバシーポリシー・外部送信について</h2>
            <p className="text-xs text-[var(--dim)] mt-1">最終改定日: 2026年11月29日</p>
          </header>

          <section className="space-y-2">
            <h3 className="font-bold">1. 学習データの保存</h3>
            <p className="text-[var(--dim)]">
              本サービスはログインなしでも利用でき、解答履歴・復習スケジュール・メモ・模試スコアは原則としてご利用のブラウザ内（localStorage）に保存されます。任意で Firebase アカウントへログインした場合に限り、端末間同期のために Google Cloud Firestore 上のユーザー専用領域へ保存されます。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">2. 広告配信（Google AdSense）について</h3>
            <p className="text-[var(--dim)]">
              本サイトでは第三者配信の広告サービス（Google AdSense）を利用する場合があります。広告配信事業者は、利用者の興味に応じた広告を表示するため Cookie 等を使用することがあります。Cookie を無効にする設定やパーソナライズ広告の無効化は、Google の{' '}
              <a
                href="https://adssettings.google.com/"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--info)] underline"
              >
                広告設定ページ
              </a>{' '}
              および{' '}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--info)] underline"
              >
                Google 広告ポリシー
              </a>{' '}
              から確認・変更できます。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">3. 電気通信事業法（外部送信規律）に基づく表示</h3>
            <p className="text-[var(--dim)]">
              本サービスでは機能提供・お問い合わせ受付・広告配信のために、以下の外部事業者へ情報が送信される場合があります。
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-[var(--border)] border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-alt)] border-b border-[var(--border)] text-left">
                    <th className="p-2.5 font-medium">送信先サービス</th>
                    <th className="p-2.5 font-medium">送信される情報</th>
                    <th className="p-2.5 font-medium">利用目的</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  <tr>
                    <td className="p-2.5 font-medium">Google Firebase (Auth / Firestore)</td>
                    <td className="p-2.5 text-[var(--dim)]">認証トークン、UID、学習履歴・メモJSON（ログイン時のみ）</td>
                    <td className="p-2.5 text-[var(--dim)]">ログイン認証および端末間の学習データ同期</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-medium">Discord Inc.（お問い合わせフォーム送信時のみ）</td>
                    <td className="p-2.5 text-[var(--dim)]">お問い合わせ内容、任意記入のメールアドレス、環境情報（同意時のみ）</td>
                    <td className="p-2.5 text-[var(--dim)]">不具合報告・誤記訂正・ご意見の運営者通知および返信対応</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-medium">
                      AI 学習アシスト利用先（Google Gemini API / DeepSeek / OpenAI互換 / Ecosia AI・実行時のみ）
                    </td>
                    <td className="p-2.5 text-[var(--dim)]">
                      ユーザーが実行した問題文・公式論点・質問文・匿名化された集計値のみ（APIキーは端末{' '}
                      <code>localStorage</code> のみ保存・クラウド非同期）
                    </td>
                    <td className="p-2.5 text-[var(--dim)]">AI 解説チューター、予想問題生成、弱点カルテ診断の生成</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-medium">Google AdSense（広告有効化時）</td>
                    <td className="p-2.5 text-[var(--dim)]">閲覧URL、IPアドレス、Cookie識別子、端末情報</td>
                    <td className="p-2.5 text-[var(--dim)]">広告の表示、不正クリック防止、配信最適化</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 font-medium">Google Fonts</td>
                    <td className="p-2.5 text-[var(--dim)]">IPアドレス、リクエストヘッダ</td>
                    <td className="p-2.5 text-[var(--dim)]">日本語Webフォント（Shippori Mincho B1 等）の配信</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </article>
      )}

      {page === 'disclaimer' && (
        <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-5 text-sm leading-relaxed">
          <header className="border-b border-[var(--border)] pb-3">
            <h2 className="font-serif-jp text-xl font-bold">免責事項・利用規約</h2>
            <p className="text-xs text-[var(--dim)] mt-1">時事能力をつけるクイズ・ニュース検定総合学習帳（非公式学習ツール）</p>
          </header>

          <section className="space-y-2">
            <h3 className="font-bold">1. 非公式サービスである旨の明記</h3>
            <p className="text-[var(--dim)]">
              本サイトは個人による非公式の学習支援ツールであり、日本ニュース時事能力検定協会および関係出版社・主催団体とは一切関係ありません。公式テキスト・公式問題集の購入および最新の試験要項・日程の確認は必ず公式サイトをご参照ください。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">2. 内容の正確性・最新性に関する免責</h3>
            <p className="text-[var(--dim)]">
              収録された問題・解説・論点テキスト・日刊時事記事は作成時点の情報・統計・制度に基づいて整理されていますが、法改正や国際情勢の変化により内容が最新と異なる場合があります。本サイトの利用によって生じたいかなる損害や合否結果についても、運営者は一切の責任を負いません。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">3. 禁止事項</h3>
            <p className="text-[var(--dim)]">
              過度な自動スクレイピング、サーバー・API への不正負荷、および本サイトのデータの無断商用再配布はご遠慮ください。
            </p>
          </section>
        </article>
      )}

      {page === 'about' && (
        <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-5 text-sm leading-relaxed">
          <header className="border-b border-[var(--border)] pb-3">
            <h2 className="font-serif-jp text-xl font-bold">このサイトについて</h2>
          </header>

          <section className="space-y-2">
            <h3 className="font-bold">時事能力をつけるクイズ・ニュース検定総合学習帳とは</h3>
            <p className="text-[var(--dim)]">
              政治・経済・国際・暮らし・社会環境の5分野にわたる演習問題（{TOTAL_QUIZ_COUNT.toLocaleString('ja-JP')}問／3〜1級・公務員試験・教員採用試験分類対応）と公式論点インデックス（{TOTAL_FACT_COUNT.toLocaleString('ja-JP')}件）、忘却曲線に基づく5段階の復習スケジュール、40問の本番形式模試、日々の時事整理（日刊時事）を1つにまとめた Web 学習帳です。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">お問い合わせ・誤字報告</h3>
            <p className="text-[var(--dim)]">
              アカウント登録なしで利用できる専用のお問い合わせフォーム（開発者通知連携）をご用意しています。また、公開リポジトリの{' '}
              <a
                href="https://github.com/naisanankuru135-max/news-kentei-app/issues"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--info)] underline"
              >
                GitHub Issues
              </a>{' '}
              からもご連絡いただけます。
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onSelectPage('contact')}
                className="px-4 py-2 text-xs font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                お問い合わせフォームを開く →
              </button>
            </div>
          </section>
        </article>
      )}

      {page === 'contact' && (
        <article className="border border-[var(--border)] bg-[var(--surface)] rounded-[4px] p-6 space-y-5 text-sm leading-relaxed">
          <header className="border-b border-[var(--border)] pb-3">
            <h2 className="font-serif-jp text-xl font-bold">お問い合わせ・誤字報告</h2>
            <p className="text-xs text-[var(--dim)] mt-1">
              問題の誤りや不具合、機能改善のご要望をアカウント不要で開発者へ送信できます。
            </p>
          </header>

          {sent ? (
            <div className="py-8 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-[var(--ok)] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-serif-jp text-lg font-bold">送信が完了しました</h3>
                <p className="text-xs text-[var(--dim)]">
                  ご報告ありがとうございます。開発者の通知チャンネルへ正常に送信されました。
                </p>
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-4 py-2 text-xs border border-[var(--border)] rounded-[4px] cursor-pointer"
                >
                  続けて別の内容を送信する
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium bg-[var(--text)] text-[var(--bg)] rounded-[4px] cursor-pointer"
                >
                  学習帳へ戻る
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="space-y-5">
              {/* 対象リファレンス（問題・記事から遷移した場合） */}
              {initialContactRef && (
                <div className="p-3 border border-[var(--border-strong)] bg-[var(--surface-alt)] rounded-[4px] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    対象：{initialContactRef.type === 'quiz' ? '収録問題' : '日刊時事'}{' '}
                    <strong className="font-semibold">
                      {initialContactRef.label || initialContactRef.id}
                    </strong>{' '}
                    <span className="text-[var(--dim)]">({initialContactRef.id})</span>
                  </span>
                  {onClearContactRef && (
                    <button
                      type="button"
                      onClick={onClearContactRef}
                      className="text-[var(--dim)] hover:text-[var(--text)] underline cursor-pointer"
                    >
                      対象指定を解除
                    </button>
                  )}
                </div>
              )}

              {/* 種別選択 */}
              <div className="space-y-2">
                <div className="text-xs font-bold">お問い合わせ種別</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CONTACT_TYPES.map((t) => {
                    const active = contactType === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setContactType(t.id)}
                        className={`p-2.5 text-left border rounded-[4px] cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--dim)] hover:text-[var(--text)]'
                        }`}
                      >
                        <div className="text-xs font-bold">{t.label}</div>
                        <div className="text-[11px] opacity-80 mt-0.5 leading-snug">{t.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 件名 */}
              <div className="space-y-1.5">
                <label htmlFor="contact-title" className="block text-xs font-bold">
                  件名（任意）
                </label>
                <input
                  id="contact-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例: 選択肢2の年号表記について / モバイル表示の崩れ"
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
              </div>

              {/* 本文 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="contact-content" className="font-bold">
                    内容・詳細 <span className="text-[var(--accent)]">*必須</span>
                  </label>
                  <span className="text-[11px] text-[var(--dim)] tabular-nums">
                    {content.length} / 2000
                  </span>
                </div>
                <textarea
                  id="contact-content"
                  rows={5}
                  maxLength={2000}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="具体的な状況や修正箇所をご記入ください。"
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)] leading-relaxed"
                />
              </div>

              {/* 返信用メール */}
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="block text-xs font-bold">
                  返信用メールアドレス（任意・返信が必要な場合のみ）
                </label>
                <input
                  id="contact-email"
                  type="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@domain.com（空欄可）"
                  className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-[4px] bg-[var(--bg)]"
                />
              </div>

              {/* スパム防止用ハニーポット（人間ユーザーには非表示） */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {/* 環境情報トグル */}
              <label className="flex items-start gap-2.5 p-3 border border-[var(--border)] bg-[var(--bg)] rounded-[4px] cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={includeDeviceInfo}
                  onChange={(e) => setIncludeDeviceInfo(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-bold block">ブラウザ・表示URL情報を添付する</span>
                  <span className="text-[var(--dim)]">
                    不具合の再現確認のため、使用中のブラウザ情報・送信日時・現在のURLを添えて送信します。
                  </span>
                </span>
              </label>

              {errorMsg && (
                <div className="p-3 border border-[var(--accent)] bg-[var(--accent-soft)] rounded-[4px] text-xs space-y-2">
                  <div className="font-medium text-[var(--accent)]">{errorMsg}</div>
                  <div className="flex flex-wrap items-center gap-3 text-[var(--dim)]">
                    <button
                      type="button"
                      onClick={() => void handleCopyDraft()}
                      className="underline hover:text-[var(--text)] cursor-pointer"
                    >
                      {copiedFallback ? '入力内容をコピーしました' : '入力内容をクリップボードにコピー'}
                    </button>
                    <a
                      href="https://github.com/naisanankuru135-max/news-kentei-app/issues"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--info)] underline"
                    >
                      GitHub Issues で報告する
                    </a>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[var(--dim)]">
                  ※送信内容は運営者の Discord 通知チャンネルへ直接届きます。
                </span>
                <button
                  type="submit"
                  disabled={!content.trim() || submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium bg-[var(--accent)] text-white rounded-[4px] hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? '送信中...' : '開発者（Discord）へ送信する'}
                </button>
              </div>
            </form>
          )}
        </article>
      )}
    </div>
  );
};
