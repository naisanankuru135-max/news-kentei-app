export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface QuizOption {
  key: OptionKey;
  text: string;
}

export interface QuizQuestion {
  id: string;
  category: string;
  sourceFile: string;
  sourceSection: string;
  question: string;
  options: QuizOption[];
  correctAnswers: OptionKey[];
  coveredFactIds?: string[];
  explanations: {
    overall: string;
    details: Record<OptionKey, string>;
  };
}

export interface FactItem {
  id: string;
  category: string;
  sourceFile: string;
  section: string;
  factText: string;
  charCount?: number;
  topic?: string;
  sourceText?: string;
  sourceLines?: number[];
}

export interface AnswerRecord {
  quizId: string;
  category: string;
  userAnswers: OptionKey[];
  correctAnswers: OptionKey[];
  isFullyCorrect: boolean;
  score: number;
  answeredAt: string;
}

export interface DayActivity {
  date: string;
  count: number;
  correctCount: number;
}

export type QuizMode =
  | 'daily30'
  | 'unattempted'
  | 'mockTest'
  | 'reviewWeak'
  | 'category'
  | 'spacedRepetition'
  | 'dictionarySearch'
  | 'bookmark'
  | 'dailyHistory'
  | 'stageReview'
  | 'newsRelated';

export interface DailyNewsEntry {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: string; // 政治 | 経済 | 国際 | 暮らし | 社会環境 | 時事
  summary?: string;
  bodyMarkdown?: string;
  keyPoints?: string[];
  keywords?: string[];
  sourceUrl?: string;
  sourceLabel?: string; // 'note' | '日刊時事' など
  thumbnail?: string;
  publishedAt: string; // ISO string
}

export interface ResumeSession {
  mode: QuizMode;
  category?: string;
  quizIds: string[];
  currentIndex: number;
  answers: Record<string, OptionKey[]>;
  timestamp: string;
  shuffleSeed: number;
  startedAt?: string;
  mockDeadline?: number;
  mockDurationSeconds?: number;
}

export interface SpacedRepetitionItem {
  quizId: string;
  firstAnsweredDate: string;
  currentStage: 1 | 2 | 3 | 4 | 5 | 'completed';
  lastAnsweredDate: string;
  nextReviewDate: string;
  stageHistory: Array<{
    stage: number;
    answeredDate: string;
    isFullyCorrect: boolean;
  }>;
}

export interface DailyLogRecord {
  quizId: string;
  category: string;
  isFullyCorrect: boolean;
  answeredAt: string;
  stage?: number | 'completed' | 'initial';
  mode?: QuizMode;
}

export interface MockHistoryRecord {
  id: string;
  completedAt: string;
  date: string;
  score: number;
  total: number;
  accuracy: number;
  elapsedSeconds: number;
  passed: boolean;
  categoryStats: Record<string, { correct: number; total: number }>;
  incorrectIds: string[];
}

export interface ManualMockRecord {
  id: string;
  label: string;
  takenDate: string;
  score: number;
  maxScore: number;
  note: string;
  updatedAt: string;
}

export interface ExamTarget {
  title: string;
  date: string; // YYYY-MM-DD (空文字の場合は未設定)
  venueNote: string;
}

export interface UserProgress {
  history: Record<string, AnswerRecord>;
  bookmarks: string[];
  bookmarksUpdatedAt?: string;
  streak: {
    current: number;
    lastActiveDate: string;
  };
  dailyGoal: number;
  activityHistory: DayActivity[];
  activeSession: ResumeSession | null;
  sessionUpdatedAt?: string;
  spacedRepetition: Record<string, SpacedRepetitionItem>;
  dailyLogs: Record<string, DailyLogRecord[]>;
  mockHistory?: MockHistoryRecord[];
  manualMocks?: ManualMockRecord[];
  deletedManualMockIds?: string[];
  examTarget?: ExamTarget;
  mockPassThreshold?: 70 | 80;
  shuffleOptions?: boolean;
  readNewsIds?: string[];
  bookmarkedNewsIds?: string[];
  /** 旧 quiz-master-app 固有フィールド（rpg 等）を無破壊保持するための領域 */
  legacyFields?: Record<string, unknown>;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'pending' | 'error';

export interface SyncStatusInfo {
  state: SyncState;
  pendingCount: number;
  lastSyncedAt?: string;
  lastError?: string;
}
