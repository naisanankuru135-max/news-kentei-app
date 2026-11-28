import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT_DIR, 'public', 'data', 'daily_news.json');

const RSS_URL = process.env.NOTE_RSS_URL || 'https://note.com/news_literacy/rss';
const RSS_ENABLED = process.env.NOTE_RSS_ENABLED !== 'false';

const CATEGORY_KEYWORDS = [
  {
    category: '国際',
    words: [
      '台湾', '中国', '米国', 'アメリカ', 'ロシア', 'ウクライナ', '欧州', 'EU', 'NATO', '国連',
      '安保理', '外交', '首脳', '関税', '条約', 'G7', 'G20', 'ASEAN', '韓国', '北朝鮮',
      '中東', 'イスラエル', 'ガザ', 'ミサイル', '防衛', '安全保障', '領海', '輸入', '輸出',
    ],
  },
  {
    category: '経済',
    words: [
      '日銀', '金利', '物価', 'インフレ', '円安', '円高', '為替', 'GDP', '株価', '賃上げ',
      '春闘', '予算', '税制', '減税', '増税', '国債', '財政', 'NISA', '半導体', '最低賃金',
      '企業', '決算', '貿易', '金融', '景気', '投資', 'インボイス', '年収の壁',
    ],
  },
  {
    category: '暮らし',
    words: [
      '年金', '医療', '介護', '子育て', '少子化', '教育', '大学', '奨学金', '文科', '学校',
      '労働', '働き方', '育児', '休業', '消費者', '物価高', '補助金', '支援金', '保険', '住宅',
      'マイナンバー', '食料', '災害', '避難',
    ],
  },
  {
    category: '社会環境',
    words: [
      '気候', '温暖化', '脱炭素', '再エネ', '原発', '原子力', '非核', '電力', '環境', 'プラスチック',
      'SDGs', 'ジェンダー', '多様性', 'AI', '生成AI', 'SNS', '個人情報', 'サイバー', '司法',
      '裁判', '弾劾', '最高裁', '警察', '犯罪', '人権',
    ],
  },
  {
    category: '政治',
    words: [
      '国会', '衆院', '参院', '衆議院', '参議院', '選挙', '投票', '定数', '比例', '小選挙区',
      '自民', '立憲', '維新', '公明', '国民民主', '共産', '内閣', '首相', '総理', '大臣',
      '問責', '不信任', '法案', '審議', '憲法', '政党', '政治資金', '自治体', '知事', '市長',
    ],
  },
];

function inferCategory(text) {
  const low = text.toLowerCase();
  let best = '政治';
  let bestScore = 0;
  for (const group of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const w of group.words) {
      if (low.includes(w.toLowerCase())) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      best = group.category;
    }
  }
  return best;
}

function decodeXml(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block, tagName) {
  const escaped = tagName.replace(':', '\\:');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const m = block.match(re);
  return m ? decodeXml(m[1]) : '';
}

function extractThumbnail(block) {
  const mediaAttr = block.match(/<media:thumbnail[^>]*\burl=["']([^"']+)["'][^>]*\/?>/i);
  if (mediaAttr) return decodeXml(mediaAttr[1]);
  const mediaText = extractTag(block, 'media:thumbnail');
  if (mediaText) return mediaText;
  const thumbText = extractTag(block, 'thumbnail');
  return thumbText || '';
}

function toJstDateString(pubDateStr) {
  const dt = new Date(pubDateStr);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(dt);
}

function extractNewsDate(title, pubDateStr) {
  const m = title.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return toJstDateString(pubDateStr);
}

function cleanDescription(rawHtml) {
  const plain = rawHtml
    .replace(/<[^>]+>/g, ' ')
    .replace(/続きをみる/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(政治|経済|国際|暮らし|社会環境|社会|時事)\s+/, '')
    .trim();
  const bareWords = new Set(['政治', '経済', '国際', '暮らし', '社会環境', '社会', '時事']);
  if (!plain || bareWords.has(plain) || plain.length < 12) return '';
  return plain;
}

function makeNoteId(link, date) {
  const m = link.match(/\/n\/([0-9a-zA-Z_-]+)/);
  if (m) return `note-${m[1]}`;
  return `note-${date}`;
}

async function main() {
  if (!RSS_ENABLED) {
    console.log('NOTE_RSS_ENABLED=false — skipping note RSS sync.');
    return;
  }

  console.log(`Fetching RSS: ${RSS_URL}`);
  const res = await fetch(RSS_URL, {
    headers: { 'User-Agent': 'news-kentei-app/1.0 (+https://github.com/naisanankuru135-max/news-kentei-app)' },
  });
  if (!res.ok) {
    throw new Error(`RSS fetch failed with status ${res.status}`);
  }
  const xml = await res.text();
  const itemBlocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);

  let existing = [];
  if (fs.existsSync(DATA_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }

  const byKey = new Map();
  for (const item of existing) {
    const key = item.sourceUrl || item.id;
    byKey.set(key, item);
  }

  let addedCount = 0;
  let updatedCount = 0;

  for (const block of itemBlocks) {
    const title = extractTag(block, 'title');
    const link = extractTag(block, 'link') || extractTag(block, 'guid');
    const pubDate = extractTag(block, 'pubDate');
    const desc = extractTag(block, 'description');
    const thumbnail = extractThumbnail(block);
    if (!title || !link) continue;

    const date = extractNewsDate(title, pubDate);
    const publishedAt = Number.isNaN(new Date(pubDate).getTime())
      ? new Date().toISOString()
      : new Date(pubDate).toISOString();
    const summary = cleanDescription(desc);
    const category = inferCategory(`${title} ${summary}`);
    const id = makeNoteId(link, date);

    const prev = byKey.get(link) || byKey.get(id);
    if (!prev) {
      byKey.set(link, {
        id,
        date,
        title,
        category,
        ...(summary ? { summary } : {}),
        sourceUrl: link,
        sourceLabel: 'note',
        ...(thumbnail ? { thumbnail } : {}),
        publishedAt,
      });
      addedCount++;
    } else {
      // 既存の bodyMarkdown / keyPoints / keywords / より長い summary は必ず保持する
      const mergedSummary =
        prev.summary && prev.summary.length >= summary.length ? prev.summary : summary;
      const updated = {
        ...prev,
        id: prev.id || id,
        date,
        title,
        category: prev.category || category,
        ...(mergedSummary ? { summary: mergedSummary } : {}),
        sourceUrl: prev.sourceUrl || link,
        sourceLabel: prev.sourceLabel || 'note',
        ...(thumbnail || prev.thumbnail ? { thumbnail: prev.thumbnail || thumbnail } : {}),
        publishedAt,
      };
      byKey.set(prev.sourceUrl || prev.id, updated);
      updatedCount++;
    }
  }

  const mergedList = Array.from(byKey.values()).sort(
    (a, b) =>
      (b.date || '').localeCompare(a.date || '') ||
      (b.publishedAt || '').localeCompare(a.publishedAt || '')
  );

  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, `${JSON.stringify(mergedList, null, 2)}\n`, 'utf8');
  console.log(
    `Synced ${itemBlocks.length} RSS items -> total=${mergedList.length} (added=${addedCount}, merged=${updatedCount})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
