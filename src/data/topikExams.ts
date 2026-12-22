import { GENERATED_TOPIK_PAPERS } from './generated/topikMockPapers';

export type ExamLevel =
  | '校园真题 · TOPIK I'
  | 'TOPIK I'
  | 'TOPIK II (3-4级)'
  | 'TOPIK I 听力'
  | 'TOPIK II 听力';

export type ExamIconKey =
  | 'restaurant'
  | 'hospital'
  | 'airport'
  | 'gas_station'
  | 'subway'
  | 'pharmacy'
  | 'post_office'
  | 'no_smoking'
  | 'camera_off'
  | 'recycle'
  | 'library_book'
  | 'restroom';

export interface TopikQuestion {
  num: number;
  points: number;
  type: string;
  prompt: string;
  /** Stimulus inside exam box. Wrap underlined text in [[...]] */
  box: string;
  /** Optional clean Korean script read aloud for listening questions */
  audioScript?: string;
  /** Optional 4 visual icon keys rendered for sign/symbol questions */
  optionIcons?: ExamIconKey[];
  options: [string, string, string, string] | string[];
  answerIndex: number;
  explanation: string;
}

export interface TopikExamPaper {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  level: ExamLevel;
  section: 'reading' | 'listening';
  durationMin: number;
  isUserOriginal?: boolean;
  questions: TopikQuestion[];
}

/**
 * Paper 01: Exact 1:1 transcription of the user's uploaded Catholic University of Korea
 * 20-question (100 points) Korean Proficiency Test (Canvas Quiz #91).
 */
