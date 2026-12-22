import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  BookOpen,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Plus,
  Search,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import {
  HOMEWORK_DOCS,
  HOMEWORK_PDFS,
  HomeworkDoc,
  HomeworkPdfPart,
} from '../data/homeworkDocs';
import { HOMEWORK_VIDEOS } from '../data/homeworkVideos';
import { ALL_COURSE_LESSONS, COURSE_CHAPTERS } from '../data/courseChapters';
import { LearningStore } from '../store/useLearningStore';
import { speakKorean } from '../utils/tts';
import { VideoSubTab } from './VideosPage';

export type LibrarySubTab = 'docs' | 'pdfs';

interface LibraryPageProps {
  store: LearningStore;
  initialSubTab?: LibrarySubTab;
  onSubTabChange?: (tab: LibrarySubTab) => void;
  onOpenVideosTab: (sub: VideoSubTab) => void;
  onOpenDownload: () => void;
}

function formatSize(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface ParsedDocLine {
  kind: 'heading' | 'vocab' | 'sentence' | 'note';
  speakText: string | null;
  saveKr: string | null;
  saveCn: string | null;
}

const HEADING_EXACT = new Set([
  '精选基本句',
  '实用情景对话',
  '单词攻关',
  '注释详解',
  '韩国文化',
  '拓展例句：',
  '疑问形式对照：',
  '常用名词肯定/否定对照：',
  '问答示例：',
  '特殊敬语动词对照：',
  '特殊敬语名词对照：',
  '替代主格 이/가 示例：',
  '替代宾格 을/를 示例：',
  '韩国语最基础单词150个',
  '韩语家庭称呼用语',
  '韩语气候-天气相关词汇',
  '韩语常用500句',
  '韩语智者语录',
  '韩国语实用语法',
  '词 类 概 述',
  '体词和谓词',
  '数词',
  '状态副词',
]);

function parseDocLine(raw: string): ParsedDocLine {
  const line = raw.trim();
  const hasKr = /[가-힣]/.test(line);

  if (
    HEADING_EXACT.has(line) ||
    /^Part\s+\d+$/i.test(line) ||
    /^[一二三四五六七八九十]+[、\s]/.test(line) ||
    /^\d{2}\s+[\u4e00-\u9fff]/.test(line) ||
    /^\d+\.\s+[\u4e00-\u9fff]{2,12}(\s+[가-힣\s]+)?$/.test(line) ||
    (!hasKr && line.length <= 28)
  ) {
    return { kind: 'heading', speakText: null, saveKr: null, saveCn: null };
  }

  const dictMatch = line.match(
    /^[★☆√]?\s*([가-힣][가-힣\s]*?)\s*\[[^\]]+\]\s*(?:명사|동사|형용사|부사|양사|감탄사)?\s*(.+)$/
  );
  if (dictMatch) {
    const kr = dictMatch[1].trim();
    const cn = dictMatch[2].trim();
    const isShortWord =
      kr.length <= 10 && !/[.?!。？！]$/.test(kr) && (kr.match(/\s/g) || []).length <= 1;
    return {
      kind: isShortWord ? 'vocab' : 'sentence',
      speakText: kr,
      saveKr: kr,
      saveCn: cn,
    };
  }

  if (!hasKr) {
    return { kind: 'note', speakText: null, saveKr: null, saveCn: null };
  }

  const cleaned = line
    .replace(/\[[^\]]*\]/g, '')
    .replace(/^[★☆○＝=√]+\s*/, '')
    .replace(
      /^(?:[AB]|例|여 점원|점원|판매원|종업원|세탁원|재봉사|김소영|김용|김미혜|이미혜|이동명|아내|남편)[:：]\s*/,
      ''
    )
    .trim();

  const krChars = (cleaned.match(/[가-힣]/g) || []).length;
  const cnChars = (cleaned.match(/[\u4e00-\u9fff]/g) || []).length;

  if (cnChars > 24 && krChars < cnChars * 0.45) {
    return { kind: 'note', speakText: null, saveKr: null, saveCn: null };
  }

  const krSpans = cleaned.match(/[가-힣][가-힣0-9\s.,?!~·/()\-]*[가-힣?!.]|[가-힣]+/g);
  if (!krSpans || krSpans.length === 0) {
    return { kind: 'note', speakText: null, saveKr: null, saveCn: null };
  }

  const bestKr = krSpans
    .map((s) => s.trim())
    .sort((a, b) => b.length - a.length)[0]
    .replace(/\([^)]*[\u4e00-\u9fff][^)]*\)/g, '')
    .trim();

  if (bestKr.length < 2) {
    return { kind: 'note', speakText: null, saveKr: null, saveCn: null };
  }

  const cnPart = cleaned
    .replace(bestKr, '')
    .replace(/^\d+[.．、]\s*/, '')
    .replace(/^[\s\-—:：·→()（）]+/, '')
    .replace(/[\s\-—:：·→]+$/, '')
    .trim();

  const isShortWord =
    bestKr.length <= 10 &&
    !/[.?!。？！]$/.test(bestKr) &&
    (bestKr.match(/\s/g) || []).length <= 1 &&
    cnPart.length >= 1 &&
    cnPart.length <= 28;
  const isSavableSentence =
    !isShortWord &&
    bestKr.length >= 4 &&
    bestKr.length <= 90 &&
    cnPart.length >= 2 &&
    cnPart.length <= 120;

  return {
    kind: isShortWord ? 'vocab' : 'sentence',
    speakText: bestKr,
    saveKr: isShortWord || isSavableSentence ? bestKr : null,
    saveCn: isShortWord || isSavableSentence ? cnPart : null,
  };
}

