import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  isNativeApp,
  readNativeState,
  syncNativeStatusBar,
  writeNativeState,
} from '../utils/nativeBridge';
import {
  BUILTIN_VOCAB,
  INITIAL_HARD_SEED,
  VocabItem,
  getCategoryPriority,
  getWordKey,
  normalizeCategoryName,
} from '../data/vocab';
import { BILIBILI_VIDEOS, BiliVideo } from '../data/videos';
import {
  ALL_DAILY_SENTENCES,
  DAILY_SENTENCE_MAP,
  DailySentenceItem,
  SentenceLevel,
} from '../data/dailySentences';
import { ErrorTag } from '../utils/errorClassifier';

export type ThemeMode = 'light' | 'dark' | 'system';
export type VideoStrategy = 'balanced' | 'yishuai' | 'xiaoyu' | 'shortest';
export type VideoSubtitleMode = 'both' | 'kr' | 'off';
export type VocabTrack = 'all' | 'base' | 'topik4';
export type SentenceLevelFilter = 'all' | SentenceLevel;
export type StudyRating = 'know' | 'fuzzy' | 'forgot' | 'master';

export interface WordMemoryRecord {
  know: number;
  fuzzy: number;
  forgot: number;
  lastSeen: string;
  intervalDays: number;
}

export interface DailyActivity {
  newCount: number;
  reviewCount: number;
  knowCount: number;
  fuzzyCount: number;
  forgotCount: number;
  videosWatched: string[];
  sentencesDone?: string[];
}

export interface VideoProgress {
  watchedCount: number;
  lastWatched: string;
  completed: boolean;
}

export interface SettingsState {
  dailyNew: number;
  dailyReview: number;
  masteryThreshold: number;
  autoSpeak: boolean;
  speechRate: number;
  videoPlaybackRate: number;
  videoSubtitleMode: VideoSubtitleMode;
  dailyVideoTarget: number;
  videoStrategy: VideoStrategy;
  dailySentenceTarget: number;
  sentenceLevelFilter: SentenceLevelFilter;
  vocabTrack: VocabTrack;
  theme: ThemeMode;
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm
}

export interface DailyPlanState {
  date: string;
  newLimit: number;
  reviewLimit: number;
  track?: VocabTrack;
  words: string[];
  newWords: string[];
  reviewWords: string[];
}

export interface DailyVideoPlanState {
  date: string;
  strategy: VideoStrategy;
  target: number;
  bvids: string[];
}

export interface DailySentencePlanState {
  date: string;
  target: number;
  levelFilter: SentenceLevelFilter;
  ids: string[];
}

export interface ExamPaperRecord {
  bestScore: number;
  lastScore: number;
  attempts: number;
  lastDate: string;
  lastDurationSec: number;
}

export interface PersistedState {
  version: number;
  hard: string[];
  done: string[];
  mastered: string[];
  need: Record<string, number>;
  stk: Record<string, number>;
  todayDone: { date: string; words: string[]; attempted?: string[] };
  todayPlan: DailyPlanState;
  wordStats: Record<string, WordMemoryRecord>;
  errorTags: Record<string, ErrorTag[]>;
  notes: Record<string, string>;
  customVocab: VocabItem[];
  dailyLog: Record<string, DailyActivity>;
  videoProgress: Record<string, VideoProgress>;
  videoNotes: Record<string, string>;
  videoResumeSec: Record<string, number>;
  dailyVideoPlan: DailyVideoPlanState;
  deadVideoBvids: string[];
  customBiliVideos: BiliVideo[];
  lastVideoAuditAt: string | null;
  dailySentencePlan: DailySentencePlanState;
  customSentences: DailySentenceItem[];
  sentenceDone: string[];
  sentenceBookmarked: string[];
  grammarCompleted: string[];
  grammarQuizPassed: string[];
  grammarBookmarked: string[];
  hwVideosCompleted: string[];
  courseVideosCompleted: string[];
  examHistory: Record<string, ExamPaperRecord>;
  examWrongIds: string[];
  settings: SettingsState;
}

const STORAGE_KEY = 'momo_korean_state_v1';

