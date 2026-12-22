import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Flag,
  Headphones,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  ALL_TOPIK_EXAMS,
  ExamIconKey,
  ExamLevel,
  TopikExamPaper,
  TopikQuestion,
} from '../data/topikExams';
import { LearningStore } from '../store/useLearningStore';
import { speakKorean } from '../utils/tts';

interface ExamsPageProps {
  store: LearningStore;
  selectedPaperId: string | null;
  onSelectPaper: (paperId: string | null) => void;
}

type ExamRunMode = 'exam' | 'practice';
type PaperFilter = 'all' | 'original' | 'topik1' | 'topik2' | 'listening';

const CIRCLED_NUMS = ['①', '②', '③', '④'] as const;

const LEVEL_BADGE: Record<ExamLevel, string> = {
  '校园真题 · TOPIK I':
    'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60',
  'TOPIK I':
    'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800',
  'TOPIK II (3-4级)':
    'bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-900/40 dark:text-violet-300 dark:border-violet-800',
  'TOPIK I 听力':
    'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-800',
  'TOPIK II 听力':
    'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60',
};

/** Authentic crisp TOPIK black-on-white pictogram icons (matches real paper Q1 etc.) */
const ExamSignSvg: React.FC<{ icon: ExamIconKey }> = ({ icon }) => {
  const cls = 'h-12 w-12 text-[#111418] dark:text-[#E8ECF2]';
  switch (icon) {
    case 'restaurant':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M15 9v11c0 3 2.5 5 5 5v14" />
          <path d="M12 9v9M18 9v9" />
          <path d="M31 9v30" />
          <path d="M31 9c4 0 5 5 5 11h-5" />
        </svg>
      );
    case 'hospital':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M9 40V20l15-10 15 10v20H9z" />
          <path d="M24 19v14M17 26h14" strokeWidth="4" />
        </svg>
      );
    case 'airport':
      return (
        <svg viewBox="0 0 48 48" fill="currentColor" className={cls}>
          <path d="M24 7c1.6 0 2.6 1.2 2.6 3v9.5l13.4 8.2v3.5l-13.4-4.2v8.2l4.4 3.1V41l-7-2-7 2v-2.7l4.4-3.1V27L8 31.2v-3.5l13.4-8.2V10c0-1.8 1-3 2.6-3z" />
        </svg>
      );
    case 'gas_station':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <rect x="10" y="10" width="18" height="29" rx="2" />
          <rect x="14" y="14" width="10" height="8" rx="1" />
          <path d="M8 39h22" />
          <path d="M28 18h4l4 5v11a3 3 0 0 1-6 0v-6h-2" />
        </svg>
      );
    case 'pharmacy':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <rect x="10" y="10" width="28" height="28" rx="6" />
          <path d="M24 16v16M16 24h16" strokeWidth="4" />
        </svg>
      );
    case 'post_office':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <rect x="7" y="12" width="34" height="24" rx="3" />
          <path d="M8 14l16 12 16-12" />
        </svg>
      );
    case 'subway':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <rect x="12" y="8" width="24" height="26" rx="5" />
          <path d="M12 22h24" />
          <circle cx="18" cy="28" r="1.8" fill="currentColor" />
          <circle cx="30" cy="28" r="1.8" fill="currentColor" />
          <path d="M16 34l-4 6M32 34l4 6" />
        </svg>
      );
    case 'library_book':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M8 12h12a4 4 0 0 1 4 4v22a3 3 0 0 0-3-3H8V12z" />
          <path d="M40 12H28a4 4 0 0 0-4 4v22a3 3 0 0 1 3-3h13V12z" />
        </svg>
      );
    case 'no_smoking':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="24" cy="24" r="17" />
          <path d="M13 28h18v4H13z" />
          <path d="M34 28v4M31 22c0-2 2-2 2-4" />
          <path d="M12 12l24 24" strokeWidth="3.2" />
        </svg>
      );
    case 'camera_off':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="24" cy="24" r="17" />
          <rect x="14" y="19" width="20" height="13" rx="2" />
          <circle cx="24" cy="25.5" r="3.5" />
          <path d="M12 12l24 24" strokeWidth="3.2" />
        </svg>
      );
    case 'recycle':
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <path d="M24 9l6 10H18l6-10z" />
          <path d="M11 33l6-10 6 10H11z" />
          <path d="M25 33l6-10 6 10H25z" />
        </svg>
      );
    case 'restroom':
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={cls}>
          <circle cx="16" cy="13" r="3.5" />
          <path d="M12 21h8v9h-2v9h-4v-9h-2v-9z" />
          <circle cx="32" cy="13" r="3.5" />
          <path d="M28 21h8l2 10h-4v8h-4v-8h-4l2-10z" />
        </svg>
      );
  }
};

