import { FeedbackContextRef, FeedbackType } from '../services/feedbackService';

export type AppTab = 'overview' | 'quiz' | 'reference' | 'settings' | 'news';
export type LegalPageType = 'privacy' | 'disclaimer' | 'about' | 'contact';
export type ReferenceSubTab = 'dictionary' | 'review' | 'analytics' | 'ai';
export type ReferenceSearchMode = 'facts' | 'quizzes';

export interface AppUrlState {
  tab: AppTab;
  legalPage: LegalPageType | null;
  permalinkQuiz: string | null;
  newsDate: string | null;
  newsView: 'issue' | 'archive';
  refSub: ReferenceSubTab;
  refMode: ReferenceSearchMode;
  refCategory: string;
  refStage: string;
  refFact: string | null;
  refSearch: string;
  contactType?: FeedbackType;
  contactRef?: FeedbackContextRef | null;
}

const VALID_TABS = new Set<AppTab>(['overview', 'quiz', 'reference', 'settings', 'news']);
const VALID_LEGAL = new Set<LegalPageType>(['privacy', 'disclaimer', 'about', 'contact']);
const VALID_REF_SUB = new Set<ReferenceSubTab>(['dictionary', 'review', 'analytics', 'ai']);
const VALID_REF_MODE = new Set<ReferenceSearchMode>(['facts', 'quizzes']);
const VALID_FEEDBACK_TYPES = new Set<FeedbackType>(['content_error', 'bug', 'feature', 'inquiry']);

export const BASE_SITE_TITLE = '時事能力をつけるクイズ・ニュース検定総合学習帳';

export function parseAppUrl(search: string): AppUrlState {
  const p = new URLSearchParams(search || '');

  const rawPage = p.get('page');
  const legalPage = rawPage && VALID_LEGAL.has(rawPage as LegalPageType) ? (rawPage as LegalPageType) : null;

  const permalinkQuiz = p.get('q') || p.get('quizId') || null;
  const newsDate = p.get('news') || null;
  const rawTab = p.get('tab');

  let tab: AppTab = 'overview';
  if (rawTab && VALID_TABS.has(rawTab as AppTab)) {
    tab = rawTab as AppTab;
  } else if (newsDate) {
    tab = 'news';
  }

  const newsView: 'issue' | 'archive' = p.get('view') === 'archive' ? 'archive' : 'issue';

  const rawFact = p.get('fact') || null;
  const rawSub = p.get('sub');
  const rawMode = p.get('mode');
  const refSub: ReferenceSubTab = rawFact
    ? 'dictionary'
    : rawSub && VALID_REF_SUB.has(rawSub as ReferenceSubTab)
      ? (rawSub as ReferenceSubTab)
      : 'dictionary';
  const refMode: ReferenceSearchMode = rawFact
    ? 'facts'
    : rawMode && VALID_REF_MODE.has(rawMode as ReferenceSearchMode)
      ? (rawMode as ReferenceSearchMode)
      : 'facts';

  const rawContactType = p.get('type');
  const contactType =
    rawContactType && VALID_FEEDBACK_TYPES.has(rawContactType as FeedbackType)
      ? (rawContactType as FeedbackType)
      : undefined;

  const refType = p.get('refType');
  const refId = p.get('refId');
  const refLabel = p.get('refLabel') || undefined;
  const contactRef: FeedbackContextRef | null =
    (refType === 'quiz' || refType === 'news') && refId
      ? { type: refType, id: refId, label: refLabel }
      : null;

  return {
    tab,
    legalPage,
    permalinkQuiz,
    newsDate,
    newsView,
    refSub,
    refMode,
    refCategory: p.get('cat') || 'すべて',
    refStage: p.get('stage') || 'all',
    refFact: rawFact,
    refSearch: p.get('search') || '',
    contactType,
    contactRef,
  };
}

