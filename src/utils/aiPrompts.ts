import {
  DailyNewsIssue,
  FactItem,
  OptionKey,
  QuizOption,
  QuizQuestion,
  UserProgress,
} from '../types/app';
import { addDays, getTodayString } from './storage';

const GROUNDING_RULE =
  '重要：以下に提示する「検証済み公式論点・解説・記事本文」は2026年の確認済み最新時事を含む一次根拠資料です。自身の学習時点の知識と異なる場合でも、必ず提示された事実・数値・日付・制度変更を最優先の正として解説・採点してください。根拠にない推測や架空の数値は補わないでください。';

export type ExtraQuestionDifficulty = 'grade2' | 'grade1';

export interface GeneratedChoiceQuestion {
  kind: 'choice';
  number: number;
  question: string;
  options: Array<{ key: 'ア' | 'イ' | 'ウ' | 'エ'; text: string }>;
  answer: 'ア' | 'イ' | 'ウ' | 'エ';
  explanation: string;
}

export interface WeaknessCategoryStat {
  category: string;
  total: number;
  solved: number;
  correct: number;
  accuracy: number;
}

export interface WeaknessStatsSummary {
  totalSolved: number;
  totalWrong: number;
  overallAccuracy: number;
  dueCount: number;
  stage12Backlog: number;
  recent14DaysCount: number;
  categories: WeaknessCategoryStat[];
  topWeakTopics: Array<{ category: string; section: string; question: string }>;
}

export function buildQuizTutorPrompt(
  quiz: QuizQuestion,
  displayedOptions: QuizOption[],
  userAnswers: OptionKey[],
  relatedFacts: FactItem[],
  instruction: string
): { systemPrompt: string; userPrompt: string; externalPrompt: string } {
  const systemPrompt = [
    'あなたは日本の「ニュース時事能力検定（1級〜2級）」専門の家庭教師です。',
    GROUNDING_RULE,
    '学習者の理解度に合わせて、簡潔かつ論理的に、重要語句とひっかけの着眼点を整理して回答してください。',
  ].join('\n');

  const optionLines = displayedOptions.map((opt, idx) => {
    const isAns = quiz.correctAnswers.includes(opt.key);
    const isPicked = userAnswers.includes(opt.key);
    const mark = isAns ? '正' : '誤';
    const pickedTag = isPicked ? '／学習者が選択' : '';
    const detail = quiz.explanations.details[opt.key] || '';
    return `・肢${idx + 1}（${mark}${pickedTag}）: ${opt.text}\n  解説: ${detail}`;
  });

  const factBlock =
    relatedFacts.length > 0
      ? relatedFacts.map((f) => `- [${f.id}]（${f.section}）${f.factText}`).join('\n')
      : '（紐付く公式論点データなし）';

  const userPrompt = [
    `【分野・テーマ】${quiz.category} ／ ${quiz.sourceSection}`,
    `【問題文】${quiz.question}`,
    '',
    '【選択肢と公式解説】',
    ...optionLines,
    '',
    `【全体解説】${quiz.explanations.overall}`,
    '',
    '【根拠となる検証済み公式論点】',
    factBlock,
    '',
    `【学習者からの依頼】${instruction.trim() || 'この問題の最重要ポイントと誤答パターンの見分け方をわかりやすく教えてください。'}`,
  ].join('\n');

  const externalPrompt = `${systemPrompt}\n\n---\n${userPrompt}`;
  return { systemPrompt, userPrompt, externalPrompt };
}

export function buildDailyNewsExtraQuestionsPrompt(
  issue: DailyNewsIssue,
  difficulty: ExtraQuestionDifficulty,
  count = 2
): { systemPrompt: string; userPrompt: string; externalPrompt: string } {
  const levelLabel =
    difficulty === 'grade2'
      ? 'ニュース検定2級レベル（基本用語と事実確認の4択単一正答問題）'
      : 'ニュース検定1級レベル（数値・法制度・背景・紛らわしい誤答肢を含む高難度4択問題）';

  const systemPrompt = [
    'あなたはニュース時事能力検定の作問編集委員です。',
    GROUNDING_RULE,
    '提示する本日の紙面（ニュースまとめ・重要事項解説）の内容のみに基づき、既存問題とは異なる切り口で予想問題を作成してください。',
    '選択肢の長さは4肢とも極端に偏らないよう揃え、根拠のない一般知識だけの問題にしないでください。',
  ].join('\n');

  const summaryText = issue.summarySections
    .flatMap((sec) => [
      `### ${sec.category}`,
      ...sec.items.map((item) => `・${item.text.replace(/\*\*/g, '')}`),
    ])
    .join('\n');

  const featureText = issue.featureSections
    .flatMap((sec) => [
      `### ${sec.heading}`,
      ...sec.paragraphs.map((p) => p.text.replace(/\*\*/g, '')),
    ])
    .join('\n');

  const articleBody = [
    `日付: ${issue.date}（${issue.weekday || ''}）`,
    `タイトル: ${issue.title}`,
    `重要事項: ${issue.featureTitle}`,
    '',
    '【ニュースまとめ】',
    summaryText,
    '',
    '【今日の重要事項】',
    featureText,
  ]
    .join('\n')
    .slice(0, 4200);

  const schemaBlock = [
    `難易度「${levelLabel}」の4択問題を${count}問作成し、次のJSON配列のみを出力してください（選択肢キーは必ず ア, イ, ウ, エ）：`,
    '[',
    '  {',
    '    "kind": "choice",',
    '    "number": 1,',
    '    "question": "問題文（適切なものを1つ選べ等）",',
    '    "options": [',
    '      { "key": "ア", "text": "選択肢文" },',
    '      { "key": "イ", "text": "選択肢文" },',
    '      { "key": "ウ", "text": "選択肢文" },',
    '      { "key": "エ", "text": "選択肢文" }',
    '    ],',
    '    "answer": "イ",',
    '    "explanation": "正解の根拠と各誤答肢が誤りである理由の簡潔な解説"',
    '  }',
    ']',
  ].join('\n');

  const userPrompt = `${articleBody}\n\n---\n${schemaBlock}`;

  const externalPrompt = [
    `以下の記事資料だけに基づき、${levelLabel}のオリジナル予想問題を${count}問と詳しい解答解説を作成してください。`,
    GROUNDING_RULE,
    '',
    articleBody,
  ].join('\n');

  return { systemPrompt, userPrompt, externalPrompt };
}

