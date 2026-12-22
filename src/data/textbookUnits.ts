import { VocabItem } from './vocab';

export interface TextbookUnit {
  id: string;
  series: 'std10' | 'topik4';
  seriesLabel: string;
  unitNumber: string;
  title: string;
  subtitle: string;
  courseChapterNum?: number;
  /** Exact category names or keyword predicates to gather unit vocabulary */
  categories?: string[];
  keywords?: string[];
}

/**
 * Textbook & Course-Aligned Lesson Units
 * Lets learners choose vocabulary by textbook chapter (《掌握标准韩国语》10章 + TOPIK4 进阶课次)
 * in addition to thematic wordbooks.
 */
export const TEXTBOOK_UNITS: TextbookUnit[] = [
  {
    id: 'tb-ch1',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 1 课',
    title: '开学与自我介绍 · 개학',
    subtitle: '人物称呼、课堂高频词、敬语问候与核心助词',
    courseChapterNum: 1,
    categories: ['核心入门·人物', '基础·助词'],
    keywords: ['학교', '선생님', '학생', '책', '공부하다', '배우다', '안녕하세요', '처음 뵙겠습니다'],
  },
  {
    id: 'tb-ch2',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 2 课',
    title: '公共机关与生活办事 · 공공 기관',
    subtitle: '银行、邮局、图书馆、手机通讯与证件办理',
    courseChapterNum: 2,
    categories: ['生活·手机银行'],
    keywords: ['은행', '도서관', '반납하다', '내다(제출하다)', '여권', '신분증', '신청하다'],
  },
  {
    id: 'tb-ch3',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 3 课',
    title: '日常生活（上） · 일상생활 1',
    subtitle: '日常作息、星期日期、时间频率与基础动词',
    courseChapterNum: 3,
    categories: ['时间', '核心入门·时间方位', '初级 UNIT 1'],
  },
  {
    id: 'tb-ch4',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 4 课',
    title: '交通与出行问路 · 교통',
    subtitle: '地铁换乘、公交出租、方向指示与票务',
    courseChapterNum: 4,
    categories: ['生活·交通'],
    keywords: ['길', '여기', '저기', '이쪽', '출구', '멀다', '가깝다'],
  },
  {
    id: 'tb-ch5',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 5 课',
    title: '购物与讨价还价 · 쇼핑',
    subtitle: '尺码试穿、折扣结账、退换货与服饰名词',
    courseChapterNum: 5,
    categories: ['生活·购物'],
    keywords: ['옷', '신발', '모자', '가방', '사다', '팔다', '비싸다', '싸다', '입다', '신다'],
  },
  {
    id: 'tb-ch6',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 6 课',
    title: '韩国饮食与点餐 · 음식',
    subtitle: '传统韩餐、口味形容、餐厅点菜与结账',
    courseChapterNum: 6,
    categories: ['饮食·餐厅', '生活·美食'],
    keywords: ['먹다', '마시다', '드시다', '맛있다', '맛없다', '배고프다', '목마르다'],
  },
  {
    id: 'tb-ch7',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 7 课',
    title: '就医与身体健康 · 병원',
    subtitle: '常见病症、身体部位、药店拿药与健康表达',
    courseChapterNum: 7,
    categories: ['生活·就医'],
    keywords: ['머리', '코', '입', '귀', '손', '다리', '발', '얼굴', '몸', '눈', '배', '건강하다'],
  },
  {
    id: 'tb-ch8',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 8 课',
    title: '休闲娱乐与四季天气 · 여가',
    subtitle: '兴趣爱好、天气变化、旅行运动与周末约会',
    courseChapterNum: 8,
    categories: ['天气·季节', '日常'],
    keywords: ['영화', '음악', '노래', '축구', '산책하다', '여행하다', '운동하다', '쉬다'],
  },
  {
    id: 'tb-ch9',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 9 课',
    title: '居家租房与招待访问 · 초대와 방문',
    subtitle: '租房设施、做客礼仪、常用寒暄与生活高频句',
    courseChapterNum: 9,
    categories: ['生活·住房', '生活·常用语'],
    keywords: ['집', '방', '침대', '문', '창문', '청소하다', '선물'],
  },
  {
    id: 'tb-ch10',
    series: 'std10',
    seriesLabel: '掌握标准韩国语 · 10章',
    unitNumber: '第 10 课',
    title: '日常生活（下）与核心谓词 · 일상생활 2',
    subtitle: '高频动词、形容词、数量量词与基础句型巩固',
    courseChapterNum: 10,
    categories: ['动词·形容词', '核心入门·数量', '语法'],
  },
  // TOPIK 4 structured lesson stages
  {
    id: 'tb-t4-1',
    series: 'topik4',
    seriesLabel: 'TOPIK 3-4 进阶单元',
    unitNumber: '进阶 U1',
    title: '心理情绪与人际沟通',
    subtitle: '情感表达、性格描写与职场人际交流核心词',
    categories: ['TOPIK4·情感心理与性格', 'TOPIK4·职场商务与求职'],
  },
  {
    id: 'tb-t4-2',
    series: 'topik4',
    seriesLabel: 'TOPIK 3-4 进阶单元',
    unitNumber: '进阶 U2',
    title: '社会热点与经济消费',
    subtitle: 'TOPIK 阅读/写作高频社会议题与财经词汇',
    categories: ['TOPIK4·社会政治与法律', 'TOPIK4·经济金融与消费'],
  },
  {
    id: 'tb-t4-3',
    series: 'topik4',
    seriesLabel: 'TOPIK 3-4 进阶单元',
    unitNumber: '进阶 U3',
    title: '科技传媒与学术教育',
    subtitle: '数码科技、新闻媒体、大学校园与思维论述词',
    categories: ['TOPIK4·科技数码与传媒', 'TOPIK4·教育学术与思维'],
  },
  {
    id: 'tb-t4-4',
    series: 'topik4',
    seriesLabel: 'TOPIK 3-4 进阶单元',
    unitNumber: '进阶 U4',
    title: '文化历史、环境与健康',
    subtitle: '韩国传统文化、环保城市议题与医疗生活词',
    categories: ['TOPIK4·文化艺术与历史', 'TOPIK4·自然环境与城市', 'TOPIK4·医疗健康与生活'],
  },
  {
    id: 'tb-t4-5',
    series: 'topik4',
    seriesLabel: 'TOPIK 3-4 进阶单元',
    unitNumber: '进阶 U5',
    title: 'TOPIK 4 核心谓词与惯用表达',
    subtitle: '中高级高频动词、形容词、副词连词与四字/惯用语',
    categories: ['TOPIK4·高频核心动词', 'TOPIK4·高频核心形容词', 'TOPIK4·副词连词与惯用语'],
  },
];

export function getWordsForTextbookUnit(
  unit: TextbookUnit,
  allVocab: VocabItem[]
): VocabItem[] {
  const catSet = new Set(unit.categories || []);
  const keySet = new Set(unit.keywords || []);
  const out: VocabItem[] = [];
  const seen = new Set<string>();

  for (const w of allVocab) {
    if (seen.has(w.korean)) continue;
    if (catSet.has(w.category) || keySet.has(w.korean)) {
      seen.add(w.korean);
      out.push(w);
    }
  }
  return out;
}
