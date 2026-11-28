import React from 'react';
import { ChevronLeft } from 'lucide-react';

export type LegalPageType = 'privacy' | 'disclaimer' | 'about';

interface LegalViewProps {
  page: LegalPageType;
  onSelectPage: (page: LegalPageType) => void;
  onClose: () => void;
}

export const LegalView: React.FC<LegalViewProps> = ({
  page,
  onSelectPage,
  onClose,
}) => {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-xs px-3 py-1.5 border border-[var(--border)] rounded-[4px] text-[var(--dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          学習帳へ戻る
        </button>
        <div className="flex gap-1.5 text-xs">
          {(
            [
              { id: 'privacy', label: 'プライバシーポリシー' },
              { id: 'disclaimer', label: '免責事項・利用規約' },
              { id: 'about', label: 'このサイトについて' },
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
              本サービスはログインなしでも利用でき、解答履歴・復習スケジュール・模試スコアは原則としてご利用のブラウザ内（localStorage）に保存されます。任意で Firebase アカウントへログインした場合に限り、端末間同期のために Google Cloud Firestore 上のユーザー専用領域へ保存されます。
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
              本サービスでは機能提供および広告配信のために、以下の外部事業者へ情報が送信される場合があります。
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
                    <td className="p-2.5 text-[var(--dim)]">認証トークン、UID、学習履歴JSON（ログイン時のみ）</td>
                    <td className="p-2.5 text-[var(--dim)]">ログイン認証および端末間の学習データ同期</td>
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
            <p className="text-xs text-[var(--dim)] mt-1">ニュース検定 総合学習帳（非公式学習ツール）</p>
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
              収録された問題・解説・論点テキストは作成時点の情報・統計・制度に基づいて整理されていますが、法改正や国際情勢の変化により内容が最新と異なる場合があります。本サイトの利用によって生じたいかなる損害や合否結果についても、運営者は一切の責任を負いません。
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
            <h3 className="font-bold">ニュース検定 総合学習帳とは</h3>
            <p className="text-[var(--dim)]">
              政治・経済・国際・暮らし・社会環境の5分野にわたる演習問題（881問）と公式論点インデックス（1,694件）、忘却曲線に基づく5段階の復習スケジュール、45問の本番形式模試・模試スコア管理を1つにまとめた Web 学習帳です。
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-bold">お問い合わせ・不具合報告</h3>
            <p className="text-[var(--dim)]">
              問題の誤字や機能の不具合に関するご連絡は、公開リポジトリの{' '}
              <a
                href="https://github.com/naisanankuru135-max/news-kentei-app/issues"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--info)] underline"
              >
                GitHub Issues
              </a>{' '}
              よりお寄せください。
            </p>
          </section>
        </article>
      )}
    </div>
  );
};
