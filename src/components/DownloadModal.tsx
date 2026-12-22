import React, { useState, useMemo } from 'react';
import {
  BookText,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  Smartphone,
  X,
} from 'lucide-react';
import { GRAMMAR_MODULES, ALL_GRAMMAR_LESSONS } from '../data/grammar';
import { ALL_DAILY_SENTENCES } from '../data/dailySentences';
import { HOMEWORK_DOCS, HOMEWORK_PDFS } from '../data/homeworkDocs';
import { CATEGORY_PRIORITY, getCategoryPriority, getWordKey } from '../data/vocab';
import { LearningStore } from '../store/useLearningStore';
import {
  GITHUB_RELEASE_URL,
  NATIVE_APP_VERSION,
  getNativePlatformName,
  isNativeApp,
} from '../utils/nativeBridge';
import {
  downloadAnkiTsv,
  downloadDailySentencesCsv,
  downloadGrammarMarkdown,
  downloadJsonBackup,
  downloadPrintableGrammarHtml,
  downloadPrintableVocabHtml,
  downloadVocabCsv,
} from '../utils/downloads';

interface DownloadModalProps {
  open: boolean;
  onClose: () => void;
  store: LearningStore;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

type VocabScope = 'all' | 'topik4' | 'base' | 'hard' | 'mastered' | `cat:${string}`;

export const DownloadModal: React.FC<DownloadModalProps> = ({
  open,
  onClose,
  store,
  canInstallPwa,
  onInstallPwa,
}) => {
  const {
    state,
    allVocab,
    builtinVocabCount,
    builtinBaseCount,
    builtinTopik4Count,
    customVocabCount,
    hardSet,
    masteredSet,
    exportBackup,
    showToast,
  } = store;
  const [scope, setScope] = useState<VocabScope>('all');

  const allCategories = useMemo(() => {
    const set = Array.from(new Set(allVocab.map((w) => w.category)));
    return set.sort((a, b) => getCategoryPriority(a) - getCategoryPriority(b));
  }, [allVocab]);

  const { selectedWords, scopeLabel } = useMemo(() => {
    if (scope === 'all') {
      return { selectedWords: allVocab, scopeLabel: '全部词库' };
    }
    if (scope === 'topik4') {
      return {
        selectedWords: allVocab.filter((w) => w.level === 'TOPIK4'),
        scopeLabel: 'TOPIK4核心词库',
      };
    }
    if (scope === 'base') {
      return {
        selectedWords: allVocab.filter((w) => w.level !== 'TOPIK4' && !w.isCustom),
        scopeLabel: '基础核心词库',
      };
    }
    if (scope === 'hard') {
      return {
        selectedWords: allVocab.filter((w) => hardSet.has(getWordKey(w))),
        scopeLabel: '我的错题本',
      };
    }
    if (scope === 'mastered') {
      return {
        selectedWords: allVocab.filter((w) => masteredSet.has(getWordKey(w))),
        scopeLabel: '已掌握词汇',
      };
    }
    const cat = scope.slice(4);
    return {
      selectedWords: allVocab.filter((w) => w.category === cat),
      scopeLabel: cat,
    };
  }, [scope, allVocab, hardSet, masteredSet]);

  if (!open) return null;

  const ensureNotEmpty = () => {
    if (selectedWords.length === 0) {
      showToast('当前选择的范围暂无单词，请切换导出范围');
      return false;
    }
    return true;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-card w-full max-w-[540px] max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#F0F2F5] dark:border-[#28303A]">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-momo-50 text-momo-600 dark:bg-momo-900/40 dark:text-momo-400">
              <Download className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#1F2329] dark:text-white">
                下载与离线学习中心
              </h2>
              <p className="text-[11px] text-[#8F959E]">
                词库表格 · Anki 卡片 · 打印单词本 · 完整语法手册 · 离线 App
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Section 1: Vocabulary Downloads */}
          <div className="rounded-xl border border-[#ECEFF2] bg-[#FAFBFD] p-3.5 space-y-3 dark:border-[#28303A] dark:bg-[#14181D]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1F2329] dark:text-white">
                1. 韩语词库离线导出
              </span>
              <span className="rounded-full bg-momo-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                已选 {selectedWords.length} 词
              </span>
            </div>

            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as VocabScope)}
              className="w-full rounded-xl border border-[#DCE1E8] bg-white px-3 py-2 text-xs font-semibold text-[#1F2329] outline-none focus:border-momo-500 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-white"
            >
              <option value="all">
                全部词库（内置 {builtinVocabCount} 词{customVocabCount > 0 ? ` + 自建 ${customVocabCount} 词` : ''}）
              </option>
              <option value="topik4">TOPIK 4 进阶核心词库（{builtinTopik4Count} 词）</option>
              <option value="base">基础高频核心词库（{builtinBaseCount} 词）</option>
              <option value="hard">我的错题本（{state.hard.length} 词）</option>
              <option value="mastered">已掌握词汇（{state.mastered.length} 词）</option>
              <optgroup label="按具体分类导出">
                {allCategories.map((c) => (
                  <option key={c} value={`cat:${c}`}>
                    分类 · {c}
                  </option>
                ))}
              </optgroup>
            </select>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  if (!ensureNotEmpty()) return;
                  downloadVocabCsv(selectedWords, state, scopeLabel);
                  showToast(`已下载 ${scopeLabel} Excel/CSV 表格（${selectedWords.length} 词）`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                Excel / CSV
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!ensureNotEmpty()) return;
                  downloadAnkiTsv(selectedWords, state, scopeLabel);
                  showToast(`已下载 Anki 卡片包（${selectedWords.length} 词）`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-momo-50 px-3 py-2.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-100 dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                Anki 卡片包
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!ensureNotEmpty()) return;
                  downloadPrintableVocabHtml(selectedWords, state, scopeLabel);
                  showToast(`已下载离线可打印单词本（支持一键遮挡中文自测）`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                打印/PDF版
              </button>
            </div>
          </div>

          {/* Section 2: Grammar Handbook Downloads */}
          <div className="rounded-xl border border-[#ECEFF2] bg-[#FAFBFD] p-3.5 space-y-2.5 dark:border-[#28303A] dark:bg-[#14181D]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1F2329] dark:text-white">
                2. 完整韩语语法教学手册（{GRAMMAR_MODULES.length} 大模块 · {ALL_GRAMMAR_LESSONS.length} 讲）
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  downloadPrintableGrammarHtml(GRAMMAR_MODULES);
                  showToast('已下载精排离线语法手册（支持打印/存PDF）');
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1F2329] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600 dark:bg-momo-600 dark:hover:bg-momo-500"
              >
                <BookText className="h-3.5 w-3.5 shrink-0" />
                精排离线版（HTML / 存 PDF）
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadGrammarMarkdown(GRAMMAR_MODULES);
                  showToast('已下载 Markdown 语法笔记（可导入 Notion / Obsidian）');
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-white px-3 py-2.5 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                Markdown 笔记版 (.md)
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                downloadDailySentencesCsv(ALL_DAILY_SENTENCES, state.sentenceDone);
                showToast(`已导出全部 ${ALL_DAILY_SENTENCES.length} 条每日韩语短句表格 (.csv)`);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-momo-50 px-3 py-2 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              导出每日韩语短句库（全部 {ALL_DAILY_SENTENCES.length} 句 · Excel/CSV）
            </button>
          </div>

          {/* Section 3: Native Android APK Client + JSON Backup */}
          <div className="rounded-xl border border-momo-200/80 bg-momo-50/50 p-3.5 space-y-2.5 dark:border-momo-900/50 dark:bg-momo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-momo-800 dark:text-momo-300">
                3. Android 独立安装包 (.apk) & 进度备份
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-momo-700 dark:bg-momo-900/50 dark:text-momo-300">
                {isNativeApp()
                  ? `${getNativePlatformName()} v${NATIVE_APP_VERSION}`
                  : `正式版 v${NATIVE_APP_VERSION}`}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#4A6B60] dark:text-[#86C7B3]">
              {isNativeApp()
                ? `当前正在以真正独立客户端运行：全部 ${allVocab.length} 词库、${ALL_GRAMMAR_LESSONS.length} 讲语法与 15 套模考已离线内置，学习进度自动双写到系统本地独立存储（清理浏览器缓存不会丢失）。`
                : `下载真正的 Android 原生安装包 (.apk)，专为联想拯救者 Y700 平板与安卓手机打造：无浏览器地址栏、原生返回键、状态栏黑夜同步、离线秒开、独立持久化存储。`}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {!isNativeApp() ? (
                <a
                  href={GITHUB_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  下载 Android 安装包 (.apk)
                </a>
              ) : (
                <a
                  href={GITHUB_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  检查客户端更新
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  downloadJsonBackup(exportBackup());
                  showToast('已下载完整学习进度 JSON 备份');
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-momo-200 bg-white px-3 py-2.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-50 dark:border-momo-800 dark:bg-[#1B2026] dark:text-momo-300"
              >
                <FileJson className="h-3.5 w-3.5 shrink-0" />
                导出学习进度 (.json)
              </button>
            </div>
            {!isNativeApp() && canInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="w-full rounded-lg border border-dashed border-momo-300 py-1.5 text-[11px] font-medium text-momo-700 hover:bg-momo-50 dark:border-momo-800 dark:text-momo-300"
              >
                电脑浏览器也可点击此处安装为桌面窗口应用
              </button>
            )}
          </div>

          {/* Section 4: Cloud Original Homework Files (Word + PDF) */}
          <div className="rounded-xl border border-[#ECEFF2] bg-[#FAFBFD] p-3.5 space-y-2.5 dark:border-[#28303A] dark:bg-[#14181D]">
            <div className="text-xs font-bold text-[#1F2329] dark:text-white">
              4. 专属资料库原版电子书与讲义直链（云端高速下载）
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {HOMEWORK_DOCS.map((doc) => (
                <a
                  key={doc.id}
                  href={doc.downloadUrl}
                  download={doc.originalName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E9EF] bg-white px-3 py-2 text-xs font-medium text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                >
                  <span className="truncate">{doc.title} (.doc)</span>
                  <Download className="h-3.5 w-3.5 shrink-0 text-momo-500" />
                </a>
              ))}
              {HOMEWORK_PDFS.flatMap((book) =>
                book.parts.map((part) => (
                  <a
                    key={part.url}
                    href={part.url}
                    download={part.filename}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E9EF] bg-white px-3 py-2 text-xs font-medium text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                  >
                    <span className="truncate">
                      {book.title} {book.parts.length > 1 ? `· ${part.label}` : ''} (.pdf)
                    </span>
                    <Download className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  </a>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
