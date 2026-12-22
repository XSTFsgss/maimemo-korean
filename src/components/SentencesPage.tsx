import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  Languages,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  ALL_DAILY_SENTENCES,
  DailySentenceItem,
  SENTENCE_LEVEL_META,
  SENTENCE_TOPICS,
  SentenceLevel,
  SentenceTopic,
} from '../data/dailySentences';
import { LearningStore, SentenceLevelFilter } from '../store/useLearningStore';
import { speakKorean } from '../utils/tts';

export type SentencesSubTab = 'today' | 'bank';
type RevealMode = 'both' | 'hideZh' | 'hideKr';
type StatusFilter = 'all' | 'user' | 'custom' | 'undone' | 'done' | 'bookmarked';

interface SentencesPageProps {
  store: LearningStore;
  initialSubTab?: SentencesSubTab;
  onSubTabChange?: (tab: SentencesSubTab) => void;
}

const PAGE_SIZE = 30;

export const SentencesPage: React.FC<SentencesPageProps> = ({
  store,
  initialSubTab = 'today',
  onSubTabChange,
}) => {
  const {
    state,
    allDailySentences,
    todayStats,
    vocabMap,
    hardSet,
    masteredSet,
    toggleSentenceDone,
    toggleSentenceBookmark,
    deleteCustomSentence,
    refreshDailySentences,
    addToHard,
    showToast,
  } = store;

  const [subTab, setSubTab] = useState<SentencesSubTab>(initialSubTab);
  const [revealMode, setRevealMode] = useState<RevealMode>('both');
  const [peekedIds, setPeekedIds] = useState<Record<string, boolean>>({});
  const [speechRate, setSpeechRate] = useState<number>(state.settings.speechRate || 0.85);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const autoPlayAbortRef = useRef(false);

  // Full bank filters
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | SentenceLevel>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | SentenceTopic>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    return () => {
      autoPlayAbortRef.current = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const doneSet = useMemo(() => new Set(state.sentenceDone), [state.sentenceDone]);
  const bookmarkSet = useMemo(
    () => new Set(state.sentenceBookmarked),
    [state.sentenceBookmarked]
  );

  const dailyList = todayStats.dailySentences;
  const dailyTarget = state.settings.dailySentenceTarget;
  const dailyDoneCount = todayStats.sentencesDoneToday;
  const dailyPct =
    dailyTarget > 0 ? Math.min(100, Math.round((dailyDoneCount / dailyTarget) * 100)) : 100;

  const switchSubTab = (tab: SentencesSubTab) => {
    setSubTab(tab);
    onSubTabChange?.(tab);
  };

  const stopAutoPlay = () => {
    autoPlayAbortRef.current = true;
    setIsAutoPlaying(false);
    setSpeakingId(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  const handleSpeak = (item: DailySentenceItem, customRate?: number) => {
    stopAutoPlay();
    setSpeakingId(item.id);
    speakKorean(item.kr, {
      rate: customRate ?? speechRate,
      onEnd: () => setSpeakingId((cur) => (cur === item.id ? null : cur)),
      onToast: showToast,
    });
  };

  const handleToggleAutoPlay = () => {
    if (isAutoPlaying) {
      stopAutoPlay();
      return;
    }
    if (dailyList.length === 0) return;
    autoPlayAbortRef.current = false;
    setIsAutoPlaying(true);

    const playAt = (idx: number) => {
      if (autoPlayAbortRef.current || idx >= dailyList.length) {
        setIsAutoPlaying(false);
        setSpeakingId(null);
        return;
      }
      const item = dailyList[idx];
      setSpeakingId(item.id);
      speakKorean(item.kr, {
        rate: speechRate,
        quiet: idx > 0,
        onToast: showToast,
        onEnd: () => {
          if (autoPlayAbortRef.current) {
            setIsAutoPlaying(false);
            setSpeakingId(null);
            return;
          }
          setTimeout(() => playAt(idx + 1), 650);
        },
      });
    };

    playAt(0);
  };

  const handleRefreshBatch = (lv?: SentenceLevelFilter) => {
    stopAutoPlay();
    setPeekedIds({});
    refreshDailySentences(lv);
  };

  const togglePeek = (id: string) => {
    setPeekedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCollectKeyword = (kw: string) => {
    const found = vocabMap.get(kw);
    if (found) {
      if (hardSet.has(kw)) {
        showToast(`「${kw}（${found.meaning}）」已在生词本中`);
      } else {
        addToHard(kw);
        showToast(`已收词「${kw} · ${found.meaning}」到墨墨生词本`);
      }
    } else {
      speakKorean(kw, { rate: speechRate, quiet: true });
      showToast(`已朗读「${kw}」`);
    }
  };

  const filteredBank = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDailySentences.filter((s) => {
      if (levelFilter !== 'all' && s.level !== levelFilter) return false;
      if (topicFilter !== 'all' && s.topic !== topicFilter) return false;
      if (statusFilter === 'user' && !s.isUserExample) return false;
      if (statusFilter === 'custom' && !s.isCustom) return false;
      if (statusFilter === 'undone' && doneSet.has(s.id)) return false;
      if (statusFilter === 'done' && !doneSet.has(s.id)) return false;
      if (statusFilter === 'bookmarked' && !bookmarkSet.has(s.id)) return false;
      if (q) {
        const hay = `${s.kr} ${s.zh} ${s.grammar} ${s.note} ${s.topic} ${(s.keyWords || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allDailySentences, search, levelFilter, topicFilter, statusFilter, doneSet, bookmarkSet]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, levelFilter, topicFilter, statusFilter]);

  const levelCounts = useMemo(() => {
    const counts = { TOPIK1: 0, TOPIK2_3: 0, TOPIK2_4: 0 };
    for (const s of allDailySentences) counts[s.level] += 1;
    return counts;
  }, [allDailySentences]);

  const renderSentenceCard = (item: DailySentenceItem, indexBadge?: string) => {
    const isDone = doneSet.has(item.id);
    const isBookmarked = bookmarkSet.has(item.id);
    const isSpeaking = speakingId === item.id;
    const isPeeked = Boolean(peekedIds[item.id]);
    const hideZh = revealMode === 'hideZh' && !isPeeked;
    const hideKr = revealMode === 'hideKr' && !isPeeked;
    const meta = SENTENCE_LEVEL_META[item.level];

    return (
      <div
        key={item.id}
        className={`rounded-2xl border bg-white p-4 shadow-card transition dark:bg-[#1B2026] ${
          isSpeaking
            ? 'border-momo-500 ring-2 ring-momo-500/20'
            : isDone
            ? 'border-momo-200/80 dark:border-momo-900/60'
            : 'border-[#ECEFF2] dark:border-[#28303A]'
        }`}
      >
        {/* Card Header: badges + quick actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {indexBadge && (
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-momo-500 text-xs font-bold tabular-nums text-white">
                {indexBadge}
              </span>
            )}
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
            >
              {meta.short}
            </span>
            <span className="rounded-full bg-[#F4F6F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#14181D] dark:text-[#9AA3AE]">
              {item.topic}
            </span>
            {item.isUserExample && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                你的原句
              </span>
            )}
            {item.isCustom && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
                讲义收藏
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {item.isCustom && (
              <button
                type="button"
                onClick={() => {
                  deleteCustomSentence(item.id);
                  showToast('已删除该收藏短句');
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F4F6F8] text-[#8F959E] transition hover:bg-rose-50 hover:text-rose-500 dark:bg-[#14181D] dark:hover:bg-rose-950/40"
                title="删除此收藏短句"
                aria-label="删除此收藏短句"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSpeak(item, 0.72)}
              className="rounded-lg bg-[#F4F6F8] px-2 py-1 text-[11px] font-semibold text-[#646A73] transition hover:bg-momo-50 hover:text-momo-600 dark:bg-[#14181D] dark:text-[#9AA3AE]"
              title="慢速跟读 (0.72x)"
            >
              慢速
            </button>
            <button
              type="button"
              onClick={() => handleSpeak(item)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                isSpeaking
                  ? 'bg-momo-500 text-white'
                  : 'bg-momo-50 text-momo-600 hover:bg-momo-500 hover:text-white dark:bg-momo-900/40 dark:text-momo-300'
              }`}
              aria-label="朗读韩语句子"
              title="朗读韩语"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleSentenceBookmark(item.id)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                isBookmarked
                  ? 'bg-amber-50 text-amber-500 dark:bg-amber-950/50 dark:text-amber-400'
                  : 'bg-[#F4F6F8] text-[#8F959E] hover:text-amber-500 dark:bg-[#14181D]'
              }`}
              aria-label={isBookmarked ? '取消收藏' : '收藏句子'}
              title={isBookmarked ? '取消收藏' : '收藏句子'}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        {/* Korean Sentence */}
        <div className="mt-3">
          {hideKr ? (
            <button
              type="button"
              onClick={() => togglePeek(item.id)}
              className="flex w-full items-center justify-between rounded-xl border border-dashed border-momo-300 bg-momo-50/50 px-3.5 py-3 text-left text-xs font-medium text-momo-700 transition hover:bg-momo-50 dark:border-momo-800 dark:bg-momo-950/30 dark:text-momo-300"
            >
              <span>先尝试根据中文口译/默写韩语，点击显示原句</span>
              <Eye className="h-4 w-4 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSpeak(item)}
              className="group block w-full text-left"
              title="点击朗读整句"
            >
              <p className="text-[17px] sm:text-[18px] font-bold leading-relaxed tracking-tight text-[#1F2329] group-hover:text-momo-700 dark:text-white dark:group-hover:text-momo-300">
                {item.kr}
              </p>
            </button>
          )}
        </div>

        {/* Chinese Translation */}
        <div className="mt-2">
          {hideZh ? (
            <button
              type="button"
              onClick={() => togglePeek(item.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#D5DCE5] bg-[#FAFBFD] px-3 py-1.5 text-xs font-medium text-[#646A73] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
            >
              <Eye className="h-3.5 w-3.5" />
              点击显示中文释义与解析
            </button>
          ) : (
            <p className="text-sm leading-relaxed text-[#4E5969] dark:text-[#CBD5E1]">
              {item.zh}
            </p>
          )}
        </div>

        {/* Grammar & Usage Note (hidden only when blind-reading Zh and not peeked) */}
        {!hideZh && !hideKr && (
          <div className="mt-3 rounded-xl bg-[#F7F9FA] px-3 py-2.5 text-xs dark:bg-[#14181D]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-momo-100 px-1.5 py-0.5 text-[11px] font-bold text-momo-700 dark:bg-momo-900/50 dark:text-momo-300">
                {item.grammar}
              </span>
              <span className="text-[#4E5969] dark:text-[#A9B2BE] leading-relaxed">
                {item.note}
              </span>
            </div>
          </div>
        )}

        {/* Footer: Key Words + Check-in Button */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0F2F5] dark:border-[#262D37]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(item.keyWords || []).map((kw) => {
              const vocab = vocabMap.get(kw);
              const inHard = hardSet.has(kw);
              const inMaster = masteredSet.has(kw);
              return (
                <button
                  key={kw}
                  type="button"
                  onClick={() => handleCollectKeyword(kw)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                    inHard
                      ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                      : inMaster
                      ? 'border-momo-200 bg-momo-50 text-momo-700 dark:border-momo-800 dark:bg-momo-950/40 dark:text-momo-300'
                      : 'border-[#E5E9EF] bg-[#FAFBFD] text-[#4E5969] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]'
                  }`}
                  title={
                    vocab
                      ? `${kw} · ${vocab.meaning}（点击加入生词本）`
                      : `点击朗读「${kw}」`
                  }
                >
                  <span>{kw}</span>
                  {vocab && !inHard && !inMaster && <Plus className="h-3 w-3 text-momo-500" />}
                  {inHard && <span className="text-[10px]">生词</span>}
                </button>
              );
            })}
            {(revealMode !== 'both' && isPeeked) && (
              <button
                type="button"
                onClick={() => togglePeek(item.id)}
                className="inline-flex items-center gap-1 rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]"
              >
                <EyeOff className="h-3 w-3" />
                重新遮挡
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => toggleSentenceDone(item.id)}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold transition ${
              isDone
                ? 'bg-momo-500 text-white shadow-sm hover:bg-momo-600'
                : 'border border-[#DCE1E8] bg-white text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isDone ? '已掌握打卡' : '打卡已读'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#1F2329] dark:text-white">
            <Sparkles className="h-5 w-5 text-momo-500" />
            每日韩语短句精读
          </h1>
          <p className="text-xs text-[#8F959E]">
            内置 {ALL_DAILY_SENTENCES.length} 句梯度语料
            {state.customSentences.length > 0 ? ` + 讲义收藏 ${state.customSentences.length} 句` : ''}
            （初级 {levelCounts.TOPIK1} · 3级 {levelCounts.TOPIK2_3} · 4级 {levelCounts.TOPIK2_4}）· 每天随机推送 {dailyTarget} 句
          </p>
        </div>

        {/* Sub-Tab Switcher */}
        <div className="flex rounded-xl bg-white p-1 shadow-card border border-[#ECEFF2] dark:bg-[#1B2026] dark:border-[#28303A]">
          <button
            type="button"
            onClick={() => switchSubTab('today')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'today'
                ? 'bg-momo-500 text-white shadow-sm'
                : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
            }`}
          >
            今日随机 {dailyTarget} 句 ({dailyDoneCount}/{dailyTarget})
          </button>
          <button
            type="button"
            onClick={() => switchSubTab('bank')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'bank'
                ? 'bg-momo-500 text-white shadow-sm'
                : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
            }`}
          >
            全部短句库 ({allDailySentences.length})
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: TODAY'S 5 RANDOM SENTENCES ==================== */}
      {subTab === 'today' && (
        <div className="space-y-4">
          {/* Control Panel */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                  今日打卡进度
                </span>
                <span className="rounded-full bg-momo-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                  {dailyDoneCount} / {dailyTarget}
                </span>
                <span className="text-[11px] text-[#8F959E]">
                  累计已学 {state.sentenceDone.length}/{allDailySentences.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAutoPlay}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    isAutoPlaying
                      ? 'bg-rose-500 text-white hover:bg-rose-600'
                      : 'bg-momo-50 text-momo-700 hover:bg-momo-500 hover:text-white dark:bg-momo-900/40 dark:text-momo-300'
                  }`}
                >
                  {isAutoPlaying ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      停止连播
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      连播今日 {dailyList.length} 句
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleRefreshBatch()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-momo-600"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  随机换 {dailyTarget} 句
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
              <div
                className="h-full rounded-full bg-momo-500 transition-all duration-500"
                style={{ width: `${dailyPct}%` }}
              />
            </div>

            {/* Practice Mode, Speed & Random Level Strategy */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              {/* Blind Reading / Recall Mode */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#8F959E]">
                  <Languages className="h-3.5 w-3.5" />
                  练习模式:
                </span>
                {(
                  [
                    { id: 'both', label: '双语精读' },
                    { id: 'hideZh', label: '隐藏中文(盲读)' },
                    { id: 'hideKr', label: '隐藏韩语(中译韩)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setRevealMode(m.id);
                      setPeekedIds({});
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      revealMode === m.id
                        ? 'bg-[#1F2329] text-white dark:bg-momo-500'
                        : 'bg-[#F4F6F8] text-[#646A73] hover:text-[#1F2329] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Speed + Random Level Filter */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-[#F4F6F8] p-0.5 dark:bg-[#14181D]">
                  {[0.75, 0.85, 1.0].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSpeechRate(r)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums transition ${
                        Math.abs(speechRate - r) < 0.03
                          ? 'bg-white text-momo-600 shadow-sm dark:bg-[#222831] dark:text-momo-400'
                          : 'text-[#646A73] dark:text-[#9AA3AE]'
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-[#F4F6F8] p-0.5 dark:bg-[#14181D]">
                  {(
                    [
                      { id: 'all', label: '全阶混搭' },
                      { id: 'TOPIK1', label: '仅初级' },
                      { id: 'TOPIK2_3', label: '仅3级' },
                      { id: 'TOPIK2_4', label: '仅4级' },
                    ] as { id: SentenceLevelFilter; label: string }[]
                  ).map((lv) => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => handleRefreshBatch(lv.id)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        state.settings.sentenceLevelFilter === lv.id
                          ? 'bg-momo-500 text-white shadow-sm'
                          : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
                      }`}
                    >
                      {lv.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* All Done Celebration */}
          {dailyList.length > 0 && dailyDoneCount >= dailyList.length && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-momo-300 bg-momo-50/90 px-4 py-3 text-xs text-momo-900 dark:border-momo-800 dark:bg-momo-950/40 dark:text-momo-200">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-momo-600 shrink-0" />
                今日 {dailyList.length} 句短句精读已全部打卡完成！保持语感，明天会自动推送全新 5 句。
              </div>
              <button
                type="button"
                onClick={() => handleRefreshBatch()}
                className="rounded-xl bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
              >
                再来随机 {dailyTarget} 句加餐
              </button>
            </div>
          )}

          {/* Today's 5 Sentence Cards */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {dailyList.map((item, idx) =>
              renderSentenceCard(item, String(idx + 1).padStart(2, '0'))
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: FULL 400-SENTENCE BANK ==================== */}
      {subTab === 'bank' && (
        <div className="space-y-3.5">
          {/* Search & Filters */}
          <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] space-y-3 dark:bg-[#1B2026] dark:border-[#28303A]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA3AE]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索韩语、中文、语法点（如 바람에、뿐만 아니라、적응）..."
                  className="w-full rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-2 pl-9 pr-3 text-xs text-[#1F2329] outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
                />
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-[#F4F6F8] p-0.5 dark:bg-[#14181D]">
                {(
                  [
                    { id: 'both', label: '双语' },
                    { id: 'hideZh', label: '盲读' },
                    { id: 'hideKr', label: '译韩' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setRevealMode(m.id);
                      setPeekedIds({});
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      revealMode === m.id
                        ? 'bg-white text-momo-600 shadow-sm dark:bg-[#222831] dark:text-momo-400'
                        : 'text-[#646A73] dark:text-[#9AA3AE]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Level + Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `全等级 (${allDailySentences.length})` },
                  { id: 'TOPIK1', label: `初级 (${levelCounts.TOPIK1})` },
                  { id: 'TOPIK2_3', label: `3级 (${levelCounts.TOPIK2_3})` },
                  { id: 'TOPIK2_4', label: `4级 (${levelCounts.TOPIK2_4})` },
                ] as const
              ).map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  onClick={() => setLevelFilter(lv.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    levelFilter === lv.id
                      ? 'bg-momo-500 text-white'
                      : 'bg-[#F4F6F8] text-[#646A73] hover:text-[#1F2329] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                  }`}
                >
                  {lv.label}
                </button>
              ))}

              <span className="mx-1 h-4 w-px bg-[#E5E9EF] dark:bg-[#2C3540]" />

              {(
                [
                  { id: 'all', label: '全部状态' },
                  { id: 'user', label: '你的30条原句' },
                  ...(state.customSentences.length > 0
                    ? [{ id: 'custom' as const, label: `讲义收藏 (${state.customSentences.length})` }]
                    : []),
                  { id: 'undone', label: '未打卡' },
                  { id: 'done', label: `已打卡 (${state.sentenceDone.length})` },
                  { id: 'bookmarked', label: `已收藏 (${state.sentenceBookmarked.length})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    statusFilter === st.id
                      ? 'bg-[#1F2329] text-white dark:bg-momo-600'
                      : 'bg-[#F4F6F8] text-[#646A73] hover:text-[#1F2329] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Topic Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTopicFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  topicFilter === 'all'
                    ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                    : 'text-[#646A73] hover:bg-[#F4F6F8] dark:text-[#9AA3AE] dark:hover:bg-[#14181D]'
                }`}
              >
                全部主题
              </button>
              {SENTENCE_TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopicFilter(t)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    topicFilter === t
                      ? 'bg-momo-50 text-momo-700 border border-momo-200 dark:bg-momo-900/40 dark:text-momo-300 dark:border-momo-800'
                      : 'text-[#646A73] hover:bg-[#F4F6F8] dark:text-[#9AA3AE] dark:hover:bg-[#14181D]'
                  }`}
                >
                  {t}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-[#8F959E] tabular-nums">
                匹配 {filteredBank.length} 句
              </span>
            </div>
          </div>

          {filteredBank.length === 0 ? (
            <div className="rounded-2xl border border-[#ECEFF2] bg-white p-10 text-center text-sm text-[#8F959E] dark:border-[#28303A] dark:bg-[#1B2026]">
              没有找到符合筛选条件的短句，试试清空搜索词或切换筛选标签。
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {filteredBank
                  .slice(0, visibleCount)
                  .map((item) => renderSentenceCard(item))}
              </div>

              {visibleCount < filteredBank.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="rounded-xl border border-momo-300 bg-white px-5 py-2.5 text-xs font-semibold text-momo-700 shadow-card transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-[#1B2026] dark:text-momo-300"
                  >
                    加载更多短句（已显示 {Math.min(visibleCount, filteredBank.length)} /{' '}
                    {filteredBank.length}）
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
