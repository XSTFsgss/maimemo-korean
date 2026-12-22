import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  FilePenLine,
  Flame,
  FolderOpen,
  GraduationCap,
  Headphones,
  Keyboard,
  Layers,
  ListChecks,
  MessageSquareQuote,
  Mic,
  Play,
  Shuffle,
  Sparkles,
  Tv,
  Volume2,
} from 'lucide-react';
import { LearningStore, VocabTrack } from '../store/useLearningStore';
import { BiliVideo } from '../data/videos';
import { ALL_GRAMMAR_LESSONS } from '../data/grammar';
import { ALL_TOPIK_EXAMS } from '../data/topikExams';
import { ALL_DAILY_SENTENCES, SENTENCE_LEVEL_META } from '../data/dailySentences';
import { HOMEWORK_DOCS, HOMEWORK_PDFS } from '../data/homeworkDocs';
import { speakKorean } from '../utils/tts';
import { WordBankTab } from './WordBankPage';
import { SentencesSubTab } from './SentencesPage';

export type StudyMode = 'card' | 'quiz' | 'cloze' | 'dictation' | 'spell';

interface ReviewHomeProps {
  store: LearningStore;
  selectedMode: StudyMode;
  onSelectMode: (mode: StudyMode) => void;
  onStartStudy: (opts: { category: string; onlyHard?: boolean; mode?: StudyMode }) => void;
  onOpenSentences: (sub?: SentencesSubTab) => void;
  onOpenVideos: (video?: BiliVideo) => void;
  onOpenWordBank: (tab?: WordBankTab) => void;
  onOpenGrammar: () => void;
  onOpenExams: (paperId?: string) => void;
  onOpenListening: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
  onOpenDownload: () => void;
}

