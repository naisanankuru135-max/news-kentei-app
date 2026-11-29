import { QuizQuestion, UserProgress } from '../types/app';

export function mulberry32(seed: number): () => number {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailySeed(dateStr: string): number {
  const digits = dateStr.replace(/[^0-9]/g, '');
  return parseInt(digits, 10) || 20261129;
}

export function shuffleWithSeed<T>(array: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getDailyThirtyQuizzes(
  allQuizzes: QuizQuestion[],
  dateStr: string,
  progress: UserProgress
): QuizQuestion[] {
  const seed = getDailySeed(dateStr);
  const historyList = Object.values(progress.history || {});
  const attemptedIds = new Set(historyList.map((h) => h.quizId));

  const unattempted = allQuizzes.filter((q) => !attemptedIds.has(q.id));

  const srItems = Object.values(progress.spacedRepetition || {});
  const dueSrIds = new Set(
    srItems
      .filter((i) => i.currentStage !== 'completed' && i.nextReviewDate && i.nextReviewDate <= dateStr)
      .map((i) => i.quizId)
  );
  const incorrectIds = new Set(historyList.filter((h) => !h.isFullyCorrect).map((h) => h.quizId));
  const needReview = allQuizzes.filter((q) => dueSrIds.has(q.id) || incorrectIds.has(q.id));

  const needReviewIds = new Set(needReview.map((q) => q.id));
  const others = allQuizzes.filter((q) => attemptedIds.has(q.id) && !needReviewIds.has(q.id));

  const categories = Array.from(new Set(allQuizzes.map((q) => q.category)));
  const shuffledUnattempted = shuffleWithSeed(unattempted, seed + 1);
  const shuffledReview = shuffleWithSeed(needReview, seed + 2);
  const shuffledOthers = shuffleWithSeed(others, seed + 3);

  const selectedSet = new Set<string>();
  const selectedList: QuizQuestion[] = [];

  const addQuizzes = (list: QuizQuestion[], maxCount: number) => {
    const byCategory: Record<string, QuizQuestion[]> = {};
    categories.forEach((c) => (byCategory[c] = []));
    list.forEach((q) => {
      if (byCategory[q.category]) byCategory[q.category].push(q);
    });

    let added = 0;
    let round = 0;
    while (added < maxCount) {
      let anyRemainingInRound = false;
      for (const cat of categories) {
        if (added >= maxCount) break;
        const catList = byCategory[cat];
        if (catList && round < catList.length) {
          anyRemainingInRound = true;
          const q = catList[round];
          if (!selectedSet.has(q.id)) {
            selectedSet.add(q.id);
            selectedList.push(q);
            added++;
          }
        }
      }
      if (!anyRemainingInRound) break;
      round++;
    }
  };

  const targetTotal = Math.max(5, Math.min(100, progress.dailyGoal || 30));
  const unattemptedQuota = Math.round(targetTotal * 0.5);
  const reviewQuota = Math.round(targetTotal * 0.33);

  addQuizzes(shuffledUnattempted, unattemptedQuota);
  addQuizzes(shuffledReview, Math.min(reviewQuota, targetTotal - selectedList.length));
  if (selectedList.length < targetTotal) {
    addQuizzes(shuffledUnattempted, targetTotal - selectedList.length);
  }
  if (selectedList.length < targetTotal) {
    addQuizzes(shuffledReview, targetTotal - selectedList.length);
  }
  if (selectedList.length < targetTotal) {
    addQuizzes(shuffledOthers, targetTotal - selectedList.length);
  }

  return shuffleWithSeed(selectedList, seed + 99);
}

export const MOCK_TEST_QUESTION_COUNT = 40;

export function getMockTestQuizzes(
  allQuizzes: QuizQuestion[],
  count = MOCK_TEST_QUESTION_COUNT
): QuizQuestion[] {
  const categories = Array.from(new Set(allQuizzes.map((q) => q.category)));
  const perCategory = Math.floor(count / Math.max(1, categories.length));
  const selected: QuizQuestion[] = [];
  const used = new Set<string>();

  for (const cat of categories) {
    const pool = shuffleWithSeed(
      allQuizzes.filter((q) => q.category === cat),
      Date.now() + cat.length * 37
    );
    for (const q of pool.slice(0, perCategory)) {
      selected.push(q);
      used.add(q.id);
    }
  }

  if (selected.length < count) {
    const rest = shuffleWithSeed(
      allQuizzes.filter((q) => !used.has(q.id)),
      Date.now() + 999
    );
    selected.push(...rest.slice(0, count - selected.length));
  }

  return shuffleWithSeed(selected, Date.now());
}
