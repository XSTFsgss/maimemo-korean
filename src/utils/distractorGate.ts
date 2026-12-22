import { VocabItem, VocabPos, getWordKey, inferVocabPos } from '../data/vocab';

/**
 * Curated near-synonym & confusable Korean clusters.
 * Items within the same cluster are prioritized as Tier-1 distractors
 * so learners truly distinguish confusable particles (에/에서, 은/는/이/가),
 * honorifics (먹다/드시다), wearing verbs (입다/신다/쓰다#2/벗다), and TOPIK near-synonyms.
 */
const CONFUSABLE_GROUPS: string[][] = [
  // Core Korean particles — must ALWAYS compete against each other!
  ['이/가', '은/는', '을/를', '에', '에서', '으로/로', '와/과', '하고', '도', '의', '부터', '까지', '한테'],
  // Core grammar endings
  ['-마다', '-(으)니까', '-아서/-어서', '-고 있었어요', '-ㄹ까요?', '-ㄹ 거예요', '-고 싶다'],
  // Honorific titles & pronouns
  ['저', '나', '너', '우리', '그', '그녀', '씨', '님'],
  // Eating / drinking / honorifics
  ['먹다', '드시다', '마시다', '끓이다', '튀기다', '주문하다', '배고프다', '목마르다'],
  // Wearing / taking off verbs
  ['입다', '신다', '쓰다#2', '벗다', '차다#3', '어울리다'],
  // Motion / direction verbs
  ['가다', '오다', '나가다', '들어가다', '돌아가다', '내리다#1', '타다#1', '건너다', '걷다', '달리다', '가져가다', '가져오다'],
  // Taste adjectives
  ['맵다', '짜다#1', '달다#1', '싱겁다', '쓰다#4', '맛있다', '맛없다', '신선하다'],
  // Weather & temperature
  ['덥다', '춥다', '따뜻하다', '시원하다', '흐리다', '차다#1', '불다', '내리다#2'],
  // Seasons & weather nouns
  ['봄', '여름', '가을', '겨울', '날씨', '바람', '비', '눈#2', '하늘'],
  // Cognitive / communication verbs
  ['알다', '모르다', '생각하다', '기억하다', '잊다', '묻다#1', '대답하다', '말하다', '듣다', '읽다', '쓰다#1', '배우다', '가르치다'],
  // Giving / receiving / borrowing / keeping
  ['주다', '받다', '빌리다', '반납하다', '사다', '팔다', '가지다', '버리다#1', '꺼내다', '찾다', '잃다'],
  // Size / dimension / opposite adjectives
  ['크다', '작다', '길다', '짧다', '높다', '낮다', '넓다', '좁다', '무겁다', '가볍다', '빠르다', '느리다', '멀다', '가깝다', '많다', '적다'],
  // Difficulty / price / state adjectives
  ['쉽다', '어렵다', '비싸다', '싸다', '새롭다', '낡다', '깨끗하다', '더럽다', '같다', '다르다', '중요하다', '필요하다', '유명하다', '조용하다', '피곤하다'],
  // Emotions & feelings
  ['행복하다', '즐겁다', '기쁘다', '슬프다', '놀라다', '좋아하다', '사랑하다', '웃다', '울다', '착하다', '똑똑하다'],
  // Frequency / degree / time adverbs
  ['이미', '벌써', '아직', '곧', '먼저', '나중에', '자주', '항상', '가끔', '다시', '또', '매우', '너무', '아주', '많이', '조금', '정말', '제일', '가장', '따로', '혼자', '모두', '같이(함께)'],
  // Conjunctions
  ['그리고', '그런데', '그래서', '하지만', '왜냐하면', '만약', '그럼'],
  // Interrogatives & demonstratives
  ['누구', '무엇', '어디', '언제', '왜', '어떻게', '얼마', '몇', '어느', '어떤', '이것', '그것', '저것', '여기', '저기', '이쪽'],
  // Time units & relative days
  ['오늘', '어제', '내일', '올해', '작년', '내년', '지금', '매일', '하루', '이틀', '사흘', '나흘', '닷새', '보름'],
  ['오전', '오후', '아침#1', '저녁#1', '낮', '밤#1', '주말', '휴일', '방학', '생일'],
  ['월', '화', '수', '목', '금', '토', '일'],
  // Spatial directions
  ['위', '아래', '앞', '뒤', '옆', '안', '밖', '사이', '근처', '왼쪽', '오른쪽', '직진', '동쪽', '서쪽', '남쪽', '북쪽'],
  // Native numbers
  ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열#2', '스물', '영', '백', '천', '만'],
  // Counters
  ['개', '명', '권', '잔', '병#1', '장#1', '마리', '대', '번', '살#1', '원', '시', '분', '시간#2'],
  // Fruits & foods
  ['사과#1', '배#2', '과일', '딸기', '포도', '수박', '바나나', '빵', '밥', '고기', '야채'],
  // Apology / communication nouns
  ['사과#2', '약속', '부탁', '감사', '오해', '변명', '질문', '대답'],
  // Body parts
  ['머리#1', '얼굴', '눈#1', '코', '입', '귀', '손#1', '발', '다리#1', '배#1', '몸'],
  // Family members
  ['아버지', '어머니', '형', '오빠', '누나', '언니', '동생', '아들', '딸', '남편', '아내', '할머니', '할아버지', '친구', '이웃'],
  // Places
  ['학교', '회사', '은행', '도서관', '식당', '호텔', '가게', '시장', '편의점', '마트', '병원', '약국', '우체국', '공항', '공원', '역', '정류장', '출구'],
  // Transport & tickets
  ['지하철', '버스', '택시', '기차', '자전거', '배#3', '차#2', '환승', '노선', '출발', '도착', '막차', '첫차', '교통카드', '표#1', '요금'],
  // Medical & symptoms
  ['감기', '열#1', '두통', '배탈', '기침', '콧물', '알레르기', '처방전', '진료', '주사', '소화제', '진통제', '아프다', '다치다'],
  // Housing & utilities
  ['월세', '보증금', '관리비', '집주인', '이사', '원룸', '계약', '열쇠', '비밀번호', '냉장고', '세탁기', '에어컨', '난방'],
  // Shopping & payment
  ['가격', '영수증', '할인', '카드', '현금', '환불', '교환', '포장', '배달', '무료', '계산하다'],
  // Banking & phone
  ['통장', '계좌', '송금', '인출', '환전', '충전기', '데이터', '택배', '문자', '비자'],
  // TOPIK 4 Emotions & psychology
  ['감정', '정서', '심리', '기분', '심정', '심경', '불안', '긴장', '공포', '두려움', '우울', '좌절', '절망', '실망', '후회', '미련', '아쉬움', '고독', '외로움', '그리움'],
  ['자존심', '자존감', '자부심', '자신감', '자만심', '열등감', '우월감', '허영심', '죄책감', '수치심', '책임감', '사명감', '소속감', '성취감', '만족감', '안도감', '안정감'],
  ['성격', '성향', '성품', '성질', '인격', '인성', '인품', '기질', '개성', '취향', '태도', '자세', '인상', '가치관', '인생관'],
  ['편견', '선입견', '고정관념', '오해', '착각', '의심', '불신', '신뢰', '신념', '소신', '고집', '진심', '성의', '열정', '정성'],
  ['공감', '동정', '연민', '배려', '위로', '위안', '이해심', '포용력', '인내심', '참을성', '끈기', '용기'],
  ['망설이다', '주저하다', '머뭇거리다', '방황하다', '헤매다', '당황하다', '긴장하다', '진정하다', '안심하다'],
  ['반성하다', '자책하다', '뉘우치다', '후회하다', '체념하다', '극복하다', '견디다', '버티다', '억누르다', '억제하다', '표출하다', '발산하다', '해소하다'],
  ['외면하다', '무시하다', '경시하다', '비난하다', '탓하다', '불평하다', '호소하다', '털어놓다', '고백하다', '다짐하다', '마음먹다', '몰두하다', '몰입하다'],
  // TOPIK 4 Workplace
  ['취업', '구직', '구인', '채용', '공채', '특채', '입사', '퇴사', '퇴직', '이직', '전직', '승진', '진급', '승급', '좌천', '강등', '해고', '휴직', '복직', '은퇴'],
  ['연봉', '월급', '시급', '일당', '급여', '보수', '임금', '수당', '상여금', '성과급', '퇴직금', '식대'],
  ['출근하다', '야근', '잔업', '특근', '당직', '출장', '휴가', '연차', '병가', '결근', '지각', '조퇴'],
  ['보고서', '제안서', '기획서', '기획안', '기안서', '품의서', '시말서', '공문', '회의록', '이력서', '추천서'],
  ['검토하다', '심사하다', '평가하다', '보완하다', '제출하다', '접수하다', '발급하다', '서명하다', '처리하다', '수행하다', '추진하다', '지시하다', '보고하다', '통보하다', '승인하다', '반려하다', '보류하다', '확정하다', '채택하다'],
  // TOPIK 4 Society / politics / law
  ['제도', '개혁', '체제', '질서', '규범', '관습', '관행', '도덕', '윤리', '정책', '규제', '법률', '법규', '헌법', '법안', '조항'],
  ['제정하다', '개정하다', '시행하다', '폐지하다', '철회하다', '어기다', '단속하다', '보장하다', '침해하다', '억압하다', '근절하다', '개선하다'],
  ['고소', '고발하다', '기소하다', '소송', '재판', '판결', '선고하다', '항소하다', '배상하다', '보상하다', '유죄', '무죄', '증거', '증인', '혐의'],
  ['갈등', '대립하다', '충돌', '분쟁', '타협하다', '화합', '통합', '분열', '차별', '소외되다', '배척하다'],
  // TOPIK 4 Economy & finance
  ['호황', '불황', '침체', '성장', '회복', '물가', '환율', '금리', '이율', '이자', '원금', '대출', '융자', '상환', '저축', '예금', '적금', '잔액', '잔고', '부채', '채무'],
  ['상승하다', '하락하다', '급등하다', '급락하다', '인상하다', '인하하다', '동결하다', '변동하다', '치솟다', '오르내리다'],
  ['수출', '수입하다', '수급', '공급', '수요', '거래하다', '구입하다', '판매하다', '결제하다', '지불하다', '입금하다', '출금하다', '이체하다', '납부하다'],
  ['할부', '일시불', '선불', '후불', '착불', '정가', '시가', '시세', '고가', '저가', '특가'],
  // TOPIK 4 Science / tech
  ['관찰하다', '관측하다', '측정하다', '분석하다', '검증하다', '입증하다', '증명하다', '탐사하다', '감지하다', '탐지하다'],
  ['작동하다', '조작하다', '제어하다', '조종하다', '가동하다', '구동하다', '탑재하다', '설치하다', '실행하다', '종료하다', '전송하다', '수신하다', '발신하다'],
  ['성능', '기능', '사양', '규격', '호환성', '내구성', '휴대성', '결함', '해상도', '화질', '음질'],
  // TOPIK 4 Education
  ['입학', '졸업', '휴학', '복학', '편입', '자퇴', '제적', '수료', '진학', '전공', '교양', '학점', '성적', '장학금', '등록금'],
  ['육성하다', '양성하다', '계발하다', '지도하다', '강의', '강좌', '특강', '강연', '수업', '휴강', '보강'],
];