export const ReviewHome: React.FC<ReviewHomeProps> = ({
  store,
  selectedMode,
  onSelectMode,
  onStartStudy,
  onOpenSentences,
  onOpenVideos,
  onOpenWordBank,
  onOpenGrammar,
  onOpenExams,
  onOpenListening,
  onOpenLibrary,
  onOpenSettings,
  onOpenDownload,
}) => {
  const {
    state,
    allVocab,
    builtinVocabCount,
    builtinBaseCount,
    builtinTopik4Count,
    customVocabCount,
    allDailySentences,
    todayStats,
    updateSettings,
    toggleSentenceDone,
    toggleSentenceBookmark,
    refreshDailySentences,
    showToast,
  } = store;

  const [hideSentenceZh, setHideSentenceZh] = useState(false);
  const [speakingSentenceId, setSpeakingSentenceId] = useState<string | null>(null);

  const totalVocab = allVocab.length;
  const masteredCount = state.mastered.length;
  const hardCount = state.hard.length;
  const learningCount = Math.max(
    0,
    new Set([...state.done, ...state.hard]).size - masteredCount
  );
  const studiedCount = masteredCount + learningCount;
  const unlearnedCount = Math.max(0, totalVocab - studiedCount);
  const studiedPctRaw = totalVocab > 0 ? (studiedCount / totalVocab) * 100 : 0;
  const studiedPctLabel =
    studiedCount === 0
      ? '0.0%'
      : studiedPctRaw < 0.1
      ? '<0.1%'
      : studiedCount < totalVocab && studiedPctRaw >= 99.95
      ? '99.9%'
      : `${studiedPctRaw.toFixed(1)}%`;

  const todayPct =
    todayStats.totalPlanned > 0
      ? Math.min(100, Math.round((todayStats.completedToday / todayStats.totalPlanned) * 100))
      : 100;

  const videoPct =
    state.settings.dailyVideoTarget > 0
      ? Math.min(
          100,
          Math.round((todayStats.videosDoneToday / state.settings.dailyVideoTarget) * 100)
        )
      : 100;

  const grammarTotal = ALL_GRAMMAR_LESSONS.length;
  const grammarDone = state.grammarCompleted.length;
  const grammarPct =
    grammarTotal > 0 ? Math.round((grammarDone / grammarTotal) * 100) : 0;

  const readingDocsTotal = HOMEWORK_DOCS.length + HOMEWORK_PDFS.length;

  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;

  // Check if daily reminder window is active
  const currentHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const showReminderBanner =
    state.settings.reminderEnabled &&
    currentHHmm >= state.settings.reminderTime &&
    (todayStats.remainingCount > 0 ||
      todayStats.videosDoneToday < state.settings.dailyVideoTarget);

  const ctaLabel =
    todayStats.remainingCount === 0
      ? '今日单词已完成 · 再练一轮'
      : todayStats.completedToday > 0
      ? '继续背单词'
      : '开始背单词吧';

  const handleTrackChange = (track: VocabTrack) => {
    updateSettings({ vocabTrack: track });
    const names: Record<VocabTrack, string> = {
      all: `全部词库（内置 ${builtinVocabCount.toLocaleString()} 词${customVocabCount > 0 ? ` + 自建 ${customVocabCount} 词` : ''}）`,
      base: `核心基础词库（${builtinBaseCount.toLocaleString()} 词）`,
      topik4: `TOPIK 4 专攻词库（${builtinTopik4Count.toLocaleString()} 词）`,
    };
    showToast(`已切换每日新词来源：${names[track]}`);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Top MaiMemo Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-momo-500 text-sm font-bold text-white shadow-sm">
              한
            </span>
            <h1 className="text-lg font-bold tracking-tight text-[#1F2329] dark:text-white">
              墨墨韩语 · 首页
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-[#8F959E]">{dateLabel}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] shadow-card transition hover:border-momo-400 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
            title="跨设备同步口令与备份"
          >
            <CloudUpload className="h-3.5 w-3.5 text-momo-500" />
            <span>同步/备份</span>
          </button>

          <button
            type="button"
            onClick={onOpenDownload}
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-momo-200 bg-momo-50 px-3 py-1.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出</span>
          </button>

          <div className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#1F2329] shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A] dark:text-[#E8ECF2]">
            <Flame className="h-3.5 w-3.5 text-momo-500" />
            <span>
              已坚持 <strong className="text-momo-600 dark:text-momo-400">{todayStats.streakDays}</strong> 天
            </span>
          </div>
        </div>
      </div>

      {/* Optional Daily Learning Reminder Banner */}
      {showReminderBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-momo-200 bg-momo-50/80 px-4 py-2.5 text-xs text-momo-800 dark:border-momo-800 dark:bg-momo-950/40 dark:text-momo-200">
          <span className="flex items-center gap-2 font-medium">
            <Bell className="h-4 w-4 text-momo-600 shrink-0" />
            每日 {state.settings.reminderTime} 学习提醒：今日还有 {todayStats.remainingCount} 个单词、
            {Math.max(0, state.settings.dailyVideoTarget - todayStats.videosDoneToday)} 个视频待打卡！
          </span>
          <button
            type="button"
            onClick={() => onStartStudy({ category: '今日', mode: selectedMode })}
            className="rounded-full bg-momo-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-momo-600"
          >
            马上开背
          </button>
        </div>
      )}

      {/* Main 2-Column Dashboard Grid on Desktop & Lenovo Y700 Landscape (lg+) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN (6/12): Today's Core MaiMemo Task Card + Listening Shortcut + Wordbook Progress */}
        <div className="lg:col-span-6 space-y-4">
          {/* Main MaiMemo Today Task Hero Card */}
          <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#646A73] dark:text-[#9AA3AE]">
                <Sparkles className="h-3.5 w-3.5 text-momo-500" />
                <span>今日抗遗忘规划</span>
              </div>

              <div className="flex items-center gap-1 rounded-full bg-[#F4F6F8] p-0.5 dark:bg-[#14181D]">
                {(
                  [
                    { id: 'all', label: '全部' },
                    { id: 'base', label: `基础 ${builtinBaseCount}` },
                    { id: 'topik4', label: `TOPIK4` },
                  ] as { id: VocabTrack; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTrackChange(t.id)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      state.settings.vocabTrack === t.id
                        ? 'bg-momo-500 text-white shadow-sm'
                        : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Giant Dual Counter (Strictly Disjoint New vs Review) */}
            <div className="mt-5 mb-5 grid grid-cols-2 items-center">
              <div className="flex flex-col items-center border-r border-[#F0F2F5] dark:border-[#28303A]">
                <span className="text-[44px] leading-none font-bold tabular-nums tracking-tight text-[#1F2329] dark:text-white">
                  {todayStats.remainingNew}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#646A73] dark:text-[#9AA3AE]">
                  <span className="h-2 w-2 rounded-full bg-momo-500" />
                  今日需新学
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[44px] leading-none font-bold tabular-nums tracking-tight text-[#1F2329] dark:text-white">
                  {todayStats.remainingReview}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#646A73] dark:text-[#9AA3AE]">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  今日待复习
                </span>
              </div>
            </div>

            {/* Non-shrinking Progress Bar */}
            <div className="mb-5">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-[#8F959E]">
                <span>今日单词进度</span>
                <span className="tabular-nums font-medium text-[#1F2329] dark:text-[#E8ECF2]">
                  {todayStats.completedToday} / {todayStats.totalPlanned}
                  {todayStats.attemptedNotPassedToday > 0 && (
                    <span className="ml-1.5 text-[11px] font-semibold text-amber-500">
                      (另有 {todayStats.attemptedNotPassedToday} 词待巩固)
                    </span>
                  )}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
                <div
                  className="h-full rounded-full bg-momo-500 transition-all duration-500"
                  style={{ width: `${todayPct}%` }}
                />
              </div>
            </div>

            {/* Study Mode Selector Pills (5 Modes: Recognition + Cloze + Dictation + Spelling) */}
            <div className="mb-4 grid grid-cols-5 gap-1 rounded-xl bg-[#F4F6F8] p-1 dark:bg-[#14181D]">
              {(
                [
                  { id: 'card', label: '闪卡', icon: Layers },
                  { id: 'quiz', label: '四选一', icon: ListChecks },
                  { id: 'cloze', label: '例句挖空', icon: FilePenLine },
                  { id: 'dictation', label: '盲听听写', icon: Mic },
                  { id: 'spell', label: '看义拼写', icon: Keyboard },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = selectedMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectMode(id)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] font-semibold transition-all ${
                      active
                        ? 'bg-white text-momo-600 shadow-sm dark:bg-[#222831] dark:text-momo-400'
                        : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Primary Green CTA */}
            <button
              type="button"
              onClick={() =>
                onStartStudy({
                  category: todayStats.remainingCount > 0 ? '今日' : '全部',
                  mode: selectedMode,
                })
              }
              className="w-full rounded-xl bg-momo-500 py-3.5 text-base font-semibold text-white shadow-sm transition-all hover:bg-momo-600 active:scale-[0.99]"
            >
              {ctaLabel}
            </button>

            {/* Secondary Quick Links (Hard Book, Listening, Textbook Units) */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  onStartStudy({
                    category: '全部',
                    onlyHard: true,
                    mode: selectedMode,
                  })
                }
                disabled={hardCount === 0}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#E5E9EF] bg-[#FAFBFD] py-2.5 px-2 text-xs font-medium text-[#374151] transition hover:border-momo-300 hover:text-momo-600 disabled:opacity-45 dark:border-[#2A323D] dark:bg-[#15191F] dark:text-[#CBD5E1]"
              >
                <BookOpen className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                <span className="truncate">错题 ({hardCount})</span>
              </button>

              <button
                type="button"
                onClick={onOpenListening}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#E5E9EF] bg-[#FAFBFD] py-2.5 px-2 text-xs font-medium text-[#374151] transition hover:border-momo-300 hover:text-momo-600 dark:border-[#2A323D] dark:bg-[#15191F] dark:text-[#CBD5E1]"
              >
                <Headphones className="h-3.5 w-3.5 text-momo-500 shrink-0" />
                <span className="truncate">听力专项</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenWordBank('textbook')}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#E5E9EF] bg-[#FAFBFD] py-2.5 px-2 text-xs font-medium text-[#374151] transition hover:border-momo-300 hover:text-momo-600 dark:border-[#2A323D] dark:bg-[#15191F] dark:text-[#CBD5E1]"
              >
                <span className="truncate">按课选词</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>

          {/* Today's 5 Random Korean Sentences Card */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-momo-200/70 dark:bg-[#1B2026] dark:border-momo-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400">
                  <MessageSquareQuote className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
                    今日随机 {state.settings.dailySentenceTarget} 句 · 短句精读
                  </h2>
                  <p className="text-[11px] text-[#8F959E]">
                    语料库内置 {ALL_DAILY_SENTENCES.length} 句
                    {state.customSentences.length > 0 ? ` + 收藏 ${state.customSentences.length} 句` : ''} · 今日已打卡 {todayStats.sentencesDoneToday}/{state.settings.dailySentenceTarget}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHideSentenceZh((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    hideSentenceZh
                      ? 'bg-[#1F2329] text-white dark:bg-momo-500'
                      : 'bg-[#F4F6F8] text-[#646A73] hover:text-[#1F2329] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                  }`}
                  title="隐藏或显示中文释义"
                >
                  {hideSentenceZh ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  {hideSentenceZh ? '显中文' : '盲读'}
                </button>
                <button
                  type="button"
                  onClick={() => refreshDailySentences()}
                  className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-2.5 py-1 text-[11px] font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:bg-momo-900/40 dark:text-momo-300"
                  title="重新随机抽取一批短句"
                >
                  <Shuffle className="h-3 w-3" />
                  换一批
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {todayStats.dailySentences.map((s, idx) => {
                const isDone = state.sentenceDone.includes(s.id);
                const isBookmarked = state.sentenceBookmarked.includes(s.id);
                const meta = SENTENCE_LEVEL_META[s.level];
                const isSpeaking = speakingSentenceId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-2.5 transition ${
                      isSpeaking
                        ? 'border-momo-500 bg-momo-50/40 dark:bg-momo-950/20'
                        : isDone
                        ? 'border-momo-200/70 bg-momo-50/25 dark:border-momo-900/40 dark:bg-[#141A18]'
                        : 'border-[#ECEFF2] bg-[#FAFBFD] dark:border-[#28303A] dark:bg-[#14181D]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSpeakingSentenceId(s.id);
                          speakKorean(s.kr, {
                            rate: state.settings.speechRate,
                            onEnd: () =>
                              setSpeakingSentenceId((cur) => (cur === s.id ? null : cur)),
                            onToast: showToast,
                          });
                        }}
                        className="min-w-0 flex-1 text-left"
                        title="点击朗读整句"
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[10px] font-bold tabular-nums text-momo-600 dark:text-momo-400">
                            0{idx + 1}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0 text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.short}
                          </span>
                          <span className="truncate text-[10px] font-medium text-[#8F959E]">
                            {s.grammar}
                          </span>
                        </div>
                        <p className="text-[13.5px] font-bold leading-snug text-[#1F2329] dark:text-white">
                          {s.kr}
                        </p>
                        {!hideSentenceZh && (
                          <p className="mt-1 text-xs leading-snug text-[#646A73] dark:text-[#9AA3AE]">
                            {s.zh}
                          </p>
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSpeakingSentenceId(s.id);
                            speakKorean(s.kr, {
                              rate: state.settings.speechRate,
                              onEnd: () =>
                                setSpeakingSentenceId((cur) => (cur === s.id ? null : cur)),
                              onToast: showToast,
                            });
                          }}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                            isSpeaking
                              ? 'bg-momo-500 text-white'
                              : 'bg-white text-momo-600 border border-[#E5E9EF] hover:border-momo-400 dark:bg-[#1B2026] dark:border-[#2C3540] dark:text-momo-400'
                          }`}
                          aria-label="朗读短句"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSentenceBookmark(s.id)}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                            isBookmarked
                              ? 'border-amber-200 bg-amber-50 text-amber-500 dark:border-amber-800 dark:bg-amber-950/40'
                              : 'border-[#E5E9EF] bg-white text-[#9AA3AE] hover:text-amber-500 dark:border-[#2C3540] dark:bg-[#1B2026]'
                          }`}
                          aria-label="收藏短句"
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSentenceDone(s.id)}
                          className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                            isDone
                              ? 'border-momo-500 bg-momo-500 text-white'
                              : 'border-[#E5E9EF] bg-white text-[#9AA3AE] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#1B2026]'
                          }`}
                          aria-label="打卡短句"
                          title={isDone ? '已打卡' : '打卡已读'}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenSentences('today')}
                className="flex items-center justify-center gap-1 rounded-xl bg-momo-50 py-2 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:bg-momo-900/40 dark:text-momo-300"
              >
                逐句精讲与连播
              </button>
              <button
                type="button"
                onClick={() => onOpenSentences('bank')}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-2 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
              >
                浏览全部 {allDailySentences.length} 句
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Total Wordbook Progress Card */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#1F2329] dark:text-white">
                  总词库进度 · 核心基础 + TOPIK 4
                </h3>
                <p className="text-[11px] text-[#8F959E]">
                  内置 {builtinVocabCount.toLocaleString()} 词（基础 {builtinBaseCount} + TOPIK 4 {builtinTopik4Count}）
                  {customVocabCount > 0 ? ` · 自建 ${customVocabCount} 词` : ''}
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-momo-600 dark:text-momo-400">
                已学 {studiedCount} 词（{studiedPctLabel}）
              </span>
            </div>

            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full bg-momo-500 transition-all duration-500"
                style={{
                  width: `${(masteredCount / Math.max(1, totalVocab)) * 100}%`,
                  minWidth: masteredCount > 0 ? '4px' : undefined,
                }}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-500"
                style={{
                  width: `${(learningCount / Math.max(1, totalVocab)) * 100}%`,
                  minWidth: learningCount > 0 ? '4px' : undefined,
                }}
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F7F9FA] py-2 dark:bg-[#14181D]">
                <div className="text-base font-bold tabular-nums text-momo-600 dark:text-momo-400">
                  {masteredCount}
                </div>
                <div className="text-[11px] text-[#8F959E]">已掌握</div>
              </div>
              <div className="rounded-xl bg-[#F7F9FA] py-2 dark:bg-[#14181D]">
                <div className="text-base font-bold tabular-nums text-amber-500">
                  {learningCount}
                </div>
                <div className="text-[11px] text-[#8F959E]">巩固/生词</div>
              </div>
              <div className="rounded-xl bg-[#F7F9FA] py-2 dark:bg-[#14181D]">
                <div className="text-base font-bold tabular-nums text-[#646A73] dark:text-[#9AA3AE]">
                  {unlearnedCount}
                </div>
                <div className="text-[11px] text-[#8F959E]">未学习</div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (6/12): Today's 4 Bilibili Videos + Grammar & Reading Library */}
        <div className="lg:col-span-6 space-y-4">
          {/* Today's 4 Bilibili Videos Immersion Card */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400">
                  <Tv className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#1F2329] dark:text-white">
                    今日视频听读
                  </h2>
                  <p className="text-[11px] text-[#8F959E]">
                    韩国人艺率 & 小鱼03Y0 · 每日 {state.settings.dailyVideoTarget} 个
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenVideos()}
                className="flex items-center gap-1 rounded-full bg-momo-50 px-3 py-1 text-xs font-semibold text-momo-600 transition hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
              >
                <span>
                  {todayStats.videosDoneToday}/{state.settings.dailyVideoTarget}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full rounded-full bg-momo-500 transition-all duration-500"
                style={{ width: `${videoPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {todayStats.dailyVideos.map((video, idx) => {
                const done = Boolean(state.videoProgress[video.bvid]?.completed);
                return (
                  <button
                    key={video.bvid}
                    type="button"
                    onClick={() => onOpenVideos(video)}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-[#ECEFF2] bg-[#FAFBFD] text-left transition hover:border-momo-300 hover:shadow-sm dark:border-[#28303A] dark:bg-[#14181D]"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      <img
                        src={video.thumbnail}
                        alt={video.shortTitle}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                      <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        0{idx + 1}
                      </span>
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                        {video.duration}
                      </span>
                      {done ? (
                        <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-momo-500 text-white shadow">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-momo-500/90 text-white shadow-md">
                            <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <div className="line-clamp-1 text-xs font-medium text-[#1F2329] dark:text-[#E8ECF2]">
                        {video.shortTitle}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-[#8F959E]">
                        <span
                          className={
                            video.creator === 'yishuai'
                              ? 'text-momo-600 dark:text-momo-400'
                              : 'text-sky-600 dark:text-sky-400'
                          }
                        >
                          {video.creatorName}
                        </span>
                        <span>{done ? '已打卡' : '待观看'}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TOPIK Mock Exam Center Quick Card */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-momo-200/80 dark:border-momo-900/60 dark:bg-[#1B2026]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                    TOPIK 全真模拟考场（{ALL_TOPIK_EXAMS.length} 套卷）
                  </h2>
                  <p className="truncate text-[11px] text-[#8F959E]">
                    含校园原题 20 题 + TOPIK I / II (3-4级) + 仿真听力卷
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-momo-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                已考 {Object.keys(state.examHistory).length}/{ALL_TOPIK_EXAMS.length}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenExams('exam-01-cuk')}
                className="flex items-center justify-center gap-1 rounded-xl bg-momo-500 py-2 text-xs font-semibold text-white transition hover:bg-momo-600"
              >
                做校园原题（20题）
              </button>
              <button
                type="button"
                onClick={() => onOpenExams()}
                className="flex items-center justify-center gap-1 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-2 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
              >
                进入全部 {ALL_TOPIK_EXAMS.length} 套卷
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Complete Grammar + Reading Library Quick Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onOpenGrammar}
              className="w-full text-left rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] transition hover:border-momo-300 dark:bg-[#1B2026] dark:border-[#28303A]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                      完整韩语语法
                    </h2>
                    <p className="truncate text-[11px] text-[#8F959E]">
                      8 阶 {grammarTotal} 讲 · 与词汇互通
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-momo-600 dark:text-momo-400">
                  <span>
                    {grammarDone}/{grammarTotal}
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
                <div
                  className="h-full rounded-full bg-momo-500 transition-all duration-500"
                  style={{ width: `${grammarPct}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenLibrary}
              className="w-full text-left rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] transition hover:border-momo-300 dark:bg-[#1B2026] dark:border-[#28303A]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-900/40 dark:text-sky-400">
                    <FolderOpen className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                      讲义与教材 ({readingDocsTotal})
                    </h2>
                    <p className="truncate text-[11px] text-[#8F959E]">
                      {HOMEWORK_DOCS.length} 份精读讲义 · {HOMEWORK_PDFS.length} 本 PDF
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 text-xs font-bold text-sky-600 dark:text-sky-400">
                  <span>阅读</span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-[#8F959E]">
                <span>支持站内韩语朗读、检索与一键收词</span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