export function buildAppSearch(state: AppUrlState): string {
  const p = new URLSearchParams();

  if (state.legalPage) {
    p.set('page', state.legalPage);
    if (state.legalPage === 'contact') {
      if (state.contactType && state.contactType !== 'inquiry') p.set('type', state.contactType);
      if (state.contactRef) {
        p.set('refType', state.contactRef.type);
        p.set('refId', state.contactRef.id);
        if (state.contactRef.label) p.set('refLabel', state.contactRef.label);
      }
    }
  } else if (state.permalinkQuiz) {
    p.set('q', state.permalinkQuiz);
  } else if (state.tab !== 'overview') {
    p.set('tab', state.tab);
    if (state.tab === 'news') {
      if (state.newsView === 'archive') {
        p.set('view', 'archive');
      } else if (state.newsDate) {
        p.set('news', state.newsDate);
      }
    } else if (state.tab === 'reference') {
      if (state.refSub !== 'dictionary') p.set('sub', state.refSub);
      if (state.refSub === 'dictionary') {
        if (state.refMode !== 'facts') p.set('mode', state.refMode);
        if (state.refCategory && state.refCategory !== 'すべて') p.set('cat', state.refCategory);
        if (state.refStage && state.refStage !== 'all') p.set('stage', state.refStage);
        if (state.refFact) p.set('fact', state.refFact);
        if (state.refSearch.trim()) p.set('search', state.refSearch.trim());
      }
    }
  }

  const str = p.toString();
  return str ? `?${str}` : '';
}

export function syncBrowserUrl(state: AppUrlState, replace = false): void {
  if (typeof window === 'undefined') return;
  const nextSearch = buildAppSearch(state);
  const currentSearch = window.location.search || '';
  if (nextSearch === currentSearch) return;
  const target = `${window.location.pathname}${nextSearch}`;
  if (replace) {
    window.history.replaceState({}, '', target);
  } else {
    window.history.pushState({}, '', target);
  }
}

export function buildDocumentTitle(
  state: AppUrlState,
  extra?: { newsTitle?: string; quizNum?: number; quizCategory?: string }
): string {
  if (state.legalPage) {
    const labelMap: Record<LegalPageType, string> = {
      about: 'このサイトについて',
      privacy: 'プライバシーポリシー',
      disclaimer: '免責事項・利用規約',
      contact: 'お問い合わせ',
    };
    return `${labelMap[state.legalPage]} | ${BASE_SITE_TITLE}`;
  }

  if (state.permalinkQuiz) {
    if (extra?.quizNum && extra?.quizCategory) {
      return `問題 #${String(extra.quizNum).padStart(3, '0')}（${extra.quizCategory}） | ${BASE_SITE_TITLE}`;
    }
    return `問題 ${state.permalinkQuiz} | ${BASE_SITE_TITLE}`;
  }

  if (state.tab === 'news') {
    if (state.newsView === 'archive') {
      return `バックナンバー一覧 | 日刊時事 | ${BASE_SITE_TITLE}`;
    }
    if (extra?.newsTitle) {
      return `${extra.newsTitle} | 日刊時事 | ${BASE_SITE_TITLE}`;
    }
    if (state.newsDate) {
      return `${state.newsDate} | 日刊時事 | ${BASE_SITE_TITLE}`;
    }
    return `日刊時事 | ${BASE_SITE_TITLE}`;
  }

  if (state.tab === 'quiz') return `問題演習 | ${BASE_SITE_TITLE}`;
  if (state.tab === 'settings') return `設定・同期 | ${BASE_SITE_TITLE}`;
  if (state.tab === 'reference') {
    const subMap: Record<ReferenceSubTab, string> = {
      dictionary: '論点・問題検索',
      review: '忘却曲線・復習管理',
      analytics: '分野分析・学習履歴',
      ai: 'AI弱点診断',
    };
    return `${subMap[state.refSub]} | 論点・分析 | ${BASE_SITE_TITLE}`;
  }

  return BASE_SITE_TITLE;
}
