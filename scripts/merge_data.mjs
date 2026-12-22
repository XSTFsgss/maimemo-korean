import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/Users/XSTF/.gemini/antigravity/scratch/maimemo-korean';
const batchDir = path.join(root, 'scripts/batches');

function normKey(k) {
  return String(k || '')
    .normalize('NFC')
    .replace(/\(.*?\)/g, '')
    .replace(/[?？!！.。,，\s]/g, '')
    .trim();
}

// 1. Parse existing 580 words from src/data/vocab.ts
const vocabTs = fs.readFileSync(path.join(root, 'src/data/vocab.ts'), 'utf8');
const existingKeys = new Set();
const existingNormKeys = new Set();

// Extract RAW_D entries
const rawDMatch = vocabTs.match(/const RAW_D:[\s\S]*?=\s*(\[[\s\S]*?\n\]);/);
if (!rawDMatch) throw new Error('Failed to parse RAW_D');
const rawD = new Function(`return ${rawDMatch[1]}`)();
for (const [, k] of rawD) {
  existingKeys.add(k.trim());
  existingNormKeys.add(normKey(k));
}

// Extract RAW_X entries
const rawXMatch = vocabTs.match(/const RAW_X:[\s\S]*?=\s*(\{[\s\S]*?\n\});/);
if (!rawXMatch) throw new Error('Failed to parse RAW_X');
const rawX = new Function(`return ${rawXMatch[1]}`)();
for (const cat of Object.keys(rawX)) {
  for (const pair of rawX[cat].split('|')) {
    const idx = pair.indexOf(':');
    if (idx <= 0) continue;
    const k = pair.slice(0, idx).trim();
    existingKeys.add(k);
    existingNormKeys.add(normKey(k));
  }
}

console.log(`Existing base vocabulary unique words: ${existingKeys.size}`);

// 2. Load all TOPIK 4 batch files
const batchFiles = fs
  .readdirSync(batchDir)
  .filter((f) => /^batch_.*\.json$/.test(f))
  .sort();

console.log(`Found ${batchFiles.length} TOPIK 4 batch files:`, batchFiles);

const seenNew = new Set();
const seenNewNorm = new Set();
const byCategory = new Map();

let rawTotal = 0;
let dupAgainstBase = 0;
let dupInternal = 0;
let invalidCount = 0;

for (const file of batchFiles) {
  const fullPath = path.join(batchDir, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    console.error(`JSON parse error in ${file}:`, err.message);
    process.exitCode = 1;
    continue;
  }

  const cat = data.category || 'TOPIK4·核心词汇';
  const items = Array.isArray(data.items) ? data.items : [];
  if (!byCategory.has(cat)) byCategory.set(cat, []);

  for (const row of items) {
    rawTotal += 1;
    if (!Array.isArray(row) || row.length < 2) {
      invalidCount += 1;
      continue;
    }
    const korean = String(row[0] || '').normalize('NFC').trim();
    const meaning = String(row[1] || '').trim();
    const hanja = String(row[2] || '').trim();

    if (!korean || !meaning || !/[가-힣]/.test(korean)) {
      invalidCount += 1;
      continue;
    }

    const nk = normKey(korean);
    if (existingKeys.has(korean) || existingNormKeys.has(nk)) {
      dupAgainstBase += 1;
      continue;
    }
    if (seenNew.has(korean) || seenNewNorm.has(nk)) {
      dupInternal += 1;
      continue;
    }

    seenNew.add(korean);
    seenNewNorm.add(nk);
    byCategory.get(cat).push({ category: cat, korean, meaning, hanja: hanja || null });
  }
}

const totalUnique = seenNew.size;
console.log('--- TOPIK 4 DEDUP SUMMARY ---');
console.log(`Raw candidates:        ${rawTotal}`);
console.log(`Invalid skipped:       ${invalidCount}`);
console.log(`Dup vs existing 580:   ${dupAgainstBase}`);
console.log(`Dup across batches:    ${dupInternal}`);
console.log(`TOTAL UNIQUE TOPIK 4:  ${totalUnique}`);

for (const [cat, list] of byCategory.entries()) {
  console.log(`  ${cat}: ${list.length}`);
}