/** Clean, parallel Chinese labels for core particles so all particle options share identical style & length */
const PARTICLE_CLEAN_LABELS: Record<string, string> = {
  '이/가': '主格助词（动作主体）',
  '은/는': '主题助词（话题对比）',
  '을/를': '宾格助词（动作对象）',
  에: '静点与时间（在/到）',
  에서: '动作场所与起点（在/从）',
  '으로/로': '方向与手段（往/用）',
  '와/과': '书面并列（和/与）',
  하고: '口语并列（和/跟）',
  도: '包含递进（也/连）',
  의: '所属修饰（……的）',
  부터: '时间与顺序起点（从）',
  까지: '时间与空间终点（到）',
  한테: '口语对象（给/对人）',
  '-마다': '每逢……（周期重复）',
  '-(으)니까': '原因依据（因为……）',
  '-아서/-어서': '先后与客观原因（于是）',
  '-고 있었어요': '过去进行（当时正在）',
  '-ㄹ까요?': '提议或征询（……好吗）',
  '-ㄹ 거예요': '将来推测或打算（将会）',
  '-고 싶다': '主观愿望（想要……）',
};

/**
 * Tier-0.5 Mandatory Head-to-Head Confusable Pairs:
 * Guarantees that the highest-value confusable pairs (에 ↔ 에서, 은/는 ↔ 이/가 ↔ 을/를,
 * 부터 ↔ 까지, 드시다 ↔ 먹다) ALWAYS appear together when quizzed!
 */
