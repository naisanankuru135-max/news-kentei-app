import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_DATA_PATH = path.join(ROOT_DIR, 'public', 'data', 'daily_news.json');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = 'true';
    }
  }
  return args;
}

function getTodayJst() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function splitList(raw) {
  if (!raw) return undefined;
  const arr = raw
    .split(/[,\n|]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return arr.length > 0 ? arr : undefined;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const dataPath = args['data-file'] ? path.resolve(args['data-file']) : DEFAULT_DATA_PATH;

  let entry;
  if (args['json-file']) {
    entry = JSON.parse(fs.readFileSync(path.resolve(args['json-file']), 'utf8'));
  } else {
    const date = (args.date || '').trim() || getTodayJst();
    const title = (args.title || '').trim();
    if (!title) {
      throw new Error('Usage: node scripts/add-daily-news.mjs --title "..." [--date YYYY-MM-DD] [--category 政治] [--summary "..."] [--body "..."] [--points "p1|p2"]');
    }
    const body = args['body-file']
      ? fs.readFileSync(path.resolve(args['body-file']), 'utf8').trim()
      : (args.body || '').trim();
    const keyPoints = splitList(args.points);
    const keywords = splitList(args.keywords);

    entry = {
      id: (args.id || `muse-${date}`).trim(),
      date,
      title,
      category: (args.category || '政治').trim(),
      ...(args.summary?.trim() ? { summary: args.summary.trim() } : {}),
      ...(body ? { bodyMarkdown: body } : {}),
      ...(keyPoints ? { keyPoints } : {}),
      ...(keywords ? { keywords } : {}),
      ...(args['source-url']?.trim() ? { sourceUrl: args['source-url'].trim() } : {}),
      sourceLabel: (args['source-label'] || '日刊時事').trim(),
      publishedAt: new Date().toISOString(),
    };
  }

  let existing = [];
  if (fs.existsSync(dataPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }

  const list = existing.filter((item) => item.id !== entry.id);
  list.push(entry);
  list.sort(
    (a, b) =>
      (b.date || '').localeCompare(a.date || '') ||
      (b.publishedAt || '').localeCompare(a.publishedAt || '')
  );

  fs.mkdirSync(path.dirname(dataPath), { recursive: true });
  fs.writeFileSync(dataPath, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
  console.log(`Added/updated entry "${entry.id}" (${entry.date}) -> total=${list.length}`);
}

main();
