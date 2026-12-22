import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Download,
  GraduationCap,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_PRIORITY, VocabItem, getCategoryPriority, getWordKey } from '../data/vocab';
import { TEXTBOOK_UNITS, TextbookUnit, getWordsForTextbookUnit } from '../data/textbookUnits';
import { LearningStore } from '../store/useLearningStore';
import { ERROR_TAG_LIST, ERROR_TAG_META, ErrorTag } from '../utils/errorClassifier';
import { analyzeKoreanPhonetics } from '../utils/koreanPhonetics';
import { speakKorean } from '../utils/tts';
import { WordDetailModal } from './WordDetailModal';

export type WordBankTab = 'books' | 'textbook' | 'hard' | 'mastered' | 'all';

interface WordBankPageProps {
  store: LearningStore;
  initialTab?: WordBankTab;
  onTabChange?: (tab: WordBankTab) => void;
  onStartCategory: (category: string, onlyHard?: boolean) => void;
  onStartCustomWords: (words: VocabItem[], title: string) => void;
  onOpenDownload: () => void;
  onOpenGrammarLesson?: (lessonId: string) => void;
}

const PAGE_SIZE = 80;

function formatPct1(val: number, total: number): string {
  if (total <= 0 || val <= 0) return '0.0%';
  const raw = (val / total) * 100;
  if (raw < 0.1) return '<0.1%';
  if (val < total && raw >= 99.95) return '99.9%';
  return `${raw.toFixed(1)}%`;
}

