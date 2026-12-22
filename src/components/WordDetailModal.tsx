import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  GraduationCap,
  Plus,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { VocabItem, getWordKey, inferVocabPos, VocabPos } from '../data/vocab';
import { useWordEnrichment } from '../data/vocabEnrichments';
import { getRelatedGrammarLessons } from '../data/wordGrammarLinks';
import { LearningStore } from '../store/useLearningStore';
import { ERROR_TAG_LIST, ERROR_TAG_META } from '../utils/errorClassifier';
import { analyzeKoreanPhonetics } from '../utils/koreanPhonetics';
import { speakKorean } from '../utils/tts';

interface WordDetailModalProps {
  word: VocabItem | null;
  store: LearningStore;
  onClose: () => void;
  onSelectWord?: (word: VocabItem) => void;
  onOpenGrammarLesson?: (lessonId: string) => void;
}

const POS_LABEL: Record<VocabPos, string> = {
  verb_adj: '谓词（动词/形容词）',
  grammar: '助词 / 语法',
  phrase: '常用句 / 短语',
  adverb: '副词 / 连词',
  noun: '名词 / 体词',
};

export const WordDetailModal: React.FC<WordDetailModalProps> = ({
  word,
  store,
  onClose,
  onSelectWord,
  onOpenGrammarLesson,
}) => {
  const {
    state,
    allVocab,
    hardSet,
    masteredSet,
    addToHard,
    dropFromHard,
    unmasterWord,
    addWordsToTodayPlan,
    toggleWordErrorTag,
    setWordNote,
    showToast,
  } = store;

  const wordKey = word ? getWordKey(word) : '';
  const enrichment = useWordEnrichment(word);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (word) {
      setNoteDraft(state.notes[wordKey] || state.notes[word.korean] || '');
      setEditingNote(false);
    }
  }, [word, wordKey, state.notes]);

  const phonetics = useMemo(
    () => (word ? analyzeKoreanPhonetics(word.korean) : null),
    [word]
  );
  const relatedGrammar = useMemo(
    () => (word ? getRelatedGrammarLessons(word.korean) : []),
    [word]
  );
  const siblingSenses = useMemo(() => {
    if (!word || !word.senseTotal || word.senseTotal <= 1) return [];
    return allVocab
      .filter((w) => w.korean === word.korean)
      .sort((a, b) => (a.senseIndex || 0) - (b.senseIndex || 0));
  }, [word, allVocab]);

  if (!word) return null;

  const inHard = hardSet.has(wordKey);
  const isMastered = masteredSet.has(wordKey);
  const pos = inferVocabPos(word);
  const stat = state.wordStats[wordKey];
  const activeErrorTags = state.errorTags[wordKey] || [];

  const speak = (text: string, rate = state.settings.speechRate) => {
    speakKorean(text, { rate, onToast: showToast });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-card w-full max-w-[580px] max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 shadow-2xl border border-[#ECEFF2] dark:border-[#28303A] dark:bg-[#1B2026]"
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#F0F2F5] dark:border-[#28303A]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="rounded-md bg-[#F2F5F8] px-2 py-0.5 text-[11px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]">
                {word.category}
              </span>
              <span className="rounded-md bg-[#F8FAF9] px-2 py-0.5 text-[10px] font-medium text-[#646A73] border border-[#ECEFF2] dark:bg-[#14181D] dark:border-[#28303A] dark:text-[#9AA3AE]">
                {POS_LABEL[pos]}
              </span>
              {word.hanja && (
                <span className="rounded-md bg-momo-50 px-2 py-0.5 text-[10px] font-bold text-momo-700 dark:bg-momo-900/40 dark:text-momo-300">
                  汉字词
                </span>
              )}
              {word.senseTotal && word.senseTotal > 1 && (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                  义项 {word.senseIndex}/{word.senseTotal} · {word.senseLabel}
                </span>
              )}
              {word.level === 'TOPIK4' && (
                <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                  TOPIK 4
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-kr text-3xl font-bold text-[#1F2329] dark:text-white break-keep">
                {word.korean}
              </h2>
              {phonetics?.changed && (
                <span className="font-kr text-sm font-semibold text-sky-600 dark:text-sky-400">
                  [{phonetics.pronounced}]
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => speak(word.korean)}
                className="inline-flex items-center gap-1.5 rounded-full bg-momo-50 px-3.5 py-1.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
              >
                <Volume2 className="h-3.5 w-3.5" />
                正常发音
              </button>
              <button
                type="button"
                onClick={() => speak(word.korean, 0.62)}
                className="rounded-full bg-[#F2F4F7] px-3 py-1.5 text-xs font-medium text-[#646A73] hover:text-momo-600 dark:bg-[#232A34] dark:text-[#9AA3AE]"
              >
                慢速跟读
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8F959E] hover:bg-[#F2F4F7] dark:hover:bg-[#252C36]"
            aria-label="关闭词条详情"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Full Meaning */}
          <div className="rounded-xl bg-[#F8FAF9] px-4 py-3 dark:bg-[#14191E]">
            <div className="text-[11px] font-semibold text-momo-600 dark:text-momo-400">
              中文释义（含多义项）
            </div>
            <div className="mt-1 text-lg font-bold text-[#1F2329] dark:text-white leading-snug">
              {word.meaning}
            </div>
          </div>

          {/* Sound-Change Rules */}
          {phonetics?.changed && (
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-2.5 dark:border-sky-900/50 dark:bg-sky-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
                  音变发音：[{phonetics.pronounced}]
                </span>
                <div className="flex flex-wrap gap-1">
                  {phonetics.rules.map((r) => (
                    <span
                      key={r}
                      className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-900/50 dark:text-sky-200"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Authentic Example Sentence & Collocations */}
          {enrichment?.exKr && (
            <div className="rounded-xl border border-[#ECEFF2] bg-white px-4 py-3.5 dark:border-[#28303A] dark:bg-[#14181D]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#1F2329] dark:text-white">
                  <BookOpen className="h-3.5 w-3.5 text-momo-500" />
                  地道例句
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => speak(enrichment.exKr)}
                    className="inline-flex items-center gap-1 rounded-full bg-momo-50 px-2.5 py-0.5 text-[11px] font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/40 dark:text-momo-300"
                  >
                    <Volume2 className="h-3 w-3" />
                    朗读
                  </button>
                  <button
                    type="button"
                    onClick={() => speak(enrichment.exKr, 0.65)}
                    className="rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[10px] font-medium text-[#646A73] dark:bg-[#232A34] dark:text-[#9AA3AE]"
                  >
                    慢速
                  </button>
                </div>
              </div>
              <div className="font-kr text-[15px] font-semibold text-[#1F2329] dark:text-white leading-relaxed">
                {enrichment.exKr}
              </div>
              <div className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                {enrichment.exCn}
              </div>

              {enrichment.col && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#F0F2F5] pt-2.5 dark:border-[#242B35]">
                  <span className="text-[11px] font-semibold text-[#8F959E]">常用搭配：</span>
                  {enrichment.col.split('/').map((c) => (
                    <button
                      key={c.trim()}
                      type="button"
                      onClick={() => speak(c.trim())}
                      className="rounded-md bg-[#F4F6F8] px-2 py-0.5 font-kr text-xs font-medium text-[#374151] hover:bg-momo-50 hover:text-momo-700 dark:bg-[#1E242D] dark:text-[#CBD5E1]"
                    >
                      {c.trim()}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Usage / Distinction Note */}
          {enrichment?.note && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <span className="font-bold">用法与辨析：</span>
              {enrichment.note}
            </div>
          )}

          {/* Hanja Etymology */}
          {word.hanja && (
            <div className="rounded-xl border border-momo-100 bg-momo-50/60 px-4 py-2.5 dark:border-momo-900/60 dark:bg-momo-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-momo-700 dark:text-momo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  汉字词源
                </span>
                <span className="text-sm font-bold text-[#1F2329] dark:text-white">
                  {word.hanja}
                </span>
              </div>
            </div>
          )}

          {/* Related Grammar Jump Chips */}
          {relatedGrammar.length > 0 && onOpenGrammarLesson && (
            <div className="rounded-xl border border-violet-100 bg-violet-50/60 px-4 py-3 dark:border-violet-900/50 dark:bg-violet-950/25">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                <GraduationCap className="h-3.5 w-3.5" />
                关联语法精讲（点击直达）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {relatedGrammar.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGrammarLesson(g.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:border-violet-800 dark:bg-[#1B2026] dark:text-violet-300"
                  >
                    <span className="font-kr">{g.pattern}</span>
                    <span className="text-[10px] opacity-80">{g.title} →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sibling Senses Switcher (for 1-sense-per-card polysemous words like 쓰다/사과/배) */}
          {siblingSenses.length > 1 && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/25">
              <div className="mb-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                「{word.korean}」已拆分为 {siblingSenses.length} 张独立义项卡（一义一卡一例句）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {siblingSenses.map((s) => {
                  const active = getWordKey(s) === wordKey;
                  return (
                    <button
                      key={getWordKey(s)}
                      type="button"
                      onClick={() => onSelectWord?.(s)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-amber-200 bg-white text-amber-900 hover:border-amber-400 dark:border-amber-800 dark:bg-[#1B2026] dark:text-amber-200'
                      }`}
                    >
                      {s.senseIndex}. {s.senseLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error Cause Tags (editable when in Wrong/Hard Book) */}
          {inHard && (
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 px-4 py-2.5 dark:border-rose-900/50 dark:bg-rose-950/20">
              <div className="mb-1.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                错因分类标签（自动回流复习队列，可点击调整）：
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ERROR_TAG_LIST.map((tagId) => {
                  const meta = ERROR_TAG_META[tagId];
                  const active = activeErrorTags.includes(tagId);
                  return (
                    <button
                      key={tagId}
                      type="button"
                      onClick={() => toggleWordErrorTag(wordKey, tagId)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        active
                          ? meta.badgeClass + ' ring-1 ring-current'
                          : 'border-[#DCE1E8] bg-white text-[#8F959E] hover:text-[#1F2329] dark:border-[#2C3540] dark:bg-[#14181D]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Personal Note */}
          <div className="rounded-xl border border-[#ECEFF2] px-4 py-3 dark:border-[#28303A]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#8F959E]">我的助记笔记</span>
              <button
                type="button"
                onClick={() => setEditingNote((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-momo-600 dark:text-momo-400"
              >
                <Edit3 className="h-3 w-3" />
                {editingNote ? '取消' : state.notes[wordKey] ? '编辑' : '添加笔记'}
              </button>
            </div>
            {editingNote ? (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="记录你的记忆联想或例句..."
                  className="flex-1 rounded-lg border border-[#DCE1E8] bg-[#FAFBFD] px-3 py-1.5 text-xs outline-none focus:border-momo-500 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    setWordNote(wordKey, noteDraft.trim());
                    setEditingNote(false);
                    showToast('助记笔记已保存');
                  }}
                  className="rounded-lg bg-momo-500 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  保存
                </button>
              </div>
            ) : (
              <p className="mt-1 text-xs text-[#646A73] dark:text-[#9AA3AE]">
                {state.notes[wordKey] || '暂无个人笔记'}
              </p>
            )}
          </div>

          {/* Learning Stats Strip */}
          {stat && (
            <div className="flex items-center justify-between rounded-xl bg-[#FAFBFD] px-4 py-2 text-[11px] text-[#8F959E] dark:bg-[#14181D]">
              <span>
                学习记录：认识 {stat.know} · 模糊 {stat.fuzzy} · 忘记 {stat.forgot}
              </span>
              <span>最近：{stat.lastSeen}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {inHard ? (
              <button
                type="button"
                onClick={() => {
                  dropFromHard(wordKey);
                  showToast(`已将「${word.korean}」移出生词错题本`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
              >
                移出错题本
              </button>
            ) : isMastered ? (
              <button
                type="button"
                onClick={() => {
                  unmasterWord(wordKey);
                  showToast(`已将「${word.korean}」放回学习队列`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-50 py-2.5 text-xs font-semibold text-momo-700 hover:bg-momo-100 dark:bg-momo-900/30 dark:text-momo-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                已掌握（点此重学）
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  addToHard(wordKey);
                  showToast(`已将「${word.korean}」加入生词错题本`);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE1E8] bg-white py-2.5 text-xs font-semibold text-[#374151] hover:border-momo-400 hover:text-momo-600 dark:border-[#2C3540] dark:bg-[#14181D] dark:text-[#CBD5E1]"
              >
                <Plus className="h-3.5 w-3.5" />
                加入错题本
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                addWordsToTodayPlan([wordKey], word.senseLabel ? `${word.korean}(${word.senseLabel})` : word.korean);
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-momo-500 py-2.5 text-xs font-semibold text-white hover:bg-momo-600"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              加入今日背词计划
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
