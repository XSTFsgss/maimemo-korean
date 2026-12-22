import { ALL_GRAMMAR_LESSONS, GrammarLesson } from './grammar';
import { VocabItem } from './vocab';
import { analyzeKoreanPhonetics } from '../utils/koreanPhonetics';

/**
 * Curated Word -> Grammar Lesson ID mapping for bidirectional Word <-> Grammar jumps.
 */
const EXPLICIT_WORD_TO_GRAMMAR: Record<string, string[]> = {
  // Particles & sentence foundations (Module 1)
  '이/가': ['g1-2'],
  '은/는': ['g1-2'],
  '을/를': ['g1-3'],
  '에': ['g1-4'],
  '에서': ['g1-4', 'g1-8'],
  '의': ['g1-5'],
  '와/과': ['g1-6'],
  '하고': ['g1-6'],
  '도': ['g1-7'],
  '부터': ['g1-8'],
  '까지': ['g1-8'],
  '으로/로': ['g1-9'],
  '한테': ['g1-4'],
  '이다': ['g1-1'],
  '아니다': ['g1-10', 'g1-1'],
  '있다': ['g1-4', 'g2-3'],
  '없다': ['g1-10', 'g3-3'],
  '오늘 식사는 김치찌개입니다': ['g1-1', 'g1-2'],

  // Tense, connection, cause, condition (Module 2)
  '-ㄹ 거예요': ['g2-2'],
  '-고 있었어요': ['g2-3', 'g2-1'],
  '-아서/-어서': ['g2-4', 'g2-8'],
  '-(으)니까': ['g2-8'],
  '왜냐하면': ['g2-8'],
  '그래서': ['g2-8'],
  '전': ['g2-5'],
  '후': ['g2-5'],
  '만약': ['g2-9'],
  '하지만': ['g2-10'],
  '그런데': ['g5-1', 'g2-10'],
  '그리고': ['g2-4'],
  '-마다': ['g1-8'],

  // Desires, requests, politeness (Module 3)
  '-고 싶다': ['g3-1'],
  '기다려 주세요': ['g3-5'],
  '도와주세요': ['g3-5'],
  '깎아 주세요': ['g3-5'],
  '포장해 주세요': ['g3-5'],
  '계산해 주세요': ['g3-5'],
  '다시 말씀해 주세요': ['g3-5', 'g8-1'],
  '천천히 말해 주세요': ['g3-5'],
  '편하신 대로 해 주세요': ['g3-5', 'g8-1'],
  '안녕하세요': ['g3-6', 'g1-1'],
  '안녕히 가세요': ['g3-6', 'g8-1'],
  '안녕히 계세요': ['g3-6', 'g8-1'],
  '조심하세요': ['g3-6'],
  '어서 오세요': ['g3-6'],
  '또 오세요': ['g3-6'],
  '맛있게 드세요': ['g3-6', 'g8-1'],
  '-ㄹ까요?': ['g3-7'],
  '뭐 드릴까요?': ['g3-7', 'g8-1'],

  // Modifiers & auxiliary verbs (Module 4)
  '입어 보다': ['g4-4'],
  '버리다': ['g4-7'],
  '처음': ['g4-5'],

  // Honorifics (Module 8-1)
  '드시다': ['g8-1', 'g3-6'],
  '먹다': ['g8-1'],
  '마시다': ['g8-1'],
  '자다': ['g8-1'],
  '말하다': ['g8-1'],
  '주다': ['g8-1', 'g3-5'],
  '묻다': ['g8-9', 'g8-1'],
  '저': ['g8-1', 'g1-1'],
  '선생님': ['g8-1'],
  '님': ['g8-1'],
  '씨': ['g8-1'],
  '감사합니다': ['g1-1', 'g8-6'],
  '죄송합니다': ['g1-1', 'g8-6'],
  '잘 먹겠습니다': ['g1-1', 'g8-4'],
  '잘 먹었습니다': ['g2-1', 'g8-4'],
  '처음 뵙겠습니다': ['g8-1', 'g1-1'],
  '잘 부탁드립니다': ['g8-1', 'g1-1'],

  // Numbers & counters (Module 8-8)
  '하나': ['g8-8'],
  '둘': ['g8-8'],
  '셋': ['g8-8'],
  '넷': ['g8-8'],
  '다섯': ['g8-8'],
  '여섯': ['g8-8'],
  '일곱': ['g8-8'],
  '여덟': ['g8-8'],
  '아홉': ['g8-8'],
  '열': ['g8-8'],
  '스물': ['g8-8'],
  '영': ['g8-8'],
  '백': ['g8-8'],
  '천': ['g8-8'],
  '만': ['g8-8'],
  '개': ['g8-8'],
  '명': ['g8-8'],
  '권': ['g8-8'],
  '잔': ['g8-8'],
  '병': ['g8-8'],
  '장': ['g8-8'],
  '마리': ['g8-8'],
  '대': ['g8-8'],
  '살': ['g8-8'],
  '시': ['g8-8'],
  '분': ['g8-8'],
  '하루': ['g8-8'],
  '이틀': ['g8-8'],
  '사흘': ['g8-8'],

  // Irregular predicates: ㅂ / ㄷ / ㅅ (Module 8-9)
  '덥다': ['g8-9'],
  '춥다': ['g8-9'],
  '맵다': ['g8-9'],
  '쉽다': ['g8-9'],
  '어렵다': ['g8-9'],
  '가깝다': ['g8-9'],
  '무겁다': ['g8-9'],
  '가볍다': ['g8-9'],
  '더럽다': ['g8-9'],
  '즐겁다': ['g8-9'],
  '새롭다': ['g8-9'],
  '싱겁다': ['g8-9'],
  '걷다': ['g8-9'],
  '듣다': ['g8-9'],
  '도와주다': ['g8-9', 'g3-5'],

  // Irregular predicates: 르 / 으 / ㅎ / ㄹ (Module 8-10)
  '모르다': ['g8-10'],
  '다르다': ['g8-10'],
  '빠르다': ['g8-10'],
  '아프다': ['g8-10'],
  '바쁘다': ['g8-10'],
  '예쁘다': ['g8-10'],
  '배고프다': ['g8-10'],
  '기쁘다': ['g8-10'],
  '슬프다': ['g8-10'],
  '쓰다': ['g8-10'],
  '열다': ['g8-10'],
  '살다': ['g8-10'],
  '만들다': ['g8-10'],
  '길다': ['g8-10'],
  '멀다': ['g8-10'],
  '놀다': ['g8-10'],
  '불다': ['g8-10'],
  '팔다': ['g8-10'],
  '알다': ['g8-10'],
  '달다': ['g8-10'],
  '어울리다': ['g8-2'],

  // TOPIK 4 discourse & grammar-related words
  '반면': ['g5-9'],
  '덕분': ['g5-8'],
  '탓하다': ['g5-7'],
  '불구하다': ['g7-9'],
  '대신하다': ['g7-10'],
};

