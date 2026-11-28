# ニュース検定 総合学習帳（news-kentei-app）

`quiz-master-app`・`news-kentei-dashboard`・`political-news-app` を統合した、ニュース検定対策・時事ニュース学習プラットフォームです。

## 主な機能
- **概要・模試**: 目標試験日カウントダウン、1日の学習目標（30問）、5分野別習熟度、最新の日刊時事（直近3件）、模試スコア履歴（自動＋紙模試の手動記録）
- **問題演習**: 全881問（政治・経済・国際・暮らし・社会環境）、今日の30問、忘却曲線（間隔反復）、苦手克服、本番模試（45問/50分）、中断セッション再開
- **日刊時事**: 毎日の時事ニュースアーカイブ表示、既読/保存管理、記事内容と881問の自動関連付け演習
- **論点・分析**: 公式論点辞書・問題全文の学習段階別検索、忘却曲線管理、14日間学習履歴と再演習
- **設定・同期**: Firebase Authentication（Google / メール+パスワード）＋ Firestore による端末間同期

## 日刊時事の自動更新と Muse 記事の直接追加
- `.github/workflows/sync-daily-news.yml`: 毎日 06:30 JST に `scripts/sync-note-rss.mjs` を実行し、`https://note.com/news_literacy/rss` の新着を `public/data/daily_news.json` に蓄積します。
- note 更新終了後に Muse 生成記事を直接載せる場合は、以下でアプリ内完結の記事を追加できます（既存アーカイブは破壊されません）：
  ```bash
  node scripts/add-daily-news.mjs --title "記事タイトル" --category "政治" --summary "要旨" --body "本文" --points "要点1|要点2"
  ```
  または GitHub Actions の `workflow_dispatch`（`mode: add-entry`）からも実行可能です。

## 開発コマンド
```bash
npm install
npm run dev
npm run typecheck
npm run build
```
