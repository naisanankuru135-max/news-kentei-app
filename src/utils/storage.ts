import {
  AnswerRecord,
  ExamTarget,
  ManualMockRecord,
  MockHistoryRecord,
  OptionKey,
  QuizMode,
  QuizNoteEntry,
  QuizQuestion,
  ResumeSession,
  SpacedRepetitionItem,
  StudyCourseId,
  UserProgress,
} from '../types/app';
import { DEFAULT_STUDY_COURSE, VALID_STUDY_COURSES } from './studyCourses';

const STORAGE_KEY = 'quiz_master_progress_v1';
const THEME_STORAGE_KEY = 'news_kentei_theme_v1';

const KNOWN_KEYS = new Set([
  'history',
  'bookmarks',
  'bookmarksUpdatedAt',
  'quizNotes',
  'streak',
  'dailyGoal',
  'activityHistory',
  'activeSession',
  'sessionUpdatedAt',
  'spacedRepetition',
  'dailyLogs',
  'mockHistory',
  'manualMocks',
  'deletedManualMockIds',
  'studyCourse',
  'examTarget',
  'mockPassThreshold',
  'shuffleOptions',
  'readNewsIds',
  'bookmarkedNewsIds',
  'legacyFields',
]);

function hasLocalStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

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
  return {
    title: 'ニュース時事能力検定 2級',
    date: '',
    venueNote: '',
  };
}

export function getDefaultProgress(): UserProgress {
  return {
    history: {},
    bookmarks: [],
    quizNotes: {},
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
    deletedManualMockIds: [],
    studyCourse: DEFAULT_STUDY_COURSE,
    examTarget: getDefaultExamTarget(),
    mockPassThreshold: 70,
    shuffleOptions: true,
    readNewsIds: [],
    bookmarkedNewsIds: [],
  };
}

function normalizeQuizNotes(raw: unknown): Record<string, QuizNoteEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, QuizNoteEntry> = {};
  for (const [quizId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Partial<QuizNoteEntry>;
    if (typeof rec.text === 'string' && typeof rec.updatedAt === 'string') {
      result[quizId] = { text: rec.text, updatedAt: rec.updatedAt };
    }
  }
  return result;
}

