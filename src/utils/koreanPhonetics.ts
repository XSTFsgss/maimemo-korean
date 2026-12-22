/**
 * Korean Phonology (표준발음법) Analyzer & Spelling Diff Utilities
 * Computes natural Korean spoken pronunciation when sound changes apply,
 * plus Hangul syllable diffing and progressive spelling hints.
 */

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

// 19 initial consonants (초성)
export const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

// 21 medial vowels (중성)
const JUNGSEONG = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ',
  'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
] as const;

// 28 final consonants (종성, index 0 = none)
const JONGSEONG = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ',
  'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

const CHO_IDX: Record<string, number> = Object.fromEntries(
  CHOSEONG.map((c, i) => [c, i])
);
const JONG_IDX: Record<string, number> = Object.fromEntries(
  JONGSEONG.map((c, i) => [c, i])
);

interface Syllable {
  isHangul: boolean;
  raw: string;
  cho: number;
  jung: number;
  jong: number;
}

export function isHangulSyllable(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= HANGUL_START && code <= HANGUL_END;
}

function decomposeChar(ch: string): Syllable {
  const code = ch.charCodeAt(0);
  if (code < HANGUL_START || code > HANGUL_END) {
    return { isHangul: false, raw: ch, cho: -1, jung: -1, jong: -1 };
  }
  const offset = code - HANGUL_START;
  const cho = Math.floor(offset / 588);
  const jung = Math.floor((offset % 588) / 28);
  const jong = offset % 28;
  return { isHangul: true, raw: ch, cho, jung, jong };
}

function composeSyllable(s: Syllable): string {
  if (!s.isHangul) return s.raw;
  return String.fromCharCode(HANGUL_START + s.cho * 588 + s.jung * 28 + s.jong);
}

export interface PhoneticResult {
  written: string;
  pronounced: string;
  changed: boolean;
  rules: string[];
}

