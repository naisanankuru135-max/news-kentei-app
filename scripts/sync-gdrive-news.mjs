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

function sleepMs(ms) {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function execGdrive(args, options = {}) {
  const isWin = process.platform === 'win32';
  const safeArgs = isWin
    ? args.map((a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a))
    : args;
  return execFileSync('gdrive', safeArgs, {
    ...options,
    shell: isWin,
  });
}

function runGdriveJson(args) {
  let stdout = '';
  try {
    stdout = execGdrive([...args, '--json'], { encoding: 'utf8' });
  } catch (err) {
    const msg = err?.stderr || err?.message || String(err);
    throw new Error(
      `Google Drive command failed (if rate-limited, retry in ~1 min or pass --file/--dir):\ngdrive ${args.join(' ')}\n${msg}`
    );
  }
  try {
    const parsed = JSON.parse(stdout || 'null');
    return parsed;
  } catch (err) {
    throw new Error(`Failed to parse gdrive --json output for "${args.join(' ')}": ${err?.message || err}`);
  }
}

function normalizeExt(rawExt) {
  const lower = rawExt.toLowerCase();
  return lower === 'jpeg' ? 'jpg' : lower;
}

function attachAndSaveImages(issue, imageCandidates, outDir, { force, acquireFile }) {
  const imageDir = path.join(outDir, 'news', 'images', issue.date);
  const validCandidates = imageCandidates.filter((c) => /\.(jpg|jpeg|png|webp)$/i.test(c.name));
  if (validCandidates.length === 0) return { hasHeader: false, itemCount: 0 };

  fs.mkdirSync(imageDir, { recursive: true });

  let hasHeader = false;
  let itemCount = 0;
  const flatItems = issue.summarySections.flatMap((sec) => sec.items);

  for (const candidate of validCandidates) {
    const headerMatch = candidate.name.match(/^00(?:[_-]header)?(?:[_-](.+))?\.(jpg|jpeg|png|webp)$/i);
    if (headerMatch) {
      const ext = normalizeExt(headerMatch[2]);
      const destFile = `00-header.${ext}`;
      const destPath = path.join(imageDir, destFile);
      if (force || !fs.existsSync(destPath) || fs.statSync(destPath).size === 0) {
        acquireFile(candidate, destPath);
      }
      issue.headerImage = `news/images/${issue.date}/${destFile}`;
      issue.headerImageAlt = headerMatch[1]
        ? `${issue.date} 見出し画像：${headerMatch[1].replace(/[_-]+/g, ' ')}`
        : issue.featureTitle || issue.title;
      hasHeader = true;
      continue;
    }

    const itemMatch = candidate.name.match(/^(\d{2})[_-](.+)\.(jpg|jpeg|png|webp)$/i);
    if (itemMatch) {
      const num = Number(itemMatch[1]);
      if (num < 1) continue;
      const target = flatItems[num - 1];
      if (!target) continue;

      const ext = normalizeExt(itemMatch[3]);
      const padded = String(num).padStart(2, '0');
      const destFile = `${padded}.${ext}`;
      const destPath = path.join(imageDir, destFile);
      if (force || !fs.existsSync(destPath) || fs.statSync(destPath).size === 0) {
        acquireFile(candidate, destPath);
      }
      target.image = `news/images/${issue.date}/${destFile}`;
      target.imageAlt = `${itemMatch[2].replace(/[_-]+/g, ' ')} 図解`;
      itemCount += 1;
    }
  }

  return { hasHeader, itemCount };
}

function collectLocalImageCandidates(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(jpg|jpeg|png|webp)$/i.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      localPath: path.join(dirPath, entry.name),
    }));
}

function copyLocalFile(candidate, destPath) {
  fs.copyFileSync(candidate.localPath, destPath);
}

function downloadDriveFile(candidate, destPath) {
  execGdrive(['readonly', 'download', candidate.id, '-o', destPath], {
    stdio: 'pipe',
  });
  sleepMs(250);
}

function syncDriveFolderEntries(entries, outDir, force, tmpDir) {
  const mdFiles = entries.filter((item) => /^\d{4}-\d{2}-\d{2}-news\.md$/i.test(item?.name || ''));
  if (mdFiles.length === 0) return [];

  const imageCandidates = entries.filter((item) => /\.(jpg|jpeg|png|webp)$/i.test(item?.name || ''));
  const parsedIssues = [];

  for (const file of mdFiles) {
    const mdDest = path.join(tmpDir, file.name);
    downloadDriveFile(file, mdDest);
    const md = fs.readFileSync(mdDest, 'utf8');
    const issue = parseNewsMarkdown(md, file.name);
    const imgStats = attachAndSaveImages(issue, imageCandidates, outDir, {
      force,
      acquireFile: downloadDriveFile,
    });
    parsedIssues.push({ issue, imgStats });
  }
  return parsedIssues;
}