export function normalizeProgress(raw: unknown): UserProgress {
  const def = getDefaultProgress();
  if (!raw || typeof raw !== 'object') return def;

  const obj = raw as Record<string, unknown>;
  const legacy: Record<string, unknown> =
    obj.legacyFields && typeof obj.legacyFields === 'object'
      ? { ...(obj.legacyFields as Record<string, unknown>) }
      : {};

  for (const [key, val] of Object.entries(obj)) {
    if (!KNOWN_KEYS.has(key) && val !== undefined) {
      legacy[key] = val;
    }
  }

  const rawSession = obj.activeSession as Partial<ResumeSession> | null | undefined;
  const normalizedSession: ResumeSession | null =
    rawSession && Array.isArray(rawSession.quizIds) && rawSession.quizIds.length > 0
      ? {
          mode: rawSession.mode || 'daily30',
          category: rawSession.category,
          quizIds: rawSession.quizIds,
          currentIndex: Math.max(
            0,
            Math.min(rawSession.quizIds.length - 1, rawSession.currentIndex || 0)
          ),
          answers: rawSession.answers && typeof rawSession.answers === 'object' ? rawSession.answers : {},
          timestamp: rawSession.timestamp || new Date().toISOString(),
          shuffleSeed:
            typeof rawSession.shuffleSeed === 'number'
              ? rawSession.shuffleSeed
              : (rawSession.quizIds[0]?.length || 1) * 997,
          startedAt: rawSession.startedAt,
          mockDeadline: rawSession.mockDeadline,
          mockDurationSeconds: rawSession.mockDurationSeconds,
        }
      : null;

  const rawStreak = obj.streak as Partial<UserProgress['streak']> | undefined;
  const rawExam = obj.examTarget as Partial<ExamTarget> | undefined;

  return {
    history:
      obj.history && typeof obj.history === 'object'
        ? (obj.history as Record<string, AnswerRecord>)
        : {},
    bookmarks: Array.isArray(obj.bookmarks) ? (obj.bookmarks as string[]) : [],
    bookmarksUpdatedAt:
      typeof obj.bookmarksUpdatedAt === 'string' ? obj.bookmarksUpdatedAt : undefined,
    quizNotes: normalizeQuizNotes(obj.quizNotes),
    streak: {
      current: typeof rawStreak?.current === 'number' ? rawStreak.current : 0,
      lastActiveDate: typeof rawStreak?.lastActiveDate === 'string' ? rawStreak.lastActiveDate : '',
    },
    dailyGoal:
      typeof obj.dailyGoal === 'number' && obj.dailyGoal >= 5 && obj.dailyGoal <= 100
        ? obj.dailyGoal
        : 30,
    activityHistory: Array.isArray(obj.activityHistory)
      ? (obj.activityHistory as UserProgress['activityHistory'])
      : def.activityHistory,
    activeSession: normalizedSession,
    sessionUpdatedAt: typeof obj.sessionUpdatedAt === 'string' ? obj.sessionUpdatedAt : undefined,
    spacedRepetition:
      obj.spacedRepetition && typeof obj.spacedRepetition === 'object'
        ? (obj.spacedRepetition as Record<string, SpacedRepetitionItem>)
        : {},
    dailyLogs:
      obj.dailyLogs && typeof obj.dailyLogs === 'object'
        ? (obj.dailyLogs as UserProgress['dailyLogs'])
        : {},
    mockHistory: Array.isArray(obj.mockHistory) ? (obj.mockHistory as MockHistoryRecord[]) : [],
    manualMocks: Array.isArray(obj.manualMocks) ? (obj.manualMocks as ManualMockRecord[]) : [],
    deletedManualMockIds: Array.isArray(obj.deletedManualMockIds)
      ? (obj.deletedManualMockIds as string[])
      : [],
    studyCourse:
      typeof obj.studyCourse === 'string' && VALID_STUDY_COURSES.has(obj.studyCourse as StudyCourseId)
        ? (obj.studyCourse as StudyCourseId)
        : DEFAULT_STUDY_COURSE,
    examTarget: rawExam
      ? {
          title:
            typeof rawExam.title === 'string' && rawExam.title.trim()
              ? rawExam.title
              : getDefaultExamTarget().title,
          date: typeof rawExam.date === 'string' ? rawExam.date : '',
          venueNote: typeof rawExam.venueNote === 'string' ? rawExam.venueNote : '',
        }
      : getDefaultExamTarget(),
    mockPassThreshold: obj.mockPassThreshold === 80 ? 80 : 70,
    shuffleOptions: obj.shuffleOptions === false ? false : true,
    readNewsIds: Array.isArray(obj.readNewsIds) ? (obj.readNewsIds as string[]) : [],
    bookmarkedNewsIds: Array.isArray(obj.bookmarkedNewsIds)
      ? (obj.bookmarkedNewsIds as string[])
      : [],
    legacyFields: Object.keys(legacy).length > 0 ? legacy : undefined,
  };
}

