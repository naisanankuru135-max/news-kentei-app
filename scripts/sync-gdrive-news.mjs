import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_OUT_DIR = path.join(ROOT_DIR, 'public', 'data');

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

function splitSource(paragraph) {
  const trimmed = paragraph.trim();
  const m = trimmed.match(/^(.*?)\s*［出典[：:]\s*([^］]+)］\s*$/);
  if (m) {
    return { text: m[1].trim(), source: m[2].trim() };
  }
  return { text: trimmed };
}

function splitParagraphBlocks(lines) {
  const blocks = [];
  let buf = [];
  for (const line of lines) {
    if (line.trim() === '') {
      if (buf.length > 0) {
        blocks.push(buf.join('\n').trim());
        buf = [];
      }
    } else {
      buf.push(line.trim());
    }
  }
  if (buf.length > 0) blocks.push(buf.join('\n').trim());
  return blocks;
}

function parseH3Sections(lines) {
  const sections = [];
  let currentHeading = null;
  let currentLines = [];
  for (const line of lines) {
    const m = line.match(/^###\s+(.+)$/);
    if (m) {
      if (currentHeading !== null) {
        sections.push({ heading: currentHeading, lines: currentLines });
      }
      currentHeading = m[1].trim();
      currentLines = [];
    } else if (currentHeading !== null) {
      currentLines.push(line);
    }
  }
  if (currentHeading !== null) {
    sections.push({ heading: currentHeading, lines: currentLines });
  }
  return sections;
}

function parsePracticeQuestions(qLines, aLines) {
  const qBlocks = splitParagraphBlocks(qLines);
  const questions = [];

  for (const block of qBlocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const headerMatch = lines[0].match(/^\*\*問(\d+)[．.]\s*([\s\S]+?)\*\*$/);
    if (headerMatch) {
      const qNum = Number(headerMatch[1]);
      const qText = headerMatch[2].trim();
      const options = [];
      for (const line of lines.slice(1)) {
        const optMatch = line.match(/^([アイウエ])[．.]\s*(.+)$/);
        if (optMatch) {
          options.push({ key: optMatch[1], text: optMatch[2].trim() });
        }
      }
      questions.push({
        number: qNum,
        question: qText,
        options,
        answer: '',
        explanation: '',
      });
    } else {
      // If question header and options are separated by blank lines
      const optStart = lines.every((l) => /^[アイウエ][．.]/.test(l));
      if (optStart && questions.length > 0) {
        const last = questions[questions.length - 1];
        for (const line of lines) {
          const optMatch = line.match(/^([アイウエ])[．.]\s*(.+)$/);
          if (optMatch) {
            last.options.push({ key: optMatch[1], text: optMatch[2].trim() });
          }
        }
      }
    }
  }

  const aBlocks = splitParagraphBlocks(aLines);
  let activeNum = null;
  for (const block of aBlocks) {
    const ansMatch = block.match(/^\*\*問(\d+)の答え[：:]\s*([アイウエ])\*\*$/);
    if (ansMatch) {
      activeNum = Number(ansMatch[1]);
      const target = questions.find((q) => q.number === activeNum);
      if (target) target.answer = ansMatch[2];
    } else if (activeNum !== null) {
      const target = questions.find((q) => q.number === activeNum);
      if (target) {
        target.explanation = target.explanation
          ? `${target.explanation}\n\n${block}`
          : block;
      }
    }
  }

  return questions;
}

export function parseNewsMarkdown(markdown, filename = '') {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');

  let title = '';
  for (const line of lines) {
    const m = line.match(/^#\s+(.+)$/);
    if (m) {
      title = m[1].trim();
      break;
    }
  }

  let date = '';
  const fileDateMatch = filename.match(/(\d{4}-\d{2}-\d{2})/);
  if (fileDateMatch) {
    date = fileDateMatch[1];
  } else {
    const titleDateMatch = title.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
    if (titleDateMatch) {
      date = `${titleDateMatch[1]}-${titleDateMatch[2].padStart(2, '0')}-${titleDateMatch[3].padStart(2, '0')}`;
    }
  }
  if (!date) {
    throw new Error(`Could not determine YYYY-MM-DD date from "${filename}" or title "${title}"`);
  }

  const weekdayMatch = title.match(/（\d{4}年\d{1,2}月\d{1,2}日[・\s]*([月火水木金土日])曜?）/);
  const weekday = weekdayMatch ? weekdayMatch[1] : undefined;

  // Split by ## headings
  const h2Sections = [];
  let curH2 = null;
  let curLines = [];
  for (const line of lines) {
    const m = line.match(/^##\s+(.+)$/);
    if (m) {
      if (curH2 !== null) h2Sections.push({ heading: curH2, lines: curLines });
      curH2 = m[1].trim();
      curLines = [];
    } else if (curH2 !== null) {
      curLines.push(line);
    }
  }
  if (curH2 !== null) h2Sections.push({ heading: curH2, lines: curLines });

  const summarySections = [];
  let featureTitle = '';
  const featureSections = [];
  let practiceQuestions = [];

  for (const sec of h2Sections) {
    if (sec.heading.includes('今日のニュースまとめ')) {
      const subs = parseH3Sections(sec.lines);
      for (const sub of subs) {
        const blocks = splitParagraphBlocks(sub.lines);
        summarySections.push({
          category: sub.heading,
          items: blocks.map(splitSource),
        });
      }
    } else if (sec.heading.startsWith('今日の重要事項')) {
      const fMatch = sec.heading.match(/^今日の重要事項[：:]\s*(.+)$/);
      featureTitle = fMatch ? fMatch[1].trim() : sec.heading;
      const subs = parseH3Sections(sec.lines);
      let qLines = [];
      let aLines = [];
      for (const sub of subs) {
        if (sub.heading === '予想問題') {
          qLines = sub.lines;
        } else if (sub.heading === '予想問題の答えと解説') {
          aLines = sub.lines;
        } else {
          const blocks = splitParagraphBlocks(sub.lines);
          featureSections.push({
            heading: sub.heading,
            paragraphs: blocks.map(splitSource),
          });
        }
      }
      if (qLines.length > 0) {
        practiceQuestions = parsePracticeQuestions(qLines, aLines);
      }
    }
  }

  const categories = summarySections.map((s) => s.category);
  const newsItemCount = summarySections.reduce((sum, s) => sum + s.items.length, 0);
  const firstSummary = summarySections[0]?.items[0]?.text || featureSections[0]?.paragraphs[0]?.text || '';
  const cleanExcerpt = firstSummary.replace(/\*\*/g, '').slice(0, 110);

  return {
    date,
    weekday,
    title: title || `ニュース検定対策・今日のニュース（${date}）`,
    featureTitle,
    categories,
    newsItemCount,
    questionCount: practiceQuestions.length,
    excerpt: cleanExcerpt,
    summarySections,
    featureSections,
    practiceQuestions,
    rawMarkdown: normalized,
    updatedAt: new Date().toISOString(),
  };
}

function writeIssuesToOutDir(parsedIssues, outDir) {
  const indexPath = path.join(outDir, 'daily_news_index.json');
  const newsDir = path.join(outDir, 'news');
  fs.mkdirSync(newsDir, { recursive: true });

  let existingIndex = [];
  if (fs.existsSync(indexPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      if (Array.isArray(parsed)) existingIndex = parsed;
    } catch {
      existingIndex = [];
    }
  }

  const indexMap = new Map(existingIndex.map((item) => [item.date, item]));
  for (const issue of parsedIssues) {
    const issuePath = path.join(newsDir, `${issue.date}.json`);
    fs.writeFileSync(issuePath, `${JSON.stringify(issue, null, 2)}\n`, 'utf8');

    const { summarySections: _s, featureSections: _f, practiceQuestions: _p, rawMarkdown: _r, updatedAt: _u, ...indexEntry } = issue;
    indexMap.set(issue.date, indexEntry);
  }

  const sortedIndex = Array.from(indexMap.values()).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  fs.writeFileSync(indexPath, `${JSON.stringify(sortedIndex, null, 2)}\n`, 'utf8');
  return sortedIndex;
}

function fetchFromGdrive() {
  let searchOutput = '';
  try {
    searchOutput = execFileSync(
      'gdrive',
      ['readonly', 'search', '--name-contains', '-news.md'],
      { encoding: 'utf8' }
    );
  } catch (err) {
    const msg = err?.stderr || err?.message || String(err);
    throw new Error(
      `Google Drive search failed (if rate-limited, retry in ~1 min or pass --file <local.md>):\n${msg}`
    );
  }

  const matches = [];
  for (const line of searchOutput.split(/\r?\n/)) {
    const m = line.trim().match(/^([a-zA-Z0-9_-]{15,})\s+(\d{4}-\d{2}-\d{2}-news\.md)\b/);
    if (m) matches.push({ id: m[1], name: m[2] });
  }
  if (matches.length === 0) {
    console.log('No YYYY-MM-DD-news.md files found on Google Drive.');
    return [];
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gdrive-news-'));
  const parsed = [];
  try {
    for (const file of matches) {
      const dest = path.join(tmpDir, file.name);
      execFileSync('gdrive', ['readonly', 'download', file.id, '-o', dest], {
        stdio: 'pipe',
      });
      const md = fs.readFileSync(dest, 'utf8');
      parsed.push(parseNewsMarkdown(md, file.name));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return parsed;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = args['out-dir'] ? path.resolve(args['out-dir']) : DEFAULT_OUT_DIR;

  const issues = [];
  if (args.file) {
    const filePath = path.resolve(args.file);
    const md = fs.readFileSync(filePath, 'utf8');
    issues.push(parseNewsMarkdown(md, path.basename(filePath)));
  } else if (args.dir) {
    const dirPath = path.resolve(args.dir);
    for (const entry of fs.readdirSync(dirPath)) {
      if (/^\d{4}-\d{2}-\d{2}-news\.md$/i.test(entry)) {
        const md = fs.readFileSync(path.join(dirPath, entry), 'utf8');
        issues.push(parseNewsMarkdown(md, entry));
      }
    }
  } else {
    issues.push(...fetchFromGdrive());
  }

  if (issues.length === 0) {
    console.log('No issues parsed.');
    return;
  }

  const index = writeIssuesToOutDir(issues, outDir);
  console.log(`Synced ${issues.length} issue(s) -> total archive issues: ${index.length}`);
  for (const iss of issues) {
    console.log(
      `  - ${iss.date}: ${iss.newsItemCount} summary items (${iss.categories.join('/')}), ${iss.featureSections.length} feature sections, ${iss.questionCount} questions`
    );
  }
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  main();
}