export function getTodayKey(dateObj = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDateOffsetKey(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return getTodayKey(d);
}

const DEFAULT_SETTINGS: SettingsState = {
  dailyNew: 15,
  dailyReview: 15,
  masteryThreshold: 3,
  autoSpeak: true,
  speechRate: 0.85,
  videoPlaybackRate: 1.0,
  videoSubtitleMode: 'both',
  dailyVideoTarget: 4,
  videoStrategy: 'balanced',
  dailySentenceTarget: 5,
  sentenceLevelFilter: 'all',
  vocabTrack: 'all',
  theme: 'light',
  reminderEnabled: false,
  reminderTime: '20:30',
};

function getAllVocab(customVocab: VocabItem[]): VocabItem[] {
  return [...BUILTIN_VOCAB, ...customVocab];
}

function matchesTrack(w: VocabItem, track: VocabTrack): boolean {
  if (track === 'all') return true;
  if (track === 'topik4') return w.level === 'TOPIK4';
  return w.level !== 'TOPIK4';
}

function sanitizeDailyPlan(plan: DailyPlanState): DailyPlanState {
  const reviewWords = Array.from(new Set(plan.reviewWords || []));
  const reviewSet = new Set(reviewWords);
  const newWords = Array.from(new Set(plan.newWords || [])).filter(
    (k) => !reviewSet.has(k)
  );
  const words = [...reviewWords, ...newWords];
  return {
    ...plan,
    reviewWords,
    newWords,
    words,
  };
}

function buildDailyPlan(
  allVocab: VocabItem[],
  hardList: string[],
  doneList: string[],
  masteredList: string[],
  newLimit: number,
  reviewLimit: number,
  date: string,
  track: VocabTrack = 'all',
  preserveDoneToday: string[] = [],
  errorTagsMap: Record<string, ErrorTag[]> = {},
  wordStatsMap: Record<string, WordMemoryRecord> = {}
): DailyPlanState {
  const hardSet = new Set(hardList);
  const doneSet = new Set(doneList);
  const mastSet = new Set(masteredList);
  const vocabMap = new Map(allVocab.map((w) => [getWordKey(w), w]));
  const doneTodayValid = Array.from(new Set(preserveDoneToday)).filter((k) =>
    vocabMap.has(k)
  );

  // Preserve review words already done today + fill remaining review slots from hardList
  const doneReviewToday = doneTodayValid
    .filter((k) => hardSet.has(k))
    .slice(0, reviewLimit);
  const doneReviewSet = new Set(doneReviewToday);

  const errorSeverity = (k: string): number => {
    const tags = errorTagsMap[k] || [];
    const stat = wordStatsMap[k];
    const tagBonus =
      tags.includes('particle') || tags.includes('phonetics') || tags.includes('spelling')
        ? 4
        : tags.length > 0
        ? 2
        : 0;
    return tagBonus + (stat?.forgot || 0) * 2 + (stat?.fuzzy || 0);
  };

  const pendingReview = Array.from(new Set(hardList))
    .filter((k) => {
      const w = vocabMap.get(k);
      return Boolean(w) && !mastSet.has(k) && !doneReviewSet.has(k);
    })
    .sort((a, b) => {
      const sevDiff = errorSeverity(b) - errorSeverity(a);
      if (sevDiff !== 0) return sevDiff;
      const wa = vocabMap.get(a)!;
      const wb = vocabMap.get(b)!;
      return getCategoryPriority(wa.category) - getCategoryPriority(wb.category);
    })
    .slice(0, Math.max(0, reviewLimit - doneReviewToday.length));

  const reviewWords = [...doneReviewToday, ...pendingReview];
  const reviewSet = new Set(reviewWords);

  // Preserve non-review words already completed today so track/setting changes never zero progress
  const doneNewToday = doneTodayValid
    .filter((k) => !reviewSet.has(k))
    .slice(0, newLimit);
  const doneNewSet = new Set(doneNewToday);

  const freshWords = allVocab
    .filter((w) => {
      const k = getWordKey(w);
      return (
        matchesTrack(w, track) &&
        !hardSet.has(k) &&
        !reviewSet.has(k) &&
        !doneNewSet.has(k) &&
        !doneSet.has(k) &&
        !mastSet.has(k)
      );
    })
    .sort((a, b) => getCategoryPriority(a.category) - getCategoryPriority(b.category))
    .slice(0, Math.max(0, newLimit - doneNewToday.length))
    .map((w) => getWordKey(w));

  const newWords = [...doneNewToday, ...freshWords];

  return sanitizeDailyPlan({
    date,
    newLimit,
    reviewLimit,
    track,
    words: [...reviewWords, ...newWords],
    newWords,
    reviewWords,
  });
}

export function buildDailyVideoPlan(
  videoProgress: Record<string, VideoProgress>,
  strategy: VideoStrategy,
  target: number,
  date: string,
  excludeBvids: string[] = [],
  allVideos: BiliVideo[] = BILIBILI_VIDEOS,
  deadBvids: string[] = []
): DailyVideoPlanState {
  const deadSet = new Set(deadBvids);
  const aliveVideos = allVideos.filter((v) => !deadSet.has(v.bvid));
  const excludeSet = new Set(excludeBvids);
  const isWatched = (v: BiliVideo) => Boolean(videoProgress[v.bvid]?.completed);

  const pickPool = (list: BiliVideo[], count: number): string[] => {
    const unwatchedPreferred = list.filter((v) => !isWatched(v) && !excludeSet.has(v.bvid));
    const unwatchedRest = list.filter((v) => !isWatched(v) && excludeSet.has(v.bvid));
    const watchedReview = list
      .filter((v) => isWatched(v) && !excludeSet.has(v.bvid))
      .sort(
        (a, b) =>
          (videoProgress[a.bvid]?.watchedCount || 0) -
          (videoProgress[b.bvid]?.watchedCount || 0)
      );
    const watchedFallback = list.filter((v) => isWatched(v) && excludeSet.has(v.bvid));
    return [...unwatchedPreferred, ...unwatchedRest, ...watchedReview, ...watchedFallback]
      .slice(0, count)
      .map((v) => v.bvid);
  };

  let bvids: string[] = [];
  const yishuaiList = aliveVideos
    .filter((v) => v.creator === 'yishuai')
    .sort((a, b) => a.order - b.order);
  const xiaoyuList = aliveVideos
    .filter((v) => v.creator === 'xiaoyu')
    .sort((a, b) => a.order - b.order);

  if (strategy === 'balanced') {
    const halfY = Math.ceil(target / 2);
    const halfX = target - halfY;
    const pickedY = pickPool(yishuaiList, halfY);
    const pickedX = pickPool(xiaoyuList, halfX);
    const maxLen = Math.max(pickedY.length, pickedX.length);
    for (let i = 0; i < maxLen; i++) {
      if (pickedY[i]) bvids.push(pickedY[i]);
      if (pickedX[i]) bvids.push(pickedX[i]);
    }
  } else if (strategy === 'yishuai') {
    bvids = pickPool(yishuaiList, target);
  } else if (strategy === 'xiaoyu') {
    bvids = pickPool(xiaoyuList, target);
  } else {
    const shortestAll = [...aliveVideos].sort((a, b) => a.durationSec - b.durationSec);
    bvids = pickPool(shortestAll, target);
  }

  return {
    date,
    strategy,
    target,
    bvids: bvids.slice(0, target),
  };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const SENTENCE_LEVEL_ORDER: Record<SentenceLevel, number> = {
  TOPIK1: 1,
  TOPIK2_3: 2,
  TOPIK2_4: 3,
};

export function buildDailySentencePlan(
  sentenceDone: string[],
  target: number,
  date: string,
  levelFilter: SentenceLevelFilter = 'all',
  excludeIds: string[] = []
): DailySentencePlanState {
  const doneSet = new Set(sentenceDone);
  const excludeSet = new Set(excludeIds);

  const pool =
    levelFilter === 'all'
      ? ALL_DAILY_SENTENCES
      : ALL_DAILY_SENTENCES.filter((s) => s.level === levelFilter);

  const pickRandomFromList = (list: DailySentenceItem[], count: number, already: Set<string>): DailySentenceItem[] => {
    if (count <= 0 || list.length === 0) return [];
    const avail = list.filter((s) => !already.has(s.id));
    const p1 = shuffleArray(avail.filter((s) => !doneSet.has(s.id) && !excludeSet.has(s.id)));
    const p2 = shuffleArray(avail.filter((s) => !doneSet.has(s.id) && excludeSet.has(s.id)));
    const p3 = shuffleArray(avail.filter((s) => doneSet.has(s.id) && !excludeSet.has(s.id)));
    const p4 = shuffleArray(avail.filter((s) => doneSet.has(s.id) && excludeSet.has(s.id)));
    const chosen = [...p1, ...p2, ...p3, ...p4].slice(0, count);
    chosen.forEach((c) => already.add(c.id));
    return chosen;
  };

  const pickedSet = new Set<string>();
  let picked: DailySentenceItem[] = [];

  if (levelFilter === 'all' && target >= 3) {
    // Balanced random mix across TOPIK I / 3급 / 4급 (e.g. for 5/day: 2 + 2 + 1 or 1 + 2 + 2 randomly)
    const levels: SentenceLevel[] = ['TOPIK1', 'TOPIK2_3', 'TOPIK2_4'];
    const base = Math.floor(target / 3);
    let rem = target - base * 3;
    const bonusOrder = shuffleArray(levels);
    const quotas: Record<SentenceLevel, number> = {
      TOPIK1: base,
      TOPIK2_3: base,
      TOPIK2_4: base,
    };
    for (const lv of bonusOrder) {
      if (rem > 0) {
        quotas[lv] += 1;
        rem -= 1;
      }
    }
    for (const lv of levels) {
      const subPool = pool.filter((s) => s.level === lv);
      picked.push(...pickRandomFromList(subPool, quotas[lv], pickedSet));
    }
    if (picked.length < target) {
      picked.push(...pickRandomFromList(pool, target - picked.length, pickedSet));
    }
    // Sort today's random 5 gently from beginner -> intermediate -> advanced for smooth reading flow
    picked.sort((a, b) => SENTENCE_LEVEL_ORDER[a.level] - SENTENCE_LEVEL_ORDER[b.level]);
  } else {
    picked = pickRandomFromList(pool, target, pickedSet);
  }

  return {
    date,
    target,
    levelFilter,
    ids: picked.slice(0, target).map((s) => s.id),
  };
}

function createInitialState(): PersistedState {
  const today = getTodayKey();
  // Clean fresh start: 0 pre-seeded hard/review words so new users see truthful 0 review counts
  let hard: string[] = [];
  let done: string[] = [];
  let mastered: string[] = [];
  let need: Record<string, number> = {};
  let stk: Record<string, number> = {};
  const settings: SettingsState = { ...DEFAULT_SETTINGS };

  // Only migrate if legacy Claude artifact storage keys exist
  try {
    const legacyHard = localStorage.getItem('kr_hard');
    if (legacyHard) {
      hard = JSON.parse(legacyHard);
      done = JSON.parse(localStorage.getItem('kr_done') || '[]');
      mastered = JSON.parse(localStorage.getItem('kr_mast') || '[]');
      need = JSON.parse(localStorage.getItem('kr_need') || '{}');
      stk = JSON.parse(localStorage.getItem('kr_stk') || '{}');
      const ln = localStorage.getItem('kr_n');
      const lrv = localStorage.getItem('kr_rv');
      const lth = localStorage.getItem('kr_th');
      if (ln) settings.dailyNew = Number(JSON.parse(ln)) || 15;
      if (lrv) settings.dailyReview = Number(JSON.parse(lrv)) || 15;
      if (lth) settings.masteryThreshold = Number(JSON.parse(lth)) || 3;
    }
  } catch {
    // ignore
  }

  const allVocab = getAllVocab([]);
  const todayPlan = buildDailyPlan(
    allVocab,
    hard,
    done,
    mastered,
    settings.dailyNew,
    settings.dailyReview,
    today,
    settings.vocabTrack
  );
  const dailyVideoPlan = buildDailyVideoPlan(
    {},
    settings.videoStrategy,
    settings.dailyVideoTarget,
    today
  );
  const dailySentencePlan = buildDailySentencePlan(
    [],
    settings.dailySentenceTarget,
    today,
    settings.sentenceLevelFilter
  );

  return {
    version: 4,
    hard,
    done,
    mastered,
    need,
    stk,
    todayDone: { date: today, words: [], attempted: [] },
    todayPlan,
    wordStats: {},
    errorTags: {},
    notes: {},
    customVocab: [],
    dailyLog: {},
    videoProgress: {},
    videoNotes: {},
    videoResumeSec: {},
    dailyVideoPlan,
    deadVideoBvids: [],
    customBiliVideos: [],
    lastVideoAuditAt: null,
    dailySentencePlan,
    customSentences: [],
    sentenceDone: [],
    sentenceBookmarked: [],
    grammarCompleted: [],
    grammarQuizPassed: [],
    grammarBookmarked: [],
    hwVideosCompleted: [],
    courseVideosCompleted: [],
    examHistory: {},
    examWrongIds: [],
    settings,
  };
}

function loadState(rawOverride?: string | null): PersistedState {
  const today = getTodayKey();
  try {
    const raw =
      rawOverride !== undefined ? rawOverride : localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const base = createInitialState();
    const migratedCustom = (parsed.customVocab || []).map((w) => ({
      ...w,
      key: w.key || w.korean,
      category: normalizeCategoryName(w.category),
    }));

    const merged: PersistedState = {
      ...base,
      ...parsed,
      version: 5,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      customVocab: migratedCustom,
      dailyLog: parsed.dailyLog || {},
      wordStats: parsed.wordStats || {},
      errorTags: parsed.errorTags || {},
      notes: parsed.notes || {},
      videoProgress: parsed.videoProgress || {},
      videoNotes: parsed.videoNotes || {},
      videoResumeSec: parsed.videoResumeSec || {},
      deadVideoBvids: parsed.deadVideoBvids || [],
      customBiliVideos: parsed.customBiliVideos || [],
      lastVideoAuditAt: parsed.lastVideoAuditAt ?? null,
      customSentences: parsed.customSentences || [],
      sentenceDone: parsed.sentenceDone || [],
      sentenceBookmarked: parsed.sentenceBookmarked || [],
      grammarCompleted: parsed.grammarCompleted || [],
      grammarQuizPassed: parsed.grammarQuizPassed || [],
      grammarBookmarked: parsed.grammarBookmarked || [],
      hwVideosCompleted: parsed.hwVideosCompleted || [],
      courseVideosCompleted: parsed.courseVideosCompleted || [],
      examHistory: parsed.examHistory || {},
      examWrongIds: parsed.examWrongIds || [],
    };

    const allVocab = getAllVocab(merged.customVocab);
    const validKeySet = new Set(allVocab.map((w) => getWordKey(w)));

    // One-time migration (v<3): drop legacy auto-seeded "hard" words the user never actually studied
    if ((parsed.version ?? 0) < 3) {
      const seedSet = new Set(INITIAL_HARD_SEED);
      const studied = (k: string) => Boolean(merged.wordStats[k]);
      const dropped = new Set(
        merged.hard.filter((k) => seedSet.has(k) && !studied(k))
      );
      if (dropped.size > 0) {
        merged.hard = merged.hard.filter((k) => !dropped.has(k));
        const need = { ...merged.need };
        const stk = { ...merged.stk };
        for (const k of dropped) {
          delete need[k];
          delete stk[k];
        }
        merged.need = need;
        merged.stk = stk;
        merged.todayPlan = { ...merged.todayPlan, date: '' };
      }
    }

    // One-time migration (v<5): actively collected custom words belong to 自建词库, NOT 错题本 (hard)
    // unless the user genuinely got them wrong (forgot > 0 || fuzzy > 0).
    if ((parsed.version ?? 0) < 5 && merged.customVocab.length > 0) {
      const customKeySet = new Set(merged.customVocab.map((w) => getWordKey(w)));
      const cleanedHard: string[] = [];
      for (const k of merged.hard) {
        if (customKeySet.has(k)) {
          const st = merged.wordStats[k];
          const wasMissed = Boolean(st && (st.forgot > 0 || st.fuzzy > 0));
          if (!wasMissed) {
            delete merged.need[k];
            delete merged.errorTags[k];
            continue;
          }
        }
        cleanedHard.push(k);
      }
      merged.hard = cleanedHard;
    }

    // One-time migration (v<4): map legacy unsplit polysemous keys (e.g. '쓰다' -> '쓰다#1')
    if ((parsed.version ?? 0) < 4) {
      const remapKey = (k: string) =>
        validKeySet.has(k) ? k : validKeySet.has(`${k}#1`) ? `${k}#1` : k;
      const remapArr = (arr: string[]) => Array.from(new Set(arr.map(remapKey)));
      const remapRec = <T,>(rec: Record<string, T>): Record<string, T> => {
        const next: Record<string, T> = {};
        for (const [k, v] of Object.entries(rec)) next[remapKey(k)] = v;
        return next;
      };
      merged.hard = remapArr(merged.hard);
      merged.done = remapArr(merged.done);
      merged.mastered = remapArr(merged.mastered);
      merged.need = remapRec(merged.need);
      merged.stk = remapRec(merged.stk);
      merged.wordStats = remapRec(merged.wordStats);
      merged.notes = remapRec(merged.notes);
      merged.errorTags = remapRec(merged.errorTags);
      if (merged.todayDone) {
        merged.todayDone = {
          date: merged.todayDone.date,
          words: remapArr(merged.todayDone.words || []),
          attempted: remapArr(merged.todayDone.attempted || []),
        };
      }
      if (merged.todayPlan) {
        merged.todayPlan = sanitizeDailyPlan({
          ...merged.todayPlan,
          newWords: remapArr(merged.todayPlan.newWords || []),
          reviewWords: remapArr(merged.todayPlan.reviewWords || []),
          words: remapArr(merged.todayPlan.words || []),
        });
      }
    }

    if (!merged.todayDone || merged.todayDone.date !== today) {
      merged.todayDone = { date: today, words: [], attempted: [] };
    } else if (!Array.isArray(merged.todayDone.attempted)) {
      merged.todayDone = { ...merged.todayDone, attempted: [] };
    }

    if (
      !merged.todayPlan ||
      merged.todayPlan.date !== today ||
      merged.todayPlan.newLimit !== merged.settings.dailyNew ||
      merged.todayPlan.reviewLimit !== merged.settings.dailyReview ||
      (merged.todayPlan.track || 'all') !== merged.settings.vocabTrack
    ) {
      merged.todayPlan = buildDailyPlan(
        allVocab,
        merged.hard,
        merged.done,
        merged.mastered,
        merged.settings.dailyNew,
        merged.settings.dailyReview,
        today,
        merged.settings.vocabTrack,
        merged.todayDone.date === today ? merged.todayDone.words : [],
        merged.errorTags,
        merged.wordStats
      );
    } else {
      merged.todayPlan = sanitizeDailyPlan(merged.todayPlan);
    }

    const allVids = [...merged.customBiliVideos, ...BILIBILI_VIDEOS];
    const deadSet = new Set(merged.deadVideoBvids);
    if (
      !merged.dailyVideoPlan ||
      merged.dailyVideoPlan.date !== today ||
      merged.dailyVideoPlan.target !== merged.settings.dailyVideoTarget ||
      merged.dailyVideoPlan.bvids.some((b) => deadSet.has(b))
    ) {
      merged.dailyVideoPlan = buildDailyVideoPlan(
        merged.videoProgress,
        merged.settings.videoStrategy,
        merged.settings.dailyVideoTarget,
        today,
        [],
        allVids,
        merged.deadVideoBvids
      );
    }

    if (
      !merged.dailySentencePlan ||
      merged.dailySentencePlan.date !== today ||
      merged.dailySentencePlan.target !== merged.settings.dailySentenceTarget ||
      merged.dailySentencePlan.ids.length !== merged.settings.dailySentenceTarget ||
      merged.dailySentencePlan.ids.some((id) => !DAILY_SENTENCE_MAP[id])
    ) {
      merged.dailySentencePlan = buildDailySentencePlan(
        merged.sentenceDone,
        merged.settings.dailySentenceTarget,
        today,
        merged.settings.sentenceLevelFilter
      );
    }

    return merged;
  } catch {
    return createInitialState();
  }
}

/** UTF-8 safe Base64 helpers for portable cross-device Sync Codes */
function encodeUtf8Base64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function useLearningStore() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const nativeReadyRef = useRef(!isNativeApp());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3400);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Native Android SharedPreferences hydration: survives browser/WebView cache clears!
  useEffect(() => {
    if (!isNativeApp()) return;
    let cancelled = false;
    (async () => {
      const localRaw = localStorage.getItem(STORAGE_KEY);
      const nativeRaw = await readNativeState(STORAGE_KEY);
      if (cancelled) return;
      if (!localRaw && nativeRaw) {
        const restored = loadState(nativeRaw);
        setState(restored);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
        } catch {
          // ignore
        }
        showToast('已从本地原生存储自动恢复学习进度 ✓');
      } else if (localRaw && !nativeRaw) {
        await writeNativeState(STORAGE_KEY, localRaw);
      }
      nativeReadyRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  useEffect(() => {
    const serialized = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // ignore quota error
    }
    if (!isNativeApp() || !nativeReadyRef.current) return;
    const timer = window.setTimeout(() => {
      writeNativeState(STORAGE_KEY, serialized);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [state]);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return (
      state.settings.theme === 'dark' ||
      (state.settings.theme === 'system' && prefersDark)
    );
  });

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark =
        state.settings.theme === 'dark' ||
        (state.settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
      root.style.colorScheme = shouldDark ? 'dark' : 'light';
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', shouldDark ? '#111418' : '#16B586');
      }
      syncNativeStatusBar(shouldDark);
      setIsDark(shouldDark);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [state.settings.theme]);

  const toggleDarkMode = useCallback(() => {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const currentlyDark =
      state.settings.theme === 'dark' ||
      (state.settings.theme === 'system' && prefersDark);
    const nextTheme: ThemeMode = currentlyDark ? 'light' : 'dark';
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: nextTheme },
    }));
    showToast(nextTheme === 'dark' ? '已开启黑夜模式' : '已切换为浅色模式');
  }, [state.settings.theme, showToast]);

  const allVocab = useMemo(() => getAllVocab(state.customVocab), [state.customVocab]);

  const vocabMap = useMemo(() => {
    const m = new Map<string, VocabItem>();
    for (const w of allVocab) {
      m.set(getWordKey(w), w);
      // Also allow lookup by bare korean for first sense when not colliding
      if (!m.has(w.korean)) m.set(w.korean, w);
    }
    return m;
  }, [allVocab]);

  const allBiliVideos = useMemo(() => {
    const seen = new Set<string>();
    const combined: BiliVideo[] = [];
    for (const v of [...state.customBiliVideos, ...BILIBILI_VIDEOS]) {
      if (!seen.has(v.bvid)) {
        seen.add(v.bvid);
        combined.push(v);
      }
    }
    return combined;
  }, [state.customBiliVideos]);

  const deadVideoSet = useMemo(
    () => new Set(state.deadVideoBvids),
    [state.deadVideoBvids]
  );

  const hardSet = useMemo(() => new Set(state.hard), [state.hard]);
  const doneSet = useMemo(() => new Set(state.done), [state.done]);
  const masteredSet = useMemo(() => new Set(state.mastered), [state.mastered]);
  const todayDoneSet = useMemo(() => {
    const today = getTodayKey();
    return new Set(state.todayDone.date === today ? state.todayDone.words : []);
  }, [state.todayDone]);

  const rateWord = useCallback(
    (koreanOrKey: string, rating: StudyRating, autoTags?: ErrorTag[]) => {
      const today = getTodayKey();
      setState((prev) => {
        const allV = getAllVocab(prev.customVocab);
        const keyLookup = new Map<string, string>();
        for (const w of allV) {
          const k = getWordKey(w);
          keyLookup.set(k, k);
          if (!keyLookup.has(w.korean)) keyLookup.set(w.korean, k);
        }
        const wordKey = keyLookup.get(koreanOrKey) || koreanOrKey;

        const hard = new Set(prev.hard);
        const done = new Set(prev.done);
        const mastered = new Set(prev.mastered);
        const need = { ...prev.need };
        const stk = { ...prev.stk };
        const errorTags: Record<string, ErrorTag[]> = { ...prev.errorTags };
        const todayDoneWords = new Set(
          prev.todayDone.date === today ? prev.todayDone.words : []
        );
        const todayAttemptedWords = new Set(
          prev.todayDone.date === today ? prev.todayDone.attempted || [] : []
        );

        let todayPlan =
          prev.todayPlan && prev.todayPlan.date === today
            ? sanitizeDailyPlan(prev.todayPlan)
            : buildDailyPlan(
                allV,
                prev.hard,
                prev.done,
                prev.mastered,
                prev.settings.dailyNew,
                prev.settings.dailyReview,
                today,
                prev.settings.vocabTrack,
                Array.from(todayDoneWords),
                prev.errorTags,
                prev.wordStats
              );

        const wasHard = hard.has(wordKey);
        const wasNew = !done.has(wordKey) && !wasHard && !mastered.has(wordKey);
        const curStat: WordMemoryRecord = prev.wordStats[wordKey] || {
          know: 0,
          fuzzy: 0,
          forgot: 0,
          lastSeen: today,
          intervalDays: 0,
        };
        const nextStat: WordMemoryRecord = { ...curStat, lastSeen: today };

        const curLog: DailyActivity = prev.dailyLog[today] || {
          newCount: 0,
          reviewCount: 0,
          knowCount: 0,
          fuzzyCount: 0,
          forgotCount: 0,
          videosWatched: [],
        };
        const nextLog: DailyActivity = { ...curLog };
        if (wasNew) nextLog.newCount += 1;
        else nextLog.reviewCount += 1;

        if (rating === 'master') {
          hard.delete(wordKey);
          delete need[wordKey];
          delete errorTags[wordKey];
          done.add(wordKey);
          todayDoneWords.add(wordKey);
          todayAttemptedWords.delete(wordKey);
          stk[wordKey] = prev.settings.masteryThreshold;
          mastered.add(wordKey);
          nextStat.know += 1;
          nextStat.intervalDays = 30;
          nextLog.knowCount += 1;
        } else if (rating === 'know') {
          nextStat.know += 1;
          nextLog.knowCount += 1;
          stk[wordKey] = (stk[wordKey] || 0) + 1;
          const remainingNeed = hard.has(wordKey) ? (need[wordKey] ?? 2) : 0;
          if (remainingNeed > 1) {
            need[wordKey] = remainingNeed - 1;
            todayDoneWords.add(wordKey);
            todayAttemptedWords.delete(wordKey);
            nextStat.intervalDays = Math.max(1, nextStat.intervalDays);
          } else {
            delete need[wordKey];
            delete errorTags[wordKey];
            hard.delete(wordKey);
            done.add(wordKey);
            todayDoneWords.add(wordKey);
            todayAttemptedWords.delete(wordKey);
            const intervals = [1, 2, 4, 7, 15, 30];
            nextStat.intervalDays =
              intervals[Math.min(stk[wordKey] - 1, intervals.length - 1)] || 1;
            if (stk[wordKey] >= prev.settings.masteryThreshold && !mastered.has(wordKey)) {
              mastered.add(wordKey);
            }
          }
        } else if (rating === 'fuzzy' || rating === 'forgot') {
          if (rating === 'fuzzy') {
            nextStat.fuzzy += 1;
            nextLog.fuzzyCount += 1;
            need[wordKey] = 1;
            nextStat.intervalDays = 0.5;
          } else {
            nextStat.forgot += 1;
            nextLog.forgotCount += 1;
            need[wordKey] = 2;
            nextStat.intervalDays = 0.25;
          }
          stk[wordKey] = 0;
          mastered.delete(wordKey);
          todayDoneWords.delete(wordKey);
          todayAttemptedWords.add(wordKey);
          hard.add(wordKey);

          // Record / merge Error Cause Tags (助词混淆 / 音变 / 拼写 / 多义混淆 / 词义遗忘)
          const existingTags = new Set<ErrorTag>(errorTags[wordKey] || []);
          const incoming = autoTags && autoTags.length > 0 ? autoTags : (['meaning'] as ErrorTag[]);
          for (const t of incoming) existingTags.add(t);
          if (existingTags.size > 1 && existingTags.has('meaning')) {
            existingTags.delete('meaning');
          }
          errorTags[wordKey] = Array.from(existingTags);

          // Move missed word cleanly into todayPlan.reviewWords (NEVER leave a mistake inside newWords!)
          const nextNew = todayPlan.newWords.filter((k) => k !== wordKey);
          const nextReview = todayPlan.reviewWords.includes(wordKey)
            ? todayPlan.reviewWords
            : [wordKey, ...todayPlan.reviewWords];
          todayPlan = sanitizeDailyPlan({
            ...todayPlan,
            reviewWords: nextReview,
            newWords: nextNew,
            words: [...nextReview, ...nextNew],
          });
        }

        // If user studied & passed a word outside todayPlan, slot into an untouched placeholder slot
        if (
          (rating === 'know' || rating === 'master') &&
          !todayPlan.words.includes(wordKey)
        ) {
          const isDone = (w: string) => todayDoneWords.has(w) || mastered.has(w);
          const nextReview = [...todayPlan.reviewWords];
          const nextNew = [...todayPlan.newWords];
          if (wasHard) {
            let swapIdx = -1;
            for (let i = nextReview.length - 1; i >= 0; i--) {
              if (!isDone(nextReview[i])) {
                swapIdx = i;
                break;
              }
            }
            if (swapIdx !== -1) {
              nextReview[swapIdx] = wordKey;
              todayPlan = sanitizeDailyPlan({
                ...todayPlan,
                reviewWords: nextReview,
                newWords: nextNew,
                words: [...nextReview, ...nextNew],
              });
            }
          } else {
            let swapIdx = -1;
            for (let i = nextNew.length - 1; i >= 0; i--) {
              if (!isDone(nextNew[i])) {
                swapIdx = i;
                break;
              }
            }
            if (swapIdx !== -1) {
              nextNew[swapIdx] = wordKey;
              todayPlan = sanitizeDailyPlan({
                ...todayPlan,
                reviewWords: nextReview,
                newWords: nextNew,
                words: [...nextReview, ...nextNew],
              });
            }
          }
        }

        return {
          ...prev,
          hard: Array.from(hard),
          done: Array.from(done),
          mastered: Array.from(mastered),
          need,
          stk,
          errorTags,
          todayDone: {
            date: today,
            words: Array.from(todayDoneWords),
            attempted: Array.from(todayAttemptedWords),
          },
          todayPlan,
          wordStats: { ...prev.wordStats, [wordKey]: nextStat },
          dailyLog: { ...prev.dailyLog, [today]: nextLog },
        };
      });
    },
    []
  );

  const getSnapshot = useCallback((): string => {
    return JSON.stringify({
      hard: state.hard,
      done: state.done,
      mastered: state.mastered,
      need: state.need,
      stk: state.stk,
      errorTags: state.errorTags,
      todayDone: state.todayDone,
      todayPlan: state.todayPlan,
      wordStats: state.wordStats,
      dailyLog: state.dailyLog,
    });
  }, [state]);

  const restoreSnapshot = useCallback((snapStr: string) => {
    try {
      const snap = JSON.parse(snapStr);
      setState((prev) => ({
        ...prev,
        hard: snap.hard,
        done: snap.done,
        mastered: snap.mastered,
        need: snap.need,
        stk: snap.stk,
        errorTags: snap.errorTags || prev.errorTags,
        todayDone: snap.todayDone,
        todayPlan: sanitizeDailyPlan(snap.todayPlan),
        wordStats: snap.wordStats,
        dailyLog: snap.dailyLog,
      }));
    } catch {
      // ignore
    }
  }, []);

  const dropFromHard = useCallback((wordKey: string) => {
    const today = getTodayKey();
    setState((prev) => {
      const hard = prev.hard.filter((k) => k !== wordKey);
      const need = { ...prev.need };
      delete need[wordKey];
      const errorTags = { ...prev.errorTags };
      delete errorTags[wordKey];
      const done = Array.from(new Set([...prev.done, wordKey]));
      const todayDoneWords = Array.from(
        new Set([
          ...(prev.todayDone.date === today ? prev.todayDone.words : []),
          wordKey,
        ])
      );
      const todayAttempted = (
        prev.todayDone.date === today ? prev.todayDone.attempted || [] : []
      ).filter((k) => k !== wordKey);
      return {
        ...prev,
        hard,
        need,
        errorTags,
        done,
        todayDone: { date: today, words: todayDoneWords, attempted: todayAttempted },
      };
    });
  }, []);

  const addToHard = useCallback((wordKey: string, tags?: ErrorTag[]) => {
    setState((prev) => {
      const mastered = prev.mastered.filter((k) => k !== wordKey);
      const hard = Array.from(new Set([...prev.hard, wordKey]));
      const errorTags = { ...prev.errorTags };
      if (tags && tags.length > 0) {
        errorTags[wordKey] = Array.from(new Set([...(errorTags[wordKey] || []), ...tags]));
      }
      return {
        ...prev,
        mastered,
        hard,
        errorTags,
        need: { ...prev.need, [wordKey]: 2 },
        stk: { ...prev.stk, [wordKey]: 0 },
      };
    });
  }, []);

  const toggleWordErrorTag = useCallback((wordKey: string, tag: ErrorTag) => {
    setState((prev) => {
      const cur = prev.errorTags[wordKey] || [];
      const exists = cur.includes(tag);
      const next = exists ? cur.filter((t) => t !== tag) : [...cur, tag];
      return {
        ...prev,
        errorTags: { ...prev.errorTags, [wordKey]: next },
      };
    });
  }, []);

  const reflowErrorTagToToday = useCallback(
    (tag: ErrorTag | 'all') => {
      let count = 0;
      setState((prev) => {
        const targets = prev.hard.filter((k) => {
          if (tag === 'all') return true;
          const tags = prev.errorTags[k] || ['meaning'];
          return tags.includes(tag);
        });
        if (targets.length === 0) return prev;
        const plan = sanitizeDailyPlan(prev.todayPlan);
        const existing = new Set(plan.reviewWords);
        const toPush = targets.filter((k) => !existing.has(k));
        count = targets.length;
        const nextReview = [...toPush, ...plan.reviewWords];
        const nextNew = plan.newWords.filter((k) => !toPush.includes(k));
        return {
          ...prev,
          todayPlan: sanitizeDailyPlan({
            ...plan,
            reviewWords: nextReview,
            newWords: nextNew,
            words: [...nextReview, ...nextNew],
          }),
        };
      });
      if (count > 0) {
        showToast(`已将 ${count} 个该错因词条回流到「今日待复习」队列`);
      } else {
        showToast('当前该错因下暂无待复习词条');
      }
    },
    [showToast]
  );

  const importStarterHardWords = useCallback(() => {
    const today = getTodayKey();
    setState((prev) => {
      const existing = new Set(prev.hard);
      const nextHard = [...prev.hard];
      const nextNeed = { ...prev.need };
      const nextStk = { ...prev.stk };
      for (const w of INITIAL_HARD_SEED) {
        if (!existing.has(w) && !prev.mastered.includes(w)) {
          nextHard.push(w);
          nextNeed[w] = 2;
          nextStk[w] = 0;
        }
      }
      const allV = getAllVocab(prev.customVocab);
      const nextPlan = buildDailyPlan(
        allV,
        nextHard,
        prev.done,
        prev.mastered,
        prev.settings.dailyNew,
        prev.settings.dailyReview,
        today,
        prev.settings.vocabTrack,
        prev.todayDone.date === today ? prev.todayDone.words : []
      );
      return {
        ...prev,
        hard: nextHard,
        need: nextNeed,
        stk: nextStk,
        todayPlan: nextPlan,
      };
    });
    showToast(`已导入 ${INITIAL_HARD_SEED.length} 个推荐起步高频词到生词本`);
  }, [showToast]);

  const addWordsToTodayPlan = useCallback(
    (words: string[], label?: string) => {
      let addedCount = 0;
      setState((prev) => {
        const plan = sanitizeDailyPlan(prev.todayPlan);
        const existingPlan = new Set(plan.words);
        const mastSet = new Set(prev.mastered);
        const toAdd = words.filter((k) => !existingPlan.has(k) && !mastSet.has(k));
        addedCount = toAdd.length;
        if (toAdd.length === 0) return prev;
        const nextNewWords = [...plan.newWords, ...toAdd];
        return {
          ...prev,
          todayPlan: sanitizeDailyPlan({
            ...plan,
            newWords: nextNewWords,
            words: [...plan.reviewWords, ...nextNewWords],
          }),
        };
      });
      if (addedCount > 0) {
        showToast(
          label
            ? `已将「${label}」的 ${addedCount} 个词加入今日学习计划`
            : `已将 ${addedCount} 个词加入今日学习计划`
        );
      } else {
        showToast('这些词已经在今日计划中或已全部掌握');
      }
    },
    [showToast]
  );

  const unmasterWord = useCallback((korean: string) => {
    setState((prev) => {
      const mastered = prev.mastered.filter((k) => k !== korean);
      const done = prev.done.filter((k) => k !== korean);
      const stk = { ...prev.stk };
      delete stk[korean];
      return { ...prev, mastered, done, stk };
    });
  }, []);

  const resetMastered = useCallback(() => {
    const today = getTodayKey();
    setState((prev) => {
      const mastSet = new Set(prev.mastered);
      const done = prev.done.filter((k) => !mastSet.has(k));
      const stk = { ...prev.stk };
      for (const k of prev.mastered) delete stk[k];
      const allV = getAllVocab(prev.customVocab);
      const todayPlan = buildDailyPlan(
        allV,
        prev.hard,
        done,
        [],
        prev.settings.dailyNew,
        prev.settings.dailyReview,
        today,
        prev.settings.vocabTrack
      );
      return {
        ...prev,
        mastered: [],
        done,
        stk,
        todayPlan,
      };
    });
    showToast('已将全部已掌握词汇放回学习词库');
  }, [showToast]);

  const setWordNote = useCallback((korean: string, note: string) => {
    setState((prev) => ({
      ...prev,
      notes: { ...prev.notes, [korean]: note },
    }));
  }, []);

  const addCustomWord = useCallback(
    (korean: string, meaning: string, category = '自建词条', hanja?: string) => {
      const cleanK = korean.trim();
      const cleanM = meaning.trim();
      if (!cleanK || !cleanM) return false;

      if (vocabMap.has(cleanK)) {
        showToast(`词库中已存在「${cleanK}」`);
        return false;
      }

      setState((prev) => {
        const allV = getAllVocab(prev.customVocab);
        if (allV.some((w) => w.korean === cleanK)) {
          return prev;
        }
        const cleanH = hanja?.trim() || null;
        const newItem: VocabItem = {
          id: 50000 + prev.customVocab.length + 1,
          key: cleanK,
          category: normalizeCategoryName(category),
          korean: cleanK,
          meaning: cleanM,
          hanja: cleanH,
          fullMeaning: cleanH ? `${cleanH} · ${cleanM}` : cleanM,
          level: 'BASE',
          isCustom: true,
        };
        return {
          ...prev,
          customVocab: [newItem, ...prev.customVocab],
        };
      });
      showToast(`已收录「${cleanK}」到自建词库（不会混入错题本）`);
      return true;
    },
    [vocabMap, showToast]
  );

  const addCustomSentence = useCallback(
    (korean: string, chinese: string, sourceLabel = '讲义收藏') => {
      const cleanKr = korean.trim();
      const cleanCn = chinese.trim();
      if (!cleanKr || !cleanCn) return false;
      const existingBuiltin = ALL_DAILY_SENTENCES.find((s) => s.kr.trim() === cleanKr);
      if (existingBuiltin) {
        setState((prev) => ({
          ...prev,
          sentenceBookmarked: prev.sentenceBookmarked.includes(existingBuiltin.id)
            ? prev.sentenceBookmarked
            : [existingBuiltin.id, ...prev.sentenceBookmarked],
        }));
        showToast('该句已在短句库中，已为你加入「收藏短句」');
        return true;
      }
      let alreadyExists = false;
      setState((prev) => {
        const dup = prev.customSentences.find((s) => s.kr.trim() === cleanKr);
        if (dup) {
          alreadyExists = true;
          return {
            ...prev,
            sentenceBookmarked: prev.sentenceBookmarked.includes(dup.id)
              ? prev.sentenceBookmarked
              : [dup.id, ...prev.sentenceBookmarked],
          };
        }
        const id = `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const item: DailySentenceItem = {
          id,
          kr: cleanKr,
          zh: cleanCn,
          level: 'TOPIK1',
          topic: '日常起居',
          grammar: sourceLabel,
          note: `收藏自「${sourceLabel}」`,
          isCustom: true,
        };
        return {
          ...prev,
          customSentences: [item, ...prev.customSentences],
          sentenceBookmarked: [id, ...prev.sentenceBookmarked],
        };
      });
      showToast(
        alreadyExists
          ? '已收藏该句（可在「短句 → 已收藏」随时朗读复习）'
          : '已加入「短句收藏」（可在短句页随时朗读，不会污染单词本）'
      );
      return true;
    },
    [showToast]
  );

  const deleteCustomSentence = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customSentences: prev.customSentences.filter((s) => s.id !== id),
      sentenceBookmarked: prev.sentenceBookmarked.filter((x) => x !== id),
      sentenceDone: prev.sentenceDone.filter((x) => x !== id),
    }));
  }, []);

  const setVideoResumeSec = useCallback((videoKey: string, seconds: number) => {
    setState((prev) => {
      const rounded = Math.floor(seconds);
      if (rounded <= 3) {
        if (!(videoKey in prev.videoResumeSec)) return prev;
        const next = { ...prev.videoResumeSec };
        delete next[videoKey];
        return { ...prev, videoResumeSec: next };
      }
      if (prev.videoResumeSec[videoKey] === rounded) return prev;
      return {
        ...prev,
        videoResumeSec: { ...prev.videoResumeSec, [videoKey]: rounded },
      };
    });
  }, []);

  const deleteCustomWord = useCallback((korean: string) => {
    setState((prev) => ({
      ...prev,
      customVocab: prev.customVocab.filter((w) => w.korean !== korean),
      hard: prev.hard.filter((k) => k !== korean),
      done: prev.done.filter((k) => k !== korean),
      mastered: prev.mastered.filter((k) => k !== korean),
    }));
  }, []);

  const toggleVideoWatched = useCallback((bvid: string) => {
    const today = getTodayKey();
    setState((prev) => {
      const cur = prev.videoProgress[bvid];
      const nextCompleted = !cur?.completed;
      const nextProg: VideoProgress = {
        watchedCount: nextCompleted
          ? (cur?.watchedCount || 0) + 1
          : Math.max(0, (cur?.watchedCount || 1) - 1),
        lastWatched: today,
        completed: nextCompleted,
      };

      const curLog: DailyActivity = prev.dailyLog[today] || {
        newCount: 0,
        reviewCount: 0,
        knowCount: 0,
        fuzzyCount: 0,
        forgotCount: 0,
        videosWatched: [],
      };
      const watchedToday = new Set(curLog.videosWatched);
      if (nextCompleted) watchedToday.add(bvid);
      else watchedToday.delete(bvid);

      return {
        ...prev,
        videoProgress: { ...prev.videoProgress, [bvid]: nextProg },
        dailyLog: {
          ...prev.dailyLog,
          [today]: { ...curLog, videosWatched: Array.from(watchedToday) },
        },
      };
    });
  }, []);

  const setVideoNote = useCallback((bvid: string, note: string) => {
    setState((prev) => ({
      ...prev,
      videoNotes: { ...prev.videoNotes, [bvid]: note },
    }));
  }, []);

  const refreshDailyVideos = useCallback(
    (newStrategy?: VideoStrategy) => {
      const today = getTodayKey();
      setState((prev) => {
        const strategy = newStrategy ?? prev.settings.videoStrategy;
        const allVids = [...prev.customBiliVideos, ...BILIBILI_VIDEOS];
        const plan = buildDailyVideoPlan(
          prev.videoProgress,
          strategy,
          prev.settings.dailyVideoTarget,
          today,
          prev.dailyVideoPlan.bvids,
          allVids,
          prev.deadVideoBvids
        );
        return {
          ...prev,
          settings: { ...prev.settings, videoStrategy: strategy },
          dailyVideoPlan: plan,
        };
      });
      showToast('已更新今日视频跟读计划（自动跳过已失效视频）');
    },
    [showToast]
  );

  const markVideoDead = useCallback(
    (bvid: string) => {
      const today = getTodayKey();
      setState((prev) => {
        const deadVideoBvids = Array.from(new Set([...prev.deadVideoBvids, bvid]));
        const allVids = [...prev.customBiliVideos, ...BILIBILI_VIDEOS];
        let nextPlan = prev.dailyVideoPlan;
        if (prev.dailyVideoPlan.bvids.includes(bvid)) {
          nextPlan = buildDailyVideoPlan(
            prev.videoProgress,
            prev.settings.videoStrategy,
            prev.settings.dailyVideoTarget,
            today,
            prev.dailyVideoPlan.bvids.filter((id) => id === bvid),
            allVids,
            deadVideoBvids
          );
        }
        return {
          ...prev,
          deadVideoBvids,
          dailyVideoPlan: nextPlan,
        };
      });
      showToast('已下线该失效视频并自动替换为可用新源');
    },
    [showToast]
  );

  const restoreVideoAlive = useCallback(
    (bvid: string) => {
      setState((prev) => ({
        ...prev,
        deadVideoBvids: prev.deadVideoBvids.filter((id) => id !== bvid),
      }));
      showToast('已恢复该视频上线');
    },
    [showToast]
  );

  const applyVideoAuditResults = useCallback(
    (deadBvids: string[], checkedAt: string) => {
      const today = getTodayKey();
      setState((prev) => {
        const nextDead = Array.from(new Set([...prev.deadVideoBvids, ...deadBvids]));
        const allVids = [...prev.customBiliVideos, ...BILIBILI_VIDEOS];
        const deadSet = new Set(nextDead);
        const needReplace = prev.dailyVideoPlan.bvids.some((b) => deadSet.has(b));
        const nextPlan = needReplace
          ? buildDailyVideoPlan(
              prev.videoProgress,
              prev.settings.videoStrategy,
              prev.settings.dailyVideoTarget,
              today,
              [],
              allVids,
              nextDead
            )
          : prev.dailyVideoPlan;
        return {
          ...prev,
          deadVideoBvids: nextDead,
          lastVideoAuditAt: checkedAt,
          dailyVideoPlan: nextPlan,
        };
      });
    },
    []
  );

  const addCustomBiliVideo = useCallback(
    (video: BiliVideo) => {
      setState((prev) => {
        const exists =
          prev.customBiliVideos.some((v) => v.bvid === video.bvid) ||
          BILIBILI_VIDEOS.some((v) => v.bvid === video.bvid);
        if (exists) return prev;
        return {
          ...prev,
          customBiliVideos: [video, ...prev.customBiliVideos],
          deadVideoBvids: prev.deadVideoBvids.filter((id) => id !== video.bvid),
        };
      });
      showToast(`已收录新视频「${video.shortTitle}」`);
    },
    [showToast]
  );

  const toggleGrammarCompleted = useCallback((lessonId: string) => {
    setState((prev) => {
      const exists = prev.grammarCompleted.includes(lessonId);
      const next = exists
        ? prev.grammarCompleted.filter((id) => id !== lessonId)
        : [...prev.grammarCompleted, lessonId];
      return { ...prev, grammarCompleted: next };
    });
  }, []);

  const markGrammarQuizPassed = useCallback((lessonId: string) => {
    setState((prev) => {
      if (prev.grammarQuizPassed.includes(lessonId)) return prev;
      return {
        ...prev,
        grammarQuizPassed: [...prev.grammarQuizPassed, lessonId],
      };
    });
  }, []);

  const toggleGrammarBookmarked = useCallback((lessonId: string) => {
    setState((prev) => {
      const exists = prev.grammarBookmarked.includes(lessonId);
      const next = exists
        ? prev.grammarBookmarked.filter((id) => id !== lessonId)
        : [...prev.grammarBookmarked, lessonId];
      return { ...prev, grammarBookmarked: next };
    });
  }, []);

  const toggleHwVideoCompleted = useCallback((videoId: string, forceComplete?: boolean) => {
    const today = getTodayKey();
    const logId = `hw:${videoId}`;
    setState((prev) => {
      const exists = prev.hwVideosCompleted.includes(videoId);
      if (forceComplete && exists) return prev;
      const markingDone = forceComplete === true ? true : !exists;
      const next = markingDone
        ? Array.from(new Set([...prev.hwVideosCompleted, videoId]))
        : prev.hwVideosCompleted.filter((id) => id !== videoId);
      const curLog: DailyActivity = prev.dailyLog[today] || {
        newCount: 0,
        reviewCount: 0,
        knowCount: 0,
        fuzzyCount: 0,
        forgotCount: 0,
        videosWatched: [],
      };
      const vidsSet = new Set(curLog.videosWatched);
      if (markingDone) vidsSet.add(logId);
      else vidsSet.delete(logId);
      return {
        ...prev,
        hwVideosCompleted: next,
        dailyLog: {
          ...prev.dailyLog,
          [today]: { ...curLog, videosWatched: Array.from(vidsSet) },
        },
      };
    });
  }, []);

  const toggleCourseVideoCompleted = useCallback(
    (lessonId: string, forceComplete?: boolean) => {
      const today = getTodayKey();
      const logId = `course:${lessonId}`;
      setState((prev) => {
        const exists = prev.courseVideosCompleted.includes(lessonId);
        if (forceComplete && exists) return prev;
        const markingDone = forceComplete === true ? true : !exists;
        const next = markingDone
          ? Array.from(new Set([...prev.courseVideosCompleted, lessonId]))
          : prev.courseVideosCompleted.filter((id) => id !== lessonId);
        const curLog: DailyActivity = prev.dailyLog[today] || {
          newCount: 0,
          reviewCount: 0,
          knowCount: 0,
          fuzzyCount: 0,
          forgotCount: 0,
          videosWatched: [],
        };
        const vidsSet = new Set(curLog.videosWatched);
        if (markingDone) vidsSet.add(logId);
        else vidsSet.delete(logId);
        return {
          ...prev,
          courseVideosCompleted: next,
          dailyLog: {
            ...prev.dailyLog,
            [today]: { ...curLog, videosWatched: Array.from(vidsSet) },
          },
        };
      });
    },
    []
  );

  const recordExamResult = useCallback(
    (
      paperId: string,
      score: number,
      durationSec: number,
      wrongKeys: string[],
      correctKeys: string[]
    ) => {
      const today = getTodayKey();
      setState((prev) => {
        const cur = prev.examHistory[paperId];
        const nextRec: ExamPaperRecord = {
          bestScore: Math.max(cur?.bestScore ?? 0, score),
          lastScore: score,
          attempts: (cur?.attempts ?? 0) + 1,
          lastDate: today,
          lastDurationSec: durationSec,
        };
        const wrongSet = new Set(prev.examWrongIds);
        for (const k of wrongKeys) wrongSet.add(k);
        for (const k of correctKeys) wrongSet.delete(k);
        return {
          ...prev,
          examHistory: { ...prev.examHistory, [paperId]: nextRec },
          examWrongIds: Array.from(wrongSet),
        };
      });
    },
    []
  );

  const toggleExamWrong = useCallback((key: string, forceAdd?: boolean) => {
    setState((prev) => {
      const exists = prev.examWrongIds.includes(key);
      if (forceAdd === true && exists) return prev;
      const next =
        forceAdd === true
          ? [...prev.examWrongIds, key]
          : exists
          ? prev.examWrongIds.filter((id) => id !== key)
          : [...prev.examWrongIds, key];
      return { ...prev, examWrongIds: next };
    });
  }, []);

  const removeExamWrong = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      examWrongIds: prev.examWrongIds.filter((id) => id !== key),
    }));
  }, []);

  const toggleSentenceDone = useCallback((sentenceId: string) => {
    const today = getTodayKey();
    setState((prev) => {
      const exists = prev.sentenceDone.includes(sentenceId);
      const nextDone = exists
        ? prev.sentenceDone.filter((id) => id !== sentenceId)
        : [...prev.sentenceDone, sentenceId];
      const curLog: DailyActivity = prev.dailyLog[today] || {
        newCount: 0,
        reviewCount: 0,
        knowCount: 0,
        fuzzyCount: 0,
        forgotCount: 0,
        videosWatched: [],
        sentencesDone: [],
      };
      const doneTodaySet = new Set(curLog.sentencesDone || []);
      if (exists) doneTodaySet.delete(sentenceId);
      else doneTodaySet.add(sentenceId);
      return {
        ...prev,
        sentenceDone: nextDone,
        dailyLog: {
          ...prev.dailyLog,
          [today]: { ...curLog, sentencesDone: Array.from(doneTodaySet) },
        },
      };
    });
  }, []);

  const toggleSentenceBookmark = useCallback((sentenceId: string) => {
    setState((prev) => {
      const exists = prev.sentenceBookmarked.includes(sentenceId);
      const next = exists
        ? prev.sentenceBookmarked.filter((id) => id !== sentenceId)
        : [...prev.sentenceBookmarked, sentenceId];
      return { ...prev, sentenceBookmarked: next };
    });
  }, []);

  const refreshDailySentences = useCallback(
    (newLevelFilter?: SentenceLevelFilter) => {
      const today = getTodayKey();
      setState((prev) => {
        const levelFilter = newLevelFilter ?? prev.settings.sentenceLevelFilter;
        const plan = buildDailySentencePlan(
          prev.sentenceDone,
          prev.settings.dailySentenceTarget,
          today,
          levelFilter,
          prev.dailySentencePlan.ids
        );
        return {
          ...prev,
          settings: { ...prev.settings, sentenceLevelFilter: levelFilter },
          dailySentencePlan: plan,
        };
      });
      showToast('已为你随机换了一批新的韩语短句');
    },
    [showToast]
  );

  const updateSettings = useCallback((patch: Partial<SettingsState>) => {
    const today = getTodayKey();
    setState((prev) => {
      const nextSettings: SettingsState = { ...prev.settings, ...patch };
      const allV = getAllVocab(prev.customVocab);
      let nextPlan = prev.todayPlan;
      if (
        patch.dailyNew !== undefined ||
        patch.dailyReview !== undefined ||
        patch.vocabTrack !== undefined
      ) {
        nextPlan = buildDailyPlan(
          allV,
          prev.hard,
          prev.done,
          prev.mastered,
          nextSettings.dailyNew,
          nextSettings.dailyReview,
          today,
          nextSettings.vocabTrack,
          prev.todayDone.date === today ? prev.todayDone.words : []
        );
      }

      let nextVideoPlan = prev.dailyVideoPlan;
      if (
        patch.dailyVideoTarget !== undefined ||
        patch.videoStrategy !== undefined
      ) {
        const allVids = [...prev.customBiliVideos, ...BILIBILI_VIDEOS];
        nextVideoPlan = buildDailyVideoPlan(
          prev.videoProgress,
          nextSettings.videoStrategy,
          nextSettings.dailyVideoTarget,
          today,
          [],
          allVids,
          prev.deadVideoBvids
        );
      }

      let nextSentencePlan = prev.dailySentencePlan;
      if (
        patch.dailySentenceTarget !== undefined ||
        patch.sentenceLevelFilter !== undefined
      ) {
        nextSentencePlan = buildDailySentencePlan(
          prev.sentenceDone,
          nextSettings.dailySentenceTarget,
          today,
          nextSettings.sentenceLevelFilter
        );
      }

      return {
        ...prev,
        settings: nextSettings,
        todayPlan: nextPlan,
        dailyVideoPlan: nextVideoPlan,
        dailySentencePlan: nextSentencePlan,
      };
    });
  }, []);

  const exportBackup = useCallback((): string => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const exportSyncCode = useCallback((): string => {
    return `MOMO1:${encodeUtf8Base64(JSON.stringify(state))}`;
  }, [state]);

  const importBackup = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson) as PersistedState;
        if (!parsed || !Array.isArray(parsed.hard) || !parsed.settings) {
          showToast('备份格式不正确，请确认是本应用导出的数据');
          return false;
        }
        const mergedPlan = parsed.todayPlan
          ? sanitizeDailyPlan(parsed.todayPlan)
          : createInitialState().todayPlan;
        setState({
          ...createInitialState(),
          ...parsed,
          version: 5,
          todayPlan: mergedPlan,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          errorTags: parsed.errorTags || {},
          videoResumeSec: parsed.videoResumeSec || {},
          deadVideoBvids: parsed.deadVideoBvids || [],
          customBiliVideos: parsed.customBiliVideos || [],
          lastVideoAuditAt: parsed.lastVideoAuditAt ?? null,
          customSentences: parsed.customSentences || [],
          grammarCompleted: parsed.grammarCompleted || [],
          grammarQuizPassed: parsed.grammarQuizPassed || [],
          grammarBookmarked: parsed.grammarBookmarked || [],
          sentenceDone: parsed.sentenceDone || [],
          sentenceBookmarked: parsed.sentenceBookmarked || [],
          hwVideosCompleted: parsed.hwVideosCompleted || [],
          courseVideosCompleted: parsed.courseVideosCompleted || [],
          examHistory: parsed.examHistory || {},
          examWrongIds: parsed.examWrongIds || [],
        });
        showToast('学习进度导入恢复成功！');
        return true;
      } catch {
        showToast('解析失败：请确认内容为有效的备份数据');
        return false;
      }
    },
    [showToast]
  );

  const importSyncCode = useCallback(
    (rawCode: string): boolean => {
      const trimmed = rawCode.trim();
      if (!trimmed) {
        showToast('请先粘贴同步口令');
        return false;
      }
      try {
        const jsonStr = trimmed.startsWith('MOMO1:')
          ? decodeUtf8Base64(trimmed.slice(6).trim())
          : trimmed;
        return importBackup(jsonStr);
      } catch {
        showToast('同步口令无效或已损坏，请重新复制');
        return false;
      }
    },
    [importBackup, showToast]
  );

  // Strictly separated built-in vs custom vocab counts (single source of truth!)
  const builtinVocabCount = BUILTIN_VOCAB.length;
  const builtinTopik4Count = useMemo(
    () => BUILTIN_VOCAB.filter((w) => w.level === 'TOPIK4').length,
    []
  );
  const builtinBaseCount = builtinVocabCount - builtinTopik4Count;
  const customVocabCount = state.customVocab.length;
  const allDailySentences = useMemo(
    () => [...state.customSentences, ...ALL_DAILY_SENTENCES],
    [state.customSentences]
  );

  // Unified, non-shrinking, disjoint today metrics (wrong words NEVER leak into remainingNew!)
  const todayStats = useMemo(() => {
    const today = getTodayKey();
    const rawReview = Array.from(new Set(state.todayPlan.reviewWords || []));
    const rawNew = Array.from(new Set(state.todayPlan.newWords || []));
    const reviewSet = new Set<string>([
      ...rawReview,
      ...rawNew.filter((k) => hardSet.has(k)),
    ]);
    const reviewWords = Array.from(reviewSet);
    const newWords = rawNew.filter((k) => !reviewSet.has(k));
    const allPlanned = [...reviewWords, ...newWords];

    const isDoneForToday = (k: string) => todayDoneSet.has(k) || masteredSet.has(k);

    const remainingNew = newWords.filter((k) => !isDoneForToday(k)).length;
    const remainingReview = reviewWords.filter((k) => !isDoneForToday(k)).length;
    const remainingCount = remainingNew + remainingReview;
    const totalPlanned = allPlanned.length;
    const allPlannedSet = new Set(allPlanned);
    const completedInPlan = Math.max(0, totalPlanned - remainingCount);
    const extraDoneToday = Array.from(todayDoneSet).filter(
      (k) => !allPlannedSet.has(k)
    ).length;
    const completedToday = completedInPlan + extraDoneToday;

    const todayAttempted =
      state.todayDone.date === today ? state.todayDone.attempted || [] : [];
    const attemptedNotPassedToday = Array.from(new Set(todayAttempted)).filter(
      (k) => !isDoneForToday(k)
    ).length;

    const dailyVideos = state.dailyVideoPlan.bvids
      .filter((id) => !deadVideoSet.has(id))
      .map((id) => allBiliVideos.find((v) => v.bvid === id))
      .filter((v): v is BiliVideo => Boolean(v));

    const videosDoneToday = dailyVideos.filter(
      (v) => state.videoProgress[v.bvid]?.completed
    ).length;

    const dailySentences = (state.dailySentencePlan?.ids || [])
      .map((id) => DAILY_SENTENCE_MAP[id])
      .filter((s): s is DailySentenceItem => Boolean(s));

    const sentenceDoneSet = new Set(state.sentenceDone);
    const sentencesDoneToday = dailySentences.filter((s) =>
      sentenceDoneSet.has(s.id)
    ).length;

    let streakDays = 0;
    const activeDates = Object.keys(state.dailyLog).filter((d) => {
      const log = state.dailyLog[d];
      return (
        (log.newCount || 0) + (log.reviewCount || 0) > 0 ||
        (log.videosWatched?.length || 0) > 0 ||
        (log.sentencesDone?.length || 0) > 0
      );
    });
    const activeSet = new Set(activeDates);
    const checkDate = new Date();
    if (!activeSet.has(today)) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (activeSet.has(getTodayKey(checkDate))) {
      streakDays += 1;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    const totalVideosCompleted = Object.values(state.videoProgress).filter(
      (p) => p.completed
    ).length;

    return {
      today,
      totalPlanned,
      completedToday,
      attemptedNotPassedToday,
      remainingCount,
      remainingNew,
      remainingReview,
      dailyVideos,
      videosDoneToday,
      dailySentences,
      sentencesDoneToday,
      totalVideosCompleted,
      streakDays,
      totalStudyDays: activeDates.length,
    };
  }, [state, hardSet, masteredSet, todayDoneSet, allBiliVideos, deadVideoSet]);

  return {
    state,
    allVocab,
    builtinVocabCount,
    builtinBaseCount,
    builtinTopik4Count,
    customVocabCount,
    allDailySentences,
    vocabMap,
    allBiliVideos,
    deadVideoSet,
    hardSet,
    doneSet,
    masteredSet,
    todayDoneSet,
    todayStats,
    isDark,
    toggleDarkMode,
    toastMsg,
    showToast,
    rateWord,
    getSnapshot,
    restoreSnapshot,
    dropFromHard,
    addToHard,
    toggleWordErrorTag,
    reflowErrorTagToToday,
    importStarterHardWords,
    addWordsToTodayPlan,
    unmasterWord,
    resetMastered,
    setWordNote,
    addCustomWord,
    deleteCustomWord,
    addCustomSentence,
    deleteCustomSentence,
    setVideoResumeSec,
    toggleVideoWatched,
    setVideoNote,
    refreshDailyVideos,
    markVideoDead,
    restoreVideoAlive,
    applyVideoAuditResults,
    addCustomBiliVideo,
    toggleGrammarCompleted,
    markGrammarQuizPassed,
    toggleGrammarBookmarked,
    toggleHwVideoCompleted,
    toggleCourseVideoCompleted,
    recordExamResult,
    toggleExamWrong,
    removeExamWrong,
    toggleSentenceDone,
    toggleSentenceBookmark,
    refreshDailySentences,
    updateSettings,
    exportBackup,
    exportSyncCode,
    importBackup,
    importSyncCode,
  };
}

export type LearningStore = ReturnType<typeof useLearningStore>;
