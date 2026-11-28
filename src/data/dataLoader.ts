import { DailyNewsIndexItem, DailyNewsIssue, FactItem, QuizQuestion } from '../types/app';

export interface CategoryMeta {
  category: string;
  file: string;
  count: number;
}

export const CATEGORY_META: readonly CategoryMeta[] = [
  { category: '政治', file: 'politics.json', count: 152 },
  { category: '経済', file: 'economics.json', count: 206 },
  { category: '国際', file: 'international.json', count: 152 },
  { category: '暮らし', file: 'livelihood.json', count: 128 },
  { category: '社会環境', file: 'social.json', count: 243 },
] as const;

export const ALL_CATEGORIES: string[] = CATEGORY_META.map((c) => c.category);
export const TOTAL_QUIZ_COUNT = CATEGORY_META.reduce((sum, c) => sum + c.count, 0);
export const TOTAL_FACT_COUNT = 1694;

const categoryCache = new Map<string, QuizQuestion[]>();
const categoryInflight = new Map<string, Promise<QuizQuestion[]>>();
let allQuizzesInflight: Promise<QuizQuestion[]> | null = null;
let factsCache: FactItem[] | null = null;
let factsInflight: Promise<FactItem[]> | null = null;
let newsIndexCache: DailyNewsIndexItem[] | null = null;
let newsIndexInflight: Promise<DailyNewsIndexItem[]> | null = null;
const newsIssueCache = new Map<string, DailyNewsIssue>();
const newsIssueInflight = new Map<string, Promise<DailyNewsIssue | null>>();

export function dataUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}data/${relPath}`;
}

export async function loadCategoryQuizzes(category: string): Promise<QuizQuestion[]> {
  const cached = categoryCache.get(category);
  if (cached) return cached;

  const inflight = categoryInflight.get(category);
  if (inflight) return inflight;

  const meta = CATEGORY_META.find((c) => c.category === category);
  if (!meta) return [];

  const promise = fetch(dataUrl(`quizzes/${meta.file}`))
    .then((res) => {
      if (!res.ok) throw new Error(`問題データの読み込みに失敗しました (${meta.file})`);
      return res.json() as Promise<QuizQuestion[]>;
    })
    .then((items) => {
      categoryCache.set(category, items);
      categoryInflight.delete(category);
      return items;
    })
    .catch((err) => {
      categoryInflight.delete(category);
      throw err;
    });

  categoryInflight.set(category, promise);
  return promise;
}

export async function loadAllQuizzes(): Promise<QuizQuestion[]> {
  if (CATEGORY_META.every((m) => categoryCache.has(m.category))) {
    return CATEGORY_META.flatMap((m) => categoryCache.get(m.category) || []);
  }
  if (allQuizzesInflight) return allQuizzesInflight;

  allQuizzesInflight = Promise.all(
    CATEGORY_META.map((m) => loadCategoryQuizzes(m.category))
  )
    .then((groups) => {
      allQuizzesInflight = null;
      return groups.flat();
    })
    .catch((err) => {
      allQuizzesInflight = null;
      throw err;
    });

  return allQuizzesInflight;
}

export async function loadAllFacts(): Promise<FactItem[]> {
  if (factsCache) return factsCache;
  if (factsInflight) return factsInflight;

  factsInflight = fetch(dataUrl('facts_index.json'))
    .then((res) => {
      if (!res.ok) throw new Error('公式論点辞書の読み込みに失敗しました');
      return res.json() as Promise<FactItem[]>;
    })
    .then((items) => {
      factsCache = items;
      factsInflight = null;
      return items;
    })
    .catch((err) => {
      factsInflight = null;
      throw err;
    });

  return factsInflight;
}

export async function loadDailyNewsIndex(): Promise<DailyNewsIndexItem[]> {
  if (newsIndexCache) return newsIndexCache;
  if (newsIndexInflight) return newsIndexInflight;

  newsIndexInflight = fetch(dataUrl('daily_news_index.json'))
    .then((res) => {
      if (!res.ok) return [] as DailyNewsIndexItem[];
      return res.json() as Promise<DailyNewsIndexItem[]>;
    })
    .then((items) => {
      const list = Array.isArray(items) ? items : [];
      newsIndexCache = list;
      newsIndexInflight = null;
      return list;
    })
    .catch(() => {
      newsIndexInflight = null;
      return [] as DailyNewsIndexItem[];
    });

  return newsIndexInflight;
}

export async function loadDailyNewsIssue(date: string): Promise<DailyNewsIssue | null> {
  if (!date) return null;
  const cached = newsIssueCache.get(date);
  if (cached) return cached;
  const inflight = newsIssueInflight.get(date);
  if (inflight) return inflight;

  const promise = fetch(dataUrl(`news/${encodeURIComponent(date)}.json`))
    .then((res) => {
      if (!res.ok) return null;
      return res.json() as Promise<DailyNewsIssue>;
    })
    .then((issue) => {
      if (issue) newsIssueCache.set(date, issue);
      newsIssueInflight.delete(date);
      return issue;
    })
    .catch(() => {
      newsIssueInflight.delete(date);
      return null;
    });

  newsIssueInflight.set(date, promise);
  return promise;
}

export function buildQuizMap(quizzes: QuizQuestion[]): Map<string, QuizQuestion> {
  return new Map(quizzes.map((q) => [q.id, q]));
}

export function buildFactMap(facts: FactItem[]): Map<string, FactItem> {
  return new Map(facts.map((f) => [f.id, f]));
}

export function findQuizByParam(
  quizzes: QuizQuestion[],
  param: string
): { quiz: QuizQuestion; sequentialNumber: number; categoryNumber: number } | null {
  const trimmed = param.trim();
  if (!trimmed) return null;

  let targetIdx = -1;
  const num = parseInt(trimmed, 10);
  if (!Number.isNaN(num) && String(num) === trimmed && num >= 1 && num <= quizzes.length) {
    targetIdx = num - 1;
  } else {
    targetIdx = quizzes.findIndex((q) => q.id.toLowerCase() === trimmed.toLowerCase());
  }

  if (targetIdx < 0) return null;
  const quiz = quizzes[targetIdx];
  let categoryNumber = 0;
  for (let i = 0; i <= targetIdx; i++) {
    if (quizzes[i].category === quiz.category) categoryNumber++;
  }
  return {
    quiz,
    sequentialNumber: targetIdx + 1,
    categoryNumber: Math.max(1, categoryNumber),
  };
}