/** High-frequency irregular / compound overrides based on Standard Korean Pronunciation */
const PHONETIC_OVERRIDES: Record<string, { pronounced: string; rules: string[] }> = {
  '맛있다': { pronounced: '마싣따 / 마딛따', rules: ['连音化', '紧音化'] },
  '맛없다': { pronounced: '마덥따', rules: ['收音代表音', '连音化', '紧音化'] },
  '여덟': { pronounced: '여덜', rules: ['双收音简化'] },
  '읽다': { pronounced: '익따', rules: ['双收音简化', '紧音化'] },
  '읽어요': { pronounced: '일거요', rules: ['双收音连音'] },
  '끓이다': { pronounced: '끄리다', rules: ['ㅎ脱落', '连音化'] },
  '벚꽃': { pronounced: '벋꼳', rules: ['收音代表音', '紧音化'] },
  '깎아 주세요': { pronounced: '까까 주세요', rules: ['连音化'] },
  '효과': { pronounced: '효꽈', rules: ['紧音化'] },
  '사건': { pronounced: '사껀', rules: ['紧音化'] },
  '성격': { pronounced: '성껵', rules: ['紧音化'] },
  '조건': { pronounced: '조껀', rules: ['紧音化'] },
  '발전': { pronounced: '발쩐', rules: ['ㄹ后紧音化'] },
  '결정': { pronounced: '결쩡', rules: ['ㄹ后紧音化'] },
  '갈등': { pronounced: '갈뜽', rules: ['ㄹ后紧音化'] },
  '결과': { pronounced: '결꽈', rules: ['ㄹ后紧音化'] },
  '불법': { pronounced: '불뻡', rules: ['ㄹ后紧音化'] },
  '실수': { pronounced: '실쑤', rules: ['ㄹ后紧音化'] },
  '월세': { pronounced: '월쎄', rules: ['ㄹ后紧音化'] },
  '일시불': { pronounced: '일씨불', rules: ['ㄹ后紧音化'] },
  '출발': { pronounced: '출발', rules: [] },
  '한자': { pronounced: '한짜', rules: ['紧音化'] },
  '물가': { pronounced: '물까', rules: ['紧音化'] },
  '물건': { pronounced: '물건', rules: [] },
  '숫자': { pronounced: '숟짜', rules: ['收音代表音', '紧音化'] },
  '깻잎': { pronounced: '깬닙', rules: ['ㄴ添加', '鼻音化'] },
  '나뭇잎': { pronounced: '나문닙', rules: ['ㄴ添加', '鼻音化'] },
  '색연필': { pronounced: '생년필', rules: ['ㄴ添加', '鼻音化'] },
  '식용유': { pronounced: '시굥뉴', rules: ['连音化', 'ㄴ添加'] },
  '한국어': { pronounced: '한구거', rules: ['连音化'] },
  '화장실이 어디예요?': { pronounced: '화장시리 어디예요', rules: ['连音化'] },
  '잘 먹겠습니다': { pronounced: '잘 먹껟씀니다', rules: ['紧音化', '鼻音化'] },
  '잘 먹었습니다': { pronounced: '잘 머걷씀니다', rules: ['连音化', '紧音化', '鼻音化'] },
  '처음 뵙겠습니다': { pronounced: '처음 뷥껟씀니다', rules: ['紧音化', '鼻音化'] },
  '감사합니다': { pronounced: '감사함니다', rules: ['鼻音化'] },
  '죄송합니다': { pronounced: '죄송함니다', rules: ['鼻音化'] },
  '축하합니다': { pronounced: '추카함니다', rules: ['送气化', '鼻音化'] },
  '잘 부탁드립니다': { pronounced: '잘 부탁뜨림니다', rules: ['紧音化', '鼻音化'] },
  '수고하셨습니다': { pronounced: '수고하셛씀니다', rules: ['收音代表音', '紧音化', '鼻音化'] },
  '편하신 대로 해 주세요': { pronounced: '펴나신 대로 해 주세요', rules: ['ㅎ弱化'] },
  '오늘 식사는 김치찌개입니다': { pronounced: '오늘 식싸는 김치찌개임니다', rules: ['紧音化', '鼻音化'] },
  '드시다': { pronounced: '드시다', rules: [] },
  '앉다': { pronounced: '안따', rules: ['双收音简化', '紧音化'] },
  '없다': { pronounced: '업따', rules: ['双收音简化', '紧音化'] },
  '넓다': { pronounced: '널따', rules: ['双收音简化', '紧音化'] },
  '짧다': { pronounced: '짤따', rules: ['双收音简化', '紧音化'] },
  '신발': { pronounced: '신발', rules: [] },
  '횡단보도': { pronounced: '횡단보도', rules: [] },
  '어떻게': { pronounced: '어떠케', rules: ['送气化'] },
  '그렇지만': { pronounced: '그러치만', rules: ['送气化'] },
  '많이': { pronounced: '마니', rules: ['ㅎ脱落', '连音化'] },
  '같이': { pronounced: '가치', rules: ['腭音化'] },
  '같이(함께)': { pronounced: '가치', rules: ['腭音化'] },
  '괜찮아요': { pronounced: '괜차나요', rules: ['ㅎ脱落', '连音化'] },
  '좋아하다': { pronounced: '조아하다', rules: ['ㅎ脱落'] },
  '전화하다': { pronounced: '저놔하다', rules: ['ㅎ弱化'] },
  '생신': { pronounced: '생신', rules: [] },
  '의사': { pronounced: '의사 / 으사', rules: ['ㅢ读音'] },
  '민주주의': { pronounced: '민주주의 / 민주주이', rules: ['非首音节ㅢ→이'] },
  '회의': { pronounced: '회의 / 회이', rules: ['非首音节ㅢ→이'] },
  '여덟 살': { pronounced: '여덜 쌀', rules: ['双收音简化', '紧音化'] },
  '입학': { pronounced: '이팍', rules: ['送气化'] },
  '백화점': { pronounced: '배콰점', rules: ['送气化'] },
  '독립': { pronounced: '동닙', rules: ['鼻音化'] },
  '국립': { pronounced: '궁닙', rules: ['鼻音化'] },
  '협력': { pronounced: '혐녁', rules: ['鼻音化'] },
  '입력': { pronounced: '임녁', rules: ['鼻音化'] },
  '생산력': { pronounced: '생산녁', rules: ['鼻音化'] },
  '의견란': { pronounced: '의견난', rules: ['鼻音化'] },
};

