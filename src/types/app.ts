export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type QuizGrade = '3' | 'pre2' | '2' | '1';
export type ExamTrackTag = 'civil_service' | 'teacher_exam';
export type StudyCourseId =
  | 'grade3'
  | 'gradePre2'
  | 'grade2'
  | 'grade1'
  | 'civil_service'
  | 'teacher_exam';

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
  grade?: QuizGrade;
  examTags?: ExamTrackTag[];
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

export interface NewsParagraph {
  text: string;
  source?: string;
  image?: string;
  imageAlt?: string;
}

export interface NewsSummarySection {
  category: string;
  items: NewsParagraph[];
}

export interface NewsFeatureSection {
  heading: string;
  paragraphs: NewsParagraph[];
}

export interface NewsPracticeQuestion {
  number: number;
  question: string;
  options: Array<{ key: 'ア' | 'イ' | 'ウ' | 'エ'; text: string }>;
  answer: string;
  explanation: string;
}

export interface DailyNewsIndexItem {
  date: string; // YYYY-MM-DD
  weekday?: string;
  title: string;
  featureTitle: string;
  categories: string[];
  newsItemCount: number;
  questionCount: number;
  excerpt: string;
  headerImage?: string;
  headerImageAlt?: string;
}

export interface DailyNewsIssue extends DailyNewsIndexItem {
  summarySections: NewsSummarySection[];
  featureSections: NewsFeatureSection[];
  practiceQuestions: NewsPracticeQuestion[];
  rawMarkdown?: string;
  updatedAt: string;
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

export interface QuizNoteEntry {
  text: string;
  updatedAt: string;
}

export interface UserProgress {
  history: Record<string, AnswerRecord>;
  bookmarks: string[];
  bookmarksUpdatedAt?: string;
  quizNotes?: Record<string, QuizNoteEntry>;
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
  studyCourse?: StudyCourseId;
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