const MANDATORY_PEERS: Record<string, string[]> = {
  '에': ['에서', '으로/로', '부터', '까지'],
  '에서': ['에', '부터', '으로/로', '까지'],
  '은/는': ['이/가', '을/를', '도', '의'],
  '이/가': ['은/는', '을/를', '도', '의'],
  '을/를': ['이/가', '은/는', '에', '에서'],
  '으로/로': ['에', '에서', '부터', '까지'],
  '부터': ['까지', '에서', '에', '으로/로'],
  '까지': ['부터', '에', '에서', '으로/로'],
  '와/과': ['하고', '도', '의', '한테'],
  '하고': ['와/과', '도', '한테', '에서'],
  '한테': ['에', '에서', '으로/로', '하고'],
  '도': ['은/는', '이/가', '을/를', '의'],
  '의': ['은/는', '이/가', '에', '도'],
  '드시다': ['먹다', '마시다', '주문하다'],
  '먹다': ['드시다', '마시다', '배고프다'],
};

// Precompute fast lookup map: key/korean -> Set of confusable peer keys/koreans
const CONFUSABLE_INDEX = new Map<string, Set<string>>();
for (const group of CONFUSABLE_GROUPS) {
  for (const token of group) {
    let set = CONFUSABLE_INDEX.get(token);
    if (!set) {
      set = new Set<string>();
      CONFUSABLE_INDEX.set(token, set);
    }
    for (const peer of group) {
      if (peer !== token) set.add(peer);
    }
  }
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Normalize an option's Chinese meaning so format, Hanja, Hangul leakage,
 * and excess parentheticals never betray the correct answer.
 */
export function normalizeQuizOptionText(item: VocabItem): string {
  const key = getWordKey(item);
  if (PARTICLE_CLEAN_LABELS[key]) return PARTICLE_CLEAN_LABELS[key];
  if (PARTICLE_CLEAN_LABELS[item.korean]) return PARTICLE_CLEAN_LABELS[item.korean];

  let s = item.meaning.trim();
  // Strip any Hanja prefix separated by middle dot if accidentally present
  if (s.includes('·')) {
    const parts = s.split('·').map((p) => p.trim()).filter(Boolean);
    s = parts[parts.length - 1] || s;
  }
  // Remove embedded Hangul explanations (e.g., "(먹다/마시다 的敬语)" or "若是“后天”应为 모레")
  s = s.replace(/[（(][^）)]*[가-힣][^）)]*[）)]/g, '').trim();
  // Remove trailing explanatory parentheticals if core meaning outside is already clear
  const withoutParens = s.replace(/[（(][^）)]*[）)]/g, '').trim();
  if (withoutParens.length >= 2) {
    s = withoutParens;
  }
  // Keep at most the first 2 concise glosses so length stays balanced across all options
  const glosses = s
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  s = glosses[0] || s;
  const subParts = s
    .split(/[，,、]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (subParts.length > 2) {
    s = `${subParts[0]}，${subParts[1]}`;
  }
  // Strip dangling punctuation
  s = s.replace(/[，,；;、。]+$/, '').trim();
  return s || item.meaning.trim();
}

