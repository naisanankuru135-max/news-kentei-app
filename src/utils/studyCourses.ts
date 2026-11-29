import { CATEGORY_META } from '../data/dataLoader';
import {
  ExamTrackTag,
  QuizGrade,
  QuizQuestion,
  StudyCourseId,
  UserProgress,
} from '../types/app';

export const DEFAULT_STUDY_COURSE: StudyCourseId = 'grade2';

export const GRADE_ORDER: readonly QuizGrade[] = ['3', 'pre2', '2', '1'] as const;

export const GRADE_LABELS: Record<QuizGrade, string> = {
  '3': '3級',
  pre2: '準2級',
  '2': '2級',
  '1': '1級',
};

export const EXAM_TAG_LABELS: Record<ExamTrackTag, string> = {
  civil_service: '公務員',
  teacher_exam: '教採',
};

export interface StudyCourseMeta {
  id: StudyCourseId;
  group: 'kentei' | 'exam';
  shortLabel: string;
  label: string;
  examTargetTitle: string;
  scopeLabel: string;
  description: string;
  defaultPassThreshold: 70 | 80;
  fallbackTotal: number;
  fallbackCategoryCounts: Record<string, number>;
}

export const STUDY_COURSES: readonly StudyCourseMeta[] = [
  {
    id: 'grade3',
    group: 'kentei',
    shortLabel: '3級',
    label: 'ニュース検定 3級（基礎）',
    examTargetTitle: 'ニュース時事能力検定 3級',
    scopeLabel: '3級基礎範囲',
    description: '単一選択中心の基本用語・ニュースの仕組みを固める入門コース',
    defaultPassThreshold: 70,
    fallbackTotal: 266,
    fallbackCategoryCounts: { 政治: 49, 経済: 59, 国際: 49, 暮らし: 37, 社会環境: 72 },
  },
  {
    id: 'gradePre2',
    group: 'kentei',
    shortLabel: '準2級',
    label: 'ニュース検定 準2級',
    examTargetTitle: 'ニュース時事能力検定 準2級',
    scopeLabel: '3級＋準2級範囲',
    description: '3級範囲に加えて社会・経済の重要制度を広く学ぶステップアップコース',
    defaultPassThreshold: 70,
    fallbackTotal: 582,
    fallbackCategoryCounts: { 政治: 107, 経済: 129, 国際: 108, 暮らし: 80, 社会環境: 158 },
  },
  {
    id: 'grade2',
    group: 'kentei',
    shortLabel: '2級',
    label: 'ニュース検定 2級（標準）',
    examTargetTitle: 'ニュース時事能力検定 2級',
    scopeLabel: '3〜2級標準範囲',
    description: '3級・準2級・2級範囲（統計数値・法改正・最新月次動向含む）を網羅する標準コース',
    defaultPassThreshold: 70,
    fallbackTotal: 909,
    fallbackCategoryCounts: { 政治: 167, 経済: 202, 国際: 168, 暮らし: 125, 社会環境: 247 },
  },
  {
    id: 'grade1',
    group: 'kentei',
    shortLabel: '1級（全問）',
    label: 'ニュース検定 1級（全問制覇）',
    examTargetTitle: 'ニュース時事能力検定 1級',
    scopeLabel: '3〜1級 全範囲',
    description: '全1,211問を対象に複数選択・細部の最新時事まで完走する最高峰コース',
    defaultPassThreshold: 80,
    fallbackTotal: 1211,
    fallbackCategoryCounts: { 政治: 222, 経済: 269, 国際: 224, 暮らし: 167, 社会環境: 329 },
  },
  {
    id: 'civil_service',
    group: 'exam',
    shortLabel: '公務員試験',
    label: '公務員試験 時事対策',
    examTargetTitle: '公務員試験（時事・社会科学対策）',
    scopeLabel: '行政・財政・外交・労働',
    description: '憲法・政治行政・財政金融・マクロ経済・外交・社会保障・環境政策を重点選抜',
    defaultPassThreshold: 70,
    fallbackTotal: 978,
    fallbackCategoryCounts: { 政治: 212, 経済: 239, 国際: 134, 暮らし: 132, 社会環境: 261 },
  },
  {
    id: 'teacher_exam',
    group: 'exam',
    shortLabel: '教員採用試験',
    label: '教員採用試験 時事対策',
    examTargetTitle: '教員採用試験（教職・一般教養時事）',
    scopeLabel: '教育・子ども・人権・公民',
    description: '教育政策・子ども施策・いじめ/DBS・人権多様性・環境防災・AI・一般教養時事を厳選',
    defaultPassThreshold: 70,
    fallbackTotal: 660,
    fallbackCategoryCounts: { 政治: 161, 経済: 17, 国際: 119, 暮らし: 128, 社会環境: 235 },
  },
] as const;

