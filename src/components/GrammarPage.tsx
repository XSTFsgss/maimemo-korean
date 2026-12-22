import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  HelpCircle,
  Plus,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALL_GRAMMAR_LESSONS,
  GRAMMAR_MODULES,
  GrammarLesson,
  GrammarLevel,
} from '../data/grammar';
import { VocabItem } from '../data/vocab';
import { getRelatedVocabForGrammar } from '../data/wordGrammarLinks';
import { LearningStore } from '../store/useLearningStore';
import { speakKorean } from '../utils/tts';
import { WordDetailModal } from './WordDetailModal';

interface GrammarPageProps {
  store: LearningStore;
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string | null) => void;
  onOpenDownload: () => void;
}

function renderHighlightedKorean(sentence: string, highlight: string) {
  if (!highlight || !sentence.includes(highlight)) return sentence;
  const idx = sentence.indexOf(highlight);
  return (
    <>
      {sentence.slice(0, idx)}
      <span className="rounded bg-momo-100 px-1 text-momo-800 dark:bg-momo-900/60 dark:text-momo-300">
        {highlight}
      </span>
      {sentence.slice(idx + highlight.length)}
    </>
  );
}

const LEVEL_COLORS: Record<GrammarLevel, string> = {
  入门: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'TOPIK 1-2': 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300',
  'TOPIK 3': 'bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  'TOPIK 4': 'bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
};

