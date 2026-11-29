import fs from 'node:fs';
import path from 'node:path';

const QUIZZES_DIR = path.resolve('public/data/quizzes');
const CATEGORY_FILES = [
  { category: '政治', file: 'politics.json' },
  { category: '経済', file: 'economics.json' },
  { category: '国際', file: 'international.json' },
  { category: '暮らし', file: 'livelihood.json' },
  { category: '社会環境', file: 'social.json' },
];

// Deterministic multi-factor difficulty scorer for news-kentei quizzes
function computeDifficultyScore(q) {
  const fullText = `${q.sourceSection} ${q.question} ${q.options.map((o) => o.text).join(' ')}`;
  let score = 0;

  // 1. Multiple correct answers strongly increase difficulty (1 choice -> 0, 2 -> +26, 3 -> +46, 4 -> +54)
  const ansCount = Array.isArray(q.correctAnswers) ? q.correctAnswers.length : 1;
  if (ansCount === 2) score += 26;
  else if (ansCount === 3) score += 46;
  else if (ansCount >= 4) score += 54;

  // 2. Question wording cues
  if (/すべて選べ|全て選べ|組み合わ|組合せ/.test(q.question)) score += 10;
  if (/誤っている|適切でない|該当しない/.test(q.question)) score += 5;

  // 3. Numerical, percentage, year, legal article, or treaty detail density
  const numMatches = fullText.match(/\d+(?:\.\d+)?(?:%|％|兆|億|万|年|月|日|歳|条|号|カ国|か国)/g) || [];
  score += Math.min(18, numMatches.length * 2.5);

  // 4. Institutional / specialized terminology density
  if (/条約|協定|議定書|法律|改正法|基本法|指令|制裁|関税|GDP|CPI|GDP比|金利|国債|裁量労働|ジェンダー|GHG|COP|OECD|WTO|IMF|UNHCR|ICC|ICJ/.test(fullText)) {
    score += 7;
  }

  // 5. Text length (longer dense reading/distinction items are harder)
  const textLen = q.question.length + q.options.reduce((s, o) => s + o.text.length, 0);
  score += Math.min(18, Math.max(0, (textLen - 260) / 14));

  // 6. Recent 2026 monthly current affairs tend to involve finer recent developments (+8)
  if (/2026年\d+月/.test(q.sourceSection || '') || /2026-\d+/.test(q.sourceFile || '')) {
    score += 8;
  }

  // 7. Foundational civic/lifestyle cues (-10)
  if (/基本|とは|仕組み|概要|選挙権|最低賃金とは|少子高齢化|国民年金|再生可能エネルギー|3R|SDGs/.test(`${q.sourceSection} ${q.question}`)) {
    score -= 10;
  }

  // 8. Stable deterministic tie-breaker from id so equal scores cut cleanly & reproducibly
  let hash = 0;
  for (let i = 0; i < q.id.length; i++) {
    hash = (hash * 31 + q.id.charCodeAt(i)) % 997;
  }
  score += hash / 10000;

  return score;
}

// Classify for Civil Service (公務員試験: 行政・法律・憲法・財政・金融・マクロ経済・外交・社会保障・労働・環境政策)
function isCivilServiceRelevant(q) {
  const hay = `${q.sourceSection} ${q.question} ${q.explanations?.overall || ''}`;

  if (q.category === '政治') {
    if (/皇室/.test(hay) && !/皇室典範|法制度|憲法|国会/.test(hay)) return false;
    return /選挙|国会|内閣|政党|政治資金|憲法|最高裁|司法|裁判|行政|地方自治|条例|自治|防衛|安全保障|自衛隊|外交|法|改正|省庁|デジタル|マイナンバー/.test(
      hay
    );
  }

  if (q.category === '経済') {
    return /財政|予算|税|国債|金融政策|日銀|日本銀行|金利|物価|インフレ|デフレ|GDP|賃金|雇用|労働|最低賃金|為替|貿易|関税|FTA|EPA|WTO|IMF|FRB|ECB|経済安全保障|独占禁止|公正取引|中小企業|農業|食料|エネルギー/.test(
      hay
    );
  }

  if (q.category === '国際') {
    return /国連|安保理|安全保障|条約|協定|外交|サミット|G7|G20|NATO|EU|ASEAN|TPP|WTO|IMF|WHO|UNHCR|ICJ|ICC|ユネスコ|ODA|経済安全保障|難民|気候変動|COP|核軍縮|軍備|領土|日米|日中|日韓/.test(
      hay
    );
  }

  if (q.category === '暮らし') {
    return /少子|人口|年金|社会保障|医療|介護|保険|最低賃金|労働|働き方|育休|男女|女性|こども|子ども|障がい|障害|生活保護|消費者庁|法改正|自治体|税|社会保険/.test(
      hay
    );
  }

  if (q.category === '社会環境') {
    return /政府|政策|法|基本法|改正|計画|庁|省|裁判|条例|温暖化|脱炭素|GX|再生可能エネルギー|原発|原子力|防災|復興|インフラ|AI基本|デジタル|サイバー|個人情報|教育|こども家庭庁|DBS|SDGs|生物多様性|循環型社会/.test(
      hay
    );
  }

  return false;
}