export const VALID_STUDY_COURSES = new Set<StudyCourseId>(STUDY_COURSES.map((c) => c.id));

export const BUILTIN_EXAM_TITLES = new Set<string>([
  'ニュース時事能力検定',
  ...STUDY_COURSES.map((c) => c.examTargetTitle),
]);

export function getCourseMeta(courseId: StudyCourseId = DEFAULT_STUDY_COURSE): StudyCourseMeta {
  return STUDY_COURSES.find((c) => c.id === courseId) || STUDY_COURSES[2];
}

export function isQuizInCourse(quiz: QuizQuestion, course: StudyCourseId): boolean {
  const g: QuizGrade = quiz.grade || '2';
  switch (course) {
    case 'grade3':
      return g === '3';
    case 'gradePre2':
      return g === '3' || g === 'pre2';
    case 'grade2':
      return g === '3' || g === 'pre2' || g === '2';
    case 'grade1':
      return true;
    case 'civil_service':
      return Array.isArray(quiz.examTags) && quiz.examTags.includes('civil_service');
    case 'teacher_exam':
      return Array.isArray(quiz.examTags) && quiz.examTags.includes('teacher_exam');
    default:
      return true;
  }
}

export function filterQuizzesByCourse(
  quizzes: QuizQuestion[],
  course: StudyCourseId = DEFAULT_STUDY_COURSE
): QuizQuestion[] {
  return quizzes.filter((q) => isQuizInCourse(q, course));
}

export interface GradeProgressSummary {
  grade: QuizGrade;
  label: string;
  total: number;
  solved: number;
  correct: number;
}

export interface CourseAndGlobalStats {
  courseMeta: StudyCourseMeta;
  courseTotal: number;
  courseSolved: number;
  courseCorrect: number;
  courseWrong: number;
  courseDue: number;
  courseUnattempted: number;
  courseAccuracy: number;
  courseCoveragePct: number;
  byCategory: Array<{
    category: string;
    total: number;
    solved: number;
    correct: number;
    accuracy: number;
  }>;
  allTotal: number;
  allSolved: number;
  allCorrect: number;
  allRemaining: number;
  allCoveragePct: number;
  allMasteryPct: number;
  gradeBreakdown: GradeProgressSummary[];
}

