import { DailyNewsIssue, QuizQuestion } from '../types/app';

const STOP_WORDS = new Set([
  '今日',
  'ニュース',
  '日本',
  '政府',
  '問題',
  '対策',
  '発表',
  '議論',
  '決定',
  '関係',
  '影響',
  '状況',
  '方針',
  '土曜',
  '日曜',
  '月曜',
  '火曜',
  '水曜',
  '木曜',
  '金曜',
  '出典',
  '国内',
  '海外',
  '実施',
  '検討',
  '強化',
  '改正',
  '見直し',
  '報道',
  '表明',
  '背景',
  '経緯',
  '予想',
  '解説',
]);

export function extractIssueKeywords(issue: DailyNewsIssue): string[] {
  const result = new Set<string>();
  const boldTerms: string[] = [];

  const textParts = [
    issue.featureTitle,
    ...issue.summarySections.flatMap((s) => s.items.map((i) => i.text)),
    ...issue.featureSections.flatMap((f) => [f.heading, ...f.paragraphs.map((p) => p.text)]),
  ];

  for (const part of textParts) {
    for (const m of part.matchAll(/\*\*([^*]+)\*\*/g)) {
      const term = m[1].trim();
      if (term.length >= 2 && term.length <= 16 && !/^\d+/.test(term) && !STOP_WORDS.has(term)) {
        boldTerms.push(term);
      }
    }
  }

  // **強調**語句を最優先で追加
  for (const t of boldTerms) {
    result.add(t);
  }

  const plainCombined = textParts.join(' ').replace(/\*\*/g, '');
  const kanjiMatches = plainCombined.match(/[一-龥々]{2,8}/g) || [];
  const katakanaMatches = plainCombined.match(/[ァ-ヶー]{3,12}/g) || [];
  const asciiMatches = plainCombined.match(/\b[A-Z]{2,10}\b/g) || [];

  for (const token of [...kanjiMatches, ...katakanaMatches, ...asciiMatches]) {
    if (STOP_WORDS.has(token) || /^\d+$/.test(token)) continue;
    result.add(token);
  }

  return Array.from(result).slice(0, 32);
}

export interface RelatedQuizMatch {
  quizzes: QuizQuestion[];
  matchedKeywords: string[];
  isExactKeywordMatch: boolean;
}

export function findRelatedQuizzesForIssue(
  issue: DailyNewsIssue,
  quizzes: QuizQuestion[],
  limit = 10
): RelatedQuizMatch {
  if (quizzes.length === 0) {
    return { quizzes: [], matchedKeywords: [], isExactKeywordMatch: false };
  }

  const keywords = extractIssueKeywords(issue);
  const scored: Array<{ quiz: QuizQuestion; score: number; hits: string[] }> = [];

  for (const q of quizzes) {
    const titleText = `${q.sourceSection} ${q.question}`.toLowerCase();
    const detailText = `${q.explanations.overall} ${q.options.map((o) => o.text).join(' ')}`.toLowerCase();

    let score = 0;
    const hits: string[] = [];
    for (const kw of keywords) {
      const low = kw.toLowerCase();
      if (titleText.includes(low)) {
        score += kw.length >= 3 ? 4 : 2;
        hits.push(kw);
      } else if (detailText.includes(low)) {
        score += kw.length >= 3 ? 2 : 1;
        hits.push(kw);
      }
    }

    if (score > 0) {
      scored.push({ quiz: q, score, hits });
    }
  }

  if (scored.length > 0) {
    scored.sort((a, b) => b.score - a.score || b.hits.length - a.hits.length);
    const top = scored.slice(0, limit);
    const kwCounts = new Map<string, number>();
    for (const item of top) {
      for (const h of item.hits) kwCounts.set(h, (kwCounts.get(h) || 0) + 1);
    }
    const matchedKeywords = Array.from(kwCounts.entries())
      .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
      .slice(0, 6)
      .map(([kw]) => kw);

    return {
      quizzes: top.map((s) => s.quiz),
      matchedKeywords,
      isExactKeywordMatch: true,
    };
  }

  return {
    quizzes: quizzes.slice(0, Math.min(5, limit)),
    matchedKeywords: [],
    isExactKeywordMatch: false,
  };
}
