import { DailyNewsEntry, QuizQuestion } from '../types/app';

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
  '続きをみる',
  '国内',
  '海外',
  '実施',
  '検討',
  '強化',
  '改正',
  '見直し',
  '報道',
  '記者',
  '会見',
  '表明',
  '背景',
]);

const CATEGORY_KEYWORDS: Array<{ category: string; words: string[] }> = [
  {
    category: '国際',
    words: [
      '台湾', '中国', '米国', 'アメリカ', 'ロシア', 'ウクライナ', '欧州', 'EU', 'NATO', '国連',
      '安保理', '外交', '首脳', '関税', '条約', 'G7', 'G20', 'ASEAN', '韓国', '北朝鮮',
      '中東', 'イスラエル', 'ガザ', 'ミサイル', '防衛', '安全保障', '領海', '大使', '輸入', '輸出',
    ],
  },
  {
    category: '経済',
    words: [
      '日銀', '金利', '物価', 'インフレ', '円安', '円高', '為替', 'GDP', '株価', '賃上げ',
      '春闘', '予算', '税制', '減税', '増税', '国債', '財政', 'NISA', '半導体', '最低賃金',
      '企業', '決算', '貿易', '金融', '景気', '投資', 'インボイス', '年収の壁',
    ],
  },
  {
    category: '暮らし',
    words: [
      '年金', '医療', '介護', '子育て', '少子化', '教育', '大学', '奨学金', '文科', '学校',
      '労働', '働き方', '育児', '休業', '消費者', '物価高', '補助金', '支援金', '保険', '住宅',
      'マイナンバー', '食料', 'コメ', '災害', '避難',
    ],
  },
  {
    category: '社会環境',
    words: [
      '気候', '温暖化', '脱炭素', '再エネ', '原発', '原子力', '非核', '電力', '環境', 'プラスチック',
      'SDGs', 'ジェンダー', '多様性', 'AI', '生成AI', 'SNS', '個人情報', 'サイバー', '司法',
      '裁判', '弾劾', '最高裁', '警察', '犯罪', '人権',
    ],
  },
  {
    category: '政治',
    words: [
      '国会', '衆院', '参院', '衆議院', '参議院', '選挙', '投票', '定数', '比例', '小選挙区',
      '自民', '立憲', '維新', '公明', '国民民主', '共産', '内閣', '首相', '総理', '大臣',
      '問責', '不信任', '法案', '審議', '憲法', '政党', '政治資金', '自治体', '知事', '市長',
    ],
  },
];

export function inferNewsCategory(text: string): string {
  const lower = text.toLowerCase();
  let bestCat = '政治';
  let bestScore = 0;
  for (const group of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const w of group.words) {
      if (lower.includes(w.toLowerCase())) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCat = group.category;
    }
  }
  return bestCat;
}

export function stripNewsDatePrefix(title: string): string {
  return title.replace(/^今日のニュース（[^）]+）[｜|]\s*/, '').trim();
}

export function extractNewsKeywords(entry: DailyNewsEntry): string[] {
  const result = new Set<string>(entry.keywords || []);
  const cleanTitle = stripNewsDatePrefix(entry.title);
  const combined = [cleanTitle, entry.summary || '', ...(entry.keyPoints || [])].join(' ');

  const kanjiMatches = combined.match(/[一-龥々]{2,8}/g) || [];
  const katakanaMatches = combined.match(/[ァ-ヶー]{3,12}/g) || [];
  const asciiMatches = combined.match(/\b[A-Z0-9]{2,10}\b/g) || [];

  for (const token of [...kanjiMatches, ...katakanaMatches, ...asciiMatches]) {
    if (STOP_WORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    result.add(token);
  }

  // 漢字複合語から2〜3文字の核となる部分語も補助抽出（例: 裁判官弾劾裁判所 -> 弾劾裁判, 比例定数 -> 比例）
  for (const k of kanjiMatches) {
    if (k.length >= 4) {
      const sub2 = k.slice(0, 2);
      const tail2 = k.slice(-2);
      if (!STOP_WORDS.has(sub2)) result.add(sub2);
      if (!STOP_WORDS.has(tail2)) result.add(tail2);
    }
  }

  return Array.from(result).slice(0, 24);
}

export interface RelatedQuizMatch {
  quizzes: QuizQuestion[];
  matchedKeywords: string[];
  isExactKeywordMatch: boolean;
}

export function findRelatedQuizzesForNews(
  entry: DailyNewsEntry,
  quizzes: QuizQuestion[],
  limit = 10
): RelatedQuizMatch {
  if (quizzes.length === 0) {
    return { quizzes: [], matchedKeywords: [], isExactKeywordMatch: false };
  }

  const keywords = extractNewsKeywords(entry);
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
      if (q.category === entry.category) score += 1;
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
      .slice(0, 5)
      .map(([kw]) => kw);

    return {
      quizzes: top.map((s) => s.quiz),
      matchedKeywords,
      isExactKeywordMatch: true,
    };
  }

  const fallback = quizzes.filter((q) => q.category === entry.category).slice(0, Math.min(5, limit));
  return {
    quizzes: fallback.length > 0 ? fallback : quizzes.slice(0, 5),
    matchedKeywords: [],
    isExactKeywordMatch: false,
  };
}
