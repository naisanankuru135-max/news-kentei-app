# ニュース検定 総合学習帳（news-kentei-app）

`quiz-master-app`・`news-kentei-dashboard`・`political-news-app` を統合した、ニュース検定対策・時事ニュース学習プラットフォームです。

## 主な機能
- **概要・模試**: 目標試験日カウントダウン、1日の学習目標（30問）、5分野別習熟度、最新の日刊時事（直近3件）、模試スコア履歴（自動＋紙模試の手動記録）
- **問題演習**: 全881問（政治・経済・国際・暮らし・社会環境）、今日の30問、忘却曲線（間隔反復）、苦手克服、本番模試（45問/50分）、中断セッション再開
- **日刊時事**: 毎日の時事ニュースアーカイブ表示、既読/保存管理、記事内容と881問の自動関連付け演習
- **論点・分析**: 公式論点辞書・問題全文の学習段階別検索、忘却曲線管理、14日間学習履歴と再演習
- **設定・同期**: Firebase Authentication（Google / メール+パスワード）＋ Firestore による端末間同期

## 日刊時事の更新手順（Google Drive 連携）
Google Drive 上の `YYYY-MM-DD-news.md` と同じフォルダ内の見出し・図解画像（`00_header_*`、`01_*`〜`NN_*`）を抽出・整形し、最新号を紙面表示（過去日は自動でバックナンバーページ `public/data/news/YYYY-MM-DD.json` へ移動、画像は `public/data/news/images/YYYY-MM-DD/` へ保存）します。
```bash
# Google Drive から検索・取得して反映（同じフォルダの画像も自動取得）
npm run sync:news

# Google Drive の日付フォルダ ID を直接指定して取り込む場合
node scripts/sync-gdrive-news.mjs --folder-id <FOLDER_ID>

# ローカルの Markdown ファイル（＋同フォルダの画像）を指定して取り込む場合
node scripts/sync-gdrive-news.mjs --file path/to/2026-11-29-news.md
```
- `--force` を付けると保存済みの画像も再取得・上書きします。
- 個別号は `?news=YYYY-MM-DD` の URL で直接開けます。

## 開発コマンド
```bash
npm install
npm run dev
npm run typecheck
npm run build
```