function fetchFromGdrive({ folderId, outDir, force }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gdrive-news-'));
  try {
    if (folderId) {
      const folderEntries = runGdriveJson(['readonly', 'ls', folderId]);
      if (!Array.isArray(folderEntries) || folderEntries.length === 0) {
        console.log(`No files found in Google Drive folder ${folderId}.`);
        return [];
      }
      return syncDriveFolderEntries(folderEntries, outDir, force, tmpDir);
    }

    const searchResults = runGdriveJson(['readonly', 'search', '--name-contains', '-news.md']);
    const matches = Array.isArray(searchResults)
      ? searchResults.filter((item) => /^\d{4}-\d{2}-\d{2}-news\.md$/i.test(item?.name || ''))
      : [];
    if (matches.length === 0) {
      console.log('No YYYY-MM-DD-news.md files found on Google Drive.');
      return [];
    }

    const parsedIssues = [];
    const folderCache = new Map();

    for (const file of matches) {
      const mdDest = path.join(tmpDir, file.name);
      downloadDriveFile(file, mdDest);
      const md = fs.readFileSync(mdDest, 'utf8');
      const issue = parseNewsMarkdown(md, file.name);

      let siblingEntries = [];
      let parentId = Array.isArray(file.parents) && file.parents[0] ? file.parents[0] : '';
      if (!parentId) {
        const info = runGdriveJson(['readonly', 'info', file.id]);
        parentId = Array.isArray(info?.parents) && info.parents[0] ? info.parents[0] : '';
      }
      if (parentId) {
        if (!folderCache.has(parentId)) {
          const listed = runGdriveJson(['readonly', 'ls', parentId]);
          folderCache.set(parentId, Array.isArray(listed) ? listed : []);
          sleepMs(250);
        }
        siblingEntries = folderCache.get(parentId) || [];
      }

      const imageCandidates = siblingEntries.filter((item) => /\.(jpg|jpeg|png|webp)$/i.test(item?.name || ''));
      const imgStats = attachAndSaveImages(issue, imageCandidates, outDir, {
        force,
        acquireFile: downloadDriveFile,
      });
      parsedIssues.push({ issue, imgStats });
    }
    return parsedIssues;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const outDir = args['out-dir'] ? path.resolve(args['out-dir']) : DEFAULT_OUT_DIR;
  const force = args.force === 'true';

  const syncedResults = [];
  if (args.file) {
    const filePath = path.resolve(args.file);
    const md = fs.readFileSync(filePath, 'utf8');
    const issue = parseNewsMarkdown(md, path.basename(filePath));
    const candidates = collectLocalImageCandidates(path.dirname(filePath));
    const imgStats = attachAndSaveImages(issue, candidates, outDir, {
      force,
      acquireFile: copyLocalFile,
    });
    syncedResults.push({ issue, imgStats });
  } else if (args.dir) {
    const dirPath = path.resolve(args.dir);
    const targetDirs = [dirPath];
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        targetDirs.push(path.join(dirPath, entry.name));
      }
    }
    for (const subDir of targetDirs) {
      const candidates = collectLocalImageCandidates(subDir);
      for (const entry of fs.readdirSync(subDir, { withFileTypes: true })) {
        if (entry.isFile() && /^\d{4}-\d{2}-\d{2}-news\.md$/i.test(entry.name)) {
          const md = fs.readFileSync(path.join(subDir, entry.name), 'utf8');
          const issue = parseNewsMarkdown(md, entry.name);
          const imgStats = attachAndSaveImages(issue, candidates, outDir, {
            force,
            acquireFile: copyLocalFile,
          });
          syncedResults.push({ issue, imgStats });
        }
      }
    }
  } else {
    syncedResults.push(...fetchFromGdrive({ folderId: args['folder-id'], outDir, force }));
  }

  if (syncedResults.length === 0) {
    console.log('No issues parsed.');
    return;
  }

  const issues = syncedResults.map((r) => r.issue);
  const index = writeIssuesToOutDir(issues, outDir);
  console.log(`Synced ${issues.length} issue(s) -> total archive issues: ${index.length}`);
  for (const { issue: iss, imgStats } of syncedResults) {
    console.log(
      `  - ${iss.date}: ${iss.newsItemCount} summary items (${iss.categories.join('/')}), ${iss.featureSections.length} feature sections, ${iss.questionCount} questions, headerImage: ${imgStats.hasHeader ? 'yes' : 'no'}, itemImages: ${imgStats.itemCount}`
    );
  }
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  main();
}
