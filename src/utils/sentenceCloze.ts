import { VocabItem, getWordKey, inferVocabPos } from '../data/vocab';
import { VocabEnrichment } from '../data/vocabEnrichments';
import { cleanKorean, normalizeKorean } from './tts';

export interface SentenceClozeItem {
  /** Korean text before the blank */
  before: string;
  /** Exact blanked Korean token in the sentence (e.g. '썼어요', '에', '먹고') */
  surfaceToken: string;
  /** Korean text after the blank */
  after: string;
  /** Full authentic Korean sentence */
  fullSentence: string;
  /** Chinese translation of the sentence */
  translation: string;
  /** Dictionary form / clean word target */
  dictionaryForm: string;
  /** All accepted typed Korean answers (surface inflected form + dictionary base form) */
  acceptedAnswers: string[];
  /** Whether this cloze tests a Korean particle / grammar marker */
  isParticleCloze: boolean;
  /** Optional 4-choice Korean confusable options for quick-pick mode (e.g. 에/에서/으로/부터) */
  koreanChoices?: string[];
}

const PARTICLE_CLOZE_DISTRACTORS: Record<string, string[]> = {
  에: ['에서', '으로', '부터', '까지'],
  에서: ['에', '으로', '부터', '까지'],
  이: ['은', '을', '도', '만'],
  가: ['는', '를', '도', '만'],
  은: ['이', '을', '도', '만'],
  는: ['가', '를', '도', '만'],
  을: ['이', '은', '에', '도'],
  를: ['가', '는', '에', '도'],
  으로: ['에', '에서', '부터', '까지'],
  로: ['에', '에서', '부터', '까지'],
  와: ['하고', '에', '에서', '도'],
  과: ['하고', '에', '에서', '도'],
  하고: ['에서', '부터', '까지', '한테'],
  도: ['만', '은', '는', '에'],
  의: ['에', '에서', '은', '도'],
  부터: ['까지', '에서', '에', '으로'],
  까지: ['부터', '에서', '에', '으로'],
  한테: ['에서', '부터', '까지', '으로'],
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Generate candidate conjugated stems for a Korean verb/adjective dictionary form */
function getStemCandidates(base: string): string[] {
  const clean = cleanKorean(base).split('/')[0].trim();
  const cands = new Set<string>([clean]);

  if (clean.endsWith('하다') && clean.length > 2) {
    const root = clean.slice(0, -2);
    cands.add(root + '해');
    cands.add(root + '했');
    cands.add(root + '하');
    cands.add(root + '한');
    cands.add(root + '할');
    cands.add(root);
  } else if (clean.endsWith('다') && clean.length >= 2) {
    const stem = clean.slice(0, -1);
    cands.add(stem);
    const last = stem.charCodeAt(stem.length - 1);
    if (last >= 0xac00 && last <= 0xd7a3) {
      const code = last - 0xac00;
      const cho = Math.floor(code / 588);
      const jung = Math.floor((code % 588) / 28);
      const jong = code % 28;
      const prefix = stem.slice(0, -1);

      // ㅂ irregular (e.g. 춥다 -> 추워/추우, 가깝다 -> 가까워)
      if (jong === 17) {
        const bare = String.fromCharCode(0xac00 + cho * 588 + jung * 28);
        cands.add(prefix + bare + '워');
        cands.add(prefix + bare + '웠');
        cands.add(prefix + bare + '우');
        cands.add(prefix + bare + '운');
      }
      // ㄷ irregular (e.g. 듣다 -> 들어, 묻다 -> 물어, 걷다 -> 걸어)
      if (jong === 7) {
        const withRieul = String.fromCharCode(0xac00 + cho * 588 + jung * 28 + 8);
        cands.add(prefix + withRieul);
      }
      // ㄹ drop (e.g. 살다 -> 산/사는, 알다 -> 아는, 만들다 -> 만든)
      if (jong === 8) {
        const bare = String.fromCharCode(0xac00 + cho * 588 + jung * 28);
        const withN = String.fromCharCode(0xac00 + cho * 588 + jung * 28 + 4);
        cands.add(prefix + bare);
        cands.add(prefix + withN);
      }
      // ㅡ drop (e.g. 쓰다 -> 써/썼, 크다 -> 커/컸, 바쁘다 -> 바빠)
      if (jung === 18 && jong === 0) {
        const withEo = String.fromCharCode(0xac00 + cho * 588 + 4 * 28);
        const withEot = String.fromCharCode(0xac00 + cho * 588 + 4 * 28 + 20);
        const withA = String.fromCharCode(0xac00 + cho * 588 + 0 * 28);
        const withAt = String.fromCharCode(0xac00 + cho * 588 + 0 * 28 + 20);
        cands.add(prefix + withEo);
        cands.add(prefix + withEot);
        cands.add(prefix + withA);
        cands.add(prefix + withAt);
      }
      // 르 irregular (e.g. 모르다 -> 몰라, 부르다 -> 불러, 다르다 -> 달라)
      if (stem.endsWith('르') && stem.length >= 2) {
        const prevCh = stem.charCodeAt(stem.length - 2);
        if (prevCh >= 0xac00 && prevCh <= 0xd7a3) {
          const pCode = prevCh - 0xac00;
          const pJong = pCode % 28;
          if (pJong === 0) {
            const prevWithR = String.fromCharCode(prevCh + 8);
            const head = stem.slice(0, -2);
            cands.add(head + prevWithR + '라');
            cands.add(head + prevWithR + '랐');
            cands.add(head + prevWithR + '러');
            cands.add(head + prevWithR + '렀');
          }
        }
      }
      // 오 -> 와 / 왔 (e.g. 오다 -> 와요, 보다 -> 봐요)
      if (jung === 8 && jong === 0) {
        const wa = String.fromCharCode(0xac00 + cho * 588 + 9 * 28);
        const wat = String.fromCharCode(0xac00 + cho * 588 + 9 * 28 + 20);
        cands.add(prefix + wa);
        cands.add(prefix + wat);
      }
      // 이 -> 여 / 였 (e.g. 마시다 -> 마셔요, 걸리다 -> 걸렸어요)
      if (jung === 20 && jong === 0) {
        const yeo = String.fromCharCode(0xac00 + cho * 588 + 6 * 28);
        const yeot = String.fromCharCode(0xac00 + cho * 588 + 6 * 28 + 20);
        cands.add(prefix + yeo);
        cands.add(prefix + yeot);
      }
      // 우 -> 워 / 웠 (e.g. 배우다 -> 배워요, 세우다 -> 세웠어요)
      if (jung === 13 && jong === 0) {
        const wo = String.fromCharCode(0xac00 + cho * 588 + 14 * 28);
        const wot = String.fromCharCode(0xac00 + cho * 588 + 14 * 28 + 20);
        cands.add(prefix + wo);
        cands.add(prefix + wot);
      }
      // 아/어 contraction past tense (e.g. 가다 -> 갔, 자다 -> 잤, 서다 -> 섰)
      if (jong === 0) {
        const past = String.fromCharCode(last + 20);
        const modN = String.fromCharCode(last + 4);
        const modL = String.fromCharCode(last + 8);
        cands.add(prefix + past);
        cands.add(prefix + modN);
        cands.add(prefix + modL);
      }
    }
  }

  return Array.from(cands)
    .filter((c) => c.length >= 1)
    .sort((a, b) => b.length - a.length);
}

/**
 * Requirement 4: Build an interactive Korean example-sentence cloze card.
 * Blanks out the exact surface token in the example sentence and prepares both
 * typed answer grading (accepting inflected surface OR dictionary form) and optional 4-choice Korean options.
 */
export function buildSentenceCloze(
  word: VocabItem,
  enrichment: VocabEnrichment | null,
  allVocab: VocabItem[]
): SentenceClozeItem | null {
  const exKr = enrichment?.exKr || word.senseExKr;
  const exCn = enrichment?.exCn || word.senseExCn;
  if (!exKr || !exCn) return null;

  const isParticle = inferVocabPos(word) === 'grammar' && !word.korean.startsWith('-');
  const dictionaryForm = cleanKorean(word.korean).split('/')[0].trim();

  // 1) Explicit curated cloze target (highest precision for polysemous sense cards!)
  const explicit = enrichment?.clozeTarget || word.senseClozeTarget;
  if (explicit && exKr.includes(explicit)) {
    const pos = exKr.indexOf(explicit);
    const before = exKr.slice(0, pos);
    const after = exKr.slice(pos + explicit.length);
    const accepted = Array.from(new Set([explicit, dictionaryForm]));
    return {
      before,
      surfaceToken: explicit,
      after,
      fullSentence: exKr,
      translation: exCn,
      dictionaryForm,
      acceptedAnswers: accepted,
      isParticleCloze: isParticle,
      koreanChoices: buildKoreanChoices(word, explicit, isParticle, allVocab),
    };
  }

  // 2) Particle / slash-pair matching (e.g., 이/가, 은/는, 을/를, 으로/로, 에, 에서, 부터, 까지)
  if (isParticle) {
    const variants = word.korean
      .split('/')
      .map((v) => v.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
    for (const v of variants) {
      // Match particle attached to the end of a Hangul word (before space or punctuation)
      const re = new RegExp(`([가-힣]+)(${v})(?=[\\s.,?!]|$)`);
      const m = re.exec(exKr);
      if (m) {
        const start = m.index + m[1].length;
        const end = start + m[2].length;
        return {
          before: exKr.slice(0, start),
          surfaceToken: m[2],
          after: exKr.slice(end),
          fullSentence: exKr,
          translation: exCn,
          dictionaryForm: m[2],
          acceptedAnswers: [m[2]],
          isParticleCloze: true,
          koreanChoices: buildKoreanChoices(word, m[2], true, allVocab),
        };
      }
    }
  }

  // 3) Smart Korean word/stem token match inside exKr
  const tokens = exKr.split(/(\s+)/);
  const stems = getStemCandidates(word.korean);
  let matchedOffset = -1;
  let matchedSurface = '';

  let cursor = 0;
  for (const seg of tokens) {
    if (!/^\s+$/.test(seg) && seg.length > 0) {
      const stripped = seg.replace(/[.,?!~"'“”‘’]+$/, '');
      for (const st of stems) {
        if (st.length === 1 && stripped.length > 3) continue;
        if (
          stripped === st ||
          stripped.startsWith(st) ||
          (st.length >= 2 && stripped.includes(st))
        ) {
          matchedOffset = cursor;
          matchedSurface = stripped;
          break;
        }
      }
      if (matchedOffset !== -1) break;
    }
    cursor += seg.length;
  }

  if (matchedOffset !== -1 && matchedSurface) {
    const accepted = Array.from(new Set([matchedSurface, dictionaryForm]));
    return {
      before: exKr.slice(0, matchedOffset),
      surfaceToken: matchedSurface,
      after: exKr.slice(matchedOffset + matchedSurface.length),
      fullSentence: exKr,
      translation: exCn,
      dictionaryForm,
      acceptedAnswers: accepted,
      isParticleCloze: false,
      koreanChoices: buildKoreanChoices(word, matchedSurface, false, allVocab),
    };
  }

  return null;
}

function buildKoreanChoices(
  target: VocabItem,
  surfaceToken: string,
  isParticle: boolean,
  allVocab: VocabItem[]
): string[] {
  if (isParticle && PARTICLE_CLOZE_DISTRACTORS[surfaceToken]) {
    const dist = PARTICLE_CLOZE_DISTRACTORS[surfaceToken].slice(0, 3);
    return shuffle([surfaceToken, ...dist]);
  }
  const targetPos = inferVocabPos(target);
  const targetKey = getWordKey(target);
  const targetLevel = target.level || 'BASE';
  const pool = shuffle(
    allVocab.filter(
      (w) =>
        getWordKey(w) !== targetKey &&
        w.korean !== target.korean &&
        inferVocabPos(w) === targetPos &&
        (w.level || 'BASE') === targetLevel &&
        !w.korean.includes('/')
    )
  );
  const picks: string[] = [];
  const used = new Set<string>([cleanKorean(target.korean), surfaceToken]);
  for (const w of pool) {
    if (picks.length >= 3) break;
    const k = cleanKorean(w.korean).split('/')[0].trim();
    if (!k || used.has(k)) continue;
    used.add(k);
    picks.push(k);
  }
  return shuffle([cleanKorean(target.korean).split('/')[0].trim(), ...picks]);
}

export function checkClozeAnswer(cloze: SentenceClozeItem, userInput: string): boolean {
  const norm = normalizeKorean(userInput);
  if (!norm) return false;
  return cloze.acceptedAnswers.some((ans) => normalizeKorean(ans) === norm);
}