/** Extract primary Chinese sense token to prevent accidental synonym collisions */
export function primarySenseToken(normalized: string): string {
  return normalized
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[……~]/g, '')
    .split(/[，,；;、/]/)[0]
    .trim();
}

function hasFormatViolation(opt: string): boolean {
  if (!opt || opt.length === 0) return true;
  if (/[가-힣]/.test(opt)) return true; // Hangul leaked inside Chinese meaning option
  if (opt.includes('·')) return true; // Hanja/prefix separator leaked
  return false;
}

export interface GateCheckReport {
  samePos: boolean;
  formatParity: boolean;
  lengthParity: boolean;
  noSynonymCollision: boolean;
  confusableHitCount: number;
}

export interface GatedQuizResult {
  passed: boolean;
  reason?: string;
  options: string[];
  correctIndex: number;
  correctLabel: string;
  /** Optional Korean context cue (critical for polysemous sense cards like 쓰다#1 vs 쓰다#2) */
  promptCue?: string;
  /** Human-readable badge showing gate rigor */
  tierLabel: string;
  checks: GateCheckReport;
}

function validateOptionBundle(
  targetPos: VocabPos,
  targetLabel: string,
  distractors: Array<{ item: VocabItem; label: string }>,
  confusableHitCount: number
): { ok: boolean; reason?: string; checks: GateCheckReport } {
  const allLabels = [targetLabel, ...distractors.map((d) => d.label)];
  const uniqueLabels = new Set(allLabels);
  const primaries = allLabels.map(primarySenseToken);
  const uniquePrimaries = new Set(primaries.filter(Boolean));

  const samePos = distractors.every((d) => inferVocabPos(d.item) === targetPos);
  const formatParity = allLabels.every((lbl) => !hasFormatViolation(lbl));
  const noSynonymCollision =
    allLabels.length === 4 &&
    uniqueLabels.size === 4 &&
    uniquePrimaries.size === 4;

  const lengths = allLabels.map((l) => l.length);
  const minLen = Math.min(...lengths);
  const maxLen = Math.max(...lengths);
  const targetLen = targetLabel.length;
  const maxAllowedSpread = Math.max(6, Math.ceil(targetLen * 1.5));
  const lengthParity =
    minLen >= 1 &&
    maxLen - minLen <= maxAllowedSpread &&
    maxLen <= Math.max(minLen * 3, minLen + 6);

  const checks: GateCheckReport = {
    samePos,
    formatParity,
    lengthParity,
    noSynonymCollision,
    confusableHitCount,
  };

  if (distractors.length !== 3) {
    return { ok: false, reason: '合规干扰项不足 3 个', checks };
  }
  if (!samePos) {
    return { ok: false, reason: '存在跨词性干扰项', checks };
  }
  if (!formatParity) {
    return { ok: false, reason: '选项格式不统一（含韩文或分隔符泄露）', checks };
  }
  if (!noSynonymCollision) {
    return { ok: false, reason: '存在近义重义或重复选项', checks };
  }
  if (!lengthParity) {
    return { ok: false, reason: '选项长度差异过大，易靠排版猜中', checks };
  }
  return { ok: true, checks };
}

