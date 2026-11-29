# ニュース検定 総合学習帳（news-kentei-app）

`quiz-master-app`・`news-kentei-dashboard`・`political-news-app` を統合した、ニュース検定対策・時事ニュース学習プラットフォームです。

## 主な機能
- **概要・模試**: 目標試験日カウントダウン、1日の学習目標（30問）、5分野別習熟度、最新の日刊時事、模試スコア履歴（自動＋紙模試の手動記録）
- **問題演習**: 全1,211問・2,120論点（政治・経済・国際・暮らし・社会環境／2026年1月〜10月月次重要ニュース426論点・330問を既存5分野へ統合）、今日の30問、忘却曲線（間隔反復）、苦手克服、本番模試（45問/50分・結果印刷）、問題別自分用メモ、誤り報告リンク
- **論点・分析**: 公式論点辞書・問題全文の学習段階別検索（`メモあり` 絞り込み対応）、忘却曲線管理、14日間学習履歴と再演習、AI 1級記述・論述練習＆4軸添削、AI 匿名化弱点診断
- **設定・同期**: Firebase Authentication（Google / メール+パスワード）＋ Firestore による端末間同期（自分用メモもタイムスタンプ同期）、PWA オフラインキャッシュ対応、ハイブリッド AI 学習設定（端末 `localStorage` 限定保存）
- **日刊時事**: Google Drive から取り込んだ毎日の時事まとめ・図解（拡大ライトボックス前後送り対応）・重要事項解説・読解力確認用予想問題・AI 1級記述チャレンジ＆予想問題おかわり生成（2級/1級/記述式）・収録問題関連演習・紙面印刷対応
- **ハイブリッド AI 学習アシスト**: 解説チューター、1級記述演習＆採点、予想問題生成、匿名化弱点カルテ診断に対応。API キー不要の外部連携（**Ecosia AI** / **DeepSeek**）を標準搭載しつつ、個人 API キー（Google Gemini / DeepSeek 等の OpenAI 互換 API）、ブラウザ内蔵 Chrome Prompt API（実験的）、任意の自前プロキシ（Cloudflare Pages Functions `/api/ai`）を切り替え可能。
- **お問い合わせ・法務**: Cloudflare Pages Functions (`/api/feedback`) 経由の Discord 通知連携お問い合わせフォーム（環境変数 `DISCORD_WEBHOOK_URL`）、プライバシーポリシー、免責事項

## AI 学習アシストの設定（任意）
- **既定（API 不要）**: プロンプトを自動生成し、ワンクリックで **Ecosia AI** (`https://www.ecosia.org/chat`) または **DeepSeek** (`https://chat.deepseek.com/`) へ遷移・コピーできます。
- **個人 API キー（BYOK）**: 「設定」タブから Google Gemini API キーまたは OpenAI 互換 API キー（DeepSeek 等）をブラウザの `localStorage` に保存できます（Firestore や JSON バックアップには同期・出力されません）。
- **共有 AI プロキシ（任意）**: Cloudflare Pages の **Settings → Environment variables** にシークレット `GEMINI_API_KEY`（および必要に応じて `AI_DAILY_LIMIT`, `GEMINI_MODEL`）を設定すると、`functions/api/ai.ts` (`/api/ai`) が自動有効化されます。未設定時は `503 NOT_CONFIGURED` を返し、他モードへフォールバックします。

## お問い合わせ（Discord 通知）の設定
本アプリは公開リポジトリのため、フロントエンドには Webhook URL を記載しません。
1. Cloudflare Pages の **Settings → Environment variables** にシークレット `DISCORD_WEBHOOK_URL` を設定してください（`functions/api/feedback.ts` が自動で参照します）。
2. GitHub Pages など Cloudflare Pages Functions 以外でホストする場合は、別立てのエンドポイント URL をビルド時環境変数 `VITE_FEEDBACK_ENDPOINT` に設定してください。

## 日刊時事の更新手順（Google Drive 連携）
Google Drive 上の `YYYY-MM-DD-news.md` と同じフォルダ内の見出し・図解画像（`00_header_*`、`01_*`〜`NN_*`）を抽出・WebP 圧縮（品質82・最大幅1600px）し、最新号を紙面表示（過去日は自動でバックナンバーへ移動、`public/sitemap.xml` も自動更新）します。
```bash
# Google Drive から検索・取得して反映（同じフォルダの画像も自動取得）
npm run sync:news

# Google Drive の日付フォルダ ID を直接指定して取り込む場合
node scripts/sync-gdrive-news.mjs --folder-id <FOLDER_ID>

# ローカルの Markdown ファイル（＋同フォルダの画像）を指定して取り込む場合
node scripts/sync-gdrive-news.mjs --file path/to/2026-11-29-news.md
```
- `--force` を付けると保存済みの画像も再取得・上書きします。
- 毎朝自動実行したい場合は、Antigravity チャットで `/schedule` を利用して `npm run sync:news` の定期実行を設定できます。
- 主な URL パラメータ：`?tab=quiz|reference|news|settings`、`?tab=news&news=YYYY-MM-DD`、`?q=1`、`?page=about|privacy|disclaimer|contact`

## 開発コマンド
```bash
npm install
npm run dev
npm run typecheck
npm run build
```
