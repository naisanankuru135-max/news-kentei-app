# ニュース検定 総合学習帳（news-kentei-app）

`quiz-master-app`・`news-kentei-dashboard`・`political-news-app` を統合した、ニュース検定対策・時事ニュース学習プラットフォームです。

## 主な機能
- **概要・模試**: 目標試験日カウントダウン、1日の学習目標（30問）、5分野別習熟度、模試スコア履歴（自動＋紙模試の手動記録）
- **問題演習**: 全881問（政治・経済・国際・暮らし・社会環境）、今日の30問、忘却曲線（間隔反復）、苦手克服、本番模試（45問/50分）、中断セッション再開
- **論点・分析**: 公式論点辞書検索、問題への直接ジャンプ、14日間学習履歴グラフ
- **設定・同期**: Firebase Authentication（Google / メール+パスワード）＋ Firestore による端末間同期

## 開発コマンド
```bash
npm install
npm run dev
npm run typecheck
npm run build
```