const TARGET = 3000;
if (totalUnique < TARGET) {
  console.log(`SHORTFALL: Need ${TARGET - totalUnique} more unique TOPIK 4 words!`);
  // Save current existing + new korean list so replacement batch can avoid them
  fs.writeFileSync(
    path.join(batchDir, '_used_words.json'),
    JSON.stringify([...existingKeys, ...seenNew], null, 0),
    'utf8'
  );
} else {
  // Select EXACTLY 3,000 words, evenly taking round-robin across categories so every category is rich and balanced
  const queues = [...byCategory.entries()].map(([cat, list]) => ({ cat, list: [...list], idx: 0 }));
  const selectedByCat = new Map(queues.map((q) => [q.cat, []]));
  let picked = 0;

  while (picked < TARGET) {
    let progressed = false;
    for (const q of queues) {
      if (picked >= TARGET) break;
      if (q.idx < q.list.length) {
        selectedByCat.get(q.cat).push(q.list[q.idx++]);
        picked += 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  console.log(`\nSelected EXACTLY ${picked} unique TOPIK 4 words!`);
  const compactObj = {};
  for (const [cat, list] of selectedByCat.entries()) {
    if (!list.length) continue;
    // Escape any stray | or ~ characters cleanly
    const encoded = list
      .map((w) => {
        const k = w.korean.replace(/[|~]/g, '');
        const m = w.meaning.replace(/[|~]/g, '，');
        const h = (w.hanja || '').replace(/[|~]/g, '');
        return h ? `${k}~${m}~${h}` : `${k}~${m}`;
      })
      .join('|');
    compactObj[cat] = encoded;
    console.log(`  [Final] ${cat}: ${list.length}`);
  }

  const tsOut = `// Auto-generated & strictly deduplicated TOPIK 4 core vocabulary (EXACTLY ${picked} unique words, 0 overlap with base 580 words)
import type { VocabItem } from './vocab';

export const TOPIK4_CATEGORIES: string[] = ${JSON.stringify(Object.keys(compactObj), null, 2)};

const RAW_TOPIK4: Record<string, string> = ${JSON.stringify(compactObj, null, 2)};

export function buildTopik4Vocab(startId: number): VocabItem[] {
  const result: VocabItem[] = [];
  let id = startId;
  for (const cat of Object.keys(RAW_TOPIK4)) {
    const raw = RAW_TOPIK4[cat];
    if (!raw) continue;
    for (const entry of raw.split('|')) {
      const parts = entry.split('~');
      const korean = parts[0];
      const meaning = parts[1];
      const hanja = parts[2] || null;
      if (!korean || !meaning) continue;
      result.push({
        id: id++,
        category: cat,
        korean,
        meaning,
        hanja,
        fullMeaning: hanja ? \`\${hanja} · \${meaning}\` : meaning,
        level: 'TOPIK4',
      });
    }
  }
  return result;
}
`;

  fs.writeFileSync(path.join(root, 'src/data/topik4Vocab.ts'), tsOut, 'utf8');
  console.log('Wrote src/data/topik4Vocab.ts successfully!');
}

// 3. Merge Grammar Parts if both exist
const g1Path = path.join(batchDir, 'grammar_part1.json');
const g2Path = path.join(batchDir, 'grammar_part2.json');
if (fs.existsSync(g1Path) && fs.existsSync(g2Path)) {
  const g1 = JSON.parse(fs.readFileSync(g1Path, 'utf8'));
  const g2 = JSON.parse(fs.readFileSync(g2Path, 'utf8'));
  const allModules = [...(g1.modules || []), ...(g2.modules || [])].sort(
    (a, b) => a.order - b.order
  );
  let lessonCount = 0;
  for (const m of allModules) {
    lessonCount += (m.lessons || []).length;
  }

  const grammarTs = `export type GrammarLevel = '入门' | 'TOPIK 1-2' | 'TOPIK 3' | 'TOPIK 4';

export interface GrammarExample {
  kr: string;
  cn: string;
  highlight: string;
}

export interface GrammarQuiz {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface GrammarLesson {
  id: string;
  pattern: string;
  title: string;
  level: GrammarLevel;
  connection: string;
  explanation: string;
  compare: string;
  examples: GrammarExample[];
  quiz: GrammarQuiz;
}

export interface GrammarModule {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  level: GrammarLevel;
  lessons: GrammarLesson[];
}

export const GRAMMAR_MODULES: GrammarModule[] = ${JSON.stringify(allModules, null, 2)};

export const ALL_GRAMMAR_LESSONS: Array<GrammarLesson & { moduleId: string; moduleTitle: string }> =
  GRAMMAR_MODULES.flatMap((m) =>
    m.lessons.map((l) => ({
      ...l,
      moduleId: m.id,
      moduleTitle: m.title,
    }))
  );
`;

  fs.writeFileSync(path.join(root, 'src/data/grammar.ts'), grammarTs, 'utf8');
  console.log(`Wrote src/data/grammar.ts with ${allModules.length} modules and ${lessonCount} lessons!`);
} else {
  console.log('Grammar parts not yet both present.');
}