export function computeCourseAndGlobalStats(
  allQuizzes: QuizQuestion[],
  progress: UserProgress,
  course: StudyCourseId,
  today: string
): CourseAndGlobalStats {
  const courseMeta = getCourseMeta(course);
  const history = progress.history || {};
  const sr = progress.spacedRepetition || {};
  const hasLoadedQuizzes = allQuizzes.length > 0;

  // Global motivation stats across all loaded quizzes (fallback to totals before JSON finishes loading)
  const fallbackAllTotal = CATEGORY_META.reduce((s, m) => s + m.count, 0);
  const allTotal = hasLoadedQuizzes ? allQuizzes.length : fallbackAllTotal;
  const allHistoryValues = Object.values(history);
  const allSolved = hasLoadedQuizzes
    ? allQuizzes.filter((q) => Boolean(history[q.id])).length
    : allHistoryValues.length;
  const allCorrect = hasLoadedQuizzes
    ? allQuizzes.filter((q) => history[q.id]?.isFullyCorrect).length
    : allHistoryValues.filter((h) => h.isFullyCorrect).length;
  const allRemaining = Math.max(0, allTotal - allSolved);
  const allCoveragePct = allTotal > 0 ? Math.round((allSolved / allTotal) * 100) : 0;
  const allMasteryPct = allTotal > 0 ? Math.round((allCorrect / allTotal) * 100) : 0;

  const gradeBreakdown: GradeProgressSummary[] = GRADE_ORDER.map((g) => {
    const list = allQuizzes.filter((q) => (q.grade || '2') === g);
    const solved = list.filter((q) => Boolean(history[q.id])).length;
    const correct = list.filter((q) => history[q.id]?.isFullyCorrect).length;
    return {
      grade: g,
      label: GRADE_LABELS[g],
      total: list.length,
      solved,
      correct,
    };
  });

  // Course-scoped stats
  const courseList = hasLoadedQuizzes ? filterQuizzesByCourse(allQuizzes, course) : [];
  const courseIdSet = new Set(courseList.map((q) => q.id));
  const courseTotal = hasLoadedQuizzes ? courseList.length : courseMeta.fallbackTotal;

  let courseSolved = 0;
  let courseCorrect = 0;
  let courseWrong = 0;
  let courseDue = 0;

  if (hasLoadedQuizzes) {
    for (const q of courseList) {
      const h = history[q.id];
      if (h) {
        courseSolved += 1;
        if (h.isFullyCorrect) courseCorrect += 1;
        else courseWrong += 1;
      }
      const s = sr[q.id];
      if (s && s.currentStage !== 'completed' && s.nextReviewDate && s.nextReviewDate <= today) {
        courseDue += 1;
      }
    }
  } else {
    courseSolved = allHistoryValues.length;
    courseCorrect = allHistoryValues.filter((h) => h.isFullyCorrect).length;
    courseWrong = allHistoryValues.filter((h) => !h.isFullyCorrect).length;
    courseDue = Object.values(sr).filter(
      (i) => i.currentStage !== 'completed' && i.nextReviewDate && i.nextReviewDate <= today
    ).length;
  }

  const courseUnattempted = Math.max(0, courseTotal - courseSolved);
  const courseAccuracy = courseSolved > 0 ? Math.round((courseCorrect / courseSolved) * 100) : 0;
  const courseCoveragePct = courseTotal > 0 ? Math.min(100, Math.round((courseSolved / courseTotal) * 100)) : 0;

  const byCategory = CATEGORY_META.map((meta) => {
    if (!hasLoadedQuizzes) {
      const total = courseMeta.fallbackCategoryCounts[meta.category] ?? meta.count;
      const catHistory = allHistoryValues.filter((h) => h.category === meta.category);
      const solved = Math.min(total, catHistory.length);
      const correct = Math.min(solved, catHistory.filter((h) => h.isFullyCorrect).length);
      return {
        category: meta.category,
        total,
        solved,
        correct,
        accuracy: solved > 0 ? Math.round((correct / solved) * 100) : 0,
      };
    }

    const catQuizzes = courseList.filter((q) => q.category === meta.category);
    const total = catQuizzes.length;
    let solved = 0;
    let correct = 0;
    for (const q of catQuizzes) {
      if (!courseIdSet.has(q.id)) continue;
      const h = history[q.id];
      if (h) {
        solved += 1;
        if (h.isFullyCorrect) correct += 1;
      }
    }
    return {
      category: meta.category,
      total,
      solved,
      correct,
      accuracy: solved > 0 ? Math.round((correct / solved) * 100) : 0,
    };
  });

  return {
    courseMeta,
    courseTotal,
    courseSolved,
    courseCorrect,
    courseWrong,
    courseDue,
    courseUnattempted,
    courseAccuracy,
    courseCoveragePct,
    byCategory,
    allTotal,
    allSolved,
    allCorrect,
    allRemaining,
    allCoveragePct,
    allMasteryPct,
    gradeBreakdown,
  };
}