// Map double batchim -> [stay, move] when followed by vowel (ㅇ)
const DOUBLE_BATCHIM_SPLIT: Record<string, [string, string]> = {
  'ㄳ': ['ㄱ', 'ㅆ'],
  'ㄵ': ['ㄴ', 'ㅈ'],
  'ㄶ': ['ㄴ', 'ㅎ'],
  'ㄺ': ['ㄹ', 'ㄱ'],
  'ㄻ': ['ㄹ', 'ㅁ'],
  'ㄼ': ['ㄹ', 'ㅂ'],
  'ㄽ': ['ㄹ', 'ㅆ'],
  'ㄾ': ['ㄹ', 'ㅌ'],
  'ㄿ': ['ㄹ', 'ㅍ'],
  'ㅀ': ['ㄹ', 'ㅎ'],
  'ㅄ': ['ㅂ', 'ㅆ'],
};

// Representative 7 final consonants (받침 대표음) when before consonant or word end
const CODA_NEUTRALIZE: Record<string, string> = {
  '': '',
  'ㄱ': 'ㄱ', 'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄱ',
  'ㄴ': 'ㄴ', 'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ',
  'ㄷ': 'ㄷ', 'ㅌ': 'ㄷ', 'ㅅ': 'ㄷ', 'ㅆ': 'ㄷ', 'ㅈ': 'ㄷ', 'ㅊ': 'ㄷ', 'ㅎ': 'ㄷ',
  'ㄹ': 'ㄹ', 'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ',
  'ㅁ': 'ㅁ', 'ㄻ': 'ㅁ',
  'ㅂ': 'ㅂ', 'ㅍ': 'ㅂ', 'ㅄ': 'ㅂ', 'ㄿ': 'ㅂ',
  'ㅇ': 'ㅇ',
};

const ASPIRATE_MAP: Record<string, string> = {
  'ㄱ': 'ㅋ',
  'ㄷ': 'ㅌ',
  'ㅂ': 'ㅍ',
  'ㅈ': 'ㅊ',
};

const TENSE_MAP: Record<string, string> = {
  'ㄱ': 'ㄲ',
  'ㄷ': 'ㄸ',
  'ㅂ': 'ㅃ',
  'ㅅ': 'ㅆ',
  'ㅈ': 'ㅉ',
};