/**
 * Requirement 1: Strict Distractor Quality Gate.
 * Priority:
 *   0) Other senses of the SAME polysemous word (when context cue disambiguates)
 *   1) Curated CONFUSABLE_GROUPS (e.g., 에/에서, 은/는/이/가, 먹다/드시다, 입다/신다/쓰다)
 *   2) Same category + same level + same POS + tight length
 *   3) Same level + same POS + tight length (±3 chars)
 *   4) Any level + same POS + tight length (±4 chars)
 *
 * Pre-flight validation gate runs before emitting; if it fails, returns `passed: false`
 * so StudySession refuses to display a leaky quiz ("不过关不出题").
 */
export function buildGatedQuizQuestion(
  target: VocabItem,
  allVocab: VocabItem[]
): GatedQuizResult {
  const targetKey = getWordKey(target);
  const targetPos = inferVocabPos(target);
  const targetLevel = target.level || 'BASE';
  const targetLabel = normalizeQuizOptionText(target);
  const targetPrimary = primarySenseToken(targetLabel);
  const targetLen = targetLabel.length;

  const emptyChecks: GateCheckReport = {
    samePos: false,
    formatParity: false,
    lengthParity: false,
    noSynonymCollision: false,
    confusableHitCount: 0,
  };

  if (hasFormatViolation(targetLabel)) {
    return {
      passed: false,
      reason: '目标释义格式不适合四选一，自动转入闪卡/填空',
      options: [],
      correctIndex: -1,
      correctLabel: targetLabel,
      tierLabel: '门禁拦截',
      checks: emptyChecks,
    };
  }

  // Provide unambiguous collocation cue for polysemous sense cards (e.g. 쓰다#2 → "모자를 쓰다")
  const promptCue =
    target.senseTotal && target.senseTotal > 1 && target.senseCol
      ? target.senseCol.split('/')[0].trim()
      : undefined;

  const confusablePeers = new Set<string>([
    ...(CONFUSABLE_INDEX.get(targetKey) || []),
    ...(CONFUSABLE_INDEX.get(target.korean) || []),
  ]);

  const picked: Array<{ item: VocabItem; label: string; isConfusable: boolean }> = [];
  const usedLabels = new Set<string>([targetLabel]);
  const usedPrimaries = new Set<string>(targetPrimary ? [targetPrimary] : []);
  const usedKeys = new Set<string>([targetKey]);

  const maxAllowedSpread = Math.max(6, Math.ceil(targetLen * 1.5));

  const tryPick = (
    candidates: VocabItem[],
    maxLenDiff: number,
    isConfusable: boolean,
    preserveOrder = false
  ) => {
    const ordered = preserveOrder ? candidates : shuffle(candidates);
    for (const w of ordered) {
      if (picked.length >= 3) break;
      const wKey = getWordKey(w);
      if (usedKeys.has(wKey)) continue;
      if (inferVocabPos(w) !== targetPos) continue;
      // Avoid picking another sense of the same word UNLESS we have a clear collocation promptCue
      if (w.korean === target.korean && !promptCue) continue;

      const label = normalizeQuizOptionText(w);
      if (hasFormatViolation(label)) continue;
      const prim = primarySenseToken(label);
      if (!prim || usedLabels.has(label) || usedPrimaries.has(prim)) continue;

      const lenDiff = Math.abs(label.length - targetLen);
      if (lenDiff > maxLenDiff) continue;

      // Ensure incremental bundle min..max spread stays strictly within gate parity limits
      const currentLens = [targetLen, ...picked.map((p) => p.label.length), label.length];
      const nextMin = Math.min(...currentLens);
      const nextMax = Math.max(...currentLens);
      if (nextMax - nextMin > maxAllowedSpread) continue;
      if (nextMax > Math.max(nextMin * 3, nextMin + 6)) continue;

      usedKeys.add(wKey);
      usedLabels.add(label);
      usedPrimaries.add(prim);
      picked.push({ item: w, label, isConfusable });
    }
  };

  // Tier 0: Other senses of the SAME polysemous word (when disambiguated by promptCue!)
  if (promptCue) {
    const siblingSenses = allVocab.filter(
      (w) => w.korean === target.korean && getWordKey(w) !== targetKey
    );
    tryPick(siblingSenses, maxAllowedSpread, true);
  }

  // Tier 0.5: Mandatory head-to-head confusable peers (e.g. 에 ↔ 에서, 은/는 ↔ 이/가)
  const mandatoryList = MANDATORY_PEERS[targetKey] || MANDATORY_PEERS[target.korean];
  if (picked.length < 3 && mandatoryList && mandatoryList.length > 0) {
    const orderedMandatory: VocabItem[] = [];
    for (const peerId of mandatoryList) {
      const found = allVocab.find((w) => getWordKey(w) === peerId || w.korean === peerId);
      if (found) orderedMandatory.push(found);
    }
    tryPick(orderedMandatory, maxAllowedSpread, true, true);
  }

  // Tier 1: Curated confusable / near-synonym peers
  if (picked.length < 3 && confusablePeers.size > 0) {
    const peers = allVocab.filter(
      (w) => confusablePeers.has(getWordKey(w)) || confusablePeers.has(w.korean)
    );
    tryPick(peers, maxAllowedSpread, true);
  }

  // Tier 2: Same category + same level + same POS + tight length
  if (picked.length < 3) {
    const sameCat = allVocab.filter(
      (w) =>
        w.category === target.category &&
        (w.level || 'BASE') === targetLevel &&
        inferVocabPos(w) === targetPos
    );
    tryPick(sameCat, Math.max(3, Math.ceil(targetLen * 0.8)), false);
  }

  // Tier 3: Same level + same POS + close length (±3 chars)
  if (picked.length < 3) {
    const sameLvPos = allVocab.filter(
      (w) =>
        (w.level || 'BASE') === targetLevel && inferVocabPos(w) === targetPos
    );
    tryPick(sameLvPos, Math.max(3, Math.ceil(targetLen * 0.9)), false);
  }

  // Tier 4: Cross-level + strict same POS + tight length (±4 chars)
  if (picked.length < 3) {
    const samePosPool = allVocab.filter((w) => inferVocabPos(w) === targetPos);
    tryPick(samePosPool, Math.max(4, Math.ceil(targetLen * 1.1)), false);
  }

  // Tier 5: Relaxed length (still strictly same POS & within gate limits)
  if (picked.length < 3) {
    const samePosPool = allVocab.filter((w) => inferVocabPos(w) === targetPos);
    tryPick(samePosPool, Math.max(6, Math.ceil(targetLen * 1.4)), false);
  }

  const confusableHitCount = picked.filter((p) => p.isConfusable).length;
  const gate = validateOptionBundle(targetPos, targetLabel, picked, confusableHitCount);

  if (!gate.ok) {
    return {
      passed: false,
      reason: gate.reason,
      options: [],
      correctIndex: -1,
      correctLabel: targetLabel,
      promptCue,
      tierLabel: '门禁拦截',
      checks: gate.checks,
    };
  }

  const options = shuffle([targetLabel, ...picked.map((p) => p.label)]);
  const correctIndex = options.indexOf(targetLabel);
  const tierLabel =
    confusableHitCount >= 2
      ? '门禁通过 · 近义/易混精选干扰'
      : confusableHitCount === 1
      ? '门禁通过 · 含近义易混干扰'
      : '门禁通过 · 同词性同格式校验';

  return {
    passed: true,
    options,
    correctIndex,
    correctLabel: targetLabel,
    promptCue,
    tierLabel,
    checks: gate.checks,
  };
}