const GRAMMAR_BY_ID = new Map<string, GrammarLesson>(
  ALL_GRAMMAR_LESSONS.map((l) => [l.id, l])
);

/**
 * Get up to 3 relevant GrammarLessons for a given Korean word
 * (combining explicit curated links + phonological rule links).
 */
export function getRelatedGrammarLessons(korean: string): GrammarLesson[] {
  const ids = new Set<string>(EXPLICIT_WORD_TO_GRAMMAR[korean] || []);

  // Also link phonological grammar lessons when sound-change rules apply
  const phon = analyzeKoreanPhonetics(korean);
  if (phon.changed) {
    if (phon.rules.some((r) => r.includes('鼻音'))) ids.add('g8-6');
    else if (phon.rules.some((r) => r.includes('流音') || r.includes('腭音'))) ids.add('g8-7');
    else if (phon.rules.some((r) => r.includes('送气') || r.includes('ㅎ'))) ids.add('g8-5');
    else if (phon.rules.some((r) => r.includes('连音') || r.includes('紧音'))) ids.add('g8-4');
  }

  const out: GrammarLesson[] = [];
  for (const id of ids) {
    const lesson = GRAMMAR_BY_ID.get(id);
    if (lesson) out.push(lesson);
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * Reverse lookup: find up to 8 relevant vocabulary items linked to a GrammarLesson.
 */
export function getRelatedVocabForGrammar(
  lessonId: string,
  allVocab: VocabItem[]
): VocabItem[] {
  const matchedKeys = new Set<string>();
  for (const [kr, ids] of Object.entries(EXPLICIT_WORD_TO_GRAMMAR)) {
    if (ids.includes(lessonId)) matchedKeys.add(kr);
  }
  const direct = allVocab.filter((w) => matchedKeys.has(w.korean));
  if (direct.length >= 4) return direct.slice(0, 8);

  // Supplement for phonology lessons or general lessons by matching highlight tokens
  const lesson = GRAMMAR_BY_ID.get(lessonId);
  if (!lesson) return direct;

  const extras: VocabItem[] = [];
  const seen = new Set(direct.map((w) => w.korean));
  const exampleBlob = lesson.examples.map((e) => e.kr).join(' ');

  for (const w of allVocab) {
    if (seen.has(w.korean) || w.korean.length < 2) continue;
    const stem = w.korean.replace(/다$/, '');
    if (stem.length >= 2 && exampleBlob.includes(stem)) {
      seen.add(w.korean);
      extras.push(w);
      if (direct.length + extras.length >= 8) break;
    }
  }
  return [...direct, ...extras].slice(0, 8);
}