function analyzeWordChunk(chunk: string): { text: string; rules: string[] } {
  const syms = Array.from(chunk).map(decomposeChar);
  const rules = new Set<string>();

  // Pass 1: Adjacent syllable interactions
  for (let i = 0; i < syms.length - 1; i++) {
    const a = syms[i];
    const b = syms[i + 1];
    if (!a.isHangul || !b.isHangul || a.jong === 0) continue;

    const jongChar = JONGSEONG[a.jong];
    const nextCho = CHOSEONG[b.cho];
    const nextJung = JUNGSEONG[b.jung];

    // 1. Palatalization (구개음화): ㄷ/ㅌ + 이/여/히
    if ((jongChar === 'ㄷ' || jongChar === 'ㅌ') && nextCho === 'ㅇ' && (nextJung === 'ㅣ' || nextJung === 'ㅕ')) {
      a.jong = 0;
      b.cho = CHO_IDX[jongChar === 'ㄷ' ? 'ㅈ' : 'ㅊ'];
      rules.add('腭音化');
      continue;
    }
    if (jongChar === 'ㄷ' && nextCho === 'ㅎ' && (nextJung === 'ㅣ' || nextJung === 'ㅕ')) {
      a.jong = 0;
      b.cho = CHO_IDX['ㅊ'];
      rules.add('腭音化');
      continue;
    }

    // 2. Aspiration with ㅎ (거센소리되기)
    if ((jongChar === 'ㅎ' || jongChar === 'ㄶ' || jongChar === 'ㅀ') && ASPIRATE_MAP[nextCho]) {
      a.jong = jongChar === 'ㄶ' ? JONG_IDX['ㄴ'] : jongChar === 'ㅀ' ? JONG_IDX['ㄹ'] : 0;
      b.cho = CHO_IDX[ASPIRATE_MAP[nextCho]];
      rules.add('送气化');
      continue;
    }
    if (nextCho === 'ㅎ') {
      const rep = CODA_NEUTRALIZE[jongChar];
      if (jongChar === 'ㄱ' || jongChar === 'ㅋ' || jongChar === 'ㄲ' || jongChar === 'ㄺ') {
        a.jong = jongChar === 'ㄺ' ? JONG_IDX['ㄹ'] : 0;
        b.cho = CHO_IDX['ㅋ'];
        rules.add('送气化');
        continue;
      }
      if (jongChar === 'ㄷ' || jongChar === 'ㅌ' || jongChar === 'ㅅ' || jongChar === 'ㅈ' || jongChar === 'ㅊ') {
        a.jong = 0;
        b.cho = CHO_IDX[jongChar === 'ㅈ' || jongChar === 'ㅊ' ? 'ㅊ' : 'ㅌ'];
        rules.add('送气化');
        continue;
      }
      if (jongChar === 'ㅂ' || jongChar === 'ㅍ' || jongChar === 'ㄼ') {
        a.jong = jongChar === 'ㄼ' ? JONG_IDX['ㄹ'] : 0;
        b.cho = CHO_IDX['ㅍ'];
        rules.add('送气化');
        continue;
      }
      if (rep === 'ㄱ' || rep === 'ㄷ' || rep === 'ㅂ') {
        a.jong = 0;
        b.cho = CHO_IDX[ASPIRATE_MAP[rep]];
        rules.add('送气化');
        continue;
      }
    }

    // 3. ㅎ deletion before vowel (ㅎ 탈락)
    if (nextCho === 'ㅇ' && (jongChar === 'ㅎ' || jongChar === 'ㄶ' || jongChar === 'ㅀ')) {
      if (jongChar === 'ㅎ') {
        a.jong = 0;
        rules.add('ㅎ脱落');
      } else if (jongChar === 'ㄶ') {
        a.jong = 0;
        b.cho = CHO_IDX['ㄴ'];
        rules.add('ㅎ脱落');
        rules.add('连音化');
      } else {
        a.jong = 0;
        b.cho = CHO_IDX['ㄹ'];
        rules.add('ㅎ脱落');
        rules.add('连音化');
      }
      continue;
    }

    // 4. Liaison (연음): consonant coda + vowel-initial ㅇ
    if (nextCho === 'ㅇ' && jongChar !== 'ㅇ') {
      if (DOUBLE_BATCHIM_SPLIT[jongChar]) {
        const [stay, move] = DOUBLE_BATCHIM_SPLIT[jongChar];
        a.jong = JONG_IDX[stay];
        b.cho = CHO_IDX[move];
        rules.add('双收音连音');
      } else if (CHO_IDX[jongChar] !== undefined) {
        a.jong = 0;
        b.cho = CHO_IDX[jongChar];
        rules.add('连音化');
      }
      continue;
    }

    // Neutralize coda before any other consonant
    const rep = CODA_NEUTRALIZE[jongChar];
    if (rep !== jongChar) {
      a.jong = JONG_IDX[rep];
      if (DOUBLE_BATCHIM_SPLIT[jongChar]) {
        rules.add('双收音简化');
      } else if (jongChar !== 'ㅎ') {
        rules.add('收音代表音');
      }
    }

    const curJong = JONGSEONG[a.jong];

    // 5. Liquidization (유음화): ㄴ+ㄹ or ㄹ+ㄴ -> ㄹ+ㄹ
    if ((curJong === 'ㄴ' && nextCho === 'ㄹ') || (curJong === 'ㄹ' && nextCho === 'ㄴ')) {
      a.jong = JONG_IDX['ㄹ'];
      b.cho = CHO_IDX['ㄹ'];
      rules.add('流音化');
      continue;
    }

    // 6. Nasalization (비음화)
    if ((curJong === 'ㄱ' || curJong === 'ㄷ' || curJong === 'ㅂ') && (nextCho === 'ㄴ' || nextCho === 'ㅁ')) {
      const nasal = curJong === 'ㄱ' ? 'ㅇ' : curJong === 'ㄷ' ? 'ㄴ' : 'ㅁ';
      a.jong = JONG_IDX[nasal];
      rules.add('鼻音化');
      continue;
    }
    if ((curJong === 'ㅁ' || curJong === 'ㅇ') && nextCho === 'ㄹ') {
      b.cho = CHO_IDX['ㄴ'];
      rules.add('鼻音化');
      continue;
    }
    if ((curJong === 'ㄱ' || curJong === 'ㅂ') && nextCho === 'ㄹ') {
      a.jong = JONG_IDX[curJong === 'ㄱ' ? 'ㅇ' : 'ㅁ'];
      b.cho = CHO_IDX['ㄴ'];
      rules.add('鼻音化');
      continue;
    }

    // 7. Tensification (경음화): obstruent coda (ㄱ/ㄷ/ㅂ) + ㄱ/ㄷ/ㅂ/ㅅ/ㅈ
    if ((curJong === 'ㄱ' || curJong === 'ㄷ' || curJong === 'ㅂ') && TENSE_MAP[nextCho]) {
      b.cho = CHO_IDX[TENSE_MAP[nextCho]];
      rules.add('紧音化');
      continue;
    }
    // ㅎ + ㅅ -> ㅆ
    if (jongChar === 'ㅎ' && nextCho === 'ㅅ') {
      a.jong = 0;
      b.cho = CHO_IDX['ㅆ'];
      rules.add('紧音化');
      continue;
    }
  }

  // Pass 2: Neutralize word-final coda
  const last = syms[syms.length - 1];
  if (last && last.isHangul && last.jong > 0) {
    const j = JONGSEONG[last.jong];
    const rep = CODA_NEUTRALIZE[j];
    if (rep !== j) {
      last.jong = JONG_IDX[rep];
      rules.add(DOUBLE_BATCHIM_SPLIT[j] ? '双收音简化' : '收音代表音');
    }
  }

  return {
    text: syms.map(composeSyllable).join(''),
    rules: Array.from(rules),
  };
}