export const USER_ORIGINAL_EXAM: TopikExamPaper = {
  id: 'exam-01-cuk',
  number: 1,
  title: '校园原题 · 加图立大学韩国语能力测验',
  subtitle: '完整收录上传的 20 道原题（图标配对、反义词、词汇语法填空、情景应答、短文理解）',
  level: '校园真题 · TOPIK I',
  section: 'reading',
  durationMin: 20,
  isUserOriginal: true,
  questions: [
    {
      num: 1,
      points: 5,
      type: '图标关联',
      prompt: '다음을 읽고 가장 관계있는 것을 고르십시오.',
      box: '병원',
      optionIcons: ['restaurant', 'hospital', 'airport', 'gas_station'],
      options: ['식당（餐厅刀叉图标）', '병원（医院十字建筑图标）', '공항（机场飞机图标）', '주유소（加油站图标）'],
      answerIndex: 1,
      explanation: '「병원」意为“医院”，对应带十字标志的医院建筑图标（②）。①是餐厅（식당），③是机场（공항），④是加油站（주유소）。',
    },
    {
      num: 2,
      points: 5,
      type: '关联词汇',
      prompt: '다음을 읽고 가장 관계있는 것을 고르십시오.',
      box: '치과',
      options: [
        '배가 아파요.',
        '이가 썩었어요.',
        '손을 다쳤어요.',
        '감기에 걸렸어요.',
      ],
      answerIndex: 1,
      explanation: '「치과（齒科）」意为“牙科”。②「이가 썩었어요（蛀牙了/牙坏了）」与牙科直接对应。①肚子疼（内科），③手受伤了（外科），④感冒了（内科）。',
    },
    {
      num: 3,
      points: 5,
      type: '反义词',
      prompt: '밑줄 친 부분과 반대(↔)가 되는 뜻을 가진 것을 고르십시오.',
      box: '가 : 교실이 [[조용해요]]?\n나 : 아니요, (          ).',
      options: ['더워요', '어려워요', '가까워요', '시끄러워요'],
      answerIndex: 3,
      explanation: '「조용하다（安静）」的反义词是 ④「시끄럽다 → 시끄러워요（吵闹）」（ㅂ不规则变化）。①热，②难，③近。',
    },
    {
      num: 4,
      points: 5,
      type: '反义词',
      prompt: '밑줄 친 부분과 반대(↔)가 되는 뜻을 가진 것을 고르십시오.',
      box: '가 : 그 사람이 [[뚱뚱해요]]?\n나 : 아니요, (          ).',
      options: ['착해요', '친절해요', '날씬해요', '귀여워요'],
      answerIndex: 2,
      explanation: '「뚱뚱하다（胖）」的反义词是 ③「날씬하다 → 날씬해요（苗条/瘦）」。①善良，②亲切，④可爱。',
    },
    {
      num: 5,
      points: 5,
      type: '词汇填空',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '(          ) 음식을 좋아해요?',
      options: ['어떤', '얼마', '무엇', '누구'],
      answerIndex: 0,
      explanation: '修饰后面的名词「음식（食物）」需使用疑问冠形词 ①「어떤（什么样的）」。②多少，③什么（代词），④谁。',
    },
    {
      num: 6,
      points: 5,
      type: '副词填空',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '시간이 없으니까 (          ) 오세요.',
      options: ['아주', '빨리', '매우', '천천히'],
      answerIndex: 1,
      explanation: '前句「시간이 없으니까（因为没时间）」，故后句应选 ②「빨리（快点儿）」来修饰「오세요（请来）」。④「천천히（慢慢地）」意思相反。',
    },
    {
      num: 7,
      points: 5,
      type: '固定搭配',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '머리하고 목이 아파요. 그리고 열도 (          ).',
      options: ['나요', '걸려요', '아파요', '다쳐요'],
      answerIndex: 0,
      explanation: '韩语“发烧”的固定搭配是「열이 나다 → 열도 나요（也发烧）」。②「걸리다」多搭配感冒（감기에 걸리다），③疼，④受伤。',
    },
    {
      num: 8,
      points: 5,
      type: '语法词汇',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '이 옷이 유정 씨에게 (          ) 이 옷을 사세요.',
      options: ['작으니까', '비싸니까', '어울리니까', '좋아하니까'],
      answerIndex: 2,
      explanation: '后句建议“请买这件衣服”，前面说明原因：“因为这件衣服很适合有贞”，选 ③「어울리니까（因为相配/合身）」。注意主语是「이 옷이」，不能接 ④「좋아하니까」。',
    },
    {
      num: 9,
      points: 5,
      type: '词汇填空',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '지난 주말에 한라산에 갔습니다. 한라산은 아주 (          ).',
      options: ['많습니다', '없습니다', '높습니다', '적습니다'],
      answerIndex: 2,
      explanation: '「한라산（汉拿山）」是韩国第一高峰，形容山应用 ③「높습니다（很高）」。①多，②没有，④少。',
    },
    {
      num: 10,
      points: 5,
      type: '副词填空',
      prompt: '(     )에 알맞은 것(○)을 고르십시오.',
      box: '저는 아침에 (          ) 일어나요. 5시에 일어나요.',
      options: ['일찍', '아주', '처음', '천천히'],
      answerIndex: 0,
      explanation: '后句补充说明“5点起床”，说明早上起得很早，故选 ①「일찍（早早地）」。②非常，③第一次，④慢慢地。',
    },
    {
      num: 11,
      points: 5,
      type: '主题判断',
      prompt: '무엇에 대한 이야기입니까? 알맞은 것(○)을 고르십시오.',
      box: '책이 많습니다. 그리고 책을 빌릴 수 있습니다.',
      options: ['서점', '도서관', '박물관', '영화관'],
      answerIndex: 1,
      explanation: '“书很多，而且可以借书（책을 빌릴 수 있습니다）”描述的场所是 ②「도서관（图书馆）」。①书店（买书），③博物馆，④电影院。',
    },
    {
      num: 12,
      points: 5,
      type: '主题判断',
      prompt: '무엇에 대한 이야기입니까? 알맞은 것(○)을 고르십시오.',
      box: '여름에는 더우니까 학교에 가지 않습니다. 학교에서 공부를 하지 않고 집에서 쉬거나 가족과 여행합니다.',
      options: ['취미', '공부', '직업', '방학'],
      answerIndex: 3,
      explanation: '“夏天因为很热不去学校，不在学校学习，在家休息或与家人旅行”说的是 ④「방학（放假/寒暑假）」。①爱好，②学习，③职业。',
    },
    {
      num: 13,
      points: 5,
      type: '语法填空',
      prompt: '(     )에 알맞은 것을 고르십시오.',
      box: '가 : 저 치마가 얼마일까요?\n나 : 글쎄요, 여기가 백화점이니까 아마 (          ).',
      options: ['비싸네요', '비쌌어요', '비쌀 거예요', '비싸야 해요'],
      answerIndex: 2,
      explanation: '「글쎄요（不好说）」「아마（大概）」表示不确定推测，需配合推测语法「-(으)ㄹ 거예요」→ ③「비쌀 거예요（大概会很贵吧）」。①感叹，②过去式，④必须。',
    },
    {
      num: 14,
      points: 5,
      type: '语法填空',
      prompt: '(     )에 알맞은 것을 고르십시오.',
      box: '가 : 누구에게 전화할 거예요?\n나 : 어머니께 (          ) 해요.',
      options: ['전화하러', '전화하면', '전화하지만', '전화하려고'],
      answerIndex: 3,
      explanation: '「-(으)려고 하다」表示“打算做某事”，与句尾「해요」搭配构成 ④「전화하려고 해요（打算给妈妈打电话）」。①「-(으)러」后只能接移动动词（가다/오다等）。',
    },
    {
      num: 15,
      points: 5,
      type: '细节理解',
      prompt: '다음의 내용과 같은 것(○)을 고르십시오.',
      box: '저는 내일 고향에 갈 거예요. 그래서 오늘 가족들 선물을 사러 갔어요. 백화점에서 과자하고 티셔츠를 샀어요.',
      options: [
        '내일 선물을 살 거예요.',
        '가족과 함께 과자를 샀어요.',
        '오늘 백화점에 선물을 사러 갔어요.',
        '가족들이 나에게 선물을 줄 거예요.',
      ],
      answerIndex: 2,
      explanation: '原文说“明天回老家，所以今天去给家人买礼物，在百货商店买了零食和T恤”，与 ③ 完全一致。①不是明天买；②不是和家人一起买；④是我给家人买礼物。',
    },
    {
      num: 16,
      points: 5,
      type: '细节理解',
      prompt: '다음의 내용과 같은 것(○)을 고르십시오.',
      box: '서울에는 유명한 장소가 많습니다. 인사동과 명동은 제일 인기가 많은 장소입니다. 인사동에는 전통 물건을 파는 가게가 많고, 명동에는 외국인들이 쇼핑하러 갑니다.',
      options: [
        '서울에는 외국인이 많아요.',
        '외국인들은 쇼핑을 자주 해요.',
        '인사동에서 전통 물건을 팔아요.',
        '인사동에는 유명한 장소가 많아요.',
      ],
      answerIndex: 2,
      explanation: '原文说「인사동에는 전통 물건을 파는 가게가 많고（仁寺洞有很多卖传统物品的店）」，故 ③ 正确。①②原文未提及“多/经常”，④把“首尔”偷换成了“仁寺洞”。',
    },
    {
      num: 17,
      points: 5,
      type: '情景应答',
      prompt: '물음에 맞는(○) 대답을 고르십시오.',
      box: '가 : 뭘 드시겠습니까?\n나 : _______________',
      options: [
        '사과 주스 있어요?',
        '배가 안 고파요.',
        '불고기를 먹었어요.',
        '저는 비빔밥을 싫어해요.',
      ],
      answerIndex: 0,
      explanation: '「뭘 드시겠습니까?（您要点/喝点什么？）」是点餐提问，①「有苹果汁吗？」是自然得体的点单回答。②不饿，③吃过烤肉了（时态与语境不合），④讨厌拌饭。',
    },
    {
      num: 18,
      points: 5,
      type: '情景应答',
      prompt: '물음에 맞는(○) 대답을 고르십시오.',
      box: '가 : 어디로 가야 해요?\n나 : _______________',
      options: [
        '어디로 가세요.',
        '빨리 가야 해요.',
        '친구와 같이 가야 해요.',
        '오른쪽으로 가세요.',
      ],
      answerIndex: 3,
      explanation: '「어디로 가야 해요?（应该往哪里走？）」询问方向，应使用方向助词「-(으)로」回答，选 ④「오른쪽으로 가세요（请往右边走）」。',
    },
    {
      num: 19,
      points: 5,
      type: '细节理解',
      prompt: '다음의 내용과 같은 것(○)을 고르십시오.',
      box: '우리 가족은 6명이에요. 할머니와 아버지, 어머니가 계세요. 그리고 오빠와 여동생이 있어요. 우리는 보통 주말 아침에 같이 공원에서 운동을 하고 아침을 먹어요. 하지만 이번 주 금요일은 동생 생일이에요. 그래서 이번 주말에는 운동을 하지 않고 가족 여행을 갈 거예요.',
      options: [
        '저는 남자입니다.',
        '할아버지는 안 계십니다.',
        '이번 주말에도 운동을 할 거예요.',
        '주말에는 보통 아침을 먹지 않습니다.',
      ],
      answerIndex: 1,
      explanation: '文中提到家里共6人：奶奶、爸爸、妈妈、哥哥（오빠为女性对哥哥的称呼，故排除①）、妹妹和“我”，不含爷爷，故 ②「爷爷不在/没有爷爷」正确！③本周末不运动去旅行；④平时运动后吃早饭。',
    },
    {
      num: 20,
      points: 5,
      type: '语篇填空',
      prompt: '( ㉠ )에 들어갈 알맞은 말(○)을 고르십시오.',
      box: '저는 5년 동안 미국에 살아서 영어를 잘합니다. 그리고 다음 달부터 프랑스어도 배우려고 합니다. 저는 농구도 잘합니다. 저는 여행을 좋아하고, 말하기를 좋아합니다. 저는 친구들에게 재미있는 이야기를 많이 합니다. 그래서 친구가 많습니다. 저는 여행을 좋아하고 영어도 ( ㉠ ) 해외에서 일을 하고 싶습니다.',
      options: ['잘하니까', '배우고 싶지만', '싫어하니까', '할 수 없지만'],
      answerIndex: 0,
      explanation: '首句说“在美国生活了5年，英语很好（영어를 잘합니다）”，末句总结“我喜欢旅行，而且因为英语也好，所以想去海外工作”，选表示原因的 ①「잘하니까（因为擅长）」。',
    },
  ],
};

export const ALL_TOPIK_EXAMS: TopikExamPaper[] = [
  USER_ORIGINAL_EXAM,
  ...GENERATED_TOPIK_PAPERS,
];

