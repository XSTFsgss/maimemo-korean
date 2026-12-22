/**
 * Bilibili BV Liveness Patrol Script
 * Verifies every BiliVideo BV in src/data/videos.ts against Bilibili's official view API
 * and reports alive vs dead/unavailable/takedown BVs.
 *
 * Usage: node scripts/check_videos.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const videosPath = path.resolve(__dirname, '../src/data/videos.ts');
const src = fs.readFileSync(videosPath, 'utf8');

const entries = [];
const regex = /bvid:\s*'([^']+)'[\s\S]*?creator:\s*'([^']+)'[\s\S]*?title:\s*'([^']+)'/g;
let m;
while ((m = regex.exec(src)) !== null) {
  entries.push({ bvid: m[1], creator: m[2], title: m[3] });
}

console.log(`Found ${entries.length} videos in src/data/videos.ts. Starting BV liveness check...`);

const results = [];
const CONCURRENCY = 1;
let idx = 0;

async function checkOne(item) {
  const url = `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(item.bvid)}`;
  try {
    const res = await fetch(url);
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ...item,
        status: 'error',
        code: res.status,
        message: `Non-JSON response (HTTP ${res.status})`,
      };
    }
    if (json.code === 0 && json.data) {
      return {
        ...item,
        status: 'alive',
        code: 0,
        cid: json.data.cid,
        aid: json.data.aid,
        pic: json.data.pic,
        duration: json.data.duration,
        views: json.data.stat?.view,
        pubdate: json.data.pubdate,
        apiTitle: json.data.title,
      };
    }
    return {
      ...item,
      status: 'dead',
      code: json.code,
      message: json.message || 'Unknown error',
    };
  } catch (err) {
    return {
      ...item,
      status: 'error',
      code: -1,
      message: err.message,
    };
  }
}

async function worker() {
  while (idx < entries.length) {
    const cur = entries[idx++];
    const r = await checkOne(cur);
    results.push(r);
    await new Promise((res) => setTimeout(res, 260));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

const alive = results.filter((r) => r.status === 'alive');
const dead = results.filter((r) => r.status === 'dead');
const errored = results.filter((r) => r.status === 'error');

console.log('--- AUDIT SUMMARY ---');
console.log(`Alive: ${alive.length}`);
console.log(`Dead: ${dead.length}`);
console.log(`Network Errors: ${errored.length}`);

if (dead.length > 0) {
  console.log('\nDEAD / UNAVAILABLE BVs:');
  for (const d of dead) {
    console.log(`  [${d.code}] ${d.bvid} (${d.creator}) - ${d.title} => ${d.message}`);
  }
}
if (errored.length > 0) {
  console.log('\nNETWORK ERRORS (first 5):');
  for (const e of errored.slice(0, 5)) {
    console.log(`  ${e.bvid}: ${e.message}`);
  }
}

const outFile =
  'C:/Users/XSTF/.gemini/antigravity/brain/7b4435e0-499c-4fb6-98e6-a0d94edf765c/scratch/video_audit.json';
fs.writeFileSync(
  outFile,
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      total: results.length,
      aliveCount: alive.length,
      deadCount: dead.length,
      errorCount: errored.length,
      dead,
      errored,
      alive,
    },
    null,
    2
  ),
  'utf8'
);
console.log(`Saved full report to ${outFile}`);
if (errored.length === results.length) {
  process.exit(2);
}