/**
 * Compute natural Korean pronunciation for a word/phrase.
 * Only flags `changed = true` when spoken form differs from written form.
 */
export function analyzeKoreanPhonetics(koreanRaw: string): PhoneticResult {
  const cleaned = koreanRaw
    .replace(/\[.*?\]/g, '')
    .replace(/\(.*?\)/g, '')
    .trim();

  if (PHONETIC_OVERRIDES[koreanRaw]) {
    const ov = PHONETIC_OVERRIDES[koreanRaw];
    return {
      written: cleaned,
      pronounced: ov.pronounced,
      changed: ov.pronounced !== cleaned && ov.rules.length > 0,
      rules: ov.rules,
    };
  }
  if (PHONETIC_OVERRIDES[cleaned]) {
    const ov = PHONETIC_OVERRIDES[cleaned];
    return {
      written: cleaned,
      pronounced: ov.pronounced,
      changed: ov.pronounced !== cleaned && ov.rules.length > 0,
      rules: ov.rules,
    };
  }

  // Grammar patterns starting with '-' or containing '/' aren't standalone phonetic words
  if (!cleaned || cleaned.startsWith('-') || cleaned.includes('/')) {
    return { written: cleaned, pronounced: cleaned, changed: false, rules: [] };
  }

  const parts = cleaned.split(/\s+/);
  const allRules = new Set<string>();
  const outParts = parts.map((p) => {
    const res = analyzeWordChunk(p);
    res.rules.forEach((r) => allRules.add(r));
    return res.text;
  });

  const pronounced = outParts.join(' ');
  const changed = pronounced !== cleaned && allRules.size > 0;
  return {
    written: cleaned,
    pronounced,
    changed,
    rules: Array.from(allRules),
  };
}

