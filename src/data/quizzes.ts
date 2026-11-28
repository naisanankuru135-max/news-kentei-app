import { QuizQuestion } from '../types/app';

const quizModules = import.meta.glob('./quizzes/*.json', { eager: true });

export const ALL_QUIZZES: QuizQuestion[] = Object.values(quizModules).flatMap(
  (mod: unknown) => {
    const m = mod as { default?: QuizQuestion[] } | QuizQuestion[];
    return Array.isArray(m) ? m : m.default ?? [];
  }
);

export const CATEGORY_ORDER = ['政治', '経済', '国際', '暮らし', '社会環境'] as const;

export const ALL_CATEGORIES: string[] = Array.from(
  new Set(ALL_QUIZZES.map((q) => q.category))
).sort((a, b) => {
  const ia = CATEGORY_ORDER.indexOf(a as (typeof CATEGORY_ORDER)[number]);
  const ib = CATEGORY_ORDER.indexOf(b as (typeof CATEGORY_ORDER)[number]);
  if (ia === -1 && ib === -1) return a.localeCompare(b, 'ja');
  if (ia === -1) return 1;
  if (ib === -1) return -1;
  return ia - ib;
});

export const QUIZ_MAP: Map<string, QuizQuestion> = new Map(
  ALL_QUIZZES.map((q) => [q.id, q])
);