/** Render TOPIK stimulus text with [[underlined]] targets & clean dialogue lines */
function renderExamText(raw: string) {
  const lines = raw.split('\n');
  return lines.map((line, lIdx) => {
    const parts = line.split(/(\[\[[^\]]+\]\])/g);
    return (
      <div key={lIdx} className={lIdx > 0 ? 'mt-1.5' : ''}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('[[') && part.endsWith(']]')) {
            return (
              <span
                key={pIdx}
                className="underline decoration-2 decoration-momo-600 underline-offset-4 font-bold text-[#1F2329] dark:text-white dark:decoration-momo-400"
              >
                {part.slice(2, -2)}
              </span>
            );
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

function estimateGrade(level: ExamLevel, score: number): { label: string; color: string } {
  if (level.includes('TOPIK II')) {
    if (score >= 85) return { label: '达到 TOPIK 4级 优秀水平', color: 'text-momo-600 dark:text-momo-400' };
    if (score >= 70) return { label: '达到 TOPIK 4级 合格线', color: 'text-momo-600 dark:text-momo-400' };
    if (score >= 55) return { label: '达到 TOPIK 3级 水平', color: 'text-sky-600 dark:text-sky-400' };
    return { label: '建议复习错题再冲 3-4级', color: 'text-amber-600 dark:text-amber-400' };
  }
  if (score >= 75) return { label: '达到 TOPIK 2级 优秀水平', color: 'text-momo-600 dark:text-momo-400' };
  if (score >= 45) return { label: '达到 TOPIK 1级 合格线', color: 'text-sky-600 dark:text-sky-400' };
  return { label: '继续巩固基础词汇与语法', color: 'text-amber-600 dark:text-amber-400' };
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const ExamsPage: React.FC<ExamsPageProps> = ({
  store,
  selectedPaperId,
  onSelectPaper,
}) => {
  const {
    state,
    recordExamResult,
    toggleExamWrong,
    removeExamWrong,
    addCustomWord,
    showToast,
  } = store;

  const [filter, setFilter] = useState<PaperFilter>('all');
  const [runMode, setRunMode] = useState<ExamRunMode>('exam');
  const [wrongOnlyPaper, setWrongOnlyPaper] = useState<TopikExamPaper | null>(null);

  // Active exam runner state
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [reviewOnlyWrong, setReviewOnlyWrong] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);

  // Listening helpers
  const [listenSpeed, setListenSpeed] = useState<number>(0.85);
  const [playCounts, setPlayCounts] = useState<Record<number, number>>({});
  const [showTranscript, setShowTranscript] = useState<Record<number, boolean>>({});
  const [speaking, setSpeaking] = useState(false);

  // Quick vocab capture
  const [capKr, setCapKr] = useState('');
  const [capCn, setCapCn] = useState('');

  const wrongSet = useMemo(() => new Set(state.examWrongIds), [state.examWrongIds]);

  const activePaper: TopikExamPaper | null = useMemo(() => {
    if (wrongOnlyPaper) return wrongOnlyPaper;
    if (!selectedPaperId) return null;
    return ALL_TOPIK_EXAMS.find((p) => p.id === selectedPaperId) || null;
  }, [wrongOnlyPaper, selectedPaperId]);

  const startPaper = useCallback(
    (paper: TopikExamPaper, mode: ExamRunMode) => {
      setRunMode(mode);
      setQIdx(0);
      setAnswers({});
      setSubmitted(false);
      setReviewOnlyWrong(false);
      setRemainingSec(paper.durationMin * 60);
      setElapsedSec(0);
      setTimerPaused(false);
      setPlayCounts({});
      setShowTranscript({});
      setCapKr('');
      setCapCn('');
    },
    []
  );

  // Initialize state whenever selectedPaperId changes from URL / click
  useEffect(() => {
    if (activePaper) {
      startPaper(activePaper, runMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePaper?.id]);

  // Countdown & elapsed timer in Exam mode
  useEffect(() => {
    if (!activePaper || submitted || timerPaused || runMode !== 'exam') return;
    const t = setInterval(() => {
      setElapsedSec((e) => e + 1);
      setRemainingSec((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [activePaper, submitted, timerPaused, runMode]);

  const handleSubmitExam = useCallback(() => {
    if (!activePaper || submitted) return;
    let earned = 0;
    const wrongKeys: string[] = [];
    const correctKeys: string[] = [];

    for (const q of activePaper.questions) {
      const key = `${activePaper.id}:${q.num}`;
      const picked = answers[q.num];
      if (picked === q.answerIndex) {
        earned += q.points;
        correctKeys.push(key);
      } else {
        wrongKeys.push(key);
      }
    }

    setSubmitted(true);
    if (!activePaper.id.startsWith('wrong-bank-')) {
      recordExamResult(activePaper.id, earned, elapsedSec, wrongKeys, correctKeys);
    } else {
      for (const k of correctKeys) {
        const realKey = k.replace(/^wrong-bank-\d+:/, '');
        if (realKey) removeExamWrong(realKey);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activePaper, submitted, answers, elapsedSec, recordExamResult, removeExamWrong]);

  const filteredPapers = useMemo(() => {
    return ALL_TOPIK_EXAMS.filter((p) => {
      if (filter === 'original') return Boolean(p.isUserOriginal);
      if (filter === 'topik1') return p.level === 'TOPIK I' || p.isUserOriginal;
      if (filter === 'topik2') return p.level === 'TOPIK II (3-4级)';
      if (filter === 'listening') return p.section === 'listening';
      return true;
    });
  }, [filter]);

  // Build synthetic Wrong Questions Practice paper across all 15 papers
  const openWrongBankPractice = () => {
    const collected: Array<{ origKey: string; paperTitle: string; q: TopikQuestion }> = [];
    for (const paper of ALL_TOPIK_EXAMS) {
      for (const q of paper.questions) {
        const key = `${paper.id}:${q.num}`;
        if (wrongSet.has(key)) {
          collected.push({ origKey: key, paperTitle: paper.title, q });
        }
      }
    }
    if (collected.length === 0) {
      showToast('当前错题本是空的，真棒！');
      return;
    }
    const synthetic: TopikExamPaper = {
      id: `wrong-bank-${Date.now()}`,
      number: 0,
      title: `TOPIK 错题本专项重练（共 ${collected.length} 题）`,
      subtitle: '自动汇总你在 15 套试卷中答错的题目，答对可一键移出错题本',
      level: 'TOPIK II (3-4级)',
      section: 'reading',
      durationMin: Math.max(10, collected.length * 2),
      questions: collected.map((item, idx) => ({
        ...item.q,
        num: idx + 1,
        type: `${item.q.type} · ${item.paperTitle.slice(0, 10)}`,
        // Store original key in audioScript metadata only if needed; better tracked via lookup
      })),
    };
    setWrongOnlyPaper(synthetic);
    startPaper(synthetic, 'practice');
  };

  const speakPassage = (q: TopikQuestion, speedOverride?: number) => {
    const text = (q.audioScript || q.box)
      .replace(/\[\[|\]\]/g, '')
      .replace(/[가나]\s*:\s*/g, '')
      .replace(/\(\s*㉠\s*\)/g, ' 빈칸 ')
      .replace(/\(\s+\)/g, ' 빈칸 ')
      .replace(/_+/g, ' ');
    speakKorean(text, {
      rate: speedOverride ?? (activePaper?.section === 'listening' ? listenSpeed : state.settings.speechRate),
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onToast: showToast,
    });
    setPlayCounts((prev) => ({ ...prev, [q.num]: (prev[q.num] || 0) + 1 }));
  };

  const handleCaptureWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capKr.trim() || !capCn.trim()) return;
    if (addCustomWord(capKr.trim(), capCn.trim(), 'TOPIK模考收词')) {
      setCapKr('');
      setCapCn('');
    }
  };

  // ==================== VIEW 2: ACTIVE EXAM PAPER RUNNER ====================
  if (activePaper) {
    const questions = activePaper.questions;
    const totalPoints = questions.reduce((s, q) => s + q.points, 0);
    const answeredCount = Object.keys(answers).length;
    const correctCount = questions.filter((q) => answers[q.num] === q.answerIndex).length;
    const score = questions.reduce(
      (s, q) => s + (answers[q.num] === q.answerIndex ? q.points : 0),
      0
    );

    const visibleQuestions =
      submitted && reviewOnlyWrong
        ? questions.filter((q) => answers[q.num] !== q.answerIndex)
        : questions;

    const currentQ = visibleQuestions[qIdx] || visibleQuestions[0] || questions[0];
    const picked = answers[currentQ.num];
    const isRevealed =
      submitted || (runMode === 'practice' && picked !== undefined);
    const isCorrect = picked === currentQ.answerIndex;
    const isListening = activePaper.section === 'listening' || Boolean(currentQ.audioScript);
    const transcriptVisible = isRevealed || Boolean(showTranscript[currentQ.num]);
    const qKey = `${activePaper.id}:${currentQ.num}`;
    const isBookmarkedWrong = wrongSet.has(qKey);
    const grade = estimateGrade(activePaper.level, Math.round((score / Math.max(1, totalPoints)) * 100));

    const handleSelectOption = (optIdx: number) => {
      if (submitted) return;
      if (runMode === 'practice' && answers[currentQ.num] !== undefined) return;
      setAnswers((prev) => ({ ...prev, [currentQ.num]: optIdx }));
      if (runMode === 'practice' && !activePaper.id.startsWith('wrong-bank-')) {
        if (optIdx !== currentQ.answerIndex) {
          toggleExamWrong(qKey, true);
        }
      }
    };

    return (
      <div className="animate-card space-y-4 pb-8">
        {/* Top Exam Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setWrongOnlyPaper(null);
              onSelectPaper(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#374151] shadow-card border border-[#ECEFF2] hover:border-momo-300 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回试卷列表
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch Exam vs Practice Mode before submitting */}
            {!submitted && (
              <div className="flex rounded-xl bg-[#EAECEF] p-0.5 dark:bg-[#171C22]">
                {(
                  [
                    { id: 'exam', label: '全真模考' },
                    { id: 'practice', label: '逐题看解析' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRunMode(m.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      runMode === m.id
                        ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                        : 'text-[#646A73] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {runMode === 'exam' && !submitted && (
              <button
                type="button"
                onClick={() => setTimerPaused((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums ${
                  remainingSec <= 180
                    ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-[#ECEFF2] bg-white text-[#1F2329] dark:border-[#28303A] dark:bg-[#1B2026] dark:text-white'
                }`}
                title="点击暂停/继续计时"
              >
                <Clock className="h-3.5 w-3.5 text-momo-500" />
                {formatTimer(remainingSec)}
                {timerPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3 opacity-60" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => startPaper(activePaper, runMode)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#ECEFF2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#646A73] hover:border-momo-400 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重做
            </button>
          </div>
        </div>

        {/* Paper Title Banner */}
        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${LEVEL_BADGE[activePaper.level]}`}>
                  {activePaper.level}
                </span>
                <span className="text-xs text-[#8F959E]">
                  共 {questions.length} 题 · 满分 {totalPoints} 分
                </span>
              </div>
              <h1 className="mt-1 text-base sm:text-lg font-bold text-[#1F2329] dark:text-white">
                {activePaper.title}
              </h1>
            </div>

            {!submitted && (
              <button
                type="button"
                onClick={handleSubmitExam}
                className="shrink-0 rounded-xl bg-momo-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-momo-600"
              >
                交卷批改（已答 {answeredCount}/{questions.length}）
              </button>
            )}
          </div>
        </div>

        {/* Score Summary Card (shown after submission) */}
        {submitted && (
          <div className="animate-card rounded-2xl border border-momo-200 bg-gradient-to-br from-momo-50/80 to-white p-5 shadow-card dark:border-momo-900/60 dark:from-momo-950/40 dark:to-[#1B2026]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-momo-500 text-white shadow-md">
                  <Trophy className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold tabular-nums text-momo-600 dark:text-momo-400">
                      {score}
                    </span>
                    <span className="text-sm font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                      / {totalPoints} 分
                    </span>
                  </div>
                  <div className={`text-xs font-bold mt-0.5 ${grade.color}`}>
                    {grade.label}
                  </div>
                  <div className="text-[11px] text-[#8F959E] mt-0.5 tabular-nums">
                    答对 {correctCount}/{questions.length} 题（正确率 {Math.round((correctCount / questions.length) * 100)}%）· 用时 {formatTimer(elapsedSec)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {questions.length - correctCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewOnlyWrong((v) => !v);
                      setQIdx(0);
                    }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      reviewOnlyWrong
                        ? 'bg-rose-500 text-white'
                        : 'border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-[#1B2026] dark:text-rose-300'
                    }`}
                  >
                    {reviewOnlyWrong
                      ? '查看全部 20 题'
                      : `只看错题 (${questions.length - correctCount})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startPaper(activePaper, runMode)}
                  className="rounded-xl bg-momo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-momo-600"
                >
                  再刷一遍
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main 2-Column Exam Workspace (Y700 Landscape & Desktop: Question Left 8/12 | Answer Grid Right 4/12) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Question Card */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-4 dark:border-[#28303A] dark:bg-[#1B2026]">
              {/* Question Meta Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F2F5] pb-3 dark:border-[#28303A]">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 min-w-[34px] items-center justify-center rounded-lg bg-momo-500 px-2 text-xs font-bold text-white tabular-nums">
                    第 {currentQ.num} 题
                  </span>
                  <span className="rounded-md bg-[#F2F4F7] px-2 py-0.5 text-[11px] font-semibold text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                    {currentQ.type}
                  </span>
                  <span className="text-xs text-[#8F959E] tabular-nums">
                    {currentQ.points} 分
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakPassage(currentQ)}
                    className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-3 py-1 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {isListening ? '播放听力语音' : '朗读题干'}
                  </button>

                  {!activePaper.id.startsWith('wrong-bank-') && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleExamWrong(qKey);
                        showToast(isBookmarkedWrong ? '已移出错题本' : '已加入错题本');
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        isBookmarkedWrong
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'bg-[#F2F4F7] text-[#646A73] hover:text-rose-500 dark:bg-[#232A34] dark:text-[#9AA3AE]'
                      }`}
                    >
                      <Flag className="h-3 w-3" />
                      {isBookmarkedWrong ? '在错题本' : '收藏错题'}
                    </button>
                  )}
                </div>
              </div>

              {/* Authentic TOPIK Korean Prompt */}
              <div className="font-kr text-sm sm:text-base font-bold text-[#1F2329] dark:text-white leading-relaxed">
                {currentQ.num}. {currentQ.prompt}
              </div>

              {/* Listening Audio Player Console (for Listening papers) */}
              {isListening && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-3 dark:border-sky-900/50 dark:bg-sky-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => speakPassage(currentQ)}
                        className={`flex h-11 w-11 items-center justify-center rounded-full bg-momo-500 text-white shadow transition hover:bg-momo-600 ${
                          speaking ? 'ring-4 ring-momo-200 dark:ring-momo-900' : ''
                        }`}
                      >
                        <Headphones className="h-5 w-5" />
                      </button>
                      <div>
                        <div className="text-xs font-bold text-[#1F2329] dark:text-white">
                          {speaking ? '正在播报韩语听力...' : '点击播放本题听力音频'}
                        </div>
                        <div className="text-[11px] text-[#646A73] dark:text-[#9AA3AE]">
                          已播放 {playCounts[currentQ.num] || 0} 次（正式考试每题播放 2 遍）
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {[0.75, 0.85, 1.0].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setListenSpeed(r)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                            listenSpeed === r
                              ? 'bg-momo-500 text-white'
                              : 'bg-white text-[#646A73] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                      {!isRevealed && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowTranscript((prev) => ({
                              ...prev,
                              [currentQ.num]: !prev[currentQ.num],
                            }))
                          }
                          className="ml-1 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-700 border border-sky-200 dark:bg-[#1B2026] dark:border-sky-800 dark:text-sky-300"
                        >
                          {transcriptVisible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          {transcriptVisible ? '隐藏原文' : '查看原文'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Classic TOPIK Bordered Stimulus Box */}
              {(!isListening || transcriptVisible) && (
                <div className="rounded-xl border border-[#CBD5E1] bg-[#FAFBFD] p-4 sm:p-5 dark:border-[#323B48] dark:bg-[#14181D]">
                  {isListening && (
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      听力原文 Script
                    </div>
                  )}
                  <div
                    className={`font-kr text-[15px] sm:text-base leading-8 text-[#1F2329] dark:text-[#E8ECF2] ${
                      currentQ.box.length <= 12 && !currentQ.box.includes('\n')
                        ? 'text-center text-xl font-bold py-1'
                        : ''
                    }`}
                  >
                    {renderExamText(currentQ.box)}
                  </div>
                </div>
              )}

              {/* 4 Answer Options (Visual Sign Icon Grid OR Standard Text Choices) */}
              {currentQ.optionIcons && currentQ.optionIcons.length === 4 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {currentQ.optionIcons.map((iconKey, idx) => {
                    const isSelected = picked === idx;
                    const isAns = idx === currentQ.answerIndex;
                    let cls =
                      'border-[#DCE1E8] bg-white hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#14181D]';
                    if (isRevealed) {
                      if (isAns) {
                        cls =
                          'border-momo-500 bg-momo-50 ring-2 ring-momo-500/20 dark:bg-momo-950/50';
                      } else if (isSelected) {
                        cls =
                          'border-rose-400 bg-rose-50 ring-2 ring-rose-400/20 dark:bg-rose-950/40';
                      } else {
                        cls = 'border-[#ECEFF2] opacity-55 dark:border-[#242B35]';
                      }
                    } else if (isSelected) {
                      cls =
                        'border-momo-500 bg-momo-50/70 ring-2 ring-momo-500/25 dark:bg-momo-900/40';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(idx)}
                        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 p-4 transition ${cls}`}
                      >
                        <span className="text-sm font-bold text-[#646A73] dark:text-[#9AA3AE]">
                          {CIRCLED_NUMS[idx]}
                        </span>
                        <div className="flex h-16 w-16 items-center justify-center rounded-xl border-2 border-[#1F2329] bg-white dark:border-[#CBD5E1] dark:bg-[#1B2026]">
                          <ExamSignSvg icon={iconKey} />
                        </div>
                        {isRevealed && (
                          <span className="text-[11px] font-semibold text-center text-[#374151] dark:text-[#CBD5E1]">
                            {currentQ.options[idx]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {currentQ.options.map((opt, idx) => {
                    const isSelected = picked === idx;
                    const isAns = idx === currentQ.answerIndex;
                    let cls =
                      'border-[#E5E9EF] bg-white text-[#1F2329] hover:border-momo-400 dark:border-[#2A323D] dark:bg-[#14181D] dark:text-[#E8ECF2]';
                    if (isRevealed) {
                      if (isAns) {
                        cls =
                          'border-momo-500 bg-momo-50 text-momo-900 dark:bg-momo-950/50 dark:text-momo-200';
                      } else if (isSelected) {
                        cls =
                          'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200';
                      } else {
                        cls =
                          'border-[#ECEFF2] bg-white/60 text-[#9AA3AE] dark:border-[#242B35] dark:bg-[#161B20]';
                      }
                    } else if (isSelected) {
                      cls =
                        'border-momo-500 bg-momo-50/70 text-momo-800 ring-1 ring-momo-500/30 dark:bg-momo-900/40 dark:text-momo-200';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(idx)}
                        className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left font-kr text-sm sm:text-[15px] font-medium transition ${cls}`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isRevealed && isAns
                              ? 'bg-momo-500 text-white'
                              : isRevealed && isSelected
                              ? 'bg-rose-500 text-white'
                              : isSelected
                              ? 'bg-momo-500 text-white'
                              : 'bg-[#F0F2F5] text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="flex-1 leading-relaxed">{opt}</span>
                        {isRevealed && isAns && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-momo-600 dark:text-momo-400" />
                        )}
                        {isRevealed && isSelected && !isAns && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Explanation Panel (shown immediately in Practice Mode, or after Submit in Exam Mode) */}
              {isRevealed && (
                <div className="space-y-3 pt-2 border-t border-[#F0F2F5] dark:border-[#28303A]">
                  <div
                    className={`rounded-xl p-4 text-xs sm:text-sm leading-relaxed ${
                      isCorrect
                        ? 'bg-momo-50 text-momo-900 border border-momo-200/80 dark:bg-momo-950/40 dark:text-momo-200 dark:border-momo-900/60'
                        : 'bg-rose-50 text-rose-900 border border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-900/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold mb-1.5">
                      <span>
                        {isCorrect
                          ? `回答正确 ✓（正确答案：${CIRCLED_NUMS[currentQ.answerIndex]}）`
                          : picked === undefined
                          ? `未作答（正确答案：${CIRCLED_NUMS[currentQ.answerIndex]}）`
                          : `回答有误（你选了 ${CIRCLED_NUMS[picked]}，正确答案：${CIRCLED_NUMS[currentQ.answerIndex]}）`}
                      </span>
                    </div>
                    <p>{currentQ.explanation}</p>
                  </div>

                  {/* Quick capture unfamiliar vocab from exam question */}
                  <form
                    onSubmit={handleCaptureWord}
                    className="flex flex-col gap-1.5 rounded-xl bg-[#F7F9FA] p-3 sm:flex-row sm:items-center dark:bg-[#14181D]"
                  >
                    <span className="flex items-center gap-1 shrink-0 text-[11px] font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                      <Sparkles className="h-3.5 w-3.5 text-momo-500" />
                      做题收词：
                    </span>
                    <input
                      type="text"
                      value={capKr}
                      onChange={(e) => setCapKr(e.target.value)}
                      placeholder="输入本题生词"
                      className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 font-kr text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                    />
                    <input
                      type="text"
                      value={capCn}
                      onChange={(e) => setCapCn(e.target.value)}
                      placeholder="中文释义"
                      className="flex-1 min-w-0 rounded-lg border border-[#DCE1E8] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      入生词本
                    </button>
                  </form>
                </div>
              )}

              {/* Prev / Next Navigation Footer */}
              <div className="flex items-center justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={qIdx === 0}
                  onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-white px-4 py-2.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 disabled:opacity-40 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一题
                </button>

                <span className="text-xs font-semibold tabular-nums text-[#8F959E]">
                  {qIdx + 1} / {visibleQuestions.length}
                </span>

                {qIdx < visibleQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setQIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 rounded-xl bg-momo-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-momo-600"
                  >
                    下一题
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : !submitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitExam}
                    className="inline-flex items-center gap-1 rounded-xl bg-momo-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-momo-600"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    完成交卷
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setWrongOnlyPaper(null);
                      onSelectPaper(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-momo-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-momo-600"
                  >
                    返回考场
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: Sticky 1–20 Answer Sheet Grid (Ergonomic for Y700 Landscape & Desktop) */}
          <div className="lg:col-span-4 lg:sticky lg:top-4 rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1F2329] dark:text-white">
                答题卡（点击跳题）
              </span>
              <span className="text-[11px] text-[#8F959E] tabular-nums">
                已答 {answeredCount} / {questions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {visibleQuestions.map((q, idx) => {
                const ans = answers[q.num];
                const isActive = idx === qIdx;
                const qRevealed =
                  submitted || (runMode === 'practice' && ans !== undefined);
                let cellCls =
                  'border-[#E5E9EF] bg-[#FAFBFD] text-[#646A73] hover:border-momo-400 dark:border-[#2A323D] dark:bg-[#14181D] dark:text-[#9AA3AE]';
                if (qRevealed) {
                  cellCls =
                    ans === q.answerIndex
                      ? 'border-momo-500 bg-momo-500 text-white'
                      : 'border-rose-400 bg-rose-500 text-white';
                } else if (ans !== undefined) {
                  cellCls =
                    'border-momo-400 bg-momo-50 text-momo-700 dark:bg-momo-900/50 dark:text-momo-300';
                }

                return (
                  <button
                    key={q.num}
                    type="button"
                    onClick={() => setQIdx(idx)}
                    className={`flex h-9 items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition ${cellCls} ${
                      isActive ? 'ring-2 ring-momo-500 ring-offset-1 dark:ring-offset-[#1B2026]' : ''
                    }`}
                  >
                    {q.num}
                  </button>
                );
              })}
            </div>

            {!submitted && (
              <button
                type="button"
                onClick={handleSubmitExam}
                className="w-full rounded-xl bg-momo-500 py-2.5 text-xs font-bold text-white transition hover:bg-momo-600"
              >
                交卷批改并生成成绩报告
              </button>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#8F959E] pt-1">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded bg-momo-500" />
                {submitted || runMode === 'practice' ? '答对' : '已选'}
              </span>
              {(submitted || runMode === 'practice') && (
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded bg-rose-500" />
                  答错
                </span>
              )}
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded border border-[#DCE1E8] bg-[#FAFBFD] dark:border-[#323B47] dark:bg-[#14181D]" />
                未答
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW 1: TOPIK MOCK EXAM CENTER DIRECTORY ====================
  const completedPaperCount = Object.keys(state.examHistory).length;
  const totalQuestionsAll = ALL_TOPIK_EXAMS.reduce((s, p) => s + p.questions.length, 0);

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#1F2329] dark:text-white">
            <ClipboardCheck className="h-5 w-5 text-momo-500" />
            TOPIK 全真模拟考场（共 {ALL_TOPIK_EXAMS.length} 套 · {totalQuestionsAll} 题）
          </h1>
          <p className="text-xs text-[#8F959E]">
            含加图立大学 20 题校园原题 + TOPIK I 初级卷 + TOPIK II (3-4级) 进阶卷 + 仿真听力卷
          </p>
        </div>

        <button
          type="button"
          onClick={openWrongBankPractice}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500 hover:text-white dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
        >
          <AlertCircle className="h-3.5 w-3.5" />
          错题本重练 ({state.examWrongIds.length})
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="text-[11px] text-[#8F959E]">已完成套卷</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-momo-600 dark:text-momo-400">
            {completedPaperCount}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">
              / {ALL_TOPIK_EXAMS.length} 套
            </span>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="text-[11px] text-[#8F959E]">总题库量</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#1F2329] dark:text-white">
            {totalQuestionsAll}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">题</span>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="text-[11px] text-[#8F959E]">待消灭错题</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-rose-500">
            {state.examWrongIds.length}
            <span className="ml-1 text-xs font-normal text-[#8F959E]">题</span>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: `全部试卷 (${ALL_TOPIK_EXAMS.length})` },
            { id: 'original', label: '你的校园原题 (1)' },
            {
              id: 'topik1',
              label: `TOPIK I 初级 (${ALL_TOPIK_EXAMS.filter((p) => p.level === 'TOPIK I' || p.isUserOriginal).length})`,
            },
            {
              id: 'topik2',
              label: `TOPIK II 3-4级 (${ALL_TOPIK_EXAMS.filter((p) => p.level === 'TOPIK II (3-4级)').length})`,
            },
            {
              id: 'listening',
              label: `仿真听力卷 (${ALL_TOPIK_EXAMS.filter((p) => p.section === 'listening').length})`,
            },
          ] as { id: PaperFilter; label: string }[]
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === f.id
                ? 'bg-momo-500 text-white'
                : 'bg-white border border-[#ECEFF2] text-[#646A73] hover:text-[#1F2329] dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Exam Paper Cards Grid (Responsive 1 / 2 / 3 columns) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filteredPapers.map((paper) => {
          const rec = state.examHistory[paper.id];
          return (
            <div
              key={paper.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-card transition hover:border-momo-300 hover:shadow-cardHover dark:bg-[#1B2026] ${
                paper.isUserOriginal
                  ? 'border-rose-200 dark:border-rose-900/60'
                  : 'border-[#ECEFF2] dark:border-[#28303A]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${LEVEL_BADGE[paper.level]}`}>
                    {paper.level}
                  </span>
                  {rec ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                      <Award className="h-3 w-3" />
                      最高 {rec.bestScore} 分
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#8F959E] tabular-nums">
                      第 {String(paper.number).padStart(2, '0')} 套
                    </span>
                  )}
                </div>

                <h2 className="text-sm font-bold text-[#1F2329] dark:text-white leading-snug">
                  {paper.title}
                </h2>
                <p className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE] line-clamp-2">
                  {paper.subtitle}
                </p>

                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-[#8F959E]">
                  <span className="flex items-center gap-1">
                    {paper.section === 'listening' ? (
                      <Headphones className="h-3.5 w-3.5 text-sky-500" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 text-momo-500" />
                    )}
                    {paper.questions.length} 题 · 100 分
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {paper.durationMin} 分钟
                  </span>
                  {rec && <span>已考 {rec.attempts} 次</span>}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWrongOnlyPaper(null);
                    setRunMode('exam');
                    onSelectPaper(paper.id);
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl bg-momo-500 py-2 text-xs font-semibold text-white transition hover:bg-momo-600"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  计时模考
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWrongOnlyPaper(null);
                    setRunMode('practice');
                    onSelectPaper(paper.id);
                  }}
                  className="flex items-center justify-center gap-1 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-2 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  逐题刷题
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