// ==================== SPELLING MODE HELPERS ====================

export function extractPrimarySpellTarget(koreanRaw: string): string {
  return koreanRaw
    .replace(/\[.*?\]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[?？!！.。]/g, '')
    .split('/')[0]
    .trim();
}

/** Progressive hint string for Korean spelling mode */
export function buildSpellingHint(
  koreanRaw: string,
  level: 1 | 2 | 3
): { label: string; text: string } {
  const target = extractPrimarySpellTarget(koreanRaw);
  const chars = Array.from(target);

  if (level === 1) {
    // Syllable count blanks (e.g. "_ _ _")
    const count = chars.filter((c) => c !== ' ').length;
    const blanks = chars.map((c) => (c === ' ' ? '   ' : '＿')).join(' ');
    return {
      label: `音节数提示（共 ${count} 字）`,
      text: blanks,
    };
  }

  if (level === 2) {
    // Reveal first character + blanks (e.g. "버 ＿ ＿")
    let revealed = false;
    const masked = chars
      .map((c) => {
        if (c === ' ') return '   ';
        if (!revealed) {
          revealed = true;
          return c;
        }
        return '＿';
      })
      .join(' ');
    return {
      label: '首音节提示',
      text: masked,
    };
  }

  // Level 3: Reveal Choseong (initial consonants) for every Hangul syllable!
  const chos = chars
    .map((c) => {
      if (c === ' ') return '   ';
      const s = decomposeChar(c);
      if (s.isHangul) return CHOSEONG[s.cho];
      return c;
    })
    .join(' ');
  return {
    label: '全词声母（初声）提示',
    text: chos,
  };
}

export interface SyllableDiffCell {
  expected: string;
  actual: string | null;
  status: 'match' | 'wrong' | 'missing';
}

/** Character-by-character syllable diff so learners see exactly which Hangul syllable missed */
export function diffKoreanSpelling(
  koreanRaw: string,
  userInput: string
): {
  cells: SyllableDiffCell[];
  extraChars: string[];
  matchedCount: number;
  totalCount: number;
} {
  const target = extractPrimarySpellTarget(koreanRaw)
    .normalize('NFC')
    .replace(/\s+/g, '');
  const actual = userInput
    .normalize('NFC')
    .replace(/[\s?？!！.。,，]/g, '');

  const tChars = Array.from(target);
  const aChars = Array.from(actual);

  const cells: SyllableDiffCell[] = tChars.map((exp, idx) => {
    const act = idx < aChars.length ? aChars[idx] : null;
    if (act === null) {
      return { expected: exp, actual: null, status: 'missing' };
    }
    return {
      expected: exp,
      actual: act,
      status: exp === act ? 'match' : 'wrong',
    };
  });

  const extraChars = aChars.length > tChars.length ? aChars.slice(tChars.length) : [];
  const matchedCount = cells.filter((c) => c.status === 'match').length;

  return {
    cells,
    extraChars,
    matchedCount,
    totalCount: tChars.length,
  };
}
