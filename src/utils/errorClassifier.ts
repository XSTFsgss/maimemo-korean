import { VocabItem, inferVocabPos } from '../data/vocab';
import { analyzeKoreanPhonetics, PhoneticResult } from './koreanPhonetics';
import { normalizeKorean } from './tts';

export type ErrorTag = 'particle' | 'phonetics' | 'spelling' | 'polysemy' | 'meaning';

export interface ErrorTagMeta {
  id: ErrorTag;
  label: string;
  shortLabel: string;
  desc: string;
  badgeClass: string;
}

export const ERROR_TAG_LIST: ErrorTag[] = [
  'particle',
  'phonetics',
  'spelling',
  'polysemy',
  'meaning',
];

export const ERROR_TAG_META: Record<ErrorTag, ErrorTagMeta> = {
  particle: {
    id: 'particle',
    label: '助词混淆',
    shortLabel: '助词',
    desc: '에/에서、은/는/이/가 等助词或语法衔接混淆',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  },
  phonetics: {
    id: 'phonetics',
    label: '音变误差',
    shortLabel: '音变',
    desc: '连音、鼻音化、紧音化、送气化等发音与拼写不一致',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  spelling: {
    id: 'spelling',
    label: '拼写失误',
    shortLabel: '拼写',
    desc: '收音、元音或听写/默写拼写错误',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
  polysemy: {
    id: 'polysemy',
    label: '多义混淆',
    shortLabel: '多义',
    desc: '一词多义或同形词不同义项混淆（如 쓰다/사과/배）',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  meaning: {
    id: 'meaning',
    label: '词义遗忘',
    shortLabel: '遗忘',
    desc: '核心词义记忆模糊或尚不牢固',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

/**
 * Requirement 3: Automatically classify the root cause of a word mistake.
 * Produces 1–2 accurate tags (助词混淆 / 音变 / 拼写 / 多义混淆 / 词义遗忘).
 */
export function classifyWordError(opts: {
  word: VocabItem;
  mode: 'card' | 'quiz' | 'cloze' | 'dictation' | 'spell' | 'listening';
  userInput?: string;
  phonetics?: PhoneticResult | null;
}): ErrorTag[] {
  const { word, mode, userInput } = opts;
  const phon = opts.phonetics ?? analyzeKoreanPhonetics(word.korean);
  const pos = inferVocabPos(word);
  const tags = new Set<ErrorTag>();

  // 1) Particle / grammar confusion
  if (pos === 'grammar' || word.category === '基础·助词' || word.category === '语法') {
    tags.add('particle');
  }

  // 2) Polysemous sense confusion
  if (word.senseTotal && word.senseTotal > 1) {
    tags.add('polysemy');
  }

  // 3) Phonetics / sound-change trap (especially in dictation, listening, spelling)
  if (phon.changed) {
    if (mode === 'dictation' || mode === 'listening') {
      tags.add('phonetics');
    } else if ((mode === 'spell' || mode === 'cloze') && userInput) {
      const typed = normalizeKorean(userInput);
      const pron = normalizeKorean(phon.pronounced);
      // If user typed something close to the pronounced form (classic sound-change trap!)
      if (typed && pron && (typed === pron || pron.includes(typed) || typed.includes(pron))) {
        tags.add('phonetics');
      }
    }
  }

  // 4) Spelling / writing error
  if (mode === 'spell' || mode === 'dictation' || mode === 'cloze') {
    if (!tags.has('particle')) {
      tags.add('spelling');
    }
  }

  if (tags.size === 0) {
    tags.add('meaning');
  }

  return Array.from(tags);
}

/** Auto-classify TOPIK exam question mistakes into actionable error tags */
export function classifyExamQuestionError(q: {
  section?: string;
  instruction?: string;
  prompt?: string;
  explanation?: string;
  audioScript?: string;
}): ErrorTag[] {
  const text = `${q.instruction || ''} ${q.prompt || ''} ${q.explanation || ''}`;
  const tags = new Set<ErrorTag>();
  if (/助词|조사|은\/는|이\/가|을\/를|에서|으로|까지|부터|에게|한테|语法|连接词尾|-(으)|-아\/어/.test(text)) {
    tags.add('particle');
  }
  if (q.audioScript || /听力|发音|连音|音变|收音/.test(text)) {
    tags.add('phonetics');
  }
  if (/多义|反义|近义|同形/.test(text)) {
    tags.add('polysemy');
  }
  if (tags.size === 0) {
    tags.add('meaning');
  }
  return Array.from(tags);
}
