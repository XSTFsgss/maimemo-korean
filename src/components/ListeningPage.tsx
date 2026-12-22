import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Plus,
  RefreshCw,
  Repeat,
  Volume2,
} from 'lucide-react';
import { VocabItem, getWordKey, inferVocabPos } from '../data/vocab';
import { useWordEnrichment, loadTopik4Enrichments } from '../data/vocabEnrichments';
import { HOMEWORK_VIDEOS } from '../data/homeworkVideos';
import { LearningStore } from '../store/useLearningStore';
import { classifyWordError } from '../utils/errorClassifier';
import { analyzeKoreanPhonetics, diffKoreanSpelling } from '../utils/koreanPhonetics';
import { checkSpellingAnswer, speakKorean } from '../utils/tts';

interface ListeningPageProps {
  store: LearningStore;
}

type ListenSource = 'today' | 'hard' | 'base' | 'topik4' | 'daily50';
type ListenMode = 'comprehension' | 'dictation' | 'shadowing';

interface ListenItem {
  id: string;
  korean: string;
  meaning: string;
  category: string;
  vocab?: VocabItem;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ListeningPage: React.FC<ListeningPageProps> = ({ store }) => {
  const { state, allVocab, hardSet, addToHard, rateWord, showToast } = store;

  const [source, setSource] = useState<ListenSource>('base');
  const [listenMode, setListenMode] = useState<ListenMode>('comprehension');
  const [rate, setRate] = useState<number>(state.settings.speechRate || 0.85);
  const [playExampleMode, setPlayExampleMode] = useState<boolean>(false);
  const [deck, setDeck] = useState<ListenItem[]>([]);
  const [index, setIndex] = useState(0);
  const [speaking, setSpeaking] = useState(false);

  // Comprehension quiz state
  const [options, setOptions] = useState<string[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);

  // Dictation state
  const [dictInput, setDictInput] = useState('');
  const [dictResult, setDictResult] = useState<{ ok: boolean; value: string } | null>(null);

  // Shadowing blind-listen toggles
  const [showKr, setShowKr] = useState(false);
  const [showCn, setShowCn] = useState(false);

  useEffect(() => {
    if (source === 'topik4') {
      loadTopik4Enrichments();
    }
  }, [source]);

  const buildListenDeck = useCallback(
    (src: ListenSource) => {
      let items: ListenItem[] = [];
      if (src === 'daily50') {
        items = HOMEWORK_VIDEOS.map((v) => ({
          id: v.id,
          korean: v.krSentence.split('/')[0].trim(),
          meaning: v.topic,
          category: v.seriesTitle,
        }));
      } else if (src === 'today') {
        const planSet = new Set(state.todayPlan.words);
        items = allVocab
          .filter((w) => planSet.has(w.korean))
          .map((w) => ({
            id: w.korean,
            korean: w.korean,
            meaning: w.meaning,
            category: w.category,
            vocab: w,
          }));
      } else if (src === 'hard') {
        items = allVocab
          .filter((w) => hardSet.has(w.korean))
          .map((w) => ({
            id: w.korean,
            korean: w.korean,
            meaning: w.meaning,
            category: w.category,
            vocab: w,
          }));
      } else if (src === 'topik4') {
        items = shuffle(allVocab.filter((w) => w.level === 'TOPIK4'))
          .slice(0, 30)
          .map((w) => ({
            id: w.korean,
            korean: w.korean,
            meaning: w.meaning,
            category: w.category,
            vocab: w,
          }));
      } else {
        items = shuffle(
          allVocab.filter(
            (w) => w.level !== 'TOPIK4' && !w.korean.startsWith('-') && !w.korean.includes('/')
          )
        )
          .slice(0, 30)
          .map((w) => ({
            id: w.korean,
            korean: w.korean,
            meaning: w.meaning,
            category: w.category,
            vocab: w,
          }));
      }

      setDeck(shuffle(items));
      setIndex(0);
      setPicked(null);
      setDictInput('');
      setDictResult(null);
      setScore(0);
      setAnswered(0);
      setShowKr(false);
      setShowCn(false);
    },
    [allVocab, hardSet, state.todayPlan.words]
  );

  useEffect(() => {
    buildListenDeck(source);
  }, [source, buildListenDeck]);

  const current = deck[index] || null;
  const enrichment = useWordEnrichment(current?.vocab?.korean);
  const phonetics = useMemo(
    () => (current ? analyzeKoreanPhonetics(current.korean) : null),
    [current]
  );

  // Determine exact audio string (word or its authentic Korean example sentence)
  const audioText =
    playExampleMode && enrichment?.exKr ? enrichment.exKr : current?.korean || '';
  const expectedMeaning =
    playExampleMode && enrichment?.exCn ? enrichment.exCn : current?.meaning || '';

  const playCurrent = useCallback(
    (overrideRate?: number) => {
      if (!audioText) return;
      speakKorean(audioText, {
        rate: overrideRate ?? rate,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onToast: showToast,
      });
    },
    [audioText, rate, showToast]
  );

  // Build fair listening options when current item changes
  useEffect(() => {
    if (!current) return;
    setPicked(null);
    setDictInput('');
    setDictResult(null);
    setShowKr(false);
    setShowCn(false);

    if (source === 'daily50') {
      const others = shuffle(
        HOMEWORK_VIDEOS.filter((v) => v.topic !== current.meaning).map((v) => v.topic)
      ).slice(0, 3);
      setOptions(shuffle([current.meaning, ...others]));
    } else if (playExampleMode && enrichment?.exCn) {
      // Pull sentence-like distractions from daily50 topics for sentence listening
      const others = shuffle(
        HOMEWORK_VIDEOS.map((v) => v.topic).filter((t) => t !== enrichment.exCn)
      ).slice(0, 3);
      setOptions(shuffle([enrichment.exCn, ...others]));
    } else {
      const targetPos = current.vocab ? inferVocabPos(current.vocab) : 'noun';
      const targetLen = current.meaning.length;
      const pool = shuffle(
        allVocab.filter(
          (w) =>
            w.meaning !== current.meaning &&
            inferVocabPos(w) === targetPos &&
            Math.abs(w.meaning.length - targetLen) <= 4
        )
      );
      const dist = Array.from(new Set(pool.map((w) => w.meaning))).slice(0, 3);
      if (dist.length < 3) {
        const extra = shuffle(allVocab.map((w) => w.meaning)).filter(
          (m) => m !== current.meaning && !dist.includes(m)
        );
        dist.push(...extra.slice(0, 3 - dist.length));
      }
      setOptions(shuffle([current.meaning, ...dist]));
    }
  }, [current, source, allVocab, playExampleMode, enrichment?.exCn]);

  const nextItem = () => {
    setIndex((i) => (i + 1 < deck.length ? i + 1 : 0));
  };

  const handlePickOption = (optIdx: number) => {
    if (picked !== null || !current) return;
    setPicked(optIdx);
    setAnswered((a) => a + 1);
    const isCorrect = options[optIdx] === expectedMeaning;
    if (isCorrect) {
      setScore((s) => s + 1);
    }
    if (current.vocab) {
      const k = getWordKey(current.vocab);
      const tags = isCorrect
        ? undefined
        : classifyWordError({ word: current.vocab, mode: 'listening', phonetics });
      rateWord(k, isCorrect ? 'know' : 'forgot', tags);
    }
  };

  const handleCheckDict = (giveUp = false) => {
    if (!current || dictResult !== null) return;
    const val = giveUp ? '' : dictInput;
    const ok = !giveUp && checkSpellingAnswer(audioText, val);
    setAnswered((a) => a + 1);
    if (ok) setScore((s) => s + 1);
    setDictResult({ ok, value: val });
    if (current.vocab) {
      const k = getWordKey(current.vocab);
      const tags = ok
        ? undefined
        : classifyWordError({
            word: current.vocab,
            mode: 'dictation',
            userInput: val,
            phonetics,
          });
      rateWord(k, ok ? 'know' : 'forgot', tags);
    }
  };

  const dictDiff = useMemo(() => {
    if (!dictResult || dictResult.ok) return null;
    return diffKoreanSpelling(audioText, dictResult.value);
  }, [audioText, dictResult]);

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#1F2329] dark:text-white">
            <Headphones className="h-5 w-5 text-momo-500" />
            韩语听力专项训练
          </h1>
          <p className="text-xs text-[#8F959E]">
            先盲听再看字 · 磨耳朵听音辨义、原声听写与影子跟读
          </p>
        </div>

        <button
          type="button"
          onClick={() => buildListenDeck(source)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E9EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] shadow-card hover:border-momo-400 hover:text-momo-600 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          换一组听力题
        </button>
      </div>

      {/* Mode & Source Controls */}
      <div className="rounded-2xl bg-white p-3.5 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#14181D]">
          {(
            [
              { id: 'comprehension', label: '听音辨义' },
              { id: 'dictation', label: '盲听听写' },
              { id: 'shadowing', label: '影子跟读' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setListenMode(m.id)}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                listenMode === m.id
                  ? 'bg-white text-momo-600 shadow-sm dark:bg-[#232A34] dark:text-momo-400'
                  : 'text-[#646A73] dark:text-[#9AA3AE]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'base', label: '基础高频' },
                { id: 'today', label: '今日词单' },
                { id: 'hard', label: `生词本 (${state.hard.length})` },
                { id: 'topik4', label: 'TOPIK 4' },
                { id: 'daily50', label: '每日一句 50 句' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSource(s.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  source === s.id
                    ? 'bg-momo-500 text-white'
                    : 'bg-[#F2F4F7] text-[#646A73] hover:text-[#1F2329] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#8F959E]">语速：</span>
            {[0.65, 0.85, 1.0].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRate(r)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  rate === r
                    ? 'bg-momo-500 text-white'
                    : 'bg-[#F2F4F7] text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split Workspace (2-column on Y700 Landscape & Desktop) */}
      {!current ? (
        <div className="rounded-2xl bg-white py-14 px-4 text-center shadow-card border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]">
          <p className="text-sm font-medium text-[#646A73] dark:text-[#9AA3AE]">
            {source === 'hard'
              ? '生词本暂无词汇，可先切换「基础高频」或「每日一句 50 句」练习听力！'
              : '当前分组暂无可听词条，请切换词源'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {/* Left Panel: Audio Player Console */}
          <div className="lg:col-span-5 rounded-2xl bg-white p-6 text-center shadow-card border border-[#ECEFF2] space-y-4 dark:border-[#28303A] dark:bg-[#1B2026]">
            <div className="flex items-center justify-between text-xs text-[#8F959E]">
              <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                {current.category}
              </span>
              <span className="tabular-nums font-semibold">
                {index + 1} / {deck.length}
                {answered > 0 ? ` · 正确 ${score}/${answered}` : ''}
              </span>
            </div>

            {/* Big Ear-Friendly Play Button */}
            <div className="py-3 flex flex-col items-center">
              <button
                type="button"
                onClick={() => playCurrent()}
                className={`flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition active:scale-95 ${
                  speaking
                    ? 'bg-momo-600 text-white ring-4 ring-momo-200 dark:ring-momo-900'
                    : 'bg-momo-500 text-white hover:bg-momo-600'
                }`}
                aria-label="播放韩语语音"
              >
                <Volume2 className="h-9 w-9" />
              </button>
              <p className="mt-3 text-xs font-medium text-[#646A73] dark:text-[#9AA3AE]">
                {speaking ? '正在朗读，请仔细分辨音变与收音...' : '点击播放韩语语音（支持反复重听）'}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => playCurrent(0.62)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F2F4F7] px-3 py-1.5 text-xs font-semibold text-[#646A73] hover:text-momo-600 dark:bg-[#232A34] dark:text-[#9AA3AE]"
                >
                  <Repeat className="h-3.5 w-3.5" />
                  慢速 0.62x 精听
                </button>

                {current.vocab && enrichment?.exKr && (
                  <button
                    type="button"
                    onClick={() => setPlayExampleMode((v) => !v)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      playExampleMode
                        ? 'bg-violet-500 text-white'
                        : 'bg-violet-50 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                    }`}
                  >
                    {playExampleMode ? '当前：整句盲听' : '切为：整句例句盲听'}
                  </button>
                )}
              </div>
            </div>

            {/* Revealed Transcript (after answering or toggled in shadowing) */}
            {(picked !== null || dictResult !== null || (listenMode === 'shadowing' && showKr)) && (
              <div className="rounded-xl bg-[#F8FAF9] p-3.5 text-left dark:bg-[#14191E]">
                <div className="font-kr text-lg font-bold text-[#1F2329] dark:text-white leading-snug">
                  {audioText}
                </div>
                {!playExampleMode && phonetics?.changed && (
                  <div className="mt-1 font-kr text-xs font-semibold text-sky-600 dark:text-sky-400">
                    实际读音：[{phonetics.pronounced}]（{phonetics.rules.join(' · ')}）
                  </div>
                )}
                {(picked !== null || dictResult !== null || showCn) && (
                  <div className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                    {expectedMeaning}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Interactive Practice Area */}
          <div className="lg:col-span-7 space-y-3">
            {listenMode === 'comprehension' && (
              <div className="space-y-2.5">
                {options.map((opt, idx) => {
                  const isOk = opt === expectedMeaning;
                  const isPicked = picked === idx;
                  let cls =
                    'border-[#ECEFF2] bg-white text-[#1F2329] hover:border-momo-300 dark:border-[#28303A] dark:bg-[#1B2026] dark:text-[#E8ECF2]';
                  if (picked !== null) {
                    if (isOk) {
                      cls =
                        'border-momo-500 bg-momo-50 text-momo-800 dark:bg-momo-950/50 dark:text-momo-200';
                    } else if (isPicked) {
                      cls =
                        'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200';
                    } else {
                      cls = 'border-[#ECEFF2] bg-white/60 text-[#9AA3AE] dark:border-[#232A33] dark:bg-[#181C21]';
                    }
                  }
                  return (
                    <button
                      key={`${idx}-${opt}`}
                      type="button"
                      onClick={() => handlePickOption(idx)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium shadow-card transition ${cls}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F2F4F7] text-xs font-bold text-[#646A73] dark:bg-[#252C36] dark:text-[#9AA3AE]">
                        {idx + 1}
                      </span>
                      <span className="flex-1">{opt}</span>
                    </button>
                  );
                })}

                {picked !== null && (
                  <div className="flex items-center gap-2 pt-1">
                    {current.vocab && !hardSet.has(current.vocab.korean) && (
                      <button
                        type="button"
                        onClick={() => {
                          addToHard(current.vocab!.korean);
                          showToast(`已将「${current.vocab!.korean}」加入生词本`);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-white px-4 py-3 text-xs font-semibold text-[#374151] hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#1B2026] dark:text-[#CBD5E1]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        加入生词本
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={nextItem}
                      className="flex-1 rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white hover:bg-momo-600"
                    >
                      下一题 →
                    </button>
                  </div>
                )}
              </div>
            )}

            {listenMode === 'dictation' && (
              <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-3 dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="text-xs font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                  听清韩语发音后，写下你听到的韩文内容：
                </div>
                <input
                  type="text"
                  value={dictInput}
                  disabled={dictResult !== null}
                  onChange={(e) => setDictInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (dictResult) nextItem();
                      else handleCheckDict(false);
                    }
                  }}
                  placeholder="请输入听到的韩语..."
                  className="w-full rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] px-4 py-3.5 font-kr text-xl text-[#1F2329] outline-none focus:border-momo-500 focus:bg-white dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
                />

                {!dictResult ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCheckDict(true)}
                      className="rounded-xl border border-[#DCE1E8] bg-white py-3 text-sm font-semibold text-[#646A73] dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#9AA3AE]"
                    >
                      听不出，看原文
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCheckDict(false)}
                      className="rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white hover:bg-momo-600"
                    >
                      核对听写
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div
                      className={`rounded-xl px-4 py-3 text-sm font-semibold ${
                        dictResult.ok
                          ? 'bg-momo-50 text-momo-700 dark:bg-momo-950/40 dark:text-momo-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}
                    >
                      {dictResult.ok ? (
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          听写完全准确！
                        </span>
                      ) : (
                        <div>
                          <div>正确原文：{audioText}</div>
                          {dictDiff && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {dictDiff.cells.map((c, idx) => (
                                <span
                                  key={idx}
                                  className={`rounded px-2 py-0.5 font-kr text-sm font-bold ${
                                    c.status === 'match'
                                      ? 'bg-momo-100 text-momo-800 dark:bg-momo-950/60 dark:text-momo-300'
                                      : 'bg-white text-rose-600 border border-rose-300 dark:bg-[#1B2026] dark:text-rose-300 dark:border-rose-800'
                                  }`}
                                >
                                  {c.expected}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={nextItem}
                      className="w-full rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white hover:bg-momo-600"
                    >
                      下一题 →
                    </button>
                  </div>
                )}
              </div>
            )}

            {listenMode === 'shadowing' && (
              <div className="rounded-2xl bg-white p-5 shadow-card border border-[#ECEFF2] space-y-4 dark:border-[#28303A] dark:bg-[#1B2026]">
                <div className="text-xs font-semibold text-[#646A73] dark:text-[#9AA3AE]">
                  影子跟读流程：先盲听 2 遍并模仿语调 → 打开韩文核对音变 → 核对中文含义
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowKr((v) => !v)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-3 text-xs font-semibold text-[#374151] hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                  >
                    {showKr ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {showKr ? '隐藏韩文原文' : '显示韩文原文'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowKr(true);
                      setShowCn((v) => !v);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-[#FAFBFD] py-3 text-xs font-semibold text-[#374151] hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                  >
                    {showCn ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {showCn ? '隐藏中文释义' : '显示中文释义'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {current.vocab && (
                    <button
                      type="button"
                      onClick={() => {
                        addToHard(current.vocab!.korean);
                        showToast(`已将「${current.vocab!.korean}」加入生词本`);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1E8] bg-white px-4 py-3 text-xs font-semibold text-[#374151] hover:border-momo-400 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      收藏生词
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      nextItem();
                    }}
                    className="flex-1 rounded-xl bg-momo-500 py-3 text-sm font-semibold text-white hover:bg-momo-600"
                  >
                    下一条跟读 →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
