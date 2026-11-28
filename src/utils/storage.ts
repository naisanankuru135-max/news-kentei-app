import {
  AnswerRecord,
  ExamTarget,
  ManualMockRecord,
  MockHistoryRecord,
  NewsItem,
  OptionKey,
  QuizMode,
  ResumeSession,
  UserProgress,
} from '../types/app';

const STORAGE_KEY = 'quiz_master_progress_v1';
const CUSTOM_NEWS_KEY = 'news_kentei_custom_news_v1';
const GEMINI_KEY_STORAGE = 'news_kentei_gemini_key_v1';
const THEME_STORAGE_KEY = 'news_kentei_theme_v1';

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayString(): string {
  return toLocalDateString(new Date());
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

export function getDefaultExamTarget(): ExamTarget {
  // デフォルト目標日: 次期試験目安（設定画面からいつでも変更可能）
  return {
    title: 'ニュース時事能力検定 目標試験',
    date: '2027-02-14',
    venueNote: '受験票・筆記用具（HB/B）・腕時計（非スマートウォッチ）・身分証明書を確認',
  };
}

export function getDefaultProgress(): UserProgress {
  return {
    history: {},
    bookmarks: [],
    streak: {
      current: 0,
      lastActiveDate: '',
    },
    dailyGoal: 30,
    activityHistory: [{ date: getTodayString(), count: 0, correctCount: 0 }],
    activeSession: null,
    spacedRepetition: {},
    dailyLogs: {},
    mockHistory: [],
    manualMocks: [],
    examTarget: getDefaultExamTarget(),
    shuffleOptions: true,
    readNewsIds: [],
    bookmarkedNewsIds: [],
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const data = JSON.parse(raw) as UserProgress;

    if (!data.history) data.history = {};
    if (!data.bookmarks) data.bookmarks = [];
    if (!data.streak) data.streak = { current: 0, lastActiveDate: '' };
    if (!data.dailyGoal) data.dailyGoal = 30;
    if (!data.activityHistory) data.activityHistory = [];
    if (!data.spacedRepetition) data.spacedRepetition = {};
    if (!data.dailyLogs) data.dailyLogs = {};
    if (!data.mockHistory) data.mockHistory = [];
    if (!data.manualMocks) data.manualMocks = [];
    if (!data.examTarget) data.examTarget = getDefaultExamTarget();
    if (data.shuffleOptions === undefined) data.shuffleOptions = true;
    if (!data.readNewsIds) data.readNewsIds = [];
    if (!data.bookmarkedNewsIds) data.bookmarkedNewsIds = [];

    const today = getTodayString();
    if (data.streak.lastActiveDate && data.streak.lastActiveDate !== today) {
      const last = new Date(data.streak.lastActiveDate);
      const cur = new Date(today);
      const diffDays = Math.floor((cur.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays > 1) {
        data.streak.current = 0;
        saveProgress(data);
      }
    }
    return data;
  } catch (e) {
    console.error('Failed to load progress:', e);
    return getDefaultProgress();
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (e) {
    console.error('Failed to save progress:', e);
  }
}

export function isAnswerFullyCorrect(
  userAnswers: OptionKey[],
  correctAnswers: OptionKey[]
): boolean {
  const sortedUser = [...userAnswers].sort();
  const sortedCorrect = [...correctAnswers].sort();
  return (
    sortedUser.length === sortedCorrect.length &&
    sortedUser.every((val, idx) => val === sortedCorrect[idx])
  );
}

export function recordAnswer(
  quizId: string,
  category: string,
  userAnswers: OptionKey[],
  correctAnswers: OptionKey[],
  mode?: QuizMode,
  base?: UserProgress
): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const today = getTodayString();
  const isFullyCorrect = isAnswerFullyCorrect(userAnswers, correctAnswers);

  const correctHits = userAnswers.filter((a) => correctAnswers.includes(a)).length;
  const incorrectHits = userAnswers.filter((a) => !correctAnswers.includes(a)).length;
  const rawScore = (correctHits - incorrectHits) / Math.max(1, correctAnswers.length);
  const score = Math.max(0, Math.min(1, rawScore));

  const record: AnswerRecord = {
    quizId,
    category,
    userAnswers,
    correctAnswers,
    isFullyCorrect,
    score,
    answeredAt: new Date().toISOString(),
  };

  progress.history[quizId] = record;

  if (!progress.spacedRepetition) progress.spacedRepetition = {};
  const srItem = progress.spacedRepetition[quizId];
  let currentLogStage: number | 'completed' | 'initial' = 'initial';

  if (!srItem) {
    progress.spacedRepetition[quizId] = {
      quizId,
      firstAnsweredDate: today,
      currentStage: 1,
      lastAnsweredDate: today,
      nextReviewDate: addDays(today, 1),
      stageHistory: [{ stage: 0, answeredDate: today, isFullyCorrect }],
    };
    currentLogStage = 'initial';
  } else if (srItem.currentStage === 'completed') {
    currentLogStage = 'completed';
    if (!isFullyCorrect) {
      srItem.currentStage = 1;
      srItem.lastAnsweredDate = today;
      srItem.nextReviewDate = addDays(today, 1);
      srItem.stageHistory.push({ stage: 5, answeredDate: today, isFullyCorrect });
    }
  } else {
    const prevStage = srItem.currentStage;
    currentLogStage = prevStage;
    const isDue = !srItem.nextReviewDate || srItem.nextReviewDate <= today;
    if (!isDue) {
      srItem.lastAnsweredDate = today;
      srItem.stageHistory.push({ stage: prevStage, answeredDate: today, isFullyCorrect });
    } else {
      let nextStage: 1 | 2 | 3 | 4 | 5 | 'completed' = 'completed';
      let addedDays = 0;
      if (isFullyCorrect) {
        if (prevStage === 1) {
          nextStage = 2;
          addedDays = 2;
        } else if (prevStage === 2) {
          nextStage = 3;
          addedDays = 4;
        } else if (prevStage === 3) {
          nextStage = 4;
          addedDays = 7;
        } else if (prevStage === 4) {
          nextStage = 5;
          addedDays = 16;
        } else {
          nextStage = 'completed';
          addedDays = 0;
        }
      } else {
        nextStage = prevStage > 1 ? ((prevStage - 1) as 1 | 2 | 3 | 4) : 1;
        addedDays = 1;
      }
      srItem.currentStage = nextStage;
      srItem.lastAnsweredDate = today;
      srItem.nextReviewDate = nextStage === 'completed' ? '' : addDays(today, addedDays);
      srItem.stageHistory.push({ stage: prevStage, answeredDate: today, isFullyCorrect });
    }
  }

  if (!progress.dailyLogs) progress.dailyLogs = {};
  if (!progress.dailyLogs[today]) progress.dailyLogs[today] = [];
  progress.dailyLogs[today].push({
    quizId,
    category,
    isFullyCorrect,
    answeredAt: record.answeredAt,
    stage: currentLogStage,
    mode,
  });

  if (!progress.streak.lastActiveDate) {
    progress.streak.current = 1;
    progress.streak.lastActiveDate = today;
  } else if (progress.streak.lastActiveDate !== today) {
    const last = new Date(progress.streak.lastActiveDate);
    const cur = new Date(today);
    const diffDays = Math.floor((cur.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) progress.streak.current += 1;
    else if (diffDays > 1) progress.streak.current = 1;
    progress.streak.lastActiveDate = today;
  }

  if (mode !== 'mockTest') {
    let todayActivity = progress.activityHistory.find((a) => a.date === today);
    if (!todayActivity) {
      todayActivity = { date: today, count: 0, correctCount: 0 };
      progress.activityHistory.push(todayActivity);
    }
    todayActivity.count += 1;
    if (isFullyCorrect) todayActivity.correctCount += 1;
  }

  saveProgress(progress);
  return progress;
}

export function getTodayStudyCount(progress: UserProgress): number {
  const today = getTodayString();
  const logs = progress.dailyLogs?.[today] || [];
  const ids = new Set<string>();
  for (const log of logs) {
    if (log.mode === 'mockTest') continue;
    ids.add(log.quizId);
  }
  return ids.size;
}

export function saveActiveSession(session: ResumeSession, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  progress.activeSession = session;
  progress.sessionUpdatedAt = new Date().toISOString();
  saveProgress(progress);
  return progress;
}

export function clearActiveSession(base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  progress.activeSession = null;
  progress.sessionUpdatedAt = new Date().toISOString();
  saveProgress(progress);
  return progress;
}

export function addMockHistory(record: MockHistoryRecord, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const history = progress.mockHistory || [];
  if (!history.some((item) => item.id === record.id)) {
    progress.mockHistory = [record, ...history].slice(0, 50);
  }
  saveProgress(progress);
  return progress;
}

export function upsertManualMock(record: ManualMockRecord, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const list = progress.manualMocks || [];
  const idx = list.findIndex((m) => m.id === record.id);
  if (idx >= 0) list[idx] = record;
  else list.unshift(record);
  list.sort((a, b) => b.takenDate.localeCompare(a.takenDate));
  progress.manualMocks = list;
  saveProgress(progress);
  return progress;
}

export function deleteManualMock(id: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  progress.manualMocks = (progress.manualMocks || []).filter((m) => m.id !== id);
  saveProgress(progress);
  return progress;
}

export function toggleQuizBookmark(quizId: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const idx = progress.bookmarks.indexOf(quizId);
  if (idx >= 0) progress.bookmarks.splice(idx, 1);
  else progress.bookmarks.push(quizId);
  saveProgress(progress);
  return progress;
}

export function toggleNewsRead(newsId: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const set = new Set(progress.readNewsIds || []);
  if (set.has(newsId)) set.delete(newsId);
  else set.add(newsId);
  progress.readNewsIds = Array.from(set);
  saveProgress(progress);
  return progress;
}

export function toggleNewsBookmark(newsId: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const set = new Set(progress.bookmarkedNewsIds || []);
  if (set.has(newsId)) set.delete(newsId);
  else set.add(newsId);
  progress.bookmarkedNewsIds = Array.from(set);
  saveProgress(progress);
  return progress;
}

export function loadCustomNews(): NewsItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_NEWS_KEY);
    return raw ? (JSON.parse(raw) as NewsItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomNews(items: NewsItem[]): void {
  localStorage.setItem(CUSTOM_NEWS_KEY, JSON.stringify(items));
}

export function loadGeminiApiKey(): string {
  return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
}

export function saveGeminiApiKey(key: string): void {
  if (key.trim()) localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
  else localStorage.removeItem(GEMINI_KEY_STORAGE);
}

export function loadThemePreference(): 'light' | 'dark' {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}