export const WordBankPage: React.FC<WordBankPageProps> = ({
  store,
  initialTab = 'books',
  onTabChange,
  onStartCategory,
  onStartCustomWords,
  onOpenDownload,
  onOpenGrammarLesson,
}) => {
  const {
    state,
    allVocab,
    builtinVocabCount,
    builtinBaseCount,
    builtinTopik4Count,
    customVocabCount,
    hardSet,
    doneSet,
    masteredSet,
    dropFromHard,
    addToHard,
    reflowErrorTagToToday,
    importStarterHardWords,
    addWordsToTodayPlan,
    unmasterWord,
    resetMastered,
    addCustomWord,
    deleteCustomWord,
    showToast,
  } = store;

  const [tab, setTab] = useState<WordBankTab>(initialTab);
  const [levelFilter, setLevelFilter] = useState<'all' | 'topik4' | 'base' | 'hanja' | 'senses' | 'custom'>('all');
  const [errorTagFilter, setErrorTagFilter] = useState<'all' | ErrorTag>('all');
  const [textbookSeries, setTextbookSeries] = useState<'all' | 'std10' | 'topik4'>('all');
  const [search, setSearch] = useState('');
  const [selectedBook, setSelectedBook] = useState<string | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<TextbookUnit | null>(null);
  const [detailWord, setDetailWord] = useState<VocabItem | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Sync external route tab updates
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Add custom word fields
  const [customKr, setCustomKr] = useState('');
  const [customCn, setCustomCn] = useState('');
  const [customHanja, setCustomHanja] = useState('');
  const [customCat, setCustomCat] = useState('自建词条');

  const hanjaTotal = useMemo(() => allVocab.filter((w) => Boolean(w.hanja)).length, [allVocab]);
  const sensesTotal = useMemo(
    () => allVocab.filter((w) => (w.senseTotal || 0) > 1).length,
    [allVocab]
  );

  const switchTab = (next: WordBankTab) => {
    setTab(next);
    setSelectedBook(null);
    setSelectedUnit(null);
    setErrorTagFilter('all');
    setSearch(''); // P1 #6 Fix: Clear stale search query when switching tabs!
    setVisibleLimit(PAGE_SIZE);
    onTabChange?.(next);
  };

  const categories = useMemo(() => {
    const map = new Map<string, VocabItem[]>();
    for (const w of allVocab) {
      if (levelFilter === 'topik4' && (w.isCustom || w.level !== 'TOPIK4')) continue;
      if (levelFilter === 'base' && (w.isCustom || w.level === 'TOPIK4')) continue;
      if (levelFilter === 'hanja' && !w.hanja) continue;
      if (levelFilter === 'senses' && !(w.senseTotal && w.senseTotal > 1)) continue;
      if (levelFilter === 'custom' && !w.isCustom) continue;
      const list = map.get(w.category) || [];
      list.push(w);
      map.set(w.category, list);
    }
    return Array.from(map.entries())
      .map(([name, items]) => {
        const mastered = items.filter((w) => masteredSet.has(getWordKey(w))).length;
        const hard = items.filter((w) => hardSet.has(getWordKey(w))).length;
        const studied = items.filter((w) => {
          const k = getWordKey(w);
          return !masteredSet.has(k) && (doneSet.has(k) || hardSet.has(k));
        }).length;
        const learned = mastered + studied;
        const remaining = items.length - mastered;
        const isTopik4 = items[0]?.level === 'TOPIK4';
        return {
          name,
          items,
          total: items.length,
          mastered,
          studied,
          learned,
          hard,
          remaining,
          isTopik4,
        };
      })
      .sort((a, b) => getCategoryPriority(a.name) - getCategoryPriority(b.name));
  }, [allVocab, masteredSet, doneSet, hardSet, levelFilter]);

  const textbookCards = useMemo(() => {
    return TEXTBOOK_UNITS.filter(
      (u) => textbookSeries === 'all' || u.series === textbookSeries
    ).map((unit) => {
      const words = getWordsForTextbookUnit(unit, allVocab);
      const mastered = words.filter((w) => masteredSet.has(getWordKey(w))).length;
      const studied = words.filter((w) => {
        const k = getWordKey(w);
        return !masteredSet.has(k) && (doneSet.has(k) || hardSet.has(k));
      }).length;
      const learned = mastered + studied;
      const remaining = words.length - mastered;
      return { unit, words, total: words.length, mastered, studied, learned, remaining };
    });
  }, [allVocab, masteredSet, doneSet, hardSet, textbookSeries]);

  const hardWords = useMemo(() => {
    const map = new Map(allVocab.map((w) => [getWordKey(w), w]));
    return [...state.hard]
      .reverse()
      .map((k) => map.get(k))
      .filter((w): w is VocabItem => Boolean(w));
  }, [allVocab, state.hard]);

  const errorTagCounts = useMemo(() => {
    const counts: Record<ErrorTag, number> = {
      particle: 0,
      phonetics: 0,
      spelling: 0,
      polysemy: 0,
      meaning: 0,
    };
    for (const w of hardWords) {
      const k = getWordKey(w);
      const tags = state.errorTags[k] && state.errorTags[k].length > 0
        ? state.errorTags[k]
        : (['meaning'] as ErrorTag[]);
      for (const t of tags) counts[t] = (counts[t] || 0) + 1;
    }
    return counts;
  }, [hardWords, state.errorTags]);

  const masteredWords = useMemo(() => {
    const map = new Map(allVocab.map((w) => [getWordKey(w), w]));
    return [...state.mastered]
      .reverse()
      .map((k) => map.get(k))
      .filter((w): w is VocabItem => Boolean(w));
  }, [allVocab, state.mastered]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    let base: VocabItem[] = [];
    if (selectedUnit) {
      base = getWordsForTextbookUnit(selectedUnit, allVocab);
    } else if (selectedBook) {
      base = allVocab.filter((w) => w.category === selectedBook);
    } else if (tab === 'hard') {
      base =
        errorTagFilter === 'all'
          ? hardWords
          : hardWords.filter((w) => {
              const k = getWordKey(w);
              const tags =
                state.errorTags[k] && state.errorTags[k].length > 0
                  ? state.errorTags[k]
                  : (['meaning'] as ErrorTag[]);
              return tags.includes(errorTagFilter);
            });
    } else if (tab === 'mastered') {
      base = masteredWords;
    } else {
      base = allVocab.filter((w) => {
        if (levelFilter === 'topik4') return !w.isCustom && w.level === 'TOPIK4';
        if (levelFilter === 'base') return !w.isCustom && w.level !== 'TOPIK4';
        if (levelFilter === 'hanja') return Boolean(w.hanja);
        if (levelFilter === 'senses') return Boolean(w.senseTotal && w.senseTotal > 1);
        if (levelFilter === 'custom') return Boolean(w.isCustom);
        return true;
      });
    }

    if (!q) return base;
    return base.filter(
      (w) =>
        w.korean.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        (w.senseLabel && w.senseLabel.toLowerCase().includes(q)) ||
        (w.hanja && w.hanja.toLowerCase().includes(q)) ||
        w.category.toLowerCase().includes(q)
    );
  }, [
    allVocab,
    hardWords,
    masteredWords,
    selectedBook,
    selectedUnit,
    tab,
    errorTagFilter,
    state.errorTags,
    search,
    levelFilter,
  ]);

  const displayedList = useMemo(
    () => filteredList.slice(0, visibleLimit),
    [filteredList, visibleLimit]
  );

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customKr.trim() || !customCn.trim()) return;
    const ok = addCustomWord(customKr, customCn, customCat, customHanja);
    if (ok) {
      setCustomKr('');
      setCustomCn('');
      setCustomHanja('');
      setShowAddForm(false);
    }
  };

  const showingDirectory =
    (tab === 'books' && !selectedBook && !selectedUnit && levelFilter !== 'custom') ||
    (tab === 'textbook' && !selectedUnit && !selectedBook);

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
            选词与词库规划
          </h1>
          <p className="text-xs text-[#8F959E]">
            内置 {builtinVocabCount.toLocaleString()} 词（基础 {builtinBaseCount} + TOPIK 4 {builtinTopik4Count}）
            {customVocabCount > 0 ? ` · 自建 ${customVocabCount} 词` : ''} · 点击任意词条查看例句与音变
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenDownload}
            className="inline-flex items-center gap-1 rounded-full border border-momo-200 bg-momo-50 px-3 py-1.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
          >
            <Download className="h-3.5 w-3.5" />
            导出下载
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="flex items-center gap-1 rounded-full bg-momo-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-momo-600"
          >
            <Plus className="h-3.5 w-3.5" />
            添加新词
          </button>
        </div>
      </div>

      {/* Add Custom Word Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleAddWord}
          className="animate-card rounded-2xl border border-momo-200 bg-white p-4 shadow-card space-y-3 dark:border-momo-900 dark:bg-[#1B2026]"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#1F2329] dark:text-white">
              收录自定义韩语单词（存入自建词库，不混入错题本）
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-[#8F959E] hover:text-[#1F2329]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              required
              value={customKr}
              onChange={(e) => setCustomKr(e.target.value)}
              placeholder="韩语单词或表达（如：대박）"
              className="rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-2 font-kr text-sm outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            />
            <input
              type="text"
              required
              value={customCn}
              onChange={(e) => setCustomCn(e.target.value)}
              placeholder="中文释义（如：太厉害了，大发）"
              className="rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-2 text-sm outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            />
            <input
              type="text"
              value={customHanja}
              onChange={(e) => setCustomHanja(e.target.value)}
              placeholder="对应汉字词（可选）"
              className="rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-2 text-sm outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            />
            <select
              value={customCat}
              onChange={(e) => setCustomCat(e.target.value)}
              className="rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-2 text-sm outline-none focus:border-momo-500 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            >
              <option value="自建词条">自建词条</option>
              {CATEGORY_PRIORITY.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl px-4 py-2 text-xs font-medium text-[#646A73]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-momo-500 px-5 py-2 text-xs font-semibold text-white hover:bg-momo-600"
            >
              确认收录
            </button>
          </div>
        </form>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA3AE]" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setVisibleLimit(PAGE_SIZE);
            if (e.target.value && (tab === 'books' || tab === 'textbook') && !selectedBook && !selectedUnit) {
              setTab('all');
            }
          }}
          placeholder={`搜索${
            tab === 'hard'
              ? '错题本'
              : tab === 'mastered'
              ? '已掌握词汇'
              : levelFilter === 'custom'
              ? `自建词库 (${customVocabCount} 词)`
              : `内置 ${builtinVocabCount.toLocaleString()} 词${customVocabCount > 0 ? ` + 自建 ${customVocabCount} 词` : ''}`
          }：韩语、中文释义、汉字词源...`}
          className="w-full rounded-xl border border-[#ECEFF2] bg-white py-2.5 pl-10 pr-9 text-sm shadow-card outline-none transition focus:border-momo-500 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-white"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9AA3AE] hover:text-[#1F2329]"
            aria-label="清空搜索"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Sub-Tabs (Theme Books / Textbook Units / Hard / Mastered / All) */}
      <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#EAECEF] p-1 dark:bg-[#171C22]">
        {(
          [
            { id: 'books', label: `主题词书` },
            { id: 'textbook', label: `教材课次` },
            { id: 'hard', label: `错题 (${state.hard.length})` },
            { id: 'mastered', label: `掌握 (${state.mastered.length})` },
            { id: 'all', label: `全部` },
          ] as { id: WordBankTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchTab(t.id)}
            className={`truncate rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition ${
              tab === t.id && !selectedBook && !selectedUnit
                ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Level / Hanja / Custom Filter Chips */}
      {(tab === 'books' || tab === 'all') && !selectedBook && !selectedUnit && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              {
                id: 'all',
                label:
                  customVocabCount > 0
                    ? `全部 (${builtinVocabCount}+${customVocabCount})`
                    : `内置词库 (${builtinVocabCount})`,
              },
              { id: 'custom', label: `自建词 (${customVocabCount})` },
              { id: 'senses', label: `多义独立卡 (${sensesTotal})` },
              { id: 'base', label: `核心基础 (${builtinBaseCount})` },
              { id: 'topik4', label: `TOPIK 4 (${builtinTopik4Count})` },
              { id: 'hanja', label: `仅汉字词 (${hanjaTotal})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setLevelFilter(f.id);
                setVisibleLimit(PAGE_SIZE);
              }}
              className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                levelFilter === f.id
                  ? 'bg-momo-500 text-white'
                  : 'bg-white border border-[#ECEFF2] text-[#646A73] hover:text-[#1F2329] dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Textbook Series Filter */}
      {tab === 'textbook' && !selectedUnit && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `全部课次 (${TEXTBOOK_UNITS.length})` },
              { id: 'std10', label: '掌握标准韩国语（第1–10课）' },
              { id: 'topik4', label: 'TOPIK 3-4 进阶单元' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTextbookSeries(f.id)}
              className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                textbookSeries === f.id
                  ? 'bg-momo-500 text-white'
                  : 'bg-white border border-[#ECEFF2] text-[#646A73] hover:text-[#1F2329] dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#9AA3AE]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* ==================== VIEW 1: THEMATIC WORDBOOKS ==================== */}
      {tab === 'books' && !selectedBook && !selectedUnit && levelFilter !== 'custom' ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((cat) => {
            const pctLabel = formatPct1(cat.learned, cat.total);
            const masteredPct = cat.total > 0 ? (cat.mastered / cat.total) * 100 : 0;
            const studiedPct = cat.total > 0 ? (cat.studied / cat.total) * 100 : 0;
            return (
              <div
                key={cat.name}
                onClick={() => {
                  setSelectedBook(cat.name);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className="cursor-pointer rounded-2xl border border-[#ECEFF2] bg-white p-4 shadow-card transition hover:border-momo-300 hover:shadow-cardHover dark:border-[#28303A] dark:bg-[#1B2026]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 shrink-0 text-momo-500" />
                      <h3 className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                        {cat.name}
                      </h3>
                      {cat.isTopik4 && (
                        <span className="shrink-0 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                          TOPIK4
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#8F959E]">
                      已学 {cat.learned}/{cat.total} 词
                      {cat.mastered > 0 ? ` · 已掌握 ${cat.mastered}` : ''}
                      {cat.hard > 0 ? ` · 错题 ${cat.hard}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartCategory(cat.name);
                    }}
                    disabled={cat.remaining === 0}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-momo-50 px-3 py-1 text-xs font-semibold text-momo-600 transition hover:bg-momo-500 hover:text-white disabled:opacity-40 dark:bg-momo-900/40 dark:text-momo-300"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    专练
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
                    <div
                      className="h-full bg-momo-500 transition-all"
                      style={{
                        width: `${masteredPct}%`,
                        minWidth: cat.mastered > 0 ? '4px' : undefined,
                      }}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{
                        width: `${studiedPct}%`,
                        minWidth: cat.studied > 0 ? '4px' : undefined,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-medium tabular-nums text-[#8F959E]">
                    {pctLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : tab === 'textbook' && !selectedUnit && !selectedBook ? (
        /* ==================== VIEW 2: TEXTBOOK LESSON UNITS ==================== */
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {textbookCards.map(({ unit, words, total, mastered, studied, learned, remaining }) => {
            const pctLabel = formatPct1(learned, total);
            const masteredPct = total > 0 ? (mastered / total) * 100 : 0;
            const studiedPct = total > 0 ? (studied / total) * 100 : 0;
            return (
              <div
                key={unit.id}
                onClick={() => {
                  setSelectedUnit(unit);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className="cursor-pointer flex flex-col justify-between rounded-2xl border border-[#ECEFF2] bg-white p-4 shadow-card transition hover:border-momo-300 hover:shadow-cardHover dark:border-[#28303A] dark:bg-[#1B2026]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        unit.series === 'std10'
                          ? 'bg-momo-50 text-momo-700 dark:bg-momo-900/40 dark:text-momo-300'
                          : 'bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                      }`}
                    >
                      <GraduationCap className="h-3 w-3" />
                      {unit.unitNumber}
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-[#8F959E]">
                      已学 {learned}/{total} 词 · {pctLabel}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#1F2329] dark:text-white leading-snug">
                    {unit.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#8F959E] line-clamp-2">
                    {unit.subtitle}
                  </p>
                </div>

                <div className="mt-3 space-y-2.5">
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#EFF2F5] dark:bg-[#252C35]">
                    <div
                      className="h-full bg-momo-500 transition-all"
                      style={{
                        width: `${masteredPct}%`,
                        minWidth: mastered > 0 ? '4px' : undefined,
                      }}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{
                        width: `${studiedPct}%`,
                        minWidth: studied > 0 ? '4px' : undefined,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={remaining === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartCustomWords(words, `${unit.unitNumber} · ${unit.title}`);
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-momo-500 py-1.5 text-xs font-semibold text-white transition hover:bg-momo-600 disabled:opacity-40"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      专练 ({remaining})
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addWordsToTodayPlan(
                          words.slice(0, 20).map((w) => getWordKey(w)),
                          unit.unitNumber
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-2.5 py-1.5 text-[11px] font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                      title="将该课前20个待学词加入今日计划"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      进今日计划
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== VIEW 3: WORD LIST ==================== */
        !showingDirectory && (
          <div className="space-y-3">
            {selectedBook && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBook(null)}
                    className="rounded-lg bg-[#F2F4F7] px-2.5 py-1 text-xs font-medium text-[#646A73] hover:text-[#1F2329] dark:bg-[#252C36] dark:text-[#9AA3AE]"
                  >
                    ← 全部词书
                  </button>
                  <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                    {selectedBook} ({filteredList.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      addWordsToTodayPlan(
                        filteredList.slice(0, 20).map((w) => getWordKey(w)),
                        selectedBook
                      )
                    }
                    className="rounded-xl border border-[#DCE1E8] px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:text-[#CBD5E1]"
                  >
                    + 加入今日计划
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCategory(selectedBook)}
                    className="rounded-xl bg-momo-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                  >
                    开始专练此词书
                  </button>
                </div>
              </div>
            )}

            {selectedUnit && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUnit(null)}
                    className="rounded-lg bg-[#F2F4F7] px-2.5 py-1 text-xs font-medium text-[#646A73] hover:text-[#1F2329] dark:bg-[#252C36] dark:text-[#9AA3AE]"
                  >
                    ← 教材课次
                  </button>
                  <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                    {selectedUnit.unitNumber} · {selectedUnit.title} ({filteredList.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      addWordsToTodayPlan(
                        filteredList.slice(0, 20).map((w) => getWordKey(w)),
                        selectedUnit.unitNumber
                      )
                    }
                    className="rounded-xl border border-[#DCE1E8] px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:text-[#CBD5E1]"
                  >
                    + 加入今日计划
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCustomWords(
                        filteredList,
                        `${selectedUnit.unitNumber} · ${selectedUnit.title}`
                      )
                    }
                    className="rounded-xl bg-momo-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
                  >
                    专练本课词汇
                  </button>
                </div>
              </div>
            )}

            {levelFilter === 'custom' && (tab === 'books' || tab === 'all') && !selectedBook && !selectedUnit && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3.5 shadow-card border border-momo-200/80 dark:border-momo-900/50 dark:bg-[#1B2026]">
                <div className="text-xs text-[#646A73] dark:text-[#9AA3AE]">
                  自建词库共 <strong className="text-momo-600 dark:text-momo-400">{customVocabCount}</strong> 词（与内置 {builtinVocabCount.toLocaleString()} 词和错题本严格分离）
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredList.length === 0}
                    onClick={() =>
                      addWordsToTodayPlan(
                        filteredList.slice(0, 30).map((w) => getWordKey(w)),
                        '自建词库'
                      )
                    }
                    className="rounded-xl border border-[#DCE1E8] px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 disabled:opacity-40 dark:border-[#2C3540] dark:text-[#CBD5E1]"
                  >
                    + 加入今日计划
                  </button>
                  <button
                    type="button"
                    disabled={filteredList.length === 0}
                    onClick={() => onStartCustomWords(filteredList, `自建词库专练 (${filteredList.length})`)}
                    className="rounded-xl bg-momo-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-momo-600 disabled:opacity-40"
                  >
                    专练自建词
                  </button>
                </div>
              </div>
            )}

            {tab === 'hard' && !selectedBook && !selectedUnit && (
              <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#646A73] dark:text-[#9AA3AE]">
                    错题本共 <strong className="text-rose-500">{state.hard.length}</strong> 个
                    {errorTagFilter !== 'all' || search.trim()
                      ? ` · 当前筛选命中 ${filteredList.length} 个`
                      : '（仅记录答错/模糊/忘记的词；主动收录的新词在「自建词」中查看）'}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={filteredList.length === 0}
                      onClick={() => reflowErrorTagToToday(errorTagFilter)}
                      className="rounded-xl border border-momo-200 bg-momo-50 px-3 py-1.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-100 disabled:opacity-40 dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
                    >
                      一键回流今日队列
                    </button>
                    <button
                      type="button"
                      disabled={filteredList.length === 0}
                      onClick={() => {
                        if (errorTagFilter === 'all') {
                          onStartCategory('全部', true);
                        } else {
                          onStartCustomWords(
                            filteredList,
                            `错因专练 · ${ERROR_TAG_META[errorTagFilter].label}`
                          );
                        }
                      }}
                      className="rounded-xl bg-momo-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-momo-600 disabled:opacity-40"
                    >
                      {errorTagFilter === 'all'
                        ? `专练这 ${filteredList.length} 词`
                        : `专练「${ERROR_TAG_META[errorTagFilter].label}」(${filteredList.length})`}
                    </button>
                  </div>
                </div>

                {/* Error Cause Filter Bar */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setErrorTagFilter('all')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      errorTagFilter === 'all'
                        ? 'bg-[#1F2329] text-white dark:bg-momo-500'
                        : 'bg-[#F4F6F8] text-[#646A73] hover:text-[#1F2329] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                    }`}
                  >
                    全部错因 ({hardWords.length})
                  </button>
                  {ERROR_TAG_LIST.map((tagId) => {
                    const meta = ERROR_TAG_META[tagId];
                    const cnt = errorTagCounts[tagId];
                    return (
                      <button
                        key={tagId}
                        type="button"
                        onClick={() => setErrorTagFilter(tagId)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          errorTagFilter === tagId
                            ? meta.badgeClass + ' ring-1 ring-current'
                            : 'border-[#E5E9EF] bg-[#FAFBFD] text-[#646A73] hover:text-[#1F2329] dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]'
                        }`}
                      >
                        {meta.label} ({cnt})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'mastered' && !selectedBook && !selectedUnit && state.mastered.length > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="text-xs text-[#646A73] dark:text-[#9AA3AE]">
                  已掌握 <strong className="text-momo-600">{state.mastered.length}</strong> 词，学习队列中不再出现
                </div>
                <button
                  type="button"
                  onClick={resetMastered}
                  className="flex items-center gap-1 rounded-xl border border-[#DCE1E8] px-3 py-1.5 text-xs font-medium text-[#646A73] hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  全部放回学习
                </button>
              </div>
            )}

            {filteredList.length === 0 ? (
              <div className="rounded-2xl bg-white py-12 px-4 text-center shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
                {/* P1 #6 Fix: Always check search FIRST so we never falsely say "生词本是空的" while filtering */}
                {search.trim() ? (
                  <>
                    <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
                      在当前列表中未找到包含「<strong className="text-[#1F2329] dark:text-white">{search.trim()}</strong>」的词条
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="rounded-full bg-momo-50 px-4 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                    >
                      清空搜索词
                    </button>
                  </>
                ) : tab === 'hard' ? (
                  <>
                    <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
                      当前错题本是空的！背词时答错或点击「模糊 / 忘记」的词会自动归类错因并回流到这里。
                    </p>
                    <button
                      type="button"
                      onClick={importStarterHardWords}
                      className="inline-flex items-center gap-1.5 rounded-full border border-momo-200 bg-momo-50 px-4 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      一键导入 16 个推荐入门起步词（可选）
                    </button>
                  </>
                ) : levelFilter === 'custom' ? (
                  <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
                    还没有自建词条。点击右上角「添加新词」或在讲义精读中点「+ 收词」，都会保存在这里（不污染错题本）。
                  </p>
                ) : tab === 'mastered' ? (
                  <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
                    还没有已掌握的单词，快去首页开始背词打卡吧
                  </p>
                ) : (
                  <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
                    没有找到匹配的单词
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                  {displayedList.map((w) => {
                    const wKey = getWordKey(w);
                    const inHard = hardSet.has(wKey);
                    const isMastered = masteredSet.has(wKey);
                    const isConsolidating = !isMastered && !inHard && doneSet.has(wKey);
                    const wordStk = state.stk[wKey] || 0;
                    const needOneMore = inHard && state.need[wKey] === 1;
                    const wordErrTags = inHard
                      ? state.errorTags[wKey] && state.errorTags[wKey].length > 0
                        ? state.errorTags[wKey]
                        : (['meaning'] as ErrorTag[])
                      : [];
                    const phon = analyzeKoreanPhonetics(w.korean);
                    return (
                      <div
                        key={wKey}
                        onClick={() => setDetailWord(w)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setDetailWord(w);
                          }
                        }}
                        className="group cursor-pointer flex items-center gap-3 rounded-xl border border-[#ECEFF2] bg-white px-3.5 py-3 shadow-card transition hover:border-momo-300 hover:shadow-cardHover dark:border-[#28303A] dark:bg-[#1B2026]"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakKorean(w.korean, {
                              rate: state.settings.speechRate,
                              onToast: showToast,
                            });
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-momo-50 text-momo-600 transition hover:bg-momo-500 hover:text-white dark:bg-momo-900/30 dark:text-momo-400"
                          aria-label="发音"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="font-kr text-base font-bold text-[#1F2329] group-hover:text-momo-600 dark:text-white dark:group-hover:text-momo-400">
                              {w.korean}
                            </span>
                            {w.senseTotal && w.senseTotal > 1 && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                义项{w.senseIndex}/{w.senseTotal}·{w.senseLabel}
                              </span>
                            )}
                            {phon.changed && (
                              <span className="font-kr text-[11px] font-medium text-sky-600 dark:text-sky-400">
                                [{phon.pronounced}]
                              </span>
                            )}
                            {w.hanja && (
                              <span className="rounded bg-momo-50 px-1.5 py-0.5 text-[10px] font-medium text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                                {w.hanja}
                              </span>
                            )}
                            {isConsolidating && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                                巩固 {Math.min(wordStk, state.settings.masteryThreshold)}/{state.settings.masteryThreshold}
                              </span>
                            )}
                            {wordErrTags.map((t) => (
                              <span
                                key={t}
                                className={`rounded-full border px-1.5 py-0 text-[10px] font-semibold ${ERROR_TAG_META[t].badgeClass}`}
                              >
                                {ERROR_TAG_META[t].label}
                              </span>
                            ))}
                            <span className="text-[10px] text-[#9AA3AE]">{w.category}</span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-[#646A73] dark:text-[#9AA3AE]">
                            {w.meaning}
                          </div>
                          {needOneMore && (
                            <div className="mt-0.5 text-[11px] font-medium text-rose-500">
                              再点一次「认识」即可移出错题本
                            </div>
                          )}
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {inHard ? (
                            <button
                              type="button"
                              onClick={() => {
                                dropFromHard(wKey);
                                showToast(`已将「${w.korean}」移出错题本`);
                              }}
                              className="rounded-lg px-2 py-1 text-xs font-medium text-[#8F959E] hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                            >
                              移出
                            </button>
                          ) : isMastered ? (
                            <button
                              type="button"
                              onClick={() => {
                                unmasterWord(wKey);
                                showToast(`已将「${w.korean}」放回学习队列`);
                              }}
                              className="flex items-center gap-1 rounded-lg bg-momo-50 px-2 py-1 text-xs font-medium text-momo-600 hover:bg-momo-100 dark:bg-momo-900/30 dark:text-momo-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              重学
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                addToHard(wKey);
                                showToast(`已将「${w.korean}」加入错题本`);
                              }}
                              className="rounded-lg border border-[#E5E9EF] px-2 py-1 text-xs font-medium text-[#646A73] hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:text-[#9AA3AE]"
                            >
                              + 错题
                            </button>
                          )}

                          {w.isCustom && (
                            <button
                              type="button"
                              onClick={() => deleteCustomWord(wKey)}
                              className="p-1 text-[#9AA3AE] hover:text-rose-500"
                              title="删除自定义词条"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <ChevronRight className="h-4 w-4 text-[#C5CCD6] group-hover:text-momo-500" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredList.length > displayedList.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                    className="w-full rounded-xl border border-[#DCE1E8] bg-white py-3 text-xs font-semibold text-momo-600 transition hover:border-momo-400 hover:bg-momo-50/40 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-momo-400"
                  >
                    加载更多（已显示 {displayedList.length} / {filteredList.length} 词）
                  </button>
                )}
              </div>
            )}
          </div>
        )
      )}

      {/* P0 #2 Word Detail Modal (Rich Examples, Phonetics, Usage Notes, Grammar Links) */}
      <WordDetailModal
        word={detailWord}
        store={store}
        onClose={() => setDetailWord(null)}
        onSelectWord={setDetailWord}
        onOpenGrammarLesson={onOpenGrammarLesson}
      />
    </div>
  );
};