export const GrammarPage: React.FC<GrammarPageProps> = ({
  store,
  selectedLessonId,
  onSelectLesson,
  onOpenDownload,
}) => {
  const {
    state,
    allVocab,
    toggleGrammarCompleted,
    markGrammarQuizPassed,
    toggleGrammarBookmarked,
    addCustomWord,
    showToast,
  } = store;

  const [levelFilter, setLevelFilter] = useState<'all' | GrammarLevel | 'bookmarked' | 'todo'>('all');
  const [search, setSearch] = useState('');
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [modalWord, setModalWord] = useState<VocabItem | null>(null);

  useEffect(() => {
    setQuizChoice(null);
  }, [selectedLessonId]);

  const completedSet = useMemo(
    () => new Set(state.grammarCompleted),
    [state.grammarCompleted]
  );
  const quizPassedSet = useMemo(
    () => new Set(state.grammarQuizPassed),
    [state.grammarQuizPassed]
  );
  const bookmarkedSet = useMemo(
    () => new Set(state.grammarBookmarked),
    [state.grammarBookmarked]
  );

  const totalLessons = ALL_GRAMMAR_LESSONS.length;
  const completedCount = state.grammarCompleted.length;
  const overallPct =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GRAMMAR_MODULES.map((mod) => {
      const lessons = mod.lessons.filter((l) => {
        if (levelFilter === 'bookmarked' && !bookmarkedSet.has(l.id)) return false;
        if (levelFilter === 'todo' && completedSet.has(l.id)) return false;
        if (
          levelFilter !== 'all' &&
          levelFilter !== 'bookmarked' &&
          levelFilter !== 'todo' &&
          l.level !== levelFilter
        ) {
          return false;
        }
        if (q) {
          return (
            l.pattern.toLowerCase().includes(q) ||
            l.title.toLowerCase().includes(q) ||
            l.explanation.toLowerCase().includes(q) ||
            l.connection.toLowerCase().includes(q) ||
            l.examples.some(
              (ex) =>
                ex.kr.toLowerCase().includes(q) || ex.cn.toLowerCase().includes(q)
            )
          );
        }
        return true;
      });
      return { ...mod, lessons };
    }).filter((m) => m.lessons.length > 0);
  }, [levelFilter, search, bookmarkedSet, completedSet]);

  const activeLessonIdx = useMemo(
    () => ALL_GRAMMAR_LESSONS.findIndex((l) => l.id === selectedLessonId),
    [selectedLessonId]
  );

  // On desktop/Y700 landscape master-detail, default right pane to first lesson if none picked
  const desktopDetailLesson =
    activeLessonIdx >= 0 ? ALL_GRAMMAR_LESSONS[activeLessonIdx] : ALL_GRAMMAR_LESSONS[0];
  const desktopDetailIdx = activeLessonIdx >= 0 ? activeLessonIdx : 0;

  const activeLesson =
    activeLessonIdx >= 0 ? ALL_GRAMMAR_LESSONS[activeLessonIdx] : null;

  const openLesson = (lesson: GrammarLesson) => {
    onSelectLesson(lesson.id);
    setQuizChoice(null);
  };

  /** Reusable Lesson Detail renderer (used full-screen on mobile/portrait AND right pane on Y700 landscape/desktop) */
  const renderLessonDetail = (
    lesson: (typeof ALL_GRAMMAR_LESSONS)[number],
    lessonIdx: number,
    showBackBtn: boolean
  ) => {
    const isDone = completedSet.has(lesson.id);
    const isQuizPassed = quizPassedSet.has(lesson.id);
    const isStarred = bookmarkedSet.has(lesson.id);
    const prevLesson = lessonIdx > 0 ? ALL_GRAMMAR_LESSONS[lessonIdx - 1] : null;
    const nextLesson =
      lessonIdx < ALL_GRAMMAR_LESSONS.length - 1
        ? ALL_GRAMMAR_LESSONS[lessonIdx + 1]
        : null;
    const linkedVocab = getRelatedVocabForGrammar(lesson.id, allVocab);

    return (
      <div key={lesson.id} className="animate-card space-y-4">
        {/* Top Detail Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {showBackBtn ? (
            <button
              type="button"
              onClick={() => onSelectLesson(null)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#374151] shadow-card border border-[#ECEFF2] hover:border-momo-300 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
            >
              <ArrowLeft className="h-4 w-4" />
              返回语法目录
            </button>
          ) : (
            <span className="text-xs font-semibold text-[#8F959E]">
              第 {lessonIdx + 1} / {totalLessons} 讲 · 可收藏当前链接
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                toggleGrammarBookmarked(lesson.id);
                showToast(isStarred ? '已取消收藏' : '已收藏重点语法');
              }}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isStarred
                  ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-[#ECEFF2] bg-white text-[#646A73] hover:text-amber-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isStarred ? 'fill-current' : ''}`} />
              {isStarred ? '已收藏' : '收藏'}
            </button>

            <button
              type="button"
              onClick={() => {
                toggleGrammarCompleted(lesson.id);
                if (!isDone) showToast('本讲语法已手动标记掌握！');
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isDone
                  ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                  : 'bg-momo-500 text-white hover:bg-momo-600'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isDone ? '已掌握 ✓' : '标记已掌握'}
            </button>
          </div>
        </div>

        {/* Core Grammar Card */}
        <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-4 dark:border-[#28303A] dark:bg-[#1B2026]">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${LEVEL_COLORS[lesson.level]}`}>
                {lesson.level}
              </span>
              <span className="text-xs text-[#8F959E]">{lesson.moduleTitle}</span>
              {isQuizPassed && (
                <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                  随堂测验已通过 ✓
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-kr text-2xl font-bold text-[#1F2329] dark:text-white">
                  {lesson.pattern}
                </h2>
                <p className="mt-1 text-base font-semibold text-momo-600 dark:text-momo-400">
                  {lesson.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => addCustomWord(lesson.pattern, lesson.title, '语法')}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-momo-200 bg-momo-50 px-3 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                收入生词本
              </button>
            </div>
          </div>

          {/* Connection Formula */}
          <div className="rounded-xl border border-momo-100 bg-momo-50/60 p-3.5 dark:border-momo-900/60 dark:bg-momo-950/30">
            <div className="text-[11px] font-bold text-momo-700 dark:text-momo-300">
              接续公式与形态规则
            </div>
            <div className="mt-1 font-kr text-sm font-semibold text-[#1F2329] dark:text-white leading-relaxed">
              {lesson.connection}
            </div>
          </div>

          {/* Detailed Explanation */}
          <div>
            <div className="text-xs font-bold text-[#646A73] dark:text-[#9AA3AE] mb-1.5">
              核心详解与使用场景
            </div>
            <p className="text-sm leading-7 text-[#1F2329] dark:text-[#E8ECF2]">
              {lesson.explanation}
            </p>
          </div>

          {/* Confusable Grammar Comparison */}
          {lesson.compare && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                易混辨析 / 避坑指南
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                {lesson.compare}
              </p>
            </div>
          )}

          {/* Bidirectional Grammar -> Vocabulary Links */}
          {linkedVocab.length > 0 && (
            <div className="border-t border-[#F0F2F5] pt-3.5 dark:border-[#28303A]">
              <div className="mb-2 text-xs font-bold text-[#646A73] dark:text-[#9AA3AE]">
                关联高频词条（点击查看词条例句与音变）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {linkedVocab.map((w) => (
                  <button
                    key={w.korean}
                    type="button"
                    onClick={() => setModalWord(w)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E9EF] bg-[#FAFBFD] px-2.5 py-1 text-xs transition hover:border-momo-400 hover:bg-momo-50/50 dark:border-[#2A323D] dark:bg-[#14181D]"
                  >
                    <span className="font-kr font-bold text-[#1F2329] dark:text-white">
                      {w.korean}
                    </span>
                    <span className="text-[11px] text-[#8F959E] max-w-[90px] truncate">
                      {w.meaning}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Examples with Native Korean TTS */}
        <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="text-sm font-bold text-[#1F2329] dark:text-white">
            地道中韩双语例句（点击喇叭跟读）
          </div>
          <div className="space-y-2.5">
            {lesson.examples.map((ex, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-xl bg-[#F7F9FA] p-3.5 dark:bg-[#14181D]"
              >
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      speakKorean(ex.kr, {
                        rate: state.settings.speechRate,
                        onToast: showToast,
                      })
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-momo-500 text-white shadow-sm hover:bg-momo-600"
                    title="正常朗读"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      speakKorean(ex.kr, { rate: 0.62, onToast: showToast })
                    }
                    className="rounded bg-white px-1 py-0.5 text-[9px] font-semibold text-[#646A73] border border-[#E5E9EF] hover:text-momo-600 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#9AA3AE]"
                  >
                    慢速
                  </button>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="font-kr text-base font-bold text-[#1F2329] dark:text-white leading-snug">
                    {renderHighlightedKorean(ex.kr, ex.highlight)}
                  </div>
                  <div className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                    {ex.cn}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Mini-Quiz (P1 #5 Fix: does NOT auto-mark "已掌握" on 1 correct answer) */}
        <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#1F2329] dark:text-white">
              <HelpCircle className="h-4 w-4 text-momo-500" />
              随堂小测验（即学即练）
            </div>
            <span className="text-[11px] text-[#8F959E]">
              测验通过 ≠ 已掌握，消化例句后再手动点「标记已掌握」
            </span>
          </div>
          <p className="font-kr text-sm font-semibold text-[#1F2329] dark:text-[#E8ECF2] leading-relaxed">
            {lesson.quiz.question}
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {lesson.quiz.options.map((opt, idx) => {
              const isAnswer = idx === lesson.quiz.answerIndex;
              const isPicked = quizChoice === idx;
              let cls =
                'border-[#E5E9EF] bg-[#FAFBFD] text-[#1F2329] hover:border-momo-400 dark:border-[#2A323D] dark:bg-[#14181D] dark:text-[#E8ECF2]';
              if (quizChoice !== null) {
                if (isAnswer) {
                  cls =
                    'border-momo-500 bg-momo-50 text-momo-800 dark:bg-momo-900/40 dark:text-momo-200';
                } else if (isPicked) {
                  cls =
                    'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200';
                } else {
                  cls =
                    'border-[#ECEFF2] bg-white/50 text-[#9AA3AE] dark:border-[#242B35] dark:bg-[#161B20]';
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={quizChoice !== null}
                  onClick={() => {
                    setQuizChoice(idx);
                    if (idx === lesson.quiz.answerIndex) {
                      markGrammarQuizPassed(lesson.id);
                    }
                  }}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left font-kr text-sm font-medium transition ${cls}`}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-black/5 text-xs font-bold dark:bg-white/10">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          {quizChoice !== null && (
            <div
              className={`rounded-xl p-3.5 text-xs leading-relaxed space-y-2 ${
                quizChoice === lesson.quiz.answerIndex
                  ? 'bg-momo-50 text-momo-800 dark:bg-momo-900/40 dark:text-momo-200'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              <div>
                <strong>
                  {quizChoice === lesson.quiz.answerIndex
                    ? '随堂测验通过 ✓：'
                    : '再仔细看看：'}
                </strong>
                {lesson.quiz.explanation}
              </div>

              {quizChoice === lesson.quiz.answerIndex && !isDone && (
                <button
                  type="button"
                  onClick={() => {
                    toggleGrammarCompleted(lesson.id);
                    showToast('已确认标记本讲语法为「已掌握」');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已充分理解例句，标记本讲「已掌握」
                </button>
              )}
            </div>
          )}
        </div>

        {/* Prev / Next Lesson Footer */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!prevLesson}
            onClick={() => prevLesson && openLesson(prevLesson)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-white py-3 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 disabled:opacity-40 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
          >
            <ChevronLeft className="h-4 w-4" />
            上一讲
          </button>
          <button
            type="button"
            disabled={!nextLesson}
            onClick={() => nextLesson && openLesson(nextLesson)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 py-3 text-xs font-semibold text-white transition hover:bg-momo-600 disabled:opacity-40"
          >
            下一讲
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  /** Reusable Directory List (compact 1-col in desktop master pane, 2-col on portrait tablet) */
  const renderDirectoryList = (compact: boolean) => (
    <div className="space-y-3">
      {/* Search & Level Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA3AE]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索语法公式（如 에 / 는데 / 鼻音化 / 间接引语）..."
            className="w-full rounded-xl border border-[#ECEFF2] bg-white py-2 pl-9 pr-8 text-xs sm:text-sm shadow-card outline-none focus:border-momo-500 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-white"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9AA3AE]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: `全部 (${totalLessons})` },
              { id: '入门', label: '入门' },
              { id: 'TOPIK 1-2', label: 'TOPIK 1-2' },
              { id: 'TOPIK 3', label: 'TOPIK 3' },
              { id: 'TOPIK 4', label: 'TOPIK 4' },
              { id: 'bookmarked', label: `收藏 (${state.grammarBookmarked.length})` },
              { id: 'todo', label: '未掌握' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLevelFilter(f.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                levelFilter === f.id
                  ? 'bg-momo-500 text-white'
                  : 'bg-white border border-[#ECEFF2] text-[#646A73] hover:text-[#1F2329] dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filteredModules.length === 0 ? (
        <div className="rounded-2xl bg-white py-10 text-center text-xs text-[#8F959E] shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          没有找到符合条件的语法条目，试试切换筛选或清空搜索词
        </div>
      ) : (
        <div className="space-y-3">
          {filteredModules.map((mod) => {
            const modDone = mod.lessons.filter((l) => completedSet.has(l.id)).length;
            return (
              <div
                key={mod.id}
                className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]"
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-momo-500 shrink-0" />
                      <h2 className="truncate text-xs sm:text-sm font-bold text-[#1F2329] dark:text-white">
                        {mod.title}
                      </h2>
                    </div>
                    {!compact && (
                      <p className="mt-0.5 text-xs text-[#8F959E]">{mod.subtitle}</p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F2F5F8] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                    {modDone}/{mod.lessons.length}
                  </span>
                </div>

                <div className={compact ? 'space-y-1.5' : 'grid grid-cols-1 gap-2 sm:grid-cols-2'}>
                  {mod.lessons.map((lesson) => {
                    const done = completedSet.has(lesson.id);
                    const passed = quizPassedSet.has(lesson.id);
                    const starred = bookmarkedSet.has(lesson.id);
                    const isSelected = desktopDetailLesson?.id === lesson.id;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => openLesson(lesson)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition ${
                          compact && isSelected
                            ? 'border-momo-500 bg-momo-50/70 dark:bg-momo-900/40'
                            : done
                            ? 'border-momo-200/80 bg-momo-50/35 hover:border-momo-400 dark:border-momo-900/60 dark:bg-momo-950/25'
                            : 'border-[#F0F2F5] bg-[#FAFBFD] hover:border-momo-300 dark:border-[#252C36] dark:bg-[#14181D]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-kr text-xs sm:text-sm font-bold text-[#1F2329] dark:text-white">
                              {lesson.pattern}
                            </span>
                            {starred && (
                              <Bookmark className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#646A73] dark:text-[#9AA3AE]">
                            {lesson.title}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {done ? (
                            <CheckCircle2 className="h-4 w-4 text-momo-500" />
                          ) : passed ? (
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
                              测过
                            </span>
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[#B0B7C3]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Shared Header + Progress Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
            完整韩语语法教学
          </h1>
          <p className="text-xs text-[#8F959E]">
            零基础入门 → TOPIK 4 · {GRAMMAR_MODULES.length} 大阶梯 · {totalLessons} 讲全精讲（已掌握 {completedCount}/{totalLessons} · {overallPct}%）
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDownload}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-momo-200 bg-momo-50 px-3.5 py-1.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
        >
          <Download className="h-3.5 w-3.5" />
          下载语法手册
        </button>
      </div>

      {/* Slim Progress Card */}
      <div className="rounded-2xl bg-white px-4 py-3 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2329] dark:text-white">
            <GraduationCap className="h-4 w-4 text-momo-500" />
            语法课程掌握进度
          </div>
          <span className="text-xs font-bold tabular-nums text-momo-600 dark:text-momo-400">
            已掌握 {completedCount}/{totalLessons} · 测验通过 {state.grammarQuizPassed.length}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
          <div
            className="h-full rounded-full bg-momo-500 transition-all duration-500"
            style={{ width: `${overallPct}%` }}
          />
        </div>
      </div>

      {/* Mobile & Portrait-Tablet (< lg): Single-pane toggle between Directory & Detail */}
      <div className="lg:hidden">
        {activeLesson
          ? renderLessonDetail(activeLesson, activeLessonIdx, true)
          : renderDirectoryList(false)}
      </div>

      {/* Lenovo Y700 Landscape & Desktop (lg+): Master-Detail Split Pane */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 lg:items-start">
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto lg:pr-1">
          {renderDirectoryList(true)}
        </div>
        <div className="lg:col-span-7 xl:col-span-8">
          {desktopDetailLesson &&
            renderLessonDetail(desktopDetailLesson, desktopDetailIdx, false)}
        </div>
      </div>

      {/* Word Detail Modal when clicking a linked vocab pill inside Grammar */}
      <WordDetailModal
        word={modalWord}
        store={store}
        onClose={() => setModalWord(null)}
        onOpenGrammarLesson={(id) => onSelectLesson(id)}
      />
    </div>
  );
};