const DOC_PAGE_SIZE = 100;

export const LibraryPage: React.FC<LibraryPageProps> = ({
  store,
  initialSubTab = 'docs',
  onSubTabChange,
  onOpenVideosTab,
  onOpenDownload,
}) => {
  const { state, addCustomWord, addCustomSentence, showToast } = store;

  const [subTab, setSubTab] = useState<LibrarySubTab>(initialSubTab);
  const [activeDoc, setActiveDoc] = useState<HomeworkDoc | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [docLimit, setDocLimit] = useState(DOC_PAGE_SIZE);

  const [previewPdf, setPreviewPdf] = useState<{
    bookTitle: string;
    part: HomeworkPdfPart;
  } | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const switchSubTab = (next: LibrarySubTab) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  const filteredDocLines = useMemo(() => {
    if (!activeDoc) return [];
    const q = docSearch.trim().toLowerCase();
    if (!q) return activeDoc.lines;
    return activeDoc.lines.filter((l) => l.toLowerCase().includes(q));
  }, [activeDoc, docSearch]);

  // ==================== ONLINE DOC READER VIEW ====================
  if (activeDoc) {
    const shownLines = filteredDocLines.slice(0, docLimit);
    return (
      <div className="animate-card space-y-4 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setActiveDoc(null);
              setDocSearch('');
              setDocLimit(DOC_PAGE_SIZE);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#374151] shadow-card border border-[#ECEFF2] hover:border-momo-300 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
          >
            <ArrowLeft className="h-4 w-4" />
            返回阅读资料库
          </button>

          <a
            href={activeDoc.downloadUrl}
            download={activeDoc.originalName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-momo-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-momo-600"
          >
            <Download className="h-3.5 w-3.5" />
            下载原版 .doc（{formatSize(activeDoc.sizeBytes)}）
          </a>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-momo-50 px-2 py-0.5 text-[11px] font-semibold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
              {activeDoc.category}
            </span>
            <span className="text-xs text-[#8F959E]">共 {activeDoc.lineCount} 行</span>
          </div>
          <h1 className="mt-1.5 text-lg font-bold text-[#1F2329] dark:text-white">
            {activeDoc.title}
          </h1>
          <p className="mt-0.5 text-xs text-[#646A73] dark:text-[#9AA3AE]">
            已清理原档广告与乱码 · 单词可一键收进自建词库，整句可一键收藏到短句本（均不污染错题本）
          </p>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA3AE]" />
            <input
              type="text"
              value={docSearch}
              onChange={(e) => {
                setDocSearch(e.target.value);
                setDocLimit(DOC_PAGE_SIZE);
              }}
              placeholder={`在《${activeDoc.title}》中搜索韩语或中文...`}
              className="w-full rounded-xl border border-[#E5E9EF] bg-[#FAFBFD] py-2 pl-9 pr-8 text-xs outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
            />
            {docSearch && (
              <button
                type="button"
                onClick={() => setDocSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9AA3AE]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {shownLines.map((line, idx) => {
            const parsed = parseDocLine(line);
            const isHeading = parsed.kind === 'heading';
            return (
              <div
                key={idx}
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 transition ${
                  isHeading
                    ? 'border-momo-100 bg-momo-50/50 dark:border-momo-900/50 dark:bg-momo-950/30'
                    : parsed.kind === 'note'
                    ? 'border-[#F0F2F5] bg-[#FAFBFD] dark:border-[#242B35] dark:bg-[#161B21]'
                    : 'border-[#ECEFF2] bg-white shadow-card dark:border-[#28303A] dark:bg-[#1B2026]'
                }`}
              >
                {parsed.speakText && (
                  <button
                    type="button"
                    onClick={() =>
                      speakKorean(parsed.speakText!, {
                        rate: state.settings.speechRate,
                        onToast: showToast,
                      })
                    }
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-momo-50 text-momo-600 transition hover:bg-momo-500 hover:text-white dark:bg-momo-900/40 dark:text-momo-400"
                    title={`朗读：${parsed.speakText}`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <div
                  className={`min-w-0 flex-1 break-words leading-relaxed ${
                    isHeading
                      ? 'text-xs font-bold text-momo-800 dark:text-momo-300'
                      : parsed.kind === 'note'
                      ? 'text-xs text-[#4E5969] dark:text-[#A9B2BE]'
                      : 'font-kr text-sm text-[#1F2329] dark:text-[#E8ECF2]'
                  }`}
                >
                  {line}
                </div>

                {parsed.saveKr && parsed.saveCn && parsed.kind === 'vocab' && (
                  <button
                    type="button"
                    onClick={() => {
                      addCustomWord(parsed.saveKr!, parsed.saveCn!, `讲义·${activeDoc.category}`);
                    }}
                    className="mt-0.5 shrink-0 rounded-lg border border-[#E5E9EF] px-2 py-1 text-[10px] font-semibold text-[#646A73] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2B333E] dark:text-[#9AA3AE]"
                    title={`收录单词「${parsed.saveKr}」到自建词库`}
                  >
                    <Plus className="inline h-3 w-3 -mt-0.5" /> 收词
                  </button>
                )}

                {parsed.saveKr && parsed.saveCn && parsed.kind === 'sentence' && (
                  <button
                    type="button"
                    onClick={() => {
                      addCustomSentence(parsed.saveKr!, parsed.saveCn!, activeDoc.title);
                    }}
                    className="mt-0.5 shrink-0 rounded-lg border border-amber-200/90 bg-amber-50/70 px-2 py-1 text-[10px] font-semibold text-amber-700 transition hover:bg-amber-500 hover:text-white dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-300"
                    title="收藏整句到「短句 → 已收藏」（不污染单词本）"
                  >
                    <BookmarkPlus className="inline h-3 w-3 -mt-0.5 mr-0.5" />
                    收藏句
                  </button>
                )}
              </div>
            );
          })}

          {filteredDocLines.length > shownLines.length && (
            <button
              type="button"
              onClick={() => setDocLimit((v) => v + DOC_PAGE_SIZE)}
              className="w-full rounded-xl border border-[#DCE1E8] bg-white py-3 text-xs font-semibold text-momo-600 transition hover:border-momo-400 dark:border-[#2B333E] dark:bg-[#1B2026] dark:text-momo-400"
            >
              加载更多内容（已显示 {shownLines.length} / {filteredDocLines.length} 行）
            </button>
          )}
        </div>
      </div>
    );
  }

  // ==================== MAIN READING LIBRARY HUB (NO DUPLICATE VIDEO TABS) ====================
  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="text-lg font-bold text-[#1F2329] dark:text-white">
            讲义与电子教材库（共 {HOMEWORK_DOCS.length + HOMEWORK_PDFS.length} 册）
          </h1>
          <p className="text-xs text-[#8F959E]">
            {HOMEWORK_DOCS.length} 份可朗读精读讲义 · {HOMEWORK_PDFS.length} 本 PDF 教材（视频课程已统一收归「视频」专区）
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDownload}
          className="inline-flex items-center gap-1 rounded-full border border-momo-200 bg-momo-50 px-3 py-1.5 text-xs font-semibold text-momo-700 transition hover:bg-momo-500 hover:text-white dark:border-momo-800 dark:bg-momo-900/40 dark:text-momo-300"
        >
          <Download className="h-3.5 w-3.5" />
          下载中心
        </button>
      </div>

      {/* Inline PDF Reader Panel */}
      {previewPdf && (
        <div className="animate-card overflow-hidden rounded-2xl bg-white shadow-card border border-momo-300 dark:border-momo-800 dark:bg-[#1B2026]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F2F5] px-4 py-2.5 dark:border-[#28303A]">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-[#1F2329] dark:text-white">
                {previewPdf.bookTitle} · {previewPdf.part.label}
              </div>
              <div className="text-[11px] text-[#8F959E]">
                {previewPdf.part.pageRange} · {formatSize(previewPdf.part.sizeBytes)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={previewPdf.part.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-momo-50 px-2.5 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
              >
                新窗口全屏
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href={previewPdf.part.url}
                download={previewPdf.part.filename}
                className="inline-flex items-center gap-1 rounded-lg bg-momo-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-momo-600"
              >
                <Download className="h-3.5 w-3.5" />
                下载
              </a>
              <button
                type="button"
                onClick={() => setPreviewPdf(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="h-[520px] w-full bg-[#F4F6F8] dark:bg-[#111418]">
            <iframe
              src={previewPdf.part.url}
              title={previewPdf.part.filename}
              className="h-full w-full border-0"
            />
          </div>
          <div className="bg-[#FAFBFD] px-4 py-2 text-[11px] text-[#8F959E] dark:bg-[#14181D]">
            提示：手机/平板浏览器若不支持页内嵌 PDF 翻页，请直接点击右上角「新窗口全屏」或「下载」用自带阅读器打开。
          </div>
        </div>
      )}

      {/* Clean 2-Tab Switcher (No duplicate video tabs!) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EAECEF] p-1 dark:bg-[#171C22]">
        {(
          [
            { id: 'docs', label: `电子讲义精读 (${HOMEWORK_DOCS.length})`, icon: FileText },
            { id: 'pdfs', label: `PDF 电子教材 (${HOMEWORK_PDFS.length})`, icon: BookOpen },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => switchSubTab(id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition ${
              subTab === id
                ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                : 'text-[#646A73] hover:text-[#1F2329] dark:text-[#9AA3AE]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: 4 Parsed Word Docs + Original Download */}
      {subTab === 'docs' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {HOMEWORK_DOCS.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between rounded-2xl border border-[#ECEFF2] bg-white p-4 shadow-card transition hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-momo-50 px-2 py-0.5 text-[11px] font-semibold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                    {doc.category}
                  </span>
                  <span className="text-[11px] text-[#8F959E]">
                    {doc.lineCount} 行 · {formatSize(doc.sizeBytes)}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-[#1F2329] dark:text-white">
                  {doc.title}
                </h2>
                <p className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                  {doc.subtitle}
                </p>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDoc(doc)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-momo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-momo-600"
                >
                  <Eye className="h-3.5 w-3.5" />
                  站内精读（朗读+搜索）
                </button>
                <a
                  href={doc.downloadUrl}
                  download={doc.originalName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-3.5 py-2.5 text-xs font-semibold text-[#374151] transition hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                >
                  <Download className="h-3.5 w-3.5" />
                  原版 .doc
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: 3 PDF Books */}
      {subTab === 'pdfs' && (
        <div className="space-y-3">
          {HOMEWORK_PDFS.map((book) => (
            <div
              key={book.id}
              className="rounded-2xl border border-[#ECEFF2] bg-white p-4 shadow-card dark:border-[#28303A] dark:bg-[#1B2026]"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                    {book.category}
                  </span>
                  <span className="text-[11px] text-[#8F959E]">
                    {book.totalPages > 0 ? `共 ${book.totalPages} 页 · ` : ''}
                    {formatSize(book.totalSizeBytes)}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-bold text-[#1F2329] dark:text-white">
                  {book.title}
                </h2>
                <p className="mt-0.5 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                  {book.subtitle}
                </p>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {book.parts.map((part) => (
                  <div
                    key={part.url}
                    className="flex flex-col justify-between gap-2.5 rounded-xl bg-[#F7F9FA] p-3 dark:bg-[#14181D]"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#1F2329] dark:text-white">
                        {part.label}
                      </div>
                      <div className="text-[11px] text-[#8F959E]">
                        {part.pageRange} · {formatSize(part.sizeBytes)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPdf({ bookTitle: book.title, part });
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-momo-600"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        在线阅读
                      </button>
                      <a
                        href={part.url}
                        download={part.filename}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE1E8] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        下载
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Single Clean Shortcut to Unified Video Courses (instead of repeating them here) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onOpenVideosTab('course78')}
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#ECEFF2] bg-white p-3.5 text-left shadow-card transition hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300">
              <Tv className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-[#1F2329] dark:text-white">
                系统 {COURSE_CHAPTERS.length} 章精讲课（{ALL_COURSE_LESSONS.length} 节）
              </div>
              <div className="text-[11px] text-[#8F959E]">
                前往「视频」专区统一播放、倍速与打卡
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA3AE]" />
        </button>

        <button
          type="button"
          onClick={() => onOpenVideosTab('daily50')}
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#ECEFF2] bg-white p-3.5 text-left shadow-card transition hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
              <Tv className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-[#1F2329] dark:text-white">
                每日一句韩语（全 01–50 课）
              </div>
              <div className="text-[11px] text-[#8F959E]">
                前往「视频」专区看视频并跟读韩语原句
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA3AE]" />
        </button>
      </div>

      <p className="text-center text-[11px] text-[#9AA3AE]">
        以上讲义与电子书仅供个人学习自用，请勿用于商业分发或公开传播。
      </p>
    </div>
  );
};