export function buildWeaknessDiagnosisPrompt(
  progress: UserProgress,
  quizzes: QuizQuestion[]
): {
  systemPrompt: string;
  userPrompt: string;
  externalPrompt: string;
  statsSummary: WeaknessStatsSummary;
} {
  const categoriesOrder = ['政治', '経済', '国際', '暮らし', '社会環境'];
  const history = progress.history || {};
  const sr = progress.spacedRepetition || {};
  const today = getTodayString();

  const categories: WeaknessCategoryStat[] = categoriesOrder.map((cat) => {
    const list = quizzes.filter((q) => q.category === cat);
    const solved = list.filter((q) => history[q.id]).length;
    const correct = list.filter((q) => history[q.id]?.isFullyCorrect).length;
    const accuracy = solved > 0 ? Math.round((correct / solved) * 100) : 0;
    return {
      category: cat,
      total: list.length,
      solved,
      correct,
      accuracy,
    };
  });

  const totalSolved = Object.keys(history).length;
  const wrongQuizzes = quizzes.filter((q) => history[q.id] && !history[q.id].isFullyCorrect);
  const dueCount = Object.values(sr).filter(
    (item) => item.currentStage !== 'completed' && item.nextReviewDate <= today
  ).length;
  const stage12Backlog = Object.values(sr).filter(
    (item) => item.currentStage === 1 || item.currentStage === 2
  ).length;

  let recent14DaysCount = 0;
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, -i);
    recent14DaysCount += (progress.dailyLogs?.[d] || []).length;
  }

  const topWeakTopics = wrongQuizzes.slice(0, 12).map((q) => ({
    category: q.category,
    section: q.sourceSection,
    question: q.question.slice(0, 72),
  }));

  const overallCorrect = Object.values(history).filter((h) => h.isFullyCorrect).length;
  const overallAccuracy = totalSolved > 0 ? Math.round((overallCorrect / totalSolved) * 100) : 0;

  const statsSummary: WeaknessStatsSummary = {
    totalSolved,
    totalWrong: wrongQuizzes.length,
    overallAccuracy,
    dueCount,
    stage12Backlog,
    recent14DaysCount,
    categories,
    topWeakTopics,
  };

  const systemPrompt = [
    'あなたはニュース時事能力検定対策の学習データアナリスト兼コーチです。',
    '以下の匿名化された集計データのみに基づき、(1)分野別の弱点傾向、(2)誤答問題から読み取れる知識の穴（国際機関・財政・数値・制度区別等）、(3)向こう1週間の具体的な優先復習プランの3点を簡潔に提案してください。',
  ].join('\n');

  const catLines = categories.map(
    (c) => `・${c.category}: 解答 ${c.solved}/${c.total}問、正答 ${c.correct}問（正答率 ${c.accuracy}%）`
  );
  const weakLines =
    topWeakTopics.length > 0
      ? topWeakTopics.map((w, idx) => `${idx + 1}. [${w.category} / ${w.section}] ${w.question}`)
      : ['（現在、誤答履歴はありません）'];

  const userPrompt = [
    '【学習サマリー（個人情報なし・匿名集計）】',
    `・累計解答数: ${totalSolved}問 / 全体正答率: ${overallAccuracy}% / 現在の誤答蓄積: ${wrongQuizzes.length}問`,
    `・忘却曲線期日到来: ${dueCount}問 / 初期定着段階（Stage1〜2）滞留: ${stage12Backlog}問 / 直近14日間演習数: ${recent14DaysCount}問`,
    '',
    '【5分野別成績】',
    ...catLines,
    '',
    '【誤答中の代表テーマ（最大12問抜粋）】',
    ...weakLines,
    '',
    '上記データから見える失点パターンの傾向と、効率的に合格ライン（70〜80%）へ引き上げる優先学習ステップを提案してください。',
  ].join('\n');

  const externalPrompt = `${systemPrompt}\n\n---\n${userPrompt}`;
  return { systemPrompt, userPrompt, externalPrompt, statsSummary };
}