// Classify for Teacher Recruitment Exam (教員採用試験: 教育・子ども・人権・多様性・憲法/公民・国際平和/SDGs・環境/防災・ICT/AI・基礎一般教養)
function isTeacherExamRelevant(q, grade) {
  const hay = `${q.sourceSection} ${q.question} ${q.explanations?.overall || ''}`;

  // Strong core Teacher Exam domain (education, children, human rights, diversity, environment, media/ICT)
  const coreEduOrCivic =
    /教育|学校|高校|大学|中学|小学|教員|授業料|無償化|不登校|いじめ|ヤングケアラー|児童|子ども|こども|幼児|保育|給食|奨学金|DBS|虐待|特別支援|障がい|障害|人権|ジェンダー|男女|夫婦別姓|LGBTQ|多様性|外国人|多文化|憲法|18歳|選挙権|主権|平和|核軍縮|核廃絶|SDGs|温暖化|気候|防災|災害|SNS|メディア|リテラシー|フェイク|AI|著作権|個人情報|消費者|食品ロス|少子化/.test(
      hay
    );

  if (coreEduOrCivic) return true;

  // General current affairs literacy required in Kyosai General Education (教職・一般教養)
  if (grade === '3' && q.category !== '経済') return true;
  if (q.category === '政治' && /選挙|国会|内閣|憲法|地方自治|安全保障|平和/.test(hay) && grade !== '1') {
    return true;
  }
  if (q.category === '国際' && /国連|SDGs|ユネスコ|ユニセフ|難民|気候変動|COP|核/.test(hay) && grade !== '1') {
    return true;
  }
  if (q.category === '暮らし' && /年金|社会保障|医療|労働|育休|人口|最低賃金/.test(hay) && grade !== '1') {
    return true;
  }

  return false;
}

const allEnriched = [];

for (const meta of CATEGORY_FILES) {
  const filePath = path.join(QUIZZES_DIR, meta.file);
  const rawList = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  // Score each question and determine quantile cuts within this category:
  // ~22% grade '3', ~26% 'pre2', ~27% '2', ~25% '1'
  const scored = rawList.map((q, idx) => ({
    idx,
    q,
    score: computeDifficultyScore(q),
  }));
  scored.sort((a, b) => a.score - b.score);

  const n = scored.length;
  const cut3 = Math.round(n * 0.22);
  const cutPre2 = Math.round(n * 0.48);
  const cut2 = Math.round(n * 0.75);

  const gradeByIdx = new Array(n);
  scored.forEach((item, rank) => {
    if (rank < cut3) gradeByIdx[item.idx] = '3';
    else if (rank < cutPre2) gradeByIdx[item.idx] = 'pre2';
    else if (rank < cut2) gradeByIdx[item.idx] = '2';
    else gradeByIdx[item.idx] = '1';
  });

  const updatedList = rawList.map((q, idx) => {
    const grade = gradeByIdx[idx];
    const examTags = [];
    if (isCivilServiceRelevant(q)) examTags.push('civil_service');
    if (isTeacherExamRelevant(q, grade)) examTags.push('teacher_exam');

    const out = {
      ...q,
      grade,
      examTags,
    };
    allEnriched.push(out);
    return out;
  });

  fs.writeFileSync(filePath, JSON.stringify(updatedList, null, 2) + '\n', 'utf8');
}

// Print exact summary for verification & fallback constants in studyCourses.ts
const courseChecks = {
  grade3: (q) => q.grade === '3',
  gradePre2: (q) => q.grade === '3' || q.grade === 'pre2',
  grade2: (q) => q.grade === '3' || q.grade === 'pre2' || q.grade === '2',
  grade1: () => true,
  civil_service: (q) => Array.isArray(q.examTags) && q.examTags.includes('civil_service'),
  teacher_exam: (q) => Array.isArray(q.examTags) && q.examTags.includes('teacher_exam'),
};

console.log(`Total classified quizzes: ${allEnriched.length}`);
for (const [courseId, pred] of Object.entries(courseChecks)) {
  const matched = allEnriched.filter(pred);
  const byCat = {};
  for (const meta of CATEGORY_FILES) {
    byCat[meta.category] = matched.filter((q) => q.category === meta.category).length;
  }
  console.log(courseId, 'total:', matched.length, 'byCat:', JSON.stringify(byCat));
}
const exactByGrade = { '3': 0, pre2: 0, '2': 0, '1': 0 };
for (const q of allEnriched) exactByGrade[q.grade]++;
console.log('Exact single-grade distribution:', JSON.stringify(exactByGrade));