export function loadProgress(): UserProgress {
  if (!hasLocalStorage()) return getDefaultProgress();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const data = normalizeProgress(JSON.parse(raw));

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
  if (!hasLocalStorage()) return;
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

function applySingleAnswerInPlace(
  progress: UserProgress,
  quizId: string,
  category: string,
  userAnswers: OptionKey[],
  correctAnswers: OptionKey[],
  mode: QuizMode,
  isRetry = false
): void {
  const today = getTodayString();
  const isFullyCorrect = isAnswerFullyCorrect(userAnswers, correctAnswers);
  const correctHits = userAnswers.filter((a) => correctAnswers.includes(a)).length;
  const incorrectHits = userAnswers.filter((a) => !correctAnswers.includes(a)).length;
  const rawScore = (correctHits - incorrectHits) / Math.max(1, correctAnswers.length);
  const score = Math.max(0, Math.min(1, rawScore));

  const record: AnswerRecord = {
    quizId,
    category,
    userAnswers: [...userAnswers],
    correctAnswers: [...correctAnswers],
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

  if (!isRetry) {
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
  }
}

export function commitAnswerAndSession(
  base: UserProgress,
  quiz: QuizQuestion,
  userAnswers: OptionKey[],
  updatedSession: ResumeSession,
  mode: QuizMode,
  options?: { isRetry?: boolean; persist?: boolean }
): UserProgress {
  const next = structuredClone(base);
  applySingleAnswerInPlace(
    next,
    quiz.id,
    quiz.category,
    userAnswers,
    quiz.correctAnswers,
    mode,
    options?.isRetry ?? false
  );
  next.activeSession = updatedSession;
  next.sessionUpdatedAt = new Date().toISOString();
  if (options?.persist !== false) saveProgress(next);
  return next;
}

export function commitMockTestCompletion(
  base: UserProgress,
  session: ResumeSession,
  quizMap: Map<string, QuizQuestion>,
  passThreshold: 70 | 80 = 70,
  persist = true
): { progress: UserProgress; record: MockHistoryRecord } {
  const next = structuredClone(base);
  let score = 0;
  const categoryStats: Record<string, { correct: number; total: number }> = {};
  const incorrectIds: string[] = [];

  for (const qId of session.quizIds) {
    const q = quizMap.get(qId);
    if (!q) continue;
    if (!categoryStats[q.category]) {
      categoryStats[q.category] = { correct: 0, total: 0 };
    }
    categoryStats[q.category].total += 1;

    const userAns = session.answers[qId] || [];
    applySingleAnswerInPlace(next, q.id, q.category, userAns, q.correctAnswers, 'mockTest', false);
    if (isAnswerFullyCorrect(userAns, q.correctAnswers)) {
      score += 1;
      categoryStats[q.category].correct += 1;
    } else {
      incorrectIds.push(qId);
    }
  }

  const total = session.quizIds.length;
  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
  const duration = session.mockDurationSeconds || 3000;
  const remaining = session.mockDeadline
    ? Math.max(0, Math.round((session.mockDeadline - Date.now()) / 1000))
    : 0;
  const elapsedSeconds = Math.max(1, duration - remaining);

  const record: MockHistoryRecord = {
    id: `mock-${Date.now()}`,
    completedAt: new Date().toISOString(),
    date: getTodayString(),
    score,
    total,
    accuracy,
    elapsedSeconds,
    passed: accuracy >= passThreshold,
    categoryStats,
    incorrectIds,
  };

  const history = next.mockHistory || [];
  next.mockHistory = [record, ...history].slice(0, 50);
  next.activeSession = null;
  next.sessionUpdatedAt = new Date().toISOString();

  if (persist) saveProgress(next);
  return { progress: next, record };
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

export function upsertManualMock(record: ManualMockRecord, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const list = progress.manualMocks || [];
  const idx = list.findIndex((m) => m.id === record.id);
  if (idx >= 0) list[idx] = record;
  else list.unshift(record);
  list.sort((a, b) => b.takenDate.localeCompare(a.takenDate));
  progress.manualMocks = list;
  progress.deletedManualMockIds = (progress.deletedManualMockIds || []).filter(
    (did) => did !== record.id
  );
  saveProgress(progress);
  return progress;
}

export function deleteManualMock(id: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  progress.manualMocks = (progress.manualMocks || []).filter((m) => m.id !== id);
  const deletedSet = new Set(progress.deletedManualMockIds || []);
  deletedSet.add(id);
  progress.deletedManualMockIds = Array.from(deletedSet);
  saveProgress(progress);
  return progress;
}

export function toggleQuizBookmark(quizId: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  const idx = progress.bookmarks.indexOf(quizId);
  if (idx >= 0) progress.bookmarks.splice(idx, 1);
  else progress.bookmarks.push(quizId);
  progress.bookmarksUpdatedAt = new Date().toISOString();
  saveProgress(progress);
  return progress;
}

export function saveQuizNote(quizId: string, text: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  if (!progress.quizNotes) progress.quizNotes = {};
  progress.quizNotes[quizId] = {
    text: text.trim(),
    updatedAt: new Date().toISOString(),
  };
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

export function resetSpacedRepetition(quizId: string, base?: UserProgress): UserProgress {
  const progress = base ? structuredClone(base) : loadProgress();
  if (progress.spacedRepetition) delete progress.spacedRepetition[quizId];
  if (progress.history) delete progress.history[quizId];
  saveProgress(progress);
  return progress;
}

export function cleanOrphanProgress(
  validQuizIds: string[],
  base?: UserProgress
): { progress: UserProgress; cleanedCount: number } {
  const progress = base ? structuredClone(base) : loadProgress();
  const validSet = new Set(validQuizIds);
  let cleanedCount = 0;

  for (const id of Object.keys(progress.spacedRepetition || {})) {
    if (!validSet.has(id)) {
      delete progress.spacedRepetition[id];
      cleanedCount++;
    }
  }
  for (const id of Object.keys(progress.history || {})) {
    if (!validSet.has(id)) {
      delete progress.history[id];
      cleanedCount++;
    }
  }
  const nextBookmarks = (progress.bookmarks || []).filter((id) => {
    if (!validSet.has(id)) {
      cleanedCount++;
      return false;
    }
    return true;
  });
  progress.bookmarks = nextBookmarks;

  for (const id of Object.keys(progress.quizNotes || {})) {
    if (!validSet.has(id) && progress.quizNotes) {
      delete progress.quizNotes[id];
      cleanedCount++;
    }
  }

  if (cleanedCount > 0) saveProgress(progress);
  return { progress, cleanedCount };
}

export function loadThemePreference(): 'light' | 'dark' {
  if (!hasLocalStorage()) return 'light';
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  if (!hasLocalStorage()) return;
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}
